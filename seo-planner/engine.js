/**
 * SEO 倒推测算台 — 核心算法引擎 (v1.0 算法规格完整实现)
 * 支持 B 端询盘线与 C 端订单线：
 * 1) 真实词库 CSV + GSC + Sitemap 词簇级精确规划
 * 2) 汇总搜索量 / 候选簇手填测算（对齐规格书 3.5 & 4.5 算例）
 * 3) 无词库 60/30/10 降级估算
 * 4) 杠杆情景推演与 ±20% 参数敏感性龙卷风分析
 */

import { KNOWN_LIMITATIONS } from './demo-data.js';

export const DEF = {
  B: {
    goalMode: 'mql', // 'mql' | 'rev'
    tMql: 30,
    bRev: 900000,
    dealValue: 150000,
    closeRate: 20,
    curB: 10,
    mqlr: 55,
    zvu: 1.3,
    cv: [2.5, 0.8, 0.15],
    up: [40, 80, 150],
    M: 7,
    mStock: 2,
    kpp: 8,
    T: 12,
    cap: 8,
    cost: 15000,
    bench: 1000,
    maturityTarget: 1.0,
    minPagesL3: 0,
    highTicket: false,
    manualV: [0, 0, 0],
    manualStockUV: [0, 0, 0],
    manualClusters: [0, 0, 0]
  },
  C: {
    rev: 300000,
    aov: 300,
    rep: 30,
    bd: 200,
    curC: 0,
    cv: [2.5, 1.0, 0.2],
    up: [150, 300, 500],
    sb: [50, 30, 20],
    idx: 80,
    seasonIndex: 1.0,
    aovUplift: 0,
    cvrUplift: 0,
    M: 6,
    mStock: 2,
    kpp: 8,
    T: 11,
    cap: 60,
    cost: 20000,
    bench: 90,
    margin: 40,
    rpc: 0.5,
    maturityTarget: 1.0,
    minPagesL3: 0,
    recoAsL1: true,
    manualV: [0, 0, 0],
    manualStockUV: [0, 0, 0],
    manualClusters: [0, 0, 0]
  }
};

export const TIER_PRESETS = {
  B: {
    conservative: { label: '保守档', site: 'new', cv1: 2.0, up1: 20 },
    default: { label: '默认档', site: 'normal', cv1: 2.5, up1: 40 },
    optimistic: { label: '乐观档', site: 'strong', cv1: 4.5, up1: 80 },
    highTicket: { label: '高客单非标品', site: 'normal', cv1: 3.5, up1: 25 }
  },
  C: {
    conservative: { label: '保守档', site: 'new', cv1: 1.5, up1: 80, sb1: 70 },
    default: { label: '默认档', site: 'normal', cv1: 2.5, up1: 150, sb1: 50 },
    optimistic: { label: '乐观档', site: 'strong', cv1: 4.0, up1: 300, sb1: 30 }
  }
};

export const CAPTURE = { new: 0.06, normal: 0.10, strong: 0.15 };
export const LAYERS = ['L1', 'L2', 'L3'];
export const LNAME = {
  B: { L1: 'L1 采购词', L2: 'L2 选型对比词', L3: 'L3 科普词' },
  C: { L1: 'L1 交易词', L2: 'L2 对比评测词', L3: 'L3 内容灵感词' }
};

export const DICT = {
  L1: [
    '价格', '报价', '多少钱', '厂家', '厂商', '供应商', '批发', '定制', '采购', '购买',
    '哪里买', '现货', '包邮', '源头', '工厂', '官网',
    'price', 'quote', 'cost', 'manufacturer', 'supplier', 'wholesale', 'buy', 'for sale', 'cheap', 'near me'
  ],
  L2: [
    '哪个好', '哪家好', '牌子', '对比', '区别', 'vs', '怎么选', '选型', '推荐', '排行', '排名',
    '测评', '评测', '案例', '解决方案', '方案', '替代', '好不好',
    'best', 'compare', 'review', 'alternative', 'top', 'versus', 'which', 'case study', 'solution'
  ],
  L3: [
    '是什么', '什么是', '原理', '怎么', '如何', '教程', '为什么', '图解', '技巧', '搭配',
    '保养', '维护', '故障', '对照表', '多厚', '操作', '攻略', '怎么办', '灵感', '送什么',
    'what is', 'how to', 'why', 'guide', 'tutorial', 'ideas'
  ]
};

const EXTRA_STOP = ['的', '有哪些', '哪里', '哪家', '什么', '2024', '2025', '2026', '一台', 'the', 'a', 'of', 'in', 'and'];

export const URLRULE = {
  L1: /\/(products?|collections?|category|categories|solutions?|shop|item)\b/i,
  L2: /\/(compare|vs|best-|reviews?|case-studies|cases|guides?)\b/i,
  L3: /\/(blog|news|faq|resources?|wiki|article|articles)\b/i
};

export const UTIL_URL = /\/(about|contact|privacy|terms|cart|login|account|search|checkout|policy|refund)\b/i;

export const COLN = {
  '/products/': '产品/型号参数页',
  '/solutions/': '行业解决方案页',
  '/compare/': '竞品/技术对比页',
  '/case-studies/': '客户案例页',
  '/guides/': '选型/价格指南页',
  '/resources/': '工具/对照表/FAQ',
  '/blog/': '科普/灵感文章',
  '/collections/': '品类/属性筛选页',
  '/reviews/': '深度测评页',
  '/best/': '榜单/推荐合集页'
};

export function ctrAt(p) {
  const r = Math.round(p);
  if (r <= 1) return 0.28;
  if (r === 2) return 0.15;
  if (r === 3) return 0.10;
  if (r <= 5) return 0.06;
  if (r <= 10) return 0.025;
  if (r <= 20) return 0.01;
  return 0.002;
}

export const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
export const isAscii = (s) => /^[\x20-\x7e]+$/.test(s);

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function hasTerm(k, t) {
  return isAscii(t)
    ? new RegExp('(^|[^a-z0-9])' + escapeRe(t) + '([^a-z0-9]|$)').test(k)
    : k.includes(t);
}

export function classify(k, brands, unmatched = 'L1', line = 'B', recoAsL1 = true, aiOverrides = null) {
  if (brands.some(b => b && k.includes(b))) return 'BR';
  if (aiOverrides && aiOverrides[k] && LAYERS.includes(aiOverrides[k])) {
    return aiOverrides[k];
  }
  if (line === 'C' && recoAsL1 && /(推荐|最好|best)/.test(k) && !/(哪个|区别|对比|vs|测评|评测)/.test(k)) {
    return 'L1';
  }
  for (const L of LAYERS) {
    if (DICT[L].some(t => hasTerm(k, t))) return L;
  }
  return unmatched;
}

