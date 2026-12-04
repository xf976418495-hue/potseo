/**
 * GLOBAL THEME ENGINE - 全系统多主题动态切换引擎
 * 具备 6 套大厂级质感主题（雪瓷晶白、落日暖橘、薄荷星云、星空深蓝、暮光落樱、黑曜极客）
 * 支持：全站组件自适应、深浅色无缝切换、DOM 变量强力穿透直写、跨标签页实时同步
 */

(function () {
  const THEME_STORAGE_KEY = 'app_global_theme';
  const BROADCAST_CHANNEL_NAME = 'app_global_theme_channel';

  const PALETTE_SVG = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.563-2.512 5.563-5.563C22 6.5 17.5 2 12 2z"/></svg>`;
  const CHECK_SVG = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
  const CLOSE_SVG = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;

  const THEMES_CONFIG = {
    frost_pearl: {
      id: 'frost_pearl',
      name: '雪瓷晶白',
      desc: '珍珠晶透 · 极简亮色',
      preview: 'linear-gradient(135deg, #ffffff, #e2e8f0)',
      color: '#2563eb',
      isLight: true,
      vars: {
        '--color-bg': '#f8fafc',
        '--color-surface': 'rgba(255, 255, 255, 0.88)',
        '--color-surface-hover': 'rgba(248, 250, 252, 0.98)',
        '--color-surface-card': 'rgba(255, 255, 255, 0.94)',
        '--color-border': 'rgba(226, 232, 240, 0.9)',
        '--color-border-hover': 'rgba(37, 99, 235, 0.45)',
        '--color-primary': '#2563eb',
        '--color-primary-glow': 'rgba(37, 99, 235, 0.2)',
        '--color-primary-gradient': 'linear-gradient(135deg, #3b82f6 0%, #2563eb 50%, #1d4ed8 100%)',
        '--color-secondary': '#0ea5e9',
        '--color-accent': '#6366f1',
        '--color-text-main': '#0f172a',
        '--color-text-primary': '#0f172a',
        '--color-text-sub': '#334155',
        '--color-text-secondary': '#475569',
        '--color-text-muted': '#64748b',
        '--color-shadow': '0 10px 30px rgba(15, 23, 42, 0.08)',
        '--color-shadow-sm': '0 2px 8px rgba(15, 23, 42, 0.05)',
        '--color-bg-app': '#f8fafc',
        '--color-bg-card': 'rgba(255, 255, 255, 0.94)',
        '--color-card-bg': 'rgba(255, 255, 255, 0.94)',
        '--color-bg-sidebar': 'rgba(255, 255, 255, 0.96)',
        '--theme-bg-image': "url('/frost_pearl_bg.webp')",
        '--theme-bg-gradient': 'radial-gradient(circle at 50% 5%, rgba(255, 255, 255, 0.9) 0%, rgba(241, 245, 249, 0.88) 45%, rgba(226, 232, 240, 0.92) 100%)'
      }
    },
    mint_galaxy: {
      id: 'mint_galaxy',
      name: '薄荷星云',
      desc: '通透碧玺 · 梦幻微光',
      preview: 'linear-gradient(135deg, #2dd4bf, #06b6d4)',
      color: '#2dd4bf',
      isLight: false,
      vars: {
        '--color-bg': '#061922',
        '--color-surface': 'rgba(8, 38, 50, 0.76)',
        '--color-surface-hover': 'rgba(12, 54, 72, 0.88)',
        '--color-surface-card': 'rgba(6, 28, 38, 0.78)',
        '--color-border': 'rgba(94, 234, 212, 0.25)',
        '--color-border-hover': 'rgba(94, 234, 212, 0.65)',
        '--color-primary': '#2dd4bf',
        '--color-primary-glow': 'rgba(45, 212, 191, 0.45)',
        '--color-primary-gradient': 'linear-gradient(135deg, #2dd4bf 0%, #14b8a6 45%, #06b6d4 100%)',
        '--color-secondary': '#06b6d4',
        '--color-accent': '#38bdf8',
        '--color-text-main': '#ffffff',
        '--color-text-primary': '#ffffff',
        '--color-text-sub': '#ccfbf1',
        '--color-text-secondary': '#99f6e4',
        '--color-text-muted': '#5eead4',
        '--color-shadow': '0 16px 40px rgba(2, 14, 20, 0.65)',
        '--color-shadow-sm': '0 4px 12px rgba(2, 14, 20, 0.45)',
        '--color-bg-app': '#061922',
        '--color-bg-card': 'rgba(6, 28, 38, 0.78)',
        '--color-card-bg': 'rgba(6, 28, 38, 0.78)',
        '--color-bg-sidebar': 'rgba(8, 38, 50, 0.88)',
        '--theme-bg-image': "url('/mint_galaxy_bg.webp')",
        '--theme-bg-gradient': 'radial-gradient(circle at 50% 12%, rgba(45, 212, 191, 0.28) 0%, rgba(6, 182, 212, 0.16) 38%, rgba(6, 25, 34, 0.76) 100%)'
      }
    },
    sunset_amber: {
      id: 'sunset_amber',
      name: '落日晚霞',
      desc: '晚霞暖橘 · 琥珀霞光',
      preview: 'linear-gradient(135deg, #fb923c, #ea580c)',
      color: '#f97316',
      isLight: false,
      vars: {
        '--color-bg': '#180a05',
        '--color-surface': 'rgba(36, 14, 8, 0.76)',
        '--color-surface-hover': 'rgba(52, 20, 12, 0.88)',
        '--color-surface-card': 'rgba(26, 10, 6, 0.78)',
        '--color-border': 'rgba(251, 146, 60, 0.22)',
        '--color-border-hover': 'rgba(251, 146, 60, 0.55)',
        '--color-primary': '#f97316',
        '--color-primary-glow': 'rgba(249, 115, 22, 0.35)',
        '--color-primary-gradient': 'linear-gradient(135deg, #fb923c 0%, #ea580c 100%)',
        '--color-secondary': '#f43f5e',
        '--color-accent': '#fbbf24',
        '--color-text-main': '#f8fafc',
        '--color-text-primary': '#f8fafc',
        '--color-text-sub': '#ffedd5',
        '--color-text-secondary': '#fed7aa',
        '--color-text-muted': '#fdba74',
        '--color-shadow': '0 16px 40px rgba(18, 6, 3, 0.65)',
        '--color-shadow-sm': '0 4px 12px rgba(18, 6, 3, 0.45)',
        '--color-bg-app': '#180a05',
        '--color-bg-card': 'rgba(26, 10, 6, 0.78)',
        '--color-card-bg': 'rgba(26, 10, 6, 0.78)',
        '--color-bg-sidebar': 'rgba(36, 14, 8, 0.88)',
        '--theme-bg-image': "url('/sunset_amber_bg.webp')",
        '--theme-bg-gradient': 'radial-gradient(circle at 50% 12%, rgba(249, 115, 22, 0.22) 0%, rgba(234, 88, 12, 0.12) 40%, rgba(24, 10, 5, 0.82) 100%)'
      }
    },
    dreamy_blue: {
      id: 'dreamy_blue',
      name: '星空深蓝',
      desc: '极光天蓝 · 科技蓝晶',
      preview: 'linear-gradient(135deg, #38bdf8, #2563eb)',
      color: '#38bdf8',
      isLight: false,
      vars: {
        '--color-bg': '#061224',
        '--color-surface': 'rgba(10, 26, 48, 0.76)',
        '--color-surface-hover': 'rgba(16, 38, 70, 0.88)',
        '--color-surface-card': 'rgba(8, 20, 38, 0.78)',
        '--color-border': 'rgba(56, 189, 248, 0.22)',
        '--color-border-hover': 'rgba(56, 189, 248, 0.55)',
        '--color-primary': '#38bdf8',
        '--color-primary-glow': 'rgba(56, 189, 248, 0.38)',
        '--color-primary-gradient': 'linear-gradient(135deg, #38bdf8 0%, #2563eb 100%)',
        '--color-secondary': '#3b82f6',
        '--color-accent': '#818cf8',
        '--color-text-main': '#f8fafc',
        '--color-text-primary': '#f8fafc',
        '--color-text-sub': '#e0f2fe',
        '--color-text-secondary': '#bae6fd',
        '--color-text-muted': '#7dd3fc',
        '--color-shadow': '0 16px 40px rgba(4, 12, 26, 0.65)',
        '--color-shadow-sm': '0 4px 12px rgba(4, 12, 26, 0.45)',
        '--color-bg-app': '#061224',
        '--color-bg-card': 'rgba(8, 20, 38, 0.78)',
        '--color-card-bg': 'rgba(8, 20, 38, 0.78)',
        '--color-bg-sidebar': 'rgba(10, 26, 48, 0.88)',
        '--theme-bg-image': "url('/dreamy_blue_bg.webp')",
        '--theme-bg-gradient': 'radial-gradient(circle at 50% 12%, rgba(56, 189, 248, 0.22) 0%, rgba(37, 99, 235, 0.12) 40%, rgba(6, 18, 36, 0.85) 100%)'
      }
    },
    sakura_aurora: {
      id: 'sakura_aurora',
      name: '暮光落樱',
      desc: '粉紫霞彩 · 樱晶质感',
      preview: 'linear-gradient(135deg, #f472b6, #c084fc)',
      color: '#f472b6',
      isLight: false,
      vars: {
        '--color-bg': '#1a0a17',
        '--color-surface': 'rgba(38, 14, 34, 0.76)',
        '--color-surface-hover': 'rgba(54, 20, 48, 0.88)',
        '--color-surface-card': 'rgba(28, 10, 25, 0.78)',
        '--color-border': 'rgba(244, 114, 182, 0.22)',
        '--color-border-hover': 'rgba(244, 114, 182, 0.55)',
        '--color-primary': '#f472b6',
        '--color-primary-glow': 'rgba(244, 114, 182, 0.38)',
        '--color-primary-gradient': 'linear-gradient(135deg, #f472b6 0%, #c084fc 100%)',
        '--color-secondary': '#ec4899',
        '--color-accent': '#e879f9',
        '--color-text-main': '#f8fafc',
        '--color-text-primary': '#f8fafc',
        '--color-text-sub': '#fce7f3',
        '--color-text-secondary': '#fbcfe8',
        '--color-text-muted': '#f472b6',
        '--color-shadow': '0 16px 40px rgba(22, 6, 19, 0.65)',
        '--color-shadow-sm': '0 4px 12px rgba(22, 6, 19, 0.45)',
        '--color-bg-app': '#1a0a17',
        '--color-bg-card': 'rgba(28, 10, 25, 0.78)',
        '--color-card-bg': 'rgba(28, 10, 25, 0.78)',
        '--color-bg-sidebar': 'rgba(38, 14, 34, 0.88)',
        '--theme-bg-image': "url('/sakura_aurora_bg.webp')",
        '--theme-bg-gradient': 'radial-gradient(circle at 50% 12%, rgba(244, 114, 182, 0.22) 0%, rgba(192, 132, 252, 0.12) 40%, rgba(26, 10, 23, 0.85) 100%)'
      }
    },
    obsidian_dark: {
      id: 'obsidian_dark',
      name: '黑曜夜阑',
      desc: '黑曜碳晶 · 极客冷灰',
      preview: 'linear-gradient(135deg, #22d3ee, #3b82f6)',
      color: '#22d3ee',
      isLight: false,
      vars: {
        '--color-bg': '#090d16',
        '--color-surface': 'rgba(15, 21, 34, 0.76)',
        '--color-surface-hover': 'rgba(24, 33, 52, 0.86)',
        '--color-surface-card': 'rgba(12, 16, 27, 0.72)',
        '--color-border': 'rgba(148, 163, 184, 0.18)',
        '--color-border-hover': 'rgba(34, 211, 238, 0.55)',
        '--color-primary': '#22d3ee',
        '--color-primary-glow': 'rgba(34, 211, 238, 0.35)',
        '--color-primary-gradient': 'linear-gradient(135deg, #22d3ee 0%, #3b82f6 100%)',
        '--color-secondary': '#0ea5e9',
        '--color-accent': '#38bdf8',
        '--color-text-main': '#f8fafc',
        '--color-text-primary': '#f8fafc',
        '--color-text-sub': '#e2e8f0',
        '--color-text-secondary': '#cbd5e1',
        '--color-text-muted': '#94a3b8',
        '--color-shadow': '0 16px 40px rgba(4, 7, 14, 0.7)',
        '--color-shadow-sm': '0 4px 12px rgba(4, 7, 14, 0.5)',
        '--color-bg-app': '#090d16',
        '--color-bg-card': 'rgba(12, 16, 27, 0.72)',
        '--color-card-bg': 'rgba(12, 16, 27, 0.72)',
        '--color-bg-sidebar': 'rgba(15, 21, 34, 0.86)',
        '--theme-bg-image': "url('/obsidian_dark_bg.webp')",
        '--theme-bg-gradient': 'radial-gradient(circle at 50% 12%, rgba(34, 211, 238, 0.18) 0%, rgba(59, 130, 246, 0.08) 42%, rgba(9, 13, 22, 0.88) 100%)'
      }
    },
    gilded_night: {
      id: 'gilded_night',
      name: '曜金暗夜',
      desc: '暖黑底色 · 香槟金点缀',
      preview: 'linear-gradient(135deg, #1d1a17, #e0bf8d)',
      color: '#e0bf8d',
      isLight: false,
      vars: {
        '--color-bg': '#100f0e',
        '--color-surface': 'rgba(29, 26, 23, 0.92)',
        '--color-surface-hover': 'rgba(49, 42, 34, 0.96)',
        '--color-surface-card': 'rgba(24, 22, 20, 0.95)',
        '--color-border': 'rgba(194, 166, 127, 0.23)',
        '--color-border-hover': 'rgba(224, 191, 141, 0.72)',
        '--color-primary': '#e0bf8d',
        '--color-primary-glow': 'rgba(224, 191, 141, 0.23)',
        '--color-primary-gradient': 'linear-gradient(135deg, #f4dfbd 0%, #d1aa78 100%)',
        '--color-secondary': '#be9a69',
        '--color-accent': '#f0d3a4',
        '--color-text-main': '#f8f2e9',
        '--color-text-primary': '#f8f2e9',
        '--color-text-sub': '#e9dfd1',
        '--color-text-secondary': '#c9bfb0',
        '--color-text-muted': '#a99e90',
        '--color-text-on-primary': '#24180f',
        '--color-shadow': '0 14px 34px rgba(0, 0, 0, 0.42)',
        '--color-shadow-sm': '0 4px 12px rgba(0, 0, 0, 0.32)',
        '--color-bg-app': '#100f0e',
        '--color-bg-card': 'rgba(24, 22, 20, 0.95)',
        '--color-card-bg': 'rgba(24, 22, 20, 0.95)',
        '--color-bg-sidebar': 'rgba(27, 24, 21, 0.98)',
        '--theme-bg-image': 'none',
        '--theme-bg-gradient': 'radial-gradient(ellipse at 65% 0%, #35281c, #171412 44%, #100f0e 74%)'
      }
    }
  };

  const ALL_THEMES = Object.values(THEMES_CONFIG);

  // 兼容早期子系统使用的另一套设计变量命名，避免只切换页面背景、
  // 卡片和文字仍停留在旧主题。以内联 !important 写入，防止被子应用
  // 较晚加载的 :root 默认值重新覆盖。
  function getCompatibilityVars(config) {
    const vars = config.vars;
    return {
      '--bg-main': vars['--color-bg'],
      '--bg-card': vars['--color-surface-card'],
      '--bg-card-hover': vars['--color-surface-hover'],
      '--bg-glass': vars['--color-surface'],
      '--border-color': vars['--color-border'],
      '--border-glow': vars['--color-primary-glow'],
      '--border-active': vars['--color-border-hover'],
      '--primary': vars['--color-primary'],
      '--primary-hover': vars['--color-secondary'],
      '--primary-glow': vars['--color-primary-glow'],
      '--secondary': vars['--color-secondary'],
      '--text-main': vars['--color-text-main'],
      '--text-muted': vars['--color-text-secondary'],
      '--text-dim': vars['--color-text-muted'],
      '--color-border-focus': vars['--color-border-hover'],
      '--color-primary-light': vars['--color-accent'],
      '--color-primary-dark': vars['--color-secondary'],
      '--color-text-on-primary': vars['--color-text-on-primary'] || '#ffffff'
    };
  }

  // 1. 获取当前持久化主题（默认使用 mint_galaxy 薄荷星云）
  function getGlobalTheme() {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved && THEMES_CONFIG[saved]) return saved;
      return 'mint_galaxy';
    } catch (e) {
      return 'mint_galaxy';
    }
  }

  // 2. 应用主题到 DOM
  function applyThemeToDOM(themeId) {
    const validTheme = THEMES_CONFIG[themeId] ? themeId : 'mint_galaxy';
    const config = THEMES_CONFIG[validTheme];

    document.documentElement.setAttribute('data-theme', validTheme);
    document.documentElement.setAttribute('data-theme-tone', config.isLight ? 'light' : 'dark');
    document.documentElement.dataset.theme = validTheme;
    document.documentElement.style.colorScheme = config.isLight ? 'light' : 'dark';
    if (document.body) {
      document.body.setAttribute('data-theme', validTheme);
      document.body.setAttribute('data-theme-tone', config.isLight ? 'light' : 'dark');
      document.body.dataset.theme = validTheme;
    }

    if (config.vars) {
      const appliedVars = { ...config.vars, ...getCompatibilityVars(config) };
      Object.entries(appliedVars).forEach(([prop, val]) => {
        document.documentElement.style.setProperty(prop, val, 'important');
        if (document.body) {
          document.body.style.setProperty(prop, val, 'important');
        }
      });

      if (document.body) {
        document.body.style.setProperty('color', config.vars['--color-text-main'], 'important');
      }
    }

    if (!document.getElementById('global-theme-stylesheet')) {
      const link = document.createElement('link');
      link.id = 'global-theme-stylesheet';
      link.rel = 'stylesheet';
      link.href = '/global-theme.css';
      document.head.appendChild(link);
    }

    try {
      window.dispatchEvent(new CustomEvent('app_theme_changed', { detail: { theme: validTheme, config } }));
    } catch (e) {}

    updateFloatButtonText(validTheme);
    updateModalActiveState(validTheme);
    updateTopNavElementText(validTheme);
  }

  function updateTopNavElementText(themeId) {
    const themeIcon = document.getElementById('top-nav-theme-icon');
    const themeName = document.getElementById('top-nav-theme-name');
    const current = THEMES_CONFIG[themeId] || THEMES_CONFIG.frost_pearl;
    if (themeName) themeName.innerText = current.name;
    if (themeIcon) {
      themeIcon.innerHTML = `<span style="width: 10px; height: 10px; border-radius: 50%; background: ${current.color}; display: inline-block; box-shadow: 0 0 6px ${current.color};"></span>`;
    }
  }

  // 3. 设置并广播新主题
  function setGlobalTheme(themeId) {
    const validTheme = THEMES_CONFIG[themeId] ? themeId : 'frost_pearl';
    try {
      localStorage.setItem(THEME_STORAGE_KEY, validTheme);
    } catch (e) {
      console.warn('localStorage not available', e);
    }

    applyThemeToDOM(validTheme);

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        bc.postMessage({ theme: validTheme });
        bc.close();
      } catch (e) {}
    }
  }

  window.setGlobalTheme = setGlobalTheme;
  window.getGlobalTheme = getGlobalTheme;
  window.ALL_THEMES = ALL_THEMES;
  window.THEMES_CONFIG = THEMES_CONFIG;

  window.addEventListener('storage', (e) => {
    if (e.key === THEME_STORAGE_KEY && e.newValue) {
      applyThemeToDOM(e.newValue);
    }
  });

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      bc.onmessage = (event) => {
        if (event.data && event.data.theme) {
          applyThemeToDOM(event.data.theme);
        }
      };
    } catch (e) {}
  }

  const UTILITY_POSITION_KEY = 'potseo_utility_dock_position';

  function mountUtilityDock(item) {
    let dock = document.getElementById('potseo-utility-dock');
    if (!dock) {
      dock = document.createElement('div');
      dock.id = 'potseo-utility-dock';
      dock.innerHTML = '<button type="button" class="utility-drag-handle" aria-label="移动浮动工具，使用上下方向键或点击换位置" title="拖动调整位置，也可点击换位置">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">' +
        '<circle cx="7" cy="9" r="1.4"/><circle cx="12" cy="9" r="1.4"/><circle cx="17" cy="9" r="1.4"/>' +
        '<circle cx="7" cy="15" r="1.4"/><circle cx="12" cy="15" r="1.4"/><circle cx="17" cy="15" r="1.4"/>' +
        '</svg></button><span class="utility-position-status" aria-live="polite"></span>';
      document.body.appendChild(dock);
      bindUtilityDrag(dock);
    }
    if (item.id === 'global-theme-float-container') dock.prepend(item);
    else dock.querySelector('.utility-drag-handle').before(item);
  }

  function bindUtilityDrag(dock) {
    const handle = dock.querySelector('.utility-drag-handle');
    const status = dock.querySelector('.utility-position-status');
    const edge = 12;
    let fraction = 0.5;
    let drag;
    let suppressClick = false;
    try {
      const saved = Number.parseFloat(localStorage.getItem(UTILITY_POSITION_KEY));
      if (Number.isFinite(saved)) fraction = Math.min(1, Math.max(0, saved));
    } catch {}

    function availableTravel() {
      return Math.max(0, window.innerHeight - dock.offsetHeight - edge * 2);
    }

    function positionDock() {
      dock.style.setProperty('--utility-top', Math.round(edge + availableTravel() * fraction) + 'px');
    }

    function moveTo(top) {
      const travel = availableTravel();
      if (travel > 0) fraction = Math.min(1, Math.max(0, (top - edge) / travel));
      positionDock();
    }

    function savePosition() {
      try { localStorage.setItem(UTILITY_POSITION_KEY, String(fraction)); } catch {}
      status.textContent = fraction < 0.33 ? '浮动工具位于右上' : fraction > 0.66 ? '浮动工具位于右下' : '浮动工具位于右侧中部';
    }

    handle.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      suppressClick = false;
      drag = { y: event.clientY, top: dock.getBoundingClientRect().top, moved: false };
      handle.setPointerCapture(event.pointerId);
    });

    handle.addEventListener('pointermove', event => {
      if (!drag || !handle.hasPointerCapture(event.pointerId)) return;
      const distance = event.clientY - drag.y;
      if (!drag.moved && Math.abs(distance) < 4) return;
      drag.moved = true;
      handle.classList.add('dragging');
      moveTo(drag.top + distance);
    });

    handle.addEventListener('lostpointercapture', () => {
      if (drag?.moved) {
        suppressClick = true;
        savePosition();
      }
      drag = undefined;
      handle.classList.remove('dragging');
    });

    handle.addEventListener('click', event => {
      if (suppressClick && event.detail !== 0) {
        suppressClick = false;
        return;
      }
      fraction = fraction < 0.25 ? 0.5 : fraction < 0.75 ? 0.9 : 0.1;
      positionDock();
      savePosition();
    });

    handle.addEventListener('keydown', event => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      moveTo(dock.getBoundingClientRect().top + (event.key === 'ArrowUp' ? -20 : 20));
      savePosition();
    });

    window.addEventListener('resize', positionDock);
    if ('ResizeObserver' in window) new ResizeObserver(positionDock).observe(dock);
    positionDock();
  }

  window.mountPotseoUtility = mountUtilityDock;

  let modalElement = null;
  let floatBtnElement = null;

  const initialTheme = getGlobalTheme();
  applyThemeToDOM(initialTheme);

  function updateFloatButtonText(themeId) {
    if (!floatBtnElement) return;
    const current = THEMES_CONFIG[themeId] || THEMES_CONFIG.mint_galaxy;
    floatBtnElement.title = '主题：' + current.name;
    floatBtnElement.setAttribute('aria-label', '切换主题，当前为' + current.name);
  }

  function updateModalActiveState(themeId) {
    if (!modalElement) return;
    const cards = modalElement.querySelectorAll('.theme-item-card');
    cards.forEach(card => {
      const cardTheme = card.getAttribute('data-theme-id');
      card.setAttribute('aria-pressed', String(cardTheme === themeId));
      if (cardTheme === themeId) {
        card.classList.add('active');
        const tag = card.querySelector('.theme-active-tag');
        if (tag) tag.style.display = 'flex';
      } else {
        card.classList.remove('active');
        const tag = card.querySelector('.theme-active-tag');
        if (tag) tag.style.display = 'none';
      }
    });
  }

  function createThemeSwitcherUI() {
    if (document.getElementById('global-theme-float-container')) return;
    if (window.__DISABLE_THEME_FLOAT__) return;

    const currentTheme = getGlobalTheme();

    const container = document.createElement('div');
    container.id = 'global-theme-float-container';

    const btn = document.createElement('button');
    btn.className = 'global-theme-float-btn';
    btn.type = 'button';
    btn.innerHTML = PALETTE_SVG;
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'global-theme-palette');
    floatBtnElement = btn;
    updateFloatButtonText(currentTheme);

    const modal = document.createElement('div');
    modal.id = 'global-theme-palette';
    modal.className = 'global-theme-palette-modal';
    modal.style.display = 'none';
    modalElement = modal;

    modal.innerHTML = `
      <div class="theme-modal-header">
        <div class="theme-modal-title">
          ${PALETTE_SVG}
          <span>主题偏好</span>
        </div>
        <button type="button" style="background:transparent;border:none;color:var(--color-text-sub);cursor:pointer;display:flex;align-items:center;justify-content:center;padding:2px;border-radius:4px;" id="theme-modal-close-btn" aria-label="关闭主题面板">${CLOSE_SVG}</button>
      </div>
      <div class="theme-grid-list">
        ${ALL_THEMES.map(t => `
          <button type="button" class="theme-item-card ${t.id === currentTheme ? 'active' : ''}" data-theme-id="${t.id}" aria-pressed="${t.id === currentTheme}">
            <span class="theme-item-left">
              <span class="theme-color-preview-circle" style="background: ${t.preview};"></span>
              <span class="theme-item-info">
                <strong>${t.name}</strong>
                <span>${t.desc}</span>
              </span>
            </span>
            <span class="theme-active-tag" style="display: ${t.id === currentTheme ? 'flex' : 'none'};">${CHECK_SVG}</span>
          </button>
        `).join('')}
      </div>
    `;

    function showPalette(open) {
      modal.style.display = open ? 'flex' : 'none';
      btn.setAttribute('aria-expanded', String(open));
    }

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      showPalette(modal.style.display === 'none');
    });

    const closeBtn = modal.querySelector('#theme-modal-close-btn');
    if (closeBtn) {
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        showPalette(false);
        btn.focus();
      });
    }

    const cards = modal.querySelectorAll('.theme-item-card');
    cards.forEach(card => {
      card.addEventListener('click', (e) => {
        e.stopPropagation();
        const themeId = card.getAttribute('data-theme-id');
        setGlobalTheme(themeId);
      });
    });

    document.addEventListener('click', (e) => {
      if (!container.contains(e.target)) {
        showPalette(false);
      }
    });

    container.appendChild(btn);
    container.appendChild(modal);
    container.addEventListener('keydown', event => {
      if (event.key === 'Escape' && modal.style.display !== 'none') {
        showPalette(false);
        btn.focus();
      }
    });
    mountUtilityDock(container);
    const help = document.getElementById('potseo-help-widget');
    if (help) mountUtilityDock(help);
  }

  // 立即在脚本执行阶段应用主题，消除任何闪烁
  if (typeof document !== 'undefined' && document.documentElement) {
    try {
      applyThemeToDOM(getGlobalTheme());
    } catch (e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      createThemeSwitcherUI();
      applyThemeToDOM(getGlobalTheme());
    });
  } else {
    createThemeSwitcherUI();
    applyThemeToDOM(getGlobalTheme());
  }
})();
