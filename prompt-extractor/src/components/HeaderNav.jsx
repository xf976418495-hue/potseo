import React, { useState, useEffect, useRef } from 'react';

export default function HeaderNav({ totalExtracted = 0, onOpenApiSettings }) {
  const [isThemeOpen, setIsThemeOpen] = useState(false);
  const [currentThemeId, setCurrentThemeId] = useState('mint_galaxy');
  const dropdownRef = useRef(null);

  useEffect(() => {
    if (window.getGlobalTheme) {
      setCurrentThemeId(window.getGlobalTheme());
    }

    const handleThemeChanged = (e) => {
      if (e.detail && e.detail.theme) {
        setCurrentThemeId(e.detail.theme);
      }
    };

    window.addEventListener('app_theme_changed', handleThemeChanged);
    return () => {
      window.removeEventListener('app_theme_changed', handleThemeChanged);
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsThemeOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectTheme = (themeId) => {
    if (window.setGlobalTheme) {
      window.setGlobalTheme(themeId);
    }
    setCurrentThemeId(themeId);
    setIsThemeOpen(false);
  };

  const themesList = [
    { id: 'mint_galaxy', name: '薄荷星云', color: '#2dd4bf' },
    { id: 'sunset_amber', name: '落日晚霞', color: '#f97316' },
    { id: 'frost_pearl', name: '雪瓷晶白', color: '#2563eb' },
    { id: 'dreamy_blue', name: '星空深蓝', color: '#38bdf8' },
    { id: 'sakura_aurora', name: '暮光落樱', color: '#f472b6' },
    { id: 'obsidian_dark', name: '黑曜夜阑', color: '#22d3ee' }
  ];

  const activeThemeObj = themesList.find(t => t.id === currentThemeId) || themesList[0];

  return (
    <header className="glass-panel nav-header">
      <a href="/" className="brand-title" style={{ textDecoration: 'none' }}>
        <div className="brand-icon" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--color-primary-gradient)' }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"></path></svg>
        </div>
        <div className="brand-text">
          <h1 style={{ fontSize: '16px', fontWeight: 700, margin: 0, color: 'var(--color-text-main)' }}>AI 提示词提炼工坊</h1>
          <p style={{ fontSize: '11.5px', color: 'var(--color-text-muted)', margin: '2px 0 0 0' }}>多模态视觉解构 · 正负提示词提炼 · 场景优化</p>
        </div>
      </a>

      <div className="nav-actions">
        <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-text-secondary)', padding: '5px 12px', borderRadius: '8px', background: 'var(--color-surface-card)', border: '1px solid var(--color-border)' }}>
          已反推: <strong style={{ color: 'var(--color-primary)' }}>{totalExtracted}</strong>
        </div>

        {/* Theme Dropdown Switcher */}
        <div ref={dropdownRef} style={{ position: 'relative' }}>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setIsThemeOpen(prev => !prev)}
            style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', padding: '6px 11px' }}
          >
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: activeThemeObj.color, display: 'inline-block' }}></span>
            <span>{activeThemeObj.name}</span>
            <svg style={{ width: '10px', height: '10px', opacity: 0.7 }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
          </button>

          {isThemeOpen && (
            <div style={{
              position: 'absolute',
              top: 'calc(100% + 8px)',
              right: 0,
              width: '170px',
              background: 'var(--color-surface)',
              border: '1px solid var(--color-border)',
              borderRadius: '12px',
              padding: '6px',
              boxShadow: 'var(--color-shadow)',
              zIndex: 99999,
              backdropFilter: 'blur(24px)'
            }}>
              <div style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--color-text-muted)', padding: '3px 6px', marginBottom: '3px', borderBottom: '1px solid var(--color-border)' }}>
                外观主题
              </div>
              {themesList.map(t => (
                <div
                  key={t.id}
                  onClick={() => handleSelectTheme(t.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '6px 8px',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    color: 'var(--color-text-main)',
                    fontSize: '12px',
                    fontWeight: 500,
                    background: t.id === currentThemeId ? 'var(--color-surface-hover)' : 'transparent',
                    transition: 'all 0.15s'
                  }}
                  onMouseEnter={(e) => { if (t.id !== currentThemeId) e.currentTarget.style.background = 'var(--color-surface-hover)'; }}
                  onMouseLeave={(e) => { if (t.id !== currentThemeId) e.currentTarget.style.background = 'transparent'; }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: t.color }}></span>
                    <span>{t.name}</span>
                  </div>
                  {t.id === currentThemeId && (
                    <svg style={{ width: '12px', height: '12px', stroke: 'var(--color-primary)' }} viewBox="0 0 24 24" fill="none" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <button 
          type="button" 
          className="btn-primary" 
          onClick={onOpenApiSettings}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', padding: '6px 13px' }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>
          <span>API 配置</span>
        </button>

        <a 
          href="/" 
          className="btn-secondary"
          style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', padding: '6px 11px' }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg>
          <span>主控台</span>
        </a>
      </div>
    </header>
  );
}
