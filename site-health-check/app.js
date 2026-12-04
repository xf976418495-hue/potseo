// PotSEO Site & GEO Health Check Controller (Unified Global LLM + 3-Pillar Diagnostic Separation)
import {
  listScans,
  createScanRecord,
  updateScanRecord,
  getScanWithArticles,
  saveArticleRecord,
  getArticleRecord,
  deleteScanRecord
} from './db.js';

import {
  GOOGLE_10_QUESTIONS,
  TECH_EVIDENCE_ITEMS,
  parseDocumentAndExtract,
  analyzeCitability,
  runTechnicalChecks,
  extractUnverifiedClaims,
  buildVerificationItems,
  generateTechFixSnippet
} from './analyzer.js';

import {
  getPortalGlobalLlmConfig,
  evaluateArticleEditorial,
  generateNativeRewritePlan,
  runContentPruningAudit
} from './llm.js';

const PROVIDER_LABELS = {
  gemini: 'Google Gemini',
  openai: 'OpenAI',
  deepseek: 'DeepSeek',
  qwen: '通义千问',
  zhipu: '智谱清言',
  grok: 'xAI Grok',
  agnes: 'Agnes AI',
  custom: '自定义网关'
};

const state = {
  scans: [],
  currentScanId: null,
  currentScan: null,
  articles: [],
  activeTab: 'sitemap',
  discoveredItems: [],
  selectedDiscoveredUrls: new Set(),
  uploadedFiles: [],
  cancelRequested: false,
  isRunning: false,
  filterLight: 'all',
  specialFilter: null,
  searchQuery: '',
  sortBy: 'score_asc',
  page: 1,
  pageSize: 25,
  showAllQuestions: false,
  activeDrawerArticleId: null,
  drawerTab: 'all',
  pruningFaqFilter: 'all',
  pruningHideDeleted: false,
  pruningRunning: false,
  pendingCheckKeyword: ''
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(msg) {
  const box = $('#toastContainer');
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

async function copyTextWithFeedback(text, btnEl, toastMsg = '✅ 复制成功') {
  let ok = false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      ok = true;
    }
  } catch {}

  if (!ok) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ok = document.execCommand('copy');
      ta.remove();
    } catch {}
  }

  if (ok) {
    showToast(toastMsg);
    if (btnEl) {
      if (!btnEl.dataset.origLabel) btnEl.dataset.origLabel = btnEl.textContent;
      btnEl.textContent = '✓ 复制成功';
      btnEl.classList.add('copied');
      clearTimeout(btnEl._copyTimer);
      btnEl._copyTimer = setTimeout(() => {
        btnEl.textContent = btnEl.dataset.origLabel || '复制';
        btnEl.classList.remove('copied');
      }, 1800);
    }
  } else {
    showToast('复制失败，请手动复制');
  }
}

function getSyncedGscUrlSet() {
  try {
    const raw = JSON.parse(localStorage.getItem('seo_writer_gsc_keywords') || '[]');
    const urls = new Set();
    if (Array.isArray(raw)) {
      for (const item of raw) {
        const page = String(item?.page || item?.url || '').trim().replace(/\/+$/, '').toLowerCase();
        if (page) urls.add(page);
      }
    }
    return urls;
  } catch {
    return new Set();
  }
}

function refreshModelIndicator() {
  const cfg = getPortalGlobalLlmConfig();
  const dot = $('#hcApiDot');
  const label = $('#hcModelLabel');
  if (!dot || !label) return;
  const pName = PROVIDER_LABELS[cfg.provider] || cfg.provider;
  if (cfg.apiKey) {
    dot.className = 'status-dot ok';
    label.textContent = `主站模型：${pName} · ${cfg.model}`;
  } else {
    dot.className = 'status-dot warn';
    label.textContent = `主站模型未配置（点击设置 ${pName}）`;
  }
}

/* ==================== 内置首访演示报告（直观展示新版三栏拆分与防误导机制） ==================== */
async function seedDemoScanIfEmpty() {
  const existing = await listScans();
  if (existing.length > 0) return existing;

  const scan = await createScanRecord({
    title: '示例报告 · SaaS 博客内容与 GEO 巡检（三栏拆分演示）',
    target: 'https://demo.potseo.com',
    mode: 'sitemap',
    use_ai: true,
    provider: 'gemini',
    model: 'gemini-2.5-flash',
    status: 'completed',
    total_urls: 4,
    completed_urls: 4,
    finished_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
    site_signals: {
      origin: 'https://demo.potseo.com',
      robots_found: true,
      crawler_score: 90,
      cloudflare_managed: false,
      tier1_allowed: 5,
      tier1_blocked_names: [],
      tier2_allowed: 5,
      crawlers: [
        { name: 'GPTBot', desc: 'OpenAI / ChatGPT 搜索', tier: 1, status: 'allowed', explicit: true },
        { name: 'OAI-SearchBot', desc: 'ChatGPT 实时联网搜索', tier: 1, status: 'allowed', explicit: true },
        { name: 'ClaudeBot', desc: 'Anthropic Claude 搜索', tier: 1, status: 'allowed', explicit: true },
        { name: 'PerplexityBot', desc: 'Perplexity AI 引擎', tier: 1, status: 'allowed', explicit: true },
        { name: 'Google-Extended', desc: 'Google Gemini / AI 概览', tier: 2, status: 'allowed', explicit: false }
      ],
      llms_txt: { exists: false, score: 0, detail: '未部署 /llms.txt（建议补充核心文档导航）' },
      markdown_negotiation: false,
      rfc8288_link_header: ''
    }
  });

  const demoArticles = [
    {
      scan_id: scan.id,
      url: 'https://demo.potseo.com/blog/ai-video-generator-guide',
      title: '2026 Ultimate Guide to AI Video Generators (Boost Efficiency by 300%!)',
      meta_description: '',
      word_count: 1420,
      body_text: '# 2026 Ultimate Guide to AI Video Generators\n\nIn today\'s fast-paced digital world, video marketing is more important than ever. Studies show that AI tools boost team productivity by 300% and reduce costs by 85%.\n\n## Why Use AI Video Tools\n\nMany companies say AI video tools save $50,000 per year. However, results depend on various factors.',
      fetch_status: 'ok',
      status_code: 200,
      total_score: 28,
      light_status: 'fix_first',
      citability_score: 36,
      citability_detail: {
        average_score: 36,
        total_blocks: 3,
        optimal_length_blocks: 0,
        dimension_averages: { answer_first: 9, self_containment: 14, structural_clarity: 13, source_attribution: 0 },
        top_blocks: [{ heading: 'Why Use AI Video Tools', equiv_words: 62, total_score: 39, grade: 'D', preview: 'Many companies say AI video tools save $50,000 per year. However, results depend on various factors.' }],
        weakest_block: { heading: '导语 / 正文开篇', equiv_words: 48, total_score: 31, grade: 'F', preview: 'In today\'s fast-paced digital world, video marketing is more important than ever...' }
      },
      basic_checks: {
        ssr_ready: { passed: true, detail: '服务端 HTML 直出正常（可读正文约 1420 词）' },
        crawl_index_signals: { passed: true, detail: '已设 Canonical 且无 noindex/noai（仅代表允许抓取，非实际收录）' },
        h1_tag: { passed: true, detail: '唯一 H1：2026 Ultimate Guide to AI Video...' },
        meta_description: { passed: false, detail: '缺少 <meta name="description"> 标签' },
        heading_hierarchy: { passed: true, detail: '层级清晰（3 个 H2）' },
        schema_article: { passed: false, detail: '未检测到 JSON-LD Article / BlogPosting 结构化脚本' },
        author: { passed: false, detail: '未检测到作者署名（建议补充 JSON-LD Person 与实名背景）' },
        publish_date: { passed: false, detail: '未检测到发布或更新时间戳' },
        links_and_media: { passed: false, detail: '缺少站内关联内链（图片 Alt 0/2）' }
      },
      question_scores: GOOGLE_10_QUESTIONS.map((q, idx) => ({
        id: q.id,
        title: q.title,
        score: [2, 2, 3, 3, 3, 4, 3, 1, 4, 3][idx],
        status: [2, 2, 3, 3, 3, 4, 3, 1, 4, 3][idx] <= 3 ? 'fix_first' : 'watch',
        reason: idx === 7
          ? '文中「300%」「85%」「$50,000」均无权威机构出处或实测样本，新版规则不予加分并严扣分'
          : '典型套话开场，缺少一线实测参数与方案局限性对比'
      })),
      ai_summary_obj: {
        summary: '典型数字堆砌型 AI 泛水文：虽然出现了 300%、85%、$50,000 等统计数字，但全无具名来源与测试环境，新版评分拒绝虚高加分，需重点核实并重写首段。',
        ai_slop_risk: '高',
        quick_wins: [
          '删除开篇「In today\'s fast-paced digital world」套话，首句直接给出不同场景下的工具选型结论',
          '补充 <meta name="description"> 与横向规格对比表（分辨率、单次时长上限、商用版权）'
        ],
        evidence_needed: [
          '用同一段 Prompt 在 3 款工具实测生成耗时与画面稳定性截图，替代空泛口号'
        ]
      },
      unverified_claims: [
        { type: '无出处权威背书', excerpt: 'Studies show that AI tools boost team productivity by 300% and reduce costs by 85%.', advice: '请核查具体研究报告名称与年份，或替换为团队真实实测耗时记录。' },
        { type: '未标注来源的统计数字', excerpt: 'Many companies say AI video tools save $50,000 per year.', advice: '孤立金额不计加分；请核实客户案例来源或删除无根据金额断言。' }
      ],
      verification_items: [
        {
          category: 'indexing',
          badge: '收录待核验',
          level: 'medium',
          title: '抓取正常 (HTTP 200) ≠ 实际已收录，需核验 Google 真实索引状态',
          detail: '该页允许抓取且无 noindex，但因同质化风险较高，易被 Google 判为「已抓取 - 尚未编入索引」，请通过 GSC 网址检查确认。',
          action_url: 'https://www.google.com/search?q=site%3Ademo.potseo.com%2Fblog%2Fai-video-generator-guide',
          action_label: '一键查 Google site:'
        },
        {
          category: 'stat_claim',
          badge: '无出处权威背书',
          level: 'high',
          title: '待核验数据/断言：「Studies show that AI tools boost team productivity by 300% and reduce costs by 85%.」',
          detail: '请补充具体研究机构名称、发布年份与原文链接，或删除空泛的「Studies show」无来源数字。'
        },
        {
          category: 'stat_claim',
          badge: '未标注来源的统计数字',
          level: 'high',
          title: '待核验数据/断言：「Many companies say AI video tools save $50,000 per year.」',
          detail: '孤立数字不再获得自动加分；请核实该数值真伪并注明实测样本条件。'
        },
        {
          category: 'eeat',
          badge: '作者资质待核验',
          level: 'medium',
          title: '核验真实作者背景与外部权威主页关联 (sameAs)',
          detail: '当前缺少作者署名与 JSON-LD Person sameAs 实名履历链接。'
        }
      ]
    },
    {
      scan_id: scan.id,
      url: 'https://demo.potseo.com/blog/webp-vs-avif-compression-benchmark',
      title: 'WebP vs AVIF Compression Benchmark: 120 Product Images Tested',
      meta_description: 'Hands-on benchmark comparing WebP and AVIF across 120 e-commerce product images, covering file size, decode latency, and Safari/Chrome compatibility.',
      word_count: 2350,
      body_text: '# WebP vs AVIF Compression Benchmark: 120 Product Images Tested\n\n## Should You Use AVIF or WebP for E-Commerce?\n\nAVIF is the better default for hero and product photography when encoding offline, while WebP remains safer for on-the-fly user uploads due to faster CPU encoding. In our benchmark using libavif 1.1 and cwebp 1.4 across 120 Shopify product images, AVIF reduced median payload further at SSIM 0.98, whereas WebP encoded significantly faster on 2-vCPU workers.\n\n| Metric | WebP (q=80) | AVIF (cq=28) |\n| --- | --- | --- |\n| Encoding Speed | Fast real-time | Slower batch |\n| Browser Support | 97%+ modern browsers | Chrome/Safari 16.4+ |',
      fetch_status: 'ok',
      status_code: 200,
      total_score: 82,
      light_status: 'pass',
      citability_score: 84,
      citability_detail: {
        average_score: 84,
        total_blocks: 5,
        optimal_length_blocks: 4,
        dimension_averages: { answer_first: 31, self_containment: 25, structural_clarity: 21, source_attribution: 7 },
        top_blocks: [{ heading: 'Should You Use AVIF or WebP for E-Commerce?', equiv_words: 146, total_score: 88, grade: 'A', preview: 'AVIF is the better default for hero and product photography when encoding offline...' }],
        weakest_block: { heading: 'Fallback Configuration in Nginx', equiv_words: 98, total_score: 74, grade: 'B', preview: 'Configure Vary: Accept header on your CDN before serving content-negotiated AVIF...' }
      },
      basic_checks: {
        ssr_ready: { passed: true, detail: '服务端 HTML 直出正常（可读正文约 2350 词）' },
        crawl_index_signals: { passed: true, detail: '已设 Canonical 且无 noindex/noai（仅代表允许抓取，非实际收录）' },
        h1_tag: { passed: true, detail: '唯一 H1：WebP vs AVIF Compression Benchmark...' },
        meta_description: { passed: true, detail: '已设置（149 字符，长度理想）' },
        heading_hierarchy: { passed: true, detail: '层级清晰（5 个 H2，含 3 个问句标题）' },
        schema_article: { passed: true, detail: 'JSON-LD TechArticle（sameAs×2，含speakable）' },
        author: { passed: true, detail: 'JSON-LD 署名：Lin Chen（含 职衔、sameAs）' },
        publish_date: { passed: true, detail: '发布 2026-08-12 / 更新 2026-11-10 · 近期更新' },
        links_and_media: { passed: true, detail: '站内关联链接 4 个，图片 Alt 6/6' }
      },
      question_scores: GOOGLE_10_QUESTIONS.map((q, idx) => ({
        id: q.id,
        title: q.title,
        score: [9, 9, 8, 8, 9, 8, 8, 8, 7, 8][idx],
        status: 'pass',
        reason: '明确交代 libavif 1.1 / cwebp 1.4 测试环境与 120 张样本边界，首句 Answer-First 极易被引用'
      })),
      ai_summary_obj: {
        summary: '高质量实测型技术文章：章节首句直接给出离线编码选 AVIF、实时上传选 WebP 的边界结论，测试工具版本透明，极易被搜索与 AI 引擎引用。',
        ai_slop_risk: '低',
        quick_wins: ['在 Nginx 配置小节补充 CDN 缓存键冲突排查一行提示'],
        evidence_needed: ['可附上公开测试图集压缩包下载链接方便读者复现']
      },
      unverified_claims: [],
      verification_items: [
        {
          category: 'indexing',
          badge: '收录待核验',
          level: 'medium',
          title: '抓取正常 (HTTP 200) ≠ 实际已收录，需核验 Google 真实索引状态',
          detail: '技术准入与编辑质量俱佳，请通过 GSC 网址检查确认 Google 已收录最新更新快照。',
          action_url: 'https://www.google.com/search?q=site%3Ademo.potseo.com%2Fblog%2Fwebp-vs-avif-compression-benchmark',
          action_label: '一键查 Google site:'
        }
      ]
    },
    {
      scan_id: scan.id,
      url: 'https://demo.potseo.com/blog/gsc-low-ctr-optimization',
      title: 'GSC 高曝光低点击词怎么改标题？3 步提升自然点击率',
      meta_description: '针对 Google Search Console 排名 5-15 名的高展现低 CTR 页面，拆解搜索意图核对、Title 改写与 FAQ 补强流程。',
      word_count: 1680,
      body_text: '# GSC 高曝光低点击词怎么改标题？3 步提升自然点击率\n\n## 为什么页面有曝光却没人点？\n\n高曝光低点击的核心原因通常是 Title 未回应用户真实搜索意图，或标题后半段在移动端被截断。在修改正文的任何段落前，建议先在 GSC 导出过去 28 天排名第 5~15 位的查询词，核对前 3 名竞品是工具页、对比测评还是教程清单。',
      fetch_status: 'ok',
      status_code: 200,
      total_score: 56,
      light_status: 'watch',
      citability_score: 64,
      citability_detail: {
        average_score: 64,
        total_blocks: 4,
        optimal_length_blocks: 2,
        dimension_averages: { answer_first: 25, self_containment: 20, structural_clarity: 16, source_attribution: 3 },
        top_blocks: [{ heading: '为什么页面有曝光却没人点？', equiv_words: 132, total_score: 71, grade: 'B', preview: '高曝光低点击的核心原因通常是 Title 未回应用户真实搜索意图...' }],
        weakest_block: { heading: '总结与展望', equiv_words: 68, total_score: 48, grade: 'D', preview: '总而言之，持续监控数据是 SEO 成功的关键...' }
      },
      basic_checks: {
        ssr_ready: { passed: true, detail: '服务端 HTML 直出正常（可读正文约 1680 字）' },
        crawl_index_signals: { passed: true, detail: '已设 Canonical 且无 noindex/noai（仅代表允许抓取，非实际收录）' },
        h1_tag: { passed: true, detail: '唯一 H1：GSC 高曝光低点击词怎么改标题...' },
        meta_description: { passed: true, detail: '已设置（62 字符，长度理想）' },
        heading_hierarchy: { passed: true, detail: '层级清晰（4 个 H2，含 2 个问句标题）' },
        schema_article: { passed: false, detail: '未检测到 JSON-LD Article / BlogPosting 结构化脚本' },
        author: { passed: true, detail: 'Meta 署名：PotSEO 增长团队' },
        publish_date: { passed: true, detail: 'Meta 时间：2026-10-18 · 近期更新' },
        links_and_media: { passed: true, detail: '站内关联链接 2 个，图片 Alt 2/2' }
      },
      question_scores: GOOGLE_10_QUESTIONS.map((q, idx) => ({
        id: q.id,
        title: q.title,
        score: [5, 6, 5, 6, 7, 6, 5, 5, 6, 5][idx],
        status: [5, 6, 5, 6, 7, 6, 5, 5, 6, 5][idx] >= 7 ? 'pass' : 'watch',
        reason: '操作方向正确，但缺少改前/改后真实 CTR 变化案例与对比清单'
      })),
      ai_summary_obj: {
        summary: '结构清晰、无明显假数字堆砌，但目前停留在常规方法讲解，补充 1~2 组真实改标题前后的 CTR 对比案例即可跃升至通过线以上。',
        ai_slop_risk: '低',
        quick_wins: ['删掉文末「总而言之」空话小结，改为不同意图（交易词/信息词）Title 模板对照表'],
        evidence_needed: ['补充一组自家页面修改 Title 前后 28 天的 GSC 点击率变化实测截图']
      },
      unverified_claims: [],
      verification_items: [
        {
          category: 'indexing',
          badge: '收录待核验',
          level: 'medium',
          title: '抓取正常 (HTTP 200) ≠ 实际已收录，需核验 Google 真实索引状态',
          detail: 'HTTP 访问正常且无拦截指令，请结合 GSC 网址检查确认是否已编入正式索引。',
          action_url: 'https://www.google.com/search?q=site%3Ademo.potseo.com%2Fblog%2Fgsc-low-ctr-optimization',
          action_label: '一键查 Google site:'
        },
        {
          category: 'eeat',
          badge: '作者资质待核验',
          level: 'medium',
          title: '核验真实作者背景与外部权威主页关联 (sameAs)',
          detail: '当前仅有 Meta 文本署名，建议补充 JSON-LD Person 与真实作者主页外链。'
        }
      ]
    }
  ];

  for (const art of demoArticles) {
    await saveArticleRecord(art);
  }
  return listScans();
}

