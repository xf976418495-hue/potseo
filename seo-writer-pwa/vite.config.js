import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import https from 'https'
import http from 'http'

// Helper for proxying request without external dependencies
function requestUrl(targetUrl) {
  return new Promise((resolve, reject) => {
    try {
      const urlObj = new URL(targetUrl);
      const client = urlObj.protocol === 'https:' ? https : http;
      const req = client.get(targetUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8'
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

// https://vite.dev/config/
const isElectron = process.env.npm_lifecycle_event && process.env.npm_lifecycle_event.startsWith('electron');
export default defineConfig({
  base: isElectron ? './' : '/writer/',
  plugins: [
    react(),
    {
      name: 'cors-proxy',
      configureServer(server) {
        server.middlewares.use('/api/proxy', async (req, res) => {
          try {
            const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
            const targetUrl = urlObj.searchParams.get('url');
            if (!targetUrl) {
              res.statusCode = 400;
              res.end('Missing url parameter');
              return;
            }
            const html = await requestUrl(targetUrl);
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.end(html);
          } catch (err) {
            res.statusCode = 500;
            res.end(`Proxy error: ${err.message}`);
          }
        });
      }
    }
  ],
  server: {
    port: 5173,
    strictPort: true,
    host: true,
    hmr: {
      protocol: 'ws',
      host: 'localhost',
      port: 5173
    }
  }
})
