import http from 'http';
import https from 'https';
import tls from 'tls';
import zlib from 'zlib';

const MAX_SCAN_REDIRECTS = 5;
const MAX_SCAN_BYTES = 5 * 1024 * 1024; // 5MB per HTML/Sitemap document

const SKIP_ASSET_EXTS = [
  '.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.ico', '.avif',
  '.pdf', '.zip', '.rar', '.gz', '.tar', '.mp4', '.mp3', '.webm',
  '.css', '.js', '.mjs', '.woff', '.woff2', '.ttf', '.eot', '.json'
];

const LOW_PRIORITY_SITEMAP_KEYWORDS = [
  'image-sitemap', 'video-sitemap', 'author-sitemap', 'tag-sitemap',
  'post-tag-sitemap', 'post_tag-sitemap', 'category-sitemap', 'attachment-sitemap'
];

const ARTICLE_PATH_REGEX = /(?:^|\/)(?:blogs?|posts?|articles?|news|guides?|tutorials?|insights?|learn|resources|case-studies|wiki|archives|p)(?:\/|$)|\/202\d\/[01]?\d\//i;
const ARTICLE_HUB_INDEX_REGEX = /^(?:\/[a-z]{2}(?:-[a-z]{2,4})?)?\/(?:blogs?|posts?|articles?|news|guides?|tutorials?|insights?|learn|resources)\/?(?:index\.html?)?$/i;
const UTILITY_NON_ARTICLE_REGEX = /(?:^|\/)(?:about(?:-us)?|contact(?:-us)?|pricing|plans|login|signin|signup|register|cart|checkout|account|dashboard|privacy(?:-policy)?|terms(?:-of-service|-and-conditions)?|cookie(?:-policy)?|acceptable-use(?:-policy)?|dmca|refund)(?:\.html?|\/|$)/i;

export const LOCALE_ALIASES = {
  'en': 'en', 'en-us': 'en', 'en-gb': 'en', 'en-au': 'en', 'en-ca': 'en',
  'zh': 'zh', 'zh-cn': 'zh-cn', 'zh-hans': 'zh-cn', 'cn': 'zh-cn',
  'zh-tw': 'zh-tw', 'zh-hk': 'zh-tw', 'zh-hant': 'zh-tw', 'tw': 'zh-tw', 'hk': 'zh-tw',
  'ja': 'ja', 'ja-jp': 'ja', 'jp': 'ja',
  'ko': 'ko', 'ko-kr': 'ko', 'kr': 'ko',
  'de': 'de', 'de-de': 'de', 'de-at': 'de', 'de-ch': 'de',
  'fr': 'fr', 'fr-fr': 'fr', 'fr-ca': 'fr',
  'es': 'es', 'es-es': 'es', 'es-mx': 'es', 'es-419': 'es',
  'pt': 'pt', 'pt-br': 'pt', 'pt-pt': 'pt',
  'it': 'it', 'it-it': 'it',
  'ru': 'ru', 'ru-ru': 'ru',
  'ar': 'ar', 'nl': 'nl', 'pl': 'pl', 'tr': 'tr', 'vi': 'vi',
  'th': 'th', 'id': 'id', 'ms': 'ms', 'sv': 'sv', 'da': 'da',
  'fi': 'fi', 'no': 'no', 'nb': 'no', 'cs': 'cs', 'hu': 'hu',
  'ro': 'ro', 'uk': 'uk', 'el': 'el', 'he': 'he', 'hi': 'hi'
};

const ACCEPT_LANGUAGE_MAP = {
  'en': 'en-US,en;q=0.9',
  'root_only': 'en-US,en;q=0.9,zh-CN;q=0.8',
  'zh': 'zh-CN,zh;q=0.9,zh-TW;q=0.8,en;q=0.6',
  'zh-cn': 'zh-CN,zh;q=0.9,en;q=0.6',
  'zh-tw': 'zh-TW,zh-HK;q=0.9,zh;q=0.8,en;q=0.6',
  'ja': 'ja-JP,ja;q=0.9,en;q=0.6',
  'ko': 'ko-KR,ko;q=0.9,en;q=0.6',
  'de': 'de-DE,de;q=0.9,en;q=0.6',
  'fr': 'fr-FR,fr;q=0.9,en;q=0.6',
  'es': 'es-ES,es;q=0.9,en;q=0.6',
  'pt': 'pt-BR,pt;q=0.9,en;q=0.6',
  'it': 'it-IT,it;q=0.9,en;q=0.6',
  'ru': 'ru-RU,ru;q=0.9,en;q=0.6',
  'all': 'zh-CN,zh;q=0.9,en;q=0.8'
};

const TIER1_CRAWLERS = [
  ['GPTBot', 'OpenAI / ChatGPT 搜索'],
  ['OAI-SearchBot', 'ChatGPT 实时联网搜索'],
  ['ChatGPT-User', 'ChatGPT 用户主动访问'],
  ['ClaudeBot', 'Anthropic Claude 搜索'],
  ['PerplexityBot', 'Perplexity AI 引擎']
];

const TIER2_CRAWLERS = [
  ['Google-Extended', 'Google Gemini / AI 概览'],
  ['GoogleOther', 'Google AI 研发抓取'],
  ['Applebot-Extended', 'Apple Intelligence'],
  ['Amazonbot', 'Amazon / Alexa AI'],
  ['FacebookBot', 'Meta AI 助手']
];