/* ==================== 数据汇总计算（严格分离三栏） ==================== */
function computeDashboardData(scan, articles) {
  const totalCount = articles.length;
  const okArticles = articles.filter(a => a.fetch_status === 'ok');
  const scoredArticles = articles.filter(a => a.total_score !== null && a.total_score !== undefined && a.fetch_status === 'ok');
  const scCount = scoredArticles.length;

  const avgScore = scCount > 0
    ? Math.round((scoredArticles.reduce((acc, a) => acc + Number(a.total_score || 0), 0) / scCount) * 10) / 10
    : 0;

  const citScored = okArticles.filter(a => a.citability_score !== null && a.citability_score !== undefined);
  const avgCitability = citScored.length > 0
    ? Math.round((citScored.reduce((acc, a) => acc + Number(a.citability_score || 0), 0) / citScored.length) * 10) / 10
    : 0;

  const fixCount = scoredArticles.filter(a => a.light_status === 'fix_first').length;
  const watchCount = scoredArticles.filter(a => a.light_status === 'watch').length;
  const passCount = scoredArticles.filter(a => a.light_status === 'pass').length;
  const passRate = scCount > 0 ? Math.round((passCount / scCount) * 100) : 0;

  // 10-bin histogram
  const bins = [];
  for (let idx = 0; idx < 10; idx++) {
    const low = idx * 10;
    const high = idx < 9 ? idx * 10 + 9 : 100;
    const inBin = scoredArticles.filter(a => a.total_score >= low && a.total_score <= high);
    bins.push({
      index: idx,
      label: String(low),
      range_text: `${low}–${high}`,
      count: inBin.length,
      fix_count: inBin.filter(a => a.light_status === 'fix_first').length,
      watch_count: inBin.filter(a => a.light_status === 'watch').length,
      pass_count: inBin.filter(a => a.light_status === 'pass').length
    });
  }

  // Question stats
  const qStats = GOOGLE_10_QUESTIONS.map(q => {
    let sum = 0;
    let cnt = 0;
    let unpassed = 0;
    let passed = 0;
    for (const a of scoredArticles) {
      const found = (a.question_scores || []).find(item => item.id === q.id);
      if (found) {
        sum += Number(found.score || 0);
        cnt += 1;
        if (found.score >= 7) passed += 1;
        else unpassed += 1;
      }
    }
    return {
      id: q.id,
      title: q.title,
      short_desc: q.short_desc,
      avg_score: cnt > 0 ? Math.round((sum / cnt) * 10) / 10 : 0,
      unpassed_count: unpassed,
      passed_count: passed,
      total_evaluated: cnt
    };
  });

  const strengths = qStats.filter(q => q.avg_score >= 6.4).sort((a, b) => b.avg_score - a.avg_score);
  const weaknesses = [...qStats].sort((a, b) => (a.avg_score - b.avg_score) || (b.unpassed_count - a.unpassed_count)).slice(0, 5);

  // Technical Evidence summary (9 items)
  const validTotal = okArticles.length;
  let totalTechPassedSum = 0;
  for (const a of okArticles) {
    const bc = a.basic_checks || {};
    totalTechPassedSum += TECH_EVIDENCE_ITEMS.filter(it => bc[it.id]?.passed).length;
  }
  const avgTechPassed = validTotal > 0 ? (totalTechPassedSum / validTotal).toFixed(1) : '0.0';

  const techStats = TECH_EVIDENCE_ITEMS.map(it => {
    const passedCnt = okArticles.filter(a => a.basic_checks?.[it.id]?.passed).length;
    return {
      id: it.id,
      title: it.title,
      desc: it.desc,
      passed: passedCnt,
      total: validTotal,
      rate: validTotal > 0 ? Math.round((passedCnt / validTotal) * 100) : 0
    };
  });

  // Pending Verification Overview
  let totalVerifyItems = 0;
  let indexingPendingPages = 0;
  let unverifiedStatPages = 0;
  let eeatPendingPages = 0;

  for (const a of articles) {
    const vList = a.verification_items || [];
    totalVerifyItems += vList.length;
    if (vList.some(v => v.category === 'indexing')) indexingPendingPages += 1;
    if ((a.unverified_claims || []).length > 0 || vList.some(v => v.category === 'stat_claim')) unverifiedStatPages += 1;
    if (vList.some(v => v.category === 'eeat' || v.category === 'ai_verify')) eeatPendingPages += 1;
  }

  return {
    totalCount,
    okCount: validTotal,
    scoredCount: scCount,
    avgScore,
    avgCitability,
    passRate,
    fixCount,
    watchCount,
    passCount,
    fixPct: scCount > 0 ? Math.round((fixCount / scCount) * 100) : 0,
    watchPct: scCount > 0 ? Math.round((watchCount / scCount) * 100) : 0,
    passPct: scCount > 0 ? Math.round((passCount / scCount) * 100) : 0,
    bins,
    qStats,
    strengths,
    weaknesses,
    avgTechPassed,
    techStats,
    verifySummary: {
      totalVerifyItems,
      indexingPendingPages,
      unverifiedStatPages,
      eeatPendingPages
    }
  };
}

/* ==================== 看板渲染 ==================== */
function renderScanSelector() {
  const sel = $('#scanSelect');
  if (!sel) return;
  if (!state.scans.length) {
    sel.innerHTML = '<option value="">暂无历史报告</option>';
    return;
  }
  sel.innerHTML = state.scans.map(s => {
    const tag = s.status === 'running' ? ' [巡检中]' : '';
    return `<option value="${s.id}" ${s.id === state.currentScanId ? 'selected' : ''}>#${s.id} ${escapeHtml(s.title)} (${s.completed_urls || 0}/${s.total_urls || 0})${tag}</option>`;
  }).join('');
}

function renderDashboard() {
  if (!state.currentScan) return;
  const scan = state.currentScan;
  const dash = computeDashboardData(scan, state.articles);

  $('#kpiCountLabel').textContent = (scan.target || '').includes('[落地页]') ? '判读落地页' : '判读文章';
  $('#kpiTotalArticles').textContent = dash.scoredCount || dash.okCount || dash.totalCount;
  $('#kpiCrawlSub').textContent = `HTTP 抓取正常 ${dash.okCount}/${dash.totalCount} 篇（非实际收录证明）`;

  const avgEl = $('#kpiAvgScore');
  avgEl.textContent = scan.use_ai ? dash.avgScore : '—';
  avgEl.className = 'kpi-num ' + (!scan.use_ai ? 'neutral' : dash.avgScore <= 37 ? 'fix' : dash.avgScore <= 63 ? 'watch' : 'pass');

  $('#kpiPassRate').textContent = scan.use_ai ? dash.passRate : '—';
  $('#kpiTechSub').textContent = `技术证据均值 ${dash.avgTechPassed} / 9 项达标`;

  $('#kpiFixCount').textContent = scan.use_ai ? dash.fixCount : '—';
  $('#kpiVerifySub').textContent = `全站共 ${dash.verifySummary.totalVerifyItems} 项待人工核验`;

  const citPill = $('#reportCitabilityPill');
  citPill.textContent = `GEO 段落提取均分 ${dash.avgCitability} / 100`;

  const pLabel = PROVIDER_LABELS[scan.provider] || scan.provider || '本地引擎';
  $('#reportMetaInfo').textContent = `${scan.title} · ${scan.use_ai ? `${pLabel} (${scan.model || ''})` : '纯技术与待核验巡检'} · ${scan.created_at || ''}`;

  if (!scan.use_ai) {
    $('#basicOnlyNotice').classList.remove('hidden');
    $('#aiChartsBlock').classList.add('hidden');
  } else {
    $('#basicOnlyNotice').classList.add('hidden');
    $('#aiChartsBlock').classList.remove('hidden');

    // 灯号分布
    const scTotal = dash.scoredCount || 1;
    $('#lightStackedBar').innerHTML = `
      <div class="stacked-seg fix" style="width:${(dash.fixCount / scTotal) * 100}%" title="先改 ${dash.fixCount} 篇"></div>
      <div class="stacked-seg watch" style="width:${(dash.watchCount / scTotal) * 100}%" title="留意 ${dash.watchCount} 篇"></div>
      <div class="stacked-seg pass" style="width:${(dash.passCount / scTotal) * 100}%" title="通过 ${dash.passCount} 篇"></div>
    `;
    $('#legendFixText').textContent = `先改 ${dash.fixCount} 篇（${dash.fixPct}%）`;
    $('#legendWatchText').textContent = `留意 ${dash.watchCount} 篇（${dash.watchPct}%）`;
    $('#legendPassText').textContent = `通过 ${dash.passCount} 篇（${dash.passPct}%）`;

    // 分数分布 10-bin 直方图
    const maxBin = Math.max(...dash.bins.map(b => b.count), 1);
    const maxPx = 132;
    $('#histogramBars').innerHTML = dash.bins.map(b => {
      if (b.count === 0) {
        return `<div class="hist-col" data-bin="${b.index}" title="${b.range_text} 分：0 篇"><div class="hist-bar-box" style="height:0px;"></div></div>`;
      }
      const hPx = Math.max(Math.round((b.count / maxBin) * maxPx), 8);
      const segs = [];
      if (b.fix_count > 0) segs.push(`<div class="hist-subseg fix" style="width:${(b.fix_count / b.count) * 100}%"></div>`);
      if (b.watch_count > 0) segs.push(`<div class="hist-subseg watch" style="width:${(b.watch_count / b.count) * 100}%"></div>`);
      if (b.pass_count > 0) segs.push(`<div class="hist-subseg pass" style="width:${(b.pass_count / b.count) * 100}%"></div>`);
      return `
        <div class="hist-col" data-bin="${b.index}" title="点击筛选 ${b.range_text} 分文章（${b.count} 篇）">
          <span class="hist-count">${b.count}</span>
          <div class="hist-bar-box" style="height:${hPx}px;">${segs.join('')}</div>
        </div>
      `;
    }).join('');
    $('#histogramAxis').innerHTML = dash.bins.map(b => `<div class="axis-tick">${b.label}</div>`).join('');

    $$('.hist-col').forEach(col => {
      col.addEventListener('click', () => {
        const b = dash.bins[Number(col.dataset.bin)];
        if (b && b.count > 0) {
          setSpecialFilter({ type: 'bin', index: b.index, low: b.index * 10, high: b.index < 9 ? b.index * 10 + 9 : 100, label: `GEO 分数区间：${b.range_text} 分` });
        }
      });
    });

    // 优势与短板
    const strBox = $('#strengthsContainer');
    if (!dash.strengths.length) {
      strBox.innerHTML = `<div class="empty-strength">暂无均分 &ge; 6.4 的优势维度</div>`;
    } else {
      strBox.innerHTML = dash.strengths.map(s => `
        <div class="insight-card strong" data-qid="${s.id}" title="点击筛选「${escapeHtml(s.title)}」未达标文章">
          <span class="insight-title">${escapeHtml(s.title)}</span>
          <span class="insight-stat">平均 ${s.avg_score}/10 · ${s.passed_count} 篇达标</span>
        </div>
      `).join('');
    }

    $('#weaknessesContainer').innerHTML = dash.weaknesses.map(w => `
      <div class="insight-card weak" data-qid="${w.id}" title="点击筛选「${escapeHtml(w.title)}」未通过文章">
        <span class="insight-title">${escapeHtml(w.title)}</span>
        <span class="insight-stat">平均 ${w.avg_score}/10 · ${w.unpassed_count} 篇待改</span>
      </div>
    `).join('');

    $('#allQuestionsGrid').innerHTML = dash.qStats.map(q => `
      <div class="all-q-item" data-qid="${q.id}">
        <span class="all-q-name">${escapeHtml(q.title)}</span>
        <span class="all-q-meta">均分 ${q.avg_score}/10 · 待改 ${q.unpassed_count} 篇</span>
      </div>
    `).join('');

    $$('[data-qid]').forEach(el => {
      el.addEventListener('click', () => {
        const q = dash.qStats.find(x => x.id === el.dataset.qid);
        if (q) setSpecialFilter({ type: 'question', qid: q.id, label: `编辑维度待改：${q.title}` });
      });
    });
  }

  // 板块二：技术证据 9 项
  $('#basicChecksGrid').innerHTML = dash.techStats.map(item => {
    const cls = item.rate >= 80 ? 'pass' : item.rate >= 45 ? 'watch' : 'fix';
    return `
      <div class="basic-row" data-bid="${item.id}" title="${escapeHtml(item.desc)}（点击筛选缺失该技术证据的页面）">
        <span class="basic-name">${escapeHtml(item.title)}</span>
        <div class="basic-track"><div class="basic-fill ${cls}" style="width:${item.rate}%"></div></div>
        <span class="basic-frac">${item.passed}/${item.total}</span>
      </div>
    `;
  }).join('');

  $$('.basic-row').forEach(row => {
    row.addEventListener('click', () => {
      const item = dash.techStats.find(x => x.id === row.dataset.bid);
      if (item) setSpecialFilter({ type: 'tech', bid: item.id, label: `缺失技术证据：${item.title}` });
    });
  });

  // 站点级爬虫与协议信号
  const sig = scan.site_signals || {};
  const siteSec = $('#siteGeoSection');
  if (sig && sig.origin) {
    siteSec.classList.remove('hidden');
    $('#cloudflareTrapAlert').classList.toggle('hidden', !sig.cloudflare_managed);
    const llms = sig.llms_txt || {};
    const cs = sig.content_signal || {};
    const csText = cs.present
      ? Object.entries(cs.values || {}).map(([k, v]) => `${k}=${v}`).join(', ')
      : '未声明 Content-Signal';

    $('#siteGeoCards').innerHTML = `
      <div class="geo-mini-card">
        <div class="geo-mini-label">AI 爬虫 robots 准入分</div>
        <div class="geo-mini-val mono">${sig.crawler_score ?? 100} / 100</div>
        <div class="geo-mini-sub">${sig.robots_found ? '已解析 /robots.txt' : '未部署 robots.txt（默认放行）'}</div>
      </div>
      <div class="geo-mini-card">
        <div class="geo-mini-label">一线 AI 搜索爬虫放行</div>
        <div class="geo-mini-val mono">${sig.tier1_allowed ?? 5} / 5 放行</div>
        <div class="geo-mini-sub">${(sig.tier1_blocked_names || []).length ? `已屏蔽: ${sig.tier1_blocked_names.join(', ')}` : 'GPTBot / Claude / Perplexity 均允许'}</div>
      </div>
      <div class="geo-mini-card">
        <div class="geo-mini-label">/llms.txt 引导规范</div>
        <div class="geo-mini-val">${llms.exists ? `已部署 (${llms.score}分)` : '未部署'}</div>
        <div class="geo-mini-sub">${escapeHtml(llms.detail || '')}</div>
      </div>
      <div class="geo-mini-card">
        <div class="geo-mini-label">Agent Markdown 协商</div>
        <div class="geo-mini-val">${sig.markdown_negotiation ? '✅ 支持直返 MD' : '常规 HTML'}</div>
        <div class="geo-mini-sub">${escapeHtml(sig.rfc8288_link_header ? '含 Link 头部发现' : csText)}</div>
      </div>
    `;

    const crawlers = (sig.crawlers || []).filter(c => c.tier <= 2);
    $('#siteCrawlerBadges').innerHTML = crawlers.length
      ? `<span style="font-size:12px;color:var(--ui-secondary);margin-right:4px;">AI 爬虫权限：</span>` +
        crawlers.map(c => {
          const icon = c.status === 'allowed' ? '✓' : c.status === 'blocked' ? '✕' : '!';
          return `<span class="bot-pill ${c.status}" title="${escapeHtml(c.desc)}">${icon} ${escapeHtml(c.name)}</span>`;
        }).join('')
      : '';
  } else {
    siteSec.classList.add('hidden');
  }

  // 板块三：待核验项总览
  const vs = dash.verifySummary;
  $('#verificationOverviewCards').innerHTML = `
    <div class="verify-overview-card" data-vfilter="indexing">
      <div class="verify-ov-top">
        <span class="verify-ov-title">🔎 实际搜索引擎收录核验</span>
        <span class="verify-ov-num">${vs.indexingPendingPages} 篇</span>
      </div>
      <div class="verify-ov-desc">
        HTTP 200 与无 noindex 仅代表「允许抓取」，不能证明已被 Google 收录。点击筛选并在右侧抽屉一键核验 <code>site:</code> 或对比 GSC 数据。
      </div>
    </div>
    <div class="verify-overview-card" data-vfilter="stat_claim">
      <div class="verify-ov-top">
        <span class="verify-ov-title">📊 无出处统计数字与断言核实</span>
        <span class="verify-ov-num">${vs.unverifiedStatPages} 篇</span>
      </div>
      <div class="verify-ov-desc">
        程序自动拦截了正文中未标注机构/实测来源的百分比、金额或「研究表明」断言。此类数字不予加分，需人工核实真伪或补齐出处。
      </div>
    </div>
    <div class="verify-overview-card" data-vfilter="eeat">
      <div class="verify-ov-top">
        <span class="verify-ov-title">🧑‍🔬 作者实名履历与一手实测补料</span>
        <span class="verify-ov-num">${vs.eeatPendingPages} 篇</span>
      </div>
      <div class="verify-ov-desc">
        缺少真实作者外部主页关联（<code>sameAs</code>）或需由业务团队补充真实测试截图、实验样本数据的文章清单。
      </div>
    </div>
  `;

  $$('[data-vfilter]').forEach(card => {
    card.addEventListener('click', () => {
      const cat = card.dataset.vfilter;
      const mapLabel = {
        indexing: '待核验：搜索引擎实际收录状态',
        stat_claim: '待核验：含无出处统计数字/断言',
        eeat: '待核验：作者资质与一手实测补料'
      };
      setSpecialFilter({ type: 'verify_cat', category: cat, label: mapLabel[cat] || '待核验项筛选' });
    });
  });

  renderArticlesTable();
}

