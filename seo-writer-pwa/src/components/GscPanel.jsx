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
  const defaultRedirectUri = `${window.location.origin}/writer/`;
  const savedRedirectUri = settings.gscConfig?.redirectUri;
  const [gscRedirectUri, setGscRedirectUri] = useState(
    !savedRedirectUri || savedRedirectUri === `${window.location.origin}/` ? defaultRedirectUri : savedRedirectUri
  );
  const [properties, setProperties] = useState([]);
  const [selectedProperty, setSelectedProperty] = useState(settings.gscConfig?.selectedProperty || '');
  const [isSyncing, setIsSyncing] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  // Parse callback query params on load (Google redirect callback, compatible with /copilot/ -> /writer/ redirect)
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
        alert('Google 授权校验失败，请重新点击绑定授权。');
        window.history.replaceState({}, document.title, window.location.pathname);
        return;
      }
      sessionStorage.removeItem('potseo_gsc_oauth_state');
      handleExchangeCode(code);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (settings.gscConfig?.authorized && settings.gscConfig?.tokens?.access_token) {
      fetchGscProperties(settings.gscConfig.tokens.access_token);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.gscConfig?.authorized]);

  const handleExchangeCode = async (code) => {
    setOauthLoading(true);
    try {
      const savedGsc = JSON.parse(localStorage.getItem('seo_writer_settings') || '{}')?.gscConfig || {};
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
      const updatedConfig = {
        ...savedGsc,
        authorized: true,
        tokens
      };

      onUpdateSettings('gscConfig', updatedConfig);
      alert('🎉 成功连接 Google Search Console！');
      window.history.replaceState({}, document.title, window.location.pathname);
    } catch (err) {
      alert(`连接失败: ${err.message}`);
    } finally {
      setOauthLoading(false);
    }
  };

  const handleConnectGsc = async () => {
    if (!gscClientId || !gscClientSecret || !gscRedirectUri) {
      alert('请填写完整的 Client ID、Client Secret 和 Redirect URI。');
      return;
    }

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
      const accessToken = settings.gscConfig.tokens?.access_token;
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

      const fetchedKeywords = rows.map(r => ({
        query: r.keys?.[0] || '',
        source: 'gsc',
        clicks: r.clicks || 0,
        impressions: r.impressions || 0,
        ctr: r.ctr || 0,
        position: r.position || 0,
        timeframe
      }));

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

  const handleGscFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const parsed = parseGscCsv(event.target.result, timeframe);
      if (parsed.length > 0) {
        onImportKeywords(parsed);
        alert(`成功导入 ${parsed.length} 个 GSC 关键词！`);
      } else {
        alert('解析失败，请检查 CSV 格式是否包含 Query、Clicks 等字段。');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSemrushFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const parsed = parseSemrushCsv(event.target.result);
      if (parsed.length > 0) {
        onImportKeywords(parsed);
        alert(`成功从 Semrush 导入 ${parsed.length} 个竞品关键词！`);
      } else {
        alert('解析失败，请检查 Semrush CSV 格式是否包含 Keyword、Volume、KD 等字段。');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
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
    if (!providerConfig || (!providerConfig.apiKey && (activeProvider !== 'custom' || providerConfig.apiFormat !== 'custom_http'))) {
      if (window.openGlobalApiModal) {
        window.openGlobalApiModal();
      } else {
        alert(`⚠️ 您尚未配置 ${activeProvider.toUpperCase()} API Key！请先点击右上角「API 配置」设置密钥。`);
      }
      return;
    }

    setAiRecommendations([]);
    setIsAiModalOpen(true);
  };

  const handleRunAiRecommendation = async () => {
    setIsAiLoading(true);
    setAiLoadingStep('正在过滤并提取高频关键词数据指标...');

    const t1 = setTimeout(() => {
      setAiLoadingStep('正在构建请求上下文并传输给主站大模型进行多维语义评估...');
    }, 1000);

    const t2 = setTimeout(() => {
      setAiLoadingStep('大模型正在评估搜索意图与商业价值，提炼高回报率黄金词...');
    }, 3000);

    try {
      const activeKws = keywords.filter(k =>
        k.source === activeTab &&
        (activeTab === 'gsc' ? k.timeframe === timeframe : true)
      );

      const recommendations = await recommendKeywordsWithAI({
        keywords: activeKws,
        settings,
        focusMode: recommendFocus,
        activeTab
      });

      setAiRecommendations(recommendations.map(rec => ({ ...rec, selected: true })));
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
    alert(`🎉 成功标记 ${selected.length} 个 AI 推荐关键词！可通过筛选「推荐级别：AI 智能推荐」查看。`);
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

  const analyzedKeywords = analyzeKeywordsPriority(keywords);

  const filteredKeywords = analyzedKeywords.filter(kw => {
    if (activeTab === 'gsc' && kw.source !== 'gsc') return false;
    if (activeTab === 'semrush' && kw.source !== 'semrush') return false;
    if (activeTab === 'gsc' && kw.timeframe !== timeframe) return false;
    if (searchQuery && !kw.query.toLowerCase().includes(searchQuery.toLowerCase())) return false;

    if (priorityFilter !== 'all') {
      if (priorityFilter === 'ai') {
        if (!kw.aiRecommended) return false;
      } else if (kw.priority !== priorityFilter) {
        return false;
      }
    }
    return true;
  });

  const sortedKeywords = [...filteredKeywords].sort((a, b) => {
    let aVal = 0;
    let bVal = 0;

    if (sortField === 'priority-rank') {
      const rankMap = { high: 3, medium: 2, low: 1 };
      aVal = rankMap[a.priority] || 0;
      bVal = rankMap[b.priority] || 0;
    } else if (sortField === 'query') {
      return sortAsc ? a.query.localeCompare(b.query) : b.query.localeCompare(a.query);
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

  const activeKeywords = keywords.filter(k => k.source === activeTab);
  const totalQueries = activeKeywords.length;
  const totalClicks = activeKeywords.filter(k => k.timeframe === timeframe).reduce((sum, k) => sum + (k.clicks || 0), 0);
  const totalImpressions = activeKeywords.filter(k => k.timeframe === timeframe).reduce((sum, k) => sum + (k.impressions || 0), 0);
  const totalVol = activeKeywords.reduce((sum, k) => sum + (k.volume || 0), 0);
  const avgKd = activeKeywords.length > 0
    ? Math.round(activeKeywords.reduce((sum, k) => sum + (k.kd || 0), 0) / activeKeywords.length)
    : 0;

  const writtenCount = activeKeywords.filter(k =>
    articles.some(a => a.keyword === k.query && (k.source === 'gsc' ? a.gscTimeframe === k.timeframe : true))
  ).length;

  const getTimeframeLabel = (tf) => {
    const map = { '24h': '过去24小时', '7d': '过去7天', '1m': '过去1个月', '3m': '过去3个月' };
    return map[tf] || tf;
  };

  return (
    <div className="gsc-container">
      <div className="gsc-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '12px' }}>
        <div className="gsc-title-area">
          <h1>GSC 流量洞察与竞品词库中心</h1>
          <p>直连 Google Search Console API 或导入 CSV / Semrush 词库，AI 研判商业意图并一键建档进入双模编辑器</p>
        </div>
      </div>

      <div className="writer-gsc-card gsc-site-context">
        <label htmlFor="writer-gsc-context">网站业务定位</label>
        <input
          id="writer-gsc-context"
          type="text"
          value={settings.siteContext || ''}
          onChange={(e) => onUpdateSettings('siteContext', e.target.value)}
          placeholder="选填：简述网站产品与目标受众"
        />
      </div>

      {/* Source Tabs */}
      <div className="gsc-source-tabs">
        <button
          className={`source-tab-btn ${activeTab === 'gsc' ? 'active' : ''}`}
          onClick={() => { setActiveTab('gsc'); setPriorityFilter('all'); }}
        >
          📊 Google Search Console (真实曝光词)
        </button>
        <button
          className={`source-tab-btn ${activeTab === 'semrush' ? 'active' : ''}`}
          onClick={() => { setActiveTab('semrush'); setPriorityFilter('all'); }}
        >
          🔥 Semrush 竞品词规划 (高搜低难词)
        </button>
      </div>

      {/* API Integrations or File Uploaders */}
      <div className="gsc-config-section writer-gsc-card">
        {activeTab === 'gsc' ? (
          <div className="gsc-api-sync-grid">
            {!settings.gscConfig?.authorized ? (
              <div className="gsc-auth-form">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                  <h3 style={{ margin: 0, fontSize: '15px' }}>🔗 绑定 Google Search Console API (OAuth 2.0)</h3>
                  <button
                    type="button"
                    onClick={() => setIsHelpOpen(!isHelpOpen)}
                    className="gsc-help-toggle"
                    aria-expanded={isHelpOpen}
                  >
                    {isHelpOpen ? '✕ 关闭教程' : '❓ 获取凭据教程'}
                  </button>
                </div>
                <p className="description" style={{ marginBottom: '14px' }}>配置 Google Cloud Console OAuth 凭据直连同步，或直接使用下方 CSV / 文本免授权导入。</p>

                {isHelpOpen && (
                  <div className="help-tutorial-card" style={{ background: 'var(--ui-inset-bg)', border: '1px solid var(--color-border)', borderRadius: '8px', padding: '16px', marginBottom: '16px', fontSize: '12px', lineHeight: '1.6', color: 'var(--color-text-secondary)' }}>
                    <div style={{ background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.3)', borderRadius: '6px', padding: '10px 14px', marginBottom: '14px', color: '#f59e0b' }}>
                      <strong>⚠️ 避坑提示：</strong>获取 Client ID / Secret 均在 <strong>Google Cloud Console</strong> 中进行；已配置过旧版 <code>/copilot/</code> 回调地址的用户同样兼容无需重配。
                    </div>
                    <ol style={{ paddingLeft: '16px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <li>打开 <a href="https://console.cloud.google.com/" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--ui-accent)', textDecoration: 'underline' }}>Google Cloud Console</a> 新建项目并启用 <strong>Google Search Console API</strong>。</li>
                      <li>在 <strong>OAuth 同意屏幕</strong> 选择 External，并在 Test users 中添加您的 Gmail 账号。</li>
                      <li>在 <strong>凭据 → 创建 OAuth 客户端 ID（Web 应用）</strong> 中添加已授权重定向 URI：<code>{gscRedirectUri}</code>。</li>
                      <li>复制生成的 Client ID 与 Client Secret 填入下方即可绑定。</li>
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

            <div className="gsc-fallback-row">
              <span className="or-divider">或免授权导入（周期：{getTimeframeLabel(timeframe)}）：</span>
              <div className="file-upload-wrapper">
                <label className="file-label">
                  📁 上传 GSC 导出的 CSV
                  <input type="file" accept=".csv" onChange={handleGscFileUpload} style={{ display: 'none' }} />
                </label>
              </div>
              <button className="text-link-btn" onClick={() => setIsPasteOpen(true)}>
                📋 粘贴关键词文本导入
              </button>
            </div>
          </div>
        ) : (
          <div className="semrush-upload-grid">
            <h3 style={{ marginBottom: '6px', fontSize: '15px' }}>📈 导入 Semrush 竞品关键词数据</h3>
            <p className="description">上传从 Semrush 导出的关键词 CSV，包含 Keyword、Volume 和 Keyword Difficulty % 指标。</p>
            <div className="form-inputs-row">
              <div className="file-upload-wrapper">
                <label className="file-label primary-glow-btn">
                  📁 选择 Semrush CSV 文件
                  <input type="file" accept=".csv" onChange={handleSemrushFileUpload} style={{ display: 'none' }} />
                </label>
              </div>
              <p className="file-hint" style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>支持分号 (;) 或逗号 (,) 分隔的 Semrush 导出格式</p>
            </div>
          </div>
        )}
      </div>

      {/* Metrics Cards */}
      <div className="gsc-metrics-grid">
        <div className="metric-card writer-gsc-card">
          <h4>分析词汇总数</h4>
          <p className="metric-value">{totalQueries}</p>
          <span>当前分类下的可用关键词</span>
        </div>

        {activeTab === 'gsc' ? (
          <>
            <div className="metric-card writer-gsc-card">
              <h4>总点击量</h4>
              <p className="metric-value text-green">{totalClicks}</p>
              <span>{getTimeframeLabel(timeframe)}内表现</span>
            </div>
            <div className="metric-card writer-gsc-card">
              <h4>总曝光量</h4>
              <p className="metric-value text-blue">{totalImpressions}</p>
              <span>产生搜索曝光机会的次数</span>
            </div>
          </>
        ) : (
          <>
            <div className="metric-card writer-gsc-card">
              <h4>竞品总月搜索量</h4>
              <p className="metric-value text-blue">{totalVol}</p>
              <span>潜在月度搜索流量空间</span>
            </div>
            <div className="metric-card writer-gsc-card">
              <h4>平均关键词难度 (KD)</h4>
              <p className={`metric-value ${avgKd < 30 ? 'text-green' : avgKd < 50 ? 'text-amber' : 'text-red'}`}>{avgKd}%</p>
              <span>平均竞争难度指标</span>
            </div>
          </>
        )}

        <div className="metric-card writer-gsc-card">
          <h4>已建档写作率</h4>
          <p className="metric-value">
            {writtenCount} <span className="fraction" style={{ fontSize: '15px', color: 'var(--color-text-muted)' }}>/ {totalQueries}</span>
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
      <div className="keywords-list-section writer-gsc-card">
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
                  ✨ AI 智能挑词建档
                </button>
                <button className="danger-text-btn" onClick={onClearKeywords}>
                  清空词库
                </button>
              </>
            )}
          </div>
        </div>

        <div className="table-responsive" tabIndex={0} role="region" aria-label="关键词结果">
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
                  <td colSpan={7} className="text-center no-data-cell">
                    暂无符合筛选条件的关键词。请在上方同步 GSC 数据、上传 CSV 或粘贴关键词！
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
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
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
                          <td className="text-center font-mono">{((kw.ctr || 0) * 100).toFixed(2)}%</td>
                          <td className="text-center font-mono">{(kw.position || 0).toFixed(1)}</td>
                        </>
                      ) : (
                        <>
                          <td className="text-center font-mono">{kw.volume}</td>
                          <td className="text-center font-mono">
                            <span className={kw.kd < 30 ? 'text-green' : kw.kd < 50 ? 'text-amber' : 'text-red'}>
                              {kw.kd}%
                            </span>
                          </td>
                          <td className="text-center font-mono">${(kw.cpc || 0).toFixed(2)}</td>
                          <td className="text-center font-mono">{(kw.competition || 0).toFixed(2)}</td>
                        </>
                      )}
                      <td className="text-center actions-cell">
                        {linkedArticle ? (
                          <button
                            className="action-btn outline-success"
                            onClick={() => onStartWriting(kw, linkedArticle)}
                            title="继续编辑此文章"
                          >
                            📝 已建档 ({linkedArticle.score ? `${linkedArticle.score}分` : '草稿'})
                          </button>
                        ) : (
                          <button
                            className="action-btn btn-primary"
                            onClick={() => onStartWriting(kw)}
                            title="以此关键词建档并进入编辑器"
                          >
                            ✍️ 写文章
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
        <div className="modal-overlay" onClick={() => setIsPasteOpen(false)}>
          <div className="modal-content writer-gsc-card" onClick={(e) => e.stopPropagation()} style={{ padding: '24px', gap: '16px' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 700 }}>📋 粘贴关键词文本导入</h2>
            <p style={{ fontSize: '12.5px', color: 'var(--color-text-secondary)' }}>每行一个关键词，或粘贴逗号 / Tab 分隔的 GSC 指标文本（关键词, 点击, 曝光, CTR, 排名）。</p>
            <textarea
              className="paste-textarea"
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={'programmatic seo, 10, 100, 10%, 12.3\nseo audit tool\ncontent optimization guide'}
              rows={8}
            />
            <div className="modal-footer" style={{ padding: 0, borderTop: 'none', background: 'transparent' }}>
              <button className="secondary-btn" onClick={() => setIsPasteOpen(false)}>取消</button>
              <button className="primary-btn" onClick={handlePasteKeywords}>开始解析导入</button>
            </div>
          </div>
        </div>
      )}

      {/* AI Recommendation Modal */}
      {isAiModalOpen && (
        <div className="modal-overlay" onClick={() => !isAiLoading && setIsAiModalOpen(false)}>
          <div className="modal-content ai-recommend-modal writer-gsc-card" onClick={(e) => e.stopPropagation()} style={{ padding: '24px' }}>
            {isAiLoading ? (
              <div className="ai-loading-container">
                <div className="ai-spinner"></div>
                <h3>🪄 主站大模型正在智能分析关键词指标...</h3>
                <p className="loading-step-text">{aiLoadingStep || '正在整理关键词列表并评估商机...'}</p>
                <div className="loading-progress-bar">
                  <div className="loading-progress-fill"></div>
                </div>
              </div>
            ) : aiRecommendations.length > 0 ? (
              <div className="ai-results-container">
                <div className="ai-results-header">
                  <h2>🎉 AI 智能挑选的黄金关键词</h2>
                  <p>从当前分类前 100 个高频词中筛选出最契合【{
                    recommendFocus === 'balanced' ? '综合潜力' :
                    recommendFocus === 'quick-wins' ? '冲刺快速突破' :
                    recommendFocus === 'commercial' ? '商业转化与高意向' : '长尾主题构建'
                  }】的选题：</p>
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
                          onChange={() => {}}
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

                <div className="ai-results-footer">
                  <button className="secondary-btn" onClick={() => setIsAiModalOpen(false)}>取消</button>
                  <button className="ai-save-markings-btn" onClick={handleSaveAiMarkingsOnly}>
                    仅标记并高亮在列表
                  </button>
                  <button className="primary-glow-btn" onClick={handleBatchWritingSubmit}>
                    🚀 一键批量建档并进入写作 ({aiRecommendations.filter(r => r.selected).length})
                  </button>
                </div>
              </div>
            ) : (
              <div className="ai-config-container">
                <h2>🪄 AI 关键词一键智能推荐</h2>
                <p className="description">
                  结合 GSC 真实点击/曝光/排名或 Semrush 搜索量/难度指标，调用主站大模型挑选回报率最高的黄金选题。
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
                      <p>侧重排名在第一页边缘（11-20名）或曝光高但 CTR 偏低的红利词。</p>
                    </button>
                    <button
                      className={`strategy-card-btn ${recommendFocus === 'commercial' ? 'active' : ''}`}
                      onClick={() => setRecommendFocus('commercial')}
                    >
                      <h4>💎 商业高转化优先</h4>
                      <p>侧重包含“对比、教程、如何、评测”或高 CPC 的强意向词。</p>
                    </button>
                    <button
                      className={`strategy-card-btn ${recommendFocus === 'long-tail' ? 'active' : ''}`}
                      onClick={() => setRecommendFocus('long-tail')}
                    >
                      <h4>🌱 长尾主题构建</h4>
                      <p>侧重具体问答与细分需求长尾词，快速建立垂直主题权威。</p>
                    </button>
                  </div>
                </div>

                <div className="keywords-count-info">
                  💡 当前分类下共有 <strong>{
                    keywords.filter(k => k.source === activeTab && (activeTab === 'gsc' ? k.timeframe === timeframe : true)).length
                  }</strong> 个可用词，将抽取指标排名前 100 的词汇进行精细评估。
                </div>

                <div className="ai-results-footer">
                  <button className="secondary-btn" onClick={() => setIsAiModalOpen(false)}>取消</button>
                  <button className="primary-glow-btn" onClick={handleRunAiRecommendation}>开始智能分析</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
