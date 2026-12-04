// PotSEO GSC Traffic Boost & Content Diagnostics Controller
import { CATEGORIES, DEMO_OPPORTUNITIES } from './demo-data.js';
import {
  parseRawGscCsv,
  runGscDiagnosticEngine,
  calculateMetrics,
  convertSyncedGscKeywordsToRows
} from './engine.js';
import { listDatasets, saveDataset, getDataset, deleteDataset } from './db.js';
import { generateAiActionPlan, getPortalGlobalLlmConfig } from './llm.js';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const state = {
  datasets: [],
  currentDatasetId: null,
  currentDataset: null,
  windowDays: 90,
  activeTab: 'all',
  statusFilter: 'all',
  searchQuery: '',
  sortBy: 'gain',
  selectedOppId: null
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function showToast(msg) {
  const box = $('#toastContainer');
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'gb-toast';
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

async function seedDemoIfEmpty() {
  const existing = await listDatasets();
  if (existing.length > 0) return existing;
  await saveDataset({
    name: '演示数据集 · AI 工具站 + B2B 独立站',
    sourceType: 'demo',
    windowDays: 90,
    totalAnalyzedPairs: 142,
    topSitePages: [
      { page: '/blog/best-ai-study-tools-for-students', clicks: 4120 },
      { page: '/tools/chat-with-pdf', clicks: 3680 },
      { page: '/blog/cold-email-deliverability-checklist', clicks: 2890 }
    ],
    opportunities: JSON.parse(JSON.stringify(DEMO_OPPORTUNITIES))
  });
  return listDatasets();
}

function getScaledOpp(opp) {
  const ds = state.currentDataset;
  const baseDays = Number(ds?.windowDays) || 90;
  // For demo dataset when toggling 90d <-> 28d, scale cleanly to preview contrast
  if (ds?.sourceType === 'demo' && state.windowDays !== baseDays) {
    const mult = state.windowDays === 28 ? 0.34 : 1;
    const impressions = Math.max(100, Math.round(opp.impressions * mult));
    const clicks = Math.max(1, Math.round(opp.clicks * mult));
    const metrics = calculateMetrics({
      impressions,
      ctr: opp.ctr,
      position: opp.position,
      category: opp.category,
      windowDays: state.windowDays
    });
    return {
      ...opp,
      displayImpressions: impressions,
      displayClicks: clicks,
      displayGain: metrics.estimatedGain,
      displayScore: metrics.score
    };
  }

  // For real CSV / GSC data, recalculate monthly gain & score dynamically when user switches windowDays
  if (ds?.sourceType !== 'demo' && state.windowDays !== baseDays) {
    const metrics = calculateMetrics({
      impressions: opp.impressions,
      ctr: opp.ctr,
      position: opp.position,
      category: opp.category,
      windowDays: state.windowDays
    });
    return {
      ...opp,
      displayImpressions: opp.impressions,
      displayClicks: opp.clicks,
      displayGain: metrics.estimatedGain,
      displayScore: metrics.score
    };
  }

  return {
    ...opp,
    displayImpressions: opp.impressions,
    displayClicks: opp.clicks,
    displayGain: opp.estimatedGain,
    displayScore: opp.score
  };
}

/* ==================== 渲染逻辑 ==================== */
function renderDatasetSelector() {
  const sel = $('#datasetSelect');
  if (!sel) return;
  if (!state.datasets.length) {
    sel.innerHTML = '<option value="">暂无数据集</option>';
    return;
  }
  sel.innerHTML = state.datasets.map(ds => {
    const count = (ds.opportunities || []).length;
    return `<option value="${ds.id}" ${ds.id === state.currentDatasetId ? 'selected' : ''}>#${ds.id} ${escapeHtml(ds.name)} (${count} 项)</option>`;
  }).join('');
}

function renderAll() {
  renderDatasetSelector();
  renderKPIs();
  renderTabs();
  renderTable();
}

function renderKPIs() {
  const ds = state.currentDataset;
  const rawList = ds?.opportunities || [];
  const scaled = rawList.map(getScaledOpp);

  const highPriority = scaled.filter(d => d.displayScore >= 70).length;
  const totalGain = scaled.reduce((sum, d) => sum + d.displayGain, 0);
  const executedCount = scaled.filter(d => d.status === 'executed').length;

  $('#kpiTotalPairs').textContent = (ds?.totalAnalyzedPairs || rawList.length).toLocaleString();
  $('#kpiTimeHint').textContent = state.windowDays === 90
    ? '基于近 90 天 GSC 过滤低展示噪音（月均按 ÷3 折算）'
    : '按近 28 天窗口折算月均展示与增流测算';
  $('#kpiHighPriority').textContent = highPriority;
  $('#kpiEstimatedClicks').textContent = `+${totalGain.toLocaleString()}`;
  $('#kpiExecutedCount').textContent = executedCount;
  $('#kpiTotalTasks').textContent = rawList.length;
}

function renderTabs() {
  const container = $('#categoryTabs');
  const rawList = state.currentDataset?.opportunities || [];
  const keys = ['all', 'boost', 'new_page', 'tdk', 'cannibal'];

  container.innerHTML = keys.map(key => {
    const cat = CATEGORIES[key];
    const cnt = key === 'all' ? rawList.length : rawList.filter(o => o.category === key).length;
    const isActive = state.activeTab === key;
    return `
      <button type="button" class="gb-tab-btn ${isActive ? 'active' : ''}" data-tab="${key}">
        ${key !== 'all' ? `<span class="gb-dot ${key}"></span>` : ''}
        <span>${escapeHtml(cat.label)}</span>
        <span class="gb-tab-count">${cnt}</span>
      </button>
    `;
  }).join('');

  $$('#categoryTabs .gb-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.activeTab = btn.dataset.tab;
      renderTabs();
      renderTable();
    });
  });
}