const TIER3_CRAWLERS = [
  ['CCBot', 'Common Crawl 训练库'],
  ['anthropic-ai', 'Claude 模型训练'],
  ['Bytespider', '字节跳动 / 豆包 AI'],
  ['cohere-ai', 'Cohere 企业模型']
];

const KNOWN_CONTENT_SIGNAL_KEYS = new Set(['ai-train', 'search', 'ai-personalization', 'ai-retrieval']);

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
        headers: { Host: `${targetHost}:${targetPort}` }
      });
      req.on('connect', (res, socket) => {
        if (res.statusCode === 200) resolve(socket);
        else {
          socket.destroy();
          reject(new Error(`Proxy CONNECT status ${res.statusCode}`));
        }
      });
      req.setTimeout(8000, () => req.destroy(new Error('Proxy CONNECT timeout')));
      req.on('error', reject);
      req.end();
    } catch (err) {
      reject(err);
    }
  });
}

function getAcceptLanguageHeader(targetLang) {
  const tl = String(targetLang || 'en').trim().toLowerCase();
  return ACCEPT_LANGUAGE_MAP[tl] || `${tl},en;q=0.8`;
}

export function normalizeInputUrl(raw) {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (!/^https?:\/\//i.test(val)) return `https://${val}`;
  return val;
}

export function detectUrlLocale(urlStr) {
  let parsed;
  try {
    parsed = new URL(urlStr);
  } catch {
    return 'root';
  }
  const hostParts = (parsed.hostname || '').toLowerCase().split('.');
  if (hostParts.length >= 3 && hostParts[0] !== 'www') {
    const sub = hostParts[0];
    if (LOCALE_ALIASES[sub]) return LOCALE_ALIASES[sub];
  }
  const segs = (parsed.pathname || '').split('/').filter(Boolean).map(s => s.toLowerCase());
  if (segs.length > 0) {
    const firstSeg = segs[0].replace(/\.(html?|php|aspx?)$/i, '');
    if (LOCALE_ALIASES[firstSeg]) return LOCALE_ALIASES[firstSeg];
  }
  if (parsed.search) {
    const qm = parsed.search.replace(/^\?/, '').match(/(?:^|&)(?:lang|locale|hl)=([a-zA-Z-]{2,8})(?:&|$)/);
    if (qm) {
      const qLoc = qm[1].toLowerCase();
      if (LOCALE_ALIASES[qLoc]) return LOCALE_ALIASES[qLoc];
    }
  }
  return 'root';
}

export function detectSitemapLocale(smUrl) {
  const loc = detectUrlLocale(smUrl);
  if (loc !== 'root') return loc;
  let parsed;
  try {
    parsed = new URL(smUrl);
  } catch {
    return null;
  }
  let fname = (parsed.pathname || '').split('/').pop()?.toLowerCase() || '';
  fname = fname.replace(/\.xml(\.gz)?$/i, '');
  const regex = /(?:^|[-_])([a-z]{2}(?:-[a-z]{2,4})?)(?:$|[-_])/g;
  let m;
  while ((m = regex.exec(fname)) !== null) {
    const cand = m[1];
    if (LOCALE_ALIASES[cand]) return LOCALE_ALIASES[cand];
  }
  return null;
}

function localeMatchesTarget(detected, targetLang, hasExplicitTarget = true) {
  const tl = String(targetLang || 'all').trim().toLowerCase();
  if (!tl || tl === 'all' || tl === '*') return true;
  if (tl === 'root_only') return detected === 'root';
  if (tl === 'en') return detected === 'root' || detected === 'en';
  if (tl === 'zh') {
    if (detected === 'zh' || detected === 'zh-cn' || detected === 'zh-tw') return true;
    return detected === 'root' && !hasExplicitTarget;
  }
  if (tl === 'zh-cn' || tl === 'zh-tw') {
    if (detected === tl || (tl === 'zh-cn' && detected === 'zh')) return true;
    return detected === 'root' && !hasExplicitTarget;
  }
  const normTarget = LOCALE_ALIASES[tl] || tl;
  if (detected === normTarget) return true;
  return detected === 'root' && !hasExplicitTarget;
}

export function classifyUrlPageType(urlStr) {
  let parsed;
  try {
    parsed = new URL(urlStr);
  } catch {
    return 'landing';
  }
  const p = (parsed.pathname || '/').trim();
  if (p === '' || p === '/' || p === '/index.html' || p === '/index.htm') return 'landing';
  const segs = p.split('/').filter(Boolean).map(s => s.toLowerCase());
  if (segs.length === 1 && LOCALE_ALIASES[segs[0].replace(/\.html?$/i, '')]) return 'landing';
  if (ARTICLE_HUB_INDEX_REGEX.test(p)) return 'hub';
  if (UTILITY_NON_ARTICLE_REGEX.test(p)) return 'utility';
  if (ARTICLE_PATH_REGEX.test(p)) return 'article';
  return 'landing';
}

function isLikelyContentUrl(urlStr) {
  let parsed;
  try {
    parsed = new URL(urlStr);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  const pathLow = (parsed.pathname || '').toLowerCase();
  if (SKIP_ASSET_EXTS.some(ext => pathLow.endsWith(ext))) return false;
  if (pathLow.endsWith('.xml')) return false;
  return true;
}

async function fetchPublicResource(targetUrl, assertPublicTarget, {
  headers = {},
  timeoutMs = 15000,
  maxBytes = MAX_SCAN_BYTES,
  redirectCount = 0
} = {}) {
  await assertPublicTarget(targetUrl);
  if (redirectCount > MAX_SCAN_REDIRECTS) {
    throw new Error('目标地址重定向次数过多');
  }

  const urlObj = new URL(targetUrl);
  const isHttps = urlObj.protocol === 'https:';
  const targetPort = urlObj.port || (isHttps ? 443 : 80);
  const client = isHttps ? https : http;
  const proxyStr = getSystemProxy();

  const reqHeaders = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Encoding': 'gzip, deflate, br',
    'Accept-Language': 'en-US,en;q=0.9,zh-CN;q=0.8',
    ...headers
  };

  const options = {
    hostname: urlObj.hostname,
    port: targetPort,
    path: urlObj.pathname + urlObj.search,
    method: 'GET',
    headers: reqHeaders
  };

  if (proxyStr && isHttps) {
    try {
      const rawSocket = await createConnectTunnel(proxyStr, urlObj.hostname, targetPort);
      const secureSocket = tls.connect({ socket: rawSocket, servername: urlObj.hostname });
      options.createConnection = () => secureSocket;
    } catch {
      // Fallback to direct connection
    }
  }

  return new Promise((resolve, reject) => {
    const req = client.request(options, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        let nextUrl;
        try {
          nextUrl = new URL(res.headers.location, targetUrl).toString();
        } catch (err) {
          reject(err);
          return;
        }
        fetchPublicResource(nextUrl, assertPublicTarget, {
          headers,
          timeoutMs,
          maxBytes,
          redirectCount: redirectCount + 1
        }).then(resolve, reject);
        return;
      }

      let stream = res;
      const encoding = String(res.headers['content-encoding'] || '').toLowerCase();
      if (encoding === 'gzip' || encoding === 'x-gzip') {
        stream = res.pipe(zlib.createGunzip());
      } else if (encoding === 'deflate') {
        stream = res.pipe(zlib.createInflate());
      } else if (encoding === 'br') {
        stream = res.pipe(zlib.createBrotliDecompress());
      }

      const chunks = [];
      let total = 0;
      stream.on('data', chunk => {
        total += chunk.length;
        if (total > maxBytes) {
          res.destroy();
          stream.destroy(new Error('远程页面大小超出单页巡检上限 (5MB)'));
          return;
        }
        chunks.push(chunk);
      });
      stream.on('end', () => {
        const flatHeaders = {};
        for (const [k, v] of Object.entries(res.headers || {})) {
          flatHeaders[k.toLowerCase()] = Array.isArray(v) ? v.join(', ') : String(v ?? '');
        }
        resolve({
          statusCode: res.statusCode || 0,
          finalUrl: targetUrl,
          redirectCount,
          headers: flatHeaders,
          buffer: Buffer.concat(chunks)
        });
      });
      stream.on('error', reject);
    });

    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error('抓取目标页面超时'));
    });
    req.on('error', reject);
    req.end();
  });
}

