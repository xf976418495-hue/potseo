/**
 * SEO 倒推测算台（询盘/订单倒推布局）— 前端交互控制器
 * 打通本地多方案持久化、智能写作台词库直读、线上 Sitemap 抓取、AI 语义校准与一键建稿/健检联动
 */

import {
  DEF,
  TIER_PRESETS,
  LAYERS,
  LNAME,
  COLN,
  toNum,
  fmt,
  pathOf,
  urlIntent,
  loadKwCsv,
  loadGscCsv,
  loadSitemapText,
  splitSyncedWorkspaceKeywords,
  compute,
  buildPageList,
  toSpecJson,
  toMarkdownReport
} from './engine.js';
import { buildDemoRows, SPEC_BENCHMARKS, KNOWN_LIMITATIONS } from './demo-data.js';
import { listProjects, getProject, saveProject, deleteProject } from './db.js';
import { classifyUnmatchedKeywordsWithAi, getPortalGlobalLlmConfig } from './llm.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

const LT = {
  g: ['g', '绿灯 · 通过'],
  y: ['y', '黄灯 · 有条件'],
  r: ['r', '红灯 · 受阻'],
  n: ['', '灰灯 · 未校验']
};

const STN = {
  good: ['s-good', '已布局·良好'],
  quick: ['s-quick', '快赢池 (4–20名)'],
  fix: ['s-fix', '修复池 (低CTR)'],
  mis: ['s-mis', '错配 (P0 急建)'],
  weak: ['s-weak', '已布局·弱'],
  none: ['s-none', '未布局']
};

const INPUT_IDS = [
  'domain', 'brands',
  'tMql', 'bRev', 'dealValue', 'closeRate', 'curB',
  'rev', 'aov', 'rep', 'bd', 'curC',
  'site', 'T', 'cap',
  'cost', 'bench', 'margin', 'rpc',
  'days', 'unmatched',
  'cv1', 'cv2', 'cv3', 'up1', 'up2', 'up3',
  'M', 'kpp', 'maturityTarget', 'minPagesL3',
  'mqlr', 'zvu',
  'sb1', 'sb2', 'sb3', 'idx', 'seasonIndex', 'aovUplift', 'cvrUplift', 'recoAsL1',
  'mv1', 'mv2', 'mv3', 'ms1', 'ms2', 'ms3', 'mc1', 'mc2', 'mc3'
];

const S = {
  projects: [],
  currentProjectId: null,
  line: 'B',
  goalMode: 'mql',
  activeTier: 'default',
  kw: [],
  gsc: [],
  urls: [],
  aiOverrides: {},
  demo: true,
  demoBannerText: '',
  filterLayer: '',
  filterStatus: '',
  filterSearch: '',
  p: {}
};

let R = null;

