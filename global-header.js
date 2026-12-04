/**
 * GLOBAL HEADER & UNIFIED API ENGINE
 * 为全系统各子模块统一注入大厂级顶部导航条、全局统一大模型 API 配置中心、全局主题选择器
 * 100% SVG · 0 Emojis · 跨系统实时同步
 */

(function () {
  const SETTINGS_KEY = 'seo_writer_settings';

  const PORTAL_PROVIDERS = {
    gemini: { name: 'Google Gemini', defaultModel: 'gemini-2.5-flash', base: 'https://generativelanguage.googleapis.com/v1beta' },
    openai: { name: 'OpenAI 兼容', defaultModel: 'gpt-4o-mini', base: 'https://api.openai.com/v1' },
    grok: { name: 'xAI Grok', defaultModel: 'grok-4.5', base: 'https://api.x.ai/v1' },
    deepseek: { name: 'DeepSeek', defaultModel: 'deepseek-chat', base: 'https://api.deepseek.com/v1' },
    qwen: { name: '阿里通义', defaultModel: 'qwen-plus', base: 'https://dashscope.aliyuncs.com/compatible-mode/v1' },
    zhipu: { name: '智谱 AI', defaultModel: 'glm-4-flash', base: 'https://open.bigmodel.cn/api/paas/v4' },
    agnes: { name: 'Agnes AI', defaultModel: 'Agnes-2.0-Flash', base: 'https://apihub.agnes-ai.com/v1' },
    custom: { name: '自定义端点', defaultModel: '', base: 'https://your-proxy.example.com/v1' }
  };

  const PORTAL_MODELS = {
    gemini: [
      { value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (推荐)' },
      { value: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
      { value: 'gemini-1.5-flash', label: 'Gemini 1.5 Flash' }
    ],
    openai: [
      { value: 'gpt-4o-mini', label: 'GPT-4o Mini (推荐)' },
      { value: 'gpt-4o', label: 'GPT-4o' },
      { value: 'o3-mini', label: 'o3 Mini' }
    ],
    grok: [
      { value: 'grok-4.5', label: 'Grok 4.5' },
      { value: 'grok-4', label: 'Grok 4' },
      { value: 'grok-3', label: 'Grok 3' }
    ],
    deepseek: [
      { value: 'deepseek-chat', label: 'DeepSeek-V3' },
      { value: 'deepseek-reasoner', label: 'DeepSeek-R1' }
    ],
    qwen: [
      { value: 'qwen-plus', label: 'Qwen Plus' },
      { value: 'qwen-max', label: 'Qwen Max' }
    ],
    zhipu: [
      { value: 'glm-4-flash', label: 'GLM-4 Flash' },
      { value: 'glm-4.6v-flash', label: 'GLM-4.6V Flash' }
    ],
    agnes: [
      { value: 'Agnes-2.0-Flash', label: 'Agnes 2.0 Flash' }
    ],
    custom: [
      { value: 'gpt-4o-mini', label: 'GPT-4o Mini' },
      { value: 'deepseek-chat', label: 'DeepSeek Chat' },
      { value: 'grok-4.5', label: 'Grok 4.5' }
    ]
  };

  const SVGS = {
    logo: `<svg viewBox="0 0 24 24"><path d="M12 2L2 22h20L12 2zm0 3.8L18.5 19H5.5L12 5.8zM11 10v4h2v-4h-2zm0 6v2h2v-2h-2z" fill="currentColor"/></svg>`,
    home: `<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="14" width="7" height="7" rx="1.5"></rect><rect x="3" y="14" width="7" height="7" rx="1.5"></rect></svg>`,
    writer: `<svg viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>`,
    healthCheck: `<svg viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><polyline points="9 12 11 14 15 10"></polyline></svg>`,
    gscBoost: `<svg viewBox="0 0 24 24"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"></polyline><polyline points="17 6 23 6 23 12"></polyline></svg>`,
    media: `<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18"></rect><line x1="7" y1="2" x2="7" y2="22"></line><line x1="17" y1="2" x2="17" y2="22"></line><line x1="2" y1="12" x2="22" y2="12"></line><line x1="2" y1="7" x2="7" y2="7"></line><line x1="2" y1="17" x2="7" y2="17"></line><line x1="17" y1="17" x2="22" y2="17"></line><line x1="17" y1="7" x2="22" y2="7"></line></svg>`,
    seoPlanner: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="6"></circle><circle cx="12" cy="12" r="2"></circle></svg>`,
    prompt: `<svg viewBox="0 0 24 24"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"></path></svg>`,
    chatgptBridge: `<svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>`,
    fastAttack: `<svg viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>`,
    help: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>`,
    chevronDown: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"></polyline></svg>`,
    plus: `<svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>`,
    close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`,
    settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>`
  };

  const NAV_GROUPS = [
    { id: 'seo', label: 'SEO 增长', links: [
      ['seoPlanner', '/seo-planner/', '询盘倒推', '从询盘或订单目标倒推建页计划'],
      ['healthCheck', '/health-check/', '全站健检', '诊断全站内容与 GEO 表现'],
      ['gscBoost', '/gsc-boost/', '流量提权', '发现排名、点击率和关键词内耗机会']
    ] },
    { id: 'creation', label: '内容创作', links: [
      ['writer', '/writer/', '智能写作', '富文本与 Markdown 双模编辑，支持 AI 改稿'],
      ['prompt', '/prompt/', '提示词反推', '从图片和视频提取中英文提示词']
    ] }
  ];

  const MORE_TOOLS_GROUP = {
    id: 'tools',
    label: '更多工具',
    links: [
      ['chatgptBridge', '/chatgpt-bridge/', 'ChatGPT 订阅直连', '配置本机 ChatGPT 桥接'],
      ['help', '/help/', '使用帮助', '查看模块用法与常见问题']
    ]
  };

  function renderNavGroup({ id, label, links }, active) {
    const isActive = links.some(([key]) => key === active);
    return `
      <li class="global-nav-item global-nav-group ${isActive ? 'active' : ''}">
        <button type="button" class="global-nav-link global-nav-trigger"
            aria-expanded="false" aria-controls="global-nav-${id}">
          ${label}<span class="global-nav-arrow" aria-hidden="true">${SVGS.chevronDown}</span>
        </button>
        <ul id="global-nav-${id}" class="global-nav-panel" hidden>
          ${links.map(([key, href, name, description]) => `
            <li>
              <a href="${href}" class="global-nav-sub-link"
                 ${key === active ? 'aria-current="page"' : ''}
                 ${key === 'help' ? 'id="global-nav-help-btn"' : ''}>
                <span class="global-nav-sub-icon" aria-hidden="true">${SVGS[key]}</span>
                <span><strong>${name}</strong><small>${description}</small></span>
              </a>
            </li>
          `).join('')}
        </ul>
      </li>
    `;
  }

  function loadGlobalSettings() {
    const defaultSettings = {
      apiType: 'gemini',
      providers: {
        gemini: { apiKey: '', apiBaseUrl: '', modelName: 'gemini-2.5-flash' },
        openai: { apiKey: '', apiBaseUrl: '', modelName: 'gpt-4o-mini' },
        grok: { apiKey: '', apiBaseUrl: 'https://api.x.ai/v1', modelName: 'grok-4.5' },
        deepseek: { apiKey: '', apiBaseUrl: 'https://api.deepseek.com/v1', modelName: 'deepseek-chat' },
        qwen: { apiKey: '', apiBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', modelName: 'qwen-plus' },
        zhipu: { apiKey: '', apiBaseUrl: 'https://open.bigmodel.cn/api/paas/v4', modelName: 'glm-4-flash' },
        agnes: { apiKey: '', apiBaseUrl: 'https://apihub.agnes-ai.com/v1', modelName: 'Agnes-2.0-Flash' },
        custom: { apiKey: '', apiBaseUrl: '', modelName: '', apiFormat: 'openai' }
      }
    };

    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return defaultSettings;
      const parsed = JSON.parse(raw);
      return {
        ...defaultSettings,
        ...parsed,
        providers: { ...defaultSettings.providers, ...(parsed.providers || {}) }
      };
    } catch (e) {
      return defaultSettings;
    }
  }

  function saveGlobalSettings(settings) {
    const serialized = JSON.stringify(settings);
    localStorage.setItem(SETTINGS_KEY, serialized);
    // 兼容可能遗留旧读取键的代码
    localStorage.setItem('seo_workspace_global_api_config', serialized);
    localStorage.setItem('media_compressor_ai_settings', serialized);
    localStorage.setItem('gsc_seo_copilot_settings', serialized);

    try {
      window.dispatchEvent(new Event('storage'));
      window.dispatchEvent(new CustomEvent('app_api_config_changed', { detail: settings }));
    } catch (e) {}

    updateGlobalApiStatus();
  }

  window.getGlobalApiConfig = function (requestedProvider) {
    const settings = loadGlobalSettings();
    const provider = requestedProvider || settings.apiType || 'gemini';
    const config = settings.providers?.[provider] || {};
    const apiKey = (config.apiKey || '').trim().replace(/^Bearer\s+/i, '').trim();
    return {
      providerType: provider,
      apiKey: apiKey,
      apiBaseUrl: (config.apiBaseUrl || '').trim(),
      modelName: (config.modelName || '').trim() || PORTAL_PROVIDERS[provider]?.defaultModel || '',
      isConfigured: Boolean(apiKey && apiKey.length > 3),
      allSettings: settings
    };
  };

  function ensureStyles() {
    if (!document.getElementById('global-header-stylesheet')) {
      const link = document.createElement('link');
      link.id = 'global-header-stylesheet';
      link.rel = 'stylesheet';
      link.href = '/global-header.css';
      document.head.appendChild(link);
    }
    if (!document.getElementById('global-theme-stylesheet')) {
      const link = document.createElement('link');
      link.id = 'global-theme-stylesheet';
      link.rel = 'stylesheet';
      link.href = '/global-theme.css';
      document.head.appendChild(link);
    }
    if (!window.getGlobalTheme && !document.getElementById('global-theme-script')) {
      const script = document.createElement('script');
      script.id = 'global-theme-script';
      script.src = '/global-theme.js';
      document.head.appendChild(script);
    }
  }

  function getActiveTab() {
    const path = window.location.pathname.toLowerCase();
    if (path.includes('/seo-planner')) return 'seoPlanner';
    if (path.includes('/health-check')) return 'healthCheck';
    if (path.includes('/gsc-boost')) return 'gscBoost';
    if (path.includes('/writer') || path.includes('/copilot')) return 'writer';
    if (path === '/kb' || path.startsWith('/kb/')) return 'kb';
    if (path.includes('/media')) return 'media';
    if (path.includes('/prompt')) return 'prompt';
    if (path.includes('/chatgpt-bridge')) return 'chatgptBridge';
    if (path.includes('/fast-attack')) return 'fastAttack';
    if (path.includes('/help')) return 'help';
    return 'home';
  }

  function updateGlobalApiStatus() {
    const settings = loadGlobalSettings();
    const currentProvider = settings.apiType || 'gemini';
    const providerInfo = PORTAL_PROVIDERS[currentProvider] || PORTAL_PROVIDERS.gemini;
    const config = settings.providers?.[currentProvider] || {};
    const modelName = config.modelName || providerInfo.defaultModel || '未配置模型';
    const hasKey = Boolean(config.apiKey && config.apiKey.length > 3);

    const badgeElem = document.getElementById('global-api-status-text');
    const dotElem = document.getElementById('global-api-dot');

    if (badgeElem) {
      badgeElem.innerHTML = `
        <span>${providerInfo.name}</span>
        <span style="opacity: 0.7; font-size: 11px; margin-left: 2px;">(${modelName})</span>
        <span style="margin-left: 2px; font-weight: 700; color: ${hasKey ? '#10b981' : '#f43f5e'};">${hasKey ? '✓' : '!'}</span>
      `;
    }
    if (dotElem) {
      dotElem.className = hasKey ? 'global-api-dot' : 'global-api-dot warning';
    }

    // 同步更新原有首页上的旧 pill 元素
    const portalBadge = document.getElementById('portal-api-status-text');
    const portalDot = document.getElementById('portal-api-dot');
    if (portalBadge) {
      portalBadge.innerHTML = `
        <span>${providerInfo.name}</span>
        <span style="opacity: 0.7; font-size: 11px; margin-left: 2px;">(${modelName})</span>
        <span style="margin-left: 2px; font-weight: 700; color: ${hasKey ? '#10b981' : '#f43f5e'};">${hasKey ? '✓' : '!'}</span>
      `;
    }
    if (portalDot) {
      portalDot.className = hasKey ? 'status-dot' : 'status-dot warning';
    }
  }

  window.updateGlobalApiStatus = updateGlobalApiStatus;

  // 创建或复用统一全局 API 配置弹窗
  function createApiSettingsModal() {
    let modal = document.getElementById('portal-settings-modal');
    if (modal) {
      if (!modal.dataset.globalEventsBound) {
        bindModalEvents(modal);
        modal.dataset.globalEventsBound = '1';
      }
      return modal;
    }

    modal = document.createElement('div');
    modal.id = 'portal-settings-modal';
    modal.style.cssText = `
      display: none;
      position: fixed;
      inset: 0;
      padding: 20px;
      box-sizing: border-box;
      background: rgba(5, 8, 15, 0.78);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      z-index: 100000;
      align-items: center;
      justify-content: center;
    `;

    modal.innerHTML = `
      <div style="background: var(--color-surface, #ffffff); border: 1px solid var(--color-border, #e2e8f0); border-radius: 18px; width: 620px; max-width: 95vw; max-height: calc(100vh - 40px); box-shadow: 0 24px 64px rgba(0, 0, 0, 0.45); display: flex; flex-direction: column; overflow: hidden; position: relative;">
        <!-- Accent Line -->
        <div style="height: 2.5px; background: var(--color-primary-gradient, linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)); width: 100%;"></div>

        <!-- Header -->
        <div style="padding: 16px 20px; border-bottom: 1px solid var(--color-border, #e2e8f0); display: flex; justify-content: space-between; align-items: center; flex-shrink: 0;">
          <h2 style="font-size: 15.5px; font-weight: 700; color: var(--color-text-main, #0f172a); display: flex; align-items: center; gap: 8px; margin: 0;">
            <span style="display: flex; align-items: center; color: var(--color-primary, #2563eb);">${SVGS.settings}</span>
            <span>全局 API 配置中心（全模块统一共享）</span>
          </h2>
          <button id="close-portal-settings-btn" type="button" style="background: var(--color-surface-hover, #f1f5f9); border: 1px solid var(--color-border, #e2e8f0); color: var(--color-text-sub, #475569); cursor: pointer; width: 28px; height: 28px; border-radius: 6px; display: flex; align-items: center; justify-content: center; transition: all 0.15s;">
            ${SVGS.close}
          </button>
        </div>

        <!-- Body -->
        <div style="padding: 20px; display: flex; flex-direction: column; gap: 16px; flex: 1; min-height: 0; overflow-y: auto;">
          <!-- Provider Grid -->
          <div style="display: flex; flex-direction: column; gap: 6px;">
            <label style="font-size: 11.5px; font-weight: 700; text-transform: uppercase; color: var(--color-text-muted, #64748b); letter-spacing: 0.04em;">选择 AI 模型服务商</label>
            <div id="portal-provider-grid" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px;"></div>
          </div>

          <!-- API Key -->
          <div style="display: flex; flex-direction: column; gap: 6px;">
            <label style="font-size: 11.5px; font-weight: 700; text-transform: uppercase; color: var(--color-text-muted, #64748b); letter-spacing: 0.04em;">API Key (密钥令牌)</label>
            <input type="password" id="portal-api-key-input" placeholder="输入密钥 Key (例如 AIzaSy... 或 sk-...)" style="background: var(--color-surface-card, #f8fafc); border: 1px solid var(--color-border, #cbd5e1); color: var(--color-text-main, #0f172a); border-radius: 8px; padding: 10px 14px; font-size: 13.5px; outline: none; transition: border-color 0.2s;" />
            <span style="font-size: 11px; color: var(--color-text-muted, #64748b);">密钥仅保存在当前浏览器本地，询盘倒推、智能写作、全站健检、流量提权、媒体工坊、提示词反推等模块统一免配置直读。</span>
          </div>

          <!-- API Base URL -->
          <div style="display: flex; flex-direction: column; gap: 6px;">
            <label style="font-size: 11.5px; font-weight: 700; text-transform: uppercase; color: var(--color-text-muted, #64748b); letter-spacing: 0.04em;">自定义端点 URL (可选)</label>
            <input type="text" id="portal-api-url-input" placeholder="https://api.openai.com/v1" style="background: var(--color-surface-card, #f8fafc); border: 1px solid var(--color-border, #cbd5e1); color: var(--color-text-main, #0f172a); border-radius: 8px; padding: 10px 14px; font-size: 13.5px; outline: none; transition: border-color 0.2s;" />
            <span style="font-size: 11px; color: var(--color-text-muted, #64748b);">使用代理网关、OneAPI 或自建中转站时填写；使用官方直连请留空。</span>
          </div>

          <!-- Model Selection -->
          <div style="display: flex; flex-direction: column; gap: 6px;">
            <label style="font-size: 11.5px; font-weight: 700; text-transform: uppercase; color: var(--color-text-muted, #64748b); letter-spacing: 0.04em;">选择模型型号</label>
            <select id="portal-model-select" style="background: var(--color-surface-card, #f8fafc); border: 1px solid var(--color-border, #cbd5e1); color: var(--color-text-main, #0f172a); border-radius: 8px; padding: 10px 14px; font-size: 13.5px; outline: none; cursor: pointer;"></select>
          </div>

          <!-- Custom Model -->
          <div id="portal-custom-model-container" style="display: none; flex-direction: column; gap: 6px; padding-left: 12px; border-left: 2.5px solid var(--color-primary, #2563eb);">
            <label style="font-size: 11.5px; font-weight: 700; text-transform: uppercase; color: var(--color-text-muted, #64748b); letter-spacing: 0.04em;">自定义模型标识</label>
            <input type="text" id="portal-custom-model-input" placeholder="例如 grok-4.5, claude-3-5-sonnet" style="background: var(--color-surface-card, #f8fafc); border: 1px solid var(--color-border, #cbd5e1); color: var(--color-text-main, #0f172a); border-radius: 8px; padding: 10px 14px; font-size: 13.5px; outline: none;" />
          </div>
        </div>

        <!-- Footer -->
        <div style="padding: 14px 20px; border-top: 1px solid var(--color-border, #e2e8f0); background: var(--color-surface-card, #f8fafc); display: flex; justify-content: flex-end; gap: 10px; flex-shrink: 0;">
          <button id="close-portal-settings-cancel-btn" type="button" style="background: transparent; border: 1px solid var(--color-border, #cbd5e1); color: var(--color-text-sub, #475569); padding: 8px 16px; border-radius: 8px; font-size: 13px; font-weight: 600; cursor: pointer;">取消</button>
          <button id="save-portal-settings-btn" type="button" style="background: var(--color-primary-gradient, linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)); color: #ffffff; border: 1px solid rgba(255, 255, 255, 0.25); padding: 8px 20px; border-radius: 8px; font-size: 13px; font-weight: 600; cursor: pointer; box-shadow: 0 2px 10px var(--color-primary-glow, rgba(37, 99, 235, 0.25));">保存并全局生效</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    bindModalEvents(modal);
    modal.dataset.globalEventsBound = '1';
    return modal;
  }

  function bindModalEvents(modalElem) {
    const providerGridElem = modalElem.querySelector('#portal-provider-grid');
    const apiKeyInput = modalElem.querySelector('#portal-api-key-input');
    const apiUrlInput = modalElem.querySelector('#portal-api-url-input');
    const modelSelectElem = modalElem.querySelector('#portal-model-select');
    const customModelContainer = modalElem.querySelector('#portal-custom-model-container');
    const customModelInput = modalElem.querySelector('#portal-custom-model-input');
    const closeBtn = modalElem.querySelector('#close-portal-settings-btn');
    const cancelBtn = modalElem.querySelector('#close-portal-settings-cancel-btn');
    const saveBtn = modalElem.querySelector('#save-portal-settings-btn');

    let currentSettings = loadGlobalSettings();
    let activeProvider = currentSettings.apiType || 'gemini';
    let isCustomModeActive = false;

    function renderModalFields() {
      providerGridElem.innerHTML = '';
      Object.entries(PORTAL_PROVIDERS).forEach(([key, info]) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        const isActive = key === activeProvider;
        btn.style.cssText = `
          padding: 8px 10px;
          border-radius: 8px;
          border: 1px solid ${isActive ? 'var(--color-primary, #2563eb)' : 'var(--color-border, #e2e8f0)'};
          background: ${isActive ? 'var(--color-surface-hover, rgba(37,99,235,0.08))' : 'var(--color-surface-card, #ffffff)'};
          color: ${isActive ? 'var(--color-primary, #2563eb)' : 'var(--color-text-secondary, #475569)'};
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          text-align: center;
          transition: all 0.15s ease;
        `;
        btn.textContent = info.name;
        btn.onclick = () => {
          activeProvider = key;
          currentSettings.apiType = key;
          if (!currentSettings.providers[key]) currentSettings.providers[key] = {};
          isCustomModeActive = false;
          renderModalFields();
        };
        providerGridElem.appendChild(btn);
      });

      const config = currentSettings.providers[activeProvider] || { apiKey: '', apiBaseUrl: '', modelName: '' };
      apiKeyInput.value = config.apiKey || '';
      apiUrlInput.value = config.apiBaseUrl || '';
      apiUrlInput.placeholder = PORTAL_PROVIDERS[activeProvider]?.base || 'https://api.openai.com/v1';

      const modelsList = PORTAL_MODELS[activeProvider] || [];
      const isPreset = modelsList.some(m => m.value === config.modelName);
      const selectedValue = (isCustomModeActive || !isPreset) ? 'custom' : config.modelName;

      modelSelectElem.innerHTML = '';
      modelsList.forEach(m => {
        const opt = document.createElement('option');
        opt.value = m.value;
        opt.textContent = m.label;
        modelSelectElem.appendChild(opt);
      });
      const customOpt = document.createElement('option');
      customOpt.value = 'custom';
      customOpt.textContent = '自定义模型标识...';
      modelSelectElem.appendChild(customOpt);

      modelSelectElem.value = selectedValue;

      if (selectedValue === 'custom' || isCustomModeActive) {
        customModelContainer.style.display = 'flex';
        customModelInput.value = config.modelName || '';
      } else {
        customModelContainer.style.display = 'none';
      }
    }

    modelSelectElem.onchange = (e) => {
      const val = e.target.value;
      if (val === 'custom') {
        isCustomModeActive = true;
        customModelContainer.style.display = 'flex';
      } else {
        isCustomModeActive = false;
        customModelContainer.style.display = 'none';
        if (!currentSettings.providers[activeProvider]) currentSettings.providers[activeProvider] = {};
        currentSettings.providers[activeProvider].modelName = val;
      }
    };

    customModelInput.oninput = (e) => {
      if (!currentSettings.providers[activeProvider]) currentSettings.providers[activeProvider] = {};
      currentSettings.providers[activeProvider].modelName = e.target.value;
    };

    apiKeyInput.oninput = (e) => {
      if (!currentSettings.providers[activeProvider]) currentSettings.providers[activeProvider] = {};
      currentSettings.providers[activeProvider].apiKey = e.target.value;
    };

    apiUrlInput.oninput = (e) => {
      if (!currentSettings.providers[activeProvider]) currentSettings.providers[activeProvider] = {};
      currentSettings.providers[activeProvider].apiBaseUrl = e.target.value;
    };

    window.openGlobalApiModal = () => {
      currentSettings = loadGlobalSettings();
      activeProvider = currentSettings.apiType || 'gemini';
      isCustomModeActive = false;
      renderModalFields();
      modalElem.style.display = 'flex';
    };

    const closeModal = () => { modalElem.style.display = 'none'; };
    if (closeBtn) closeBtn.onclick = closeModal;
    if (cancelBtn) cancelBtn.onclick = closeModal;
    modalElem.onclick = (e) => {
      if (e.target === modalElem) closeModal();
    };

    if (saveBtn) {
      saveBtn.onclick = () => {
        saveGlobalSettings(currentSettings);
        closeModal();
      };
    }
  }

  // 渲染并挂载全站顶部导航
  function mountGlobalNavbar() {
    // 若已注入过 global-top-navbar 则只刷新激活状态与状态药丸
    const existing = document.querySelector('.global-top-navbar');
    if (existing) {
      updateGlobalApiStatus();
      updateThemeDropdownUI();
      return;
    }

    // 移除任何遗留旧版 .top-navbar，确保统一渲染最新的完整导航栏
    const existingOldHeader = document.querySelector('header.top-navbar:not(.global-top-navbar)');
    if (existingOldHeader) {
      existingOldHeader.remove();
    }

    const active = getActiveTab();

    const nav = document.createElement('header');
    nav.className = 'global-top-navbar';
    nav.innerHTML = `
      <div class="global-nav-container">
        <!-- 品牌标识 -->
        <a href="/" class="global-brand-group">
          <div class="global-brand-icon">${SVGS.logo}</div>
          <div class="global-brand-text">
            <span>SEO Matrix Hub</span>
            <span class="global-brand-badge">PRO</span>
          </div>
        </a>

        <nav class="global-primary-nav" aria-label="主导航">
          <ul class="global-nav-links">
            <li class="global-nav-item ${active === 'home' ? 'active' : ''}">
              <a href="/" class="global-nav-link" ${active === 'home' ? 'aria-current="page"' : ''}>工作台</a>
            </li>
            ${NAV_GROUPS.map(group => renderNavGroup(group, active)).join('')}
            <li class="global-nav-item ${active === 'media' ? 'active' : ''}">
              <a href="/media/" class="global-nav-link" ${active === 'media' ? 'aria-current="page"' : ''}>媒体工坊</a>
            </li>
            <li class="global-nav-item ${active === 'kb' ? 'active' : ''}">
              <a href="/kb/" class="global-nav-link" ${active === 'kb' ? 'aria-current="page"' : ''}>资料库</a>
            </li>
            ${renderNavGroup(MORE_TOOLS_GROUP, active)}
          </ul>
        </nav>

        <!-- 右侧统一操作区 -->
        <div class="global-nav-actions">
          <!-- 全局 API 状态药丸 -->
          <div class="global-api-status-pill" id="global-api-pill-btn" title="配置全局大模型 API (全系统共享)">
            <div class="global-api-dot" id="global-api-dot"></div>
            <span id="global-api-status-text">API 配置</span>
          </div>

          <!-- 全局主题下拉框 -->
          <div class="global-theme-dropdown-wrap" id="global-theme-dropdown-wrap">
            <button id="global-theme-toggle-btn" type="button" class="global-theme-btn" title="切换系统质感主题">
              <span id="global-theme-cur-dot" class="global-theme-dot" style="background: var(--color-primary, #2563eb);"></span>
              <span id="global-theme-cur-name">雪瓷晶白</span>
              <span style="display: flex; align-items: center; width: 12px; height: 12px;">${SVGS.chevronDown}</span>
            </button>
            <div id="global-theme-dropdown-menu" class="global-theme-menu">
              <div class="global-theme-menu-header">系统质感主题</div>
              <div class="global-theme-item" data-theme="frost_pearl">
                <div class="global-theme-item-left">
                  <span class="global-theme-dot" style="background: #2563eb;"></span>
                  <span>雪瓷晶白</span>
                </div>
              </div>
              <div class="global-theme-item" data-theme="mint_galaxy">
                <div class="global-theme-item-left">
                  <span class="global-theme-dot" style="background: #2dd4bf;"></span>
                  <span>薄荷星云</span>
                </div>
              </div>
              <div class="global-theme-item" data-theme="sunset_amber">
                <div class="global-theme-item-left">
                  <span class="global-theme-dot" style="background: #f97316;"></span>
                  <span>落日晚霞</span>
                </div>
              </div>
              <div class="global-theme-item" data-theme="dreamy_blue">
                <div class="global-theme-item-left">
                  <span class="global-theme-dot" style="background: #38bdf8;"></span>
                  <span>星空深蓝</span>
                </div>
              </div>
              <div class="global-theme-item" data-theme="sakura_aurora">
                <div class="global-theme-item-left">
                  <span class="global-theme-dot" style="background: #f472b6;"></span>
                  <span>暮光落樱</span>
                </div>
              </div>
              <div class="global-theme-item" data-theme="obsidian_dark">
                <div class="global-theme-item-left">
                  <span class="global-theme-dot" style="background: #22d3ee;"></span>
                  <span>黑曜夜阑</span>
                </div>
              </div>
              <div class="global-theme-item" data-theme="gilded_night">
                <div class="global-theme-item-left">
                  <span class="global-theme-dot" style="background: #e0bf8d;"></span>
                  <span>曜金暗夜</span>
                </div>
              </div>
            </div>
          </div>

          <!-- 新建文章主 CTA -->
          <a href="/writer/" class="global-nav-cta-btn">
            ${SVGS.plus}
            <span>新建文章</span>
          </a>
        </div>
      </div>
    `;

    if (document.body) {
      document.body.prepend(nav);
    }

    createApiSettingsModal();
    bindNavbarEvents(nav);
    updateGlobalApiStatus();
    updateThemeDropdownUI();
  }

  function bindNavbarEvents(navElem) {
    const pillBtn = navElem.querySelector('#global-api-pill-btn');
    if (pillBtn) {
      pillBtn.onclick = () => {
        if (window.openGlobalApiModal) window.openGlobalApiModal();
      };
    }

    const themeToggleBtn = navElem.querySelector('#global-theme-toggle-btn');
    const themeMenu = navElem.querySelector('#global-theme-dropdown-menu');
    const hover = matchMedia('(any-hover: hover)');
    let activeGroup = null;
    let closeTimer;

    function closeGroup() {
      clearTimeout(closeTimer);
      if (!activeGroup) return;
      activeGroup.trigger.setAttribute('aria-expanded', 'false');
      activeGroup.panel.hidden = true;
      activeGroup = null;
    }

    navElem.querySelectorAll('.global-nav-group').forEach(group => {
      const trigger = group.querySelector('.global-nav-trigger');
      const panel = group.querySelector('.global-nav-panel');

      function openGroup(preview) {
        closeGroup();
        if (themeMenu) themeMenu.style.display = 'none';
        activeGroup = { group, trigger, panel, preview };
        trigger.setAttribute('aria-expanded', 'true');
        panel.hidden = false;
      }

      group.addEventListener('pointerenter', event => {
        if (!hover.matches || event.pointerType !== 'mouse') return;
        if (activeGroup?.group === group) {
          clearTimeout(closeTimer);
        } else if (!activeGroup?.panel.contains(document.activeElement)) {
          openGroup(true);
        }
      });

      group.addEventListener('pointerleave', event => {
        if (event.pointerType !== 'mouse' || activeGroup?.group !== group ||
            !activeGroup.preview || panel.contains(document.activeElement)) return;
        closeTimer = setTimeout(closeGroup, 140);
      });

      trigger.addEventListener('click', () => {
        if (activeGroup?.group !== group) openGroup(false);
        else if (activeGroup.preview) {
          clearTimeout(closeTimer);
          activeGroup.preview = false;
        } else closeGroup();
      });

      group.addEventListener('focusout', event => {
        if (activeGroup?.group === group && event.relatedTarget &&
            !group.contains(event.relatedTarget)) closeGroup();
      });

      panel.addEventListener('click', event => {
        if (event.target.closest('a')) closeGroup();
      });
    });

    document.addEventListener('click', event => {
      if (activeGroup && !activeGroup.group.contains(event.target)) closeGroup();
    });

    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || event.defaultPrevented || !activeGroup) return;
      if (activeGroup.panel.contains(document.activeElement)) activeGroup.trigger.focus();
      closeGroup();
    });

    if (themeToggleBtn && themeMenu) {
      themeToggleBtn.onclick = (e) => {
        e.stopPropagation();
        closeGroup();
        themeMenu.style.display = themeMenu.style.display === 'block' ? 'none' : 'block';
      };

      document.addEventListener('click', () => {
        themeMenu.style.display = 'none';
      });

      const themeItems = themeMenu.querySelectorAll('.global-theme-item');
      themeItems.forEach(item => {
        item.onclick = (e) => {
          e.stopPropagation();
          const targetTheme = item.getAttribute('data-theme');
          if (window.setGlobalTheme && targetTheme) {
            window.setGlobalTheme(targetTheme);
          }
          themeMenu.style.display = 'none';
          updateThemeDropdownUI(targetTheme);
        };
      });
    }

    const helpBtn = navElem.querySelector('#global-nav-help-btn');
    if (helpBtn) {
      helpBtn.onclick = (e) => {
        if (window.openHelpWidget) {
          e.preventDefault();
          window.openHelpWidget();
        }
      };
    }
  }

  function updateThemeDropdownUI(activeThemeId) {
    const theme = activeThemeId || (window.getGlobalTheme ? window.getGlobalTheme() : 'frost_pearl');
    const nameMap = {
      frost_pearl: { name: '雪瓷晶白', color: '#2563eb' },
      mint_galaxy: { name: '薄荷星云', color: '#2dd4bf' },
      sunset_amber: { name: '落日晚霞', color: '#f97316' },
      dreamy_blue: { name: '星空深蓝', color: '#38bdf8' },
      sakura_aurora: { name: '暮光落樱', color: '#f472b6' },
      obsidian_dark: { name: '黑曜夜阑', color: '#22d3ee' },
      gilded_night: { name: '曜金暗夜', color: '#e0bf8d' }
    };
    const info = nameMap[theme] || nameMap.frost_pearl;

    const nameElem = document.getElementById('global-theme-cur-name');
    const dotElem = document.getElementById('global-theme-cur-dot');
    if (nameElem) nameElem.innerText = info.name;
    if (dotElem) dotElem.style.background = info.color;

    document.querySelectorAll('.global-theme-item').forEach(item => {
      const itemTheme = item.getAttribute('data-theme');
      if (itemTheme === theme) {
        item.classList.add('active');
      } else {
        item.classList.remove('active');
      }
    });
  }

  // 监听广播与存储变化
  window.addEventListener('storage', (e) => {
    if (e.key === SETTINGS_KEY) {
      updateGlobalApiStatus();
    }
    if (e.key === 'app_global_theme') {
      updateThemeDropdownUI(e.newValue);
    }
  });

  window.addEventListener('app_theme_changed', (e) => {
    if (e.detail && e.detail.theme) {
      updateThemeDropdownUI(e.detail.theme);
    }
  });

  window.addEventListener('app_api_config_changed', () => {
    updateGlobalApiStatus();
  });

  function mountGlobalFooter() {
    if (document.getElementById('global-site-footer')) return;
    const path = window.location.pathname.toLowerCase();
    // /writer/ 为全屏 100vh 分栏编辑器，不追加底部滚动页脚以免影响工作区视口
    if (path.includes('/writer') || path.includes('/copilot')) return;

    // 清理页面原有旧版页脚，避免重复渲染
    document.querySelectorAll('footer.page-footer').forEach(el => el.remove());

    const footer = document.createElement('footer');
    footer.id = 'global-site-footer';
    footer.className = 'global-site-footer';
    footer.innerHTML = `
      <div class="global-footer-inner">
        <div class="global-footer-main">
          <div class="global-footer-copy">
            <p class="global-footer-lead">欢迎来到 PotSEO 内容增长工作台！好策略不如好工具，把重复耗时的 SEO 与内容运维做成顺手的自动化工作流。</p>
            <p>本站工具均围绕独立站与内容增长的真实工作场景打磨，覆盖询盘/订单倒推布局、存量内容诊断、GSC 流量提权、AI 辅助创作与视频无损剪辑，所有数据优先保存在本地浏览器，打开即用。</p>
            <p class="global-footer-scope">主要能力：独立站搭建，SEO运营，精通AI软件开发。</p>
            <p class="global-footer-bookmark">希望能帮到你的日常增长工作。收藏本站（<button type="button" class="global-footer-bookmark-btn" id="global-footer-bookmark-btn">Ctrl+D</button>）加入收藏</p>
          </div>
          <div class="global-footer-qr-wrap">
            <div class="global-footer-qr-box">
              <img src="/footer-qrcode.jpg" alt="微信扫码交流反馈" loading="lazy" />
            </div>
            <div class="global-footer-qr-caption">微信扫码 · 交流反馈</div>
          </div>
        </div>
        <div class="global-footer-bottom">
          <div class="global-footer-copyright">© 2026 PotSEO · SEO Matrix Hub</div>
          <div class="global-footer-links">
            <a href="/seo-planner/">询盘倒推</a>
            <a href="/writer/">智能写作</a>
            <a href="/health-check/">全站健检</a>
            <a href="/gsc-boost/">流量提权</a>
            <a href="/media/">媒体工坊</a>
            <a href="/prompt/">提示词反推</a>
            <a href="/help/">帮助中心</a>
            <button type="button" class="global-footer-api-link" id="global-footer-api-btn">API 配置</button>
          </div>
        </div>
      </div>
    `;

    if (document.body) {
      document.body.appendChild(footer);
    }

    const bookmarkBtn = footer.querySelector('#global-footer-bookmark-btn');
    if (bookmarkBtn) {
      bookmarkBtn.addEventListener('click', () => {
        const isMac = /mac/i.test(navigator.platform || navigator.userAgent || '');
        const shortcut = isMac ? 'Command + D' : 'Ctrl + D';
        alert(`请按键盘快捷键 ${shortcut} 将 PotSEO 加入浏览器收藏夹，方便随时回来使用。`);
      });
    }

    const apiBtn = footer.querySelector('#global-footer-api-btn');
    if (apiBtn) {
      apiBtn.addEventListener('click', () => {
        if (window.openGlobalApiModal) window.openGlobalApiModal();
      });
    }
  }

  ensureStyles();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      mountGlobalNavbar();
      mountGlobalFooter();
    });
  } else {
    mountGlobalNavbar();
    mountGlobalFooter();
  }
})();
