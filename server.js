import http from 'http';
import https from 'https';
import net from 'net';
import dns from 'dns';
import tls from 'tls';
import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import zlib from 'zlib';
import { spawn } from 'child_process';
import { Transform } from 'stream';
import { pipeline } from 'stream/promises';
import { fileURLToPath } from 'url';
import { planVideoTarget } from './video-target.js';
import { discoverUrls, checkSiteSignals, fetchPageHtml } from './health-check-service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT || 3000;
const IS_DEV = process.env.NODE_ENV === 'development';

const COPILOT_DIST = path.join(__dirname, 'gsc-seo-copilot', 'dist');
const WRITER_DIST = path.join(__dirname, 'seo-writer-pwa', 'dist');
const MEDIA_DIST = path.join(__dirname, 'media-compressor', 'dist');
const PROMPT_DIST = path.join(__dirname, 'prompt-extractor', 'dist');
const HEALTH_CHECK_DIR = path.join(__dirname, 'site-health-check');
const GSC_BOOST_DIR = path.join(__dirname, 'gsc-boost');
const SEO_PLANNER_DIR = path.join(__dirname, 'seo-planner');
const CHATGPT_BRIDGE_DIR = path.join(__dirname, 'chatgpt-bridge');
const MAX_VIDEO_UPLOAD_BYTES = Number(process.env.MAX_VIDEO_UPLOAD_BYTES) || 1024 * 1024 * 1024;
const MAX_PROXY_BODY_BYTES = Number(process.env.MAX_PROXY_BODY_BYTES) || 2 * 1024 * 1024;
const MAX_PROXY_RESPONSE_BYTES = Number(process.env.MAX_PROXY_RESPONSE_BYTES) || 20 * 1024 * 1024;
const MAX_PROXY_REDIRECTS = 5;
const BUILTIN_API_HOSTS = new Set([
  'generativelanguage.googleapis.com',
  'api.openai.com',
  'api.deepseek.com',
  'dashscope.aliyuncs.com',
  'api.x.ai',
  'open.bigmodel.cn',
  'apihub.agnes-ai.com',
  'api.siliconflow.cn',
  'api.siliconflow.com',
  'openrouter.ai',
  'api.moonshot.cn',
  'ark.cn-beijing.volces.com',
  'api.groq.com',
  'api.minimax.chat',
  // Trusted OpenAI-compatible gateway used by the shared visual-analysis config.
  'aiapi2.hopex.net'
]);
const EXTRA_API_HOSTS = new Set(
  String(process.env.PROXY_ALLOWED_HOSTS || '')
    .split(',')
    .map(value => value.trim().toLowerCase())
    .filter(Boolean)
);
const proxyRateBuckets = new Map();
const healthScanRateBuckets = new Map();

function consumeProxyQuota(req) {
  const now = Date.now();
  const windowMs = 60_000;
  const limit = Number(process.env.PROXY_RATE_LIMIT_PER_MINUTE) || 60;
  const key = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
  const current = proxyRateBuckets.get(key);
  if (!current || now - current.startedAt >= windowMs) {
    proxyRateBuckets.set(key, { startedAt: now, count: 1 });
    if (proxyRateBuckets.size > 1000) {
      for (const [bucketKey, value] of proxyRateBuckets) {
        if (now - value.startedAt >= windowMs) proxyRateBuckets.delete(bucketKey);
      }
    }
    return true;
  }
  current.count += 1;
  return current.count <= limit;
}

function consumeHealthScanQuota(req) {
  const now = Date.now();
  const windowMs = 60_000;
  const limit = Number(process.env.HEALTH_SCAN_RATE_LIMIT_PER_MINUTE) || 360;
  const key = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
  const current = healthScanRateBuckets.get(key);
  if (!current || now - current.startedAt >= windowMs) {
    healthScanRateBuckets.set(key, { startedAt: now, count: 1 });
    if (healthScanRateBuckets.size > 1000) {
      for (const [bucketKey, value] of healthScanRateBuckets) {
        if (now - value.startedAt >= windowMs) healthScanRateBuckets.delete(bucketKey);
      }
    }
    return true;
  }
  current.count += 1;
  return current.count <= limit;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.zip': 'application/zip'
};

function isPrivateAddress(address) {
  const normalized = String(address || '').toLowerCase().replace(/^::ffff:/, '');
  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    return parts[0] === 10
      || parts[0] === 127
      || parts[0] === 0
      || (parts[0] === 169 && parts[1] === 254)
      || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31)
      || (parts[0] === 192 && parts[1] === 168)
      || (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127)
      || parts[0] >= 224;
  }
  if (net.isIPv6(normalized)) {
    return normalized === '::1'
      || normalized === '::'
      || normalized.startsWith('fc')
      || normalized.startsWith('fd')
      || normalized.startsWith('fe8')
      || normalized.startsWith('fe9')
      || normalized.startsWith('fea')
      || normalized.startsWith('feb');
  }
  return true;
}

async function assertPublicTarget(targetUrl, { apiOnly = false } = {}) {
  let urlObj;
  try {
    urlObj = new URL(targetUrl);
  } catch {
    throw new Error('目标 URL 无效');
  }
  if (urlObj.protocol !== 'https:' && urlObj.protocol !== 'http:') {
    throw new Error('仅允许 HTTP/HTTPS 地址');
  }
  if (urlObj.username || urlObj.password) throw new Error('目标 URL 不允许包含账号信息');
  const hostname = urlObj.hostname.toLowerCase().replace(/\.$/, '');
  if (apiOnly && !BUILTIN_API_HOSTS.has(hostname) && !EXTRA_API_HOSTS.has(hostname)) {
    throw new Error(`API 域名 ${hostname} 未在允许列表中；自定义网关请配置 PROXY_ALLOWED_HOSTS`);
  }
  const addresses = net.isIP(hostname)
    ? [{ address: hostname }]
    : await dns.promises.lookup(hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(item => isPrivateAddress(item.address))) {
    throw new Error('禁止访问内网、回环或保留地址');
  }
  return urlObj;
}

