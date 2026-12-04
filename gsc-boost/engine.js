// Pure Diagnostic Engine for GSC Traffic Boost & Content Diagnostics
// Strictly implements PRD Section 3 (Data Cleaning, 4-Category Mutual Exclusion, CTR Gain & Opportunity Score)

const EN_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'what', 'how', 'why', 'when',
  'where', 'which', 'who', 'can', 'are', 'was', 'were', 'has', 'have', 'had', 'not',
  'but', 'you', 'your', 'our', 'their', 'into', 'out', 'about', 'best', 'top', 'free',
  'online', 'tool', 'tools', 'guide', 'vs', 'near', 'per'
]);

export function splitCsvLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

export function parseRawGscCsv(csvText) {
  const cleaned = String(csvText || '').replace(/^\uFEFF/, '');
  const lines = cleaned.split(/\r?\n/).filter(l => l.trim().length > 0);
  if (lines.length < 2) return [];

  const headers = splitCsvLine(lines[0]).map(h => h.replace(/^"|"$/g, '').trim().toLowerCase());

  const idxUrl = headers.findIndex(h => h.includes('page') || h.includes('url') || h.includes('网页') || h.includes('着陆页'));
  const idxQuery = headers.findIndex(h => h.includes('query') || h.includes('keyword') || h.includes('查询') || h.includes('搜索词') || h.includes('关键词'));
  const idxClicks = headers.findIndex(h => h.includes('click') || h.includes('点击数') || h === '点击' || h.includes('点击次数'));
  const idxImp = headers.findIndex(h => h.includes('impression') || h.includes('展示') || h.includes('曝光'));
  const idxCtr = headers.findIndex(h => h.includes('ctr') || h.includes('点击率'));
  const idxPos = headers.findIndex(h => h.includes('position') || h.includes('排名') || h.includes('位置'));

  if (idxQuery === -1 || idxImp === -1 || idxPos === -1) {
    throw new Error('未识别到必要的 GSC 列头（至少需要 Query/查询、Impressions/展示、Position/排名）');
  }

  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const query = (cols[idxQuery] || '').replace(/^"|"$/g, '').trim();
    const page = idxUrl !== -1
      ? (cols[idxUrl] || '').replace(/^"|"$/g, '').trim()
      : '';
    if (!query || !page) continue;

    const impressions = parseFloat((cols[idxImp] || '0').replace(/[,"\s]/g, '')) || 0;
    const clicks = idxClicks !== -1 ? (parseFloat((cols[idxClicks] || '0').replace(/[,"\s]/g, '')) || 0) : 0;
    const position = parseFloat((cols[idxPos] || '99').replace(/[,"\s]/g, '')) || 99;

    const rawCtrStr = idxCtr !== -1 ? (cols[idxCtr] || '').replace(/[,"\s]/g, '') : '';
    let ctr;
    if (rawCtrStr) {
      const num = parseFloat(rawCtrStr.replace('%', ''));
      if (Number.isNaN(num)) {
        ctr = impressions > 0 ? (clicks / impressions) * 100 : 0;
      } else if (!rawCtrStr.includes('%') && num > 0 && num <= 1) {
        ctr = num * 100;
      } else {
        ctr = num;
      }
    } else {
      ctr = impressions > 0 ? (clicks / impressions) * 100 : 0;
    }

    rows.push({
      page,
      query,
      clicks: Math.round(clicks),
      impressions: Math.round(impressions),
      ctr: Number(ctr.toFixed(2)),
      position: Number(position.toFixed(1))
    });
  }

  return rows;
}

export function extractQueryTokens(query) {
  const q = String(query || '').toLowerCase();
  const cjkTokens = q.match(/[\u4e00-\u9fff]{2,}/g) || [];
  const latinTokens = (q.match(/[a-z0-9]+/g) || []).filter(t => t.length > 2 && !EN_STOPWORDS.has(t));
  return [...new Set([...latinTokens, ...cjkTokens])];
}

export function extractSlugText(urlStr) {
  try {
    const u = new URL(urlStr);
    return decodeURIComponent(u.pathname || '').toLowerCase();
  } catch {
    return String(urlStr || '').toLowerCase();
  }
}

export function calculateMetrics({ impressions, ctr, position, category, windowDays = 90 }) {
  const D = Number(windowDays) === 28 ? 28 : 90;
  const iMonthly = impressions * (30 / D);
  const ctrGoal = category === 'tdk' ? 6.5 : 6.0;

  const estimatedGain = Math.max(
    10,
    Math.round(iMonthly * (Math.max(0, ctrGoal - ctr) / 100))
  );

  // 1. S_imp = min(100, 25 * log10(max(10, I_monthly)))
  const sImp = Math.min(100, 25 * Math.log10(Math.max(10, iMonthly)));

  // 2. S_pos
  let sPos = 60;
  if (position >= 1 && position <= 5) sPos = 95;
  else if (position > 5 && position <= 12) sPos = 90;
  else if (position > 12 && position <= 16) sPos = 75;
  else if (position > 16 && position <= 20) sPos = 60;
  else sPos = 45;

  // 3. S_ctr
  const sCtr = Math.min(100, Math.max(0, ((ctrGoal - ctr) / ctrGoal) * 100));

  const score = Math.min(100, Math.round(0.45 * sImp + 0.35 * sPos + 0.20 * sCtr));

  return {
    monthlyImpressions: Math.round(iMonthly),
    ctrGoal,
    estimatedGain,
    score
  };
}

export function buildRuleBasedActionPlan(category, row, { competingPages = [], topSitePages = [] } = {}) {
  if (category === 'cannibal') {
    const sorted = [...competingPages].sort((a, b) => a.position - b.position || b.clicks - a.clicks);
    const primary = sorted[0] || row;
    const secondary = sorted[1] || row;
    return {
      type: 'cannibal',
      competingPages: sorted.slice(0, 3).map((p, idx) => ({
        url: p.page,
        role: idx === 0 ? '建议作为主推页（保留并集中权重）' : '建议降权改词或 301 合并',
        isPrimary: idx === 0,
        impressions: p.impressions,
        clicks: p.clicks,
        position: p.position,
        reason: idx === 0
          ? '当前综合排名更靠前，适合作为该搜索词的唯一权威承接页。'
          : `分流了该词 ${Math.round((p.impressions / Math.max(1, sorted.reduce((s, x) => s + x.impressions, 0))) * 100)}% 的展示权重，导致排名内耗。`
      })),
      steps: [
        `保留 ${primary.page} 作为「${row.query}」的唯一主推页，并将弱页中独有的参数表或实操段落整合进来。`,
        `对弱页 ${secondary.page} 设置 301 永久重定向至主推页（若业务必须保留，则重写弱页 Title/H1 避开核心词冲突，并在首段加内链指向主推页）。`,
        '检查全站站内导航与博客内链，将所有使用该锚文本的链接统一指向主推页。'
      ]
    };
  }

  if (category === 'tdk') {
    return {
      type: 'tdk',
      currentTitle: `当前页面（${extractSlugText(row.page) || '/'}）`,
      currentMeta: '当前排位已进入前 5 名，但点击率低于 3%，建议核查现有 Title/Meta 是否缺乏具体年份、量化对比或明确利益点。',
      optimizedTitle: `${row.query} (2026 实操指南与对比) — 解决核心选型痛点`,
      optimizedMeta: `正在查找 ${row.query}？本文提供清晰对比、真实边界条件与可直接落地的核查清单，帮你 5 分钟做出最优决策。`,
      whyBetter: '在前 5 位高曝光区间，将核心搜索词前置并补充时效年份与可交付价值（对比表/清单），通常可将 CTR 拉升至 6% 以上。'
    };
  }

  if (category === 'new_page') {
    const slugBase = String(row.query || '')
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'new-landing-page';
    return {
      type: 'new_page',
      suggestedSlug: `/guides/${slugBase}`,
      suggestedH1: `${row.query}: 完整方案对比、选型与实操指南 (2026)`,
      pageType: '专属搜索意图承接页（精准匹配该长尾/商业词）',
      outline: [
        `H2: 核心结论：${row.query} 的最佳方案是什么？`,
        `H2: 主流方案横向对比与适用边界（Trade-offs）`,
        `H2: 落地实施步骤与常见避坑清单`,
        `H2: 常见问题解答 (FAQ)`
      ],
      migrationTip: `新页面发布后，立即回到原承接页 ${row.page}，在相关段落用精准锚文本「${row.query}」指向新页面。`
    };
  }

  // boost
  const linkCandidates = topSitePages
    .filter(p => p.page !== row.page)
    .slice(0, 3)
    .map(p => ({
      url: p.page,
      clicks: `${p.clicks.toLocaleString()} 点击`,
      suggestion: `在正文相关段落自然植入锚文本「${row.query}」指向本目标页`
    }));

  if (linkCandidates.length === 0) {
    linkCandidates.push({
      url: '站内点击量 Top 3 的高权重博客 / 首页导航',
      clicks: '站内高流量源页',
      suggestion: `在正文首屏或核心段落中使用锚文本「${row.query}」指向本页`
    });
  }

  return {
    type: 'boost',
    supportingArticles: [
      { title: `${row.query} 完整实操教程：从入门到避坑指南 (2026)`, anchor: row.query },
      { title: `${row.query} 方案对比与选型清单：如何避开常见误区`, anchor: `${row.query} 指南` },
      { title: `${row.query} 真实案例拆解与最佳实践`, anchor: row.query }
    ],
    internalLinkSources: linkCandidates
  };
}

/**
 * Run the complete PRD 3.1 - 3.4 Diagnostic Engine on normalized GscRawRow[]
 */
export function runGscDiagnosticEngine(rawRows, { windowDays = 90, minImpressions = 100 } = {}) {
  // 1. Clean & filter low-impression noise
  let cleaned = (rawRows || [])
    .filter(r => r && r.query && r.page && Number(r.impressions) >= minImpressions)
    .map(r => ({
      page: String(r.page).trim(),
      query: String(r.query).trim(),
      clicks: Math.max(0, Math.round(Number(r.clicks) || 0)),
      impressions: Math.max(0, Math.round(Number(r.impressions) || 0)),
      ctr: Number((Number(r.ctr) || 0).toFixed(2)),
      position: Number((Number(r.position) || 99).toFixed(1))
    }));

  // 2. Cap to top 2,000 by impressions if > 5,000 rows
  if (cleaned.length > 5000) {
    cleaned.sort((a, b) => b.impressions - a.impressions);
    cleaned = cleaned.slice(0, 2000);
  } else {
    cleaned.sort((a, b) => b.impressions - a.impressions);
  }

  const totalAnalyzedPairs = cleaned.length;

  // Build top site pages by clicks (for internal link recommendations)
  const pageClicksMap = new Map();
  for (const r of cleaned) {
    pageClicksMap.set(r.page, (pageClicksMap.get(r.page) || 0) + r.clicks);
  }
  const topSitePages = [...pageClicksMap.entries()]
    .map(([page, clicks]) => ({ page, clicks }))
    .sort((a, b) => b.clicks - a.clicks)
    .slice(0, 10);

  // Group by normalized query for cannibalization detection
  const queryGroups = new Map();
  for (const r of cleaned) {
    const qKey = r.query.toLowerCase();
    if (!queryGroups.has(qKey)) queryGroups.set(qKey, []);
    queryGroups.get(qKey).push(r);
  }

  const opportunities = [];
  const handledCannibalQueries = new Set();

  for (let idx = 0; idx < cleaned.length; idx++) {
    const r = cleaned[idx];
    const qKey = r.query.toLowerCase();
    if (handledCannibalQueries.has(qKey)) continue;

    // Priority 1: Cannibalization
    const group = queryGroups.get(qKey) || [];
    const uniquePagesMap = new Map();
    for (const item of group) {
      if (!uniquePagesMap.has(item.page)) uniquePagesMap.set(item.page, item);
      else {
        const ex = uniquePagesMap.get(item.page);
        ex.impressions += item.impressions;
        ex.clicks += item.clicks;
      }
    }
    const distinctPages = [...uniquePagesMap.values()].sort((a, b) => a.position - b.position || b.impressions - a.impressions);

    let category = null;
    let scoreReason = '';
    let baseRow = r;
    let competingPages = [];

    if (distinctPages.length >= 2) {
      const totalImp = distinctPages.reduce((s, x) => s + x.impressions, 0);
      const primary = distinctPages[0];
      const runnerUp = distinctPages[1];
      const runnerUpShare = totalImp > 0 ? runnerUp.impressions / totalImp : 0;

      if (runnerUpShare >= 0.15 && primary.position > 3) {
        handledCannibalQueries.add(qKey);
        category = 'cannibal';
        competingPages = distinctPages;
        const totalClicks = distinctPages.reduce((s, x) => s + x.clicks, 0);
        const avgCtr = totalImp > 0 ? Number(((totalClicks / totalImp) * 100).toFixed(2)) : primary.ctr;
        baseRow = {
          ...primary,
          impressions: totalImp,
          clicks: totalClicks,
          ctr: avgCtr
        };
        scoreReason = `检测到站内有 ${distinctPages.length} 个不同页面同时竞争「${r.query}」，次优页分流了 ${Math.round(runnerUpShare * 100)}% 展示权重，主推页排在第 ${primary.position} 位无法突破，建议合并权重。`;
      }
    }

    // Priority 2: TDK optimization (1 <= pos <= 5 && ctr < 3.0%)
    if (!category && r.position >= 1 && r.position <= 5 && r.ctr < 3.0) {
      category = 'tdk';
      scoreReason = `该词已排在首页第 ${r.position} 位，但当前 CTR 仅 ${r.ctr}%（低于 3.0% 预警线）。无需写新文，优化 Title 与 Meta 卖点即可低成本拉升点击。`;
    }

    // Priority 3 & 4: Position 8 - 20
    if (!category && r.position >= 8 && r.position <= 20) {
      const tokens = extractQueryTokens(r.query);
      const slug = extractSlugText(r.page);
      const matched = tokens.filter(t => slug.includes(t)).length;

      if (tokens.length >= 1 && matched === 0) {
        category = 'new_page';
        scoreReason = `搜索词「${r.query}」展示达 ${r.impressions.toLocaleString()} 次且排在第 ${r.position} 位，但当前 URL 路径（${slug || '/'}）完全未覆盖核心词根，建议新建专属页面承接。`;
      } else {
        category = 'boost';
        scoreReason = `该词当前排在第 ${r.position} 位（第二页临门一脚），展示量 ${r.impressions.toLocaleString()} 次且页面相关性已获认可，通过补充支撑文章与高流量页内链可快速推入首页前 5。`;
      }
    }

    if (!category) continue;

    const metrics = calculateMetrics({
      impressions: baseRow.impressions,
      ctr: baseRow.ctr,
      position: baseRow.position,
      category,
      windowDays
    });

    opportunities.push({
      id: `opp-${idx}-${Date.now().toString(36)}`,
      page: baseRow.page,
      query: baseRow.query,
      clicks: baseRow.clicks,
      impressions: baseRow.impressions,
      ctr: baseRow.ctr,
      position: baseRow.position,
      category,
      score: metrics.score,
      estimatedGain: metrics.estimatedGain,
      scoreReason,
      status: 'pending',
      executedAt: null,
      aiGenerated: false,
      actionPlan: buildRuleBasedActionPlan(category, baseRow, { competingPages, topSitePages })
    });
  }

  opportunities.sort((a, b) => b.estimatedGain - a.estimatedGain || b.score - a.score);

  return {
    totalAnalyzedPairs,
    topSitePages,
    opportunities
  };
}

/**
 * Convert synced GSC rows stored by /writer/ (localStorage['seo_writer_gsc_keywords']) into GscRawRow[]
 */
export function convertSyncedGscKeywordsToRows(gscList) {
  if (!Array.isArray(gscList)) return [];
  const rows = [];
  for (const item of gscList) {
    if (!item || !item.query) continue;
    if (item.source && item.source !== 'gsc') continue;
    const page = String(item.page || item.url || '').trim();
    if (!page) continue;
    const impressions = Number(item.impressions) || 0;
    const clicks = Number(item.clicks) || 0;
    const position = Number(item.position) || 99;
    let ctr = Number(item.ctr);
    if (Number.isNaN(ctr)) ctr = impressions > 0 ? (clicks / impressions) * 100 : 0;
    else if (ctr > 0 && ctr <= 1) ctr = ctr * 100;
    rows.push({
      page,
      query: String(item.query).trim(),
      clicks: Math.round(clicks),
      impressions: Math.round(impressions),
      ctr: Number(ctr.toFixed(2)),
      position: Number(position.toFixed(1))
    });
  }
  return rows;
}