function setSpecialFilter(filterObj) {
  state.specialFilter = filterObj;
  state.page = 1;
  const chip = $('#activeFilterChip');
  if (filterObj) {
    chip.classList.remove('hidden');
    $('#activeFilterText').textContent = filterObj.label;
    $('#articlesSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else {
    chip.classList.add('hidden');
  }
  renderArticlesTable();
}

/* ==================== 明细表格渲染 ==================== */
function renderArticlesTable() {
  const all = state.articles || [];
  $('#pillCountAll').textContent = all.length;
  $('#pillCountFix').textContent = all.filter(a => a.light_status === 'fix_first' && a.fetch_status === 'ok').length;
  $('#pillCountWatch').textContent = all.filter(a => a.light_status === 'watch' && a.fetch_status === 'ok').length;
  $('#pillCountPass').textContent = all.filter(a => a.light_status === 'pass' && a.fetch_status === 'ok').length;
  $('#pillCountUnverified').textContent = all.filter(a => (a.unverified_claims || []).length > 0).length;
  $('#pillCountErr').textContent = all.filter(a => a.fetch_status !== 'ok').length;

  let list = all.filter(a => {
    if (state.filterLight === 'error') {
      if (a.fetch_status === 'ok') return false;
    } else if (state.filterLight === 'has_unverified_stats') {
      if (!(a.unverified_claims || []).length) return false;
    } else if (state.filterLight !== 'all') {
      if (a.fetch_status !== 'ok' || a.light_status !== state.filterLight) return false;
    }

    if (state.specialFilter) {
      const sf = state.specialFilter;
      if (sf.type === 'bin') {
        if (a.total_score === null || a.total_score < sf.low || a.total_score > sf.high) return false;
      } else if (sf.type === 'question') {
        const q = (a.question_scores || []).find(x => x.id === sf.qid);
        if (!q || q.score >= 7) return false;
      } else if (sf.type === 'tech') {
        if (!a.basic_checks || a.basic_checks[sf.bid]?.passed) return false;
      } else if (sf.type === 'verify_cat') {
        if (sf.category === 'stat_claim') {
          if (!(a.unverified_claims || []).length && !(a.verification_items || []).some(v => v.category === 'stat_claim')) return false;
        } else if (sf.category === 'eeat') {
          if (!(a.verification_items || []).some(v => v.category === 'eeat' || v.category === 'ai_verify')) return false;
        } else {
          if (!(a.verification_items || []).some(v => v.category === sf.category)) return false;
        }
      }
    }

    if (state.searchQuery) {
      const q = state.searchQuery.toLowerCase();
      if (!(a.title || '').toLowerCase().includes(q) && !(a.url || '').toLowerCase().includes(q)) return false;
    }
    return true;
  });

  list.sort((a, b) => {
    if (state.sortBy === 'score_asc') return (a.total_score ?? 999) - (b.total_score ?? 999);
    if (state.sortBy === 'score_desc') return (b.total_score ?? -1) - (a.total_score ?? -1);
    if (state.sortBy === 'verify_desc') return (b.verification_items?.length || 0) - (a.verification_items?.length || 0);
    if (state.sortBy === 'tech_asc') {
      const pa = TECH_EVIDENCE_ITEMS.filter(it => a.basic_checks?.[it.id]?.passed).length;
      const pb = TECH_EVIDENCE_ITEMS.filter(it => b.basic_checks?.[it.id]?.passed).length;
      return pa - pb;
    }
    if (state.sortBy === 'cit_asc') return (a.citability_score ?? 999) - (b.citability_score ?? 999);
    return (a.id || 0) - (b.id || 0);
  });

  const totalFiltered = list.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / state.pageSize));
  if (state.page > totalPages) state.page = totalPages;
  const pageItems = list.slice((state.page - 1) * state.pageSize, state.page * state.pageSize);

  const tbody = $('#articlesTableBody');
  if (!pageItems.length) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:34px;color:var(--ui-secondary);">当前筛选条件下没有匹配的文章</td></tr>`;
  } else {
    tbody.innerHTML = pageItems.map(a => {
      let scoreBadge = `<span class="score-pill none">未启用 AI</span>`;
      if (a.fetch_status !== 'ok') {
        scoreBadge = `<span class="score-pill fix_first">抓取失败</span>`;
      } else if (a.total_score !== null && a.total_score !== undefined) {
        const lbl = a.light_status === 'fix_first' ? '先改' : a.light_status === 'watch' ? '留意' : '通过';
        scoreBadge = `<span class="score-pill ${a.light_status}">${a.total_score} · ${lbl}</span>`;
      } else if (a.ai_error) {
        scoreBadge = `<span class="score-pill fix_first" title="${escapeHtml(a.ai_error)}">AI 调用失败</span>`;
      }

      const cs = a.citability_score;
      const citBadge = (cs === null || cs === undefined || a.fetch_status !== 'ok')
        ? `<span class="score-pill none">—</span>`
        : `<span class="score-pill ${cs >= 65 ? 'pass' : cs >= 50 ? 'watch' : 'fix_first'}">${cs}</span>`;

      const isHttpUrl = /^https?:\/\//i.test(a.url || '');
      const crawlTag = a.fetch_status === 'ok'
        ? (isHttpUrl
            ? `<span class="crawl-mini-tag ok" title="仅代表 HTTP 抓取正常，实际收录请见待核验项">HTTP ${a.status_code || 200} 抓取正常</span>`
            : `<span class="crawl-mini-tag ok">✍️ 文稿直检（未上线）</span>`)
        : `<span class="crawl-mini-tag err">${escapeHtml(a.fetch_error || '抓取异常')}</span>`;

      const bc = a.basic_checks || {};
      const techPassCnt = TECH_EVIDENCE_ITEMS.filter(it => bc[it.id]?.passed).length;
      const techCell = a.fetch_status === 'ok'
        ? `<span class="b-dot ${techPassCnt >= 7 ? 'ok' : 'fail'}">${techPassCnt}</span> <span class="mono" style="font-size:12px;color:var(--ui-secondary);">/ 9 达标</span>`
        : '—';

      const vList = a.verification_items || [];
      const statCnt = (a.unverified_claims || []).length;
      const verifyCell = `
        <span class="verify-count-chip">${vList.length} 项待核验</span>
        ${statCnt > 0 ? `<div style="font-size:11px;color:var(--hc-fix-text);margin-top:3px;">含 ${statCnt} 处无出处数字</div>` : ''}
      `;

      const weakQs = [...(a.question_scores || [])]
        .filter(q => q.score <= 6)
        .sort((x, y) => x.score - y.score)
        .slice(0, 2);
      const weakHtml = weakQs.length
        ? `<div class="weak-tags">${weakQs.map(q => `<span class="weak-tag">${escapeHtml(q.title)} (${q.score})</span>`).join('')}</div>`
        : `<span style="font-size:12px;color:var(--ui-secondary);">${a.fetch_status === 'ok' ? '无明显失分项' : '—'}</span>`;

      return `
        <tr data-aid="${a.id}">
          <td>${scoreBadge}</td>
          <td>${citBadge}</td>
          <td>
            <div class="art-title">${escapeHtml(a.title || '(未提取到标题)')}</div>
            <div class="art-url-row">
              ${crawlTag}
              <span class="art-url">${escapeHtml(a.url)}</span>
            </div>
          </td>
          <td>${techCell}</td>
          <td>${verifyCell}</td>
          <td>${weakHtml}</td>
          <td style="text-align:right;">
            <button type="button" class="btn btn-outline btn-sm view-detail-btn" data-aid="${a.id}">三栏诊断</button>
          </td>
        </tr>
      `;
    }).join('');

    $$('#articlesTableBody tr[data-aid]').forEach(tr => {
      tr.addEventListener('click', () => openArticleDrawer(Number(tr.dataset.aid)));
    });
  }

  const pag = $('#paginationBar');
  if (totalPages <= 1) {
    pag.innerHTML = `<span>共 ${totalFiltered} 篇</span><span></span>`;
  } else {
    pag.innerHTML = `
      <span>显示第 ${(state.page - 1) * state.pageSize + 1}–${Math.min(state.page * state.pageSize, totalFiltered)} 篇，共 ${totalFiltered} 篇</span>
      <div style="display:flex;gap:6px;">
        <button type="button" class="btn btn-outline btn-sm" id="prevPageBtn" ${state.page <= 1 ? 'disabled' : ''}>上一页</button>
        <span style="padding:4px 8px;" class="mono">${state.page} / ${totalPages}</span>
        <button type="button" class="btn btn-outline btn-sm" id="nextPageBtn" ${state.page >= totalPages ? 'disabled' : ''}>下一页</button>
      </div>
    `;
    $('#prevPageBtn')?.addEventListener('click', () => { state.page -= 1; renderArticlesTable(); });
    $('#nextPageBtn')?.addEventListener('click', () => { state.page += 1; renderArticlesTable(); });
  }
}

/* ==================== 右侧三栏分离诊断与改稿抽屉 ==================== */
async function openArticleDrawer(articleId) {
  const art = await getArticleRecord(articleId);
  if (!art) return;
  state.activeDrawerArticleId = art.id;
  state.drawerTab = 'all';
  $$('.drawer-sec-tab').forEach(btn => btn.classList.toggle('active', btn.dataset.dsec === 'all'));
  renderDrawerContent(art);
  $('#drawerBackdrop').classList.remove('hidden');
  $('#articleDrawer').classList.remove('hidden');
}

