import { useState, useRef } from 'react';

export default function Sidebar({
  articles,
  currentId,
  activeMainTab,
  onSelectMainTab,
  onSelectArticle,
  onNewArticle,
  onDeleteArticle,
  onImportArticle,
  onOpenSettings
}) {
  const fileInputRef = useRef(null);
  const [statusFilter, setStatusFilter] = useState('all'); // 'all', 'qualified', 'unqualified', 'draft'
  const [timeframeFilter, setTimeframeFilter] = useState('all'); // 'all', '24h', '7d', '1m', '3m', 'none'
  const [searchQuery, setSearchQuery] = useState('');

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result;
      if (typeof text === 'string') {
        const title = file.name.replace(/\.[^/.]+$/, "");
        onImportArticle(title, text);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const getTimeframeLabel = (tf) => {
    switch (tf) {
      case '24h': return '24h';
      case '7d': return '7d';
      case '1m': return '1m';
      case '3m': return '3m';
      case 'none': return '手写';
      default: return tf;
    }
  };

  // Filter articles based on sidebar filters
  const filteredArticles = articles.filter(art => {
    // Search filter
    const matchesSearch = (art.title || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (art.keyword || '').toLowerCase().includes(searchQuery.toLowerCase());
    
    // Status filter (unified with /health-check/ >=64 pass threshold)
    let matchesStatus = true;
    if (statusFilter === 'qualified') {
      matchesStatus = art.score !== null && art.score >= 64;
    } else if (statusFilter === 'unqualified') {
      matchesStatus = art.score !== null && art.score < 64;
    } else if (statusFilter === 'draft') {
      matchesStatus = art.score === null || art.score === undefined;
    }

    // Timeframe filter
    let matchesTimeframe = true;
    if (timeframeFilter !== 'all') {
      matchesTimeframe = art.gscTimeframe === timeframeFilter;
    }

    return matchesSearch && matchesStatus && matchesTimeframe;
  });

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        {/* Main Tab Navigations */}
        <div className="sidebar-nav-buttons">
          <button 
            className={`nav-tab-btn ${activeMainTab !== 'gsc' ? 'active' : ''}`}
            onClick={() => {
              onSelectMainTab('workspace');
              if (articles.length > 0 && !currentId) {
                onSelectArticle(articles[0].id);
              }
            }}
          >
            文章工作台
          </button>

          <button 
            className={`nav-tab-btn ${activeMainTab === 'gsc' ? 'active' : ''}`}
            onClick={() => onSelectMainTab('gsc')}
          >
            GSC 与竞品词库
          </button>
        </div>

        <div className="sidebar-action-buttons">
          <button className="new-btn" onClick={onNewArticle} title="新建文章">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19"></line>
              <line x1="5" y1="12" x2="19" y2="12"></line>
            </svg>
            新建文章
          </button>
          
          <button className="import-btn secondary-btn" onClick={handleImportClick} title="导入本地 Markdown 文章">
            导入 Markdown
          </button>
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".md,.txt"
            style={{ display: 'none' }}
          />
        </div>
      </div>

      <div className="sidebar-filters card">
        <input 
          type="text" 
          placeholder="搜索我的文章..." 
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="sidebar-search-input"
        />

        <div className="filter-selects">
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">所有状态</option>
            <option value="qualified">🟢 健检通过 (&gt;=64分)</option>
            <option value="unqualified">🟠 待改/留意 (&lt;64分)</option>
            <option value="draft">⚪ 待送检草稿</option>
          </select>

          <select value={timeframeFilter} onChange={(e) => setTimeframeFilter(e.target.value)}>
            <option value="all">所有时间段</option>
            <option value="24h">24小时数据</option>
            <option value="7d">7天数据</option>
            <option value="1m">1个月数据</option>
            <option value="3m">3个月数据</option>
            <option value="none">手动编写</option>
          </select>
        </div>
      </div>

      <div className="sidebar-scrollable">
        <div className="sidebar-section-title">我的文章 ({filteredArticles.length})</div>
        <ul className="writer-article-list">
          {filteredArticles.map((article) => {
            const isActive = article.id === currentId && activeMainTab !== 'gsc';
            
            // Determine status color (unified with /health-check/ thresholds)
            let statusClass = 'draft';
            let scoreLabel = '待健检';
            
            if (article.score !== null && article.score !== undefined) {
              scoreLabel = `${article.score}分${article.healthCheckDirty ? '*' : ''}`;
              if (article.score >= 64) {
                statusClass = 'qualified';
              } else {
                statusClass = 'unqualified';
              }
            }

            const title = article.title || '无标题文章';
            return (
              <li key={article.id} className="writer-article-row" data-current={isActive}>
                <button
                  type="button"
                  className="writer-article-open"
                  aria-current={isActive ? 'true' : undefined}
                  title={title}
                  onClick={() => {
                    onSelectArticle(article.id);
                    onSelectMainTab('workspace');
                  }}
                >
                  <span className="writer-article-title" dir="auto">{title}</span>
                  <span className="writer-article-details">
                    <span className="writer-article-keyword" dir="auto" title={article.keyword || undefined}>
                      {article.keyword}
                    </span>
                    <span className="writer-article-tags">
                      {article.gscTimeframe && article.gscTimeframe !== 'none' && (
                        <span className="writer-article-timeframe">{getTimeframeLabel(article.gscTimeframe)}</span>
                      )}
                      <span className={'writer-article-score ' + statusClass}>{scoreLabel}</span>
                    </span>
                  </span>
                </button>

                {articles.length > 1 && (
                  <button
                    type="button"
                    className="writer-article-delete"
                    aria-label={'删除文章：' + title}
                    title="删除文章"
                    onClick={() => {
                      if (confirm('确定要删除“' + title + '”吗？')) onDeleteArticle(article.id);
                    }}
                  >
                    <svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="3 6 5 6 21 6"></polyline>
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                    </svg>
                  </button>
                )}
              </li>
            );
          })}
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