function showToast(msg) {
  const box = $('toastBox');
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'sp-toast';
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

/* ==================== 表单参数同步 ==================== */

function applyParamsToForm(line, p = {}) {
  const d = { ...DEF[line], ...p };
  $('domain').value = d.domain || '';
  $('brands').value = d.brands || '';
  $('site').value = d.site || 'normal';
  $('T').value = d.T;
  $('cap').value = d.cap;
  $('cost').value = d.cost;
  $('bench').value = d.bench;
  $('days').value = d.days || 90;
  $('unmatched').value = d.unmatched || 'L1';

  const cv = d.cv || DEF[line].cv;
  const up = d.up || DEF[line].up;
  $('cv1').value = cv[0];
  $('cv2').value = cv[1];
  $('cv3').value = cv[2];
  $('up1').value = up[0];
  $('up2').value = up[1];
  $('up3').value = up[2];

  $('M').value = d.M;
  $('kpp').value = d.kpp;
  $('maturityTarget').value = String(d.maturityTarget || 1);
  $('minPagesL3').value = d.minPagesL3 || 0;

  const mv = d.manualV || [0, 0, 0];
  const ms = d.manualStockUV || [0, 0, 0];
  const mc = d.manualClusters || [0, 0, 0];
  $('mv1').value = mv[0] || '';
  $('mv2').value = mv[1] || '';
  $('mv3').value = mv[2] || '';
  $('ms1').value = ms[0] || '';
  $('ms2').value = ms[1] || '';
  $('ms3').value = ms[2] || '';
  $('mc1').value = mc[0] || '';
  $('mc2').value = mc[1] || '';
  $('mc3').value = mc[2] || '';

  if (line === 'B') {
    S.goalMode = d.goalMode || 'mql';
    syncGoalModeButtons();
    $('tMql').value = d.tMql;
    $('bRev').value = d.bRev ?? DEF.B.bRev;
    $('dealValue').value = d.dealValue ?? DEF.B.dealValue;
    $('closeRate').value = d.closeRate ?? DEF.B.closeRate;
    $('curB').value = d.curB;
    $('mqlr').value = d.mqlr;
    $('zvu').value = d.zvu;
  } else {
    $('rev').value = d.rev;
    $('aov').value = d.aov;
    $('rep').value = d.rep;
    $('bd').value = d.bd;
    $('curC').value = d.curC;
    $('margin').value = d.margin;
    $('rpc').value = d.rpc;
    const sb = d.sb || DEF.C.sb;
    $('sb1').value = sb[0];
    $('sb2').value = sb[1];
    $('sb3').value = sb[2];
    $('idx').value = d.idx;
    $('seasonIndex').value = d.seasonIndex ?? 1.0;
    $('aovUplift').value = d.aovUplift ?? 0;
    $('cvrUplift').value = d.cvrUplift ?? 0;
    $('recoAsL1').checked = d.recoAsL1 !== false;
  }
}

function readParamsFromForm() {
  const g = (id) => toNum($(id)?.value);
  return {
    domain: $('domain').value.trim(),
    brands: $('brands').value.trim(),
    site: $('site').value || 'normal',
    unmatched: $('unmatched').value || 'L1',
    days: g('days') || 90,
    goalMode: S.goalMode,
    tMql: g('tMql'),
    bRev: g('bRev'),
    dealValue: g('dealValue') || 1,
    closeRate: g('closeRate') || 1,
    curB: g('curB'),
    rev: g('rev'),
    aov: g('aov') || 1,
    rep: g('rep'),
    bd: g('bd'),
    curC: g('curC'),
    T: Math.max(1, g('T') || 1),
    cap: Math.max(1, g('cap') || 1),
    cost: g('cost'),
    bench: g('bench'),
    margin: g('margin'),
    rpc: g('rpc'),
    cv: [g('cv1') || 0.01, g('cv2') || 0.01, g('cv3') || 0.01],
    up: [Math.max(1, g('up1') || 1), Math.max(1, g('up2') || 1), Math.max(1, g('up3') || 1)],
    M: Math.max(1, g('M') || 1),
    kpp: Math.max(1, g('kpp') || 8),
    maturityTarget: parseFloat($('maturityTarget').value) || 1.0,
    minPagesL3: Math.max(0, Math.round(g('minPagesL3'))),
    mqlr: g('mqlr') || 55,
    zvu: g('zvu') || 1.0,
    sb: [g('sb1'), g('sb2'), g('sb3')],
    idx: g('idx') || 80,
    seasonIndex: g('seasonIndex') || 1.0,
    aovUplift: g('aovUplift') || 0,
    cvrUplift: g('cvrUplift') || 0,
    recoAsL1: $('recoAsL1').checked,
    manualV: [g('mv1'), g('mv2'), g('mv3')],
    manualStockUV: [g('ms1'), g('ms2'), g('ms3')],
    manualClusters: [g('mc1'), g('mc2'), g('mc3')]
  };
}

function setLineUI(line) {
  S.line = line;
  $('lineB').setAttribute('aria-pressed', String(line === 'B'));
  $('lineC').setAttribute('aria-pressed', String(line === 'C'));
  $('goalB').classList.toggle('hidden', line !== 'B');
  $('goalC').classList.toggle('hidden', line !== 'C');
  $('advB').classList.toggle('hidden', line !== 'B');
  $('advC').classList.toggle('hidden', line !== 'C');
  $('costC').classList.toggle('hidden', line !== 'C');
  $('benchLbl').textContent = line === 'B' ? 'SEM 每 MQL 成本' : '投流每单 CPA 成本';
  $('Tlbl').textContent = line === 'B' ? '目标月份（第几个月）' : '旺季月份（第几个月）';
  renderTierPills();
}

function syncGoalModeButtons() {
  const isRev = S.goalMode === 'rev';
  $('modeMqlBtn').setAttribute('aria-pressed', String(!isRev));
  $('modeRevBtn').setAttribute('aria-pressed', String(isRev));
  $('bMqlBox').classList.toggle('hidden', isRev);
  $('bRevBox').classList.toggle('hidden', !isRev);
}

function renderTierPills() {
  const box = $('tierPills');
  const presets = TIER_PRESETS[S.line] || TIER_PRESETS.B;
  box.innerHTML = Object.entries(presets).map(([key, item]) => `
    <button type="button" class="sp-pill-btn ${S.activeTier === key ? 'active' : ''}" data-tier="${key}">
      ${esc(item.label)}
    </button>
  `).join('');

  box.querySelectorAll('.sp-pill-btn').forEach(btn => {
    btn.onclick = () => {
      const k = btn.dataset.tier;
      const cfg = presets[k];
      if (!cfg) return;
      S.activeTier = k;
      $('site').value = cfg.site;
      $('cv1').value = cfg.cv1;
      $('up1').value = cfg.up1;
      if (S.line === 'C' && cfg.sb1 != null) $('sb1').value = cfg.sb1;
      renderTierPills();
      render();
      showToast(`已切换至「${cfg.label}」核心参数假设`);
    };
  });
}

function updateDataStatusBadges() {
  $('clearKwBtn').classList.toggle('hidden', S.kw.length === 0);
  $('clearGscBtn').classList.toggle('hidden', S.gsc.length === 0);
  $('clearMapBtn').classList.toggle('hidden', S.urls.length === 0);
}

/* ==================== 预设与演示载入 ==================== */

function loadDemoPreset(line = 'B') {
  const demo = buildDemoRows(line);
  S.demo = true;
  S.demoBannerText = '当前展示虚构示例网站与词库，仅用于演示倒推逻辑，不代表任何真实网站。上传你自己的词库、GSC 和 Sitemap 后将自动替换。';
  S.kw = demo.kw;
  S.gsc = demo.gsc;
  S.urls = demo.urls;
  S.aiOverrides = {};
  S.activeTier = 'default';
  setLineUI(line);
  applyParamsToForm(line, {
    domain: demo.domain,
    brands: demo.brands,
    ...demo.goalOverrides
  });
  $('sKw').innerHTML = `<span class="sp-status-ok">演示词库：${demo.kw.length} 个词（虚构）</span>`;
  $('sGsc').innerHTML = `<span class="sp-status-ok">演示 GSC：${demo.gsc.length} 条记录（虚构）</span>`;
  $('sMap').innerHTML = `<span class="sp-status-ok">演示 Sitemap：${demo.urls.length} 个 URL（虚构）</span>`;
  $('manualSummaryBox').open = false;
  updateDataStatusBadges();
  render();
}

function loadSpecBenchmark(line = 'B') {
  const spec = SPEC_BENCHMARKS[line];
  S.demo = true;
  S.demoBannerText = `当前载入「${spec.name}」参数，使用手填汇总搜索量与候选簇数，可直接核验算法规格书第 ${line === 'B' ? '3.5' : '4.5'} 节的全部中间量与闸门结论。`;
  S.kw = [];
  S.gsc = [];
  S.urls = [];
  S.aiOverrides = {};
  S.activeTier = 'default';
  setLineUI(line);
  applyParamsToForm(line, { domain: spec.domain, brands: spec.brands, ...spec.p });
  $('sKw').textContent = '未上传明细（当前使用下方手填汇总搜索量）';
  $('sGsc').textContent = '未上传明细（存量 UV 按手填汇总计）';
  $('sMap').textContent = '';
  $('manualSummaryBox').open = true;
  updateDataStatusBadges();
  render();
}

function clearAllData(reRender = true) {
  S.demo = false;
  S.demoBannerText = '';
  S.kw = [];
  S.gsc = [];
  S.urls = [];
  S.aiOverrides = {};
  $('sKw').textContent = '';
  $('sGsc').textContent = '';
  $('sMap').textContent = '';
  $('fKw').value = '';
  $('fGsc').value = '';
  $('fMap').value = '';
  ['mv1', 'mv2', 'mv3', 'ms1', 'ms2', 'ms3', 'mc1', 'mc2', 'mc3'].forEach(id => { $(id).value = ''; });
  updateDataStatusBadges();
  if (reRender) render();
}

/* ==================== 右侧主报告渲染 ==================== */

function render() {
  S.p = readParamsFromForm();
  R = compute(S);
  const r = R;
  const P = r.p;
  const ln = LNAME[r.line];

  $('demoBar').classList.toggle('hidden', !S.demo);
  if (S.demo && S.demoBannerText) {
    $('demoBarText').textContent = S.demoBannerText;
  }

  // AI 校准按钮状态
  if (r.hasClusterData && r.unmatchedKwCount > 0) {
    $('aiClassifyBox').classList.remove('hidden');
    $('aiClassifyHint').textContent = `当前有 ${r.unmatchedKwCount} 个非品牌词未命中规则词典，默认归入 ${P.unmatched}；可按需调用全局 AI 语义细分。`;
  } else {
    $('aiClassifyBox').classList.add('hidden');
  }

  const candCounts = LAYERS.map(l => (r.hasClusterData ? r.L[l].cand.length : r.L[l].manualCandCount));
  const gn = ['闸门一 · 市场天花板', '闸门二 · 内容供给', '闸门三 · 时间与产能', '闸门四 · 经济性'];

  const gtxt = [
    r.hasKw
      ? `${ln.L1}最多吃下 ${fmt(r.QC[0])} 个${r.unit}（占缺口 ${fmt(r.gap ? (r.QC[0] / r.gap) * 100 : 0)}%）；三层合计上限 ${fmt(r.QC[0] + r.QC[1] + r.QC[2])}。${r.unmet > 0 ? `溢出 ${fmt(r.unmet)} 个需其他渠道补位。` : '搜索需求总量够吃。'}`
      : '尚未上传词库或填写汇总搜索量，当前按 60% / 30% / 10% 降级比例分配缺口，市场天花板未校验。',
    r.hasClusterData
      ? `三层需新增 ${r.plan.map(p => fmt(p.need)).join(' / ')} UV；未布局+错配词簇（${candCounts.join(' / ')} 个）可获 ${r.plan.map(p => fmt(p.candAch)).join(' / ')} UV。${r.shortPagesTot > 0 ? `词簇不足，另差约 ${r.shortPagesTot} 页当量需扩充词库。` : ''}`
      : r.lights[1] !== 'n'
        ? `需新建 ${r.pnew.join(' / ')} 页，可用候选簇 ${candCounts.join(' / ')} 个，最大占用比 ${(Math.max(...r.ratio) * 100).toFixed(0)}%。`
        : `未提供词簇明细，按单页成熟均值（${P.up.join(' / ')} UV）估算需 ${r.pnew.join(' / ')} 页。`,
    r.pTot === 0
      ? '无需新建页面，仅靠现有与存量优化即可满足。'
      : r.avail <= 0
        ? `目标第 ${P.T} 月 ≤ 有效爬坡期 ${r.effM.toFixed(1)} 个月，时间窗口不足；按月产 ${P.cap} 页最早第 ${r.tAch} 个月达成。`
        : `需在第 ${fmt(r.avail)} 个月前上线 ${r.pTot} 页，要求月产 ${r.rReq} 页（当前产能 ${P.cap} 页/月）；按现有产能第 ${r.tAch} 个月达成。`,
    r.unitCost != null ? r.g4txt : '未填写 SEO 月投入或对比渠道获客成本，暂不判定经济性。'
  ];

  const grule = [
    '绿：L1 独自覆盖缺口；黄：L1+L2 覆盖，或三层覆盖且 L3 ≤25%；红：需求不足或过度依赖 L3',
    r.hasClusterData
      ? '绿：所需新增 UV ÷ 候选簇可获 UV ≤ 0.8；黄：0.8–1.0；红：> 1.0（需扩词，忌硬凑薄页）'
      : '绿：新建页 ÷ 可用候选簇 ≤ 0.8；黄：0.8–1.0；红：> 1.0',
    '绿：所需月产能 ≤ 现有产能；黄：1.0–1.5 倍产能；红：> 1.5 倍或目标月 ≤ 爬坡期',
    r.line === 'B'
      ? '绿：SEO 单 MQL 成本 ≤ SEM 0.7 倍；黄：0.7–1.0 倍；红：高于 SEM'
      : '绿：SEO 单均成本 ≤ 投流 0.7 倍且 ≤ 毛利上限；黄：≤ 1.0 倍且 ≤ 毛利'
  ];

  const vword = r.worst === 'g'
    ? '可行'
    : r.worst === 'y'
      ? '有条件可行'
      : r.worst === 'r'
        ? '当前目标受阻'
        : '待补全数据';

  const uncheckedNote = r.uncheckedCount > 0 ? `（另有 ${r.uncheckedCount} 道闸门因缺数据未校验）` : '';
  const vwhy = r.worst === 'g'
    ? `已校验闸门全部绿灯通过${uncheckedNote}。`
    : r.worst === 'n'
      ? '请上传关键词库 CSV 或在左侧填写汇总搜索量以完成天花板与供给校验。'
      : `核心卡在：${r.why.join('、')}${uncheckedNote}。`;

  const fillChannelText = r.unmet > 0
    ? `，溢出差额 ${fmt(r.unmet)} 个${r.unit}/月交由${r.line === 'B' ? ' SEM 竞价、领英开发、行业展会' : '付费投流、达人种草、私域复购'}补足`
    : (r.lights[2] === 'r' ? `；前 ${P.T} 个月爬坡期缺口建议用${r.line === 'B' ? ' SEM 竞价' : '付费投流'}过渡` : '');

  let h = `
    <!-- 1. 首屏总判定 + 四道闸门 -->
    <section class="sp-verdict-grid">
      <div class="sp-vbox">
        <div>
          <div class="sp-vlight">
            <span class="sp-dot ${LT[r.worst][0]}"></span>
            <span class="sp-vbig">${vword}</span>
          </div>
          <p class="sp-vwhy">
            ${esc(vwhy)}
            SEO 可稳定承担缺口的 <b>${fmt(r.seoShare * 100)}%</b>（${fmt(r.gap - r.unmet)} ${r.unit}/月）${esc(fillChannelText)}。
          </p>
        </div>
        <div class="sp-kpis">
          <div class="sp-kpi">
            <b>${fmt(r.gap)}</b>
            <span>SEO 需新增${r.unit}/月</span>
          </div>
          <div class="sp-kpi">
            <b>${r.pTot}${r.shortPagesTot > 0 ? ` <small style="font-size:13px;color:var(--sp-fail-text)">(+缺${r.shortPagesTot})</small>` : ''}</b>
            <span>需新建承接页面</span>
          </div>
          <div class="sp-kpi">
            <b>${fmt(r.kwNeed.reduce((a, b) => a + b, 0))}</b>
            <span>需布局关键词${r.hasClusterData ? '（真实词簇）' : `（按每页 ${P.kpp} 词估）`}</span>
          </div>
          <div class="sp-kpi">
            <b>${r.pTot === 0 ? '即时' : isFinite(r.tAch) ? `第 ${r.tAch} 月` : '—'}</b>
            <span>按现有产能（${P.cap}页/月）达成</span>
          </div>
        </div>
      </div>

      <div class="sp-gates">
        ${r.lights.map((x, i) => `
          <div class="sp-gate">
            <div>
              <div class="sp-gate-h">
                <span class="sp-dot sp-dot-sm ${LT[x][0]}"></span>
                <span>${gn[i]} · ${LT[x][1]}</span>
              </div>
              <p>${esc(gtxt[i])}</p>
            </div>
            <div class="sp-rule">${esc(grule[i])}</div>
          </div>
        `).join('')}
      </div>
    </section>
  `;

  // 2. 瀑布流拆解
  const cols = ['var(--sp-l1-fill)', 'var(--sp-l2-fill)', 'var(--sp-l3-fill)'];
  const G = Math.max(r.gap, 1e-6);
  const mx = Math.max(G, ...r.QC, 1);

  h += `
    <section class="sp-section">
      <div class="sp-sec-head">
        <h2>第 1 步 · 缺口如何按意图瀑布流拆解</h2>
      </div>
      <p class="sp-lead">
        拆解链路：${esc(r.targetTxt)} → 总需求 <b>${fmt(r.total)}</b>，SEO 新增缺口 <b>${fmt(r.gap)}</b> 个${r.unit}/月。遵循“先吃满 L1 高转化词，剩余再依次溢出给 L2、L3”原则。
      </p>
      <div class="sp-card">
        <div class="sp-wf-bar">
          ${r.alloc.map((a, i) => a > 0 ? `<div style="width:${(a / G) * 100}%;background:${cols[i]}">${a / G > 0.07 ? `${LAYERS[i]} ${fmt(a)}` : ''}</div>` : '').join('')}
          ${r.unmet > 0 ? `<div style="width:${(r.unmet / G) * 100}%;background:var(--sp-mag-fill)">${r.unmet / G > 0.08 ? '溢出 ' + fmt(r.unmet) : ''}</div>` : ''}
        </div>
        <div class="sp-legend">
          ${LAYERS.map((l, i) => `<span><i style="background:${cols[i]}"></i>${ln[l]}：<b>${fmt(r.alloc[i])}</b> ${r.unit}</span>`).join('')}
          ${r.unmet > 0 ? `<span><i style="background:var(--sp-mag-fill)"></i>需其他渠道补位：<b>${fmt(r.unmet)}</b> ${r.unit}</span>` : ''}
        </div>

        ${LAYERS.map((l, i) => `
          <div class="sp-lrow">
            <span><span class="sp-tag ${l}">${l}</span> 分配 / 市场上限</span>
            <div class="sp-track">
              <div class="cap" style="width:${Math.min(100, (r.QC[i] / mx) * 100)}%;background:${cols[i]}"></div>
              <div class="use" style="width:${Math.min(100, (r.alloc[i] / mx) * 100)}%;background:${cols[i]}"></div>
            </div>
            <span class="v">${fmt(r.alloc[i])} / ${fmt(r.QC[i])} ${r.unit}</span>
          </div>
        `).join('')}

        <div class="sp-scroll" style="margin-top:14px;">
          <table class="sp-table">
            <thead>
              <tr>
                <th>意图层级</th>
                <th class="n">月总搜索量</th>
                <th class="n">可获流量上限</th>
                <th class="n">转化率</th>
                <th class="n">承担${r.unit}</th>
                <th class="n">所需月 UV</th>
                <th class="n">存量可补 UV</th>
                <th class="n">需新建页</th>
                <th class="n">需布局词</th>
              </tr>
            </thead>
            <tbody>
              ${LAYERS.map((l, i) => `
                <tr>
                  <td><span class="sp-tag ${l}">${esc(ln[l])}</span></td>
                  <td class="n">${fmt(r.L[l].V)}</td>
                  <td class="n">${fmt(r.TC[i])}</td>
                  <td class="n">${r.cvPct[i]}%</td>
                  <td class="n"><b>${fmt(r.alloc[i])}</b></td>
                  <td class="n">${fmt(r.UV[i])}</td>
                  <td class="n">${fmt(r.L[l].uvStock)}</td>
                  <td class="n"><b>${r.pnew[i]}</b></td>
                  <td class="n">${fmt(r.kwNeed[i])}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <small class="sp-hint" style="margin-top:10px;">
          公式口径：可获流量上限 = 月搜索量 × 综合获流系数 ${(r.cap * 100).toFixed(0)}%${r.line === 'B' ? ` × L1 零搜索量补偿 ${P.zvu}` : ` × 季节指数 ${P.seasonIndex} × (1 − SERP 被占比例)`}；
          新建页数 = ${r.hasClusterData ? '优先纳入全部错配簇（P0），再按未布局簇搜索量从高到低挑选直至覆盖「所需 UV − 存量可补 UV」' : `ceil((所需 UV − 存量可补 UV) ÷ 单页成熟均值 UV${r.line === 'C' ? ` ÷ 收录率 ${P.idx}%` : ''})`}。
        </small>
      </div>
    </section>
  `;

  // 3. 杠杆情景推演 & 敏感性龙卷风图（规格第 5 章）
  h += renderLeverageAndSensitivitySection(r);

  // 4. 词簇盘点（真实词簇模式下展示完整交互筛选表）
  if (r.hasClusterData) {
    const stKeys = ['good', 'quick', 'fix', 'weak', 'mis', 'none'];
    h += `
      <section class="sp-section">
        <div class="sp-sec-head">
          <h2>第 3 步 · 现有布局盘点（共 ${r.clusters.length} 个非品牌意图簇）</h2>
        </div>
        <p class="sp-lead">
          聚类规则：剥离价格/厂家/对比等意图修饰词后核心词根相同且属同一意图层即聚为一簇。
          ${r.hasGsc ? '布局状态已根据 GSC 展示、加权排名与实际承接 URL 自动交叉判定。' : '<b>当前未上传 GSC 数据</b>，所有词簇默认按“未布局”测算。'}
          ${r.brandKw.length ? ` 已自动剔除品牌词 ${r.brandKw.length} 个。` : ''}
        </p>

        <div class="sp-scroll">
          <table class="sp-table">
            <thead>
              <tr>
                <th>意图层级</th>
                ${stKeys.map(k => `<th class="n">${STN[k][1]}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
              ${LAYERS.map(l => `
                <tr>
                  <td><span class="sp-tag ${l}">${esc(ln[l])}</span></td>
                  ${stKeys.map(k => `<td class="n">${r.L[l].cs.filter(c => c.status === k).length}</td>`).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <div class="sp-filters">
          <select id="fLayerSel" class="sp-select" aria-label="按意图层筛选">
            <option value="">全部意图层</option>
            ${LAYERS.map(l => `<option value="${l}" ${S.filterLayer === l ? 'selected' : ''}>${esc(ln[l])}</option>`).join('')}
          </select>
          <select id="fStatusSel" class="sp-select" aria-label="按布局状态筛选">
            <option value="">全部状态</option>
            ${stKeys.map(k => `<option value="${k}" ${S.filterStatus === k ? 'selected' : ''}>${STN[k][1]}</option>`).join('')}
          </select>
          <input id="fSearchInp" class="sp-input" type="search" placeholder="搜索主词、长尾词或承接 URL..." value="${esc(S.filterSearch)}" />
        </div>

        <div class="sp-scroll">
          <table class="sp-table" id="clTbl">
            <thead>
              <tr>
                <th>意图词簇（主词 + 聚合词）</th>
                <th>意图</th>
                <th>诊断状态</th>
                <th class="n">簇月搜索量</th>
                <th class="n">GSC 月展示</th>
                <th class="n">平均排名</th>
                <th>现有承接页</th>
                <th>判定依据</th>
              </tr>
            </thead>
            <tbody></tbody>
          </table>
        </div>
      </section>
    `;
  }

  // 5. 需要新建的页面架构树（含一键送入写作台建稿）
  const pageList = buildPageList(r);
  h += `
    <section class="sp-section">
      <div class="sp-sec-head">
        <h2>第 4 步 · 需要新建的页面架构蓝图（${r.pTot} 页）</h2>
        ${pageList.length > 0 ? `
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button id="batchSendTopPagesBtn" type="button" class="sp-btn sp-btn-primary">
              ✍️ 批量将前 ${Math.min(10, pageList.length)} 个高优页面加入写作台草稿箱
            </button>
          </div>
        ` : ''}
      </div>
      <p class="sp-lead">
        一簇一页防内耗：“错配”词簇（P0：Google 已给曝光但落在首页或错误目录）全部优先立项；其余从“未布局”词簇按搜索量从高到低挑选直至填平流量缺口。点击单页右侧按钮可直接生成结构化简报送入写作台开写。
      </p>
      <div class="sp-tree" id="archTree">${renderArchHtml(r, pageList)}</div>
    </section>
  `;

  // 6. 存量页面优化清单 & 僵尸页
  const stock = r.clusters
    .filter(c => c.status === 'quick' || c.status === 'fix')
    .sort((a, b) => b.dUV - a.dUV);

  h += `
    <section class="sp-section">
      <div class="sp-sec-head">
        <h2>第 5 步 · 存量页面快赢优化与僵尸页清理</h2>
        ${r.hasGsc ? `<a href="/gsc-boost/" class="sp-btn sp-btn-xs">前往 GSC 流量提权器深度诊断 →</a>` : ''}
      </div>
      <p class="sp-lead">
        ${r.hasGsc
          ? `快赢池（4–20名）与修复池（前3名低CTR）合计可填补约 <b>${fmt(stock.reduce((s, c) => s + c.dUV, 0))} UV/月</b>，爬坡仅需约 2 个月，建议排在新建页之前优先执行。`
          : '上传 GSC CSV 或点击顶部「同步写作台词库」后，系统将自动识别可快速提权的存量老页。'}
      </p>

      ${stock.length ? `
        <div class="sp-scroll">
          <table class="sp-table">
            <thead>
              <tr>
                <th>现有页面路径</th>
                <th>核心词簇</th>
                <th>诊断池</th>
                <th class="n">月展示</th>
                <th class="n">排名</th>
                <th class="n">当前 CTR</th>
                <th class="n">预估可补 UV/月</th>
                <th>建议动作 & 协同</th>
              </tr>
            </thead>
            <tbody>
              ${stock.map((c, idx) => `
                <tr>
                  <td class="sp-url">${esc(pathOf(c.page) || '—')}</td>
                  <td><b>${esc(c.head)}</b></td>
                  <td><span class="sp-st ${STN[c.status][0]}">${STN[c.status][1]}</span></td>
                  <td class="n">${fmt(c.imprM)}</td>
                  <td class="n">${c.pos.toFixed(1)}</td>
                  <td class="n">${(c.ctr * 100).toFixed(1)}%</td>
                  <td class="n"><b style="color:var(--sp-pass-text)">+${fmt(c.dUV)}</b></td>
                  <td>
                    <div style="font-size:12px;margin-bottom:5px;">
                      ${c.status === 'quick' ? '补充参数/案例深度与高权重页内链，推进前 3' : '重写 Title/Meta 强化差异化卖点，优化首屏留资'}
                    </div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      <button type="button" class="sp-btn sp-btn-xs js-stock-writer" data-idx="${idx}">✍️ 写作台改稿</button>
                      ${c.page ? `<button type="button" class="sp-btn sp-btn-xs js-stock-health" data-url="${esc(c.page)}" data-kw="${esc(c.head)}">🛡️ 全站健检</button>` : ''}
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : ''}

      ${r.zombies.length ? `
        <div class="sp-card" style="margin-top:12px;">
          <b style="color:var(--sp-warn-text);font-size:13.5px;">🟠 僵尸页预警（Sitemap 中存在，但 GSC 展示 &lt; 10）：共 ${r.zombies.length} 个</b>
          <p class="sp-hint" style="margin-top:6px;">
            ${r.zombies.slice(0, 35).map(u => `<code>${esc(pathOf(u))}</code>`).join(' 、 ')}${r.zombies.length > 35 ? ` 等共 ${r.zombies.length} 个页面` : ''}。
            建议：核心产品/品类页重做内容深度与内链；过时新闻或空壳标签页建议 301 合并或下线，避免稀释整站抓取预算。
          </p>
        </div>
      ` : ''}

      ${S.urls.length ? `<small class="sp-hint" style="margin-top:8px;">当前 Sitemap 共盘点 ${S.urls.length} 个 URL：${sitemapMixText()}。</small>` : ''}
    </section>
  `;

  // 7. 月度上线排期
  h += `
    <section class="sp-section">
      <div class="sp-sec-head">
        <h2>第 6 步 · 月度发布与爬坡排期表</h2>
      </div>
      <p class="sp-lead">
        前 2 个月优先完成存量快赢与修复；新建页按 <b>P0（错配）→ P1（L1）→ P2（L2）→ P3（L3）</b> 排入每月 ${P.cap} 页产能。
        高亮框为<b>最晚上线截止月（第 ${Math.max(0, Math.floor(r.avail))} 月）</b>，红框内发布的页面在目标月尚处于爬坡未成熟状态。
      </p>
      <div class="sp-sched">${renderSchedHtml(r, pageList, stock)}</div>
    </section>
  `;

  // 8. 数据依据与已知局限
  h += `
    <section class="sp-section">
      <div class="sp-sec-head">
        <h2>数据溯源、模型假设与已知局限</h2>
      </div>
      <div class="sp-scroll">
        <table class="sp-table">
          <thead>
            <tr>
              <th>参数 / 数据项</th>
              <th>当前取值</th>
              <th>数据来源与说明</th>
            </tr>
          </thead>
          <tbody>
            ${buildAssumpRows(r).map(a => `
              <tr>
                <td><b>${esc(a[0])}</b></td>
                <td>${esc(a[1])}</td>
                <td style="color:var(--ui-muted);font-size:12px;">${esc(a[2])}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div class="sp-card" style="margin-top:12px;">
        <b style="color:var(--ui-title);font-size:13.5px;">模型边界与已知局限（提案汇报建议同步说明）</b>
        <ol class="sp-limits">
          ${KNOWN_LIMITATIONS.map(item => `<li>${esc(item)}</li>`).join('')}
        </ol>
      </div>
    </section>
  `;

  $('out').innerHTML = h;

  // 绑定动态生成区域的交互事件
  if (r.hasClusterData) {
    $('fLayerSel').onchange = (e) => { S.filterLayer = e.target.value; fillClusterTable(); };
    $('fStatusSel').onchange = (e) => { S.filterStatus = e.target.value; fillClusterTable(); };
    $('fSearchInp').oninput = (e) => { S.filterSearch = e.target.value; fillClusterTable(); };
    fillClusterTable();
  }

  bindDynamicReportActions(pageList, stock);
}

function renderLeverageAndSensitivitySection(r) {
  const scenarios = r.scenarios || [];
  const sens = (r.sensitivity || []).slice(0, 4);
  const maxSwing = Math.max(1, ...sens.map(x => Math.max(Math.abs(x.deltaMinus20), Math.abs(x.deltaPlus20))));

  return `
    <section class="sp-section">
      <div class="sp-sec-head">
        <h2>第 2 步 · 杠杆推演与参数敏感性（改哪个动作最省页面？）</h2>
      </div>
      <p class="sp-lead">
        硬堆页面往往最慢。下表自动推演 4 个高杠杆动作对新建页面数与红黄绿判定的改善幅度；右侧龙卷风图展示各核心参数波动 ±20% 时对建站总页数的影响排序。
      </p>

      <div class="sp-lev-grid">
        <div class="sp-scroll">
          <table class="sp-table">
            <thead>
              <tr>
                <th>高杠杆优化情景</th>
                <th class="n">新建页数</th>
                <th class="n">增减变化</th>
                <th class="n">可达成月</th>
                <th>总判定</th>
                <th class="n">操作</th>
              </tr>
            </thead>
            <tbody>
              ${scenarios.map((sc, idx) => {
                const deltaTxt = sc.deltaPages < 0
                  ? `<span style="color:var(--sp-pass-text);font-weight:700;">${sc.deltaPages} 页</span>`
                  : sc.deltaPages > 0
                    ? `<span style="color:var(--sp-fail-text);">+${sc.deltaPages} 页</span>`
                    : '不变';
                return `
                  <tr>
                    <td>
                      <b>${esc(sc.name)}</b>
                      <div class="sp-hint" style="margin-top:2px;">${esc(sc.desc)}</div>
                    </td>
                    <td class="n"><b>${sc.pagesNew}</b></td>
                    <td class="n">${deltaTxt}</td>
                    <td class="n">${sc.pagesNew === 0 ? '即时' : isFinite(sc.tAch) ? `第 ${sc.tAch} 月` : '—'}</td>
                    <td><span class="sp-dot sp-dot-sm ${LT[sc.verdict][0]}" style="display:inline-block;vertical-align:-1px;margin-right:5px;"></span>${LT[sc.verdict][1].split('·')[0]}</td>
                    <td class="n">
                      <button type="button" class="sp-btn sp-btn-xs js-apply-scenario" data-idx="${idx}">应用</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <div class="sp-card">
          <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px;">
            <b style="color:var(--ui-title);font-size:13.5px;">Top 敏感性龙卷风图（参数 ±20% 对页数影响）</b>
            <span class="sp-hint" style="margin:0;">基准：${r.effectivePages} 页</span>
          </div>
          ${sens.map(item => {
            const dLow = item.deltaMinus20;
            const dHigh = item.deltaPlus20;
            const negDelta = Math.min(0, dLow, dHigh);
            const posDelta = Math.max(0, dLow, dHigh);
            const leftPct = Math.min(100, (Math.abs(negDelta) / maxSwing) * 100);
            const rightPct = Math.min(100, (Math.abs(posDelta) / maxSwing) * 100);
            return `
              <div class="sp-tornado-row">
                <div class="sp-tornado-top">
                  <b>${esc(item.label)}</b>
                  <span style="font-family:var(--font-mono);font-size:11.5px;color:var(--ui-secondary);">
                    -20%: ${item.pagesMinus20}页 / +20%: ${item.pagesPlus20}页（振幅 ${item.swing}）
                  </span>
                </div>
                <div class="sp-tornado-bar-wrap">
                  <div class="sp-tornado-left">
                    <div class="sp-tornado-fill-neg" style="width:${leftPct}%" title="省 ${Math.abs(negDelta)} 页"></div>
                  </div>
                  <div class="sp-tornado-axis"></div>
                  <div class="sp-tornado-right">
                    <div class="sp-tornado-fill-pos" style="width:${rightPct}%" title="多建 ${posDelta} 页"></div>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
          <small class="sp-hint" style="margin-top:8px;">绿条代表有利方向可节省的页面数，红条代表不利方向需多建的页面数。优先优化振幅最大的前两项指标。</small>
        </div>
      </div>
    </section>
  `;
}

function fillClusterTable() {
  const tbody = $('clTbl')?.tBodies?.[0];
  if (!tbody || !R) return;
  const fl = S.filterLayer;
  const fs = S.filterStatus;
  const q = S.filterSearch.trim().toLowerCase();

  const rows = R.clusters
    .filter(c => (!fl || c.intent === fl) && (!fs || c.status === fs))
    .filter(c => {
      if (!q) return true;
      return c.head.includes(q)
        || (c.page && c.page.toLowerCase().includes(q))
        || c.kws.some(k => k.kw.includes(q));
    })
    .sort((a, b) => b.vol - a.vol)
    .slice(0, 300);

  tbody.innerHTML = rows.map(c => `
    <tr>
      <td>
        <b style="color:var(--ui-title);">${esc(c.head)}</b>
        ${c.kws.some(k => k.aiClassified) ? `<span class="sp-tag L2" style="margin-left:4px;font-size:10px;">AI校准</span>` : ''}
        ${c.kws.length > 1 ? `<div class="sp-kws">+ ${c.kws.slice(1, 7).map(k => esc(k.kw)).join('、')}${c.kws.length > 7 ? ` 等共 ${c.kws.length} 词` : ''}</div>` : ''}
      </td>
      <td><span class="sp-tag ${c.intent}">${c.intent}</span></td>
      <td><span class="sp-st ${STN[c.status][0]}">${STN[c.status][1]}</span></td>
      <td class="n">
        <b>${fmt(c.vol)}</b>
        <div class="sp-hint" style="margin:0;font-size:11px;">${c.kws.every(k => k.src === 'GSC') ? 'GSC 展示折算' : '词库'}</div>
      </td>
      <td class="n">${c.imprM ? fmt(c.imprM) : '—'}</td>
      <td class="n">${c.pos ? c.pos.toFixed(1) : '—'}</td>
      <td class="sp-url">${esc(c.page ? pathOf(c.page) : '—')}</td>
      <td style="font-size:12px;color:var(--ui-secondary);">${esc(c.why)}</td>
    </tr>
  `).join('') || `<tr><td colspan="8" style="text-align:center;color:var(--ui-muted);padding:20px;">当前筛选条件下无匹配词簇</td></tr>`;
}

function renderArchHtml(r, pageList) {
  const ln = LNAME[r.line];
  if (!pageList.length && !r.plan.some(p => p.shortUV > 0)) {
    return `<div class="sp-col-group">${
      r.hasClusterData
        ? '当前无需新建页面，靠已有排名与存量快赢即可达成目标。'
        : `当前未上传关键词明细 CSV，按汇总模型估算需新建 <b>${r.pnew.join(' / ')}</b> 页（L1 / L2 / L3，合计 <b>${r.pTot}</b> 页）。上传关键词库 CSV 或同步写作台词库后，这里将自动生成到具体 URL 目录与每页 H1 词簇。`
    }</div>`;
  }

  const byCol = {};
  pageList.forEach((p, idx) => {
    p._flatIdx = idx;
    (byCol[p.col] = byCol[p.col] || []).push(p);
  });

  let h = Object.entries(byCol).map(([col, ps]) => `
    <div class="sp-col-group">
      <div class="sp-col-head">
        <code>${esc(col)}</code>
        <span style="font-weight:700;color:var(--ui-title);">${esc(COLN[col] || '')} · ${ps.length} 页</span>
      </div>
      ${ps.map(p => `
        <div class="sp-page-item">
          <span class="sp-pri ${p.pri}">${p.pri}</span>
          <div>
            <div class="sp-page-title">
              ${esc(p.c.head)}
              <span class="sp-tag ${p.c.intent}" style="margin-left:6px;">${p.c.intent}</span>
            </div>
            <div class="sp-url">${esc(p.url)}</div>
            <div class="sp-kws">
              聚合布局词（${p.c.kws.length}）：${p.c.kws.slice(0, 12).map(k => `${esc(k.kw)}${k.vol ? ` <span style="opacity:.68">(${fmt(k.vol)})</span>` : ''}`).join('、')}
            </div>
            <div class="sp-evid">
              立项依据：${
                p.c.status === 'mis'
                  ? `GSC 月展示 ${fmt(p.c.imprM)}、排名 ${p.c.pos.toFixed(1)}，当前错配落在 ${esc(pathOf(p.c.page))}，新建专属页最快承接权重`
                  : p.c.kws.every(k => k.src === 'GSC')
                    ? `GSC 月展示 ${fmt(p.c.imprM)}，当前排名 ${p.c.pos ? p.c.pos.toFixed(1) : '—'}`
                    : `词库簇月搜索量 ${fmt(p.c.vol)}${r.hasGsc ? '，GSC 尚无前 20 有效排名' : '（未上传 GSC）'}`
              }；成熟期预估可获 <b>${fmt(p.c.ach || 0)}</b> UV/月
            </div>
          </div>
          <div class="sp-page-actions">
            <button type="button" class="sp-btn sp-btn-xs js-send-page" data-idx="${p._flatIdx}">✍️ 送入写作台</button>
          </div>
        </div>
      `).join('')}
    </div>
  `).join('');

  for (const p of r.plan) {
    if (p.shortUV > 0) {
      h += `<div class="sp-shortage">⚠️ ${esc(ln[p.l])}：挑完现有全部未布局词簇后仍差约 ${fmt(p.shortUV)} UV/月（按单页均值折算约需再扩充 ${p.shortPages} 个有效词簇）。请补充该层行业词根或竞品词库后再建页，切勿硬凑无搜索量的薄内容页。</div>`;
    }
  }
  return h;
}

function sitemapMixText() {
  const c = { L1: 0, L2: 0, L3: 0, 其他: 0 };
  for (const u of S.urls) {
    const i = urlIntent(u);
    if (i === 'L1' || i === 'L2' || i === 'L3') c[i]++;
    else c['其他']++;
  }
  return `L1 目录 ${c.L1} 个、L2 目录 ${c.L2} 个、L3 目录 ${c.L3} 个、其他页面 ${c['其他']} 个`;
}

function renderSchedHtml(r, pageList, stock) {
  const P = r.p;
  const sortedPages = [...pageList].sort((a, b) => a.pri.localeCompare(b.pri));
  const totalPages = r.hasClusterData ? sortedPages.length : r.pTot;
  const months = Math.min(24, Math.max(P.T, isFinite(r.tAch) && r.tAch > 0 ? r.tAch : P.T, 2));
  const dl = Math.floor(P.T - r.effM);
  let cursor = 0;
  let remCounts = [...r.pnew];
  const stockPerMonth = Math.ceil(stock.length / 2);
  let h = '';

  for (let m = 1; m <= months; m++) {
    const stCnt = m <= 2 ? Math.min(stockPerMonth, Math.max(0, stock.length - (m - 1) * stockPerMonth)) : 0;
    let newCnt = 0;
    let hasP0 = false;
    let lCounts = [0, 0, 0];

    if (r.hasClusterData) {
      const batch = sortedPages.slice(cursor, cursor + P.cap);
      cursor += batch.length;
      newCnt = batch.length;
      hasP0 = batch.some(x => x.pri === 'P0');
      lCounts = LAYERS.map(l => batch.filter(x => x.c.intent === l).length);
    } else if (cursor < totalPages) {
      let quota = P.cap;
      for (let li = 0; li < 3 && quota > 0; li++) {
        const take = Math.min(remCounts[li], quota);
        remCounts[li] -= take;
        quota -= take;
        lCounts[li] = take;
        newCnt += take;
      }
      cursor += newCnt;
    }

    h += `
      <div class="sp-month ${m === dl ? 'dl' : ''} ${newCnt > 0 && m > dl ? 'late' : ''}">
        <b>
          <span>第 ${m} 月</span>
          ${m === dl ? `<span style="font-size:10.5px;color:var(--ui-accent);">最晚截止</span>` : ''}
        </b>
        ${stCnt ? `<div style="color:var(--sp-l2-text);font-weight:600;">存量优化 ${stCnt} 页</div>` : ''}
        ${newCnt ? `
          <div>新建 <b>${newCnt}</b> 页${hasP0 ? ' <span style="color:var(--sp-p0-text);font-weight:700;">(含P0)</span>' : ''}</div>
          <div class="sp-hint" style="margin-top:2px;font-size:11px;">L1:${lCounts[0]} · L2:${lCounts[1]} · L3:${lCounts[2]}</div>
        ` : (!stCnt ? '<span class="sp-hint">爬坡观察期</span>' : '')}
      </div>
    `;
  }
  return h;
}

function buildAssumpRows(r) {
  const P = r.p;
  const D = DEF[r.line];
  const dv = (cur, def) => (Number(cur) === Number(def) ? '算法规格默认值' : '用户自定义调整');
  const rows = [];

  rows.push([
    '关键词数据模式',
    r.dataMode === 'cluster' ? `真实词簇明细（${S.kw.length} 个词库词，聚为 ${r.clusters.length} 簇）`
      : r.dataMode === 'manual' ? `手填三层汇总搜索量（${P.manualV.map(fmt).join(' / ')}）`
        : '无词库降级模式（60/30/10 比例估算）',
    S.demo ? '内置演示 / 标准核验算例' : '用户本地导入 / 填写'
  ]);
  rows.push(['GSC 表现数据', S.gsc.length ? `${S.gsc.length} 条记录（覆盖 ${P.days} 天）` : '未接入（存量可补按手填或 0 计）', S.demo && S.gsc.length ? '内置演示（虚构）' : '本地 CSV / 写作台同步']);
  rows.push(['Sitemap 页面清单', S.urls.length ? `${S.urls.length} 个 URL` : '未导入', S.demo && S.urls.length ? '内置演示（虚构）' : '本地文件 / 在线探测']);

  if (r.line === 'B') {
    rows.push(['目标月有效询盘 (MQL)', fmt(r.effectiveTargetMql), P.goalMode === 'rev' ? '由月营收目标倒推得出' : '用户输入']);
    rows.push(['询盘有效率', `${P.mqlr}%`, dv(P.mqlr, D.mqlr)]);
    rows.push(['L1 零搜索量型号词补偿', `${P.zvu}x`, `${dv(P.zvu, D.zvu)}（经验假设）`]);
  } else {
    rows.push(['月营收目标 / 有效客单价', `${fmt(P.rev)} 元 / ${fmt(r.effectiveAov)} 元`, '用户输入（含杠杆情景调整）']);
    rows.push(['老客复购订单占比', `${P.rep}%`, '用户输入']);
    rows.push(['SERP 被平台/广告挤占率', `${P.sb.join(' / ')}%`, `${dv(P.sb[0], D.sb[0])}（经验假设）`]);
    rows.push(['新页面有效收录率 / 季节指数', `${P.idx}% / ${P.seasonIndex}x`, dv(P.idx, D.idx)]);
  }

  rows.push(['综合获流系数 (Capture)', `${(r.cap * 100).toFixed(0)}%`, `站点类型：${P.site}`]);
  rows.push(['三层访客转化率 (CVR)', `${r.cvPct.join(' / ')}%`, `${dv(P.cv[0], D.cv[0])}${r.line === 'C' ? '（经验假设）' : ''}`]);
  rows.push(['单页成熟月均 UV', P.up.join(' / '), `${dv(P.up[0], D.up[0])}（用于缺词库或词簇缺口折算）`]);
  rows.push(['新页爬坡期 / 目标成熟度口径', `${P.M} 个月 / ${(P.maturityTarget * 100).toFixed(0)}%（有效爬坡 ${r.effM.toFixed(1)} 月）`, dv(P.M, D.M)]);
  rows.push(['基准 CTR 曲线', '第1名 28% · 第2名 15% · 第3名 10% · 4–5名 6% · 6–10名 2.5% · 11–20名 1%', '算法规格默认曲线（估算快赢与修复池增流）']);
  return rows;
}

/* ==================== 跨模块联动：送入智能写作台 & 全站健检 ==================== */

function createWriterDraftObject({ title, keyword, secondaryKeywords, url, intent, summaryMd }) {
  return {
    id: `art-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    keyword,
    secondaryKeywords,
    metaTitle: title,
    metaDescription: `围绕核心词「${keyword}」规划的 ${intent} 承接页，建议路径 ${url}。`,
    content: summaryMd,
    score: null,
    gscTimeframe: 'none',
    status: 'draft',
    evaluationReport: null,
    updatedAt: new Date().toISOString()
  };
}

function sendNewPageToWriter(p, redirect = true) {
  let list = [];
  try {
    list = JSON.parse(localStorage.getItem('seo_writer_articles') || '[]');
    if (!Array.isArray(list)) list = [];
  } catch { list = []; }

  const secondary = p.c.kws.slice(1, 12).map(k => k.kw).join(', ');
  const md = `# ${p.c.head}\n\n`
    + `> **SEO 倒推测算台 · 建页简报**\n`
    + `> - **优先级**：${p.pri}（${p.c.intent} · ${p.colName}）\n`
    + `> - **建议 URL**：\`${p.url}\`\n`
    + `> - **词簇月搜索量**：${fmt(p.c.vol)}（成熟期预估月增 ${fmt(p.c.ach || 0)} UV）\n`
    + `> - **同簇需覆盖长尾词**：${p.c.kws.map(k => k.kw).join('、')}\n`
    + (p.c.status === 'mis' ? `> - **错配修正提示**：当前流量错配落在 \`${pathOf(p.c.page)}\`，发布后请从原页面添加精准锚文本内链指向本页。\n` : '')
    + `\n## 核心痛点与选型/购买结论\n\n\n## 关键规格参数与方案对比\n\n\n## 常见问题解答 (FAQ)\n\n`;

  const draft = createWriterDraftObject({
    title: p.c.head,
    keyword: p.c.head,
    secondaryKeywords: secondary,
    url: p.url,
    intent: p.c.intent,
    summaryMd: md
  });

  list.unshift(draft);
  localStorage.setItem('seo_writer_articles', JSON.stringify(list));
  localStorage.setItem('seo_writer_current_id', draft.id);
  localStorage.setItem('seo_writer_open_mode', 'copilot');

  if (redirect) {
    showToast('已生成建页写作简报，正在跳转智能写作台...');
    setTimeout(() => { window.location.href = '/writer/?tab=copilot'; }, 220);
  }
  return draft;
}

function bindDynamicReportActions(pageList, stock) {
  // 1. 应用杠杆情景
  document.querySelectorAll('.js-apply-scenario').forEach(btn => {
    btn.onclick = () => {
      const sc = R?.scenarios?.[Number(btn.dataset.idx)];
      if (!sc?.patch) return;
      const { type, value } = sc.patch;
      if (type === 'cv1') $('cv1').value = value;
      else if (type === 'aovUplift') $('aovUplift').value = value;
      else if (type === 'mqlr') $('mqlr').value = value;
      else if (type === 'site') $('site').value = value;
      else if (type === 'maturityTarget') $('maturityTarget').value = String(value);
      render();
      showToast(`已应用情景：${sc.name}`);
    };
  });

  // 2. 单页送入写作台
  document.querySelectorAll('.js-send-page').forEach(btn => {
    btn.onclick = () => {
      const p = pageList[Number(btn.dataset.idx)];
      if (p) sendNewPageToWriter(p, true);
    };
  });

  // 3. 批量送入前 10 个高优新建页
  const batchBtn = $('batchSendTopPagesBtn');
  if (batchBtn) {
    batchBtn.onclick = () => {
      const batch = pageList.slice(0, 10);
      if (!batch.length) return;
      let lastDraft = null;
      for (let i = batch.length - 1; i >= 0; i--) {
        lastDraft = sendNewPageToWriter(batch[i], false);
      }
      if (lastDraft) {
        localStorage.setItem('seo_writer_current_id', lastDraft.id);
      }
      showToast(`已将前 ${batch.length} 个高优页面加入写作台草稿箱！正在前往写作台...`);
      setTimeout(() => { window.location.href = '/writer/?tab=copilot'; }, 350);
    };
  }

  // 4. 存量页送写作台改稿
  document.querySelectorAll('.js-stock-writer').forEach(btn => {
    btn.onclick = () => {
      const c = stock[Number(btn.dataset.idx)];
      if (!c) return;
      let list = [];
      try { list = JSON.parse(localStorage.getItem('seo_writer_articles') || '[]'); } catch {}
      if (!Array.isArray(list)) list = [];

      const actionLabel = c.status === 'quick' ? '存量快赢翻新（冲击前 3）' : '高排低点击 TDK 与首屏转化修复';
      const md = `# ${c.head}（${actionLabel}）\n\n`
        + `> **现有页面**：\`${c.page || '—'}\`\n`
        + `> **当前 GSC 表现**：平均排名 ${c.pos.toFixed(1)} | 月展示 ${fmt(c.imprM)} | 当前 CTR ${(c.ctr * 100).toFixed(1)}% | 预估可增 +${fmt(c.dUV)} UV/月\n`
        + `> **同簇搜索词**：${c.kws.map(k => k.kw).join('、')}\n\n`
        + `## 优化执行要点\n1. 优化 Title 与 Meta Description，突出核心参数/价格区间或真实案例数字。\n2. 补齐同簇长尾词对应的 H2/H3 章节，增强页面信息增益。\n3. 从站内高权重页面增加 2–3 条精准锚文本内链指向此页。\n`;

      const draft = createWriterDraftObject({
        title: `【存量优化】${c.head}`,
        keyword: c.head,
        secondaryKeywords: c.kws.slice(1, 10).map(k => k.kw).join(', '),
        url: pathOf(c.page),
        intent: c.intent,
        summaryMd: md
      });
      list.unshift(draft);
      localStorage.setItem('seo_writer_articles', JSON.stringify(list));
      localStorage.setItem('seo_writer_current_id', draft.id);
      localStorage.setItem('seo_writer_open_mode', 'copilot');
      showToast('已生成存量优化任务草稿，正在跳转写作台...');
      setTimeout(() => { window.location.href = '/writer/?tab=copilot'; }, 220);
    };
  });

  // 5. 存量页送去全站健检
  document.querySelectorAll('.js-stock-health').forEach(btn => {
    btn.onclick = () => {
      let targetUrl = btn.dataset.url || '';
      const kw = btn.dataset.kw || '';
      if (targetUrl.startsWith('/') && S.p.domain) {
        const host = S.p.domain.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
        targetUrl = `https://${host}${targetUrl}`;
      }
      if (!/^https?:\/\//i.test(targetUrl)) {
        showToast('请先在左侧填写有效域名，或确保 GSC 包含完整 HTTP(S) 网址');
        return;
      }
      window.location.href = `/health-check/?check_url=${encodeURIComponent(targetUrl)}&check_kw=${encodeURIComponent(kw)}`;
    };
  });
}

/* ==================== 本地多方案管理与外部数据源绑定 ==================== */

async function refreshProjectsSelect() {
  S.projects = await listProjects();
  const sel = $('projectSelect');
  if (!S.projects.length) {
    sel.innerHTML = `<option value="">未保存本地快照（当前临时会话）</option>`;
    return;
  }
  sel.innerHTML = `<option value="">选择已保存的测算方案 (${S.projects.length})...</option>`
    + S.projects.map(prj => `<option value="${prj.id}" ${prj.id === S.currentProjectId ? 'selected' : ''}>#${prj.id} ${esc(prj.name)} (${prj.line}端)</option>`).join('');
}

function downloadBlob(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 200);
}

function bindStaticEvents() {
  // 业务线切换
  $('lineB').onclick = () => {
    if (S.line === 'B') return;
    if (S.demo) { loadDemoPreset('B'); return; }
    setLineUI('B');
    applyParamsToForm('B', { domain: $('domain').value, brands: $('brands').value });
    render();
  };
  $('lineC').onclick = () => {
    if (S.line === 'C') return;
    if (S.demo) { loadDemoPreset('C'); return; }
    setLineUI('C');
    applyParamsToForm('C', { domain: $('domain').value, brands: $('brands').value });
    render();
  };

  // B 端目标口径切换
  $('modeMqlBtn').onclick = () => {
    S.goalMode = 'mql';
    syncGoalModeButtons();
    render();
  };
  $('modeRevBtn').onclick = () => {
    S.goalMode = 'rev';
    syncGoalModeButtons();
    render();
  };

  // 全部参数输入实时重算
  for (const id of INPUT_IDS) {
    const el = $(id);
    if (!el) continue;
    el.addEventListener('input', render);
    el.addEventListener('change', render);
  }

  // 快速预设选择器
  $('presetLoader').onchange = (e) => {
    const v = e.target.value;
    e.target.value = '';
    if (!v) return;
    S.currentProjectId = null;
    refreshProjectsSelect();
    if (v === 'demo_B') loadDemoPreset('B');
    else if (v === 'demo_C') loadDemoPreset('C');
    else if (v === 'spec_B') loadSpecBenchmark('B');
    else if (v === 'spec_C') loadSpecBenchmark('C');
    else if (v === 'blank') clearAllData(true);
  };

  $('clearDemoBtn').onclick = () => clearAllData(true);

  // 文件上传读取
  const bindFile = (inpId, loader, statusId, key) => {
    $(inpId).addEventListener('change', () => {
      const f = $(inpId).files?.[0];
      if (!f) return;
      const fr = new FileReader();
      fr.onload = () => {
        try {
          if (S.demo) clearAllData(false);
          const out = loader(fr.result);
          S[key] = out.rows;
          $(statusId).innerHTML = `<span class="sp-status-ok">已读取 ${esc(f.name)}：${esc(out.msg)}</span>`;
          updateDataStatusBadges();
          render();
          showToast(`成功导入 ${f.name}`);
        } catch (err) {
          $(statusId).innerHTML = `<span class="sp-status-warn">${esc(f.name)} 读取失败：${esc(err.message)}</span>`;
        }
      };
      fr.readAsText(f);
    });
  };

  bindFile('fKw', loadKwCsv, 'sKw', 'kw');
  bindFile('fGsc', loadGscCsv, 'sGsc', 'gsc');
  bindFile('fMap', loadSitemapText, 'sMap', 'urls');

  $('clearKwBtn').onclick = () => { S.kw = []; $('fKw').value = ''; $('sKw').textContent = ''; updateDataStatusBadges(); render(); };
  $('clearGscBtn').onclick = () => { S.gsc = []; $('fGsc').value = ''; $('sGsc').textContent = ''; updateDataStatusBadges(); render(); };
  $('clearMapBtn').onclick = () => { S.urls = []; $('fMap').value = ''; $('sMap').textContent = ''; updateDataStatusBadges(); render(); };

  // 一键同步写作台词库
  $('syncWorkspaceBtn').onclick = () => {
    let raw = [];
    try {
      raw = JSON.parse(localStorage.getItem('seo_writer_gsc_keywords') || '[]');
    } catch {}
    const { kwRows, gscRows } = splitSyncedWorkspaceKeywords(raw);
    if (!kwRows.length && !gscRows.length) {
      if (confirm('本地尚未检测到写作台已同步的 GSC 或 Semrush 词库。\n是否前往「智能写作台 → 词库面板」连接同步，或直接在左侧上传本地 CSV？')) {
        window.location.href = '/writer/?view=gsc';
      }
      return;
    }
    if (S.demo) clearAllData(false);
    if (kwRows.length) {
      S.kw = kwRows;
      $('sKw').innerHTML = `<span class="sp-status-ok">已从写作台同步 ${kwRows.length} 个词库关键词</span>`;
    }
    if (gscRows.length) {
      S.gsc = gscRows;
      $('sGsc').innerHTML = `<span class="sp-status-ok">已从写作台同步 ${gscRows.length} 条 GSC 表现记录</span>`;
    }
    updateDataStatusBadges();
    render();
    showToast(`同步完成：词库 ${kwRows.length} 词，GSC 记录 ${gscRows.length} 条`);
  };

  // 在线抓取网站 Sitemap
  $('fetchSitemapBtn').onclick = async () => {
    const dom = $('domain').value.trim();
    if (!dom || dom.endsWith('.example')) {
      showToast('请先输入真实的线上网站域名（如 www.yoursite.com）');
      $('domain').focus();
      return;
    }
    const btn = $('fetchSitemapBtn');
    btn.disabled = true;
    btn.textContent = '抓取中...';
    try {
      const target = /^https?:\/\//i.test(dom) ? dom : `https://${dom}`;
      const resp = await fetch('/api/health-check/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target, target_lang: 'all', page_scope: 'all', max_urls: 3000 })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || data.error) throw new Error(data.error || `HTTP ${resp.status}`);
      const urls = (data.urls || []).map(item => item.url || item).filter(Boolean);
      if (!urls.length) throw new Error(data.fetch_error || '未探测到公开 Sitemap 或页面链接，请改用本地上传');
      if (S.demo) clearAllData(false);
      S.urls = [...new Set(urls)];
      $('sMap').innerHTML = `<span class="sp-status-ok">在线探测成功：共获取 ${S.urls.length} 个线上 URL（${esc(data.source_method || 'Sitemap')}）</span>`;
      updateDataStatusBadges();
      render();
      showToast(`成功抓取 ${S.urls.length} 个线上页面 URL`);
    } catch (err) {
      $('sMap').innerHTML = `<span class="sp-status-warn">在线抓取失败：${esc(err.message)}</span>`;
      showToast(`抓取失败：${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = '抓取 Sitemap';
    }
  };

  // 按需 AI 语义意图归类兜底
  $('aiClassifyBtn').onclick = async () => {
    if (!R || !R.clusters.length) return;
    const cfg = getPortalGlobalLlmConfig();
    if (!cfg.apiKey) {
      showToast('请先点击顶部导航栏「API 配置」填写主站大模型密钥');
      if (typeof window.openGlobalApiModal === 'function') window.openGlobalApiModal();
      return;
    }
    const unmatchedList = [];
    for (const c of R.clusters) {
      for (const k of c.kws) {
        if (!k.ruleMatched && !S.aiOverrides[k.kw]) unmatchedList.push(k.kw);
      }
    }
    if (!unmatchedList.length) {
      showToast('所有关键词均已命中规则或已完成 AI 校准');
      return;
    }

    const btn = $('aiClassifyBtn');
    btn.disabled = true;
    btn.textContent = `⏳ 正在语义分析 ${Math.min(120, unmatchedList.length)} 个词...`;
    try {
      const mapped = await classifyUnmatchedKeywordsWithAi(unmatchedList, S.line, S.p.domain);
      const count = Object.keys(mapped).length;
      S.aiOverrides = { ...S.aiOverrides, ...mapped };
      render();
      showToast(`✨ AI 已完成 ${count} 个未命中词的 L1/L2/L3 意图校准！`);
    } catch (err) {
      showToast(`AI 校准失败：${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = '✨ 用主站 AI 语义校准未命中词';
    }
  };

  // 本地保存 / 切换 / 删除方案
  $('saveProjectBtn').onclick = async () => {
    const defaultName = S.p.domain && !S.p.domain.endsWith('.example')
      ? `${S.p.domain} (${S.line === 'B' ? `${S.p.tMql}MQL` : `${fmt(S.p.rev)}元`})`
      : `${S.line}端测算方案 ${new Date().toISOString().slice(5, 16).replace('T', ' ')}`;
    const name = prompt('请输入测算方案名称（保存在当前浏览器本地）：', defaultName);
    if (!name) return;

    const payload = {
      ...(S.currentProjectId ? { id: S.currentProjectId } : {}),
      name: name.trim(),
      line: S.line,
      goalMode: S.goalMode,
      p: readParamsFromForm(),
      kw: S.kw,
      gsc: S.gsc,
      urls: S.urls,
      aiOverrides: S.aiOverrides,
      demo: false
    };
    const saved = await saveProject(payload);
    S.currentProjectId = saved.id;
    S.demo = false;
    await refreshProjectsSelect();
    render();
    showToast(`方案「${saved.name}」已保存`);
  };

  $('projectSelect').onchange = async (e) => {
    const id = Number(e.target.value);
    if (!id) return;
    const prj = await getProject(id);
    if (!prj) return;
    S.currentProjectId = prj.id;
    S.demo = Boolean(prj.demo);
    S.kw = prj.kw || [];
    S.gsc = prj.gsc || [];
    S.urls = prj.urls || [];
    S.aiOverrides = prj.aiOverrides || {};
    S.goalMode = prj.goalMode || 'mql';
    setLineUI(prj.line || 'B');
    applyParamsToForm(prj.line || 'B', prj.p || {});
    $('sKw').textContent = S.kw.length ? `已载入保存词库：${S.kw.length} 个词` : '';
    $('sGsc').textContent = S.gsc.length ? `已载入保存 GSC：${S.gsc.length} 条记录` : '';
    $('sMap').textContent = S.urls.length ? `已载入保存 Sitemap：${S.urls.length} 个 URL` : '';
    updateDataStatusBadges();
    render();
    showToast(`已切换至方案「${prj.name}」`);
  };

  $('deleteProjectBtn').onclick = async () => {
    if (!S.currentProjectId) {
      showToast('当前尚未选中任何已保存的本地测算方案');
      return;
    }
    if (!confirm('确定要删除当前选中的本地测算方案吗？')) return;
    await deleteProject(S.currentProjectId);
    S.currentProjectId = null;
    await refreshProjectsSelect();
    showToast('已删除该测算方案');
  };

  // 复制与导出报告
  $('copyMdBtn').onclick = async () => {
    if (!R) return;
    try {
      await navigator.clipboard.writeText(toMarkdownReport(R, S));
      showToast('📋 页面规划报告（Markdown）已复制到剪贴板');
    } catch {
      showToast('浏览器剪贴板受限，请使用右侧「下载报告 (.md)」按钮');
    }
  };

  $('exportMdBtn').onclick = () => {
    if (!R) return;
    const slug = (S.p.domain || `seo-plan-${S.line}`).replace(/[^a-zA-Z0-9.-]+/g, '-');
    downloadBlob(`${slug}-倒推规划.md`, toMarkdownReport(R, S), 'text/markdown;charset=utf-8');
    showToast('已下载 Markdown 规划报告');
  };

  $('exportJsonBtn').onclick = () => {
    if (!R) return;
    const slug = (S.p.domain || `seo-plan-${S.line}`).replace(/[^a-zA-Z0-9.-]+/g, '-');
    downloadBlob(`${slug}-spec.json`, JSON.stringify(toSpecJson(R, S), null, 2), 'application/json;charset=utf-8');
    showToast('已导出标准 JSON 输出结构');
  };
}

async function init() {
  bindStaticEvents();
  await refreshProjectsSelect();
  if (S.projects.length > 0) {
    // 若用户已有保存的真实方案，默认载入最近保存的方案
    const latest = S.projects[0];
    $('projectSelect').value = String(latest.id);
    $('projectSelect').dispatchEvent(new Event('change'));
  } else {
    loadDemoPreset('B');
  }
}

init();