function readLimitedBody(req, maxBytes = MAX_PROXY_BODY_BYTES, binary = false) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(Object.assign(new Error('请求体过大'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(binary ? Buffer.concat(chunks) : Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

// --- PROXY HELPER FOR DEVELOPMENT MODE WITH STATIC FALLBACK ---
function proxyRequest(req, res, targetHost, targetPort, fallbackDist = null, defaultFile = 'index.html') {
  const options = {
    hostname: targetHost,
    port: targetPort,
    path: req.url,
    method: req.method,
    headers: req.headers
  };

  const proxyReq = http.request(options, (proxyRes) => {
    res.writeHead(proxyRes.statusCode, proxyRes.headers);
    proxyRes.pipe(res, { end: true });
  });

  proxyReq.on('error', (err) => {
    console.error(`[Proxy Error] failed routing to ${targetHost}:${targetPort}: ${err.message}`);
    if (fallbackDist && fs.existsSync(fallbackDist)) {
      console.log(`[Proxy Fallback] Falling back to static build serving from: ${fallbackDist}`);
      let subPath = req.url.split('?')[0];
      if (subPath.startsWith('/copilot/')) subPath = subPath.substring('/copilot/'.length);
      else if (subPath.startsWith('/writer/')) subPath = subPath.substring('/writer/'.length);
      else if (subPath.startsWith('/media/')) subPath = subPath.substring('/media/'.length);
      else if (subPath.startsWith('/prompt/')) subPath = subPath.substring('/prompt/'.length);
      serveStatic(fallbackDist, subPath, defaultFile, res);
    } else {
      res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`Bad Gateway: Dev server at http://${targetHost}:${targetPort} is not running. Please make sure the app dev process is started using start-workspace.bat.`);
    }
  });

  req.pipe(proxyReq, { end: true });
}

// --- STATIC FILES SERVING WITH SPA FALLBACK ---
function serveStatic(baseDir, reqPath, defaultFile, res) {
  const rootPath = path.resolve(baseDir);
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(String(reqPath || '').replace(/\\/g, '/'));
  } catch {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('400 Bad Request');
    return;
  }
  let filePath = path.resolve(rootPath, decodedPath.replace(/^\/+/, ''));
  if (reqPath.endsWith('/') || reqPath === '') {
    filePath = path.resolve(filePath, defaultFile);
  }
  if (
    decodedPath.split(/[\\/]/).some(segment => segment.startsWith('.')) ||
    (filePath !== rootPath && !filePath.startsWith(`${rootPath}${path.sep}`))
  ) {
    res.statusCode = 403;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('403 Forbidden');
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      // Fallback to default SPA file
      const fallbackPath = path.join(baseDir, defaultFile);
      fs.stat(fallbackPath, (fallbackErr, fallbackStats) => {
        if (fallbackErr || !fallbackStats.isFile()) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end('404 Not Found');
          return;
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        fs.createReadStream(fallbackPath).pipe(res);
      });
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.statusCode = 200;
    res.setHeader('Content-Type', contentType);

    // HTML 与未带内容哈希的 JS/CSS（如 global-header.js / app.js）禁止浏览器与 CDN 缓存，
    // 确保每次更新上线后用户普通刷新即可立即看到新版；仅 Vite /assets/ 下带哈希的资源永久缓存。
    const fileName = path.basename(filePath);
    const inAssetsDir = filePath.split(path.sep).includes('assets');
    const isHashedAsset = inAssetsDir && /[-.][A-Za-z0-9_-]{8,}\.(?:js|mjs|css)$/i.test(fileName);
    if (ext === '.html') {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('CDN-Cache-Control', 'no-store');
      res.setHeader('Cloudflare-CDN-Cache-Control', 'no-store');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    } else if (isHashedAsset) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    } else if (['.webp', '.png', '.jpg', '.jpeg', '.gif', '.svg', '.ico'].includes(ext)) {
      res.setHeader('Cache-Control', 'public, max-age=86400');
    } else if (['.js', '.css', '.mjs', '.webmanifest'].includes(ext)) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('CDN-Cache-Control', 'no-store');
      res.setHeader('Cloudflare-CDN-Cache-Control', 'no-store');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }

    fs.createReadStream(filePath).pipe(res);
  });
}

// --- PROXY TUNNEL & HTTPS REQUEST HELPER ---
function getSystemProxy() {
  return process.env.HTTPS_PROXY || process.env.HTTP_PROXY || process.env.https_proxy || process.env.http_proxy || process.env.ALL_PROXY || null;
}

function createConnectTunnel(proxyUrlStr, targetHost, targetPort) {
  return new Promise((resolve, reject) => {
    try {
      const proxyUrl = new URL(proxyUrlStr);
      const req = http.request({
        hostname: proxyUrl.hostname,
        port: proxyUrl.port || 80,
        method: 'CONNECT',
        path: `${targetHost}:${targetPort}`,
        headers: {
          Host: `${targetHost}:${targetPort}`
        }
      });

      req.on('connect', (res, socket) => {
        if (res.statusCode === 200) {
          resolve(socket);
        } else {
          reject(new Error(`Proxy CONNECT failed with status: ${res.statusCode}`));
        }
      });

      req.on('error', reject);
      req.end();
    } catch (err) {
      reject(err);
    }
  });
}

function httpsRequest(targetUrl, method = 'GET', headers = {}, body = null, timeoutMs = 60000) {
  return new Promise(async (resolve, reject) => {
    try {
      const urlObj = new URL(targetUrl);
      const isHttps = urlObj.protocol === 'https:';
      const targetPort = urlObj.port || (isHttps ? 443 : 80);
      const proxyStr = getSystemProxy();

      let client = isHttps ? https : http;
      let options = {
        hostname: urlObj.hostname,
        port: targetPort,
        path: urlObj.pathname + urlObj.search,
        method: method,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
          ...headers
        }
      };

      if (body) {
        options.headers['Content-Length'] = Buffer.byteLength(body);
      }

      // If system proxy exists and target is HTTPS, tunnel through it
      if (proxyStr && isHttps) {
        try {
          const rawSocket = await createConnectTunnel(proxyStr, urlObj.hostname, targetPort);
          const secureSocket = tls.connect({
            socket: rawSocket,
            servername: urlObj.hostname
          });
          options.createConnection = () => secureSocket;
        } catch (proxyErr) {
          console.warn(`[Proxy Tunnel Warning] Tunnel failed: ${proxyErr.message}, falling back to direct connection.`);
        }
      }

      const req = client.request(options, (res) => {
        let data = [];
        let size = 0;
        res.on('data', chunk => {
          size += chunk.length;
          if (size > MAX_PROXY_RESPONSE_BYTES) {
            res.destroy(new Error('远程响应超过允许大小'));
            return;
          }
          data.push(chunk);
        });
        res.on('end', () => {
          const resBody = Buffer.concat(data).toString('utf-8');
          resolve({ statusCode: res.statusCode, body: resBody });
        });
        res.on('error', reject);
      });

      req.setTimeout(timeoutMs, () => {
        req.destroy(new Error('API 请求网络超时 (请检查网络/代理或切换为 DeepSeek/通义千问等国内免梯模型)'));
      });

      req.on('error', reject);
      if (body) req.write(body);
      req.end();
    } catch (err) {
      reject(err);
    }
  });
}

// --- URL SCRAPER PROXY HELPER WITH CLOUDFLARE BYPASS HEADERS & GZIP SUPPORT ---
async function scrapeUrl(targetUrl, redirectCount = 0) {
  await assertPublicTarget(targetUrl);
  if (redirectCount > MAX_PROXY_REDIRECTS) throw new Error('目标地址重定向次数过多');
  return new Promise((resolve, reject) => {
    try {
      const urlObj = new URL(targetUrl);
      const client = urlObj.protocol === 'https:' ? https : http;

      const headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9,zh-CN;q=0.8,zh;q=0.7',
        'Accept-Encoding': 'gzip, deflate',
        'Cache-Control': 'max-age=0',
        'Sec-Ch-Ua': '"Chromium";v="122", "Not(A:Brand";v="24", "Google Chrome";v="122"',
        'Sec-Ch-Ua-Mobile': '?0',
        'Sec-Ch-Ua-Platform': '"Windows"',
        'Sec-Fetch-Dest': 'document',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Site': 'none',
        'Sec-Fetch-User': '?1',
        'Upgrade-Insecure-Requests': '1',
        'Referer': urlObj.origin + '/'
      };

      const req = client.get(targetUrl, { headers }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          scrapeUrl(new URL(res.headers.location, targetUrl).toString(), redirectCount + 1).then(resolve, reject);
          return;
        }

        let stream = res;
        const encoding = res.headers['content-encoding'];
        if (encoding === 'gzip') {
          stream = res.pipe(zlib.createGunzip());
        } else if (encoding === 'deflate') {
          stream = res.pipe(zlib.createInflate());
        }

        let data = [];
        let size = 0;
        stream.on('data', chunk => {
          size += chunk.length;
          if (size > MAX_PROXY_RESPONSE_BYTES) {
            stream.destroy(new Error('远程页面超过允许大小'));
            return;
          }
          data.push(chunk);
        });
        stream.on('end', () => {
          resolve(Buffer.concat(data).toString('utf-8'));
        });
        stream.on('error', reject);
      });
      req.on('error', reject);
    } catch (err) {
      reject(err);
    }
  });
}

