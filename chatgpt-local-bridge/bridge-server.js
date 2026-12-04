import http from 'http';
import crypto from 'crypto';
import { exec } from 'child_process';
import {
  detectSystemProxy,
  normalizeProxyUrl,
  upstreamRequest,
  readIncomingMessage
} from './proxy-http.js';
import {
  loadConfig,
  saveConfig,
  loadAuthState,
  saveAuthState,
  clearAuthState,
  generatePkcePair,
  decodeJwtPayload,
  getDataDir
} from './oauth-store.js';
import {
  DEFAULT_CHATGPT_MODELS,
  fetchAvailableModels,
  handleChatCompletionsProxy
} from './responses-adapter.js';

const HOST = '127.0.0.1';
const PORT = Number(process.env.BRIDGE_PORT) || 19823;
const REDIRECT_URI = `http://${HOST}:${PORT}/auth/callback`;
const AGENT_NAME_HINT = process.env.AGENT_NAME_HINT || 'PotSEO Writing Studio';

const OPENAI_AUTHORIZE_URL = 'https://auth.openai.com/api/accounts/authorize';
const OPENAI_TOKEN_URL = 'https://auth.openai.com/api/accounts/oauth/token';
const OPENAI_RESOURCE = 'https://api.openai.com/v1';
const OPENAI_SCOPES = 'openid profile email offline_access chatgpt.tokens.use.direct resource.invoke';

const ALLOWED_ORIGINS = new Set([
  'https://potseo.com',
  'https://www.potseo.com',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:5173',
  'http://127.0.0.1:5173'
]);

const pendingAuthSessions = new Map();
let refreshPromise = null;
let cachedModels = null;
let cachedModelsAt = 0;

async function getModelsForAccount(cfg, forceRefresh = false) {
  const auth = loadAuthState();
  if (!auth || !auth.accessToken) {
    return { models: DEFAULT_CHATGPT_MODELS, source: 'default' };
  }
  if (!forceRefresh && cachedModels && Date.now() - cachedModelsAt < 5 * 60 * 1000) {
    return { models: cachedModels, source: 'live-cache' };
  }
  try {
    const accessToken = await getValidAccessToken(cfg);
    const proxyUrl = getEffectiveProxy(cfg);
    const liveModels = await fetchAvailableModels({ accessToken, proxyUrl });
    cachedModels = liveModels;
    cachedModelsAt = Date.now();
    return { models: liveModels, source: 'live' };
  } catch (err) {
    console.warn('[Bridge Warn] 拉取实时模型列表失败，回退默认列表:', err.message);
    return { models: cachedModels || DEFAULT_CHATGPT_MODELS, source: 'fallback', error: err.message };
  }
}

function isOriginAllowed(origin) {
  if (!origin) return true; // 允许非浏览器客户端（如 curl / 第三方本地软件）
  if (ALLOWED_ORIGINS.has(origin)) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return true;
  if (/^https:\/\/([a-z0-9-]+\.)?potseo\.com$/i.test(origin)) return true;
  return false;
}

function applyCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (origin && isOriginAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
  res.setHeader('Access-Control-Max-Age', '600');
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function sendHtml(res, statusCode, html) {
  res.writeHead(statusCode, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
}

async function readJsonBody(req, maxBytes = 4 * 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      throw new Error('请求体过大');
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function getEffectiveProxy(cfg) {
  if (cfg.proxyUrl && cfg.proxyUrl.trim()) {
    return normalizeProxyUrl(cfg.proxyUrl.trim());
  }
  return detectSystemProxy();
}

function buildUserProfile(authState) {
  if (!authState) return null;
  const claims = decodeJwtPayload(authState.idToken) || {};
  return {
    email: claims.email || authState.email || '',
    name: claims.name || authState.name || '',
    sub: claims.sub || authState.sub || '',
    clientId: authState.clientId || '',
    expiresAt: authState.expiresAt || 0,
    updatedAt: authState.updatedAt || 0
  };
}

/**
 * 换取或刷新 Token
 */
async function exchangeToken(params, proxyUrl) {
  const formBody = new URLSearchParams(params).toString();
  const upstreamRes = await upstreamRequest(OPENAI_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json'
    },
    body: formBody,
    proxyUrl,
    timeoutMs: 30000
  });

  const rawText = await readIncomingMessage(upstreamRes);
  const statusCode = upstreamRes.statusCode || 502;
  let data = null;
  try {
    data = JSON.parse(rawText);
  } catch {
    // ignore
  }

  if (statusCode < 200 || statusCode >= 300) {
    const msg = data?.error_description || data?.error || rawText.slice(0, 300);
    throw new Error(`OpenAI Token 交换失败 [HTTP ${statusCode}]: ${msg}`);
  }
  return data;
}

/**
 * 获取有效的 Access Token（过期前 90 秒自动无感刷新）
 */
async function getValidAccessToken(cfg) {
  const auth = loadAuthState();
  if (!auth || !auth.accessToken) {
    throw new Error('尚未登录 ChatGPT，请先点击「Sign in with ChatGPT」完成授权。');
  }

  const now = Date.now();
  if (auth.expiresAt && auth.expiresAt - now > 90_000) {
    return auth.accessToken;
  }

  if (!auth.refreshToken) {
    return auth.accessToken;
  }

  if (refreshPromise) {
    return await refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const proxyUrl = getEffectiveProxy(cfg);
      const tokenData = await exchangeToken(
        {
          grant_type: 'refresh_token',
          refresh_token: auth.refreshToken,
          client_id: auth.clientId || 'dynamic_agent_client',
          resource: OPENAI_RESOURCE
        },
        proxyUrl
      );

      const claims = decodeJwtPayload(tokenData.id_token || auth.idToken) || {};
      const nextState = {
        ...auth,
        accessToken: tokenData.access_token || auth.accessToken,
        refreshToken: tokenData.refresh_token || auth.refreshToken,
        idToken: tokenData.id_token || auth.idToken,
        clientId: tokenData.client_id || auth.clientId,
        email: claims.email || auth.email || '',
        name: claims.name || auth.name || '',
        sub: claims.sub || auth.sub || '',
        expiresAt: Date.now() + (Number(tokenData.expires_in) || 3600) * 1000,
        updatedAt: Date.now()
      };
      saveAuthState(nextState);
      return nextState.accessToken;
    } finally {
      refreshPromise = null;
    }
  })();

  return await refreshPromise;
}

function checkLocalApiKey(req, cfg) {
  const authHeader = String(req.headers.authorization || '').trim();
  const bearer = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!bearer) return false;
  return bearer === cfg.localApiKey;
}

function openBrowserUrl(url) {
  if (process.platform === 'win32') {
    exec(`start "" "${url}"`);
  } else if (process.platform === 'darwin') {
    exec(`open "${url}"`);
  } else {
    exec(`xdg-open "${url}"`);
  }
}