function decodeBufferToText(buf, contentType = '', urlStr = '') {
  let working = buf;
  if ((urlStr && urlStr.toLowerCase().endsWith('.gz')) || (working.length >= 2 && working[0] === 0x1f && working[1] === 0x8b)) {
    try {
      working = zlib.gunzipSync(working);
    } catch {
      // keep raw buffer if already decompressed
    }
  }
  const ctCharsetMatch = String(contentType || '').match(/charset=([a-zA-Z0-9_-]+)/i);
  let charset = ctCharsetMatch ? ctCharsetMatch[1].toLowerCase() : '';
  if (!charset) {
    const asciiHead = working.subarray(0, 1024).toString('latin1');
    const metaMatch = asciiHead.match(/charset=["']?\s*([a-zA-Z0-9_-]+)/i);
    if (metaMatch) charset = metaMatch[1].toLowerCase();
  }
  if (charset && charset !== 'utf-8' && charset !== 'utf8') {
    try {
      return new TextDecoder(charset).decode(working);
    } catch {
      // fallback to utf-8
    }
  }
  return working.toString('utf8').replace(/^\uFEFF/, '');
}

function stripXmlCdata(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

export function parseXmlSitemapOrFeed(xmlText) {
  const childSitemaps = [];
  const pages = [];
  const cleaned = String(xmlText || '');

  // 1. Sitemap Index: <sitemap>...<loc>...</loc>...</sitemap>
  const smBlocks = cleaned.match(/<(?:[a-z0-9_]+:)?sitemap\b[\s\S]*?<\/(?:[a-z0-9_]+:)?sitemap>/gi) || [];
  if (smBlocks.length > 0 && /<(?:[a-z0-9_]+:)?sitemapindex\b/i.test(cleaned)) {
    for (const block of smBlocks) {
      const locMatch = block.match(/<(?:[a-z0-9_]+:)?loc\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_]+:)?loc>/i);
      if (locMatch) {
        const loc = stripXmlCdata(locMatch[1]);
        if (loc) childSitemaps.push(loc);
      }
    }
    return { childSitemaps, pages };
  }

  // 2. Standard Urlset: <url>...<loc>...</loc>...<lastmod>...</lastmod>...</url>
  const urlBlocks = cleaned.match(/<(?:[a-z0-9_]+:)?url\b[\s\S]*?<\/(?:[a-z0-9_]+:)?url>/gi) || [];
  if (urlBlocks.length > 0) {
    for (const block of urlBlocks) {
      const locMatch = block.match(/<(?:[a-z0-9_]+:)?loc\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_]+:)?loc>/i);
      if (!locMatch) continue;
      const loc = stripXmlCdata(locMatch[1]);
      if (!loc || !isLikelyContentUrl(loc)) continue;
      const lastmodMatch = block.match(/<(?:[a-z0-9_]+:)?lastmod\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_]+:)?lastmod>/i);
      const lastmod = lastmodMatch ? stripXmlCdata(lastmodMatch[1]).slice(0, 10) : null;
      pages.push({ url: loc, lastmod });
    }
    return { childSitemaps, pages };
  }

  // 3. RSS 2.0: <item>...<link>...</link>...<pubDate>...</pubDate>...</item>
  const itemBlocks = cleaned.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  if (itemBlocks.length > 0) {
    for (const block of itemBlocks) {
      const linkMatch = block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i);
      if (!linkMatch) continue;
      const link = stripXmlCdata(linkMatch[1]);
      if (!link || !isLikelyContentUrl(link)) continue;
      const pubMatch = block.match(/<pubDate\b[^>]*>([\s\S]*?)<\/pubDate>/i);
      const lastmod = pubMatch ? stripXmlCdata(pubMatch[1]).slice(0, 16) : null;
      pages.push({ url: link, lastmod });
    }
    return { childSitemaps, pages };
  }

  // 4. Atom Feed: <entry>...<link href="..."/>...</entry>
  const entryBlocks = cleaned.match(/<entry\b[\s\S]*?<\/entry>/gi) || [];
  if (entryBlocks.length > 0) {
    for (const block of entryBlocks) {
      const linkTagMatch = block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*>/i);
      const link = linkTagMatch ? stripXmlCdata(linkTagMatch[1]) : '';
      if (!link || !isLikelyContentUrl(link)) continue;
      const pubMatch = block.match(/<(?:published|updated)\b[^>]*>([\s\S]*?)<\/(?:published|updated)>/i);
      const lastmod = pubMatch ? stripXmlCdata(pubMatch[1]).slice(0, 10) : null;
      pages.push({ url: link, lastmod });
    }
    return { childSitemaps, pages };
  }

  // 5. Fallback bare <loc> extraction
  const locRegex = /<(?:[a-z0-9_]+:)?loc\b[^>]*>\s*(https?:\/\/[^<\s]+)\s*<\/(?:[a-z0-9_]+:)?loc>/gi;
  let m;
  while ((m = locRegex.exec(cleaned)) !== null) {
    const loc = stripXmlCdata(m[1]);
    if (!loc) continue;
    try {
      const p = new URL(loc);
      if (loc.toLowerCase().endsWith('.xml') || loc.toLowerCase().endsWith('.xml.gz') || p.pathname.toLowerCase().includes('sitemap')) {
        childSitemaps.push(loc);
      } else if (isLikelyContentUrl(loc)) {
        pages.push({ url: loc, lastmod: null });
      }
    } catch {
      // ignore invalid url
    }
  }

  return { childSitemaps, pages };
}