export function isRuleMatched(k, brands, line = 'B', recoAsL1 = true) {
  if (brands.some(b => b && k.includes(b))) return true;
  if (line === 'C' && recoAsL1 && /(推荐|最好|best)/.test(k) && !/(哪个|区别|对比|vs|测评|评测)/.test(k)) {
    return true;
  }
  for (const L of LAYERS) {
    if (DICT[L].some(t => hasTerm(k, t))) return true;
  }
  return false;
}

export function core(k) {
  let c = k;
  const all = [...DICT.L1, ...DICT.L2, ...DICT.L3, ...EXTRA_STOP].sort((a, b) => b.length - a.length);
  for (let pass = 0; pass < 2; pass++) {
    for (const t of all) {
      c = isAscii(t)
        ? c.replace(new RegExp('(^|[^a-z0-9])' + escapeRe(t) + '(?=[^a-z0-9]|$)', 'g'), '$1')
        : c.split(t).join('');
    }
  }
  c = c.replace(/[\s\-_,，。、?？!！:：()（）"'“”]+/g, '');
  return c || k.replace(/\s+/g, '');
}

export function pathOf(u) {
  if (!u) return '';
  try {
    return new URL(u, 'https://x.invalid').pathname || '/';
  } catch {
    return String(u);
  }
}

export function urlIntent(u) {
  const p = pathOf(u);
  if (p === '/' || p === '') return 'HOME';
  for (const L of LAYERS) {
    if (URLRULE[L].test(p)) return L;
  }
  return '';
}

export function waterfall(gap, caps) {
  let R = gap;
  const alloc = caps.map(c => {
    const q = Math.min(R, Math.max(0, c));
    R -= q;
    return q;
  });
  return { alloc, unmet: Math.max(0, R) };
}

export function light1(gap, caps, alloc) {
  if (gap <= 0) return 'g';
  if (caps[0] >= gap - 1e-9) return 'g';
  if (caps[0] + caps[1] >= gap - 1e-9) return 'y';
  if (caps[0] + caps[1] + caps[2] >= gap - 1e-9 && alloc[2] / gap <= 0.25 + 1e-9) return 'y';
  return 'r';
}

export function fmt(n) {
  if (!isFinite(n)) return '∞';
  return Number(n).toLocaleString('zh-CN', { maximumFractionDigits: Math.abs(n) < 10 && n % 1 !== 0 ? 1 : 0 });
}

/* ==================== CSV / Sitemap / 工作台词库解析 ==================== */

export function parseCSV(t) {
  const text = String(t || '').replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/)[0] || '';
  const d = (first.match(/\t/g) || []).length > (first.match(/,/g) || []).length ? '\t' : ',';
  const rows = [];
  let row = [];
  let f = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') {
        if (text[i + 1] === '"') { f += '"'; i++; } else q = false;
      } else f += ch;
    } else if (ch === '"') {
      q = true;
    } else if (ch === d) {
      row.push(f); f = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(f); rows.push(row); row = []; f = '';
    } else {
      f += ch;
    }
  }
  if (f || row.length) {
    row.push(f);
    rows.push(row);
  }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}

export function toNum(s) {
  const v = parseFloat(String(s ?? '').replace(/[,%\s¥$€]/g, ''));
  return isFinite(v) ? v : 0;
}

function pickCol(headers, regexes) {
  for (const re of regexes) {
    const idx = headers.findIndex(x => re.test(String(x || '').trim()));
    if (idx >= 0) return idx;
  }
  return -1;
}

export function loadKwCsv(text) {
  const r = parseCSV(text);
  if (r.length < 2) throw new Error('文件为空或缺少数据行');
  const h = r[0];
  const ki = pickCol(h, [/^(关键词|关键字|keyword|keywords|query|查询|热门查询|搜索词)$/i, /关键词|keyword|query|搜索词/i]);
  const vi = pickCol(h, [/^(搜索量|月搜索量|volume|search volume|avg\.?\s*monthly searches)$/i, /搜索量|volume|检索量|searches|指数/i]);
  if (ki < 0 || vi < 0) throw new Error('未识别到“关键词”或“搜索量”列，请检查表头');
  const daily = /日/.test(h[vi]);
  const rows = r.slice(1)
    .map(x => ({ kw: String(x[ki] || '').trim(), vol: toNum(x[vi]) * (daily ? 30 : 1) }))
    .filter(x => x.kw);
  if (!rows.length) throw new Error('未解析出有效关键词行');
  return {
    rows,
    msg: `${rows.length} 个关键词，识别列：${h[ki]} / ${h[vi]}${daily ? '（日检索量已自动 ×30）' : ''}`
  };
}

export function loadGscCsv(text) {
  const r = parseCSV(text);
  if (r.length < 2) throw new Error('文件为空或缺少数据行');
  const h = r[0];
  const qi = pickCol(h, [/^(query|queries|top queries|查询|热门查询|关键词|搜索查询)$/i, /query|查询/i]);
  const pi = pickCol(h, [/^(page|landing page|url|网页|排名靠前的网页|top pages|页面|着陆页)$/i, /page|网页|url|着陆/i]);
  const ci = pickCol(h, [/^(clicks|点击次数|点击)$/i, /clicks|点击次数|点击/i]);
  const ii = pickCol(h, [/^(impressions|展示|展示次数)$/i, /impression|展示/i]);
  const si = pickCol(h, [/^(position|average position|排名|平均排名)$/i, /position|平均排名|排名/i]);
  if (qi < 0 || ii < 0 || si < 0) {
    throw new Error('需要包含“查询(Query)、展示(Impressions)、排名(Position)”列（仅网页汇总表无法按词诊断）');
  }
  const rows = r.slice(1)
    .map(x => {
      const impr = toNum(x[ii]);
      const clk = ci >= 0 ? toNum(x[ci]) : 0;
      return {
        q: String(x[qi] || '').trim(),
        page: pi >= 0 ? String(x[pi] || '').trim() : '',
        impr,
        clk,
        pos: toNum(x[si]) || 100
      };
    })
    .filter(x => x.q && x.impr > 0);
  if (!rows.length) throw new Error('未解析出有效 GSC 查询记录（展示需 > 0）');
  return {
    rows,
    msg: `${rows.length} 条记录${pi >= 0 ? '（含落地页明细）' : '（无落地页列，仅诊断排名/CTR，不判错配）'}`
  };
}