function renderTable() {
  const rawList = state.currentDataset?.opportunities || [];
  const q = state.searchQuery.trim().toLowerCase();

  let list = rawList.map(getScaledOpp);
  if (state.activeTab !== 'all') {
    list = list.filter(o => o.category === state.activeTab);
  }
  if (state.statusFilter !== 'all') {
    list = list.filter(o => (o.status || 'pending') === state.statusFilter);
  }
  if (q) {
    list = list.filter(o =>
      (o.query || '').toLowerCase().includes(q) ||
      (o.page || '').toLowerCase().includes(q)
    );
  }

  list.sort((a, b) => {
    if (state.sortBy === 'gain') return b.displayGain - a.displayGain;
    if (state.sortBy === 'score') return b.displayScore - a.displayScore;
    if (state.sortBy === 'impressions') return b.displayImpressions - a.displayImpressions;
    return 0;
  });

  const tbody = $('#tableBody');
  const emptyEl = $('#emptyState');

  if (!list.length) {
    tbody.innerHTML = '';
    emptyEl.classList.remove('hidden');
    return;
  }
  emptyEl.classList.add('hidden');

  tbody.innerHTML = list.map(item => {
    const cat = CATEGORIES[item.category] || CATEGORIES.boost;
    const isDone = item.status === 'executed';
    return `
      <tr class="${isDone ? 'is-done' : ''}" data-oid="${escapeHtml(item.id)}">
        <td>
          <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;">
            <span class="gb-query-title">${escapeHtml(item.query)}</span>
            ${isDone ? `<span class="gb-done-badge">✓ 已执行</span>` : ''}
            ${item.aiGenerated ? `<span class="gb-ai-badge">✨ AI</span>` : ''}
          </div>
          <div class="gb-url-text">${escapeHtml(item.page)}</div>
        </td>
        <td>
          <div class="gb-metrics-2x2">
            <div>排名<strong>#${item.position}</strong></div>
            <div>展示<strong>${item.displayImpressions.toLocaleString()}</strong></div>
            <div>点击<strong>${item.displayClicks.toLocaleString()}</strong></div>
            <div>CTR<strong class="${item.ctr < 2.5 ? 'ctr-low' : ''}">${item.ctr}%</strong></div>
          </div>
        </td>
        <td>
          <span class="gb-cat-badge ${item.category}">
            <span class="gb-dot ${item.category}"></span>
            ${escapeHtml(cat.shortLabel)}
          </span>
          <div class="gb-cat-desc">${escapeHtml(cat.desc)}</div>
        </td>
        <td>
          <div class="gb-score-row">
            <span class="gb-score-val">${item.displayScore} 分</span>
            <span class="gb-gain-val">+${item.displayGain.toLocaleString()} 点击/月</span>
          </div>
          <div class="gb-bar-track">
            <div class="gb-bar-fill" style="width:${item.displayScore}%"></div>
          </div>
        </td>
        <td style="text-align:right;">
          <button type="button" class="gb-btn ${isDone ? 'gb-btn-outline' : 'gb-btn-primary'} gb-btn-sm open-plan-btn" data-oid="${escapeHtml(item.id)}">
            查看执行方案 →
          </button>
        </td>
      </tr>
    `;
  }).join('');

  $$('#tableBody tr[data-oid]').forEach(tr => {
    tr.addEventListener('click', () => openDrawer(tr.dataset.oid));
  });
}