async function fetchMediaBinary(targetUrl, res, redirectCount = 0) {
  await assertPublicTarget(targetUrl);
  if (redirectCount > MAX_PROXY_REDIRECTS) throw new Error('目标地址重定向次数过多');
  return new Promise((resolve, reject) => {
    try {
      const urlObj = new URL(targetUrl);
      const client = urlObj.protocol === 'https:' ? https : http;
      const req = client.get(targetUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
          'Accept': '*/*',
          'Referer': urlObj.origin + '/'
        }
      }, (remoteRes) => {
        if (remoteRes.statusCode >= 300 && remoteRes.statusCode < 400 && remoteRes.headers.location) {
          remoteRes.resume();
          fetchMediaBinary(new URL(remoteRes.headers.location, targetUrl).toString(), res, redirectCount + 1).then(resolve, reject);
          return;
        }
        const contentLength = Number(remoteRes.headers['content-length'] || 0);
        if (contentLength > MAX_PROXY_RESPONSE_BYTES) {
          remoteRes.resume();
          reject(new Error('远程媒体超过允许大小'));
          return;
        }
        res.statusCode = remoteRes.statusCode || 200;
        res.setHeader('Content-Type', remoteRes.headers['content-type'] || 'application/octet-stream');
        if (remoteRes.headers['content-length']) {
          res.setHeader('Content-Length', remoteRes.headers['content-length']);
        }
        let streamedBytes = 0;
        remoteRes.on('data', chunk => {
          streamedBytes += chunk.length;
          if (streamedBytes > MAX_PROXY_RESPONSE_BYTES) remoteRes.destroy(new Error('远程媒体超过允许大小'));
        });
        remoteRes.pipe(res);
        resolve();
      });
      req.on('error', (err) => {
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: err.message }));
        }
        resolve();
      });
    } catch (err) {
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: err.message }));
      }
      resolve();
    }
  });
}

function videoCrfForQuality(quality, format) {
  const normalized = Math.min(1, Math.max(0.1, Number(quality) || 0.9));
  if (format === 'webm') {
    return Number(Math.max(18, Math.min(40, 78 - (60 * normalized))).toFixed(1));
  }
  return Number(Math.max(16, Math.min(30, 54 - (40 * normalized))).toFixed(1));
}

function resolveFfmpegExecutable() {
  const executableName = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  const candidates = [
    process.env.FFMPEG_PATH,
    path.join(__dirname, 'ffmpeg', 'bin', executableName),
    path.join(__dirname, 'ffmpeg-9.0.1-essentials_build', 'bin', executableName),
    path.join(__dirname, 'offline-ffmpeg', 'ffmpeg', 'bin', executableName),
    path.join(__dirname, executableName)
  ].filter(Boolean);
  return candidates.find(candidate => fs.existsSync(candidate)) || 'ffmpeg';
}

function runFfmpeg(args, { timeoutMs = 30 * 60 * 1000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(resolveFfmpegExecutable(), args, { windowsHide: true });
    let stderr = '';
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, timeoutMs);
    timer.unref();

    child.stderr.on('data', chunk => {
      stderr = (stderr + chunk.toString()).slice(-12000);
    });
    child.on('error', error => {
      clearTimeout(timer);
      if (error.code === 'ENOENT') {
        const unavailable = new Error('服务器尚未安装 FFmpeg');
        unavailable.code = 'FFMPEG_UNAVAILABLE';
        reject(unavailable);
        return;
      }
      reject(error);
    });
    child.on('close', code => {
      clearTimeout(timer);
      if (timedOut) { reject(new Error('视频处理超过 30 分钟，已停止，请选择极速或降低分辨率后重试')); return; }
      if (code === 0) {
        resolve(stderr);
      } else {
        reject(new Error(`FFmpeg 压缩失败（退出码 ${code}）：${stderr}`));
      }
    });
  });
}

const compressionJobs = new Map();

function handleCompressionJob(req, res, reqUrl) {
  const match = new URL(reqUrl, 'http://localhost').pathname.match(/^\/api\/media\/compression-jobs\/([a-f0-9-]+)(\/result)?$/);
  const job = match && compressionJobs.get(match[1]);
  res.setHeader('Cache-Control', 'no-store');
  if (!job) {
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: '压缩任务不存在或已过期；服务器重启后需要重新压缩' }));
    return;
  }
  if (!match[2]) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ status: job.status, error: job.error, size: job.size }));
    return;
  }
  if (job.status !== 'done') {
    res.writeHead(409, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: job.error || '视频仍在压缩，请稍候' }));
    return;
  }
  res.writeHead(200, { 'Content-Type': job.format === 'webm' ? 'video/webm' : 'video/mp4', 'Content-Length': job.size, 'X-Video-Encoder': 'ffmpeg', ...(job.crf === null ? {} : { 'X-Video-Crf': String(job.crf) }) });
  const stream = fs.createReadStream(job.outputPath);
  stream.on('error', error => { console.error('[Video Job Download]', error); res.destroy(error); });
  res.on('close', () => stream.destroy());
  stream.pipe(res);
}