function renderDrawerContent(art) {
  const badges = [];
  if (art.fetch_status !== 'ok') {
    badges.push(`<span class="score-pill fix_first">抓取异常 (${escapeHtml(art.fetch_error || art.status_code || 'Error')})</span>`);
  } else {
    const isHttp = /^https?:\/\//i.test(art.url || '');
    badges.push(isHttp
      ? `<span class="crawl-mini-tag ok">HTTP ${art.status_code || 200} 抓取正常（非收录证明）</span>`
      : `<span class="crawl-mini-tag ok">✍️ 写作台/本地文稿直检</span>`
    );
    if (art.total_score !== null && art.total_score !== undefined) {
      const lbl = art.light_status === 'fix_first' ? '先改' : art.light_status === 'watch' ? '留意' : '通过';
      let deltaStr = '';
      if (art.prev_score !== null && art.prev_score !== undefined) {
        const diff = art.total_score - art.prev_score;
        const sign = diff > 0 ? `+${diff}` : `${diff}`;
        deltaStr = ` (${art.prev_score}→${art.total_score}, ${sign})`;
      }
      badges.push(`<span class="score-pill ${art.light_status}">GEO 编辑总分 ${art.total_score}/100 · ${lbl}${deltaStr}</span>`);
    }
    if (art.citability_score !== null && art.citability_score !== undefined) {
      const cs = art.citability_score;
      badges.push(`<span class="score-pill ${cs >= 65 ? 'pass' : cs >= 50 ? 'watch' : 'fix_first'}">段落提取度 ${cs}/100</span>`);
    }
  }
  badges.push(`<span class="score-pill none">正文 ${art.word_count || 0} 字/词</span>`);

  $('#drawerBadgeRow').innerHTML = badges.join('');
  $('#drawerTitle').textContent = art.title || '(无标题)';
  const urlEl = $('#drawerUrl');
  urlEl.textContent = art.url || '';
  urlEl.href = /^https?:\/\//i.test(art.url || '') ? art.url : '#';

  const vItems = art.verification_items || [];
  $('#drawerVerifyCountBadge').textContent = vItems.length;
  const writerBtn = $('#sendToWriterBtn');
  if (writerBtn) {
    writerBtn.textContent = art.writer_article_id ? '↩️ 返回写作台继续改稿' : '✍️ 送入写作台改稿';
  }

  const showEd = state.drawerTab === 'all' || state.drawerTab === 'editorial';
  const showTech = state.drawerTab === 'all' || state.drawerTab === 'tech';
  const showVer = state.drawerTab === 'all' || state.drawerTab === 'verify';
  const showPruning = state.drawerTab === 'pruning';

  const sectionsHtml = [];

  /* -------- 1. 📐 GEO 编辑评分 -------- */
  if (showEd) {
    let edInner = '';

    // 原语种改写稿面板（如已生成）
    if (art.rewrite_plan && (art.rewrite_plan.section_rewrites?.length || art.rewrite_plan.optimized_title)) {
      const rp = art.rewrite_plan;
      const rwCards = (rp.section_rewrites || []).map((sec, idx) => `
        <div class="rw-card">
          <div class="rw-meta-head">
            <span class="rw-sec-title">章节 ${idx + 1}：${escapeHtml(sec.section_heading || '')}</span>
            <button type="button" class="btn btn-outline btn-sm copy-snippet-btn" data-copy="${encodeURIComponent(sec.after_rewrite || '')}">复制改后段落</button>
          </div>
          ${sec.problem_zh ? `<div class="rw-problem">问题诊断：${escapeHtml(sec.problem_zh)}</div>` : ''}
          ${sec.before_excerpt ? `<div class="rw-before"><strong>原开头：</strong>${escapeHtml(sec.before_excerpt)}</div>` : ''}
          <div class="rw-after">${escapeHtml(sec.after_rewrite || '')}</div>
        </div>
      `).join('');

      const addon = rp.comparison_or_faq_addon || {};
      const addonHtml = addon.markdown_content ? `
        <div class="rw-card">
          <div class="rw-meta-head">
            <span class="rw-sec-title">📊 ${escapeHtml(addon.title_zh || '建议新增对比表 / 问答块')}</span>
            <button type="button" class="btn btn-outline btn-sm copy-snippet-btn" data-copy="${encodeURIComponent(addon.markdown_content)}">复制 Markdown</button>
          </div>
          <div class="rw-after mono" style="font-size:12px;">${escapeHtml(addon.markdown_content)}</div>
        </div>
      ` : '';

      edInner += `
        <div class="rewrite-panel">
          <h4>✨ 原语种直接替换改稿方案（需人工核实的数据已用 [TODO] 标出）</h4>
          ${rp.optimized_title ? `
            <div class="rw-meta-box">
              <div class="rw-meta-head"><span>建议 Title</span><button type="button" class="btn btn-outline btn-sm copy-snippet-btn" data-copy="${encodeURIComponent(rp.optimized_title)}">复制</button></div>
              <div><strong>${escapeHtml(rp.optimized_title)}</strong></div>
            </div>
          ` : ''}
          ${rp.optimized_meta_description ? `
            <div class="rw-meta-box">
              <div class="rw-meta-head"><span>建议 Meta Description</span><button type="button" class="btn btn-outline btn-sm copy-snippet-btn" data-copy="${encodeURIComponent(rp.optimized_meta_description)}">复制</button></div>
              <div>${escapeHtml(rp.optimized_meta_description)}</div>
            </div>
          ` : ''}
          ${rwCards}
          ${addonHtml}
        </div>
      `;
    }

    const aiObj = art.ai_summary_obj || {};
    if (aiObj.summary || aiObj.quick_wins?.length || aiObj.evidence_needed?.length) {
      const riskBadge = aiObj.ai_slop_risk
        ? `<span class="score-pill ${aiObj.ai_slop_risk.includes('高') ? 'fix_first' : aiObj.ai_slop_risk.includes('中') ? 'watch' : 'pass'}" style="font-size:11.5px;">AI 套话水文风险：${escapeHtml(aiObj.ai_slop_risk)}</span>`
        : '';
      edInner += `
        <div class="drawer-box">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
            <h4 style="margin:0;">编辑总评与分层改稿建议</h4>
            ${riskBadge}
          </div>
          <p>${escapeHtml(aiObj.summary || '')}</p>
          ${aiObj.quick_wins?.length ? `
            <div class="sug-tier">
              <div class="sug-tier-title quick">⚡ 5 分钟结构快赢（改首句结论 / 补适用边界，无需编造数据）</div>
              <ul class="sug-list">${aiObj.quick_wins.map(s => `<li>${escapeHtml(s)}</li>`).join('')}</ul>
            </div>
          ` : ''}
          ${aiObj.evidence_needed?.length ? `
            <div class="sug-tier">
              <div class="sug-tier-title evidence">🔬 深度一手补料建议（同步列入待核验项）</div>
              <ul class="sug-list">${aiObj.evidence_needed.map(s => `<li>${escapeHtml(s)}</li>`).join('')}</ul>
            </div>
          ` : ''}
        </div>
      `;
    }

    // 四维 GEO 段落可提取度（不含统计数字堆砌）
    const cd = art.citability_detail || {};
    if (cd.total_blocks) {
      const da = cd.dimension_averages || {};
      const dims = [
        ['章节首句直给结论 (Answer-First)', da.answer_first ?? 0, 35],
        ['段落自包含与低指代歧义', da.self_containment ?? 0, 30],
        ['结构可读性 (问句标题/列表/表)', da.structural_clarity ?? 0, 25],
        ['具名来源与测试方法透明', da.source_attribution ?? 0, 10]
      ];
      const topB = (cd.top_blocks || [])[0];
      const weakB = cd.weakest_block;

      edInner += `
        <div class="drawer-box">
          <h4>四维章节可提取度拆解（共切分 ${cd.total_blocks} 个章节块，孤立数字不计加分）</h4>
          <div class="cit-grid">
            ${dims.map(([name, val, maxV]) => {
              const pct = Math.min(100, Math.round((val / maxV) * 100));
              const cls = pct >= 70 ? 'pass' : pct >= 45 ? 'watch' : 'fix';
              return `
                <div class="cit-dim-item">
                  <div class="cit-dim-head"><span>${name}</span><span class="mono">${val} / ${maxV}</span></div>
                  <div class="basic-track"><div class="basic-fill ${cls}" style="width:${pct}%"></div></div>
                </div>
              `;
            }).join('')}
          </div>
          ${topB ? `<div class="cit-quote-box"><strong>最佳可引用块（${topB.total_score}分 · ${escapeHtml(topB.heading)}）：</strong>${escapeHtml(topB.preview)}</div>` : ''}
          ${weakB && (!topB || weakB.heading !== topB.heading) ? `<div class="cit-quote-box" style="border-color:var(--hc-fix-border);"><strong>最急需改写块（${weakB.total_score}分 · ${escapeHtml(weakB.heading)}）：</strong>${escapeHtml(weakB.preview)}</div>` : ''}
        </div>
      `;
    }

    if (art.question_scores?.length) {
      edInner += `
        <div class="q-detail-list">
          ${art.question_scores.map(q => `
            <div class="q-detail-card">
              <div class="q-detail-top">
                <span class="q-detail-title">${escapeHtml(q.title)}</span>
                <span class="score-pill ${q.status}">${q.score} / 10</span>
              </div>
              <div class="q-detail-reason">${escapeHtml(q.reason || '')}</div>
            </div>
          `).join('')}
        </div>
      `;
    } else {
      edInner += `<div class="drawer-box"><p>本篇尚未运行 AI 10 题评分，可点击上方「🔄 重新检测本篇」调用主站大模型补跑编辑评分。</p></div>`;
    }

    sectionsHtml.push(`
      <section class="drawer-pillar-section">
        <div class="drawer-pillar-heading">
          <span>📐 维度一：GEO 编辑评分（Google 10 题与段落提取度）</span>
          <span class="pillar-tag editorial">无出处数字不加分</span>
        </div>
        ${edInner}
      </section>
    `);
  }

  /* -------- 2. 🛠️ 技术证据 -------- */
  if (showTech) {
    const fixGen = generateTechFixSnippet(art);
    const fixHtml = fixGen.has_fixes ? `
      <details class="code-fix-details" open>
        <summary>🛠️ 一键复制缺失的 HTML &lt;head&gt; / JSON-LD 结构化修复代码（补齐 ${fixGen.missing_items.length} 项）</summary>
        <div style="margin-top:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <span style="font-size:12px;color:var(--ui-secondary);">缺失项：${escapeHtml(fixGen.missing_items.join('、'))}</span>
          <button type="button" class="btn btn-outline btn-sm copy-snippet-btn" data-copy="${encodeURIComponent(fixGen.code)}">复制代码片段</button>
        </div>
        <pre class="code-pre">${escapeHtml(fixGen.code)}</pre>
      </details>
    ` : '';

    const bc = art.basic_checks || {};
    const techListHtml = TECH_EVIDENCE_ITEMS.map(item => {
      const r = bc[item.id] || { passed: false, detail: '未检测' };
      return `
        <div class="basic-detail-item">
          <div>
            <strong>${escapeHtml(item.title)}</strong>
            <div style="font-size:12px;color:var(--ui-secondary);margin-top:2px;">${escapeHtml(r.detail)}</div>
          </div>
          <span class="b-dot ${r.passed ? 'ok' : 'fail'}">${r.passed ? '✓' : '✕'}</span>
        </div>
      `;
    }).join('');

    sectionsHtml.push(`
      <section class="drawer-pillar-section">
        <div class="drawer-pillar-heading">
          <span>🛠️ 维度二：客观技术证据（HTML / Schema / 准入信号）</span>
          <span class="pillar-tag tech">允许抓取 ≠ 实际收录</span>
        </div>
        ${fixHtml}
        <div class="basic-detail-list">${techListHtml}</div>
      </section>
    `);
  }

  /* -------- 3. 🔍 待核验项 -------- */
  if (showVer) {
    const verifyCards = vItems.length ? vItems.map(v => `
      <div class="verify-item-card ${v.level === 'high' ? 'high' : ''}">
        <div class="verify-item-head">
          <span class="verify-badge">${escapeHtml(v.badge || '待核验')}</span>
          ${v.action_url ? `<a href="${escapeHtml(v.action_url)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">${escapeHtml(v.action_label || '前往核验')} ↗</a>` : ''}
        </div>
        <div class="verify-item-title">${escapeHtml(v.title)}</div>
        <div class="verify-item-detail">${escapeHtml(v.detail || '')}</div>
      </div>
    `).join('') : `<div class="drawer-box"><p>暂无额外待人工核验项。</p></div>`;

    sectionsHtml.push(`
      <section class="drawer-pillar-section">
        <div class="drawer-pillar-heading">
          <span>🔍 维度三：待人工与外部工具核验项（${vItems.length} 项）</span>
          <span class="pillar-tag verify">收录状态 & 无出处数据核实</span>
        </div>
        <div class="verify-item-list">${verifyCards}</div>
      </section>
    `);
  }

  /* -------- 4. ✂️ 内容精简诊断（Google 质量评估员视角 5 项结构化审计） -------- */
  if (showPruning) {
    sectionsHtml.push(renderPruningAuditSection(art));
  }

  $('#drawerBody').innerHTML = sectionsHtml.join('');

  if (showPruning) {
    bindPruningSectionEvents(art);
  }

  $$('#drawerBody .copy-snippet-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const raw = decodeURIComponent(btn.dataset.copy || '');
      await copyTextWithFeedback(raw, btn, '✅ 已复制到剪贴板');
    });
  });
}

function formatPruningAuditMarkdown(audit, art) {
  if (!audit) return '';
  const verdictLabel = { delete: '建议删除', merge: '合并进正文', keep: '保留' };
  const outlineTag = { keep: '[保留]', delete: '[建议删除]', add: '[+补充独家]' };
  const lines = [
    `## ✂️ 内容精简诊断清单（目标关键词：${audit.keyword || art?.title || ''}）`,
    audit.verdict_summary ? `- 总评：${audit.verdict_summary}（预计可精简约 ${audit.estimated_cut_percent || 0}%）` : '',
    '',
    '### 1. 通用注水段落（Commodity Content）',
    ...(audit.commodity_paragraphs?.length
      ? audit.commodity_paragraphs.map((c, i) => `${i + 1}. **${c.location}**：\`${c.excerpt}\` — ${c.reason}`)
      : ['- 未发现明显通用注水段落']),
    '',
    '### 2. 底部 FAQ 裁决',
    ...(audit.faq_verdicts?.length
      ? audit.faq_verdicts.map((f, i) => `${i + 1}. [${verdictLabel[f.verdict] || f.verdict}] **${f.question}** — ${f.reason}`)
      : ['- 页面未检测到明显底部 FAQ']),
    '',
    '### 3. SEO 尾部堆砌截断点',
    audit.seo_bloat_cutoff?.has_bloat
      ? `- **截断起点**：${audit.seo_bloat_cutoff.cutoff_point}（${audit.seo_bloat_cutoff.estimated_words_saved || '可整段精简'}）\n- 原因：${audit.seo_bloat_cutoff.reason}`
      : `- ${audit.seo_bloat_cutoff?.cutoff_point || '未发现明显 SEO 尾部堆砌'}`,
    '',
    '### 4. 缺失的独家信息增益（只有我们才写得出来）',
    ...(audit.unique_content_gaps?.length
      ? audit.unique_content_gaps.map((g, i) => `${i + 1}. [${g.category}] **${g.title}**（建议位置：${g.placement}）— ${g.description}`)
      : ['- 暂无额外补充建议']),
    '',
    '### 5. 精简后页面大纲（H2 / H3）',
    ...(audit.slim_outline || []).map(o => `${o.level === 'H3' ? '  -' : '-'} ${o.level} ${outlineTag[o.action] || ''} ${o.text}${o.note ? `（${o.note}）` : ''}`)
  ];
  return lines.filter(l => l !== undefined).join('\n');
}

function renderPruningAuditSection(art) {
  const audit = art.pruning_audit || null;
  const defaultKw = audit?.keyword || state.pendingCheckKeyword || art.title || '';
  const defaultLang = audit?.output_lang || 'zh';

  let bodyHtml = '';
  if (state.pruningRunning) {
    bodyHtml = `
      <div class="drawer-box" style="text-align:center;padding:28px 18px;">
        <div style="font-size:14px;font-weight:700;color:var(--ui-accent);margin-bottom:6px;">正在以 Google 质量评估员视角逐段诊断正文与底部 FAQ...</div>
        <div style="font-size:12.5px;color:var(--ui-secondary);">正在识别通用注水段落、FAQ 凑数问题、SEO 尾部截断点并生成精简大纲（通常需 15–35 秒）</div>
      </div>
    `;
  } else if (!audit) {
    bodyHtml = `
      <div class="drawer-box" style="padding:20px;">
        <h4 style="margin-bottom:8px;">按需深度诊断：先做减法去水，再补独家信息增益</h4>
        <p style="margin-bottom:10px;color:var(--ui-secondary);">点击上方按钮后，系统会把本页完整正文（含底部 FAQ）与目标主关键词交给主站大模型，以 Google 质量评估员视角逐条输出 5 项结构化建议，<strong>不改写全文，只给判断与删改清单</strong>：</p>
        <ul class="sug-list">
          <li>1. 逐段揪出网上到处都能找到的通用注水段落（Commodity Content）</li>
          <li>2. 逐条裁决底部 FAQ（建议删除 / 合并进正文 / 保留）</li>
          <li>3. 明确指出回答完用户需求后的 SEO 尾部堆砌截断点</li>
          <li>4. 列出缺失的「只有我们才写得出来」独家内容及建议插入位置</li>
          <li>5. 输出带删除线标记的精简后 H2/H3 瘦身大纲</li>
        </ul>
      </div>
    `;
  } else {
    const delFaq = (audit.faq_verdicts || []).filter(f => f.verdict === 'delete').length;
    const mergeFaq = (audit.faq_verdicts || []).filter(f => f.verdict === 'merge').length;
    const filteredFaqs = state.pruningFaqFilter === 'all'
      ? (audit.faq_verdicts || [])
      : (audit.faq_verdicts || []).filter(f => f.verdict === state.pruningFaqFilter);
    const verdictLbl = { delete: '建议删除', merge: '合并进正文', keep: '保留' };

    const outlineItems = state.pruningHideDeleted
      ? (audit.slim_outline || []).filter(o => o.action !== 'delete')
      : (audit.slim_outline || []);

    bodyHtml = `
      ${audit.verdict_summary ? `<div class="drawer-box" style="margin-bottom:14px;"><p style="margin:0;"><strong>质量评估员总评：</strong>${escapeHtml(audit.verdict_summary)}</p></div>` : ''}

      <div class="prune-kpi-grid">
        <div class="prune-kpi-card">
          <div class="prune-kpi-label">通用注水段落</div>
          <div class="prune-kpi-val fix">${(audit.commodity_paragraphs || []).length} 段</div>
        </div>
        <div class="prune-kpi-card">
          <div class="prune-kpi-label">FAQ 删 / 合</div>
          <div class="prune-kpi-val watch">${delFaq} 删 / ${mergeFaq} 合</div>
        </div>
        <div class="prune-kpi-card">
          <div class="prune-kpi-label">建议瘦身比例</div>
          <div class="prune-kpi-val accent">约 ${audit.estimated_cut_percent || 0}%</div>
        </div>
        <div class="prune-kpi-card">
          <div class="prune-kpi-label">缺失独家模块</div>
          <div class="prune-kpi-val pass">${(audit.unique_content_gaps || []).length} 项</div>
        </div>
      </div>

      <!-- 卡片 1：通用废话段落 -->
      <div class="prune-card">
        <div class="prune-card-head">
          <div class="prune-card-title"><span class="prune-step-num">1</span><span>通用注水段落清单（Commodity Content）</span></div>
        </div>
        <div class="prune-list">
          ${(audit.commodity_paragraphs || []).length ? audit.commodity_paragraphs.map(c => `
            <div class="prune-item">
              <div class="prune-item-body">
                <div><span class="prune-loc-tag">${escapeHtml(c.location)}</span></div>
                ${c.excerpt ? `<div class="prune-excerpt">${escapeHtml(c.excerpt)}</div>` : ''}
                <div class="prune-reason">${escapeHtml(c.reason)}</div>
              </div>
            </div>
          `).join('') : `<div class="prune-item"><div class="prune-reason">未发现明显的通用注水段落。</div></div>`}
        </div>
      </div>

      <!-- 卡片 2：底部 FAQ 逐条裁决 -->
      <div class="prune-card">
        <div class="prune-card-head">
          <div class="prune-card-title"><span class="prune-step-num">2</span><span>底部 FAQ 逐条裁决（反 PAA 凑数）</span></div>
          <div class="prune-faq-filters">
            <button type="button" class="prune-faq-filter ${state.pruningFaqFilter === 'all' ? 'active' : ''}" data-pfaq="all">全部 (${(audit.faq_verdicts || []).length})</button>
            <button type="button" class="prune-faq-filter ${state.pruningFaqFilter === 'delete' ? 'active' : ''}" data-pfaq="delete">建议删除 (${delFaq})</button>
            <button type="button" class="prune-faq-filter ${state.pruningFaqFilter === 'merge' ? 'active' : ''}" data-pfaq="merge">合并进正文 (${mergeFaq})</button>
            <button type="button" class="prune-faq-filter ${state.pruningFaqFilter === 'keep' ? 'active' : ''}" data-pfaq="keep">保留 (${(audit.faq_verdicts || []).length - delFaq - mergeFaq})</button>
          </div>
        </div>
        <div class="prune-list">
          ${filteredFaqs.length ? filteredFaqs.map(f => `
            <div class="prune-item">
              <div class="prune-item-body">
                <div style="font-size:13px;font-weight:700;color:var(--ui-title);">${escapeHtml(f.question)}</div>
                <div class="prune-reason">${escapeHtml(f.reason)}</div>
              </div>
              <span class="prune-verdict-badge ${f.verdict}">${verdictLbl[f.verdict] || f.verdict}</span>
            </div>
          `).join('') : `<div class="prune-item"><div class="prune-reason">${(audit.faq_verdicts || []).length ? '当前筛选条件下无 FAQ 条目。' : '本页面未检测到明显底部 FAQ 区块。'}</div></div>`}
        </div>
      </div>

      <!-- 卡片 3：SEO 尾部堆砌截断点 -->
      <div class="prune-card">
        <div class="prune-card-head">
          <div class="prune-card-title"><span class="prune-step-num">3</span><span>SEO 尾部堆砌截断点（回答完需求后的多余长段落）</span></div>
        </div>
        <div class="prune-cutoff-box ${audit.seo_bloat_cutoff?.has_bloat ? '' : 'clean'}">
          <div class="prune-cutoff-title">
            <span>${audit.seo_bloat_cutoff?.has_bloat ? '✂️ 建议截断起点：' : '✓ '}${escapeHtml(audit.seo_bloat_cutoff?.cutoff_point || '未发现明显尾部堆砌')}</span>
            ${audit.seo_bloat_cutoff?.estimated_words_saved ? `<span>预计可删 ${escapeHtml(audit.seo_bloat_cutoff.estimated_words_saved)}</span>` : ''}
          </div>
          <div class="prune-reason">${escapeHtml(audit.seo_bloat_cutoff?.reason || '')}</div>
        </div>
      </div>

      <!-- 卡片 4：缺失的独家信息增益 -->
      <div class="prune-card">
        <div class="prune-card-head">
          <div class="prune-card-title"><span class="prune-step-num">4</span><span>缺失的独家信息增益（只有我们才写得出来）</span></div>
        </div>
        <div class="prune-gaps-grid">
          ${(audit.unique_content_gaps || []).length ? audit.unique_content_gaps.map(g => `
            <div class="prune-gap-card">
              <div style="display:flex;flex-direction:column;gap:6px;">
                <span class="prune-gap-cat">${escapeHtml(g.category)}</span>
                <div class="prune-gap-title">${escapeHtml(g.title)}</div>
                <div class="prune-reason">${escapeHtml(g.description)}</div>
              </div>
              <div class="prune-gap-place"><strong>建议插入位置：</strong>${escapeHtml(g.placement)}</div>
            </div>
          `).join('') : `<div class="prune-reason">暂无额外独家补料建议。</div>`}
        </div>
      </div>

      <!-- 卡片 5：精简后页面大纲 -->
      <div class="prune-card">
        <div class="prune-card-head">
          <div class="prune-card-title"><span class="prune-step-num">5</span><span>精简后页面大纲（H2 / H3 瘦身骨架）</span></div>
          <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--ui-secondary);cursor:pointer;">
            <input type="checkbox" id="pruneHideDeletedChk" ${state.pruningHideDeleted ? 'checked' : ''} />
            <span>仅看瘦身后保留骨架</span>
          </label>
        </div>
        <div class="prune-outline-list">
          ${outlineItems.length ? outlineItems.map(o => `
            <div class="prune-outline-row ${o.level === 'H3' ? 'h3' : ''} ${o.action}">
              <div style="min-width:0;flex:1;">
                <span class="prune-outline-lvl">${escapeHtml(o.level)}</span>
                <span class="prune-outline-text">${escapeHtml(o.text)}</span>
              </div>
              ${o.action === 'delete'
                ? `<span class="prune-verdict-badge delete">建议删除${o.note ? ` · ${escapeHtml(o.note)}` : ''}</span>`
                : o.action === 'add'
                  ? `<span class="prune-verdict-badge keep">+ 补充独家${o.note ? ` · ${escapeHtml(o.note)}` : ''}</span>`
                  : (o.note ? `<span style="font-size:11.5px;color:var(--ui-secondary);">${escapeHtml(o.note)}</span>` : '')}
            </div>
          `).join('') : `<div class="prune-reason">暂无大纲条目。</div>`}
        </div>
      </div>

      <div class="prune-actions-footer">
        <span style="font-size:12px;color:var(--ui-secondary);">上次诊断时间：${escapeHtml(audit.generated_at || '')}（已自动保存本地）</span>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" id="copyPruningMdBtn" class="btn btn-outline btn-sm">📋 复制 5 条修改建议</button>
          <button type="button" id="exportPruningDocBtn" class="btn btn-outline btn-sm">📥 导出文档</button>
          <button type="button" id="sendPruningToWriterBtn" class="btn btn-primary btn-sm">✍️ 带着精简清单送入写作台改稿</button>
        </div>
      </div>
    `;
  }

  return `
    <section class="drawer-pillar-section">
      <div class="drawer-pillar-heading">
        <span>✂️ 内容精简诊断（Google 质量评估员视角）</span>
        <span class="pillar-tag editorial">不改写全文 · 只给判断与删改建议</span>
      </div>
      <div class="prune-control-box">
        <div class="prune-control-row">
          <div class="prune-field">
            <label for="pruneKeywordInput">目标主关键词（默认取自标题 / GSC，可手动修改）</label>
            <input id="pruneKeywordInput" type="text" value="${escapeHtml(defaultKw)}" placeholder="输入该页面要排的核心关键词..." />
          </div>
          <div class="prune-field lang">
            <label for="pruneLangSelect">建议输出语言</label>
            <select id="pruneLangSelect">
              <option value="zh" ${defaultLang === 'zh' ? 'selected' : ''}>中文建议（推荐）</option>
              <option value="native" ${defaultLang === 'native' ? 'selected' : ''}>跟随原文章语种</option>
            </select>
          </div>
          <button type="button" id="runPruningAuditBtn" class="btn btn-primary" ${state.pruningRunning ? 'disabled' : ''}>
            ${state.pruningRunning ? '诊断中...' : (audit ? '🔄 重新执行精简诊断' : '✨ 开始质量评估员诊断')}
          </button>
        </div>
        <div class="prune-control-meta">
          <span>自动纳入本页完整正文（${art.word_count || 0} 字/词）与底部 FAQ</span>
          <span>按需消耗 1 次主站大模型调用，结果自动持久化保存</span>
        </div>
      </div>
      ${bodyHtml}
    </section>
  `;
}