/* ==================== 右侧执行方案抽屉 ==================== */
function openDrawer(oppId) {
  const opp = (state.currentDataset?.opportunities || []).find(o => o.id === oppId);
  if (!opp) return;
  state.selectedOppId = oppId;
  renderDrawer(opp);
  $('#drawerBackdrop').classList.remove('hidden');
  $('#detailDrawer').classList.remove('hidden');
}

function closeDrawer() {
  $('#drawerBackdrop').classList.add('hidden');
  $('#detailDrawer').classList.add('hidden');
  state.selectedOppId = null;
}

function renderDrawer(rawOpp) {
  const item = getScaledOpp(rawOpp);
  const cat = CATEGORIES[item.category] || CATEGORIES.boost;
  const isDone = item.status === 'executed';

  $('#drawerCategoryBadge').innerHTML = `
    <span class="gb-cat-badge ${item.category}">
      <span class="gb-dot ${item.category}"></span>
      ${escapeHtml(cat.label)}
    </span>
  `;
  $('#drawerExecutedBadge').classList.toggle('hidden', !isDone);
  $('#drawerAiBadge').classList.toggle('hidden', !item.aiGenerated);
  $('#drawerQuery').textContent = item.query;

  const urlEl = $('#drawerUrl');
  urlEl.textContent = item.page;
  urlEl.href = /^https?:\/\//i.test(item.page) ? item.page : '#';

  const markBtn = $('#drawerMarkBtn');
  if (isDone) {
    markBtn.className = 'gb-btn gb-btn-success';
    markBtn.textContent = '✓ 已标记执行（点击撤销）';
  } else {
    markBtn.className = 'gb-btn gb-btn-primary';
    markBtn.textContent = '标记为已执行（30 天后对比 GSC）';
  }

  $('#drawerContent').innerHTML = `
    <div class="gb-score-hero">
      <div class="gb-score-hero-top">
        <div>
          <div class="gb-hero-label">优化机会分（综合 ROI 评估）</div>
          <div class="gb-hero-big">${item.displayScore} <span style="font-size:13px;color:#94a3b8;font-weight:500;">/ 100</span></div>
        </div>
        <div style="text-align:right;">
          <div class="gb-hero-label">预估月增点击</div>
          <div class="gb-hero-gain">+${item.displayGain.toLocaleString()}</div>
        </div>
      </div>

      <div class="gb-hero-grid">
        <div class="gb-hero-cell"><div class="gb-hero-cell-lbl">平均排名</div><div class="gb-hero-cell-val">#${item.position}</div></div>
        <div class="gb-hero-cell"><div class="gb-hero-cell-lbl">展示量</div><div class="gb-hero-cell-val">${item.displayImpressions.toLocaleString()}</div></div>
        <div class="gb-hero-cell"><div class="gb-hero-cell-lbl">点击量</div><div class="gb-hero-cell-val">${item.displayClicks.toLocaleString()}</div></div>
        <div class="gb-hero-cell"><div class="gb-hero-cell-lbl">当前 CTR</div><div class="gb-hero-cell-val" style="color:#fcd34d;">${item.ctr}%</div></div>
      </div>

      <div class="gb-hero-reason">
        <strong>打分依据：</strong>${escapeHtml(item.scoreReason || '')}
      </div>
    </div>

    ${renderActionPlanCards(item)}
  `;

  // Bind cross-module "Send to Writer" buttons inside drawer
  $$('#drawerContent .send-writer-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const payload = JSON.parse(decodeURIComponent(btn.dataset.payload || '{}'));
      sendPlanToWriter(payload);
    });
  });
}