async function handleVideoCompression(req, res, reqUrl) {
  const query = new URL(reqUrl, `http://${req.headers.host}`).searchParams;
  const quality = Math.min(1, Math.max(0.1, Number(query.get('quality')) || 0.9));
  const format = query.get('format') === 'webm' ? 'webm' : 'mp4';
  const targetMB = Number(query.get('targetMB') || 0);
  const speed = ['veryfast', 'fast', 'medium'].includes(query.get('speed')) ? query.get('speed') : 'fast';
  const maxWidth = Math.max(0, Math.min(7680, Number.parseInt(query.get('maxWidth') || '0', 10) || 0));
  const jobId = crypto.randomUUID();
  const inputPath = path.join(os.tmpdir(), `media-input-${jobId}`);
  const outputPath = path.join(os.tmpdir(), `media-output-${jobId}.${format}`);
  let cleanedUp = false;
  const cleanup = async () => {
    if (cleanedUp) return;
    cleanedUp = true;
    await Promise.allSettled([
      fs.promises.rm(inputPath, { force: true }),
      fs.promises.rm(outputPath, { force: true })
    ]);
  };

  try {
    let uploadedBytes = 0;
    const limiter = new Transform({
      transform(chunk, encoding, callback) {
        uploadedBytes += chunk.length;
        if (uploadedBytes > MAX_VIDEO_UPLOAD_BYTES) {
          const error = new Error('视频文件超过服务器允许的上传大小');
          error.code = 'UPLOAD_TOO_LARGE';
          callback(error);
          return;
        }
        callback(null, chunk);
      }
    });
    await pipeline(req, limiter, fs.createWriteStream(inputPath, { flags: 'wx' }));
    if (uploadedBytes === 0) {
      const error = new Error('没有收到视频文件');
      error.code = 'EMPTY_UPLOAD';
      throw error;
    }

    if (compressionJobs.size >= 30 || [...compressionJobs.values()].filter(job => job.status === 'processing').length >= 2) {
      const error = new Error('服务器正在处理其他视频，请稍后再试');
      error.code = 'VIDEO_BUSY';
      throw error;
    }

    const encode = async () => {
    if (!Number.isFinite(targetMB) || targetMB < 0 || targetMB > 1024) {
      throw new Error('目标大小必须在 0.01 到 1024 MB 之间，留空为按品质压缩');
    }
    let targetPlan;
    const targetBytes = Math.floor(targetMB * 1000000);
    if (targetMB > 0) {
      const metadata = await runFfmpeg(['-hide_banner', '-i', inputPath, '-map', '0:v:0', '-t', '0', '-f', 'null', '-']);
      const time = metadata.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
      const dimensions = metadata.match(/Video:[^\r\n]*?\b(\d{2,5})x(\d{2,5})\b/);
      if (!time || !dimensions) throw new Error('无法读取视频时长或分辨率，无法按目标大小压缩');
      targetPlan = planVideoTarget({ targetBytes, duration: Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3]), width: Number(dimensions[1]), height: Number(dimensions[2]), maxWidth });
    }
    const crf = videoCrfForQuality(quality, format);
    const args = ['-hide_banner', '-loglevel', 'error', '-y', '-threads', '2', '-filter_threads', '2', '-i', inputPath, '-map', '0:v:0', '-map', targetPlan ? '0:a:0?' : '0:a?'];
    if (targetPlan) {
      args.push('-vf', `scale=${targetPlan.width}:${targetPlan.height}`, '-r', '24');
    } else if (maxWidth > 0) {
      args.push('-vf', `scale=min(${maxWidth}\\,iw):-2`);
    }

    if (format === 'webm') {
      args.push(
        '-c:v', 'libvpx-vp9', '-crf', String(crf), '-b:v', '0',
        '-row-mt', '1', '-deadline', 'good', '-cpu-used', speed === 'medium' ? '1' : speed === 'fast' ? '3' : '5', '-c:a', 'libopus', '-b:a', '160k'
      );
    } else {
      args.push(
        '-c:v', 'libx264', '-preset', speed, '-crf', String(crf),
        '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k',
        '-movflags', '+faststart'
      );
    }
    if (targetPlan) {
      // Remove constant quality and replace the existing rate options.
      for (const flag of ['-crf', '-b:v', '-b:a']) {
        const index = args.indexOf(flag);
        if (index >= 0) args.splice(index, 2);
      }
      args.push('-b:v', String(targetPlan.videoBitrate), '-b:a', String(targetPlan.audioBitrate), '-ac', '2');
    }
    args.push('-threads', '2', '-map_metadata', '0', outputPath);

    await runFfmpeg(args);
    let stats = await fs.promises.stat(outputPath);
    for (let attempt = 0; targetPlan && stats.size > targetBytes && attempt < 2; attempt++) {
      const rateIndex = args.indexOf('-b:v') + 1;
      args[rateIndex] = String(Math.max(16000, Math.floor(Number(args[rateIndex]) * targetBytes / stats.size * 0.85)));
      await runFfmpeg(args);
      stats = await fs.promises.stat(outputPath);
    }
    if (targetPlan && stats.size > targetBytes) throw new Error('此视频无法在当前条件下压到目标大小，请提高目标 MB');
      return { stats, crf, targetPlan };
    };
    if (query.get('async') === '1') {
      const job = { status: 'processing', outputPath, format, cleanup };
      compressionJobs.set(jobId, job);
      res.writeHead(202, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ jobId }));
      void encode().then(({ stats, crf, targetPlan }) => {
        Object.assign(job, { status: 'done', size: stats.size, crf: targetPlan ? null : crf });
        console.log('[Video Job Completed]', jobId, stats.size);
      }).catch(async error => {
        console.error('[Video Job Failed]', jobId, error);
        Object.assign(job, { status: 'failed', error: error.message });
        await cleanup();
      }).finally(() => {
        setTimeout(() => { compressionJobs.delete(jobId); void cleanup(); }, 60 * 60 * 1000).unref();
      });
      return;
    }
    const { stats, crf, targetPlan } = await encode();
    res.statusCode = 200;
    res.setHeader('Content-Type', format === 'webm' ? 'video/webm' : 'video/mp4');
    res.setHeader('Content-Length', stats.size);
    res.setHeader('Content-Disposition', `attachment; filename="compressed.${format}"`);
    res.setHeader('X-Video-Encoder', 'ffmpeg');
    if (!targetPlan) res.setHeader('X-Video-Crf', String(crf));

    const outputStream = fs.createReadStream(outputPath);
    outputStream.on('error', error => {
      console.error('[Video Compression Stream Error]', error);
      if (!res.headersSent) res.statusCode = 500;
      res.end();
    });
    res.on('close', () => { void cleanup(); });
    outputStream.pipe(res);
  } catch (error) {
    console.error('[Video Processing Failed]', jobId, error);
    await cleanup();
    if (res.headersSent) {
      res.end();
      return;
    }
    if (error.code === 'VIDEO_BUSY') res.statusCode = 429;
    else if (error.code === 'UPLOAD_TOO_LARGE') res.statusCode = 413;
    else if (error.code === 'EMPTY_UPLOAD') res.statusCode = 400;
    else if (error.code === 'FFMPEG_UNAVAILABLE') res.statusCode = 503;
    else res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: error.message }));
  }
}