function bindPruningSectionEvents(art) {
  const runBtn = $('#runPruningAuditBtn');
  if (runBtn) {
    runBtn.addEventListener('click', async () => {
      const cfg = getPortalGlobalLlmConfig();
      if (!cfg.apiKey) {
        showToast('请先在顶部「API 配置」填入主站大模型 API Key');
        if (typeof window.openGlobalApiModal === 'function') window.openGlobalApiModal();
        return;
      }
      const kw = ($('#pruneKeywordInput')?.value || '').trim() || art.title || '';
      const outLang = $('#pruneLangSelect')?.value || 'zh';
      state.pruningRunning = true;
      renderDrawerContent(art);
      try {
        const result = await runContentPruningAudit({
          title: art.title,
          url: art.url,
          keyword: kw,
          bodyText: art.body_text || '',
          outputLang: outLang
        });
        const updated = await saveArticleRecord({ ...art, pruning_audit: result });
        const idx = state.articles.findIndex(x => x.id === updated.id);
        if (idx !== -1) state.articles[idx] = updated;
        state.pruningRunning = false;
        state.pruningFaqFilter = 'all';
        renderDrawerContent(updated);
        showToast('✂️ 内容精简诊断已完成并保存');
      } catch (err) {
        state.pruningRunning = false;
        renderDrawerContent(art);
        showToast(`内容精简诊断失败：${err.message}`);
      }
    });
  }

  $$('#drawerBody .prune-faq-filter').forEach(btn => {
    btn.addEventListener('click', () => {
      state.pruningFaqFilter = btn.dataset.pfaq || 'all';
      renderDrawerContent(art);
    });
  });

  const hideChk = $('#pruneHideDeletedChk');
  if (hideChk) {
    hideChk.addEventListener('change', () => {
      state.pruningHideDeleted = hideChk.checked;
      renderDrawerContent(art);
    });
  }

  const copyBtn = $('#copyPruningMdBtn');
  if (copyBtn && art.pruning_audit) {
    copyBtn.addEventListener('click', async () => {
      await copyTextWithFeedback(
        formatPruningAuditMarkdown(art.pruning_audit, art),
        copyBtn,
        '✅ 复制成功！已复制完整 5 条修改建议'
      );
    });
  }

  const exportPruningBtn = $('#exportPruningDocBtn');
  if (exportPruningBtn) {
    exportPruningBtn.addEventListener('click', () => openExportReportModal('pruning'));
  }

  const sendBtn = $('#sendPruningToWriterBtn');
  if (sendBtn) {
    sendBtn.addEventListener('click', () => sendCurrentArticleToWriter());
  }
}

/* ==================== 📥 按项导出单篇诊断报告（Word / PDF / Markdown） ==================== */
function getExportModulesForArticle(art) {
  const hasEditorial = Boolean(
    (art.total_score !== null && art.total_score !== undefined) ||
    art.ai_summary_obj?.summary ||
    (art.question_scores || []).length ||
    art.citability_detail?.total_blocks
  );
  const hasTech = Boolean((art.basic_checks || []).length);
  const hasVerify = Boolean((art.verification_items || []).length || (art.unverified_claims || []).length);
  const hasPruning = Boolean(art.pruning_audit);
  const hasRewrite = Boolean(art.rewrite_plan && (art.rewrite_plan.section_rewrites?.length || art.rewrite_plan.optimized_title));

  return [
    {
      id: 'editorial',
      title: '📐 GEO 编辑评分与段落提取度',
      desc: 'Google 10 题得分明细、编辑总评、快赢动作与四维段落提取度',
      available: hasEditorial,
      statusText: art.total_score !== null && art.total_score !== undefined ? `${art.total_score}/100 分` : (hasEditorial ? '含段落提取度' : '未生成')
    },
    {
      id: 'tech',
      title: '🛠️ 客观技术证据（9 项检查 + 修复代码）',
      desc: 'HTML / Schema / Canonical / 抓取准入信号与缺失项修复代码片段',
      available: hasTech,
      statusText: hasTech ? `${(art.basic_checks || []).filter(c => c.passed).length}/${(art.basic_checks || []).length} 达标` : '未生成'
    },
    {
      id: 'verify',
      title: '🔍 待人工核验项清单',
      desc: '收录状态核验提醒、无出处统计数字清单与人工补料项',
      available: hasVerify,
      statusText: hasVerify ? `${(art.verification_items || []).length} 项待核验` : '无待核验项'
    },
    {
      id: 'pruning',
      title: '✂️ 内容精简诊断（5 项质量评估员建议）',
      desc: '通用注水段、底部 FAQ 删/合/留裁决、尾部截断点、缺失独家内容与精简大纲',
      available: hasPruning,
      statusText: hasPruning ? `建议瘦身 ${art.pruning_audit.estimated_cut_percent || 0}%` : '未运行（请先在抽屉生成）'
    },
    {
      id: 'rewrite',
      title: '✨ 原语种直接替换改写稿',
      desc: '优化 Title / Meta、薄弱章节原语种改写段落与补充对比表',
      available: hasRewrite,
      statusText: hasRewrite ? `${(art.rewrite_plan.section_rewrites || []).length} 个改写章节` : '未生成'
    }
  ];
}

