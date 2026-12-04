import React, { useState, useEffect } from 'react';
import { parseGscCsv, parsePastedKeywords, analyzeKeywordsPriority } from '../utils/gscParser';
import { parseSemrushCsv } from '../utils/semrushParser';
import { recommendKeywordsWithAI } from '../utils/evaluationService';

export default function GscPanel({
  keywords,
  articles,
  settings,
  onUpdateSettings,
  onImportKeywords,
  onDeleteKeyword,
  onClearKeywords,
  onStartWriting,
  onUpdateKeywords,
  onBatchStartWriting
}) {
  const [activeTab, setActiveTab] = useState('gsc'); // 'gsc' | 'semrush'
  const [timeframe, setTimeframe] = useState('1m'); // '24h' | '7d' | '1m' | '3m'
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [sortField, setSortField] = useState('priority-rank');
  const [sortAsc, setSortAsc] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [isPasteOpen, setIsPasteOpen] = useState(false);

  // AI Recommendation states
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [recommendFocus, setRecommendFocus] = useState('balanced');
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiLoadingStep, setAiLoadingStep] = useState('');
  const [aiRecommendations, setAiRecommendations] = useState([]);

  // Google OAuth states
  const [gscClientId, setGscClientId] = useState(settings.gscConfig?.clientId || '');
  const [gscClientSecret, setGscClientSecret] = useState(settings.gscConfig?.clientSecret || '');
  const defaultRedirectUri = `${window.location.origin}/copilot/`;
  const savedRedirectUri = settings.gscConfig?.redirectUri;
  const [gscRedirectUri, setGscRedirectUri] = useState(
    !savedRedirectUri || savedRedirectUri === `${window.location.origin}/` ? defaultRedirectUri : savedRedirectUri
  );
  const [properties, setProperties] = useState([]);
  const [selectedProperty, setSelectedProperty] = useState(settings.gscConfig?.selectedProperty || '');
  const [isSyncing, setIsSyncing] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  // Parse callback query params on load (Google redirect callback)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const oauthError = params.get('error');
    const returnedState = params.get('state');
    if (oauthError) {
      alert(`Google 授权未完成：${params.get('error_description') || oauthError}`);
      window.history.replaceState({}, document.title, window.location.pathname);
      return;
    }
    if (code) {
      const expectedState = sessionStorage.getItem('potseo_gsc_oauth_state');
      if (!expectedState || returnedState !== expectedState) {
        alert('Google 授权校验失败，请重新点击连接。');
        window.history.replaceState({}, document.title, window.location.pathname);
        return;
      }
      sessionStorage.removeItem('potseo_gsc_oauth_state');
      // Exchange code
      handleExchangeCode(code);
    }
    // OAuth callback is processed once for the URL that loaded this page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fetch properties if already authorized
  useEffect(() => {
    if (settings.gscConfig?.authorized && settings.gscConfig?.tokens?.access_token) {
      fetchGscProperties(settings.gscConfig.tokens.access_token);
    }
    // Re-fetch only when authorization state changes; token refresh is handled separately.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.gscConfig?.authorized]);

  const handleExchangeCode = async (code) => {
    setOauthLoading(true);
    try {
      const savedGsc = JSON.parse(localStorage.getItem('seo_writer_settings'))?.gscConfig || {};
      const res = await fetch('/api/auth/google/exchange', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          clientId: savedGsc.clientId,
          clientSecret: savedGsc.clientSecret,
          redirectUri: savedGsc.redirectUri
        })
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Token exchange failed');
      }

      const tokens = await res.json();
      
      // Save setting
      const updatedConfig = {
        ...savedGsc,
        authorized: true,
        tokens
      };
      
      onUpdateSettings('gscConfig', updatedConfig);
      alert('🎉 成功连接 Google Search Console！');
      
      // Clean url search params
      window.history.replaceState({}, document.title, window.location.pathname);
    } catch (err) {
      alert(`连接失败: ${err.message}`);
    } finally {
      setOauthLoading(false);
    }
  };

  const handleConnectGsc = async () => {
    if (!gscClientId || !gscClientSecret || !gscRedirectUri) {
      alert('请填写完整的 Client ID, Client Secret 和 Redirect URI。');
      return;
    }

    // Save configuration drafts locally first
    const updatedConfig = {
      ...settings.gscConfig,
      clientId: gscClientId,
      clientSecret: gscClientSecret,
      redirectUri: gscRedirectUri
    };
    onUpdateSettings('gscConfig', updatedConfig);

    const stateBytes = new Uint8Array(24);
    crypto.getRandomValues(stateBytes);
    const oauthState = Array.from(stateBytes, byte => byte.toString(16).padStart(2, '0')).join('');
    sessionStorage.setItem('potseo_gsc_oauth_state', oauthState);

    // Redirect to Google OAuth page
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(gscClientId)}&redirect_uri=${encodeURIComponent(gscRedirectUri)}&response_type=code&scope=https://www.googleapis.com/auth/webmasters.readonly&access_type=offline&prompt=consent&state=${encodeURIComponent(oauthState)}`;
    window.location.href = authUrl;
  };

  const handleDisconnectGsc = () => {
    if (confirm('确定要断开 Google Search Console 连接吗？')) {
      const updatedConfig = {
        clientId: '',
        clientSecret: '',
        redirectUri: defaultRedirectUri,
        authorized: false,
        tokens: null,
        selectedProperty: ''
      };
      onUpdateSettings('gscConfig', updatedConfig);
      setProperties([]);
      setSelectedProperty('');
    }
  };

  const fetchGscProperties = async (accessToken) => {
    try {
      const res = await fetch('/api/gsc/properties', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessToken })
      });
      
      if (!res.ok) {
        // Try refreshing token
        if (res.status === 401 || res.status === 400) {
          await handleRefreshToken();
        }
        return;
      }

      const data = await res.json();
      const list = data.siteEntry || [];
      const verifiedSites = list.map(site => site.siteUrl);
      setProperties(verifiedSites);
      
      if (verifiedSites.length > 0 && !selectedProperty) {
        setSelectedProperty(verifiedSites[0]);
      }
    } catch (err) {
      console.warn('Properties fetch failed:', err.message);
    }
  };

  const handleRefreshToken = async () => {
    const tokens = settings.gscConfig?.tokens;
    if (!tokens || !tokens.refresh_token) return;

    try {
      const res = await fetch('/api/auth/google/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          refreshToken: tokens.refresh_token,
          clientId: settings.gscConfig.clientId,
          clientSecret: settings.gscConfig.clientSecret
        })
      });

      if (!res.ok) throw new Error('Token refresh request failed');
      
      const newTokens = await res.json();
      const updatedConfig = {
        ...settings.gscConfig,
        tokens: {
          ...tokens,
          access_token: newTokens.access_token,
          expires_in: newTokens.expires_in
        }
      };
      onUpdateSettings('gscConfig', updatedConfig);
      fetchGscProperties(newTokens.access_token);
    } catch (err) {
      console.error('Refresh token failed:', err.message);
    }
  };

  const handleSyncGscKeywords = async () => {
    if (!selectedProperty) {
      alert('请先选择一个已验证的网站。');
      return;
    }

    setIsSyncing(true);
    try {
      // Ensure accessToken is ready
      let accessToken = settings.gscConfig.tokens?.access_token;
      
      const res = await fetch('/api/gsc/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accessToken,
          propertyUrl: selectedProperty,
          timeframe
        })
      });

      if (!res.ok) {
        throw new Error('GSC API 同步请求失败，请尝试重新登录授权。');
      }

      const data = await res.json();
      const rows = data.rows || [];
      
      // Map API rows to our internal format
      const fetchedKeywords = rows.map(r => {
        const query = r.keys?.[0] || '';
        return {
          query,
          source: 'gsc',
          clicks: r.clicks || 0,
          impressions: r.impressions || 0,
          ctr: r.ctr || 0,
          position: r.position || 0,
          timeframe
        };
      });

      if (fetchedKeywords.length === 0) {
        alert('GSC 后台暂无数据，请确认您的查询范围和网站是否正确。');
      } else {
        onImportKeywords(fetchedKeywords);
        alert(`🎉 成功从 GSC API 同步 ${fetchedKeywords.length} 个关键词！`);
      }
    } catch (err) {
      alert(`同步失败: ${err.message}`);
    } finally {
      setIsSyncing(false);
    }
  };

  // CSV Drag and Drop Parsers
  const handleGscFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const parsed = parseGscCsv(event.target.result, timeframe);
      if (parsed.length > 0) {
        onImportKeywords(parsed);
        alert(`成功导入 ${parsed.length} 个 GSC 关键词！`);
      } else {
        alert('解析失败，请检查 CSV 格式。是否包含 Query, Clicks 字段？');
      }
    };
    reader.readAsText(file);
  };

  const handleSemrushFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const parsed = parseSemrushCsv(event.target.result);
      if (parsed.length > 0) {
        onImportKeywords(parsed);
        alert(`成功从 Semrush 导入 ${parsed.length} 个竞品关键词！`);
      } else {
        alert('解析失败，请检查 Semrush CSV 格式。是否包含 Keyword, Volume, KD 字段？');
      }
    };
    reader.readAsText(file);
  };

  const handlePasteKeywords = () => {
    if (!pasteText.trim()) return;
    const parsed = parsePastedKeywords(pasteText, timeframe);
    if (parsed.length > 0) {
      onImportKeywords(parsed);
      setPasteText('');
      setIsPasteOpen(false);
      alert(`成功导入 ${parsed.length} 个粘贴的关键词！`);
    }
  };

  const handleOpenAiRecommend = () => {
    const filteredCount = keywords.filter(k => k.source === activeTab && (activeTab === 'gsc' ? k.timeframe === timeframe : true)).length;
    if (filteredCount === 0) {
      alert(`当前分类（${activeTab === 'gsc' ? 'Google Search Console' : 'Semrush'}）下没有符合过滤条件的关键词，请先导入或同步。`);
      return;
    }
    
    const activeProvider = settings.apiType || 'gemini';
    const providerConfig = settings.providers?.[activeProvider];
    if (!providerConfig || !providerConfig.apiKey) {
      alert(`⚠️ 您尚未配置 ${activeProvider.toUpperCase()} API Key！\n\n请点击页面左侧底部的“设置”按钮，在配置中心中填写 API 密钥后再运行 AI 智能推荐。`);
      return;
    }

    setAiRecommendations([]);
    setIsAiModalOpen(true);
  };

  const handleRunAiRecommendation = async () => {
    setIsAiLoading(true);
    setAiLoadingStep('正在过滤并提取高频关键词数据指标...');
    
    const t1 = setTimeout(() => {
      setAiLoadingStep('正在构建请求上下文并传输给大模型进行语义多维评估...');
    }, 1000);
    
    const t2 = setTimeout(() => {
      setAiLoadingStep('大模型正在评估搜索意向与商业价值，提炼高回报率关键词...');
    }, 3000);

    try {
      const activeKeywords = keywords.filter(k => 
        k.source === activeTab && 
        (activeTab === 'gsc' ? k.timeframe === timeframe : true)
      );

      const recommendations = await recommendKeywordsWithAI({
        keywords: activeKeywords,
        settings,
        focusMode: recommendFocus,
        activeTab
      });

      const formatted = recommendations.map(rec => ({
        ...rec,
        selected: true
      }));

      setAiRecommendations(formatted);
    } catch (err) {
      alert(err.message || 'AI 智能筛选失败，请检查 API 配置。');
    } finally {
      clearTimeout(t1);
      clearTimeout(t2);
      setIsAiLoading(false);
      setAiLoadingStep('');
    }
  };

  const handleSaveAiMarkingsOnly = () => {
    const selected = aiRecommendations.filter(r => r.selected);
    if (selected.length === 0) {
      alert('请至少选择一个关键词进行标记。');
      return;
    }

    const updatedKeywords = keywords.map(kw => {
      const match = selected.find(s => s.query === kw.query && kw.source === activeTab && (activeTab === 'gsc' ? kw.timeframe === timeframe : true));
      if (match) {
        return {
          ...kw,
          aiRecommended: true,
          aiScore: match.aiScore,
          aiRationale: match.rationale,
          aiIntent: match.intent,
          aiTag: match.tag
        };
      }
      return kw;
    });

    onUpdateKeywords(updatedKeywords);
    setIsAiModalOpen(false);
    alert(`🎉 成功标记 ${selected.length} 个 AI 推荐关键词！您可以通过筛选“推荐级别：AI 智能推荐”来查看它们。`);
  };

  const handleBatchWritingSubmit = () => {
    const selected = aiRecommendations.filter(r => r.selected);
    if (selected.length === 0) {
      alert('请至少选择一个关键词进行建档。');
      return;
    }

    const batchList = [];
    selected.forEach(s => {
      const original = keywords.find(kw => 
        kw.query === s.query && 
        kw.source === activeTab && 
        (activeTab === 'gsc' ? kw.timeframe === timeframe : true)
      );
      if (original) {
        batchList.push({
          ...original,
          aiRecommended: true,
          aiScore: s.aiScore,
          aiRationale: s.rationale,
          aiIntent: s.intent,
          aiTag: s.tag
        });
      }
    });

    onBatchStartWriting(batchList);
    setIsAiModalOpen(false);
  };

  // Analyze keyword priorities using GscParser algorithm
  const analyzedKeywords = analyzeKeywordsPriority(keywords);

  // Filters & Sorting logic
  const filteredKeywords = analyzedKeywords.filter(kw => {
    // 1. Source Tab Filter
    if (activeTab === 'gsc' && kw.source !== 'gsc') return false;
    if (activeTab === 'semrush' && kw.source !== 'semrush') return false;

    // 2. Timeframe Filter (only for GSC)
    if (activeTab === 'gsc' && kw.timeframe !== timeframe) return false;

    // 3. Search Query Filter
    if (searchQuery && !kw.query.toLowerCase().includes(searchQuery.toLowerCase())) return false;

    // 4. Priority Filter
    if (priorityFilter !== 'all') {
      if (priorityFilter === 'ai') {
        if (!kw.aiRecommended) return false;
      } else {
        if (kw.priority !== priorityFilter) return false;
      }
    }

    return true;
  });

  // Sorting
  const sortedKeywords = [...filteredKeywords].sort((a, b) => {
    let aVal = 0;
    let bVal = 0;

    if (sortField === 'priority-rank') {
      const rankMap = { high: 3, medium: 2, low: 1 };
      aVal = rankMap[a.priority] || 0;
      bVal = rankMap[b.priority] || 0;
    } else if (sortField === 'query') {
      return sortAsc 
        ? a.query.localeCompare(b.query)
        : b.query.localeCompare(a.query);
    } else if (sortField === 'clicks-volume') {
      aVal = a.source === 'gsc' ? a.clicks : a.volume;
      bVal = b.source === 'gsc' ? b.clicks : b.volume;
    } else if (sortField === 'impressions-kd') {
      aVal = a.source === 'gsc' ? a.impressions : a.kd;
      bVal = b.source === 'gsc' ? b.impressions : b.kd;
    } else if (sortField === 'position-comp') {
      aVal = a.source === 'gsc' ? a.position : a.competition;
      bVal = b.source === 'gsc' ? b.position : b.competition;
    } else if (sortField === 'ctr-cpc') {
      aVal = a.source === 'gsc' ? a.ctr : a.cpc;
      bVal = b.source === 'gsc' ? b.ctr : b.cpc;
    }

    if (aVal === bVal) return 0;
    return sortAsc ? (aVal > bVal ? 1 : -1) : (aVal < bVal ? 1 : -1);
  });

  const handleSort = (field) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  // Compute stat metrics for the cards
  const activeKeywords = keywords.filter(k => k.source === activeTab);
  const totalQueries = activeKeywords.length;
  
  // GSC stats
  const totalClicks = activeKeywords.filter(k => k.timeframe === timeframe).reduce((sum, k) => sum + (k.clicks || 0), 0);
  const totalImpressions = activeKeywords.filter(k => k.timeframe === timeframe).reduce((sum, k) => sum + (k.impressions || 0), 0);
  
  // Semrush stats
  const totalVol = activeKeywords.reduce((sum, k) => sum + (k.volume || 0), 0);
  const avgKd = activeKeywords.length > 0 
    ? Math.round(activeKeywords.reduce((sum, k) => sum + (k.kd || 0), 0) / activeKeywords.length) 
    : 0;

  // Completed articles ratio
  const writtenCount = activeKeywords.filter(k => {
    const hasArticle = articles.some(a => a.keyword === k.query && a.gscTimeframe === k.timeframe);
    return hasArticle;
  }).length;

  const getTimeframeLabel = (tf) => {
    const map = { '24h': '过去24小时', '7d': '过去7天', '1m': '过去1个月', '3m': '过去3个月' };
    return map[tf] || tf;
  };

  return (
    <div className="gsc-container">
      {/* Top Header Grid */}
      <div className="gsc-header">
        <div className="gsc-title-area">
          <h1>SEO 效果关键词与竞品看板</h1>
          <p>对接 GSC API 或导入 Semrush 数据，智能提取高回报的关键词进行文章写作</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="gsc-source-tabs">
        <button 
          className={`source-tab-btn ${activeTab === 'gsc' ? 'active' : ''}`}
          onClick={() => { setActiveTab('gsc'); setPriorityFilter('all'); }}
        >
          🇺🇸 Google Search Console (真实曝光词)
        </button>
        <button 
          className={`source-tab-btn ${activeTab === 'semrush' ? 'active' : ''}`}
          onClick={() => { setActiveTab('semrush'); setPriorityFilter('all'); }}
        >
          🔥 Semrush 竞品词规划 (高搜低难词)
        </button>
      </div>

      {/* API Integrations or File Uploaders */}
      <div className="gsc-config-section card-glass">
        {activeTab === 'gsc' ? (
          <div className="gsc-api-sync-grid">
            {/* GSC API Authorization Status */}
            {!settings.gscConfig?.authorized ? (
              <div className="gsc-auth-form">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                  <h3 style={{ margin: 0 }}>🔗 绑定 Google Search Console API (OAuth 2.0)</h3>
                  <button 
                    type="button" 
                    onClick={() => setIsHelpOpen(!isHelpOpen)} 
                    style={{ background: 'rgba(99, 102, 241, 0.15)', color: '#818cf8', border: '1px solid rgba(99, 102, 241, 0.3)', padding: '4px 10px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' }}
                  >
                    {isHelpOpen ? '✕ 关闭教程' : '❓ 获取凭据教程'}
                  </button>
                </div>
                <p className="description" style={{ marginBottom: '14px' }}>配置您在 Google Cloud Console 申请的 OAuth 凭据，直接同步后台数据。</p>
                
                {isHelpOpen && (
                  <div className="help-tutorial-card" style={{ background: 'rgba(255, 255, 255, 0.02)', border: '1px solid var(--color-border)', borderRadius: '8px', padding: '16px', marginBottom: '16px', fontSize: '12px', lineHeight: '1.6', color: 'var(--color-text-secondary)' }}>
                    <div style={{ background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.3)', borderRadius: '6px', padding: '10px 14px', marginBottom: '14px', color: '#f59e0b' }}>
                      <strong>⚠️ 重要警告（避坑指南）：</strong><br />
                      请勿混淆 <strong>“Google Cloud Console (谷歌云平台)”</strong> 与 <strong>“Google Search Console (谷歌站长工具)”</strong>！<br />
                      获取 Client ID / Secret 的所有配置均在 <strong>【Google Cloud Console (云平台)】</strong> 中进行，您<strong>不需要</strong>在站长工具里添加或验证 <code>localhost:5173</code> 的所有权！
                    </div>
                    <h4 style={{ color: 'white', marginBottom: '8px', fontSize: '13px' }}>🛠️ 5 步获取 Google OAuth 2.0 凭证指南：</h4>
                    <ol style={{ paddingLeft: '16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <li>
                        打开 <strong><a href="https://console.cloud.google.com/" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--color-primary-light)', textDecoration: 'underline' }}>Google Cloud Console</a></strong>，注册并新建一个项目。
                      </li>
                      <li>
                        在顶端搜索框搜索 <strong>“Google Search Console API”</strong>，点击 <strong>【启用 (Enable)】</strong>。
                      </li>
                      <li>
                        进入 <strong>“API 和服务 (APIs & Services) &gt; OAuth 同意屏幕 (OAuth consent screen)”</strong>：
                        <ul style={{ paddingLeft: '14px', listStyleType: 'circle', marginTop: '4px' }}>
                          <li>User Type 选择 <strong>“外部 (External)”</strong> 并创建。</li>
                          <li>填写必填的应用名称和开发人员邮箱。</li>
                          <li><strong>关键步 (测试用户)</strong>：在 “Test users” 标签下添加您准备同步的 Gmail 账号。在测试阶段，只有列表中添加的邮箱账号能通过授权。</li>
                        </ul>
                      </li>
                      <li>
                        进入 <strong>“API 和服务 &gt; 凭据 (Credentials)”</strong>，点击 <strong>【创建凭据 &gt; OAuth 客户端 ID】</strong>：
                        <ul style={{ paddingLeft: '14px', listStyleType: 'circle', marginTop: '4px' }}>
                          <li>应用类型选择 <strong>“Web 应用程序”</strong>。</li>
                          <li>在 <strong>“已授权的重定向 URI (Redirect URI)”</strong> 部分，添加右侧输入框的值：<code>{gscRedirectUri}</code>（需完全一致）。</li>
                        </ul>
                      </li>
                      <li>
                        点击创建，即可成功复制生成的 <strong>Client ID</strong> 和 <strong>Client Secret</strong> 并填入下方输入框。
                      </li>
                    </ol>
                  </div>
                )}

                <div className="form-inputs-row">
                  <input
                    type="text"
                    value={gscClientId}
                    onChange={(e) => setGscClientId(e.target.value)}
                    placeholder="OAuth Client ID"
                  />
                  <input
                    type="password"
                    value={gscClientSecret}
                    onChange={(e) => setGscClientSecret(e.target.value)}
                    placeholder="OAuth Client Secret"
                  />
                  <input
                    type="text"
                    value={gscRedirectUri}
                    onChange={(e) => setGscRedirectUri(e.target.value)}
                    placeholder="Redirect URI"
                  />
                  <button className="primary-glow-btn" onClick={handleConnectGsc} disabled={oauthLoading}>
                    {oauthLoading ? '正在跳转...' : '绑定 GSC 授权'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="gsc-sync-controls">
                <div className="auth-status-bar">
                  <span className="badge-connected">● GSC 已授权连接</span>
                  <select 
                    value={selectedProperty} 
                    onChange={(e) => {
                      setSelectedProperty(e.target.value);
                      onUpdateSettings('gscConfig', { ...settings.gscConfig, selectedProperty: e.target.value });
                    }}
                    className="site-selector"
                  >
                    {properties.map(site => (
                      <option key={site} value={site}>{site}</option>
                    ))}
                  </select>
                  <button className="sync-btn-accent" onClick={handleSyncGscKeywords} disabled={isSyncing}>
                    {isSyncing ? '正在拉取同步...' : '一键同步数据'}
                  </button>
                  <button className="disconnect-btn" onClick={handleDisconnectGsc}>
                    断开连接
                  </button>
                </div>
              </div>
            )}

            {/* CSV & Paste Fallbacks */}
            <div className="gsc-fallback-row">
              <span className="or-divider">或手动导入：</span>
              <div className="file-upload-wrapper">
                <label className="file-label">
                  📁 上传 GSC 导出的 CSV
                  <input type="file" accept=".csv" onChange={handleGscFileUpload} style={{ display: 'none' }} />
                </label>
              </div>
              <button className="text-link-btn" onClick={() => setIsPasteOpen(true)}>
                📋 粘贴文本导入
              </button>
            </div>
          </div>
        ) : (
          <div className="semrush-upload-grid">
            <h3>📈 导入 Semrush 竞品关键词数据</h3>
            <p className="description">上传从 Semrush 导出的关键词 CSV，包含 Keyword、Volume 和 Keyword Difficulty % 指标。</p>
            <div className="form-inputs-row">
              <div className="file-upload-wrapper">
                <label className="file-label primary-glow-btn">
                  📁 选择 Semrush CSV 文件
                  <input type="file" accept=".csv" onChange={handleSemrushFileUpload} style={{ display: 'none' }} />
                </label>
              </div>
              <p className="file-hint">支持分号(;)或逗号(,)分隔的 Semrush 数据格式</p>
            </div>
          </div>
        )}
      </div>

      {/* Metrics Cards */}
      <div className="gsc-metrics-grid">
        <div className="metric-card card-glass">
          <h4>分析词汇总数</h4>
          <p className="metric-value">{totalQueries}</p>
          <span>当前分类下的可用长尾词</span>
        </div>

        {activeTab === 'gsc' ? (
          <>
            <div className="metric-card card-glass">
              <h4>总点击量</h4>
              <p className="metric-value text-green">{totalClicks}</p>
              <span>{getTimeframeLabel(timeframe)}内表现</span>
            </div>
            <div className="metric-card card-glass">
              <h4>总曝光量</h4>
              <p className="metric-value text-blue">{totalImpressions}</p>
              <span>产生潜在曝光机会的次数</span>
            </div>
          </>
        ) : (
          <>
            <div className="metric-card card-glass">
              <h4>竞品总月搜索量</h4>
              <p className="metric-value text-blue">{totalVol}</p>
              <span>带来海量搜索流量的机会</span>
            </div>
            <div className="metric-card card-glass">
              <h4>平均关键词难度 (KD)</h4>
              <p className={`metric-value ${avgKd < 30 ? 'text-green' : avgKd < 50 ? 'text-amber' : 'text-red'}`}>{avgKd}%</p>
              <span>平均竞争难度</span>
            </div>
          </>
        )}

        <div className="metric-card card-glass">
          <h4>已建档写作率</h4>
          <p className="metric-value">
            {writtenCount} <span className="fraction">/ {totalQueries}</span>
          </p>
          <div className="progress-bar-container">
            <div 
              className="progress-bar-fill" 
              style={{ width: `${totalQueries > 0 ? (writtenCount / totalQueries) * 100 : 0}%` }}
            />
          </div>
        </div>
      </div>

      {/* Filters and List view */}
      <div className="keywords-list-section card-glass">
        <div className="list-filters-bar">
          <div className="search-box">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索关键词..."
            />
          </div>

          <div className="filter-group">
            {activeTab === 'gsc' && (
              <div className="timeframe-select">
                <label>GSC 周期：</label>
                <select value={timeframe} onChange={(e) => setTimeframe(e.target.value)}>
                  <option value="24h">24 小时</option>
                  <option value="7d">7 天</option>
                  <option value="1m">1 个月</option>
                  <option value="3m">3 个月</option>
                </select>
              </div>
            )}

            <div className="priority-select">
              <label>推荐级别：</label>
              <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
                <option value="all">全部级别</option>
                <option value="ai">✨ AI 智能推荐</option>
                <option value="high">🚨 高优先级</option>
                <option value="medium">⚡ 中优先级</option>
                <option value="low">⚙️ 低优先级</option>
              </select>
            </div>

            {keywords.length > 0 && (
              <>
                <button className="ai-recommend-btn" onClick={handleOpenAiRecommend}>
                  ✨ AI 智能推荐
                </button>
                <button className="danger-text-btn" onClick={onClearKeywords}>
                  清空数据
                </button>
              </>
            )}
          </div>
        </div>

        {/* Table view */}
        <div className="table-responsive">
          <table className="kws-table">
            <thead>
              <tr>
                <th className="sortable text-left" onClick={() => handleSort('query')}>
                  关键词 {sortField === 'query' && (sortAsc ? '▲' : '▼')}
                </th>
                <th className="sortable text-center" onClick={() => handleSort('priority-rank')}>
                  SEO 写入推荐 {sortField === 'priority-rank' && (sortAsc ? '▲' : '▼')}
                </th>
                {activeTab === 'gsc' ? (
                  <>
                    <th className="sortable text-center" onClick={() => handleSort('clicks-volume')}>
                      点击量 {sortField === 'clicks-volume' && (sortAsc ? '▲' : '▼')}
                    </th>
                    <th className="sortable text-center" onClick={() => handleSort('impressions-kd')}>
                      曝光量 {sortField === 'impressions-kd' && (sortAsc ? '▲' : '▼')}
                    </th>
                    <th className="sortable text-center" onClick={() => handleSort('ctr-cpc')}>
                      点击率 (CTR) {sortField === 'ctr-cpc' && (sortAsc ? '▲' : '▼')}
                    </th>
                    <th className="sortable text-center" onClick={() => handleSort('position-comp')}>
                      平均排名 {sortField === 'position-comp' && (sortAsc ? '▲' : '▼')}
                    </th>
                  </>
                ) : (
                  <>
                    <th className="sortable text-center" onClick={() => handleSort('clicks-volume')}>
                      月搜索量 (Vol) {sortField === 'clicks-volume' && (sortAsc ? '▲' : '▼')}
                    </th>
                    <th className="sortable text-center" onClick={() => handleSort('impressions-kd')}>
                      难度 (KD %) {sortField === 'impressions-kd' && (sortAsc ? '▲' : '▼')}
                    </th>
                    <th className="sortable text-center" onClick={() => handleSort('ctr-cpc')}>
                      单次费用 (CPC) {sortField === 'ctr-cpc' && (sortAsc ? '▲' : '▼')}
                    </th>
                    <th className="sortable text-center" onClick={() => handleSort('position-comp')}>
                      竞争烈度 {sortField === 'position-comp' && (sortAsc ? '▲' : '▼')}
                    </th>
                  </>
                )}
                <th className="text-center">操作</th>
              </tr>
            </thead>
            <tbody>
              {sortedKeywords.length === 0 ? (
                <tr>
                  <td colSpan={activeTab === 'gsc' ? 7 : 7} className="text-center empty-state">
                    没有找到符合筛选条件的关键词。请在上方同步 GSC 数据或上传 CSV 文件！
                  </td>
                </tr>
              ) : (
                sortedKeywords.map((kw) => {
                  const linkedArticle = articles.find(a => 
                    a.keyword === kw.query && 
                    (kw.source === 'gsc' ? a.gscTimeframe === kw.timeframe : true)
                  );
                  return (
                    <tr key={kw.id} className={kw.aiRecommended ? 'ai-recommended-row' : ''}>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <strong className="query-text">{kw.query}</strong>
                            {kw.source === 'semrush' && <span className="source-mini-badge">Semrush</span>}
                            {kw.aiRecommended && (
                              <span className="ai-recommended-badge" title={kw.aiRationale || 'AI 智能推荐关键词'}>
                                ✨ AI 推荐 {kw.aiScore ? `${kw.aiScore}%` : ''}
                              </span>
                            )}
                          </div>
                          {kw.aiRecommended && kw.aiRationale && (
                            <span className="ai-rationale-subtext">
                              💡 {kw.aiRationale}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="text-center">
                        <span className={`priority-badge priority-${kw.priority}`} title={kw.recommendation}>
                          {kw.priority === 'high' ? '🚨 高' : kw.priority === 'medium' ? '⚡ 中' : '⚙️ 低'} | {
                            kw.type === 'sprint' ? '冲刺首页' : 
                            kw.type === 'ctr' ? '优化标题' : 
                            kw.type === 'comp-gold' ? '黄金商机' : 
                            kw.type === 'comp-normal' ? '常规潜力' : 
                            kw.type === 'comp-hard' ? '硬碰硬' : '长尾机会'
                          }
                        </span>
                      </td>
                      {kw.source === 'gsc' ? (
                        <>
                          <td className="text-center font-mono">{kw.clicks}</td>
                          <td className="text-center font-mono">{kw.impressions}</td>
                          <td className="text-center font-mono">{(kw.ctr * 100).toFixed(2)}%</td>
                          <td className="text-center font-mono">{kw.position.toFixed(1)}</td>
                        </>
                      ) : (
                        <>
                          <td className="text-center font-mono">{kw.volume}</td>
                          <td className="text-center font-mono">
                            <span className={kw.kd < 30 ? 'text-green' : kw.kd < 50 ? 'text-amber' : 'text-red'}>
                              {kw.kd}%
                            </span>
                          </td>
                          <td className="text-center font-mono">${kw.cpc.toFixed(2)}</td>
                          <td className="text-center font-mono">{kw.competition.toFixed(2)}</td>
                        </>
                      )}
                      <td className="text-center actions-cell">
                        {linkedArticle ? (
                          <button
                            className="action-btn outline-success"
                            onClick={() => onStartWriting(kw, linkedArticle)}
                            title="继续撰写此文章"
                          >
                            📝 已建档 ({linkedArticle.score ? `${linkedArticle.score}分` : '草稿'})
                          </button>
                        ) : (
                          <button
                            className="action-btn btn-primary"
                            onClick={() => onStartWriting(kw)}
                            title="为此关键词创建文章"
                          >
                            写文章
                          </button>
                        )}
                        <button
                          className="action-btn delete-mini"
                          onClick={() => onDeleteKeyword(kw.id)}
                          title="删除关键词"
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Paste Modal */}
      {isPasteOpen && (
        <div className="modal-overlay">
          <div className="modal-content card-glass">
            <h2>📋 粘贴关键词文本导入</h2>
            <p>每行一个关键词，或者粘贴以逗号、Tab 分隔 of GSC 指标数据。</p>
            <textarea
              className="paste-textarea"
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder="例如：&#10;programmatic seo, 10, 100, 10%, 12.3&#10;seo audit tool&#10;content optimization guide"
              rows={8}
            />
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setIsPasteOpen(false)}>
                取消
              </button>
              <button className="primary-glow-btn" onClick={handlePasteKeywords}>
                开始解析导入
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AI Recommendation Modal */}
      {isAiModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content ai-recommend-modal card-glass">
            {/* Loading State */}
            {isAiLoading ? (
              <div className="ai-loading-container">
                <div className="ai-spinner"></div>
                <h3>🪄 AI 正在智能分析关键词指标...</h3>
                <p className="loading-step-text">{aiLoadingStep || '正在整理关键词列表并评估商机...'}</p>
                <div className="loading-progress-bar">
                  <div className="loading-progress-fill"></div>
                </div>
              </div>
            ) : aiRecommendations.length > 0 ? (
              /* Results view */
              <div className="ai-results-container">
                <div className="ai-results-header">
                  <h2>🎉 AI 智能挑选的黄金关键词</h2>
                  <p>AI 结合指标从当前前 100 个词中评估出以下最匹配【{
                    recommendFocus === 'balanced' ? '综合潜力' :
                    recommendFocus === 'quick-wins' ? '冲刺快速突破' :
                    recommendFocus === 'commercial' ? '商业转化与高意向' : '长尾主题构建'
                  }】的关键词：</p>
                </div>
                
                <div className="ai-cards-list">
                  {aiRecommendations.map((rec, index) => (
                    <div 
                      key={index} 
                      className={`ai-recommend-card ${rec.selected ? 'selected' : ''}`}
                      onClick={() => {
                        setAiRecommendations(prev => prev.map((item, idx) => 
                          idx === index ? { ...item, selected: !item.selected } : item
                        ));
                      }}
                    >
                      <div className="card-selection-row">
                        <input 
                          type="checkbox" 
                          checked={rec.selected} 
                          onChange={() => {}} // Handled by card click
                          className="card-checkbox"
                        />
                        <div className="card-title-badge-row">
                          <strong className="card-query">{rec.query}</strong>
                          <span className="card-score-badge">匹配度 {rec.aiScore}%</span>
                        </div>
                      </div>
                      
                      <div className="card-tags-row">
                        <span className="card-intent-tag">{rec.intent}</span>
                        {rec.tag && <span className="card-strategy-tag">{rec.tag}</span>}
                      </div>
                      
                      <p className="card-rationale">💡 {rec.rationale}</p>
                    </div>
                  ))}
                </div>

                <div className="modal-footer ai-results-footer">
                  <button className="btn-secondary" onClick={() => setIsAiModalOpen(false)}>
                    取消
                  </button>
                  <button className="ai-save-markings-btn" onClick={handleSaveAiMarkingsOnly}>
                    仅标记并高亮在列表
                  </button>
                  <button className="primary-glow-btn" onClick={handleBatchWritingSubmit}>
                    🚀 一键批量建档并写作 ({aiRecommendations.filter(r => r.selected).length})
                  </button>
                </div>
              </div>
            ) : (
              /* Strategy selection view */
              <div className="ai-config-container">
                <h2>🪄 AI 关键词一键智能推荐</h2>
                <p className="description">
                  根据 GSC 后台的点击、曝光和排名数据（或 Semrush 竞品词难度和搜索量），使用 AI 大模型智能筛选高转化、有流量潜力的黄金关键词，告别几百个词无从下手的烦恼。
                </p>

                <div className="strategy-selection-section">
                  <h3>选择推荐策略倾向</h3>
                  <div className="strategy-grid">
                    <button 
                      className={`strategy-card-btn ${recommendFocus === 'balanced' ? 'active' : ''}`}
                      onClick={() => setRecommendFocus('balanced')}
                    >
                      <h4>🌟 综合潜力优先</h4>
                      <p>平衡考虑搜索曝光、竞争度与难度，挑选整体回报率最高的词。</p>
                    </button>
                    <button 
                      className={`strategy-card-btn ${recommendFocus === 'quick-wins' ? 'active' : ''}`}
                      onClick={() => setRecommendFocus('quick-wins')}
                    >
                      <h4>🚀 快速突破优先</h4>
                      <p>侧重排名在第一页边缘（11-20名）或曝光量大但点击率异常偏低的低垂红利词。</p>
                    </button>
                    <button 
                      className={`strategy-card-btn ${recommendFocus === 'commercial' ? 'active' : ''}`}
                      onClick={() => setRecommendFocus('commercial')}
                    >
                      <h4>💎 商业高转化优先</h4>
                      <p>侧重包含“对比、教程、如何”或高单次点击费用的高意向词。</p>
                    </button>
                    <button 
                      className={`strategy-card-btn ${recommendFocus === 'long-tail' ? 'active' : ''}`}
                      onClick={() => setRecommendFocus('long-tail')}
                    >
                      <h4>🌱 长尾主题构建</h4>
                      <p>侧重长尾细分词 and 具体疑问词，帮助快速构建垂直领域主题权威。</p>
                    </button>
                  </div>
                </div>

                <div className="keywords-count-info">
                  💡 当前分类下共有 <strong>{
                    keywords.filter(k => k.source === activeTab && (activeTab === 'gsc' ? k.timeframe === timeframe : true)).length
                  }</strong> 个可用词。AI 将抽取其中指标排名前 100 的词汇进行精细化评估。
                </div>

                <div className="modal-footer">
                  <button className="btn-secondary" onClick={() => setIsAiModalOpen(false)}>
                    取消
                  </button>
                  <button className="primary-glow-btn" onClick={handleRunAiRecommendation}>
                    开始智能分析
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
