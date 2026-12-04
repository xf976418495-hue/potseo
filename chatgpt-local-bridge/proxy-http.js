import http from 'http';
import https from 'https';
import tls from 'tls';
import { execSync } from 'child_process';

/**
 * 自动探测本机系统代理（优先环境变量，其次 Windows 注册表）
 */
export function detectSystemProxy() {
  const envProxy =
    process.env.HTTPS_PROXY ||
    process.env.https_proxy ||
    process.env.HTTP_PROXY ||
    process.env.http_proxy ||
    process.env.ALL_PROXY ||
    process.env.all_proxy;

  if (envProxy && envProxy.trim()) {
    return normalizeProxyUrl(envProxy.trim());
  }

  if (process.platform === 'win32') {
    try {
      const enabledOut = execSync(
        'reg query "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings" /v ProxyEnable',
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 1500 }
      );
      if (/ProxyEnable\s+REG_DWORD\s+0x1/i.test(enabledOut)) {
        const serverOut = execSync(
          'reg query "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings" /v ProxyServer',
          { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 1500 }
        );
        const match = serverOut.match(/ProxyServer\s+REG_SZ\s+(.+)/i);
        if (match && match[1]) {
          let raw = match[1].trim();
          // 处理 "http=127.0.0.1:7890;https=127.0.0.1:7890" 格式
          if (raw.includes('=')) {
            const httpsPart = raw.split(';').find(p => /^https=/i.test(p.trim()));
            const httpPart = raw.split(';').find(p => /^http=/i.test(p.trim()));
            const chosen = httpsPart || httpPart;
            if (chosen) raw = chosen.split('=').slice(1).join('=').trim();
          }
          return normalizeProxyUrl(raw);
        }
      }
    } catch {
      // 忽略注册表读取失败
    }
  }

  return '';
}

export function normalizeProxyUrl(raw) {
  if (!raw) return '';
  const trimmed = String(raw).trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^socks/i.test(trimmed)) return trimmed;
  return `http://${trimmed}`;
}

/**
 * 通过 HTTP CONNECT 隧道建立到目标 HTTPS 主机的加密 Socket
 */
function createProxyTlsSocket(targetUrl, proxyUrl, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const proxy = new URL(normalizeProxyUrl(proxyUrl));
    if (proxy.protocol !== 'http:' && proxy.protocol !== 'https:') {
      reject(new Error(`当前仅支持 HTTP/HTTPS 代理，收到协议: ${proxy.protocol}（如使用 Clash/v2ray 请填写 HTTP 混合端口，例如 127.0.0.1:7890）`));
      return;
    }

    const proxyHost = proxy.hostname;
    const proxyPort = Number(proxy.port) || (proxy.protocol === 'https:' ? 443 : 80);
    const targetPort = Number(targetUrl.port) || 443;
    const connectHost = `${targetUrl.hostname}:${targetPort}`;

    const headers = {
      Host: connectHost,
      'Proxy-Connection': 'Keep-Alive'
    };
    if (proxy.username || proxy.password) {
      const creds = Buffer.from(
        `${decodeURIComponent(proxy.username)}:${decodeURIComponent(proxy.password)}`
      ).toString('base64');
      headers['Proxy-Authorization'] = `Basic ${creds}`;
    }

    const proxyReq = http.request({
      host: proxyHost,
      port: proxyPort,
      method: 'CONNECT',
      path: connectHost,
      headers,
      timeout: timeoutMs
    });

    proxyReq.on('connect', (res, socket) => {
      if (res.statusCode !== 200) {
        socket.destroy();
        reject(new Error(`代理 CONNECT 隧道建立失败 [HTTP ${res.statusCode}]`));
        return;
      }
      const tlsSocket = tls.connect({
        socket,
        servername: targetUrl.hostname,
        ALPNProtocols: ['http/1.1']
      });
      tlsSocket.once('secureConnect', () => resolve(tlsSocket));
      tlsSocket.once('error', (err) => reject(err));
    });

    proxyReq.on('timeout', () => {
      proxyReq.destroy();
      reject(new Error(`连接本地代理 ${proxyHost}:${proxyPort} 超时`));
    });

    proxyReq.on('error', (err) => {
      reject(new Error(`连接本地代理 ${proxyHost}:${proxyPort} 失败: ${err.message}`));
    });

    proxyReq.end();
  });
}

/**
 * 发起支持 HTTP 代理的请求，返回原生 IncomingMessage（支持流式读取）
 */
export async function upstreamRequest(urlString, options = {}) {
  const {
    method = 'GET',
    headers = {},
    body = null,
    proxyUrl = '',
    timeoutMs = 120000
  } = options;

  const target = new URL(urlString);
  const isHttps = target.protocol === 'https:';
  const effectiveProxy = normalizeProxyUrl(proxyUrl);

  const reqHeaders = { ...headers };
  let bodyBuffer = null;
  if (body !== null && body !== undefined) {
    bodyBuffer = Buffer.isBuffer(body) ? body : Buffer.from(String(body), 'utf8');
    if (!reqHeaders['Content-Length'] && !reqHeaders['content-length']) {
      reqHeaders['Content-Length'] = String(bodyBuffer.length);
    }
  }

  // 如果目标为 HTTPS 且配置了代理，通过 CONNECT 隧道
  if (isHttps && effectiveProxy) {
    const tlsSocket = await createProxyTlsSocket(target, effectiveProxy, Math.min(timeoutMs, 25000));
    return await new Promise((resolve, reject) => {
      const req = https.request(
        {
          hostname: target.hostname,
          port: Number(target.port) || 443,
          path: `${target.pathname}${target.search}`,
          method,
          headers: reqHeaders,
          createConnection: () => tlsSocket,
          timeout: timeoutMs
        },
        (res) => resolve(res)
      );
      req.on('timeout', () => {
        req.destroy(new Error('请求上游超时'));
      });
      req.on('error', reject);
      if (bodyBuffer) req.write(bodyBuffer);
      req.end();
    });
  }

  // 直连或 HTTP 代理
  return await new Promise((resolve, reject) => {
    const transport = isHttps ? https : http;
    const req = transport.request(
      {
        hostname: target.hostname,
        port: Number(target.port) || (isHttps ? 443 : 80),
        path: `${target.pathname}${target.search}`,
        method,
        headers: reqHeaders,
        timeout: timeoutMs
      },
      (res) => resolve(res)
    );
    req.on('timeout', () => {
      req.destroy(new Error('请求上游超时'));
    });
    req.on('error', reject);
    if (bodyBuffer) req.write(bodyBuffer);
    req.end();
  });
}

export async function readIncomingMessage(res) {
  const chunks = [];
  for await (const chunk of res) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}