async function handleVideoCrop(req, res, reqUrl) {
  const query = new URL(reqUrl, `http://${req.headers.host}`).searchParams;
  const cropX = Math.max(0, Number.parseInt(query.get('cropX') || '0', 10) || 0);
  const cropY = Math.max(0, Number.parseInt(query.get('cropY') || '0', 10) || 0);
  const cropW = Math.max(2, Number.parseInt(query.get('cropW') || '2', 10) || 2);
  const cropH = Math.max(2, Number.parseInt(query.get('cropH') || '2', 10) || 2);
  const startTime = Math.max(0, Number(query.get('startTime')) || 0);
  const endTime = Math.max(startTime + 0.2, Number(query.get('endTime')) || startTime + 0.2);
  const speedRate = Math.max(0.5, Math.min(2, Number(query.get('speedRate')) || 1));
  const fps = Math.max(12, Math.min(60, Number.parseInt(query.get('fps') || '30', 10) || 30));
  const quality = Math.min(1, Math.max(0.1, Number(query.get('quality')) || 0.9));
  const jobId = crypto.randomUUID();
  const inputPath = path.join(os.tmpdir(), `media-crop-input-${jobId}`);
  const outputPath = path.join(os.tmpdir(), `media-crop-output-${jobId}.mp4`);
  let cleanedUp = false;
  const cleanup = async () => {
    if (cleanedUp) return;
    cleanedUp = true;
    await Promise.allSettled([
      fs.promises.rm(inputPath, { force: true }),
      fs.promises.rm(outputPath, { force: true })
    ]);
  };

  try {
    let uploadedBytes = 0;
    const limiter = new Transform({
      transform(chunk, encoding, callback) {
        uploadedBytes += chunk.length;
        if (uploadedBytes > MAX_VIDEO_UPLOAD_BYTES) {
          const error = new Error('视频文件超过服务器允许的上传大小');
          error.code = 'UPLOAD_TOO_LARGE';
          callback(error);
          return;
        }
        callback(null, chunk);
      }
    });
    await pipeline(req, limiter, fs.createWriteStream(inputPath, { flags: 'wx' }));
    if (uploadedBytes === 0) {
      const error = new Error('没有收到视频文件');
      error.code = 'EMPTY_UPLOAD';
      throw error;
    }

    const clipDuration = endTime - startTime;
    const crf = videoCrfForQuality(quality, 'mp4');
    const videoFilter = `crop=${cropW}:${cropH}:${cropX}:${cropY},setpts=PTS/${speedRate},fps=${fps}`;
    const args = [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-ss', String(startTime), '-t', String(clipDuration), '-i', inputPath,
      '-map', '0:v:0', '-map', '0:a?',
      '-vf', videoFilter, '-af', `atempo=${speedRate}`,
      '-c:v', 'libx264', '-preset', 'medium', '-crf', String(crf),
      '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k',
      '-movflags', '+faststart', '-map_metadata', '0', outputPath
    ];

    await runFfmpeg(args);
    const stats = await fs.promises.stat(outputPath);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Length', stats.size);
    res.setHeader('Content-Disposition', 'attachment; filename="cropped.mp4"');
    res.setHeader('X-Video-Encoder', 'ffmpeg');
    res.setHeader('X-Video-Speed', String(speedRate));

    const outputStream = fs.createReadStream(outputPath);
    outputStream.on('error', error => {
      console.error('[Video Crop Stream Error]', error);
      if (!res.headersSent) res.statusCode = 500;
      res.end();
    });
    res.on('close', () => { void cleanup(); });
    outputStream.pipe(res);
  } catch (error) {
    await cleanup();
    if (res.headersSent) {
      res.end();
      return;
    }
    if (error.code === 'UPLOAD_TOO_LARGE') res.statusCode = 413;
    else if (error.code === 'EMPTY_UPLOAD') res.statusCode = 400;
    else if (error.code === 'FFMPEG_UNAVAILABLE') res.statusCode = 503;
    else res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: error.message }));
  }
}

async function receiveVideoSplicePayload(req, tempDir) {
  let uploadedBytes = 0;
  let headerLength = null;
  let headerBuffer = Buffer.alloc(0);
  let manifest = null;
  let clipIndex = 0;
  let remainingBytes = 0;
  let outputStream = null;
  const inputPaths = [];

  const openNextClip = () => {
    if (!manifest || clipIndex >= manifest.clips.length) return;
    const clip = manifest.clips[clipIndex];
    remainingBytes = clip.size;
    const inputPath = path.join(tempDir, `clip-${String(clipIndex).padStart(3, '0')}.input`);
    inputPaths.push(inputPath);
    outputStream = fs.createWriteStream(inputPath, { flags: 'wx' });
  };

  const finishCurrentStream = () => new Promise((resolve, reject) => {
    if (!outputStream) return resolve();
    outputStream.once('error', reject);
    outputStream.end(resolve);
  });

  const writePayload = async (data) => {
    let offset = 0;
    while (offset < data.length) {
      if (!outputStream || remainingBytes <= 0) {
        throw new Error('拼接上传数据长度与清单不一致');
      }
      const writeLength = Math.min(remainingBytes, data.length - offset);
      const piece = data.subarray(offset, offset + writeLength);
      if (!outputStream.write(piece)) {
        await new Promise((resolve, reject) => {
          const onDrain = () => {
            outputStream.removeListener('error', onError);
            resolve();
          };
          const onError = (error) => {
            outputStream.removeListener('drain', onDrain);
            reject(error);
          };
          outputStream.once('drain', onDrain);
          outputStream.once('error', onError);
        });
      }
      offset += writeLength;
      remainingBytes -= writeLength;
      if (remainingBytes === 0) {
        await finishCurrentStream();
        outputStream = null;
        clipIndex += 1;
        openNextClip();
      }
    }
  };

  for await (const chunk of req) {
    uploadedBytes += chunk.length;
    if (uploadedBytes > MAX_VIDEO_UPLOAD_BYTES) {
      const error = new Error('视频文件总大小超过服务器允许的上传大小');
      error.code = 'UPLOAD_TOO_LARGE';
      throw error;
    }

    let data = chunk;
    if (!manifest) {
      headerBuffer = Buffer.concat([headerBuffer, data]);
      if (headerLength === null && headerBuffer.length >= 4) {
        headerLength = headerBuffer.readUInt32BE(0);
        if (headerLength <= 0 || headerLength > 1024 * 1024) {
          throw new Error('无效的拼接任务清单');
        }
      }
      if (headerLength === null || headerBuffer.length < 4 + headerLength) continue;

      manifest = JSON.parse(headerBuffer.subarray(4, 4 + headerLength).toString('utf8'));
      if (!Array.isArray(manifest.clips) || manifest.clips.length < 1 || manifest.clips.length > 50) {
        throw new Error('拼接片段数量必须为 1 到 50 个');
      }
      for (const clip of manifest.clips) {
        clip.size = Number(clip.size);
        if (!Number.isSafeInteger(clip.size) || clip.size <= 0) throw new Error('拼接片段大小无效');
      }
      data = headerBuffer.subarray(4 + headerLength);
      headerBuffer = Buffer.alloc(0);
      openNextClip();
    }

    if (data.length > 0) await writePayload(data);
  }

  if (!manifest || clipIndex !== manifest.clips.length || remainingBytes !== 0) {
    throw new Error('拼接视频上传不完整');
  }
  return { manifest, inputPaths };
}

async function videoHasAudio(inputPath) {
  try {
    await runFfmpeg([
      '-hide_banner', '-loglevel', 'error', '-i', inputPath,
      '-t', '0.05', '-map', '0:a:0', '-f', 'null', '-'
    ]);
    return true;
  } catch (_) {
    return false;
  }
}