function renderActionPlanCards(item) {
  const plan = item.actionPlan || {};

  if (item.category === 'boost') {
    const articles = plan.supportingArticles || [];
    const sources = plan.internalLinkSources || [];
    return `
      <div class="gb-plan-card">
        <div class="gb-plan-heading">
          <span>1. 建议新写支撑文章（补充主题权威度，首段回链本页）</span>
        </div>
        ${articles.map((art, idx) => {
          const writerPayload = encodeURIComponent(JSON.stringify({
            title: art.title,
            keyword: art.anchor || item.query,
            content: `# ${art.title}\n\n> **🎯 GSC 提权写作任务（写完后可删除本引用块）**\n> - 目标提权主页面：${item.page}\n> - 建议回链锚文本：\`${art.anchor}\`（请在正文首段或核心段落自然植入指向主页面的内链）\n> - 目标主词：${item.query}（当前排名 #${item.position}，预估月增 +${item.displayGain} 点击）\n\n## 核心结论\n\n在这里直接给出明确答案与选型边界...\n\n## 详细实操步骤\n\n## 常见问题解答\n`
          }));
          return `
            <div class="gb-sub-item">
              <div class="gb-sub-item-head">
                <strong style="color:var(--ui-title);font-size:13px;">${idx + 1}. ${escapeHtml(art.title)}</strong>
                <button type="button" class="gb-btn gb-btn-outline gb-btn-sm send-writer-btn" data-payload="${writerPayload}">✍️ 送入写作台</button>
              </div>
              <div style="font-size:12px;color:var(--ui-secondary);">
                建议回链锚文本：<span class="gb-anchor-chip">${escapeHtml(art.anchor)}</span>
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <div class="gb-plan-card">
        <div class="gb-plan-heading">
          <span>2. 零成本速效：从站内高点击页加内链指向本页</span>
        </div>
        ${sources.map(src => `
          <div class="gb-sub-item">
            <div class="gb-sub-item-head">
              <span class="mono" style="font-size:12px;font-weight:700;color:var(--ui-accent);">${escapeHtml(src.url)}</span>
              <span class="gb-done-badge">${escapeHtml(src.clicks || '')}</span>
            </div>
            <div style="font-size:12.5px;color:var(--ui-body);">${escapeHtml(src.suggestion || '')}</div>
          </div>
        `).join('')}
      </div>
    `;
  }

  if (item.category === 'new_page') {
    const outline = plan.outline || [];
    const mdOutline = outline.map(h => `${h.replace(/^H2:\s*/i, '## ')}\n\n[在此补充首句 Answer-First 核心结论与真实对比数据]\n`).join('\n');
    const writerPayload = encodeURIComponent(JSON.stringify({
      title: plan.suggestedH1 || item.query,
      keyword: item.query,
      metaTitle: plan.suggestedH1 || item.query,
      content: `# ${plan.suggestedH1 || item.query}\n\n> **✦ GSC 新建专属承接页蓝图（写完后可删除本引用块）**\n> - 建议 URL Slug：\`${plan.suggestedSlug || ''}\`\n> - 页面定位：${plan.pageType || ''}\n> - 上线衔接：${plan.migrationTip || ''}\n\n${mdOutline}`
    }));

    return `
      <div class="gb-plan-card">
        <div class="gb-plan-heading">
          <span>✦ 新建专属承接页蓝图</span>
          <button type="button" class="gb-btn gb-btn-primary gb-btn-sm send-writer-btn" data-payload="${writerPayload}">✍️ 一键送入写作台开写</button>
        </div>
        <div class="gb-sub-item">
          <div style="font-size:11.5px;color:var(--ui-muted);">建议新 URL Slug</div>
          <div class="mono" style="font-size:13px;font-weight:700;color:var(--gb-new-text);">${escapeHtml(plan.suggestedSlug || '')}</div>
        </div>
        <div class="gb-sub-item">
          <div style="font-size:11.5px;color:var(--ui-muted);">建议 H1 主标题</div>
          <div style="font-size:14px;font-weight:700;color:var(--ui-title);">${escapeHtml(plan.suggestedH1 || '')}</div>
        </div>
        <div class="gb-sub-item">
          <div style="font-size:11.5px;color:var(--ui-muted);">页面定位类型</div>
          <div style="font-size:13px;color:var(--ui-body);">${escapeHtml(plan.pageType || '')}</div>
        </div>
        <div class="gb-sub-item">
          <div style="font-size:12px;font-weight:700;color:var(--ui-title);margin-bottom:4px;">推荐核心大纲</div>
          <ul style="margin:0;padding-left:18px;font-size:12.5px;color:var(--ui-body);display:flex;flex-direction:column;gap:5px;">
            ${outline.map(line => `<li>${escapeHtml(line)}</li>`).join('')}
          </ul>
        </div>
        ${plan.migrationTip ? `<div style="font-size:12px;color:var(--gb-new-text);background:var(--gb-new-bg);padding:10px 12px;border-radius:8px;"><strong>上线衔接动作：</strong>${escapeHtml(plan.migrationTip)}</div>` : ''}
      </div>
    `;
  }

  if (item.category === 'tdk') {
    return `
      <div class="gb-plan-card">
        <div class="gb-plan-heading">
          <span>TDK 高点击率改写对比（无需重写正文）</span>
        </div>
        <div class="gb-tdk-compare">
          <div class="gb-tdk-box">
            <div style="font-size:11px;font-weight:700;color:var(--ui-muted);margin-bottom:5px;">当前状态（CTR ${item.ctr}% 偏低）</div>
            <div style="font-size:13.5px;font-weight:700;color:var(--ui-secondary);text-decoration:line-through;">${escapeHtml(plan.currentTitle || '')}</div>
            <p style="font-size:12px;color:var(--ui-secondary);margin:6px 0 0;">${escapeHtml(plan.currentMeta || '')}</p>
          </div>
          <div class="gb-tdk-box after">
            <div style="font-size:11px;font-weight:700;color:var(--gb-boost-text);margin-bottom:5px;">推荐替换版本（高点击率优化）</div>
            <div style="font-size:14px;font-weight:800;color:var(--ui-title);">${escapeHtml(plan.optimizedTitle || '')}</div>
            <p style="font-size:12.5px;color:var(--ui-body);margin:6px 0 0;">${escapeHtml(plan.optimizedMeta || '')}</p>
          </div>
        </div>
        ${plan.whyBetter ? `<div style="font-size:12px;color:var(--gb-tdk-text);background:var(--gb-tdk-bg);padding:10px 12px;border-radius:8px;"><strong>优化逻辑说明：</strong>${escapeHtml(plan.whyBetter)}</div>` : ''}
      </div>
    `;
  }

  // cannibal
  const compPages = plan.competingPages || [];
  const steps = plan.steps || [];
  return `
    <div class="gb-plan-card">
      <div class="gb-plan-heading">
        <span>互相蚕食页面数据对比</span>
      </div>
      <div class="gb-comp-grid">
        ${compPages.map(p => `
          <div class="gb-sub-item" style="border-color:${p.isPrimary ? 'var(--gb-boost-border)' : 'var(--gb-cannibal-border)'};">
            <span class="${p.isPrimary ? 'gb-done-badge' : 'gb-cat-badge cannibal'}" style="align-self:flex-start;">${escapeHtml(p.role)}</span>
            <div class="mono" style="font-size:11.5px;font-weight:700;color:var(--ui-title);word-break:break-all;">${escapeHtml(p.url)}</div>
            <div style="display:flex;gap:10px;font-size:11.5px;color:var(--ui-secondary);" class="mono">
              <span>排名 #${p.position}</span>
              <span>展示 ${Number(p.impressions || 0).toLocaleString()}</span>
              <span>点击 ${Number(p.clicks || 0).toLocaleString()}</span>
            </div>
            <div style="font-size:11.5px;color:var(--ui-secondary);">${escapeHtml(p.reason || '')}</div>
          </div>
        `).join('')}
      </div>
      <div class="gb-sub-item">
        <div style="font-size:12.5px;font-weight:700;color:var(--ui-title);margin-bottom:4px;">权重集中执行步骤</div>
        <ol style="margin:0;padding-left:18px;font-size:12.5px;color:var(--ui-body);display:flex;flex-direction:column;gap:6px;">
          ${steps.map(s => `<li>${escapeHtml(s)}</li>`).join('')}
        </ol>
      </div>
    </div>
  `;
}