function extractInternalLinksFromHtml(htmlText, baseUrl) {
  const links = [];
  let baseObj;
  try {
    baseObj = new URL(baseUrl);
  } catch {
    return links;
  }
  const hrefRegex = /<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+))/gi;
  let m;
  while ((m = hrefRegex.exec(htmlText)) !== null) {
    const rawHref = (m[1] || m[2] || m[3] || '').trim();
    if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('javascript:') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) {
      continue;
    }
    try {
      const full = new URL(rawHref, baseUrl);
      full.hash = '';
      const fullStr = full.toString();
      if (full.hostname === baseObj.hostname && isLikelyContentUrl(fullStr)) {
        links.push(fullStr);
      }
    } catch {
      // ignore invalid href
    }
  }
  return links;
}

export async function discoverUrls(params, assertPublicTarget) {
  const normTarget = normalizeInputUrl(params?.target);
  if (!normTarget) throw new Error('请输入有效的网站域名或 Sitemap 地址');

  await assertPublicTarget(normTarget);
  const parsed = new URL(normTarget);
  const origin = `${parsed.protocol}//${parsed.host}`;

  const tl = String(params?.target_lang || 'en').trim().toLowerCase();
  const explicitInputLocale = detectUrlLocale(normTarget);
  const maxSitemaps = Math.min(Math.max(Number(params?.max_sitemaps) || 25, 1), 40);
  const maxUrls = Math.min(Math.max(Number(params?.max_urls) || 3000, 10), 5000);

  const reqHeaders = { 'Accept-Language': getAcceptLanguageHeader(tl) };
  const sitemapsChecked = [];
  const discoveredMap = new Map();
  const detectedLocalesSet = new Set();
  let sourceMethod = '';
  let lastFetchError = '';

  const safeFetchText = async (u) => {
    try {
      const res = await fetchPublicResource(u, assertPublicTarget, { headers: reqHeaders, timeoutMs: 15000 });
      if (res.statusCode >= 400) {
        if (!lastFetchError || res.statusCode === 403 || res.statusCode === 503) {
          lastFetchError = `HTTP ${res.statusCode}（${new URL(u).pathname}）`;
        }
        return null;
      }
      return {
        text: decodeBufferToText(res.buffer, res.headers['content-type'], res.finalUrl),
        finalUrl: res.finalUrl,
        contentType: res.headers['content-type'] || ''
      };
    } catch (err) {
      if (!lastFetchError) lastFetchError = err?.message || '网络请求失败';
      return null;
    }
  };

  const candidateSitemaps = [];
  const isDirectXml = normTarget.toLowerCase().endsWith('.xml')
    || normTarget.toLowerCase().endsWith('.xml.gz')
    || parsed.pathname.toLowerCase().includes('sitemap');

  if (isDirectXml) {
    candidateSitemaps.push(normTarget);
  } else {
    const robotsRes = await safeFetchText(`${origin}/robots.txt`);
    if (robotsRes && robotsRes.text) {
      for (const line of robotsRes.text.split(/\r?\n/)) {
        const smMatch = line.match(/^\s*sitemap\s*:\s*(\S+)/i);
        if (smMatch) {
          const smUrl = smMatch[1].trim();
          if (!candidateSitemaps.includes(smUrl)) candidateSitemaps.push(smUrl);
        }
      }
    }
    for (const p of ['/sitemap.xml', '/sitemap_index.xml', '/wp-sitemap.xml', '/post-sitemap.xml', '/sitemap-posts.xml', '/blog/sitemap.xml']) {
      const u = origin + p;
      if (!candidateSitemaps.includes(u)) candidateSitemaps.push(u);
    }
  }

  let queue = [...candidateSitemaps];
  const lowPriorityQueue = [];
  const visitedSm = new Set();
  const normTl = LOCALE_ALIASES[tl] || tl;

  while ((queue.length > 0 || (discoveredMap.size === 0 && lowPriorityQueue.length > 0)) && visitedSm.size < maxSitemaps) {
    const currentSm = queue.length > 0 ? queue.shift() : lowPriorityQueue.shift();
    if (!currentSm || visitedSm.has(currentSm)) continue;
    visitedSm.add(currentSm);

    const fetched = await safeFetchText(currentSm);
    if (!fetched) continue;

    const headSample = fetched.text.slice(0, 600).toLowerCase();
    if (headSample.includes('<html') && !headSample.includes('<urlset') && !headSample.includes('<sitemapindex')) {
      continue;
    }

    const { childSitemaps, pages } = parseXmlSitemapOrFeed(fetched.text);
    if (childSitemaps.length > 0 || pages.length > 0) {
      sitemapsChecked.push(fetched.finalUrl);
      if (!sourceMethod) sourceMethod = 'Sitemap XML 自动解析';
    }

    const batchLocales = new Set(pages.map(p => detectUrlLocale(p.url)));
    for (const loc of batchLocales) {
      if (loc !== 'root') detectedLocalesSet.add(loc);
    }

    const combinedLocales = new Set([...detectedLocalesSet, ...batchLocales]);
    const hasExplicit = [...combinedLocales].some(loc =>
      tl === 'zh' ? ['zh', 'zh-cn', 'zh-tw'].includes(loc) : loc === normTl
    );

    for (const page of pages) {
      const uLoc = detectUrlLocale(page.url);
      if (uLoc !== 'root') detectedLocalesSet.add(uLoc);
      if (tl && tl !== 'all' && tl !== '*') {
        if (!localeMatchesTarget(uLoc, tl, hasExplicit)) continue;
      }
      if (!discoveredMap.has(page.url)) {
        discoveredMap.set(page.url, page.lastmod);
      }
      if (discoveredMap.size >= maxUrls) break;
    }
    if (discoveredMap.size >= maxUrls) break;

    const childLocales = new Map();
    for (const c of childSitemaps) {
      const cLoc = detectSitemapLocale(c);
      childLocales.set(c, cLoc);
      if (cLoc) detectedLocalesSet.add(cLoc);
    }

    const hasExplicitSm = [...childLocales.values()].some(cLoc =>
      cLoc && (tl === 'zh' ? ['zh', 'zh-cn', 'zh-tw'].includes(cLoc) : cLoc === normTl)
    );

    const preferredChildren = [];
    const neutralChildren = [];

    for (const childSm of childSitemaps) {
      if (visitedSm.has(childSm)) continue;
      const cLoc = childLocales.get(childSm);
      if (tl && tl !== 'all' && tl !== '*' && cLoc !== null) {
        if (tl === 'root_only') continue;
        if (tl === 'en' && cLoc !== 'en') continue;
        if (tl === 'zh' && !['zh', 'zh-cn', 'zh-tw'].includes(cLoc)) continue;
        if (tl !== 'en' && tl !== 'zh' && cLoc !== normTl) {
          if (!(tl === 'zh-cn' && cLoc === 'zh')) continue;
        }
      }
      const lowerSm = childSm.toLowerCase();
      if (LOW_PRIORITY_SITEMAP_KEYWORDS.some(k => lowerSm.includes(k))) {
        lowPriorityQueue.push(childSm);
      } else if (cLoc !== null) {
        preferredChildren.push(childSm);
      } else {
        neutralChildren.push(childSm);
      }
    }

    if (hasExplicitSm && preferredChildren.length > 0) {
      queue = [...preferredChildren, ...neutralChildren, ...queue];
    } else {
      queue.push(...preferredChildren, ...neutralChildren);
    }
  }

  // Fallback 1: RSS / Atom feeds
  if (discoveredMap.size === 0 && !isDirectXml) {
    for (const feedPath of ['/feed', '/rss.xml', '/atom.xml', '/index.xml', '/feed.xml']) {
      const fetched = await safeFetchText(origin + feedPath);
      if (!fetched) continue;
      const { pages } = parseXmlSitemapOrFeed(fetched.text);
      if (pages.length > 0) {
        sourceMethod = `RSS/Atom 订阅源解析 (${feedPath})`;
        sitemapsChecked.push(fetched.finalUrl);
        for (const p of pages) {
          const uLoc = detectUrlLocale(p.url);
          if (uLoc !== 'root') detectedLocalesSet.add(uLoc);
          if (localeMatchesTarget(uLoc, tl, false)) {
            discoveredMap.set(p.url, p.lastmod);
          }
        }
        break;
      }
    }
  }

  // Fallback 2: Internal HTML links
  if (discoveredMap.size === 0) {
    const fetched = await safeFetchText(normTarget);
    if (fetched) {
      if (parsed.pathname && parsed.pathname !== '/') {
        discoveredMap.set(fetched.finalUrl, null);
      }
      const internalLinks = extractInternalLinksFromHtml(fetched.text, fetched.finalUrl);
      const effectiveLang = explicitInputLocale === 'root' ? tl : explicitInputLocale;
      for (const fullUrl of internalLinks) {
        const uLoc = detectUrlLocale(fullUrl);
        if (uLoc !== 'root') detectedLocalesSet.add(uLoc);
        if (!localeMatchesTarget(uLoc, effectiveLang, false)) continue;
        if (!discoveredMap.has(fullUrl)) discoveredMap.set(fullUrl, null);
        if (discoveredMap.size >= maxUrls) break;
      }
      if (discoveredMap.size > 0) {
        sourceMethod = '页面内部链接提取（未匹配公开 Sitemap）';
      }
    }
  }

  const hasExplicitFinal = [...discoveredMap.keys()].some(u => {
    const loc = detectUrlLocale(u);
    return tl === 'zh' ? ['zh', 'zh-cn', 'zh-tw'].includes(loc) : loc === normTl;
  });

  const inc = String(params?.include_keyword || '').trim().toLowerCase();
  const exc = String(params?.exclude_keyword || '').trim().toLowerCase();
  const excParts = exc ? exc.split(/[,，\s]+/).map(s => s.trim()).filter(Boolean) : [];
  const scope = String(params?.page_scope || 'articles').trim().toLowerCase();

  const langMatched = [];
  for (const [u, lastmod] of discoveredMap.entries()) {
    const uLoc = detectUrlLocale(u);
    if (tl && tl !== 'all' && tl !== '*' && !localeMatchesTarget(uLoc, tl, hasExplicitFinal)) {
      continue;
    }
    const ptype = classifyUrlPageType(u);
    langMatched.push({ url: u, lastmod, locale: uLoc, page_type: ptype });
  }

  const hasExplicitArticlePaths = langMatched.some(item => item.page_type === 'article');

  const filteredItems = [];
  for (const item of langMatched) {
    if (scope === 'articles') {
      if (hasExplicitArticlePaths) {
        if (item.page_type !== 'article') continue;
      } else {
        let pathOnly = '/';
        try { pathOnly = new URL(item.url).pathname || '/'; } catch {}
        if (item.page_type === 'utility' || item.page_type === 'hub' || pathOnly === '' || pathOnly === '/') {
          continue;
        }
      }
    } else if (scope === 'landing') {
      if (['article', 'hub', 'utility'].includes(item.page_type)) continue;
    }

    const uLow = item.url.toLowerCase();
    if (inc && !uLow.includes(inc)) continue;
    if (excParts.length > 0 && excParts.some(ep => uLow.includes(ep))) continue;
    filteredItems.push(item);
  }

  return {
    target: normTarget,
    origin,
    target_lang: tl,
    page_scope: scope,
    detected_locales: [...detectedLocalesSet].sort(),
    has_explicit_article_paths: hasExplicitArticlePaths,
    source_method: sourceMethod || (lastFetchError ? `抓取受阻：${lastFetchError}` : '未发现对应语种链接'),
    fetch_error: sourceMethod ? '' : lastFetchError,
    sitemaps_checked: sitemapsChecked,
    total_discovered: langMatched.length,
    filtered_count: filteredItems.length,
    urls: filteredItems
  };
}

