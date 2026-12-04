import React, { useState, useEffect } from 'react';
import HelpCenter from './HelpCenter';

export default function HeaderNav({ activeTab = 'home', onTabChange }) {
  const [showThemeMenu, setShowThemeMenu] = useState(false);
  const [showHelpCenter, setShowHelpCenter] = useState(false);
  const [currentTheme, setCurrentTheme] = useState(() => {
    return window.getGlobalTheme ? window.getGlobalTheme() : 'mint_galaxy';
  });

  useEffect(() => {
    const handleThemeChange = (e) => {
      if (e.detail && e.detail.theme) {
        setCurrentTheme(e.detail.theme);
      }
    };
    window.addEventListener('app_theme_changed', handleThemeChange);
    return () => window.removeEventListener('app_theme_changed', handleThemeChange);
  }, []);

  const handleSelectTheme = (themeId) => {
    if (window.setGlobalTheme) {
      window.setGlobalTheme(themeId);
    }
    setCurrentTheme(themeId);
    setShowThemeMenu(false);
  };

  const getThemeInfo = (id) => {
    switch (id) {
      case 'mint_galaxy': return { name: '薄荷星云', color: '#2dd4bf' };
      case 'sunset_amber': return { name: '落日晚霞', color: '#f97316' };
      case 'frost_pearl': return { name: '雪瓷晶白', color: '#2563eb' };
      case 'dreamy_blue': return { name: '星空深蓝', color: '#38bdf8' };
      case 'sakura_aurora': return { name: '暮光落樱', color: '#f472b6' };
      case 'obsidian_dark': return { name: '黑曜夜阑', color: '#22d3ee' };
      default: return { name: '系统主题', color: '#2dd4bf' };
    }
  };

  const currentThemeObj = getThemeInfo(currentTheme);

  const getHeaderTitle = () => {
    switch (activeTab) {
      case 'home': return '媒体创作工坊';
      case 'compressor': return '媒体画质与体积压缩';
      case 'watermark': return '智能水印工坊';
      case 'video_grid': return '多宫格拼贴工坊';
      case 'video_cropper': return '空间比例裁剪工坊';
      case 'video_splicer': return '视频序列拼接工坊';
      case 'video_fx': return '画中画与视频特效';
      default: return '媒体处理中心';
    }
  };

  const getHeaderDesc = () => {
    switch (activeTab) {
      case 'home': return '涵盖图片与视频全链路处理 · 智能擦除 · 构图拼贴 · 极速导出';
      case 'compressor': return '视觉无损降容 · WebP/MP4 格式互转 · 批量高速处理';
      case 'watermark': return '批量时间戳与水印 · 智能 Inpaint 擦除修补 · Delogo 动态消除';
      case 'video_grid': return '多宫格拼图与对比排版 · 四路分屏同屏同步合成';
      case 'video_cropper': return '9:16 竖屏与 1:1 比例裁剪 · 旋转翻转 · 高光区间精准截取';
      case 'video_splicer': return '多片段独立截取 · 自由序列重排 · 统一成片导出';
      case 'video_fx': return '画中画与 LOGO 叠加 · 36 款电影调色滤镜 · 动态花字';
      default: return '';
    }
  };

  return (
    <>
      <header style={{
        padding: '12px 0 10px 0',
        marginBottom: '16px',
        borderBottom: '1px solid var(--color-border)',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px'
      }}>
        {/* Top Row: Brand & Quick Portal Links */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px'
        }}>
          {/* Left Title & Back */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {activeTab !== 'home' ? (
              <button
                type="button"
                onClick={() => onTabChange && onTabChange('home')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '5px 10px',
                  borderRadius: '8px',
                  background: 'var(--color-surface-hover)',
                  color: 'var(--color-primary)',
                  border: '1px solid var(--color-border)',
                  fontSize: '12px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  transition: 'all 0.15s'
                }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>
                <span>返回大厅</span>
              </button>
            ) : null}

            <div>
              <h1 style={{
                fontSize: '17px',
                fontWeight: '700',
                color: 'var(--color-text-main)',
                margin: 0,
                display: 'flex',
                alignItems: 'center',
                gap: '7px',
                letterSpacing: '-0.01em'
              }}>
                {getHeaderTitle()}
              </h1>
              <p style={{
                fontSize: '11.5px',
                color: 'var(--color-text-muted)',
                margin: '2px 0 0 0'
              }}>
                {getHeaderDesc()}
              </p>
            </div>
          </div>

          {/* Right Action Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginLeft: 'auto', flexWrap: 'wrap' }}>
            {/* Theme Dropdown */}
            <div style={{ position: 'relative' }}>
              <button 
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '11px', padding: '4px 9px', display: 'flex', alignItems: 'center', gap: '5px' }}
                onClick={() => setShowThemeMenu(!showThemeMenu)}
                title="切换系统主题风格"
              >
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: currentThemeObj.color, display: 'inline-block' }}></span>
                <span>{currentThemeObj.name}</span>
                <svg style={{ width: '10px', height: '10px', opacity: 0.7 }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
              </button>

              {showThemeMenu && (
                <div style={{
                  position: 'absolute',
                  top: 'calc(100% + 6px)',
                  right: 0,
                  width: '160px',
                  background: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  borderRadius: '10px',
                  padding: '5px',
                  boxShadow: 'var(--color-shadow)',
                  zIndex: 1000,
                  backdropFilter: 'blur(20px)'
                }}>
                  <div style={{ fontSize: '10px', fontWeight: '700', color: 'var(--color-text-muted)', padding: '3px 6px', borderBottom: '1px solid var(--color-border)', marginBottom: '3px' }}>
                    外观主题
                  </div>
                  {[
                    { id: 'mint_galaxy', name: '薄荷星云', color: '#2dd4bf' },
                    { id: 'sunset_amber', name: '落日晚霞', color: '#f97316' },
                    { id: 'frost_pearl', name: '雪瓷晶白', color: '#2563eb' },
                    { id: 'dreamy_blue', name: '星空深蓝', color: '#38bdf8' },
                    { id: 'sakura_aurora', name: '暮光落樱', color: '#f472b6' },
                    { id: 'obsidian_dark', name: '黑曜夜阑', color: '#22d3ee' }
                  ].map(t => (
                    <div
                      key={t.id}
                      onClick={() => handleSelectTheme(t.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '6px',
                        padding: '5px 7px',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        color: 'var(--color-text-main)',
                        fontSize: '11.5px',
                        fontWeight: currentTheme === t.id ? '600' : '400',
                        background: currentTheme === t.id ? 'var(--color-surface-hover)' : 'transparent',
                        transition: 'all 0.15s'
                      }}
                      onMouseEnter={(e) => { if (currentTheme !== t.id) e.currentTarget.style.background = 'var(--color-surface-hover)'; }}
                      onMouseLeave={(e) => { if (currentTheme !== t.id) e.currentTarget.style.background = 'transparent'; }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: t.color }}></span>
                        <span>{t.name}</span>
                      </span>
                      {currentTheme === t.id && (
                        <svg style={{ width: '12px', height: '12px', stroke: 'var(--color-primary)' }} viewBox="0 0 24 24" fill="none" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              className="btn btn-sm help-center-trigger"
              onClick={() => setShowHelpCenter(true)}
              style={{ fontSize: '11px', padding: '4px 9px', display: 'flex', alignItems: 'center', gap: '4px' }}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
              <span>帮助中心</span>
            </button>
            <a href="/" className="btn btn-secondary btn-sm" style={{ textDecoration: 'none', fontSize: '11px', padding: '4px 8px', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg>
              <span>主控台</span>
            </a>
            <a href="/writer/" className="btn btn-secondary btn-sm" style={{ textDecoration: 'none', color: 'var(--color-primary)', fontSize: '11px', padding: '4px 8px', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
              <span>深度写作</span>
            </a>
          </div>
        </div>

        {/* Desktop-Only Top Scrollable Tabs Bar */}
        <div 
          className="desktop-top-tabs"
          style={{
            display: 'flex',
            background: 'var(--color-surface)',
            padding: '3px',
            borderRadius: '10px',
            border: '1px solid var(--color-border)',
            gap: '4px',
            width: '100%',
            overflowX: 'auto',
            WebkitOverflowScrolling: 'touch'
          }}
        >
          {/* 1. 首页 */}
          <button
            type="button"
            onClick={() => onTabChange && onTabChange('home')}
            style={{
              border: 'none',
              background: activeTab === 'home' ? 'var(--color-primary-gradient)' : 'transparent',
              color: activeTab === 'home' ? '#ffffff' : 'var(--color-text-sub)',
              padding: '6px 12px',
              borderRadius: '7px',
              fontSize: '12px',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.15s',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg>
            <span>工坊首页</span>
          </button>

          {/* 2. 批量压缩 */}
          <button
            type="button"
            onClick={() => onTabChange && onTabChange('compressor')}
            style={{
              border: 'none',
              background: activeTab === 'compressor' ? 'var(--color-primary-gradient)' : 'transparent',
              color: activeTab === 'compressor' ? '#ffffff' : 'var(--color-text-sub)',
              padding: '6px 12px',
              borderRadius: '7px',
              fontSize: '12px',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.15s',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>
            <span>批量压缩</span>
          </button>

          {/* 3. 水印工坊 */}
          <button
            type="button"
            onClick={() => onTabChange && onTabChange('watermark')}
            style={{
              border: 'none',
              background: activeTab === 'watermark' ? 'var(--color-primary-gradient)' : 'transparent',
              color: activeTab === 'watermark' ? '#ffffff' : 'var(--color-text-sub)',
              padding: '6px 12px',
              borderRadius: '7px',
              fontSize: '12px',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.15s',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"></path></svg>
            <span>水印工坊</span>
          </button>

          {/* 4. 多宫格拼图 */}
          <button
            type="button"
            onClick={() => onTabChange && onTabChange('video_grid')}
            style={{
              border: 'none',
              background: activeTab === 'video_grid' ? 'var(--color-primary-gradient)' : 'transparent',
              color: activeTab === 'video_grid' ? '#ffffff' : 'var(--color-text-sub)',
              padding: '6px 12px',
              borderRadius: '7px',
              fontSize: '12px',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.15s',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg>
            <span>多宫格拼图</span>
          </button>

          {/* 5. 比例裁剪 */}
          <button
            type="button"
            onClick={() => onTabChange && onTabChange('video_cropper')}
            style={{
              border: 'none',
              background: activeTab === 'video_cropper' ? 'var(--color-primary-gradient)' : 'transparent',
              color: activeTab === 'video_cropper' ? '#ffffff' : 'var(--color-text-sub)',
              padding: '6px 12px',
              borderRadius: '7px',
              fontSize: '12px',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.15s',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="6" cy="6" r="3"></circle><circle cx="6" cy="18" r="3"></circle><line x1="20" y1="4" x2="8.12" y2="15.88"></line><line x1="14.47" y1="14.48" x2="20" y2="20"></line><line x1="8.12" y1="8.12" x2="12" y2="12"></line></svg>
            <span>比例裁剪</span>
          </button>

          {/* 6. 视频裁切与拼接 */}
          <button
            type="button"
            onClick={() => onTabChange && onTabChange('video_splicer')}
            style={{
              border: 'none',
              background: activeTab === 'video_splicer' ? 'var(--color-primary-gradient)' : 'transparent',
              color: activeTab === 'video_splicer' ? '#ffffff' : 'var(--color-text-sub)',
              padding: '6px 12px',
              borderRadius: '7px',
              fontSize: '12px',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.15s',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18"></rect><line x1="7" y1="2" x2="7" y2="22"></line><line x1="17" y1="2" x2="17" y2="22"></line><line x1="2" y1="12" x2="22" y2="12"></line></svg>
            <span>视频拼接</span>
          </button>

          {/* 7. 特效与画中画 */}
          <button
            type="button"
            onClick={() => onTabChange && onTabChange('video_fx')}
            style={{
              border: 'none',
              background: activeTab === 'video_fx' ? 'var(--color-primary-gradient)' : 'transparent',
              color: activeTab === 'video_fx' ? '#ffffff' : 'var(--color-text-sub)',
              padding: '6px 12px',
              borderRadius: '7px',
              fontSize: '12px',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.15s',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="23 7 16 12 23 17 23 7"></polygon><rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect></svg>
            <span>画中画特效</span>
          </button>
        </div>
      </header>

      {/* MOBILE FIXED BOTTOM TABBAR */}
      <nav className="mobile-bottom-tabbar">
        <button 
          type="button"
          className={`bottom-tab-item ${activeTab === 'home' ? 'active green' : ''}`}
          onClick={() => onTabChange && onTabChange('home')}
        >
          <span className="bottom-tab-icon">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path></svg>
          </span>
          <span className="bottom-tab-label">首页</span>
        </button>

        <button 
          type="button"
          className={`bottom-tab-item ${activeTab === 'compressor' ? 'active green' : ''}`}
          onClick={() => onTabChange && onTabChange('compressor')}
        >
          <span className="bottom-tab-icon">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>
          </span>
          <span className="bottom-tab-label">压缩</span>
        </button>

        <button 
          type="button"
          className={`bottom-tab-item ${activeTab === 'watermark' ? 'active green' : ''}`}
          onClick={() => onTabChange && onTabChange('watermark')}
        >
          <span className="bottom-tab-icon">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"></path></svg>
          </span>
          <span className="bottom-tab-label">水印</span>
        </button>

        <button 
          type="button"
          className={`bottom-tab-item ${activeTab === 'video_grid' ? 'active pink' : ''}`}
          onClick={() => onTabChange && onTabChange('video_grid')}
        >
          <span className="bottom-tab-icon">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg>
          </span>
          <span className="bottom-tab-label">拼图</span>
        </button>

        <button 
          type="button"
          className={`bottom-tab-item ${activeTab === 'video_cropper' ? 'active indigo' : ''}`}
          onClick={() => onTabChange && onTabChange('video_cropper')}
        >
          <span className="bottom-tab-icon">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="6" cy="6" r="3"></circle><circle cx="6" cy="18" r="3"></circle><line x1="20" y1="4" x2="8.12" y2="15.88"></line></svg>
          </span>
          <span className="bottom-tab-label">裁剪</span>
        </button>

        <button 
          type="button"
          className={`bottom-tab-item ${activeTab === 'video_splicer' ? 'active cyan' : ''}`}
          onClick={() => onTabChange && onTabChange('video_splicer')}
        >
          <span className="bottom-tab-icon">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18"></rect></svg>
          </span>
          <span className="bottom-tab-label">拼接</span>
        </button>

        <button 
          type="button"
          className={`bottom-tab-item ${activeTab === 'video_fx' ? 'active purple' : ''}`}
          onClick={() => onTabChange && onTabChange('video_fx')}
        >
          <span className="bottom-tab-icon">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="23 7 16 12 23 17 23 7"></polygon></svg>
          </span>
          <span className="bottom-tab-label">特效</span>
        </button>
      </nav>

      <button
        type="button"
        className="mobile-help-fab"
        onClick={() => setShowHelpCenter(true)}
        aria-label="打开帮助中心"
        title="系统使用说明"
      >
        <span>?</span>
        <small>帮助</small>
      </button>

      <HelpCenter
        open={showHelpCenter}
        activeTab={activeTab}
        onClose={() => setShowHelpCenter(false)}
        onGoToTool={(tool) => onTabChange && onTabChange(tool)}
      />
    </>
  );
}