/* ==================== 跨模块联动：写作台 & 全站健检 ==================== */
function sendPlanToWriter(payload) {
  let list = [];
  try {
    list = JSON.parse(localStorage.getItem('seo_writer_articles') || '[]');
    if (!Array.isArray(list)) list = [];
  } catch { list = []; }

  const newId = `gsc_boost_${Date.now()}`;
  list.unshift({
    id: newId,
    title: payload.title || 'GSC 提权新文章',
    keyword: payload.keyword || '',
    secondaryKeywords: '',
    metaTitle: payload.metaTitle || payload.title || '',
    metaDescription: payload.metaDescription || '',
    content: payload.content || `# ${payload.title || ''}\n\n`,
    score: null,
    gscTimeframe: 'none',
    status: 'draft',
    evaluationReport: null,
    updatedAt: new Date().toISOString()
  });

  localStorage.setItem('seo_writer_articles', JSON.stringify(list));
  localStorage.setItem('seo_writer_current_id', newId);
  localStorage.setItem('seo_writer_open_mode', 'copilot');
  showToast('已生成写作蓝图并送入智能写作台...');
  setTimeout(() => { window.location.href = '/writer/?tab=copilot'; }, 220);
}

/* ==================== 数据集持久化更新 ==================== */
async function persistCurrentDataset() {
  if (!state.currentDataset) return;
  state.currentDataset = await saveDataset(state.currentDataset);
  state.datasets = await listDatasets();
}