function evaluateBotRules(rules) {
  let hasRootDisallow = false;
  let hasRootAllow = false;
  let hasPartialDisallow = false;
  for (const r of rules) {
    if (r.directive === 'disallow') {
      if (r.path === '/') hasRootDisallow = true;
      else if (r.path !== '') hasPartialDisallow = true;
    } else if (r.directive === 'allow' && r.path === '/') {
      hasRootAllow = true;
    }
  }
  if (hasRootDisallow && !hasRootAllow) return 'blocked';
  if (hasPartialDisallow && !hasRootAllow) return 'partial';
  return 'allowed';
}

export function parseRobotsForGeo(robotsText) {
  const raw = String(robotsText || '');
  const cloudflareManaged = raw.toLowerCase().includes('# begin cloudflare managed content');
  const agentRules = new Map();
  let currentAgents = [];
  let inRuleSection = false;
  const sitemaps = [];
  const contentSignalsRaw = [];

  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.split('#')[0].trim();
    const colonIdx = line.indexOf(':');
    if (!line || colonIdx === -1) continue;
    const kLow = line.slice(0, colonIdx).trim().toLowerCase();
    const vClean = line.slice(colonIdx + 1).trim();

    if (kLow === 'user-agent') {
      if (inRuleSection) {
        currentAgents = [];
        inRuleSection = false;
      }
      const ua = vClean.toLowerCase();
      currentAgents.push(ua);
      if (!agentRules.has(ua)) agentRules.set(ua, []);
    } else if ((kLow === 'allow' || kLow === 'disallow') && currentAgents.length > 0) {
      inRuleSection = true;
      for (const ua of currentAgents) {
        if (!agentRules.has(ua)) agentRules.set(ua, []);
        agentRules.get(ua).push({ directive: kLow, path: vClean });
      }
    } else if (kLow === 'sitemap' && vClean) {
      sitemaps.push(vClean);
    } else if (kLow === 'content-signal' && vClean) {
      contentSignalsRaw.push(vClean);
    }
  }

  const wildcardStatus = agentRules.has('*') ? evaluateBotRules(agentRules.get('*')) : 'allowed';
  const allDefs = [
    ...TIER1_CRAWLERS.map(([b, desc]) => ({ name: b, desc, tier: 1 })),
    ...TIER2_CRAWLERS.map(([b, desc]) => ({ name: b, desc, tier: 2 })),
    ...TIER3_CRAWLERS.map(([b, desc]) => ({ name: b, desc, tier: 3 }))
  ];

  const crawlersReport = allDefs.map(({ name, desc, tier }) => {
    const bLow = name.toLowerCase();
    const explicit = agentRules.has(bLow);
    const status = explicit ? evaluateBotRules(agentRules.get(bLow)) : wildcardStatus;
    return { name, desc, tier, status, explicit };
  });

  const parsedSignals = {};
  const signalWarnings = [];
  for (const rawCs of contentSignalsRaw) {
    for (const pairRaw of rawCs.split(',')) {
      const pair = pairRaw.trim();
      if (!pair) continue;
      const eqIdx = pair.indexOf('=');
      if (eqIdx === -1) {
        signalWarnings.push(`格式异常: ${pair}`);
        continue;
      }
      const sk = pair.slice(0, eqIdx).trim().toLowerCase();
      const sv = pair.slice(eqIdx + 1).trim().toLowerCase();
      parsedSignals[sk] = sv;
      if (!KNOWN_CONTENT_SIGNAL_KEYS.has(sk)) signalWarnings.push(`未知草案字段: ${sk}`);
      if (sv !== 'yes' && sv !== 'no') signalWarnings.push(`非标准布尔值: ${sk}=${sv}`);
    }
  }

  const t1Blocked = crawlersReport.filter(c => c.tier === 1 && c.status === 'blocked').map(c => c.name);
  const t2Blocked = crawlersReport.filter(c => c.tier === 2 && c.status === 'blocked').map(c => c.name);
  let score = 100 - t1Blocked.length * 15 - t2Blocked.length * 5 - (sitemaps.length === 0 ? 10 : 0);
  score = Math.max(0, Math.min(100, score));

  return {
    crawler_score: score,
    cloudflare_managed: cloudflareManaged,
    sitemaps_in_robots: sitemaps,
    tier1_allowed: 5 - t1Blocked.length,
    tier1_blocked_names: t1Blocked,
    tier2_allowed: 5 - t2Blocked.length,
    crawlers: crawlersReport,
    content_signal: {
      present: contentSignalsRaw.length > 0,
      values: parsedSignals,
      warnings: signalWarnings
    }
  };
}