async function handleVideoSplice(req, res) {
  const jobId = crypto.randomUUID();
  const tempDir = path.join(os.tmpdir(), `media-splice-${jobId}`);
  const outputPath = path.join(tempDir, 'spliced.mp4');
  let cleanedUp = false;
  const cleanup = async () => {
    if (cleanedUp) return;
    cleanedUp = true;
    await fs.promises.rm(tempDir, { recursive: true, force: true });
  };

  try {
    await fs.promises.mkdir(tempDir, { recursive: false });
    const { manifest, inputPaths } = await receiveVideoSplicePayload(req, tempDir);
    const ratioSizes = {
      '9:16': [1080, 1920], '16:9': [1920, 1080], '1:1': [1080, 1080],
      '4:3': [1440, 1080], '3:4': [1080, 1440], '3:2': [1620, 1080], '2:3': [1080, 1620]
    };
    const [outW, outH] = ratioSizes[manifest.targetRatio] || [1080, 1920];
    const fps = Math.max(12, Math.min(60, Number(manifest.fps) || 30));
    const fitMode = manifest.fitMode === 'contain' ? 'contain' : 'cover';
    const qualityMode = ['source', 'balanced', 'lossless'].includes(manifest.quality)
      ? manifest.quality
      : 'source';
    const quality = qualityMode === 'balanced' ? 0.75 : 1;
    const filterParts = [];
    const concatInputs = [];
    const args = ['-hide_banner', '-loglevel', 'error', '-y'];

    inputPaths.forEach(inputPath => args.push('-i', inputPath));
    const audioFlags = [];
    for (const inputPath of inputPaths) audioFlags.push(await videoHasAudio(inputPath));

    manifest.clips.forEach((clip, index) => {
      const start = Math.max(0, Number(clip.startTime) || 0);
      const end = Math.max(start + 0.1, Number(clip.endTime) || start + 0.1);
      const sourceDuration = end - start;
      const speedRate = Math.max(0.5, Math.min(2, Number(clip.speedRate) || 1));
      const outputDuration = sourceDuration / speedRate;
      const fitFilter = fitMode === 'contain'
        ? `scale=${outW}:${outH}:force_original_aspect_ratio=decrease,pad=${outW}:${outH}:(ow-iw)/2:(oh-ih)/2:black`
        : `scale=${outW}:${outH}:force_original_aspect_ratio=increase,crop=${outW}:${outH}`;
      filterParts.push(
        `[${index}:v]trim=start=${start}:end=${end},setpts=(PTS-STARTPTS)/${speedRate},${fitFilter},fps=${fps},format=yuv420p[v${index}]`
      );
      if (audioFlags[index]) {
        filterParts.push(
          `[${index}:a]atrim=start=${start}:end=${end},asetpts=PTS-STARTPTS,atempo=${speedRate},aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo[a${index}]`
        );
      } else {
        filterParts.push(
          `anullsrc=r=48000:cl=stereo,atrim=duration=${outputDuration},asetpts=PTS-STARTPTS[a${index}]`
        );
      }
      concatInputs.push(`[v${index}][a${index}]`);
    });
    filterParts.push(`${concatInputs.join('')}concat=n=${manifest.clips.length}:v=1:a=1[outv][outa]`);

    args.push(
      '-filter_complex', filterParts.join(';'),
      '-map', '[outv]', '-map', '[outa]',
      '-c:v', 'libx264', '-preset', 'medium'
    );
    if (qualityMode === 'source') {
      const weightedBitrate = manifest.clips.reduce((sum, clip) => {
        const fullDuration = Math.max(0.1, Number(clip.fullDuration) || Number(clip.endTime) || 0.1);
        const sourceBitrate = (Number(clip.size) * 8) / fullDuration;
        const outputDuration = Math.max(0.1, (Number(clip.endTime) - Number(clip.startTime)) / (Number(clip.speedRate) || 1));
        return sum + (sourceBitrate * outputDuration);
      }, 0) / Math.max(0.1, manifest.clips.reduce((sum, clip) => (
        sum + Math.max(0.1, (Number(clip.endTime) - Number(clip.startTime)) / (Number(clip.speedRate) || 1))
      ), 0));
      // Reserve room for the 128 kbps AAC track so total output bitrate stays
      // close to the source container bitrate instead of exceeding it.
      const targetBitrate = Math.round(Math.max(500_000, Math.min(20_000_000, weightedBitrate - 128_000)));
      args.push(
        '-b:v', String(targetBitrate),
        '-maxrate', String(Math.round(targetBitrate * 1.35)),
        '-bufsize', String(targetBitrate * 2)
      );
    } else {
      args.push('-crf', String(videoCrfForQuality(quality, 'mp4')));
    }
    args.push(
      '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', qualityMode === 'source' ? '128k' : '192k',
      '-movflags', '+faststart', outputPath
    );
    await runFfmpeg(args);

    const stats = await fs.promises.stat(outputPath);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Length', stats.size);
    res.setHeader('Content-Disposition', 'attachment; filename="spliced.mp4"');
    res.setHeader('X-Video-Encoder', 'ffmpeg');
    res.setHeader('X-Video-Width', String(outW));
    res.setHeader('X-Video-Height', String(outH));
    const outputStream = fs.createReadStream(outputPath);
    outputStream.on('error', error => {
      console.error('[Video Splice Stream Error]', error);
      if (!res.headersSent) res.statusCode = 500;
      res.end();
    });
    res.on('close', () => { void cleanup(); });
    outputStream.pipe(res);
  } catch (error) {
    await cleanup();
    if (res.headersSent) return res.end();
    if (error.code === 'UPLOAD_TOO_LARGE') res.statusCode = 413;
    else if (error.code === 'FFMPEG_UNAVAILABLE') res.statusCode = 503;
    else res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: error.message }));
  }
}

// Slow WebP encoding spends more CPU finding a smaller representation at the
// requested quality. Scaling is controlled by the visible image size setting.
async function handleImageCompression(req, res, reqUrl) {
  const query = new URL(reqUrl, 'http://localhost').searchParams;
  const maxEdge = Math.max(0, Math.min(8192, Number.parseInt(query.get('maxEdge') || '0', 10) || 0));
  const quality = Math.min(1, Math.max(0.1, Number(query.get('quality')) || 0.8));
  const folder = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'image-compress-'));
  try {
    const input = path.join(folder, 'source');
    const output = path.join(folder, 'result.webp');
    const body = await readLimitedBody(req, 40 * 1024 * 1024, true);
    if (!body.length) throw new Error('没有收到图片');
    await fs.promises.writeFile(input, body);
    await runFfmpeg(['-hide_banner', '-loglevel', 'error', '-y', '-max_pixels', '40000000', '-i', input,
      '-frames:v', '1', ...(maxEdge ? ['-vf', `scale=w='max(1,round(iw*min(1,${maxEdge}/max(iw,ih))))':h='max(1,round(ih*min(1,${maxEdge}/max(iw,ih))))'`] : []),
      '-c:v', 'libwebp', '-quality', String(quality * 100),
      '-compression_level', '6', output], { timeoutMs: 60000 });
    const result = await fs.promises.readFile(output);
    res.writeHead(200, { 'Content-Type': 'image/webp', 'Content-Length': result.length, 'Cache-Control': 'no-store' });
    res.end(result);
  } catch (error) {
    res.writeHead(error.code === 'FFMPEG_UNAVAILABLE' ? 503 : 400, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: '图片精细编码失败，请稍后重试' }));
  } finally {
    await fs.promises.rm(folder, { recursive: true, force: true });
  }
}