async function selectDataset(id) {
  const ds = await getDataset(id);
  if (!ds) return;
  state.currentDatasetId = ds.id;
  state.currentDataset = ds;
  state.windowDays = ds.windowDays || 90;
  state.activeTab = 'all';
  updateTimeButtons();
  renderAll();
}

function updateTimeButtons() {
  $$('.gb-time-btn').forEach(btn => {
    btn.classList.toggle('active', Number(btn.dataset.days) === state.windowDays);
  });
}

/* ==================== 事件绑定 ==================== */
function bindEvents() {
  $('#closeIntroBtn')?.addEventListener('click', () => $('#introBanner')?.remove());

  $('#datasetSelect')?.addEventListener('change', (e) => {
    if (e.target.value) selectDataset(Number(e.target.value));
  });

  $('#deleteDatasetBtn')?.addEventListener('click', async () => {
    if (!state.currentDatasetId) return;
    if (!confirm('确定要删除当前这份 GSC 诊断数据集吗？')) return;
    await deleteDataset(state.currentDatasetId);
    state.datasets = await seedDemoIfEmpty();
    await selectDataset(state.datasets[0].id);
    showToast('已删除数据集');
  });

  $$('.gb-time-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.windowDays = Number(btn.dataset.days);
      updateTimeButtons();
      renderAll();
      showToast(state.windowDays === 90 ? '已切换至近 90 天窗口（推荐大盘去噪）' : '已切换至近 28 天窗口（月均折算对比）');
    });
  });

  $('#searchInput')?.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderTable();
  });
  $('#statusFilterSelect')?.addEventListener('change', (e) => {
    state.statusFilter = e.target.value;
    renderTable();
  });
  $('#sortSelect')?.addEventListener('change', (e) => {
    state.sortBy = e.target.value;
    renderTable();
  });

  // 直连读取写作台已同步的 GSC OAuth 数据
  $('#syncWriterGscBtn')?.addEventListener('click', async () => {
    let rawGsc = [];
    try {
      rawGsc = JSON.parse(localStorage.getItem('seo_writer_gsc_keywords') || '[]');
    } catch {}
    const rows = convertSyncedGscKeywordsToRows(rawGsc);
    if (!rows.length) {
      if (confirm('本地尚未检测到带页面 URL 的 GSC 同步词库。\n是否前往「智能写作台 → GSC & 竞品词库」连接 Google OAuth 同步，或直接点击「导入 GSC CSV」上传？')) {
        window.location.href = '/writer/?view=gsc';
      }
      return;
    }
    const minImp = 50;
    const result = runGscDiagnosticEngine(rows, { windowDays: state.windowDays, minImpressions: minImp });
    if (!result.opportunities.length) {
      showToast(`已读取 ${rows.length} 条 GSC 记录，但暂未命中 4 类高优机会（可调低 CSV 展示阈值试试）`);
      return;
    }
    const saved = await saveDataset({
      name: `GSC OAuth 同步词库 (${new Date().toISOString().slice(5, 16).replace('T', ' ')})`,
      sourceType: 'gsc_sync',
      windowDays: state.windowDays,
      totalAnalyzedPairs: result.totalAnalyzedPairs,
      topSitePages: result.topSitePages,
      opportunities: result.opportunities
    });
    state.datasets = await listDatasets();
    await selectDataset(saved.id);
    showToast(`已从 GSC 同步词库识别出 ${result.opportunities.length} 项提权机会！`);
  });

  // CSV 导入弹窗
  const closeImport = () => {
    $('#importModal').classList.add('hidden');
    $('#csvFileInput').value = '';
  };
  $('#openImportBtn')?.addEventListener('click', () => $('#importModal').classList.remove('hidden'));
  $('#closeImportModalBtn')?.addEventListener('click', closeImport);
  $('#cancelImportBtn')?.addEventListener('click', closeImport);

  $('#csvFileInput')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const rawRows = parseRawGscCsv(text);
      const winDays = Number($('#importWindowSelect').value) || 90;
      const minImp = Math.max(1, Number($('#minImpInput').value) || 100);
      const result = runGscDiagnosticEngine(rawRows, { windowDays: winDays, minImpressions: minImp });
      if (!result.opportunities.length) {
        showToast(`共解析 ${rawRows.length} 行，但未命中 4 类诊断条件（可调低最低展示阈值再试）`);
        return;
      }
      const saved = await saveDataset({
        name: file.name.replace(/\.csv$/i, ''),
        sourceType: 'csv',
        windowDays: winDays,
        totalAnalyzedPairs: result.totalAnalyzedPairs,
        topSitePages: result.topSitePages,
        opportunities: result.opportunities
      });
      state.datasets = await listDatasets();
      closeImport();
      await selectDataset(saved.id);
      showToast(`成功清洗 ${result.totalAnalyzedPairs} 条词页对，筛出 ${result.opportunities.length} 项高优机会！`);
    } catch (err) {
      showToast(`CSV 解析失败：${err.message}`);
    }
  });

  $('#resetDemoBtn')?.addEventListener('click', async () => {
    const saved = await saveDataset({
      name: '演示数据集 · AI 工具站 + B2B 独立站',
      sourceType: 'demo',
      windowDays: 90,
      totalAnalyzedPairs: 142,
      topSitePages: [
        { page: '/blog/best-ai-study-tools-for-students', clicks: 4120 },
        { page: '/tools/chat-with-pdf', clicks: 3680 }
      ],
      opportunities: JSON.parse(JSON.stringify(DEMO_OPPORTUNITIES))
    });
    state.datasets = await listDatasets();
    closeImport();
    await selectDataset(saved.id);
    showToast('已恢复内置 AI + B2B 演示数据集');
  });

  // 抽屉交互
  $('#closeDrawerBtn')?.addEventListener('click', closeDrawer);
  $('#drawerBackdrop')?.addEventListener('click', closeDrawer);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeDrawer();
      closeImport();
    }
  });

  $('#drawerMarkBtn')?.addEventListener('click', async () => {
    if (!state.selectedOppId || !state.currentDataset) return;
    const opp = state.currentDataset.opportunities.find(o => o.id === state.selectedOppId);
    if (!opp) return;
    if (opp.status === 'executed') {
      opp.status = 'pending';
      opp.executedAt = null;
      showToast('已取消执行标记');
    } else {
      opp.status = 'executed';
      opp.executedAt = new Date().toISOString();
      showToast('已标记执行并持久化！建议 30 天后重新导入 GSC 对比涨幅');
    }
    await persistCurrentDataset();
    renderAll();
    renderDrawer(opp);
  });

  $('#copyPlanBtn')?.addEventListener('click', async () => {
    const opp = (state.currentDataset?.opportunities || []).find(o => o.id === state.selectedOppId);
    if (!opp) return;
    const cat = CATEGORIES[opp.category] || CATEGORIES.boost;
    const p = opp.actionPlan || {};
    let txt = `【PotSEO GSC 流量提权执行清单】\n搜索词：${opp.query}\n目标 URL：${opp.page}\n诊断类型：${cat.label}\n机会分：${opp.score} 分 | 预估月增点击：+${opp.estimatedGain}\n打分依据：${opp.scoreReason}\n\n具体动作：\n`;
    if (opp.category === 'boost') {
      txt += '1. 新写支撑文章：\n' + (p.supportingArticles || []).map((a, i) => `   ${i + 1}) ${a.title}（锚文本：${a.anchor}）`).join('\n');
      txt += '\n2. 高流量页加内链：\n' + (p.internalLinkSources || []).map(s => `   - ${s.url}：${s.suggestion}`).join('\n');
    } else if (opp.category === 'new_page') {
      txt += `- 建议 URL：${p.suggestedSlug}\n- H1：${p.suggestedH1}\n- 定位：${p.pageType}\n- 核心大纲：\n` + (p.outline || []).map(o => `  * ${o}`).join('\n');
    } else if (opp.category === 'tdk') {
      txt += `- 新 Title：${p.optimizedTitle}\n- 新 Meta：${p.optimizedMeta}\n- 理由：${p.whyBetter}`;
    } else {
      txt += (p.steps || []).map((s, i) => `${i + 1}. ${s}`).join('\n');
    }
    try {
      await navigator.clipboard.writeText(txt);
      showToast('📋 执行清单已复制到剪贴板');
    } catch {
      showToast('复制失败，请手动复制');
    }
  });

  $('#aiRefinePlanBtn')?.addEventListener('click', async () => {
    if (!state.selectedOppId || !state.currentDataset) return;
    const opp = state.currentDataset.opportunities.find(o => o.id === state.selectedOppId);
    if (!opp) return;

    const cfg = getPortalGlobalLlmConfig();
    if (!cfg.apiKey) {
      showToast('请先点击顶部导航栏「API 配置」填写主站大模型密钥');
      if (typeof window.openGlobalApiModal === 'function') window.openGlobalApiModal();
      return;
    }

    const btn = $('#aiRefinePlanBtn');
    btn.disabled = true;
    btn.textContent = '⏳ 正在调用主站 AI 定制方案...';
    try {
      const aiRes = await generateAiActionPlan(opp, state.currentDataset.topSitePages || []);
      opp.scoreReason = aiRes.scoreReason;
      opp.actionPlan = aiRes.actionPlan;
      opp.aiGenerated = true;
      await persistCurrentDataset();
      renderTable();
      renderDrawer(opp);
      showToast('✨ AI 定制执行方案已生成并缓存到本地');
    } catch (err) {
      showToast(`AI 生成失败（已保留规则模板）：${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = '✨ 用主站 AI 深度定制方案';
    }
  });

  $('#sendToHealthBtn')?.addEventListener('click', () => {
    const opp = (state.currentDataset?.opportunities || []).find(o => o.id === state.selectedOppId);
    if (!opp || !/^https?:\/\//i.test(opp.page || '')) {
      showToast('当前记录缺少有效的线上 HTTP/HTTPS 网址');
      return;
    }
    window.location.href = `/health-check/?check_url=${encodeURIComponent(opp.page)}&check_kw=${encodeURIComponent(opp.query || '')}`;
  });
}

async function init() {
  bindEvents();
  state.datasets = await seedDemoIfEmpty();
  if (state.datasets.length > 0) {
    await selectDataset(state.datasets[0].id);
  }
}

init();