export function scoreLlmsTxt(llmsText, hasLlmsFull) {
  const txt = String(llmsText || '').trim();
  if (!txt || txt.slice(0, 400).toLowerCase().includes('<html')) {
    return { exists: false, score: 0, detail: '未部署 /llms.txt（AI 索引引导文件）' };
  }
  const hasH1 = /^#\s+\S+/m.test(txt);
  const mdLinks = (txt.match(/\[[^\]]+\]\(https?:\/\/[^)]+\)/g) || []).length;
  const h2Sections = (txt.match(/^##\s+\S+/gm) || []).length;

  if (!hasH1 && mdLinks === 0) {
    return { exists: true, score: 30, detail: '已存在 /llms.txt，但缺少标准 Markdown 标题与链接格式' };
  }
  if (mdLinks < 3) {
    return { exists: true, score: 50, detail: `已存在 /llms.txt（含 ${mdLinks} 条链接，内容较少）` };
  }
  if (hasLlmsFull) {
    return {
      exists: true,
      score: 95,
      detail: `完备部署 /llms.txt（${h2Sections} 个分类、${mdLinks} 条链接）及 /llms-full.txt`
    };
  }
  return {
    exists: true,
    score: 75,
    detail: `已部署合规 /llms.txt（${h2Sections} 个分类、${mdLinks} 条核心文档链接）`
  };
}

export async function checkSiteSignals(params, assertPublicTarget) {
  const sampleUrl = normalizeInputUrl(params?.url);
  if (!sampleUrl) throw new Error('缺少站点 URL');
  await assertPublicTarget(sampleUrl);

  const parsed = new URL(sampleUrl);
  const origin = `${parsed.protocol}//${parsed.host}`;
  const reqHeaders = { 'Accept-Language': getAcceptLanguageHeader(params?.target_lang || 'en') };

  const result = {
    origin,
    robots_found: false,
    crawler_score: 100,
    cloudflare_managed: false,
    tier1_allowed: 5,
    tier1_blocked_names: [],
    tier2_allowed: 5,
    crawlers: [],
    content_signal: { present: false, values: {}, warnings: [] },
    llms_txt: { exists: false, score: 0, detail: '未部署 /llms.txt' },
    llms_full_exists: false,
    markdown_negotiation: false,
    rfc8288_link_header: ''
  };

  // Run robots.txt, llms.txt, llms-full.txt, and markdown negotiation in parallel
  const [robotsSettled, llmsSettled, llmsFullSettled, mdSettled] = await Promise.allSettled([
    fetchPublicResource(`${origin}/robots.txt`, assertPublicTarget, { headers: reqHeaders, timeoutMs: 10000 }),
    fetchPublicResource(`${origin}/llms.txt`, assertPublicTarget, { headers: reqHeaders, timeoutMs: 10000 }),
    fetchPublicResource(`${origin}/llms-full.txt`, assertPublicTarget, { headers: reqHeaders, timeoutMs: 10000 }),
    fetchPublicResource(sampleUrl, assertPublicTarget, {
      headers: { ...reqHeaders, 'Accept': 'text/markdown, text/plain;q=0.9, text/html;q=0.8' },
      timeoutMs: 10000
    })
  ]);

  if (robotsSettled.status === 'fulfilled' && robotsSettled.value.statusCode === 200) {
    const rText = decodeBufferToText(robotsSettled.value.buffer, robotsSettled.value.headers['content-type']);
    if (!rText.slice(0, 300).toLowerCase().includes('<html')) {
      result.robots_found = true;
      Object.assign(result, parseRobotsForGeo(rText));
    } else {
      Object.assign(result, parseRobotsForGeo(''));
    }
  } else {
    Object.assign(result, parseRobotsForGeo(''));
  }

  let llmsText = '';
  let hasFull = false;
  if (llmsSettled.status === 'fulfilled' && llmsSettled.value.statusCode === 200) {
    const ctype = llmsSettled.value.headers['content-type'] || '';
    const txt = decodeBufferToText(llmsSettled.value.buffer, ctype);
    if (!ctype.includes('html') && !txt.slice(0, 300).toLowerCase().includes('<html')) {
      llmsText = txt;
    }
  }
  if (llmsFullSettled.status === 'fulfilled' && llmsFullSettled.value.statusCode === 200) {
    const ctype = llmsFullSettled.value.headers['content-type'] || '';
    const txt = decodeBufferToText(llmsFullSettled.value.buffer, ctype);
    if (!ctype.includes('html') && !txt.slice(0, 300).toLowerCase().includes('<html') && txt.trim().length > 50) {
      hasFull = true;
    }
  }
  result.llms_full_exists = hasFull;
  result.llms_txt = scoreLlmsTxt(llmsText, hasFull);

  if (mdSettled.status === 'fulfilled') {
    const ctypeM = mdSettled.value.headers['content-type'] || '';
    if (ctypeM.includes('text/markdown')) result.markdown_negotiation = true;
    const linkHdr = mdSettled.value.headers['link'] || '';
    if (linkHdr) result.rfc8288_link_header = linkHdr.slice(0, 240);
  }

  return result;
}

export async function fetchPageHtml(params, assertPublicTarget) {
  const targetUrl = normalizeInputUrl(params?.url);
  if (!targetUrl) throw new Error('缺少文章 URL');

  const reqHeaders = {
    'Accept-Language': getAcceptLanguageHeader(params?.target_lang || 'en')
  };

  try {
    const res = await fetchPublicResource(targetUrl, assertPublicTarget, {
      headers: reqHeaders,
      timeoutMs: 20000
    });
    const rawHtml = decodeBufferToText(res.buffer, res.headers['content-type'], res.finalUrl);
    return {
      ok: res.statusCode >= 200 && res.statusCode < 400,
      url: targetUrl,
      final_url: res.finalUrl,
      status_code: res.statusCode,
      redirect_count: res.redirectCount,
      response_headers: res.headers,
      raw_html: rawHtml,
      fetch_error: res.statusCode >= 400 ? `HTTP ${res.statusCode}` : ''
    };
  } catch (err) {
    return {
      ok: false,
      url: targetUrl,
      final_url: targetUrl,
      status_code: 0,
      redirect_count: 0,
      response_headers: {},
      raw_html: '',
      fetch_error: err.message || '抓取异常'
    };
  }
}
