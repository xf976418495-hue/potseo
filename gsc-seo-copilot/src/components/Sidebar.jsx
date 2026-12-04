import React, { useState } from 'react';

export default function Sidebar({
  articles,
  currentId,
  activeMainTab,
  onSelectMainTab,
  onSelectArticle,
  onNewArticle,
  onDeleteArticle,
  onOpenSettings
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'qualified' | 'unqualified' | 'draft'
  const [timeframeFilter, setTimeframeFilter] = useState('all'); // 'all' | '24h' | '7d' | '1m' | '3m' | 'none'

  const filteredArticles = articles.filter(article => {
    // 1. Search term filter
    const matchesSearch = 
      (article.title && article.title.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (article.keyword && article.keyword.toLowerCase().includes(searchTerm.toLowerCase()));
    if (!matchesSearch) return false;

    // 2. Status filter
    if (statusFilter !== 'all') {
      if (statusFilter === 'qualified' && article.status !== 'qualified') return false;
      if (statusFilter === 'unqualified' && article.status !== 'unqualified') return false;
      if (statusFilter === 'draft' && article.status !== 'draft') return false;
    }

    // 3. Timeframe filter
    if (timeframeFilter !== 'all') {
      if (timeframeFilter === 'none') {
        if (article.gscTimeframe && article.gscTimeframe !== 'none') return false;
      } else {
        if (article.gscTimeframe !== timeframeFilter) return false;
      }
    }

    return true;
  });

  const getTimeframeLabel = (tf) => {
    const map = { '24h': '24h', '7d': '7d', '1m': '1m', '3m': '3m' };
    return map[tf] || tf;
  };

  return (
    <aside className="sidebar">
      {/* Brand logo */}
      <div className="sidebar-logo">
        <span className="logo-icon">🚀</span>
        <h2>SEO Copilot Pro</h2>
      </div>

      {/* Main Mode Switcher */}
      <div className="main-nav-tabs">
        <button
          className={`nav-tab-btn ${activeMainTab === 'gsc' ? 'active' : ''}`}
          onClick={() => onSelectMainTab('gsc')}
        >
          📊 GSC & 竞品看板
        </button>
        <button
          className={`nav-tab-btn ${activeMainTab === 'workspace' ? 'active' : ''}`}
          onClick={() => onSelectMainTab('workspace')}
        >
          ✍️ 写作工作区
        </button>
      </div>

      {/* Article lists filters (only shown in workspace mode) */}
      {activeMainTab === 'workspace' && (
        <div className="sidebar-filters">
          <input
            type="text"
            className="sidebar-search-input"
            placeholder="搜索文章/核心词..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <div className="filter-selects">
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">全部状态</option>
              <option value="qualified">🟢 已合格 (80+)</option>
              <option value="unqualified">🔴 未达标 (&lt;80)</option>
              <option value="draft">🟡 草稿预估</option>
            </select>

            <select value={timeframeFilter} onChange={(e) => setTimeframeFilter(e.target.value)}>
              <option value="all">全部来源</option>
              <option value="24h">⏰ 过去24h</option>
              <option value="7d">⏰ 过去7d</option>
              <option value="1m">⏰ 过去1m</option>
              <option value="3m">⏰ 过去3m</option>
              <option value="none">📝 手动创建</option>
            </select>
          </div>
        </div>
      )}

      {/* Articles list */}
      <div className="sidebar-list-container">
        <div className="list-header">
          <span>文章列表 ({filteredArticles.length})</span>
          <button className="new-article-btn-icon" onClick={onNewArticle} title="新建空文章">
            ＋ 新建
          </button>
        </div>

        <ul className="articles-list">
          {filteredArticles.length === 0 ? (
            <li className="empty-list-item">未找到匹配文章</li>
          ) : (
            filteredArticles.map(article => {
              const isActive = article.id === currentId && activeMainTab === 'workspace';
              const hasGsc = article.gscTimeframe && article.gscTimeframe !== 'none';
              
              return (
                <li
                  key={article.id}
                  className={`article-list-item ${isActive ? 'active' : ''}`}
                  onClick={() => {
                    onSelectArticle(article.id);
                    onSelectMainTab('workspace');
                  }}
                >
                  <div className="article-item-content">
                    <span className="article-item-title">
                      {article.title || '无标题文章'}
                    </span>
                    
                    <div className="article-item-meta">
                      {/* Score Badge */}
                      {article.score !== null ? (
                        <span className={`article-score-badge ${article.status}`}>
                          {article.score}分
                        </span>
                      ) : (
                        <span className="article-score-badge draft">
                          草稿
                        </span>
                      )}

                      {/* Keyword tag */}
                      {article.keyword && (
                        <span className="article-kw-tag">
                          🔑 {article.keyword}
                        </span>
                      )}

                      {/* GSC Timeframe Badge */}
                      {hasGsc && (
                        <span className={`article-tf-badge tf-${article.gscTimeframe}`}>
                          ⏰ {getTimeframeLabel(article.gscTimeframe)}
                        </span>
                      )}
                    </div>
                  </div>
                  
                  {articles.length > 1 && (
                    <button
                      className="delete-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (confirm(`确定要删除“${article.title || '无标题文章'}”吗？`)) {
                          onDeleteArticle(article.id);
                        }
                      }}
                      title="删除文章"
                    >
                      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="3 6 5 6 21 6"></polyline>
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                      </svg>
                    </button>
                  )}
                </li>
              );
            })
          )}
        </ul>
      </div>

      <div className="sidebar-footer">
        <button className="settings-btn" onClick={onOpenSettings}>
          ⚙️ 系统 API 设置
        </button>
      </div>
    </aside>
  );
}
