import http from 'http';
import https from 'https';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT || 3000;
const DIST_DIR = path.join(__dirname, 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

function requestUrl(targetUrl) {
  return new Promise((resolve, reject) => {
    try {
      const urlObj = new URL(targetUrl);
      const client = urlObj.protocol === 'https:' ? https : http;
      const req = client.get(targetUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
      }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          requestUrl(new URL(res.headers.location, targetUrl).toString()).then(resolve, reject);
          return;
        }
        let data = [];
        res.on('data', chunk => data.push(chunk));
        res.on('end', () => {
          resolve(Buffer.concat(data).toString('utf-8'));
        });
      });
      req.on('error', reject);
    } catch (err) {
      reject(err);
    }
  });
}

function httpsRequest(targetUrl, method = 'GET', headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    try {
      const urlObj = new URL(targetUrl);
      const client = urlObj.protocol === 'https:' ? https : http;
      const options = {
        hostname: urlObj.hostname,
        port: urlObj.port || (urlObj.protocol === 'https:' ? 443 : 80),
        path: urlObj.pathname + urlObj.search,
        method: method,
        headers: {
          'User-Agent': 'SEO-Writer-App',
          ...headers
        }
      };

      if (body) {
        options.headers['Content-Length'] = Buffer.byteLength(body);
      }

      const req = client.request(options, (res) => {
        let data = [];
        res.on('data', chunk => data.push(chunk));
        res.on('end', () => {
          const resBody = Buffer.concat(data).toString('utf-8');
          resolve({ statusCode: res.statusCode, body: resBody });
        });
      });

      req.on('error', reject);
      if (body) req.write(body);
      req.end();
    } catch (err) {
      reject(err);
    }
  });
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(err);
      }
    });
  });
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
      start.setDate(end.getDate() - 30);
      break;
    case '3m':
    default:
      start.setDate(end.getDate() - 90);
      break;
  }
  const format = (d) => d.toISOString().split('T')[0];
  return { startDate: format(start), endDate: format(end) };
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname;

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (pathname === '/api/proxy') {
    try {
      const targetUrl = parsedUrl.searchParams.get('url');
      if (!targetUrl) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end('Missing url parameter');
        return;
      }
      console.log(`[Proxy] Fetching: ${targetUrl}`);
      const html = await requestUrl(targetUrl);
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(html);
    } catch (err) {
      console.error(`[Proxy Error] ${err.message}`);
      res.statusCode = 500;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end(`Proxy error: ${err.message}`);
    }
    return;
  }

  if (pathname === '/api/llm/proxy' && req.method === 'POST') {
    try {
      const targetUrl = parsedUrl.searchParams.get('url');
      if (!targetUrl) {
        res.statusCode = 400;
        res.end(JSON.stringify({ error: 'Missing target url parameter' }));
        return;
      }
      
      const headers = {};
      for (const [key, val] of Object.entries(req.headers)) {
        const lowerKey = key.toLowerCase();
        if (
          lowerKey !== 'host' &&
          lowerKey !== 'connection' &&
          lowerKey !== 'origin' &&
          lowerKey !== 'referer' &&
          lowerKey !== 'accept-encoding' &&
          lowerKey !== 'content-length' &&
          !lowerKey.startsWith('sec-')
        ) {
          headers[key] = val;
        }
      }
      
      let bodyData = '';
      req.on('data', chunk => { bodyData += chunk; });
      req.on('end', async () => {
        try {
          console.log(`[LLM Proxy] Routing POST to: ${targetUrl}`);
          const response = await httpsRequest(targetUrl, 'POST', headers, bodyData);
          console.log(`[LLM Proxy] Response from target: ${response.statusCode} (Length: ${response.body?.length || 0} bytes)`);
          res.statusCode = response.statusCode;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(response.body);
        } catch (err) {
          console.error(`[LLM Proxy Request Error] ${err.message}`);
          res.statusCode = 500;
          res.end(JSON.stringify({ error: err.message }));
        }
      });
    } catch (err) {
      console.error(`[LLM Proxy Handler Error] ${err.message}`);
      res.statusCode = 500;
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  if (pathname === '/api/auth/google/exchange' && req.method === 'POST') {
    try {
      const { code, clientId, clientSecret, redirectUri } = await readJsonBody(req);
      if (!code || !clientId || !clientSecret || !redirectUri) {
        res.statusCode = 400;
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
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  if (pathname === '/api/auth/google/refresh' && req.method === 'POST') {
    try {
      const { refreshToken, clientId, clientSecret } = await readJsonBody(req);
      if (!refreshToken || !clientId || !clientSecret) {
        res.statusCode = 400;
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
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  if (pathname === '/api/gsc/properties' && req.method === 'POST') {
    try {
      const { accessToken } = await readJsonBody(req);
      if (!accessToken) {
        res.statusCode = 400;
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
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  if (pathname === '/api/gsc/sync' && req.method === 'POST') {
    try {
      const { accessToken, propertyUrl, timeframe } = await readJsonBody(req);
      if (!accessToken || !propertyUrl) {
        res.statusCode = 400;
        res.end(JSON.stringify({ error: 'Missing accessToken or propertyUrl' }));
        return;
      }

      const { startDate, endDate } = getGscDateRange(timeframe || '1m');
      const queryUrl = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(propertyUrl)}/searchAnalytics/query`;
      
      const payload = JSON.stringify({
        startDate,
        endDate,
        dimensions: ['query'],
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
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  let filePath = path.join(DIST_DIR, pathname);
  if (pathname.endsWith('/')) {
    filePath = path.join(filePath, 'index.html');
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      const fallbackPath = path.join(DIST_DIR, 'index.html');
      fs.stat(fallbackPath, (fallbackErr, fallbackStats) => {
        if (fallbackErr || !fallbackStats.isFile()) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end('404 Not Found (Build the project first using: npm run build)');
          return;
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        fs.createReadStream(fallbackPath).pipe(res);
      });
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    
    res.statusCode = 200;
    res.setHeader('Content-Type', contentType);
    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`SEO Writer server running at http://0.0.0.0:${PORT}`);
  console.log(`Serving static files from: ${DIST_DIR}`);
});