// --- CREATE SERVER ---
const server = http.createServer(async (req, res) => {
  // APIs are consumed by the same portal. Do not expose credential-bearing
  // proxy routes to arbitrary third-party origins.
  const requestOrigin = req.headers.origin;
  if (requestOrigin) {
    try {
      const originHost = new URL(requestOrigin).host;
      const requestHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
      const isLocalDevOrigin = IS_DEV && /^(?:localhost|127\.0\.0\.1):\d+$/.test(originHost);
      if (originHost === requestHost || isLocalDevOrigin) {
        res.setHeader('Access-Control-Allow-Origin', requestOrigin);
        res.setHeader('Vary', 'Origin');
      }
    } catch {
      // Invalid Origin headers receive no CORS permission.
    }
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, DELETE');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, X-Internal-Links-Token');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const reqUrl = req.url;

  if (reqUrl.split('?')[0] === '/api/media/compress-image' && req.method === 'POST') {
    await handleImageCompression(req, res, reqUrl);
    return;
  }

  if (
    (reqUrl.startsWith('/api/proxy') || reqUrl.startsWith('/api/media/fetch-url') || reqUrl.startsWith('/api/llm/proxy'))
    && !consumeProxyQuota(req)
  ) {
    res.statusCode = 429;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: '请求过于频繁，请稍后再试' }));
    return;
  }

  if (reqUrl.startsWith('/api/media/compression-jobs/') && req.method === 'GET') {
    handleCompressionJob(req, res, reqUrl);
    return;
  }

  // --- API ROUTE: CONSTANT-QUALITY VIDEO COMPRESSION VIA FFMPEG ---
  if (reqUrl.startsWith('/api/media/compress-video') && req.method === 'POST') {
    await handleVideoCompression(req, res, reqUrl);
    return;
  }

  // --- API ROUTE: VIDEO CROP, TRIM AND SPEED VIA FFMPEG ---
  if (reqUrl.startsWith('/api/media/crop-video') && req.method === 'POST') {
    await handleVideoCrop(req, res, reqUrl);
    return;
  }

  // --- API ROUTE: MULTI-CLIP TRIM, SPEED AND CONCAT VIA FFMPEG ---
  if (reqUrl.startsWith('/api/media/splice-video') && req.method === 'POST') {
    await handleVideoSplice(req, res);
    return;
  }

  // --- API ROUTE 1: PROXY PAGE HTML SCRAPER ---
  if (reqUrl.startsWith('/api/proxy')) {
    const query = new URL(reqUrl, `http://${req.headers.host}`).searchParams;
    const targetUrl = query.get('url');

    if (!targetUrl) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Missing url query parameter' }));
      return;
    }

    try {
      await assertPublicTarget(targetUrl);
      const html = await scrapeUrl(targetUrl);
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(html);
    } catch (err) {
      console.error('[Scraper Error]', err);
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: `Scrape failed: ${err.message}` }));
    }
    return;
  }

  // --- API ROUTE 2: MEDIA BINARY PROXY (FOR CORS-SAFE CANVAS DRAWING & MEDIA LOADING) ---
  if (reqUrl.startsWith('/api/media/fetch-url')) {
    const query = new URL(reqUrl, `http://${req.headers.host}`).searchParams;
    const targetUrl = query.get('url');

    if (!targetUrl) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Missing url query parameter' }));
      return;
    }

    try {
      await assertPublicTarget(targetUrl);
      await fetchMediaBinary(targetUrl, res);
    } catch (err) {
      console.error('[Media Fetch Error]', err);
      if (!res.headersSent) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: `Media fetch failed: ${err.message}` }));
      }
    }
    return;
  }

  // --- API ROUTE 3: LLM PROXY (PASSTHROUGH TO TARGET APIS) ---
  if (reqUrl.startsWith('/api/llm/proxy')) {
    const query = new URL(reqUrl, `http://${req.headers.host}`).searchParams;
    const targetUrl = query.get('url');

    if (!targetUrl) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Missing target url parameter' }));
      return;
    }

    try {
      await assertPublicTarget(targetUrl, { apiOnly: true });
      if (!['POST', 'GET'].includes(req.method || '')) {
        res.statusCode = 405;
        res.setHeader('Allow', 'GET, POST');
        res.end();
        return;
      }
      const bodyData = await readLimitedBody(req);
      const headers = {};
      if (req.headers.authorization) headers.Authorization = req.headers.authorization;
      if (req.headers['content-type']) headers['Content-Type'] = req.headers['content-type'];

      // 多帧视觉分析的模型推理通常超过 60 秒；仅 LLM 代理放宽到 180 秒。
      const apiRes = await httpsRequest(targetUrl, req.method, headers, bodyData || null, 180000);
      if (Buffer.byteLength(apiRes.body || '') > MAX_PROXY_RESPONSE_BYTES) throw new Error('API 响应超过允许大小');
      res.statusCode = apiRes.statusCode;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(apiRes.body);
    } catch (err) {
      console.error('[API Proxy Error]', err);
      res.statusCode = err.statusCode || 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: `API Proxy call failed: ${err.message}` }));
    }
    return;
  }

  // --- API ROUTE 4: GOOGLE SEARCH CONSOLE OAUTH & API SYNC ---
  function readJsonBody(req) {
    return readLimitedBody(req).then(body => body ? JSON.parse(body) : {});
  }

  function getGscDateRange(timeframe) {
    const end = new Date();
    const start = new Date();
    switch (timeframe) {
      case '24h':
        start.setDate(end.getDate() - 1);
        break;
      case '7d':
        start.setDate(end.getDate() - 7);
        break;
      case '1m':
      case '28d':
        start.setDate(end.getDate() - 28);
        break;
      case '3m':
      default:
        start.setDate(end.getDate() - 90);
        break;
    }
    const format = (d) => d.toISOString().split('T')[0];
    return { startDate: format(start), endDate: format(end) };
  }

  if (reqUrl.startsWith('/api/auth/google/exchange') && req.method === 'POST') {
    try {
      const { code, clientId, clientSecret, redirectUri } = await readJsonBody(req);
      if (!code || !clientId || !clientSecret || !redirectUri) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: 'Missing required exchange parameters' }));
        return;
      }

      const tokenUrl = 'https://oauth2.googleapis.com/token';
      const formBody = new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code'
      }).toString();

      console.log('[Google Auth] Exchanging authorization code for tokens...');
      const response = await httpsRequest(tokenUrl, 'POST', {
        'Content-Type': 'application/x-www-form-urlencoded'
      }, formBody);

      res.statusCode = response.statusCode;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(response.body);
    } catch (err) {
      console.error('[Google Auth Error]', err.message);
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  if (reqUrl.startsWith('/api/auth/google/refresh') && req.method === 'POST') {
    try {
      const { refreshToken, clientId, clientSecret } = await readJsonBody(req);
      if (!refreshToken || !clientId || !clientSecret) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: 'Missing required refresh parameters' }));
        return;
      }

      const tokenUrl = 'https://oauth2.googleapis.com/token';
      const formBody = new URLSearchParams({
        refresh_token: refreshToken,
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: 'refresh_token'
      }).toString();

      console.log('[Google Auth] Refreshing access token...');
      const response = await httpsRequest(tokenUrl, 'POST', {
        'Content-Type': 'application/x-www-form-urlencoded'
      }, formBody);

      res.statusCode = response.statusCode;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(response.body);
    } catch (err) {
      console.error('[Google Auth Refresh Error]', err.message);
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  if (reqUrl.startsWith('/api/gsc/properties') && req.method === 'POST') {
    try {
      const { accessToken } = await readJsonBody(req);
      if (!accessToken) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: 'Missing accessToken' }));
        return;
      }

      console.log('[GSC API] Fetching verified properties...');
      const response = await httpsRequest(
        'https://www.googleapis.com/webmasters/v3/sites',
        'GET',
        { 'Authorization': `Bearer ${accessToken}` }
      );

      res.statusCode = response.statusCode;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(response.body);
    } catch (err) {
      console.error('[GSC Properties API Error]', err.message);
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  if (reqUrl.startsWith('/api/gsc/sync') && req.method === 'POST') {
    try {
      const { accessToken, propertyUrl, timeframe } = await readJsonBody(req);
      if (!accessToken || !propertyUrl) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: 'Missing accessToken or propertyUrl' }));
        return;
      }

      const { startDate, endDate } = getGscDateRange(timeframe || '7d');
      const queryUrl = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(propertyUrl)}/searchAnalytics/query`;
      
      const payload = JSON.stringify({
        startDate,
        endDate,
        dimensions: ['query', 'page'],
        rowLimit: 1000
      });

      console.log(`[GSC API] Querying search analytics for property: ${propertyUrl} [${startDate} to ${endDate}]`);
      const response = await httpsRequest(queryUrl, 'POST', {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      }, payload);

      res.statusCode = response.statusCode;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(response.body);
    } catch (err) {
      console.error('[GSC Sync API Error]', err.message);
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  // --- API ROUTE 5: SITE HEALTH CHECK & GEO AUDITOR ENDPOINTS ---
  if (reqUrl.startsWith('/api/health-check/') && req.method === 'POST') {
    if (!consumeHealthScanQuota(req)) {
      res.statusCode = 429;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: '巡检抓取请求过于频繁，请稍后重试' }));
      return;
    }
    try {
      const payload = await readJsonBody(req);
      let result;
      if (reqUrl.startsWith('/api/health-check/discover')) {
        result = await discoverUrls(payload, assertPublicTarget);
      } else if (reqUrl.startsWith('/api/health-check/site-signals')) {
        result = await checkSiteSignals(payload, assertPublicTarget);
      } else if (reqUrl.startsWith('/api/health-check/fetch-page')) {
        result = await fetchPageHtml(payload, assertPublicTarget);
      } else {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: 'Unknown health-check endpoint' }));
        return;
      }
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(result));
    } catch (err) {
      console.error('[Health Check API Error]', err.message);
      res.statusCode = err.statusCode || 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: err.message || '全站健检接口请求失败' }));
    }
    return;
  }

  // Never let an unknown API request fall through to the SPA index page.
  // Returning HTML with HTTP 200 can otherwise be mistaken for a media file.
  if (reqUrl.startsWith('/api/')) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'API route not found. Restart the server if this route was just added.' }));
    return;
  }

  // --- ROUTE REDIRECTS & STATIC SERVING FOR SUBSYSTEMS ---
  if (reqUrl === '/copilot' || reqUrl.startsWith('/copilot?') || reqUrl.startsWith('/copilot/')) {
    const qIndex = reqUrl.indexOf('?');
    const query = qIndex !== -1 ? reqUrl.slice(qIndex) : '';
    const targetLocation = query ? `/writer/${query}` : '/writer/?view=gsc';
    res.writeHead(302, { Location: targetLocation });
    res.end();
    return;
  }

  if (reqUrl === '/health-check') {
    res.writeHead(302, { Location: '/health-check/' });
    res.end();
    return;
  }
  if (reqUrl.startsWith('/health-check/')) {
    const subPath = reqUrl.substring('/health-check/'.length).split('?')[0];
    serveStatic(HEALTH_CHECK_DIR, subPath, 'index.html', res);
    return;
  }

  if (reqUrl === '/gsc-boost') {
    res.writeHead(302, { Location: '/gsc-boost/' });
    res.end();
    return;
  }
  if (reqUrl.startsWith('/gsc-boost/')) {
    const subPath = reqUrl.substring('/gsc-boost/'.length).split('?')[0];
    serveStatic(GSC_BOOST_DIR, subPath, 'index.html', res);
    return;
  }

  if (reqUrl === '/writer') {
    res.writeHead(302, { Location: '/writer/' });
    res.end();
    return;
  }
  if (reqUrl.startsWith('/writer/')) {
    if (IS_DEV) {
      proxyRequest(req, res, 'localhost', 5173, WRITER_DIST, 'index.html');
    } else {
      const subPath = reqUrl.substring('/writer/'.length).split('?')[0];
      serveStatic(WRITER_DIST, subPath, 'index.html', res);
    }
    return;
  }

  if (reqUrl === '/media') {
    res.writeHead(302, { Location: '/media/' });
    res.end();
    return;
  }
  if (reqUrl.startsWith('/media/')) {
    if (IS_DEV) {
      proxyRequest(req, res, 'localhost', 5175, MEDIA_DIST, 'index.html');
    } else {
      const subPath = reqUrl.substring('/media/'.length).split('?')[0];
      serveStatic(MEDIA_DIST, subPath, 'index.html', res);
    }
    return;
  }

  if (reqUrl === '/seo-planner') {
    res.writeHead(302, { Location: '/seo-planner/' });
    res.end();
    return;
  }
  if (reqUrl.startsWith('/seo-planner/')) {
    const subPath = reqUrl.substring('/seo-planner/'.length).split('?')[0];
    serveStatic(SEO_PLANNER_DIR, subPath, 'index.html', res);
    return;
  }

  if (/^\/(?:pinterest|fast-attack)(?:\/|$)/.test(reqUrl)) {
    res.writeHead(302, { Location: '/' });
    res.end();
    return;
  }

  if (reqUrl === '/prompt') {
    res.writeHead(302, { Location: '/prompt/' });
    res.end();
    return;
  }
  if (reqUrl.startsWith('/prompt/')) {
    if (IS_DEV) {
      proxyRequest(req, res, 'localhost', 5178, PROMPT_DIST, 'index.html');
    } else {
      const subPath = reqUrl.substring('/prompt/'.length).split('?')[0];
      serveStatic(PROMPT_DIST, subPath, 'index.html', res);
    }
    return;
  }

  if (reqUrl === '/chatgpt-bridge') {
    res.writeHead(302, { Location: '/chatgpt-bridge/' });
    res.end();
    return;
  }
  if (reqUrl.startsWith('/chatgpt-bridge/')) {
    const subPath = reqUrl.substring('/chatgpt-bridge/'.length).split('?')[0];
    serveStatic(CHATGPT_BRIDGE_DIR, subPath, 'index.html', res);
    return;
  }

  if (reqUrl === '/help') {
    res.writeHead(302, { Location: '/help/' });
    res.end();
    return;
  }

  // ROOT PORTAL DASHBOARD (index.html)
  const reqPath = reqUrl.split('?')[0];
  const isPortalAsset = /^\/(?:assets|help)\//.test(reqPath) ||
    /^\/(?:global-(?:theme|header)\.(?:js|css)|help-widget\.js|footer-qrcode\.jpg|(?:dreamy_blue|frost_pearl|mint_galaxy|obsidian_dark|sakura_aurora|sunset_amber)_bg\.(?:png|webp))$/.test(reqPath);
  if (reqPath !== '/' && reqPath !== '/index.html' && !isPortalAsset) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
    return;
  }
  serveStatic(__dirname, reqPath, 'index.html', res);
});

server.listen(PORT, () => {
  console.log(`=============================================================`);
  console.log(`🚀 Write System Main Portal running at http://localhost:${PORT}/`);
  console.log(`📡 Subsystems Routing & API Gateway ready:`);
  console.log(`   - Unified SEO Writer & GSC:   http://localhost:${PORT}/writer/ (redirects /copilot/)`);
  console.log(`   - SEO Reverse Planner:        http://localhost:${PORT}/seo-planner/`);
  console.log(`   - Site & GEO Health Check:    http://localhost:${PORT}/health-check/`);
  console.log(`   - GSC Traffic Boost:          http://localhost:${PORT}/gsc-boost/`);
  console.log(`   - System 3 Media Compressor:  http://localhost:${PORT}/media/`);
  console.log(`   - System 6 Prompt Extractor:  http://localhost:${PORT}/prompt/`);
  console.log(`=============================================================`);
});