function getExportFilenameBase(art) {
  const raw = String(art?.title || art?.url || 'site-health-report')
    .replace(/^https?:\/\//i, '')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '-')
    .slice(0, 48)
    .replace(/^-+|-+$/g, '');
  const dateTag = new Date().toISOString().slice(0, 10);
  return `${raw || 'health-check'}-诊断报告-${dateTag}`;
}

function applyExportPreset(preset, modules) {
  const presetMap = {
    all: ['editorial', 'tech', 'verify', 'pruning', 'rewrite'],
    editor: ['editorial', 'verify', 'pruning', 'rewrite'],
    tech: ['tech'],
    pruning: ['pruning']
  };
  const wanted = new Set(presetMap[preset] || presetMap.all);
  $$('#exportSectionChecklist input[type="checkbox"]').forEach(chk => {
    const mod = modules.find(m => m.id === chk.value);
    chk.checked = Boolean(mod && mod.available && wanted.has(mod.id));
  });
}

async function openExportReportModal(defaultPreset = 'all') {
  if (!state.activeDrawerArticleId) return;
  const art = await getArticleRecord(state.activeDrawerArticleId);
  if (!art) return;

  const modules = getExportModulesForArticle(art);
  $('#exportModalSub').textContent = `当前页面：${art.title || art.url || '未命名文章'}`;
  $('#exportSectionChecklist').innerHTML = modules.map(m => `
    <label class="export-check-row ${m.available ? '' : 'disabled'}">
      <input type="checkbox" value="${m.id}" ${m.available ? '' : 'disabled'} />
      <div class="export-check-info">
        <div class="export-check-title">
          <span>${m.title}</span>
          <span class="export-check-status ${m.available ? '' : 'empty'}">${escapeHtml(m.statusText)}</span>
        </div>
        <div class="export-check-desc">${escapeHtml(m.desc)}</div>
      </div>
    </label>
  `).join('');

  applyExportPreset(defaultPreset, modules);
  $('#exportReportModal').classList.remove('hidden');
}

function getSelectedExportModuleIds() {
  return $$('#exportSectionChecklist input[type="checkbox"]:checked').map(c => c.value);
}

function buildArticleReportMarkdown(art, selectedIds) {
  const sel = new Set(selectedIds);
  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const lines = [
    `# 全站内容与 GEO 诊断报告`,
    ``,
    `- **文章标题**：${art.title || '(无标题)'}`,
    `- **页面地址**：${art.url || '本地文稿'}`,
    `- **正文字/词数**：${art.word_count || 0}`,
    `- **导出时间**：${nowStr}`,
    ``
  ];

  if (sel.has('editorial')) {
    const ai = art.ai_summary_obj || {};
    lines.push(`---`, ``, `## 📐 一、GEO 编辑评分与段落提取度`, ``);
    if (art.total_score !== null && art.total_score !== undefined) {
      const lbl = art.light_status === 'fix_first' ? '先改' : art.light_status === 'watch' ? '留意' : '通过';
      lines.push(`- **GEO 编辑总分**：${art.total_score} / 100（${lbl}）`);
    }
    if (art.citability_score !== null && art.citability_score !== undefined) {
      lines.push(`- **段落提取度均分**：${art.citability_score} / 100`);
    }
    if (ai.summary) lines.push(``, `**编辑总评**：${ai.summary}`);
    if (ai.quick_wins?.length) {
      lines.push(``, `### ⚡ 5 分钟结构快赢`, ...ai.quick_wins.map((w, i) => `${i + 1}. ${w}`));
    }
    if (ai.evidence_needed?.length) {
      lines.push(``, `### 🔬 深度一手补料建议`, ...ai.evidence_needed.map((w, i) => `${i + 1}. ${w}`));
    }
    if ((art.question_scores || []).length) {
      lines.push(``, `### Google 10 题明细`, ``, `| 评估维度 | 得分 | 诊断说明 |`, `| --- | :---: | --- |`);
      for (const q of art.question_scores) {
        lines.push(`| ${String(q.title || '').replace(/\|/g, '/')} | ${q.score}/10 | ${String(q.reason || '').replace(/\|/g, '/').replace(/\r?\n/g, ' ')} |`);
      }
    }
    lines.push(``);
  }

  if (sel.has('tech')) {
    const checks = art.basic_checks || [];
    lines.push(`---`, ``, `## 🛠️ 二、客观技术证据（${checks.filter(c => c.passed).length}/${checks.length} 达标）`, ``);
    lines.push(`| 检查项 | 状态 | 客观结果 |`, `| --- | :---: | --- |`);
    for (const c of checks) {
      lines.push(`| ${String(c.label || c.name || c.id).replace(/\|/g, '/')} | ${c.passed ? '✅ 达标' : '❌ 缺项'} | ${String(c.detail || '').replace(/\|/g, '/').replace(/\r?\n/g, ' ')} |`);
    }
    const fixGen = generateTechFixSnippet(art);
    if (fixGen && fixGen.code) {
      lines.push(``, `### 建议修复代码片段`, ``, '```html', fixGen.code, '```');
    }
    lines.push(``);
  }

  if (sel.has('verify')) {
    const vItems = art.verification_items || [];
    lines.push(`---`, ``, `## 🔍 三、待人工核验项（${vItems.length} 项）`, ``);
    if (vItems.length) {
      vItems.forEach((v, i) => {
        lines.push(`${i + 1}. **[${v.badge || '待核验'}] ${v.title}**`);
        if (v.detail) lines.push(`   - ${v.detail}`);
      });
    } else {
      lines.push(`- 暂无待人工核验项`);
    }
    lines.push(``);
  }

  if (sel.has('pruning') && art.pruning_audit) {
    lines.push(`---`, ``, formatPruningAuditMarkdown(art.pruning_audit, art), ``);
  }

  if (sel.has('rewrite') && art.rewrite_plan) {
    const rp = art.rewrite_plan;
    lines.push(`---`, ``, `## ✨ 原语种直接替换改写稿`, ``);
    if (rp.optimized_title) lines.push(`- **建议 Title**：${rp.optimized_title}`);
    if (rp.optimized_meta_description) lines.push(`- **建议 Meta Description**：${rp.optimized_meta_description}`);
    for (const sec of (rp.section_rewrites || [])) {
      lines.push(``, `### ${sec.section_heading || '改写章节'}`);
      if (sec.problem_zh) lines.push(`> 问题诊断：${sec.problem_zh}`);
      if (sec.before_excerpt) lines.push(``, `**原开头**：${sec.before_excerpt}`);
      lines.push(``, `**改后段落**：`, ``, sec.after_rewrite || '');
    }
    if (rp.comparison_or_faq_addon?.markdown_content) {
      lines.push(``, `### 📊 ${rp.comparison_or_faq_addon.title_zh || '建议新增对比表 / 问答'}`, ``, rp.comparison_or_faq_addon.markdown_content);
    }
    lines.push(``);
  }

  return lines.join('\n');
}

function buildArticleReportHtml(art, selectedIds, { forWord = false } = {}) {
  const sel = new Set(selectedIds);
  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const parts = [];

  if (sel.has('editorial')) {
    const ai = art.ai_summary_obj || {};
    const qRows = (art.question_scores || []).map(q => `
      <tr>
        <td>${escapeHtml(q.title || '')}</td>
        <td style="text-align:center;font-weight:700;color:${q.score >= 7 ? '#047857' : q.score >= 4 ? '#b45309' : '#be123c'};">${q.score}/10</td>
        <td>${escapeHtml(q.reason || '')}</td>
      </tr>
    `).join('');
    parts.push(`
      <section class="sec">
        <h2>📐 GEO 编辑评分与段落提取度</h2>
        <div class="meta-chips">
          ${art.total_score !== null && art.total_score !== undefined ? `<span class="chip">GEO 编辑总分：<strong>${art.total_score}/100</strong></span>` : ''}
          ${art.citability_score !== null && art.citability_score !== undefined ? `<span class="chip">段落提取度：<strong>${art.citability_score}/100</strong></span>` : ''}
        </div>
        ${ai.summary ? `<p class="lead">${escapeHtml(ai.summary)}</p>` : ''}
        ${ai.quick_wins?.length ? `<h3>⚡ 5 分钟结构快赢</h3><ul>${ai.quick_wins.map(w => `<li>${escapeHtml(w)}</li>`).join('')}</ul>` : ''}
        ${ai.evidence_needed?.length ? `<h3>🔬 深度一手补料建议</h3><ul>${ai.evidence_needed.map(w => `<li>${escapeHtml(w)}</li>`).join('')}</ul>` : ''}
        ${qRows ? `<h3>Google 10 题评分明细</h3><table><thead><tr><th style="width:28%;">评估维度</th><th style="width:12%;">得分</th><th>诊断说明</th></tr></thead><tbody>${qRows}</tbody></table>` : ''}
      </section>
    `);
  }

  if (sel.has('tech')) {
    const checks = art.basic_checks || [];
    const tRows = checks.map(c => `
      <tr>
        <td>${escapeHtml(c.label || c.name || c.id)}</td>
        <td style="text-align:center;font-weight:700;color:${c.passed ? '#047857' : '#be123c'};">${c.passed ? '达标' : '缺项'}</td>
        <td>${escapeHtml(c.detail || '')}</td>
      </tr>
    `).join('');
    const fixGen = generateTechFixSnippet(art);
    parts.push(`
      <section class="sec">
        <h2>🛠️ 客观技术证据（${checks.filter(c => c.passed).length}/${checks.length} 达标）</h2>
        <table><thead><tr><th style="width:28%;">检查项</th><th style="width:12%;">状态</th><th>检测结果</th></tr></thead><tbody>${tRows}</tbody></table>
        ${fixGen?.code ? `<h3>建议修复代码片段</h3><pre>${escapeHtml(fixGen.code)}</pre>` : ''}
      </section>
    `);
  }

  if (sel.has('verify')) {
    const vItems = art.verification_items || [];
    parts.push(`
      <section class="sec">
        <h2>🔍 待人工核验项（${vItems.length} 项）</h2>
        ${vItems.length ? `<ul>${vItems.map(v => `<li><strong>[${escapeHtml(v.badge || '待核验')}] ${escapeHtml(v.title)}</strong>${v.detail ? `<br/><span class="muted">${escapeHtml(v.detail)}</span>` : ''}</li>`).join('')}</ul>` : '<p class="muted">暂无待人工核验项。</p>'}
      </section>
    `);
  }

  if (sel.has('pruning') && art.pruning_audit) {
    const pa = art.pruning_audit;
    const verdictLbl = { delete: '建议删除', merge: '合并进正文', keep: '保留' };
    const verdictColor = { delete: '#be123c', merge: '#b45309', keep: '#047857' };
    parts.push(`
      <section class="sec">
        <h2>✂️ 内容精简诊断（目标关键词：${escapeHtml(pa.keyword || art.title || '')}）</h2>
        ${pa.verdict_summary ? `<p class="lead"><strong>总评（预计可精简约 ${pa.estimated_cut_percent || 0}%）：</strong>${escapeHtml(pa.verdict_summary)}</p>` : ''}
        <h3>1. 通用注水段落清单（Commodity Content）</h3>
        ${(pa.commodity_paragraphs || []).length ? `<ul>${pa.commodity_paragraphs.map(c => `<li><strong>${escapeHtml(c.location)}</strong>：${c.excerpt ? `<code>${escapeHtml(c.excerpt)}</code><br/>` : ''}${escapeHtml(c.reason)}</li>`).join('')}</ul>` : '<p class="muted">未发现明显通用注水段落。</p>'}
        <h3>2. 底部 FAQ 逐条裁决</h3>
        ${(pa.faq_verdicts || []).length ? `<table><thead><tr><th style="width:36%;">FAQ 问题</th><th style="width:16%;">裁决</th><th>说明</th></tr></thead><tbody>${pa.faq_verdicts.map(f => `<tr><td>${escapeHtml(f.question)}</td><td style="text-align:center;font-weight:700;color:${verdictColor[f.verdict] || '#334155'};">${verdictLbl[f.verdict] || f.verdict}</td><td>${escapeHtml(f.reason)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">未检测到明显底部 FAQ。</p>'}
        <h3>3. SEO 尾部堆砌截断点</h3>
        <div class="callout ${pa.seo_bloat_cutoff?.has_bloat ? 'danger' : 'ok'}">
          <strong>${pa.seo_bloat_cutoff?.has_bloat ? '建议截断起点：' : ''}${escapeHtml(pa.seo_bloat_cutoff?.cutoff_point || '未发现明显尾部堆砌')}</strong>
          ${pa.seo_bloat_cutoff?.estimated_words_saved ? `（预计可删 ${escapeHtml(pa.seo_bloat_cutoff.estimated_words_saved)}）` : ''}
          ${pa.seo_bloat_cutoff?.reason ? `<p style="margin:6px 0 0;">${escapeHtml(pa.seo_bloat_cutoff.reason)}</p>` : ''}
        </div>
        <h3>4. 缺失的独家信息增益（只有我们才写得出来）</h3>
        ${(pa.unique_content_gaps || []).length ? `<table><thead><tr><th style="width:16%;">类型</th><th style="width:28%;">建议补充内容</th><th>说明与建议插入位置</th></tr></thead><tbody>${pa.unique_content_gaps.map(g => `<tr><td><strong>${escapeHtml(g.category)}</strong></td><td>${escapeHtml(g.title)}</td><td>${escapeHtml(g.description)}<br/><span class="muted">建议位置：${escapeHtml(g.placement)}</span></td></tr>`).join('')}</tbody></table>` : '<p class="muted">暂无额外补充建议。</p>'}
        <h3>5. 精简后页面大纲（H2 / H3）</h3>
        <ul class="outline">${(pa.slim_outline || []).map(o => `
          <li style="margin-left:${o.level === 'H3' ? '22px' : '0'};${o.action === 'delete' ? 'color:#94a3b8;text-decoration:line-through;' : ''}">
            <strong>[${escapeHtml(o.level)}]</strong> ${escapeHtml(o.text)}
            ${o.action === 'delete' ? ` <span style="color:#be123c;text-decoration:none;">（建议删除${o.note ? '：' + escapeHtml(o.note) : ''}）</span>` : o.action === 'add' ? ` <span style="color:#047857;">（+补充独家${o.note ? '：' + escapeHtml(o.note) : ''}）</span>` : (o.note ? ` <span class="muted">（${escapeHtml(o.note)}）</span>` : '')}
          </li>
        `).join('')}</ul>
      </section>
    `);
  }

  if (sel.has('rewrite') && art.rewrite_plan) {
    const rp = art.rewrite_plan;
    parts.push(`
      <section class="sec">
        <h2>✨ 原语种直接替换改写稿</h2>
        ${rp.optimized_title ? `<p><strong>建议 Title：</strong>${escapeHtml(rp.optimized_title)}</p>` : ''}
        ${rp.optimized_meta_description ? `<p><strong>建议 Meta Description：</strong>${escapeHtml(rp.optimized_meta_description)}</p>` : ''}
        ${(rp.section_rewrites || []).map((s, i) => `
          <div class="callout">
            <strong>章节 ${i + 1}：${escapeHtml(s.section_heading || '')}</strong>
            ${s.problem_zh ? `<p class="muted">问题：${escapeHtml(s.problem_zh)}</p>` : ''}
            ${s.before_excerpt ? `<p class="muted">原开头：${escapeHtml(s.before_excerpt)}</p>` : ''}
            <p style="white-space:pre-wrap;">${escapeHtml(s.after_rewrite || '')}</p>
          </div>
        `).join('')}
        ${rp.comparison_or_faq_addon?.markdown_content ? `<h3>${escapeHtml(rp.comparison_or_faq_addon.title_zh || '建议新增对比表 / 问答')}</h3><pre>${escapeHtml(rp.comparison_or_faq_addon.markdown_content)}</pre>` : ''}
      </section>
    `);
  }

  const wordAttrs = forWord ? ' xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"' : '';
  return `<!DOCTYPE html>
<html lang="zh-CN"${wordAttrs}>
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(art.title || '全站内容与 GEO 诊断报告')}</title>
  <style>
    body { font-family: "PingFang SC", "Microsoft YaHei", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; line-height: 1.65; max-width: 880px; margin: 0 auto; padding: 28px 32px; background: #ffffff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    h1 { font-size: 22px; margin: 0 0 8px; color: #0f172a; border-bottom: 2px solid #2563eb; padding-bottom: 10px; }
    h2 { font-size: 16px; margin: 22px 0 10px; color: #1e293b; border-left: 4px solid #2563eb; padding-left: 10px; }
    h3 { font-size: 14px; margin: 14px 0 8px; color: #334155; }
    .header-meta { font-size: 12.5px; color: #475569; margin-bottom: 18px; }
    .meta-chips { margin: 8px 0 12px; }
    .chip { display: inline-block; background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 6px; padding: 3px 10px; margin-right: 8px; font-size: 12.5px; }
    .lead { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 14px; font-size: 13.5px; }
    .muted { color: #64748b; font-size: 12.5px; }
    table { width: 100%; border-collapse: collapse; margin: 8px 0 14px; font-size: 12.5px; }
    th, td { border: 1px solid #cbd5e1; padding: 7px 10px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-weight: 700; }
    ul { padding-left: 20px; margin: 6px 0 12px; font-size: 13px; }
    li { margin-bottom: 6px; }
    code { background: #f1f5f9; padding: 1px 5px; border-radius: 4px; font-size: 12px; }
    pre { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 12px; font-size: 11.5px; white-space: pre-wrap; word-break: break-all; }
    .callout { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 14px; margin: 8px 0; font-size: 13px; }
    .callout.danger { background: #fff1f2; border-color: #fda4af; }
    .callout.ok { background: #ecfdf5; border-color: #6ee7b7; }
    .sec { page-break-inside: avoid; }
    @media print { body { padding: 10px 16px; } .no-print { display: none; } }
  </style>
</head>
<body>
  <h1>全站内容与 GEO 诊断报告</h1>
  <div class="header-meta">
    <div><strong>文章标题：</strong>${escapeHtml(art.title || '(无标题)')}</div>
    <div><strong>页面地址：</strong>${escapeHtml(art.url || '本地文稿')}</div>
    <div><strong>正文规模：</strong>${art.word_count || 0} 字/词 &nbsp;|&nbsp; <strong>导出时间：</strong>${nowStr}</div>
  </div>
  ${parts.join('\n')}
</body>
</html>`;
}

function triggerFileDownload(content, mimeType, filename) {
  const blob = new Blob(['\uFEFF' + content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function executeArticleExport(format) {
  if (!state.activeDrawerArticleId) return;
  const art = await getArticleRecord(state.activeDrawerArticleId);
  if (!art) return;
  const selectedIds = getSelectedExportModuleIds();
  if (!selectedIds.length) {
    showToast('请至少勾选 1 个已有结果的诊断模块');
    return;
  }

  const baseName = getExportFilenameBase(art);
  if (format === 'md') {
    const md = buildArticleReportMarkdown(art, selectedIds);
    triggerFileDownload(md, 'text/markdown;charset=utf-8', `${baseName}.md`);
    showToast(`✅ 已导出 Markdown 报告（${selectedIds.length} 个模块）`);
  } else if (format === 'word') {
    const html = buildArticleReportHtml(art, selectedIds, { forWord: true });
    triggerFileDownload(html, 'application/msword;charset=utf-8', `${baseName}.doc`);
    showToast(`✅ 已导出 Word 文档（${selectedIds.length} 个模块）`);
  } else if (format === 'pdf') {
    const html = buildArticleReportHtml(art, selectedIds, { forWord: false });
    const win = window.open('', '_blank', 'width=960,height=800');
    if (!win) {
      showToast('浏览器拦截了打印窗口，请允许本站弹窗后重试');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 350);
    showToast('✅ 已打开 PDF 打印预览，请选择「另存为 PDF」');
  }
  $('#exportReportModal')?.classList.add('hidden');
}

/* ==================== 与 /writer/ 写作台双向无损联动 ==================== */
function stripDiagnosticMemoHeader(mdText) {
  const str = String(mdText || '');
  return str.replace(/^>\s*\*\*📋\s*全站健检诊断备忘[\s\S]*?(?:\r?\n\r?\n|$)/, '').trim();
}

function syncHealthResultBackToWriter(writerArticleId, savedArt) {
  if (!writerArticleId || !savedArt) return;
  try {
    const list = JSON.parse(localStorage.getItem('seo_writer_articles') || '[]');
    if (!Array.isArray(list)) return;
    const idx = list.findIndex(a => a.id === writerArticleId);
    if (idx === -1) return;

    const hasAi = savedArt.total_score !== null && savedArt.total_score !== undefined;
    list[idx] = {
      ...list[idx],
      ...(hasAi ? {
        score: savedArt.total_score,
        status: savedArt.total_score >= 64 ? 'qualified' : 'unqualified'
      } : {}),
      healthCheckArticleId: savedArt.id,
      healthCheckDirty: false,
      healthCheckSummary: {
        totalScore: savedArt.total_score,
        citabilityScore: savedArt.citability_score,
        summary: savedArt.ai_summary_obj?.summary || '',
        quickWins: savedArt.ai_summary_obj?.quick_wins || [],
        verifyCount: (savedArt.verification_items || []).length
      }
    };
    localStorage.setItem('seo_writer_articles', JSON.stringify(list));
  } catch (err) {
    console.warn('Sync back to writer failed:', err);
  }
}

async function sendCurrentArticleToWriter() {
  if (!state.activeDrawerArticleId) return;
  const art = await getArticleRecord(state.activeDrawerArticleId);
  if (!art) return;

  const rp = art.rewrite_plan || {};
  const finalTitle = rp.optimized_title || art.title || '健检待改稿文章';
  const finalMetaDesc = rp.optimized_meta_description || art.meta_description || '';

  const pa = art.pruning_audit || null;
  const pruningMemoLines = pa ? [
    `> - ✂️ 内容精简诊断（目标词：${pa.keyword || finalTitle}，预计可精简约 ${pa.estimated_cut_percent || 0}%）`,
    ...(pa.commodity_paragraphs || []).slice(0, 4).map(c => `>   - 删/改通用段 [${c.location}]：${c.reason}`),
    ...(pa.faq_verdicts || []).filter(f => f.verdict !== 'keep').slice(0, 4).map(f => `>   - FAQ [${f.verdict === 'delete' ? '删除' : '合并进正文'}]：${f.question}`),
    ...(pa.seo_bloat_cutoff?.has_bloat ? [`>   - 尾部截断点：${pa.seo_bloat_cutoff.cutoff_point}`] : []),
    ...(pa.unique_content_gaps || []).slice(0, 3).map(g => `>   - 补充独家 [${g.category}]：${g.title}（位置：${g.placement}）`)
  ] : [];

  const diagHeader = [
    `> **📋 全站健检诊断备忘（改稿完成后可删除本引用块）**`,
    `> - 来源 URL：${art.url || '本地文稿'}`,
    `> - 当前 GEO 编辑总分：${art.total_score ?? '未跑 AI'} / 100 | 段落可提取度：${art.citability_score ?? 0} / 100`,
    ...(art.ai_summary_obj?.quick_wins || []).map(w => `> - ⚡ 快赢动作：${w}`),
    ...(art.unverified_claims || []).slice(0, 3).map(c => `> - ⚠️ 待核实无出处数据：「${c.excerpt}」`),
    ...pruningMemoLines,
    ''
  ].join('\n');

  const cleanBody = stripDiagnosticMemoHeader(art.body_text || `# ${finalTitle}\n`);
  let contentMd = `${diagHeader}\n${cleanBody}`;
  if (rp.comparison_or_faq_addon?.markdown_content && !cleanBody.includes(rp.comparison_or_faq_addon.markdown_content.slice(0, 30))) {
    contentMd += `\n\n## ${rp.comparison_or_faq_addon.title_zh || '补充对比表与问答'}\n\n${rp.comparison_or_faq_addon.markdown_content}`;
  }

  let articlesList = [];
  try {
    articlesList = JSON.parse(localStorage.getItem('seo_writer_articles') || '[]');
    if (!Array.isArray(articlesList)) articlesList = [];
  } catch {
    articlesList = [];
  }

  const existingIdx = articlesList.findIndex(a =>
    (art.writer_article_id && a.id === art.writer_article_id) ||
    a.healthCheckArticleId === art.id
  );

  let targetWriterId;
  if (existingIdx !== -1) {
    targetWriterId = articlesList[existingIdx].id;
    articlesList[existingIdx] = {
      ...articlesList[existingIdx],
      title: finalTitle,
      metaTitle: rp.optimized_title || articlesList[existingIdx].metaTitle || finalTitle,
      metaDescription: finalMetaDesc || articlesList[existingIdx].metaDescription || '',
      content: contentMd,
      healthCheckArticleId: art.id,
      score: art.total_score ?? articlesList[existingIdx].score ?? null,
      healthCheckDirty: false,
      healthCheckSummary: {
        totalScore: art.total_score,
        citabilityScore: art.citability_score,
        summary: art.ai_summary_obj?.summary || '',
        quickWins: art.ai_summary_obj?.quick_wins || [],
        verifyCount: (art.verification_items || []).length
      },
      updatedAt: new Date().toISOString()
    };
  } else {
    targetWriterId = `hc_${Date.now()}`;
    articlesList.unshift({
      id: targetWriterId,
      title: finalTitle,
      content: contentMd,
      keyword: pa?.keyword || '',
      secondaryKeywords: '',
      metaTitle: finalTitle,
      metaDescription: finalMetaDesc,
      score: art.total_score ?? null,
      gscTimeframe: 'none',
      status: art.total_score !== null && art.total_score !== undefined ? (art.total_score >= 64 ? 'qualified' : 'unqualified') : 'draft',
      evaluationReport: null,
      healthCheckArticleId: art.id,
      healthCheckDirty: false,
      healthCheckSummary: {
        totalScore: art.total_score,
        citabilityScore: art.citability_score,
        summary: art.ai_summary_obj?.summary || '',
        quickWins: art.ai_summary_obj?.quick_wins || [],
        verifyCount: (art.verification_items || []).length
      },
      sourceHealthCheckUrl: art.url || '',
      updatedAt: new Date().toISOString()
    });
  }

  await saveArticleRecord({ ...art, writer_article_id: targetWriterId });
  localStorage.setItem('seo_writer_articles', JSON.stringify(articlesList));
  localStorage.setItem('seo_writer_current_id', targetWriterId);
  localStorage.setItem('seo_writer_open_mode', 'copilot');

  showToast('已同步至智能写作台，正在跳转...');
  setTimeout(() => {
    window.location.href = '/writer/?tab=copilot';
  }, 200);
}

async function consumePendingWriterCheck() {
  const raw = localStorage.getItem('potseo_pending_single_check');
  if (!raw) return false;
  localStorage.removeItem('potseo_pending_single_check');
  if (window.location.search.includes('from=writer')) {
    window.history.replaceState({}, '', '/health-check/');
  }

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return false;
  }
  if (!payload || (!payload.content && !payload.title)) return false;

  const llmCfg = getPortalGlobalLlmConfig();
  const useAi = Boolean(llmCfg.apiKey);

  // Find or create the dedicated "写作台单篇送检记录" scan bucket (unless updating an existing online scan article)
  let existingHcArt = payload.healthCheckArticleId ? await getArticleRecord(payload.healthCheckArticleId) : null;
  let targetScan = null;

  if (existingHcArt) {
    const bundle = await getScanWithArticles(existingHcArt.scan_id);
    if (bundle) targetScan = bundle.scan;
  }

  if (!targetScan) {
    const allScans = await listScans();
    targetScan = allScans.find(s => s.mode === 'writer_single');
    if (!targetScan) {
      targetScan = await createScanRecord({
        title: '✍️ 写作台单篇送检记录',
        target: 'PotSEO 智能写作台草稿',
        mode: 'writer_single',
        use_ai: useAi,
        provider: llmCfg.provider,
        model: llmCfg.model,
        status: 'completed',
        total_urls: 0,
        completed_urls: 0,
        finished_at: new Date().toISOString().replace('T', ' ').slice(0, 19)
      });
    } else {
      targetScan = await updateScanRecord(targetScan.id, {
        use_ai: targetScan.use_ai || useAi,
        provider: llmCfg.provider,
        model: llmCfg.model
      });
    }
    const existingBundle = await getScanWithArticles(targetScan.id);
    if (existingBundle) {
      existingHcArt = existingBundle.articles.find(a => a.writer_article_id === payload.writerArticleId) || null;
    }
  }

  const cleanMdBody = stripDiagnosticMemoHeader(payload.content || '');
  const today = new Date().toISOString().slice(0, 10);
  const fullMdWithFrontmatter = [
    '---',
    `title: "${String(payload.metaTitle || payload.title || '').replace(/"/g, '\\"')}"`,
    `description: "${String(payload.metaDescription || '').replace(/"/g, '\\"')}"`,
    `author: "写作台草稿"`,
    `lastmod: "${today}"`,
    '---',
    '',
    cleanMdBody
  ].join('\n');

  $('#progressBanner').classList.remove('hidden');
  $('#progressFill').style.width = '35%';
  $('#progressStatusText').textContent = useAi
    ? `正在调用主站模型（${llmCfg.model}）对单篇文稿执行三栏深度健检...`
    : '正在对写作台文稿执行技术证据与待核验项检查（配置顶栏 API Key 可开启 AI 10 题评分）...';
  $('#progressCountText').textContent = '1 / 1';
  $('#progressCurrentUrl').textContent = payload.title || '未命名文章';

  const displayUrl = payload.sourceUrl && /^https?:\/\//i.test(payload.sourceUrl)
    ? payload.sourceUrl
    : `writer://${payload.writerArticleId}`;

  const savedArt = await analyzeSingleItem({
    scanId: targetScan.id,
    url: displayUrl,
    rawContent: fullMdWithFrontmatter,
    sourceFormat: 'markdown',
    statusCode: 200,
    fetchStatus: 'ok',
    strictH1: true,
    useAi,
    gscUrlSet: getSyncedGscUrlSet(),
    existingId: existingHcArt ? existingHcArt.id : null,
    prevScore: existingHcArt ? existingHcArt.total_score : null
  });

  const linkedArt = await saveArticleRecord({
    ...savedArt,
    title: payload.title || savedArt.title,
    meta_description: payload.metaDescription || savedArt.meta_description,
    body_text: cleanMdBody,
    writer_article_id: payload.writerArticleId
  });

  syncHealthResultBackToWriter(payload.writerArticleId, linkedArt);

  const refreshedBundle = await getScanWithArticles(targetScan.id);
  const countNow = refreshedBundle ? refreshedBundle.articles.length : 1;
  await updateScanRecord(targetScan.id, {
    total_urls: countNow,
    completed_urls: countNow,
    status: 'completed',
    finished_at: new Date().toISOString().replace('T', ' ').slice(0, 19)
  });

  $('#progressFill').style.width = '100%';
  $('#progressBanner').classList.add('hidden');

  state.scans = await listScans();
  await selectScan(targetScan.id);
  await openArticleDrawer(linkedArt.id);
  showToast(useAi ? `🛡️ 单篇三栏健检完成：GEO 编辑总分 ${linkedArt.total_score}/100` : '🛡️ 单篇技术证据与待核验检查已完成');
  return true;
}

/* ==================== 线上发现 URL 与批量执行引擎 ==================== */
async function discoverSitemapUrls() {
  const target = $('#discoverTarget').value.trim();
  if (!target) {
    showToast('请先输入网站主域名或 Sitemap 地址');
    return;
  }
  const btn = $('#discoverBtn');
  btn.disabled = true;
  btn.textContent = '发现中...';
  try {
    const resp = await fetch('/api/health-check/discover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        target,
        target_lang: $('#targetLangSelect').value,
        page_scope: $('#pageScopeSelect').value,
        include_keyword: $('#includeKeyword').value.trim(),
        exclude_keyword: $('#excludeKeyword').value.trim()
      })
    });
    const data = await resp.json();
    if (!resp.ok || data.error) throw new Error(data.error || '发现 URL 失败');

    state.discoveredItems = data.urls || [];
    const scanLimitVal = $('#scanLimitSelect').value;
    const initSlice = scanLimitVal === 'all'
      ? state.discoveredItems
      : state.discoveredItems.slice(0, parseInt(scanLimitVal, 10) || 25);
    state.selectedDiscoveredUrls = new Set(initSlice.map(u => u.url));

    $('#discoverResultBox').classList.remove('hidden');
    $('#discoverSourceBadge').textContent = data.source_method || 'Sitemap';

    const locBar = $('#detectedLocalesBar');
    const detLocs = data.detected_locales || [];
    if (detLocs.length > 0) {
      const curLang = $('#targetLangSelect').value;
      locBar.classList.remove('hidden');
      locBar.innerHTML = `<span>🌐 检测到多语言分区（点击可切换重筛）：</span>` +
        ['en', ...detLocs.filter(l => l !== 'en'), 'all'].map(loc => {
          const label = loc === 'all' ? '全站所有语种' : loc;
          return `<button type="button" class="loc-chip ${curLang === loc ? 'active' : ''}" data-loc="${escapeHtml(loc)}">${escapeHtml(label)}</button>`;
        }).join('');
      $$('.loc-chip').forEach(chip => {
        chip.addEventListener('click', () => {
          const sel = $('#targetLangSelect');
          if ([...sel.options].some(o => o.value === chip.dataset.loc)) {
            sel.value = chip.dataset.loc;
            discoverSitemapUrls();
          }
        });
      });
    } else {
      locBar.classList.add('hidden');
    }

    renderDiscoveredChecklist();
  } catch (err) {
    showToast(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = '预览匹配列表';
  }
}

function renderDiscoveredChecklist() {
  const items = state.discoveredItems;
  const selCount = state.selectedDiscoveredUrls.size;
  $('#discoverStatsText').textContent = `共匹配 ${items.length} 篇页面，已勾选 ${selCount} 篇待测`;

  const listEl = $('#discoveredUrlList');
  if (!items.length) {
    listEl.innerHTML = `<div style="padding:12px;color:var(--ui-secondary);font-size:12.5px;">未发现符合筛选条件的 URL，可切换为「全站所有页面」或手动粘贴 URL</div>`;
    return;
  }
  listEl.innerHTML = items.slice(0, 500).map(item => {
    const checked = state.selectedDiscoveredUrls.has(item.url) ? 'checked' : '';
    return `
      <div class="url-check-item">
        <label>
          <input type="checkbox" class="disc-url-cb" value="${escapeHtml(item.url)}" ${checked} />
          <span>${escapeHtml(item.url)}</span>
        </label>
        <span class="url-lastmod">${escapeHtml(item.lastmod || '')}</span>
      </div>
    `;
  }).join('');

  $$('.disc-url-cb').forEach(cb => {
    cb.addEventListener('change', () => {
      if (cb.checked) state.selectedDiscoveredUrls.add(cb.value);
      else state.selectedDiscoveredUrls.delete(cb.value);
      $('#discoverStatsText').textContent = `共匹配 ${items.length} 篇页面，已勾选 ${state.selectedDiscoveredUrls.size} 篇待测`;
    });
  });
}

async function analyzeSingleItem({
  scanId,
  url,
  rawContent,
  sourceFormat = 'html',
  statusCode = 200,
  fetchStatus = 'ok',
  fetchError = '',
  responseHeaders = {},
  isLandingPage = false,
  strictH1 = true,
  useAi = true,
  gscUrlSet,
  existingId = null,
  prevScore = null
}) {
  if (fetchStatus !== 'ok' || !rawContent) {
    const verItems = buildVerificationItems({
      url,
      fetchStatus: 'error',
      statusCode,
      gscUrlSet
    });
    return saveArticleRecord({
      ...(existingId ? { id: existingId } : {}),
      scan_id: scanId,
      url,
      title: url,
      meta_description: '',
      word_count: 0,
      body_text: '',
      fetch_status: 'error',
      status_code: statusCode,
      fetch_error: fetchError || `HTTP ${statusCode || 'Error'}`,
      total_score: null,
      prev_score: prevScore,
      light_status: 'fix_first',
      citability_score: null,
      citability_detail: {},
      basic_checks: {},
      question_scores: [],
      ai_summary_obj: {},
      unverified_claims: [],
      verification_items: verItems
    });
  }

  const parsed = parseDocumentAndExtract(rawContent, url, sourceFormat);
  const citabilityDetail = analyzeCitability(rawContent, sourceFormat, parsed.doc);
  const { checks: basicChecks, metaExtra } = runTechnicalChecks(rawContent, {
    url,
    responseHeaders,
    sourceFormat,
    strictH1,
    isLandingPage,
    preParsedDoc: parsed.doc
  });
  const unverifiedClaims = extractUnverifiedClaims(parsed.bodyText, rawContent);

  let totalScore = null;
  let lightStatus = 'watch';
  let questionScores = [];
  let aiSummaryObj = {};

  if (useAi && parsed.bodyText.length >= 30) {
    try {
      const aiRes = await evaluateArticleEditorial({
        title: parsed.title,
        url,
        metaDescription: parsed.metaDescription,
        bodyText: parsed.bodyText,
        citabilityScore: citabilityDetail.average_score,
        unverifiedClaimsCount: unverifiedClaims.length
      });
      totalScore = aiRes.total_score;
      lightStatus = aiRes.light_status;
      questionScores = aiRes.question_scores;
      aiSummaryObj = aiRes.ai_summary_obj;
    } catch (aiErr) {
      aiSummaryObj = {
        summary: `AI 编辑评分请求失败（${aiErr.message}），已完整保留客观技术证据与待核验项；您可配置模型后单篇重测。`,
        ai_slop_risk: '',
        quick_wins: [],
        evidence_needed: []
      };
    }
  }

  const verificationItems = buildVerificationItems({
    url,
    fetchStatus: 'ok',
    statusCode,
    techChecks: basicChecks,
    metaExtra,
    unverifiedClaims,
    aiVerificationItems: aiSummaryObj.verification_items || [],
    aiEvidenceNeeded: aiSummaryObj.evidence_needed || [],
    gscUrlSet
  });

  return saveArticleRecord({
    ...(existingId ? { id: existingId } : {}),
    scan_id: scanId,
    url,
    title: parsed.title,
    meta_description: parsed.metaDescription,
    word_count: parsed.wordCount,
    body_text: parsed.bodyText.slice(0, 60000),
    fetch_status: 'ok',
    status_code: statusCode,
    fetch_error: '',
    total_score: totalScore,
    prev_score: prevScore,
    light_status: lightStatus,
    citability_score: citabilityDetail.average_score,
    citability_detail: citabilityDetail,
    basic_checks: basicChecks,
    question_scores: questionScores,
    ai_summary_obj: aiSummaryObj,
    unverified_claims: unverifiedClaims,
    verification_items: verificationItems
  });
}

async function startScanTask() {
  if (state.isRunning) return;
  const useAi = $('#useAiCheckbox').checked;
  const strictH1 = $('#strictH1Checkbox').checked;
  const llmCfg = getPortalGlobalLlmConfig();

  if (useAi && !llmCfg.apiKey) {
    showToast('启用 AI 编辑评分前，请先配置主站全局大模型 API Key');
    if (typeof window.openGlobalApiModal === 'function') window.openGlobalApiModal();
    return;
  }

  let tasks = [];
  let title = $('#scanTitleInput').value.trim();
  let targetDesc = '';
  const targetLang = $('#targetLangSelect').value || 'en';
  const pageScope = $('#pageScopeSelect').value || 'articles';

  if (state.activeTab === 'sitemap') {
    const rawTarget = $('#discoverTarget').value.trim();
    let urls = Array.from(state.selectedDiscoveredUrls);
    if (!urls.length) {
      if (!rawTarget) {
        showToast('请输入网站主域名或 Sitemap 地址');
        return;
      }
      await discoverSitemapUrls();
      urls = Array.from(state.selectedDiscoveredUrls);
      if (!urls.length) return;
    }
    const limitVal = $('#scanLimitSelect').value;
    if (limitVal !== 'all') {
      urls = urls.slice(0, parseInt(limitVal, 10) || 25);
    }
    const scopeBadge = pageScope === 'landing' ? '[落地页] ' : '';
    targetDesc = `${scopeBadge}${rawTarget || urls[0]}`;
    if (!title) {
      try { title = `${new URL(urls[0]).hostname} (${targetLang})`; } catch { title = targetDesc; }
    }
    tasks = urls.map(u => ({ kind: 'remote', url: u, isLanding: pageScope === 'landing' }));
  } else if (state.activeTab === 'urls') {
    const urls = $('#manualUrlsInput').value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    if (!urls.length) {
      showToast('请至少输入 1 个待测 URL');
      return;
    }
    targetDesc = urls[0];
    if (!title) {
      try { title = `${new URL(urls[0]).hostname} 手动列表 (${urls.length}篇)`; } catch { title = `手动列表 (${urls.length}篇)`; }
    }
    tasks = urls.map(u => ({ kind: 'remote', url: /^https?:\/\//i.test(u) ? u : `https://${u}`, isLanding: false }));
  } else {
    if (!state.uploadedFiles.length) {
      showToast('请先选择本地 .html 或 .md 文件');
      return;
    }
    targetDesc = `本地上传 (${state.uploadedFiles.length} 个文件)`;
    if (!title) title = targetDesc;
    tasks = state.uploadedFiles.map(f => ({ kind: 'local', file: f }));
  }

  state.isRunning = true;
  state.cancelRequested = false;
  $('#newScanPanel').classList.add('hidden');
  $('#progressBanner').classList.remove('hidden');
  $('#progressFill').style.width = '2%';
  $('#progressStatusText').textContent = '正在初始化站点巡检信号...';
  $('#progressCountText').textContent = `0 / ${tasks.length}`;

  let siteSignals = {};
  const firstRemote = tasks.find(t => t.kind === 'remote');
  if (firstRemote) {
    try {
      const sigResp = await fetch('/api/health-check/site-signals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: firstRemote.url, target_lang: targetLang })
      });
      if (sigResp.ok) siteSignals = await sigResp.json();
    } catch {}
  }

  const scan = await createScanRecord({
    title,
    target: targetDesc,
    mode: state.activeTab,
    use_ai: useAi,
    provider: llmCfg.provider,
    model: llmCfg.model,
    status: 'running',
    total_urls: tasks.length,
    completed_urls: 0,
    site_signals: siteSignals
  });

  state.currentScanId = scan.id;
  state.currentScan = scan;
  state.articles = [];
  state.scans = await listScans();
  renderScanSelector();
  renderDashboard();

  const gscUrlSet = getSyncedGscUrlSet();
  const concurrency = useAi ? 2 : 4;
  let completed = 0;
  let cursor = 0;

  const worker = async () => {
    while (cursor < tasks.length && !state.cancelRequested) {
      const item = tasks[cursor++];
      const labelUrl = item.kind === 'remote' ? item.url : `local://${item.file.name}`;
      $('#progressCurrentUrl').textContent = `正在检测：${labelUrl}`;

      let savedArt;
      if (item.kind === 'local') {
        const rawText = await item.file.text();
        const isMd = /\.(md|markdown)$/i.test(item.file.name);
        savedArt = await analyzeSingleItem({
          scanId: scan.id,
          url: `local://${item.file.name}`,
          rawContent: rawText,
          sourceFormat: isMd ? 'markdown' : 'html',
          statusCode: 200,
          fetchStatus: 'ok',
          strictH1,
          useAi,
          gscUrlSet
        });
      } else {
        let fetchRes = { ok: false, status_code: 0, raw_html: '', response_headers: {}, fetch_error: '网络请求失败' };
        try {
          const r = await fetch('/api/health-check/fetch-page', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: item.url, target_lang: targetLang })
          });
          fetchRes = await r.json();
        } catch (err) {
          fetchRes.fetch_error = err.message;
        }

        savedArt = await analyzeSingleItem({
          scanId: scan.id,
          url: fetchRes.final_url || item.url,
          rawContent: fetchRes.raw_html || '',
          sourceFormat: 'html',
          statusCode: fetchRes.status_code || 0,
          fetchStatus: fetchRes.ok ? 'ok' : 'error',
          fetchError: fetchRes.fetch_error || '',
          responseHeaders: fetchRes.response_headers || {},
          isLandingPage: item.isLanding,
          strictH1,
          useAi,
          gscUrlSet
        });
      }

      completed += 1;
      state.articles.push(savedArt);
      await updateScanRecord(scan.id, { completed_urls: completed });

      const pct = Math.round((completed / tasks.length) * 100);
      $('#progressFill').style.width = `${pct}%`;
      $('#progressCountText').textContent = `${completed} / ${tasks.length}`;
      $('#progressStatusText').textContent = useAi ? '正在执行技术巡检与主站模型评分...' : '正在高速执行技术巡检...';
      renderDashboard();
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, () => worker()));

  const finalStatus = state.cancelRequested ? 'cancelled' : 'completed';
  const finishedAt = new Date().toISOString().replace('T', ' ').slice(0, 19);
  state.currentScan = await updateScanRecord(scan.id, {
    status: finalStatus,
    completed_urls: completed,
    finished_at: finishedAt
  });
  state.scans = await listScans();
  state.isRunning = false;
  $('#progressBanner').classList.add('hidden');
  renderScanSelector();
  renderDashboard();
  showToast(finalStatus === 'completed' ? `健检已完成，共判读 ${completed} 篇页面` : '巡检任务已停止');
}

/* ==================== CSV 导出 ==================== */
function exportCurrentScanCsv() {
  if (!state.currentScan || !state.articles.length) {
    showToast('当前报告暂无可导出的数据');
    return;
  }
  const headers = [
    'ID', '标题', 'URL', 'HTTP抓取状态(非收录)', 'GEO编辑总分(0-100)', '灯号', 'GEO四维提取度(0-100)',
    '技术证据达标数(/9)', '无出处统计数字处数', '待核验项总数',
    ...GOOGLE_10_QUESTIONS.map(q => q.title),
    ...TECH_EVIDENCE_ITEMS.map(t => t.title),
    '编辑总评摘要'
  ];

  const csvEscape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [headers.map(csvEscape).join(',')];

  for (const a of state.articles) {
    const qMap = Object.fromEntries((a.question_scores || []).map(q => [q.id, q.score]));
    const bc = a.basic_checks || {};
    const techPassCnt = TECH_EVIDENCE_ITEMS.filter(it => bc[it.id]?.passed).length;
    const row = [
      a.id,
      a.title,
      a.url,
      a.fetch_status === 'ok' ? `HTTP ${a.status_code || 200} 允许抓取` : `异常 (${a.fetch_error || ''})`,
      a.total_score ?? '',
      a.light_status === 'fix_first' ? '先改' : a.light_status === 'watch' ? '留意' : '通过',
      a.citability_score ?? '',
      `${techPassCnt}/9`,
      (a.unverified_claims || []).length,
      (a.verification_items || []).length,
      ...GOOGLE_10_QUESTIONS.map(q => qMap[q.id] ?? ''),
      ...TECH_EVIDENCE_ITEMS.map(t => bc[t.id]?.passed ? '通过' : '缺失'),
      a.ai_summary_obj?.summary || ''
    ];
    rows.push(row.map(csvEscape).join(','));
  }

  const blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `potseo-health-check-${state.currentScan.id}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

/* ==================== 事件绑定与启动 ==================== */
async function selectScan(scanId) {
  const bundle = await getScanWithArticles(scanId);
  if (!bundle) return;
  state.currentScanId = bundle.scan.id;
  state.currentScan = bundle.scan;
  state.articles = bundle.articles;
  state.specialFilter = null;
  state.page = 1;
  $('#activeFilterChip').classList.add('hidden');
  renderScanSelector();
  renderDashboard();
}

function bindEvents() {
  refreshModelIndicator();
  window.addEventListener('app_api_config_changed', refreshModelIndicator);
  window.addEventListener('storage', (e) => {
    if (!e.key || e.key === 'seo_writer_settings') refreshModelIndicator();
  });

  $('#openGlobalModelBtn')?.addEventListener('click', () => {
    if (typeof window.openGlobalApiModal === 'function') window.openGlobalApiModal();
  });

  $('#openNewScanBtn')?.addEventListener('click', () => {
    $('#newScanPanel').classList.toggle('hidden');
  });
  $('#closeNewScanBtn')?.addEventListener('click', () => {
    $('#newScanPanel').classList.add('hidden');
  });

  $$('.tabs-bar .tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.activeTab = btn.dataset.tab;
      $$('.tabs-bar .tab-btn').forEach(b => b.classList.toggle('active', b === btn));
      $$('.tab-pane').forEach(p => p.classList.toggle('active', p.id === `tab-${state.activeTab}`));
    });
  });

  $('#discoverBtn')?.addEventListener('click', discoverSitemapUrls);
  $('#scanLimitSelect')?.addEventListener('change', () => {
    if (!state.discoveredItems.length) return;
    const v = $('#scanLimitSelect').value;
    const slice = v === 'all' ? state.discoveredItems : state.discoveredItems.slice(0, parseInt(v, 10) || 25);
    state.selectedDiscoveredUrls = new Set(slice.map(x => x.url));
    renderDiscoveredChecklist();
  });

  $$('[data-limit]').forEach(btn => {
    btn.addEventListener('click', () => {
      const lim = btn.dataset.limit;
      if (lim === 'none') state.selectedDiscoveredUrls.clear();
      else if (lim === 'all') state.selectedDiscoveredUrls = new Set(state.discoveredItems.map(x => x.url));
      else state.selectedDiscoveredUrls = new Set(state.discoveredItems.slice(0, parseInt(lim, 10)).map(x => x.url));
      renderDiscoveredChecklist();
    });
  });

  $('#manualUrlsInput')?.addEventListener('input', (e) => {
    const lines = e.target.value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    $('#manualUrlCount').textContent = lines.length;
  });

  $('#fileUploadInput')?.addEventListener('change', (e) => {
    state.uploadedFiles = Array.from(e.target.files || []);
    $('#uploadFileStats').textContent = state.uploadedFiles.length
      ? `已选择 ${state.uploadedFiles.length} 个文件`
      : '尚未选择文件';
  });

  $('#startScanBtn')?.addEventListener('click', startScanTask);
  $('#cancelScanBtn')?.addEventListener('click', () => {
    state.cancelRequested = true;
    showToast('正在停止巡检任务...');
  });

  $('#scanSelect')?.addEventListener('change', (e) => {
    if (e.target.value) selectScan(Number(e.target.value));
  });

  $('#deleteScanBtn')?.addEventListener('click', async () => {
    if (!state.currentScanId) return;
    if (!confirm('确定要删除当前这份历史健检报告吗？')) return;
    await deleteScanRecord(state.currentScanId);
    state.scans = await listScans();
    if (state.scans.length > 0) {
      await selectScan(state.scans[0].id);
    } else {
      state.currentScanId = null;
      state.currentScan = null;
      state.articles = [];
      $('#newScanPanel').classList.remove('hidden');
    }
    showToast('已删除报告');
  });

  $('#exportCsvBtn')?.addEventListener('click', exportCurrentScanCsv);

  $('#toggleAllQuestionsBtn')?.addEventListener('click', () => {
    state.showAllQuestions = !state.showAllQuestions;
    $('#allQuestionsPanel').classList.toggle('hidden', !state.showAllQuestions);
    $('#toggleAllQuestionsBtn').textContent = state.showAllQuestions ? '收起全部 10 题' : '展开全部 10 题得分';
  });

  $('#kpiFixCard')?.addEventListener('click', () => {
    state.filterLight = 'fix_first';
    $$('.filter-pills .pill').forEach(p => p.classList.toggle('active', p.dataset.light === 'fix_first'));
    renderArticlesTable();
    $('#articlesSection')?.scrollIntoView({ behavior: 'smooth' });
  });

  $$('[data-filter-light]').forEach(btn => {
    btn.addEventListener('click', () => {
      const fl = btn.dataset.filterLight;
      state.filterLight = fl;
      $$('.filter-pills .pill').forEach(p => p.classList.toggle('active', p.dataset.light === fl));
      renderArticlesTable();
      $('#articlesSection')?.scrollIntoView({ behavior: 'smooth' });
    });
  });

  $$('.filter-pills .pill').forEach(pill => {
    pill.addEventListener('click', () => {
      state.filterLight = pill.dataset.light;
      state.page = 1;
      $$('.filter-pills .pill').forEach(p => p.classList.toggle('active', p === pill));
      renderArticlesTable();
    });
  });

  $('#clearSpecialFilterBtn')?.addEventListener('click', () => setSpecialFilter(null));
  $('#articleSearchInput')?.addEventListener('input', (e) => {
    state.searchQuery = e.target.value.trim();
    state.page = 1;
    renderArticlesTable();
  });
  $('#articleSortSelect')?.addEventListener('change', (e) => {
    state.sortBy = e.target.value;
    state.page = 1;
    renderArticlesTable();
  });

  // 抽屉操作栏
  const closeDrawer = () => {
    $('#drawerBackdrop').classList.add('hidden');
    $('#articleDrawer').classList.add('hidden');
  };
  $('#closeDrawerBtn')?.addEventListener('click', closeDrawer);
  $('#drawerBackdrop')?.addEventListener('click', closeDrawer);

  $$('.drawer-sec-tab').forEach(tab => {
    tab.addEventListener('click', async () => {
      state.drawerTab = tab.dataset.dsec;
      $$('.drawer-sec-tab').forEach(b => b.classList.toggle('active', b === tab));
      if (state.activeDrawerArticleId) {
        const art = await getArticleRecord(state.activeDrawerArticleId);
        if (art) renderDrawerContent(art);
      }
    });
  });

  $('#sendToWriterBtn')?.addEventListener('click', sendCurrentArticleToWriter);

  $('#genRewriteBtn')?.addEventListener('click', async () => {
    if (!state.activeDrawerArticleId) return;
    const cfg = getPortalGlobalLlmConfig();
    if (!cfg.apiKey) {
      showToast('请先在顶部配置主站大模型 API Key');
      if (typeof window.openGlobalApiModal === 'function') window.openGlobalApiModal();
      return;
    }
    const art = await getArticleRecord(state.activeDrawerArticleId);
    if (!art || !art.body_text) {
      showToast('当前文章无可用正文');
      return;
    }
    const btn = $('#genRewriteBtn');
    btn.disabled = true;
    btn.textContent = '⏳ 正在生成原语种改写稿...';
    try {
      const plan = await generateNativeRewritePlan({
        title: art.title,
        url: art.url,
        metaDescription: art.meta_description,
        bodyText: art.body_text,
        questionScores: art.question_scores,
        citabilityDetail: art.citability_detail
      });
      const updated = await saveArticleRecord({ ...art, rewrite_plan: plan });
      const idx = state.articles.findIndex(x => x.id === updated.id);
      if (idx !== -1) state.articles[idx] = updated;
      state.drawerTab = 'editorial';
      $$('.drawer-sec-tab').forEach(b => b.classList.toggle('active', b.dataset.dsec === 'editorial'));
      renderDrawerContent(updated);
      showToast('✨ 已生成原语种改写方案（含 [TODO] 待核实占位）');
    } catch (err) {
      showToast(`生成改写稿失败：${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = '✨ 生成原语种改写稿';
    }
  });

  $('#copyPromptBtn')?.addEventListener('click', async (e) => {
    if (!state.activeDrawerArticleId) return;
    const art = await getArticleRecord(state.activeDrawerArticleId);
    if (!art) return;
    const weakLines = (art.question_scores || []).filter(q => q.score <= 6).map(q => `- ${q.title} (${q.score}/10)：${q.reason}`).join('\n');
    const unvLines = (art.unverified_claims || []).map(c => `- 待核实断言：「${c.excerpt}」`).join('\n');
    const promptTxt = `请保持原文语种改写优化以下文章（严禁编造无出处统计数字，需真实测试数据处标 [TODO]）：\n标题：${art.title}\nURL：${art.url}\n\n【主要短板】\n${weakLines || '强化章节首句 Answer-First 结论'}\n\n【待人工核实数据】\n${unvLines || '无'}`;
    await copyTextWithFeedback(promptTxt, e.currentTarget, '✅ 复制成功！已复制改稿指令 Prompt');
  });

  // 按项导出诊断报告弹窗事件
  $('#openExportModalBtn')?.addEventListener('click', () => openExportReportModal('all'));
  $('#closeExportModalBtn')?.addEventListener('click', () => $('#exportReportModal')?.classList.add('hidden'));
  $('#exportReportModal')?.addEventListener('click', (e) => {
    if (e.target.id === 'exportReportModal') $('#exportReportModal').classList.add('hidden');
  });
  $$('.export-preset-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (!state.activeDrawerArticleId) return;
      const art = await getArticleRecord(state.activeDrawerArticleId);
      if (!art) return;
      applyExportPreset(btn.dataset.preset || 'all', getExportModulesForArticle(art));
    });
  });
  $('#doExportWordBtn')?.addEventListener('click', () => executeArticleExport('word'));
  $('#doExportPdfBtn')?.addEventListener('click', () => executeArticleExport('pdf'));
  $('#doExportMdBtn')?.addEventListener('click', () => executeArticleExport('md'));

  $('#recheckArticleBtn')?.addEventListener('click', async () => {
    if (!state.activeDrawerArticleId) return;
    const art = await getArticleRecord(state.activeDrawerArticleId);
    if (!art) return;
    const cfg = getPortalGlobalLlmConfig();
    const useAi = Boolean(cfg.apiKey);
    const btn = $('#recheckArticleBtn');
    btn.disabled = true;
    btn.textContent = '⏳ 重检中...';
    try {
      let updated;
      if (/^https?:\/\//i.test(art.url || '')) {
        const r = await fetch('/api/health-check/fetch-page', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: art.url, target_lang: 'all' })
        });
        const fetchRes = await r.json();
        updated = await analyzeSingleItem({
          scanId: art.scan_id,
          url: fetchRes.final_url || art.url,
          rawContent: fetchRes.raw_html || '',
          sourceFormat: 'html',
          statusCode: fetchRes.status_code || 0,
          fetchStatus: fetchRes.ok ? 'ok' : 'error',
          fetchError: fetchRes.fetch_error || '',
          responseHeaders: fetchRes.response_headers || {},
          strictH1: true,
          useAi,
          gscUrlSet: getSyncedGscUrlSet(),
          existingId: art.id,
          prevScore: art.total_score
        });
      } else {
        // Re-read latest writer draft if linked, otherwise re-evaluate stored body_text
        let latestTitle = art.title || '';
        let latestMetaDesc = art.meta_description || '';
        let latestBody = stripDiagnosticMemoHeader(art.body_text || '');
        if (art.writer_article_id) {
          try {
            const wList = JSON.parse(localStorage.getItem('seo_writer_articles') || '[]');
            const wFound = Array.isArray(wList) ? wList.find(x => x.id === art.writer_article_id) : null;
            if (wFound) {
              latestTitle = wFound.title || latestTitle;
              latestMetaDesc = wFound.metaDescription || latestMetaDesc;
              latestBody = stripDiagnosticMemoHeader(wFound.content || latestBody);
            }
          } catch {}
        }
        const today = new Date().toISOString().slice(0, 10);
        const fullMd = [
          '---',
          `title: "${String(latestTitle).replace(/"/g, '\\"')}"`,
          `description: "${String(latestMetaDesc).replace(/"/g, '\\"')}"`,
          `author: "写作台草稿"`,
          `lastmod: "${today}"`,
          '---',
          '',
          latestBody
        ].join('\n');
        const rechecked = await analyzeSingleItem({
          scanId: art.scan_id,
          url: art.url,
          rawContent: fullMd,
          sourceFormat: 'markdown',
          statusCode: 200,
          fetchStatus: 'ok',
          strictH1: true,
          useAi,
          gscUrlSet: getSyncedGscUrlSet(),
          existingId: art.id,
          prevScore: art.total_score
        });
        updated = await saveArticleRecord({
          ...rechecked,
          title: latestTitle,
          meta_description: latestMetaDesc,
          body_text: latestBody,
          writer_article_id: art.writer_article_id || null
        });
      }
      const idx = state.articles.findIndex(x => x.id === updated.id);
      if (idx !== -1) state.articles[idx] = updated;
      if (art.writer_article_id) {
        syncHealthResultBackToWriter(art.writer_article_id, updated);
      }
      renderDashboard();
      renderDrawerContent(updated);
      showToast('🔄 单篇重新检测已完成');
    } catch (err) {
      showToast(`重检失败：${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = '🔄 重新检测本篇';
    }
  });
}

async function init() {
  bindEvents();
  state.scans = await seedDemoScanIfEmpty();
  const handledFromWriter = await consumePendingWriterCheck();
  if (handledFromWriter) return;
  if (state.scans.length > 0) {
    await selectScan(state.scans[0].id);
  } else {
    $('#newScanPanel').classList.remove('hidden');
  }

  // 支持从 /gsc-boost/ 等模块通过 ?check_url=xxx&check_kw=yyy 跳转预填待检 URL 与目标词
  const urlParams = new URLSearchParams(window.location.search);
  const checkUrl = urlParams.get('check_url');
  const checkKw = urlParams.get('check_kw');
  if (checkKw) state.pendingCheckKeyword = checkKw.trim();
  if (checkUrl && /^https?:\/\//i.test(checkUrl.trim())) {
    const cleanUrl = checkUrl.trim();
    $('#newScanPanel')?.classList.remove('hidden');
    state.activeTab = 'urls';
    $$('.tab-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.tab === 'urls'));
    $$('.tab-pane').forEach(pane => pane.classList.toggle('active', pane.id === 'tab-urls'));
    const input = $('#manualUrlsInput');
    if (input) {
      input.value = cleanUrl;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const countEl = $('#manualUrlCount');
    if (countEl) countEl.textContent = '1';
    try {
      window.history.replaceState({}, '', window.location.pathname);
    } catch {}
    showToast('已自动填入来自「流量提权」的目标 URL，点击下方“开始执行健检”即可诊断');
  }
}

init();