function renderCallbackPage({ ok, title, message, returnUrl }) {
  const safeReturn = returnUrl && /^https?:\/\//i.test(returnUrl) ? returnUrl : 'https://potseo.com/chatgpt-bridge/';
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} - PotSEO ChatGPT 本地桥接</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans SC", sans-serif;
      background: #0f172a;
      color: #f8fafc;
      padding: 20px;
    }
    .card {
      max-width: 460px;
      width: 100%;
      background: #1e293b;
      border: 1px solid rgba(148, 163, 184, 0.25);
      border-radius: 16px;
      padding: 28px;
      text-align: center;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.4);
    }
    .badge {
      width: 52px;
      height: 52px;
      border-radius: 50%;
      margin: 0 auto 16px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 24px;
      background: ${ok ? 'rgba(16, 185, 129, 0.16)' : 'rgba(244, 63, 94, 0.16)'};
      color: ${ok ? '#10b981' : '#f43f5e'};
      border: 1px solid ${ok ? 'rgba(16, 185, 129, 0.4)' : 'rgba(244, 63, 94, 0.4)'};
    }
    h1 { font-size: 20px; margin: 0 0 10px; }
    p { font-size: 14px; color: #cbd5e1; line-height: 1.6; margin: 0 0 22px; word-break: break-word; }
    a.btn {
      display: inline-block;
      background: #2563eb;
      color: #fff;
      text-decoration: none;
      padding: 10px 20px;
      border-radius: 10px;
      font-weight: 600;
      font-size: 14px;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">${ok ? '✓' : '!'}</div>
    <h1>${title}</h1>
    <p>${message}</p>
    <a class="btn" href="${safeReturn}">返回 PotSEO 控制台</a>
  </div>
  <script>
    if (${ok ? 'true' : 'false'}) {
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage({ type: 'potseo_chatgpt_auth_done', ok: true }, '*');
        }
      } catch (e) {}
      setTimeout(function () {
        if (window.opener && !window.opener.closed) {
          window.close();
        } else {
          window.location.href = ${JSON.stringify(safeReturn)};
        }
      }, 1500);
    }
  </script>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  applyCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const origin = req.headers.origin;
  if (origin && !isOriginAllowed(origin)) {
    sendJson(res, 403, { error: { message: `不允许的来源 Origin: ${origin}` } });
    return;
  }

  const urlObj = new URL(req.url, `http://${HOST}:${PORT}`);
  const pathname = urlObj.pathname;
  const cfg = loadConfig();

  try {
    // 1. 健康检查与状态查询
    if (pathname === '/health' && req.method === 'GET') {
      const auth = loadAuthState();
      const systemProxy = detectSystemProxy();
      const effectiveProxy = getEffectiveProxy(cfg);
      const { models, source } = await getModelsForAccount(cfg, false);
      sendJson(res, 200, {
        ok: true,
        service: 'potseo-chatgpt-local-bridge',
        version: '1.2.0',
        baseUrl: `http://${HOST}:${PORT}/v1`,
        localApiKey: cfg.localApiKey,
        authenticated: Boolean(auth && auth.accessToken),
        user: buildUserProfile(auth),
        proxy: {
          configured: cfg.proxyUrl || '',
          systemDetected: systemProxy,
          effective: effectiveProxy
        },
        modelsSource: source,
        models: models.map((m) => ({ id: m.id, label: m.label || m.id }))
      });
      return;
    }

    // 1.5 强制从 OpenAI 刷新当前账号最新可用模型列表
    if (pathname === '/models/refresh' && req.method === 'POST') {
      const result = await getModelsForAccount(cfg, true);
      sendJson(res, 200, {
        ok: result.source === 'live',
        source: result.source,
        error: result.error || '',
        models: result.models.map((m) => ({ id: m.id, label: m.label || m.id }))
      });
      return;
    }

    // 2. 配置代理
    if (pathname === '/config/proxy' && req.method === 'POST') {
      const body = await readJsonBody(req);
      cfg.proxyUrl = normalizeProxyUrl(body.proxyUrl || '');
      saveConfig(cfg);
      sendJson(res, 200, {
        ok: true,
        proxy: {
          configured: cfg.proxyUrl,
          systemDetected: detectSystemProxy(),
          effective: getEffectiveProxy(cfg)
        }
      });
      return;
    }

    // 3. 测试到 auth.openai.com 的连通性
    if (pathname === '/config/test-network' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const testProxy =
        body.proxyUrl !== undefined
          ? normalizeProxyUrl(body.proxyUrl)
          : getEffectiveProxy(cfg);
      const started = Date.now();
      const probeRes = await upstreamRequest('https://auth.openai.com/.well-known/openid-configuration', {
        method: 'GET',
        headers: { Accept: 'application/json' },
        proxyUrl: testProxy,
        timeoutMs: 12000
      });
      const text = await readIncomingMessage(probeRes);
      const elapsedMs = Date.now() - started;
      const ok = probeRes.statusCode >= 200 && probeRes.statusCode < 300;
      sendJson(res, 200, {
        ok,
        statusCode: probeRes.statusCode,
        elapsedMs,
        proxyUsed: testProxy || '(直连)',
        issuer: ok ? (JSON.parse(text).issuer || 'https://auth.openai.com') : ''
      });
      return;
    }

    // 4. 启动 Sign in with ChatGPT 授权流程
    if (pathname === '/auth/start' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const existingAuth = loadAuthState();
      const { verifier, challenge } = generatePkcePair();
      const state = crypto.randomBytes(20).toString('base64url');
      const clientId = existingAuth?.clientId || 'dynamic_agent_client';

      pendingAuthSessions.set(state, {
        verifier,
        clientId,
        returnUrl: body.returnUrl || '',
        createdAt: Date.now()
      });

      // 清理 15 分钟前的过期会话
      for (const [k, v] of pendingAuthSessions) {
        if (Date.now() - v.createdAt > 15 * 60 * 1000) pendingAuthSessions.delete(k);
      }

      const authParams = new URLSearchParams({
        response_type: 'code',
        client_id: clientId,
        redirect_uri: REDIRECT_URI,
        scope: OPENAI_SCOPES,
        resource: OPENAI_RESOURCE,
        state,
        code_challenge: challenge,
        code_challenge_method: 'S256',
        ext_agent_host_id: cfg.extAgentHostId,
        agent_name_hint: AGENT_NAME_HINT
      });

      const authUrl = `${OPENAI_AUTHORIZE_URL}?${authParams.toString()}`;
      sendJson(res, 200, { ok: true, authUrl, state });
      return;
    }

    // 5. OpenAI OAuth 本地回环回调
    if (pathname === '/auth/callback' && req.method === 'GET') {
      const error = urlObj.searchParams.get('error');
      const errorDesc = urlObj.searchParams.get('error_description');
      const code = urlObj.searchParams.get('code');
      const state = urlObj.searchParams.get('state');
      const issuedClientId = urlObj.searchParams.get('client_id');

      const session = state ? pendingAuthSessions.get(state) : null;
      if (state) pendingAuthSessions.delete(state);

      if (error) {
        sendHtml(
          res,
          400,
          renderCallbackPage({
            ok: false,
            title: 'ChatGPT 授权未完成',
            message: `${error}${errorDesc ? `: ${errorDesc}` : ''}`,
            returnUrl: session?.returnUrl
          })
        );
        return;
      }

      if (!code || !session) {
        sendHtml(
          res,
          400,
          renderCallbackPage({
            ok: false,
            title: '授权会话无效或已过期',
            message: '请返回 PotSEO 页面重新点击「Sign in with ChatGPT」。',
            returnUrl: session?.returnUrl
          })
        );
        return;
      }

      const finalClientId = issuedClientId || session.clientId || 'dynamic_agent_client';
      const proxyUrl = getEffectiveProxy(cfg);
      const tokenData = await exchangeToken(
        {
          grant_type: 'authorization_code',
          code,
          redirect_uri: REDIRECT_URI,
          client_id: finalClientId,
          code_verifier: session.verifier,
          resource: OPENAI_RESOURCE
        },
        proxyUrl
      );

      const claims = decodeJwtPayload(tokenData.id_token) || {};
      const nextState = {
        clientId: tokenData.client_id || finalClientId,
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token || '',
        idToken: tokenData.id_token || '',
        email: claims.email || '',
        name: claims.name || '',
        sub: claims.sub || '',
        expiresAt: Date.now() + (Number(tokenData.expires_in) || 3600) * 1000,
        updatedAt: Date.now()
      };
      saveAuthState(nextState);

      sendHtml(
        res,
        200,
        renderCallbackPage({
          ok: true,
          title: 'ChatGPT 授权成功',
          message: `已连接账号 ${nextState.email || nextState.name || 'ChatGPT 用户'}，Token 已加密保存在本机，正在返回 PotSEO...`,
          returnUrl: session.returnUrl
        })
      );
      return;
    }

    // 6. 退出登录
    if (pathname === '/auth/logout' && req.method === 'POST') {
      clearAuthState();
      cachedModels = null;
      cachedModelsAt = 0;
      sendJson(res, 200, { ok: true });
      return;
    }

    // 7. 标准 OpenAI 兼容模型列表（优先返回账号实时模型）
    if (pathname === '/v1/models' && req.method === 'GET') {
      if (!checkLocalApiKey(req, cfg)) {
        sendJson(res, 401, { error: { message: '本地配对密钥无效，请在 PotSEO「ChatGPT 订阅直连」页复制正确密钥。' } });
        return;
      }
      const { models } = await getModelsForAccount(cfg, false);
      sendJson(res, 200, {
        object: 'list',
        data: models
      });
      return;
    }

    // 8. 标准 OpenAI Chat Completions 兼容端点（转译到 Responses API）
    if (pathname === '/v1/chat/completions' && req.method === 'POST') {
      if (!checkLocalApiKey(req, cfg)) {
        sendJson(res, 401, { error: { message: '本地配对密钥无效，请在 PotSEO「ChatGPT 订阅直连」页获取密钥。' } });
        return;
      }
      const chatBody = await readJsonBody(req);
      const accessToken = await getValidAccessToken(cfg);
      const proxyUrl = getEffectiveProxy(cfg);
      await handleChatCompletionsProxy({
        chatBody,
        accessToken,
        proxyUrl,
        res
      });
      return;
    }

    // 9. 原生 Responses API 透传端点
    if (pathname === '/v1/responses' && req.method === 'POST') {
      if (!checkLocalApiKey(req, cfg)) {
        sendJson(res, 401, { error: { message: '本地配对密钥无效。' } });
        return;
      }
      const reqBody = await readJsonBody(req);
      const accessToken = await getValidAccessToken(cfg);
      const proxyUrl = getEffectiveProxy(cfg);
      const upstreamRes = await upstreamRequest('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
          Accept: reqBody?.stream ? 'text/event-stream' : 'application/json'
        },
        body: JSON.stringify(reqBody),
        proxyUrl,
        timeoutMs: 180000
      });
      res.writeHead(upstreamRes.statusCode || 502, {
        'Content-Type': upstreamRes.headers['content-type'] || 'application/json; charset=utf-8'
      });
      upstreamRes.pipe(res);
      return;
    }

    sendJson(res, 404, { error: { message: `未找到接口: ${pathname}` } });
  } catch (err) {
    console.error(`[Bridge Error] ${req.method} ${pathname}:`, err.message);
    if (!res.headersSent) {
      sendJson(res, 500, { error: { message: err.message || '本地桥接内部错误' } });
    } else {
      res.end();
    }
  }
});

server.listen(PORT, HOST, () => {
  const cfg = loadConfig();
  const effectiveProxy = getEffectiveProxy(cfg);
  console.log('==========================================================');
  console.log('  PotSEO · ChatGPT 本地订阅直连桥接服务已启动');
  console.log('==========================================================');
  console.log(`  监听地址   : http://${HOST}:${PORT}`);
  console.log(`  兼容端点   : http://${HOST}:${PORT}/v1`);
  console.log(`  本地密钥   : ${cfg.localApiKey}`);
  console.log(`  当前代理   : ${effectiveProxy || '未检测到（直连模式）'}`);
  console.log(`  凭证目录   : ${getDataDir()}`);
  console.log('----------------------------------------------------------');
  console.log('  请保持此窗口运行，在浏览器打开 PotSEO「ChatGPT 订阅直连」页面使用。');
  console.log('==========================================================');

  if (process.argv.includes('--open')) {
    const target = process.env.POTSEO_CONSOLE_URL || 'https://potseo.com/chatgpt-bridge/';
    openBrowserUrl(target);
  }
});