export function loadSitemapText(text) {
  const raw = String(text || '');
  let urls = [...raw.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map(m => m[1].trim());
  if (!urls.length) {
    urls = raw.split(/[\r\n,]+/)
      .map(s => s.trim())
      .filter(s => /^https?:\/\//i.test(s) || s.startsWith('/'));
  }
  const unique = [...new Set(urls)];
  if (!unique.length) throw new Error('未在文件中识别到有效的 URL 或 <loc> 节点');
  return {
    rows: unique,
    msg: `已载入 ${unique.length} 个去重 URL`
  };
}

/**
 * 从智能写作台 localStorage['seo_writer_gsc_keywords'] 分流词库与 GSC 数据
 */
export function splitSyncedWorkspaceKeywords(list) {
  if (!Array.isArray(list)) return { kwRows: [], gscRows: [] };
  const kwRows = [];
  const gscRows = [];
  for (const item of list) {
    const query = String(item?.query || item?.keyword || '').trim();
    if (!query) continue;
    const src = String(item.source || 'gsc').toLowerCase();
    if (src === 'gsc' && (Number(item.impressions) > 0 || Number(item.clicks) > 0)) {
      gscRows.push({
        q: query,
        page: String(item.page || item.url || '').trim(),
        impr: Math.max(1, Number(item.impressions) || 0),
        clk: Math.max(0, Number(item.clicks) || 0),
        pos: Number(item.position) || 50
      });
    }
    if (Number(item.volume) > 0 || src !== 'gsc') {
      kwRows.push({
        kw: query,
        vol: Math.max(0, Number(item.volume) || 0)
      });
    }
  }
  return { kwRows, gscRows };
}

/* ==================== 核心测算引擎 ==================== */

export function compute(S, options = {}) {
  const line = S.line === 'C' ? 'C' : 'B';
  const def = DEF[line];
  const P = {
    ...def,
    ...(S.p || {}),
    cv: Array.isArray(S.p?.cv) ? [...S.p.cv] : [...def.cv],
    up: Array.isArray(S.p?.up) ? [...S.p.up] : [...def.up],
    sb: Array.isArray(S.p?.sb) ? [...S.p.sb] : [...(def.sb || [50, 30, 20])],
    manualV: Array.isArray(S.p?.manualV) ? [...S.p.manualV] : [0, 0, 0],
    manualStockUV: Array.isArray(S.p?.manualStockUV) ? [...S.p.manualStockUV] : [0, 0, 0],
    manualClusters: Array.isArray(S.p?.manualClusters) ? [...S.p.manualClusters] : [0, 0, 0]
  };

  const cap = CAPTURE[P.site] || CAPTURE.normal;
  const brands = String(P.brands || '').split(/[,，\s]+/).map(norm).filter(Boolean);
  const dayF = 30 / (Number(P.days) || 90);
  const recoAsL1 = P.recoAsL1 !== false;
  const unmatchedLayer = LAYERS.includes(P.unmatched) ? P.unmatched : 'L1';
  const aiOverrides = S.aiOverrides || null;

  // 1. 合并关键词与 GSC 明细
  const K = new Map();
  for (const r of (S.kw || [])) {
    const k = norm(r.kw);
    if (!k) continue;
    const e = K.get(k) || { kw: k, vol: 0, src: '词库', impr: 0, clk: 0, posW: 0, pages: new Map() };
    e.vol = Math.max(e.vol, Number(r.vol) || 0);
    e.src = '词库';
    K.set(k, e);
  }
  for (const r of (S.gsc || [])) {
    const k = norm(r.q);
    if (!k) continue;
    let e = K.get(k);
    if (!e) {
      e = { kw: k, vol: 0, src: 'GSC', impr: 0, clk: 0, posW: 0, pages: new Map() };
      K.set(k, e);
    }
    const impr = Number(r.impr) || 0;
    const clk = Number(r.clk) || 0;
    const pos = Number(r.pos) || 100;
    e.impr += impr;
    e.clk += clk;
    e.posW += pos * impr;
    if (r.page) e.pages.set(r.page, (e.pages.get(r.page) || 0) + impr);
  }

  let unmatchedKwCount = 0;
  for (const e of K.values()) {
    e.imprM = e.impr * dayF;
    e.clkM = e.clk * dayF;
    if (e.src === 'GSC') e.vol = Math.round(e.imprM);
    e.ruleMatched = isRuleMatched(e.kw, brands, line, recoAsL1);
    if (!e.ruleMatched && !(aiOverrides && aiOverrides[e.kw])) unmatchedKwCount++;
    e.intent = classify(e.kw, brands, unmatchedLayer, line, recoAsL1, aiOverrides);
    e.aiClassified = Boolean(aiOverrides && aiOverrides[e.kw]);
  }

  const brandKw = [...K.values()].filter(e => e.intent === 'BR');

  // 2. 聚合成意图词簇
  const C = new Map();
  for (const e of K.values()) {
    if (e.intent === 'BR') continue;
    const key = e.intent + '|' + core(e.kw);
    const c = C.get(key) || {
      key,
      intent: e.intent,
      core: core(e.kw),
      kws: [],
      vol: 0,
      imprM: 0,
      clkM: 0,
      posW: 0,
      pages: new Map()
    };
    c.kws.push(e);
    c.vol += e.vol;
    c.imprM += e.imprM;
    c.clkM += e.clkM;
    c.posW += e.posW * dayF;
    for (const [pg, v] of e.pages) {
      c.pages.set(pg, (c.pages.get(pg) || 0) + v * dayF);
    }
    C.set(key, c);
  }

  const hasGsc = (S.gsc || []).length > 0;
  const hasPage = (S.gsc || []).some(r => Boolean(r.page));
  const clusters = [...C.values()];

  for (const c of clusters) {
    c.kws.sort((a, b) => b.vol - a.vol);
    c.head = c.kws[0].kw;
    c.pos = c.imprM > 0 ? c.posW / c.imprM : 0;
    c.ctr = c.imprM > 0 ? c.clkM / c.imprM : 0;
    c.page = [...c.pages.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    c.dUV = 0;

    if (!hasGsc) {
      c.status = 'none';
      c.why = '未上传 GSC，默认按未布局测算';
    } else if (c.imprM <= 0) {
      c.status = 'none';
      c.why = 'GSC 中无展示';
    } else {
      const pi = c.page ? urlIntent(c.page) : '';
      if (hasPage && c.intent !== 'L3' && (pi === 'HOME' || (pi && pi !== c.intent))) {
        c.status = 'mis';
        c.why = `有展示但落在${pi === 'HOME' ? '首页' : pi + ' 类页面'}，缺专属承接页（P0）`;
      } else if (c.pos <= 3.5) {
        if (c.ctr < ctrAt(c.pos) * 0.7) {
          c.status = 'fix';
          c.dUV = Math.max(0, c.imprM * (ctrAt(c.pos) - c.ctr));
          c.why = '排名前 3 但点击率偏低，改写标题/描述可提流';
        } else {
          c.status = 'good';
          c.why = '排名前 3，点击率正常';
        }
      } else if (c.pos <= 20) {
        if (c.imprM >= 100) {
          c.status = 'quick';
          c.dUV = Math.max(0, c.imprM * (ctrAt(3) - c.ctr));
          c.why = '排名 4–20 且月展示 ≥100，推入前 3 可快速增流';
        } else {
          c.status = 'weak';
          c.why = '排名 4–20 但展示量偏小（<100/月）';
        }
      } else {
        c.status = 'none';
        c.why = '排名 20 名以外，视为未有效布局';
      }
    }
  }

  // 3. 各意图层汇总指标（兼容真实词簇明细 vs 手填汇总搜索量）
  const hasClusterData = clusters.length > 0;
  const hasManualV = !hasClusterData && P.manualV.some(v => Number(v) > 0);
  const hasKw = hasClusterData || hasManualV;
  const dataMode = hasClusterData ? 'cluster' : hasManualV ? 'manual' : 'fallback';

  const L = {};
  LAYERS.forEach((l, i) => {
    const cs = clusters.filter(c => c.intent === l);
    const V = hasClusterData ? cs.reduce((s, c) => s + c.vol, 0) : (Number(P.manualV[i]) || 0);
    const uvStock = hasClusterData
      ? cs.reduce((s, c) => s + c.dUV, 0)
      : Math.max(0, Number(P.manualStockUV[i]) || 0);
    const uvCur = cs.reduce((s, c) => s + c.clkM, 0);
    const cand = cs.filter(c => c.status === 'none' || c.status === 'mis');
    const stockPages = new Set(cs.filter(c => c.status === 'quick' || c.status === 'fix').map(c => c.page || c.head)).size;
    L[l] = { cs, V, uvStock, uvCur, cand, stockPages, manualCandCount: Math.max(0, Number(P.manualClusters[i]) || 0) };
  });

  // 4. 第 0 层 & 第 1 层：目标拆解与现状扣除
  const cvUpliftMult = line === 'C' ? (1 + (Number(P.cvrUplift) || 0) / 100) : 1;
  const cv = P.cv.map(x => Math.max(0.0001, (Number(x) || 0.01) / 100 * cvUpliftMult));
  const cvPct = cv.map(x => Number((x * 100).toFixed(3)));

  let total, gap, targetTxt, unit, effectiveTargetMql = P.tMql, effectiveAov = P.aov;
  if (line === 'B') {
    unit = '询盘';
    if (P.goalMode === 'rev' && P.bRev > 0 && P.dealValue > 0 && P.closeRate > 0) {
      effectiveTargetMql = P.bRev / P.dealValue / (P.closeRate / 100);
      total = effectiveTargetMql / (P.mqlr / 100);
      gap = Math.max(0, total - P.curB);
      targetTxt = `月营收 ${fmt(P.bRev)} 元 ÷ 成交均价 ${fmt(P.dealValue)} 元 ÷ 成交率 ${P.closeRate}% = ${fmt(effectiveTargetMql)} MQL；再 ÷ 有效率 ${P.mqlr}%`;
    } else {
      effectiveTargetMql = Number(P.tMql) || 0;
      total = effectiveTargetMql / ((Number(P.mqlr) || 55) / 100);
      gap = Math.max(0, total - (Number(P.curB) || 0));
      targetTxt = `${fmt(effectiveTargetMql)} 个 MQL ÷ 询盘有效率 ${P.mqlr}%（扣现有非品牌询盘 ${P.curB}）`;
    }
  } else {
    unit = '订单';
    effectiveAov = (Number(P.aov) || 1) * (1 + (Number(P.aovUplift) || 0) / 100);
    total = (Number(P.rev) || 0) / effectiveAov;
    const repOrders = total * ((Number(P.rep) || 0) / 100);
    gap = Math.max(0, total - repOrders - (Number(P.bd) || 0) - (Number(P.curC) || 0));
    targetTxt = `月营收 ${fmt(P.rev)} 元 ÷ 客单价 ${fmt(effectiveAov)} 元 = ${fmt(total)} 单；扣复购 ${fmt(repOrders)}、品牌直接 ${P.bd}、现有自然 ${P.curC}`;
  }

  // 5. 闸门一：市场天花板与瀑布式分配
  const seasonIdx = line === 'C' ? (Number(P.seasonIndex) || 1.0) : 1.0;
  const TC = LAYERS.map((l, i) => {
    if (line === 'B') {
      return L[l].V * (i === 0 ? (Number(P.zvu) || 1) : 1) * cap;
    }
    return L[l].V * seasonIdx * cap * (1 - (Number(P.sb[i]) || 0) / 100);
  });
  const QC = TC.map((t, i) => t * cv[i]);

  let alloc, unmet, g1;
  if (hasKw) {
    const w = waterfall(gap, QC);
    alloc = w.alloc;
    unmet = w.unmet;
    g1 = light1(gap, QC, alloc);
  } else {
    alloc = [0.6, 0.3, 0.1].map(s => gap * s);
    unmet = 0;
    g1 = 'n';
  }

  // 6. 各层所需 UV 与新建页面规划（闸门二）
  const UV = alloc.map((q, i) => q / cv[i]);
  const idxRate = line === 'C' ? Math.max(0.05, (Number(P.idx) || 80) / 100) : 1;
  const ach = (c, i) =>
    c.vol * cap
    * (line === 'B' && i === 0 ? (Number(P.zvu) || 1) : 1)
    * (line === 'C' ? seasonIdx * (1 - (Number(P.sb[i]) || 0) / 100) * idxRate : 1);

  const minL3 = Math.max(0, Math.round(Number(P.minPagesL3) || 0));

  const plan = LAYERS.map((l, i) => {
    const need = Math.max(0, UV[i] - L[l].uvStock);
    const minPagesForLayer = i === 2 ? minL3 : 0;

    if (!hasClusterData) {
      const pNet = Math.ceil(need / Math.max(1, Number(P.up[i]) || 1) - 1e-9);
      const pGross = line === 'C' ? Math.ceil(pNet / idxRate - 1e-9) : pNet;
      const n = Math.max(minPagesForLayer, Math.max(0, pGross));
      return {
        l,
        need,
        picked: [],
        n,
        pNet: Math.max(0, pNet),
        candAch: 0,
        shortUV: 0,
        shortPages: 0
      };
    }

    const cand = [...L[l].cand].sort((a, b) => (b.status === 'mis') - (a.status === 'mis') || b.vol - a.vol);
    cand.forEach(c => { c.ach = ach(c, i); });
    const candAch = cand.reduce((s, c) => s + c.ach, 0);
    const picked = [];
    let cum = 0;
    for (const c of cand) {
      if (c.status === 'mis' || cum < need - 1e-9 || picked.length < minPagesForLayer) {
        picked.push(c);
        cum += c.ach;
      } else {
        break;
      }
    }
    const shortUV = Math.max(0, need - cum);
    const shortPages = shortUV > 0
      ? Math.ceil(shortUV / Math.max(1, Number(P.up[i]) || 1) / idxRate - 1e-9)
      : 0;
    return { l, need, picked, n: picked.length, pNet: picked.length, candAch, shortUV, shortPages };
  });

  const pnew = plan.map(p => p.n);
  const pTot = pnew.reduce((a, b) => a + b, 0);
  const shortPagesTot = plan.reduce((a, p) => a + p.shortPages, 0);

  // 闸门二判定
  let g2 = 'n';
  let ratio = [0, 0, 0];
  if (hasClusterData) {
    ratio = plan.map(p => (p.need <= 0 ? 0 : p.candAch > 0 ? p.need / p.candAch : Infinity));
    const mx = Math.max(...ratio);
    g2 = mx <= 0.8 + 1e-9 ? 'g' : mx <= 1.0 + 1e-9 ? 'y' : 'r';
  } else if (P.manualClusters.some(c => Number(c) > 0)) {
    ratio = plan.map((p, i) => {
      const availCand = Number(P.manualClusters[i]) || 0;
      if (p.n <= 0) return 0;
      return availCand > 0 ? p.n / availCand : Infinity;
    });
    const mx = Math.max(...ratio);
    g2 = mx <= 0.8 + 1e-9 ? 'g' : mx <= 1.0 + 1e-9 ? 'y' : 'r';
  }

  // 7. 闸门三：时间与爬坡期（支持 maturityTarget 宽松口径）
  const matTarget = Math.min(1, Math.max(0.5, Number(P.maturityTarget) || 1.0));
  const effM = (Number(P.M) || 1) * matTarget;
  const avail = (Number(P.T) || 1) - effM;
  const capPerMonth = Math.max(1, Number(P.cap) || 1);
  const rReq = pTot === 0 ? 0 : avail > 0 ? Math.ceil(pTot / avail - 1e-9) : Infinity;
  const tAch = pTot === 0 ? 0 : Math.ceil(effM + Math.ceil(pTot / capPerMonth) - 1e-9);
  const g3 = pTot === 0
    ? 'g'
    : avail <= 0
      ? 'r'
      : rReq <= capPerMonth
        ? 'g'
        : rReq <= 1.5 * capPerMonth
          ? 'y'
          : 'r';

  // 8. 闸门四：经济性
  let g4 = 'n';
  let unitCost = null;
  let g4txt = '';
  const got = Math.max(0, gap - unmet);
  if (P.cost > 0 && P.bench > 0 && got > 0) {
    if (line === 'B') {
      const mqlSeo = got * ((Number(P.mqlr) || 55) / 100);
      unitCost = P.cost / mqlSeo;
      const k = unitCost / P.bench;
      g4 = k <= 0.7 + 1e-9 ? 'g' : k <= 1.0 + 1e-9 ? 'y' : 'r';
      g4txt = `SEO 稳定期每 MQL ${fmt(unitCost)} 元（月产 ${fmt(mqlSeo)} MQL），是对比渠道（${fmt(P.bench)} 元）的 ${k.toFixed(2)} 倍`;
    } else {
      unitCost = P.cost / got;
      const gp = effectiveAov * ((Number(P.margin) || 0) / 100);
      const rpc = Number(P.rpc) || 0;
      const ltv = rpc < 0.2 ? gp : gp * (1 + rpc);
      const k = unitCost / P.bench;
      const hasMargin = P.margin > 0;
      const passMargin = !hasMargin || unitCost <= ltv + 1e-9;
      g4 = (k <= 0.7 + 1e-9 && passMargin) ? 'g' : (k <= 1.0 + 1e-9 && passMargin) ? 'y' : 'r';
      g4txt = `每单获客成本 ${fmt(unitCost)} 元，是付费投流（${fmt(P.bench)} 元）的 ${k.toFixed(2)} 倍`
        + (hasMargin ? `；${rpc < 0.2 ? '首单毛利上限' : '12 个月毛利 LTV'} ${fmt(ltv)} 元` : '');
    }
  }

  const order = { r: 3, y: 2, g: 1, n: 0 };
  const lights = [g1, g2, g3, g4];
  const uncheckedCount = lights.filter(x => x === 'n').length;
  const worst = lights.reduce((a, b) => (order[b] > order[a] ? b : a), 'n');
  const gateNames = ['市场天花板', '供给', '时间', '经济性'];
  const why = lights.map((x, i) => (x === worst && worst !== 'g' && worst !== 'n' ? gateNames[i] : null)).filter(Boolean);

  const kwNeed = hasClusterData
    ? plan.map((p, i) =>
      p.picked.reduce((s, c) => s + c.kws.length, 0)
      + L[LAYERS[i]].cs.filter(c => c.status === 'quick' || c.status === 'fix').reduce((s, c) => s + c.kws.length, 0)
    )
    : pnew.map((p, i) => (p + L[LAYERS[i]].stockPages) * (Number(P.kpp) || 8));

  // 僵尸页识别
  const zombies = computeZombies(S, hasPage);

  const baseRes = {
    line,
    p: P,
    dataMode,
    unit,
    effectiveTargetMql,
    effectiveAov,
    total,
    gap,
    targetTxt,
    L,
    TC,
    QC,
     cvPct,
    alloc,
    unmet,
    UV,
    pnew,
    pTot,
    shortPagesTot,
    effectivePages: pTot + shortPagesTot,
    ratio,
    effM,
    avail,
    rReq,
    tAch,
    lights,
    uncheckedCount,
    worst,
    why,
    unitCost,
    g4txt,
    plan,
    clusters,
    brandKw,
    unmatchedKwCount,
    zombies,
    hasGsc,
    hasPage,
    hasKw,
    hasClusterData,
    kwNeed,
    cap,
    seoShare: gap > 0 ? got / gap : 1
  };

  if (!options.skipAnalysis) {
    baseRes.scenarios = computeScenarios(S, baseRes);
    baseRes.sensitivity = computeSensitivity(S, baseRes);
  }

  return baseRes;
}

export function computeZombies(S, hasPage) {
  const urls = S.urls || [];
  if (!urls.length || !hasPage) return [];
  const imp = new Map();
  for (const g of (S.gsc || [])) {
    const p = pathOf(g.page);
    imp.set(p, (imp.get(p) || 0) + (Number(g.impr) || 0));
  }
  return urls.filter(u => {
    const p = pathOf(u);
    return p !== '/' && !UTIL_URL.test(p) && (imp.get(p) || 0) < 10;
  });
}

export function colOf(c, line) {
  const k = c.kws.map(x => x.kw).join(' ');
  if (line === 'B') {
    if (c.intent === 'L1') return /(行业|应用|解决方案|solution|industry)/.test(k) ? '/solutions/' : '/products/';
    if (c.intent === 'L2') {
      if (/(vs|对比|区别|哪个好|比较|compare|versus)/.test(k)) return '/compare/';
      if (/(案例|case)/.test(k)) return '/case-studies/';
      return '/guides/';
    }
    return /(工具|计算|对照表|calculator|chart|faq|故障)/.test(k) ? '/resources/' : '/blog/';
  }
  if (c.intent === 'L1') return '/collections/';
  if (c.intent === 'L2') {
    if (/(vs|对比|区别|哪个好|compare)/.test(k)) return '/compare/';
    if (/(测评|评测|review)/.test(k)) return '/reviews/';
    return '/best/';
  }
  return '/blog/';
}

export function slugOf(c, i) {
  if (isAscii(c.head)) {
    return c.head.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `page-${i}`;
  }
  return '待定-' + String(i).padStart(2, '0');
}

export function buildPageList(r) {
  const raw = [];
  for (const p of r.plan) {
    for (const c of p.picked) {
      const col = colOf(c, r.line);
      raw.push({
        c,
        col,
        colName: COLN[col] || '内容页',
        pri: c.status === 'mis' ? 'P0' : p.l === 'L1' ? 'P1' : p.l === 'L2' ? 'P2' : 'P3'
      });
    }
  }
  raw.sort((a, b) => a.pri.localeCompare(b.pri) || b.c.vol - a.c.vol);
  return raw.map((item, idx) => ({
    ...item,
    url: item.col + slugOf(item.c, idx + 1) + '/'
  }));
}

/* ==================== 第 5 章：杠杆情景推演与敏感性龙卷风分析 ==================== */

export function cloneStateWithPatch(S, patchFn) {
  const nextP = {
    ...(S.p || {}),
    cv: Array.isArray(S.p?.cv) ? [...S.p.cv] : [...DEF[S.line || 'B'].cv],
    up: Array.isArray(S.p?.up) ? [...S.p.up] : [...DEF[S.line || 'B'].up],
    sb: Array.isArray(S.p?.sb) ? [...S.p.sb] : [...(DEF.C.sb)],
    manualV: Array.isArray(S.p?.manualV) ? [...S.p.manualV] : [0, 0, 0],
    manualStockUV: Array.isArray(S.p?.manualStockUV) ? [...S.p.manualStockUV] : [0, 0, 0],
    manualClusters: Array.isArray(S.p?.manualClusters) ? [...S.p.manualClusters] : [0, 0, 0]
  };
  patchFn(nextP);
  return { ...S, p: nextP };
}

export function computeScenarios(S, base) {
  const P = base.p;
  const list = [];

  // 情景 1：CRO +1 个百分点 (cvr_L1 + 1pp)
  {
    const s1 = cloneStateWithPatch(S, p => { p.cv[0] = Number((p.cv[0] + 1).toFixed(2)); });
    const r1 = compute(s1, { skipAnalysis: true });
    list.push({
      id: 'cro_plus_1pp',
      name: `CRO 提效（L1 转化率 ${P.cv[0]}% → ${s1.p.cv[0]}%）`,
      desc: '优化核心落地页留资表单/询价按钮与信任背书',
      pagesNew: r1.pTot,
      deltaPages: r1.pTot - base.pTot,
      rReq: r1.rReq,
      tAch: r1.tAch,
      verdict: r1.worst,
      patch: { type: 'cv1', value: s1.p.cv[0] }
    });
  }

  // 情景 2：C 端客单价 +10% / B 端询盘有效率 +10pp
  if (base.line === 'C') {
    const nextUplift = (Number(P.aovUplift) || 0) + 10;
    const s2 = cloneStateWithPatch(S, p => { p.aovUplift = nextUplift; });
    const r2 = compute(s2, { skipAnalysis: true });
    list.push({
      id: 'aov_plus_10',
      name: `提客单价 +10%（AOV → ${fmt(r2.effectiveAov)} 元）`,
      desc: '凑单满减、套装组合减少总订单缺口压力',
      pagesNew: r2.pTot,
      deltaPages: r2.pTot - base.pTot,
      rReq: r2.rReq,
      tAch: r2.tAch,
      verdict: r2.worst,
      patch: { type: 'aovUplift', value: nextUplift }
    });
  } else {
    const nextMqlr = Math.min(95, Number((P.mqlr + 10).toFixed(0)));
    const s2 = cloneStateWithPatch(S, p => { p.mqlr = nextMqlr; });
    const r2 = compute(s2, { skipAnalysis: true });
    list.push({
      id: 'mqlr_plus_10',
      name: `询盘提纯（有效率 ${P.mqlr}% → ${nextMqlr}%）`,
      desc: '表单增加起订量/公司筛选，降低无效询盘损耗',
      pagesNew: r2.pTot,
      deltaPages: r2.pTot - base.pTot,
      rReq: r2.rReq,
      tAch: r2.tAch,
      verdict: r2.worst,
      patch: { type: 'mqlr', value: nextMqlr }
    });
  }

  // 情景 3：站点权重上调一档
  if (P.site !== 'strong') {
    const nextSite = P.site === 'new' ? 'normal' : 'strong';
    const nextLabel = nextSite === 'normal' ? '常规老站 10%' : '高权重站 15%';
    const s3 = cloneStateWithPatch(S, p => { p.site = nextSite; });
    const r3 = compute(s3, { skipAnalysis: true });
    list.push({
      id: 'site_tier_up',
      name: `外链与整站提权（获流系数 → ${nextLabel}）`,
      desc: '提升整站 DR 与核心目录内链，放大每簇可抢流量',
      pagesNew: r3.pTot,
      deltaPages: r3.pTot - base.pTot,
      rReq: r3.rReq,
      tAch: r3.tAch,
      verdict: r3.worst,
      patch: { type: 'site', value: nextSite }
    });
  }

  // 情景 4：宽松成熟口径 (maturity_target = 0.8)
  if ((Number(P.maturityTarget) || 1) > 0.81) {
    const s4 = cloneStateWithPatch(S, p => { p.maturityTarget = 0.8; });
    const r4 = compute(s4, { skipAnalysis: true });
    list.push({
      id: 'maturity_80',
      name: '宽松成熟口径（目标月达 80% 成熟度即可）',
      desc: `最晚上线窗口放宽 ${(P.M * 0.2).toFixed(1)} 个月，缓解月度发布产能压力`,
      pagesNew: r4.pTot,
      deltaPages: r4.pTot - base.pTot,
      rReq: r4.rReq,
      tAch: r4.tAch,
      verdict: r4.worst,
      patch: { type: 'maturityTarget', value: 0.8 }
    });
  }

  return list;
}

export function computeSensitivity(S, base) {
  const P = base.p;
  const factors = [
    {
      key: 'cvr_L1',
      label: base.line === 'B' ? 'L1 采购词转化率' : 'L1 交易词转化率',
      apply: (p, mult) => { p.cv[0] = p.cv[0] * mult; }
    },
    {
      key: 'capture',
      label: '综合获流系数 (站点权重)',
      applyCaptureMult: true
    },
    {
      key: 'upp_L1',
      label: 'L1 单页成熟月流量',
      apply: (p, mult) => { p.up[0] = Math.max(1, p.up[0] * mult); }
    },
    {
      key: 'cvr_L2',
      label: 'L2 对比层转化率',
      apply: (p, mult) => { p.cv[1] = p.cv[1] * mult; }
    }
  ];

  if (base.line === 'B') {
    factors.push({
      key: 'mql_rate',
      label: '询盘有效率 (MQL%)',
      apply: (p, mult) => { p.mqlr = Math.min(99, Math.max(5, p.mqlr * mult)); }
    });
  } else {
    factors.push({
      key: 'aov',
      label: '客单价 (AOV)',
      apply: (p, mult) => { p.aov = Math.max(1, p.aov * mult); }
    });
    factors.push({
      key: 'serp_block_L1',
      label: 'L1 搜索结果被占比例',
      apply: (p, mult) => { p.sb[0] = Math.min(95, Math.max(0, p.sb[0] * mult)); }
    });
  }

  const baseMetric = base.effectivePages;
  const results = [];

  for (const f of factors) {
    let lowRes, highRes;
    if (f.applyCaptureMult) {
      // 通过等效缩放搜索量模拟获流系数 ±20%
      const runWithCapMult = (mult) => {
        const cloned = {
          ...S,
          kw: (S.kw || []).map(r => ({ ...r, vol: r.vol * mult })),
          gsc: (S.gsc || []).map(r => ({ ...r, impr: r.impr * mult, clk: r.clk * mult })),
          p: {
            ...P,
            manualV: P.manualV.map(v => v * mult)
          }
        };
        return compute(cloned, { skipAnalysis: true });
      };
      lowRes = runWithCapMult(0.8);
      highRes = runWithCapMult(1.2);
    } else {
      lowRes = compute(cloneStateWithPatch(S, p => f.apply(p, 0.8)), { skipAnalysis: true });
      highRes = compute(cloneStateWithPatch(S, p => f.apply(p, 1.2)), { skipAnalysis: true });
    }

    const pagesMinus20 = lowRes.effectivePages;
    const pagesPlus20 = highRes.effectivePages;
    const swing = Math.abs(pagesMinus20 - pagesPlus20);
    results.push({
      key: f.key,
      label: f.label,
      basePages: baseMetric,
      pagesMinus20,
      pagesPlus20,
      deltaMinus20: pagesMinus20 - baseMetric,
      deltaPlus20: pagesPlus20 - baseMetric,
      swing
    });
  }

  results.sort((a, b) => b.swing - a.swing);
  return results;
}

/* ==================== 第 6 章：标准 JSON 结构与 Markdown 报告导出 ==================== */

export function toSpecJson(r, S) {
  const P = r.p;
  const lightMap = { g: 'green', y: 'yellow', r: 'red', n: 'gray' };
  const pageList = buildPageList(r);
  const stockQuick = r.clusters.filter(c => c.status === 'quick').map(c => ({
    page: pathOf(c.page), head: c.head, impressionsMonthly: Math.round(c.imprM), position: Number(c.pos.toFixed(1)), deltaUv: Math.round(c.dUV)
  }));
  const stockFix = r.clusters.filter(c => c.status === 'fix').map(c => ({
    page: pathOf(c.page), head: c.head, impressionsMonthly: Math.round(c.imprM), position: Number(c.pos.toFixed(1)), ctr: Number((c.ctr * 100).toFixed(2)), deltaUv: Math.round(c.dUV)
  }));
  const mismatchClusters = r.clusters.filter(c => c.status === 'mis').map(c => ({
    head: c.head, intent: c.intent, currentLanding: pathOf(c.page), impressionsMonthly: Math.round(c.imprM)
  }));

  const fillChannels = r.unmet > 0
    ? (r.line === 'B' ? ['SEM 竞价', 'LinkedIn 开发', '行业展会'] : ['付费投流', '红人达人种草', '私域复购'])
    : (r.lights[2] === 'r' ? [r.line === 'B' ? `SEM 补前 ${P.T} 个月爬坡差额` : '付费投流衔接旺季前窗口'] : []);

  return {
    line: r.line,
    domain: P.domain || '',
    generatedAt: new Date().toISOString(),
    data_mode: r.dataMode,
    inputs_echo: P,
    funnel: {
      target: r.line === 'B' ? Number(r.effectiveTargetMql.toFixed(1)) : P.rev,
      total_needed: Number(r.total.toFixed(1)),
      gap: Number(r.gap.toFixed(1)),
      layers: LAYERS.map((l, i) => ({
        layer: l,
        name: LNAME[r.line][l],
        volume: Math.round(r.L[l].V),
        traffic_ceiling: Math.round(r.TC[i]),
        ceiling: Number(r.QC[i].toFixed(2)),
        allocated: Number(r.alloc[i].toFixed(2)),
        uv: Math.round(r.UV[i]),
        uv_stock: Math.round(r.L[l].uvStock),
        pages_new: r.pnew[i],
        keywords: r.kwNeed[i],
        clusters_available: r.hasClusterData ? r.L[l].cand.length : r.L[l].manualCandCount
      })),
      unmet: Number(r.unmet.toFixed(2)),
      seo_share: Number(r.seoShare.toFixed(4))
    },
    gates: [
      { gate: 1, name: '市场天花板', light: lightMap[r.lights[0]] },
      { gate: 2, name: '供给', light: lightMap[r.lights[1]], max_ratio: Math.max(...r.ratio) },
      { gate: 3, name: '时间', light: lightMap[r.lights[2]], r_required: r.rReq, capacity: P.cap, t_achievable: r.tAch },
      { gate: 4, name: '经济性', light: lightMap[r.lights[3]], unit_cost: r.unitCost ? Math.round(r.unitCost) : null, detail: r.g4txt }
    ],
    verdict: lightMap[r.worst],
    verdict_reason: r.why.join('、') || '全部通过',
    channel_mix: {
      seo_share: Number(r.seoShare.toFixed(4)),
      unmet: Number(r.unmet.toFixed(1)),
      fill_channels: fillChannels
    },
    stock_plan: {
      quick_win_pages: stockQuick,
      fix_pages: stockFix,
      zombie_pages: r.zombies.map(pathOf),
      mismatch_clusters: mismatchClusters
    },
    new_page_plan: pageList.map(p => ({
      priority: p.pri,
      layer: p.c.intent,
      column: p.col,
      type: p.colName,
      h1: p.c.head,
      suggested_url: p.url,
      cluster_volume: p.c.vol,
      estimated_monthly_uv: Math.round(p.c.ach || 0),
      keywords: p.c.kws.map(k => k.kw)
    })),
    scenarios: (r.scenarios || []).map(s => ({
      name: s.name,
      pages_new: s.pagesNew,
      delta_pages: s.deltaPages,
      verdict: lightMap[s.verdict]
    })),
    sensitivity_top3: (r.sensitivity || []).slice(0, 3).map(s => s.key),
    known_limitations: KNOWN_LIMITATIONS
  };
}

export function toMarkdownReport(r, S) {
  const P = r.p;
  const ln = LNAME[r.line];
  const LT = { g: '绿灯（通过）', y: '黄灯（有条件可行）', r: '红灯（受阻）', n: '灰灯（未校验）' };
  const pl = buildPageList(r);

  let m = `# SEO 询盘/订单倒推可行性规划报告：${P.domain || '未命名站点'}\n\n`;
  if (S.demo) {
    m += `> 注意：本报告当前基于内置演示数据生成，仅用于展示测算逻辑。\n\n`;
  }
  m += `## 一、首屏结论与四道闸门\n\n`;
  m += `- **业务线**：${r.line === 'B' ? 'B 端有效询盘（MQL）倒推' : 'C 端电商订单倒推'}\n`;
  m += `- **总判定**：**${LT[r.worst]}**${r.why.length ? `（核心卡点：${r.why.join('、')}）` : ''}\n`;
  m += `- **SEO 真实缺口**：${fmt(r.gap)} ${r.unit}/月（${r.targetTxt}）\n`;
  m += `- **渠道分工**：SEO 承担 **${fmt(r.seoShare * 100)}%**（${fmt(r.gap - r.unmet)} ${r.unit}/月）`
    + (r.unmet > 0 ? `，其余 **${fmt(r.unmet)} ${r.unit}/月** 交由${r.line === 'B' ? ' SEM / 领英 / 展会' : '付费投流 / 达人 / 私域'}补位` : '') + `\n`;
  m += `- **新建页面规模**：**${r.pTot} 页**（L1: ${r.pnew[0]} 页 / L2: ${r.pnew[1]} 页 / L3: ${r.pnew[2]} 页），需覆盖关键词 **${fmt(r.kwNeed.reduce((a, b) => a + b, 0))}** 个\n`;
  m += `- **预计达成月份**：按月产能 ${P.cap} 页计，**第 ${isFinite(r.tAch) ? r.tAch : '—'} 个月**跑完爬坡期达成\n\n`;

  m += `| 闸门 | 灯号 | 关键指标与诊断 |\n| :--- | :--- | :--- |\n`;
  m += `| 闸门一 · 市场天花板 | ${LT[r.lights[0]]} | L1 上限 ${fmt(r.QC[0])}，三层合计上限 ${fmt(r.QC[0] + r.QC[1] + r.QC[2])} ${r.unit}/月 |\n`;
  m += `| 闸门二 · 内容供给 | ${LT[r.lights[1]]} | 需新建 ${r.pnew.join('/')} 页${r.shortPagesTot > 0 ? `（另缺 ${r.shortPagesTot} 页当量词库待扩充）` : ''} |\n`;
  m += `| 闸门三 · 时间产能 | ${LT[r.lights[2]]} | 目标第 ${P.T} 月（爬坡 ${r.effM.toFixed(1)} 月），需 ${fmt(r.rReq)} 页/月 vs 现有产能 ${P.cap} 页/月 |\n`;
  m += `| 闸门四 · 经济性 | ${LT[r.lights[3]]} | ${r.g4txt || '未填写成本或对标渠道参数'} |\n\n`;

  m += `## 二、意图层瀑布流分配\n\n`;
  m += `| 意图层 | 月搜索量 | 可获流量上限 | 转化率 | 分配${r.unit} | 所需 UV/月 | 存量可补 UV | 新建页数 | 布局词数 |\n`;
  m += `| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |\n`;
  LAYERS.forEach((l, i) => {
    m += `| ${ln[l]} | ${fmt(r.L[l].V)} | ${fmt(r.TC[i])} | ${r.cvPct[i]}% | ${fmt(r.alloc[i])} | ${fmt(r.UV[i])} | ${fmt(r.L[l].uvStock)} | ${r.pnew[i]} | ${fmt(r.kwNeed[i])} |\n`;
  });

  if (pl.length) {
    m += `\n## 三、新建页面架构清单（共 ${pl.length} 页）\n\n`;
    m += `| 优先级 | 意图 | 目录定位 | H1（主词） | 建议 URL | 聚合词（前8个） | 簇月搜索量 | 预估月 UV |\n`;
    m += `| :--- | :--- | :--- | :--- | :--- | :--- | ---: | ---: |\n`;
    for (const p of pl) {
      m += `| ${p.pri} | ${p.c.intent} | ${p.colName} | ${p.c.head} | \`${p.url}\` | ${p.c.kws.slice(0, 8).map(k => k.kw).join('、')} | ${fmt(p.c.vol)} | ${fmt(p.c.ach || 0)} |\n`;
    }
  }

  const st = r.clusters.filter(c => c.status === 'quick' || c.status === 'fix').sort((a, b) => b.dUV - a.dUV);
  if (st.length) {
    m += `\n## 四、存量页面快赢与修复清单（优先前 2 个月执行）\n\n`;
    m += `| 现有页面 | 核心词簇 | 诊断池 | 月展示 | 当前排名 | 当前 CTR | 预估可补 UV/月 |\n`;
    m += `| :--- | :--- | :--- | ---: | ---: | ---: | ---: |\n`;
    for (const c of st) {
      m += `| \`${pathOf(c.page) || '—'}\` | ${c.head} | ${c.status === 'quick' ? '快赢池 (4-20名)' : '修复池 (低CTR)'} | ${fmt(c.imprM)} | ${c.pos.toFixed(1)} | ${(c.ctr * 100).toFixed(1)}% | +${fmt(c.dUV)} |\n`;
    }
  }

  if (r.scenarios?.length) {
    m += `\n## 五、杠杆优化情景对比\n\n`;
    m += `| 优化情景 | 新建总页数 | 相比基准变化 | 所需月产能 | 可达成月 | 判定变化 |\n`;
    m += `| :--- | ---: | ---: | ---: | ---: | :--- |\n`;
    for (const s of r.scenarios) {
      const dStr = s.deltaPages < 0 ? `${s.deltaPages} 页` : s.deltaPages > 0 ? `+${s.deltaPages} 页` : '不变';
      m += `| ${s.name} | ${s.pagesNew} 页 | ${dStr} | ${fmt(s.rReq)} 页/月 | 第 ${isFinite(s.tAch) ? s.tAch : '—'} 月 | ${LT[s.verdict]} |\n`;
    }
  }

  m += `\n## 六、模型已知局限说明\n\n`;
  KNOWN_LIMITATIONS.forEach((item, idx) => {
    m += `${idx + 1}. ${item}\n`;
  });

  return m;
}
