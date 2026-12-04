import React, { useState, useEffect } from 'react';
import Sidebar from './components/Sidebar';
import GscPanel from './components/GscPanel';
import Editor from './components/Editor';
import EvaluatorPanel from './components/EvaluatorPanel';
import SERPPreview from './components/SERPPreview';

import {
  getArticles,
  saveArticles,
  saveArticle,
  deleteArticle,
  getCurrentArticleId,
  setCurrentArticleId,
  getSettings,
  saveSettings,
  getGscKeywords,
  saveGscKeywords,
  addGscKeywords,
  deleteGscKeyword,
  clearGscKeywords,
  linkKeywordToArticle
} from './utils/storage';

import { evaluateLocally, generateArticle, callLLM } from './utils/evaluationService';
import { parseMarkdown, stripMarkdown } from './utils/markdownParser';

const PROVIDERS_INFO = {
  gemini: { name: 'Google Gemini', defaultModel: 'gemini-2.5-flash', placeholderBase: 'https://generativelanguage.googleapis.com/v1beta' },
  openai: { name: 'OpenAI', defaultModel: 'gpt-4o-mini', placeholderBase: 'https://api.openai.com/v1' },
  deepseek: { name: 'DeepSeek', defaultModel: 'deepseek-chat', placeholderBase: 'https://api.deepseek.com/v1' },
  qwen: { name: 'Ali Qwen', defaultModel: 'qwen-plus', placeholderBase: 'https://dashscope.aliyuncs.com/compatible-mode/v1' },
  grok: { name: 'xAI Grok', defaultModel: 'latest', placeholderBase: 'https://api.x.ai/v1' },
  zhipu: { name: 'Zhipu AI', defaultModel: 'glm-4-flash', placeholderBase: 'https://open.bigmodel.cn/api/paas/v4' },
  agnes: { name: 'Agnes AI', defaultModel: 'Agnes-2.0-Flash', placeholderBase: 'https://apihub.agnes-ai.com/v1' },
  custom: { name: 'Custom Proxy / Engine', defaultModel: '', placeholderBase: 'https://your-proxy.example.com/v1' }
};

const PROVIDERS_MODELS = {
  gemini: [
    { value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
    { value: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
    { value: 'gemini-1.5-flash', label: 'Gemini 1.5 Flash' },
    { value: 'gemini-1.5-pro', label: 'Gemini 1.5 Pro' }
  ],
  openai: [
    { value: 'gpt-4o-mini', label: 'GPT-4o Mini' },
    { value: 'gpt-4o', label: 'GPT-4o' },
    { value: 'gpt-4.1-mini', label: 'GPT-4.1 Mini' },
    { value: 'o1-mini', label: 'o1 Mini' },
    { value: 'o3-mini', label: 'o3 Mini' }
  ],
  deepseek: [
    { value: 'deepseek-chat', label: 'DeepSeek-V3 (Chat)' },
    { value: 'deepseek-reasoner', label: 'DeepSeek-R1 (Reasoner)' }
  ],
  qwen: [
    { value: 'qwen-plus', label: 'Qwen Plus (通义千问)' },
    { value: 'qwen-max', label: 'Qwen Max (通义千问)' },
    { value: 'qwen-turbo', label: 'Qwen Turbo' }
  ],
  grok: [
    { value: 'grok-4.5', label: 'Grok 4.5 (最新旗舰大模型)' },
    { value: 'grok-4', label: 'Grok 4' },
    { value: 'grok-3', label: 'Grok 3' },
    { value: 'grok-2-1212', label: 'Grok 2 1212' },
    { value: 'grok-beta', label: 'Grok Beta' },
    { value: 'latest', label: 'Latest (自动最强)' }
  ],
  zhipu: [
    { value: 'glm-4-flash', label: 'GLM-4 Flash' },
    { value: 'glm-4-plus', label: 'GLM-4 Plus' }
  ],
  agnes: [
    { value: 'Agnes-2.0-Flash', label: 'Agnes 2.0 Flash' }
  ],
  custom: [
    { value: 'grok-4.5', label: 'OpenAI Compatible: Grok 4.5' },
    { value: 'gpt-4o-mini', label: 'OpenAI Compatible: GPT-4o Mini' },
    { value: 'deepseek-chat', label: 'OpenAI Compatible: DeepSeek Chat' },
    { value: 'gemini-2.5-flash', label: 'Gemini Compatible: Gemini 2.5 Flash' }
  ]
};

export default function App() {
  const [articles, setArticles] = useState([]);
  const [currentId, setCurrentId] = useState('');
  const [activeMainTab, setActiveMainTab] = useState('gsc'); // 'gsc' | 'workspace'
  const [activeTab, setActiveTab] = useState('editor'); // 'editor' | 'evaluator' | 'serp'
  const [gscKeywords, setGscKeywords] = useState([]);
  const [settings, setSettings] = useState(getSettings());
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isCustomModel, setIsCustomModel] = useState(false);
  const [copyStatus, setCopyStatus] = useState('📋 复制全文');

  // AI loading status
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState('');

  // Sync settings when modified externally (e.g. from Portal page)
  useEffect(() => {
    const handleStorage = (e) => {
      if (!e.key || e.key === 'seo_writer_settings') {
        setSettings(getSettings());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Initial load
  useEffect(() => {
    const list = getArticles();
    setArticles(list);
    
    const activeId = getCurrentArticleId();
    if (list.some(a => a.id === activeId)) {
      setCurrentId(activeId);
    } else if (list.length > 0) {
      setCurrentId(list[0].id);
      setCurrentArticleId(list[0].id);
    }

    setGscKeywords(getGscKeywords());
  }, []);

  const activeArticle = articles.find(a => a.id === currentId);

  // Update Top-level Article text and calculate real-time local score
  const handleChangeArticle = (updated) => {
    const localReport = evaluateLocally(updated);
    
    // Check if the incoming updated object already has a fresh AI report
    const hasIncomingAiReport = updated.evaluationReport && !updated.evaluationReport.isProvisional;
    
    let finalScore = updated.score;
    let finalStatus = updated.status;
    let finalReport = updated.evaluationReport;
    
    if (!hasIncomingAiReport) {
      // Check if the existing article already had an AI evaluation report
      const existingReport = activeArticle?.evaluationReport;
      const wasAiEvaluated = existingReport && !existingReport.isProvisional;
      const contentChanged = activeArticle && (
        activeArticle.content !== updated.content ||
        activeArticle.title !== updated.title ||
        activeArticle.keyword !== updated.keyword ||
        activeArticle.metaTitle !== updated.metaTitle ||
        activeArticle.metaDescription !== updated.metaDescription
      );
      
      if (wasAiEvaluated) {
        // Preserve AI score and status, but mark the report as dirty if content changed
        finalScore = activeArticle.score;
        finalStatus = activeArticle.status;
        finalReport = {
          ...existingReport,
          isDirty: contentChanged ? true : existingReport.isDirty
        };
      } else {
        // Fallback to local draft evaluation
        finalScore = localReport.totalScore;
        finalStatus = 'draft';
        finalReport = localReport;
      }
    }

    const finalArticle = {
      ...updated,
      score: finalScore,
      status: finalStatus,
      evaluationReport: finalReport,
      updatedAt: new Date().toISOString()
    };

    const newArticles = articles.map(a => a.id === updated.id ? finalArticle : a);
    setArticles(newArticles);
    saveArticle(finalArticle);
  };

  const handleSelectArticle = (id) => {
    setCurrentId(id);
    setCurrentArticleId(id);
  };

  const handleNewArticle = () => {
    const newArt = {
      id: `art-${Math.random().toString(36).substr(2, 9)}`,
      title: '新建无标题文章',
      keyword: '',
      secondaryKeywords: '',
      metaTitle: '',
      metaDescription: '',
      content: '# 新建无标题文章\n\n在此输入您的文章正文...',
      score: null,
      gscTimeframe: 'none',
      status: 'draft',
      evaluationReport: null,
      updatedAt: new Date().toISOString()
    };

    // Calculate initial local scores
    const initReport = evaluateLocally(newArt);
    newArt.score = initReport.totalScore;
    newArt.evaluationReport = initReport;

    const newList = [...articles, newArt];
    setArticles(newList);
    saveArticles(newList);
    
    setCurrentId(newArt.id);
    setCurrentArticleId(newArt.id);
    setActiveMainTab('workspace');
    setActiveTab('editor');
  };

  const handleDeleteArticle = (id) => {
    const list = deleteArticle(id);
    setArticles(list);
    
    if (currentId === id) {
      setCurrentId(list[0].id);
      setCurrentArticleId(list[0].id);
    }
  };

  // Click Keyword in GSC table -> go to editor draft
  const handleStartWriting = (kw, existingArticle = null) => {
    if (existingArticle) {
      setCurrentId(existingArticle.id);
      setCurrentArticleId(existingArticle.id);
      setActiveMainTab('workspace');
      setActiveTab('editor');
      return;
    }

    // Create a new bound article draft
    const newArt = {
      id: `art-${Math.random().toString(36).substr(2, 9)}`,
      title: `${kw.query} - 深度优化指南`,
      keyword: kw.query,
      secondaryKeywords: '',
      metaTitle: `${kw.query} - 快速指引与实用指南`,
      metaDescription: `想要了解关于 ${kw.query} 的具体操作？本文为您提供深入详实的解答、核心步骤以及实战干货，点击了解详情。`,
      content: `# ${kw.query} - 深度优化指南\n\n在本节中开始撰写关于 **${kw.query}** 的专业文章...\n\n`,
      score: null,
      gscTimeframe: kw.timeframe || 'none',
      gscSource: kw.source || 'gsc',
      status: 'draft',
      evaluationReport: null,
      updatedAt: new Date().toISOString()
    };

    const initReport = evaluateLocally(newArt);
    newArt.score = initReport.totalScore;
    newArt.evaluationReport = initReport;

    const newList = [...articles, newArt];
    setArticles(newList);
    saveArticles(newList);

    // Link keyword to article in localstorage list
    linkKeywordToArticle(kw.query, kw.timeframe, kw.source, newArt.id);
    
    // Refresh keywords list
    setGscKeywords(getGscKeywords());

    setCurrentId(newArt.id);
    setCurrentArticleId(newArt.id);
    setActiveMainTab('workspace');
    setActiveTab('editor');
  };

  // Settings handlers
  const handleUpdateSettings = (key, value) => {
    setSettings(prev => {
      const updated = { ...prev, [key]: value };
      saveSettings(updated);
      return updated;
    });
  };

  const handleProviderSettingsChange = (provider, field, value) => {
    setSettings(prev => {
      const updated = { ...prev };
      if (!updated.providers[provider]) {
        updated.providers[provider] = {};
      }
      updated.providers[provider][field] = value;
      saveSettings(updated);
      return updated;
    });
  };

  // Keyword operations
  const handleImportKeywords = (list) => {
    const updated = addGscKeywords(list);
    setGscKeywords(updated);
  };

  const handleDeleteKeyword = (id) => {
    const updated = deleteGscKeyword(id);
    setGscKeywords(updated);
  };

  const handleClearKeywords = () => {
    if (confirm('确定要清空所有的关键词记录吗？')) {
      const updated = clearGscKeywords();
      setGscKeywords(updated);
    }
  };

  const handleUpdateKeywords = (updatedList) => {
    saveGscKeywords(updatedList);
    setGscKeywords(updatedList);
  };

  const handleBatchStartWriting = (selectedKeywords) => {
    const newArticles = [];
    const updatedKeywords = [...gscKeywords];
    
    selectedKeywords.forEach(kw => {
      const articleId = `art-${Math.random().toString(36).substr(2, 9)}`;
      const newArt = {
        id: articleId,
        title: `${kw.query} - 深度优化指南`,
        keyword: kw.query,
        secondaryKeywords: '',
        metaTitle: `${kw.query} - 快速指引与实用指南`,
        metaDescription: `想要了解关于 ${kw.query} 的具体操作？本文为您提供深入详实的解答、核心步骤以及实战干货，点击了解详情。`,
        content: `# ${kw.query} - 深度优化指南\n\n在本节中开始撰写关于 **${kw.query}** 的专业文章...\n\n`,
        score: null,
        gscTimeframe: kw.timeframe || 'none',
        gscSource: kw.source || 'gsc',
        status: 'draft',
        evaluationReport: null,
        updatedAt: new Date().toISOString()
      };
      
      const initReport = evaluateLocally(newArt);
      newArt.score = initReport.totalScore;
      newArt.evaluationReport = initReport;
      
      newArticles.push(newArt);

      // Link keyword in local copy
      const kwIndex = updatedKeywords.findIndex(k => 
        k.query === kw.query && 
        k.source === kw.source && 
        (kw.source === 'gsc' ? k.timeframe === kw.timeframe : true)
      );
      if (kwIndex >= 0) {
        updatedKeywords[kwIndex].articleId = articleId;
        updatedKeywords[kwIndex].aiRecommended = kw.aiRecommended;
        updatedKeywords[kwIndex].aiScore = kw.aiScore;
        updatedKeywords[kwIndex].aiRationale = kw.aiRationale;
        updatedKeywords[kwIndex].aiIntent = kw.aiIntent;
        updatedKeywords[kwIndex].aiTag = kw.aiTag;
      }
    });

    const mergedArticles = [...articles, ...newArticles];
    setArticles(mergedArticles);
    saveArticles(mergedArticles);

    saveGscKeywords(updatedKeywords);
    setGscKeywords(updatedKeywords);

    alert(`🎉 成功批量建档 ${newArticles.length} 篇文章！`);
    
    if (newArticles.length > 0) {
      setCurrentId(newArticles[0].id);
      setCurrentArticleId(newArticles[0].id);
    }
    setActiveMainTab('workspace');
    setActiveTab('editor');
  };

  // Full step-by-step article generator
  const handleGenerateAIMarkdown = async () => {
    if (!activeArticle || !activeArticle.keyword) {
      alert('请先在顶部设置“核心关键词”后再运行 AI 智能生成。');
      return;
    }

    setIsGenerating(true);
    setGenerationProgress('🤖 正在请求大模型开始策划写作方案...');
    try {
      const result = await generateArticle({
        keyword: activeArticle.keyword,
        secondaryKeywords: activeArticle.secondaryKeywords,
        timeframe: activeArticle.gscTimeframe,
        settings,
        onProgress: (msg) => setGenerationProgress(msg)
      });

      // Write results to active article
      const finalized = {
        ...activeArticle,
        title: result.title,
        content: result.content,
        metaTitle: result.metaTitle,
        metaDescription: result.metaDescription,
        status: 'draft' // Mark draft first, force review
      };

      handleChangeArticle(finalized);
      alert(`🎉 AI 写作完成！已将文章和 SEO 网页元数据写入编辑器。`);
      
      // Auto open evaluator to show suggestions
      setActiveTab('evaluator');
    } catch (err) {
      alert(err.message || 'AI 写作失败，请检查您的 API 配置。');
    } finally {
      setIsGenerating(false);
      setGenerationProgress('');
    }
  };

  // Copy Full Text helper (Strips markdown tags for plain text, and adds HTML blob for rich text)
  const handleCopyFullText = () => {
    if (!activeArticle) return;
    try {
      const htmlText = parseMarkdown(activeArticle.content);
      const plainText = stripMarkdown(activeArticle.content);

      const blobHtml = new Blob([htmlText], { type: 'text/html' });
      const blobText = new Blob([plainText], { type: 'text/plain' });

      const item = new ClipboardItem({
        'text/html': blobHtml,
        'text/plain': blobText
      });

      navigator.clipboard.write([item]).then(() => {
        setCopyStatus('✓ 已复制!');
        setTimeout(() => setCopyStatus('📋 复制全文'), 2000);
      }).catch(() => {
        // Fallback to plain text writeText if ClipboardItem fails
        navigator.clipboard.writeText(plainText).then(() => {
          setCopyStatus('✓ 已复制!');
          setTimeout(() => setCopyStatus('📋 复制全文'), 2000);
        });
      });
    } catch {
      // Standard fallback
      const plainText = stripMarkdown(activeArticle.content);
      navigator.clipboard.writeText(plainText).then(() => {
        setCopyStatus('✓ 已复制!');
        setTimeout(() => setCopyStatus('📋 复制全文'), 2000);
      });
    }
  };

  // Export article as Word (.doc HTML container) file
  const handleExportWord = () => {
    if (!activeArticle) return;
    const htmlContent = parseMarkdown(activeArticle.content);
    const docHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="utf-8">
        <title>${activeArticle.title}</title>
        <style>
          body { font-family: Calibri, sans-serif; line-height: 1.6; padding: 20px; }
          h1 { font-size: 22pt; color: #1e3a8a; margin-bottom: 12pt; font-weight: bold; }
          h2 { font-size: 16pt; color: #0f766e; margin-top: 18pt; margin-bottom: 6pt; font-weight: bold; }
          h3 { font-size: 13pt; margin-top: 12pt; margin-bottom: 4pt; font-weight: bold; }
          p { margin-bottom: 10pt; font-size: 11pt; color: #333333; }
          ul, ol { margin-bottom: 10pt; padding-left: 20pt; }
          li { margin-bottom: 4pt; font-size: 11pt; color: #333333; }
          blockquote { border-left: 3pt solid #6366f1; padding-left: 10pt; color: #555555; background: #f9fafb; margin-bottom: 10pt; }
        </style>
      </head>
      <body>
        ${htmlContent}
      </body>
      </html>
    `;
    const blob = new Blob(['\ufeff' + docHtml], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeArticle.title || 'untitled'}.doc`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Export article as Markdown file
  const handleExportMarkdown = () => {
    if (!activeArticle) return;
    
    const metaBlock = `---
title: ${activeArticle.title}
keyword: ${activeArticle.keyword}
meta_title: ${activeArticle.metaTitle}
meta_description: ${activeArticle.metaDescription}
score: ${activeArticle.score || 'unrated'}
---

`;

    const blob = new Blob([metaBlock + activeArticle.content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeArticle.title || 'untitled'}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const currentProvider = settings.apiType || 'gemini';
  const providerConfig = settings.providers[currentProvider] || { apiKey: '', apiBaseUrl: '', modelName: '' };
  const currentProviderInfo = PROVIDERS_INFO[currentProvider] || PROVIDERS_INFO.gemini;
  const currentProviderModels = PROVIDERS_MODELS[currentProvider] || [];
  const isPresetModel = currentProviderModels.some(model => model.value === providerConfig.modelName);
  const modelSelectValue = (isCustomModel || !isPresetModel) ? 'custom' : providerConfig.modelName;

  const isCopilot = window.location.pathname.includes('/copilot') || window.location.port === '5174';
  const activePath = isCopilot ? '/copilot/' : '/writer/';

  return (
    <div className="app-container" style={{ flexDirection: 'column', height: '100vh', width: '100vw', display: 'flex' }}>
      {/* Top Navigation Bar */}
      <div className="top-nav-bar" style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '10px 24px',
        background: 'rgba(13, 14, 22, 0.95)',
        backdropFilter: 'blur(12px)',
        borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
        width: '100%',
        height: '50px',
        flexShrink: 0,
        zIndex: 1000
      }}>
        <div className="top-nav-logo" style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          fontWeight: '700',
          fontSize: '14px',
          color: '#ffffff'
        }}>
          <span className="logo-icon" style={{ filter: 'drop-shadow(0 0 6px #6366f1)', fontSize: '16px' }}>🚀</span>
          <span className="logo-text" style={{
            background: 'linear-gradient(135deg, #ffffff 0%, #a855f7 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            letterSpacing: '-0.2px'
          }}>SEO 智能全自动写作系统</span>
        </div>
        <div className="top-nav-links" style={{
          display: 'flex',
          gap: '6px'
        }}>
          <a href="/" style={{
            color: '#9ca3af',
            textDecoration: 'none',
            fontSize: '12px',
            fontWeight: '600',
            padding: '5px 12px',
            borderRadius: '6px',
            transition: 'all 0.2s'
          }}>
            🏠 工作台首页
          </a>
          <a href="/copilot/" style={{
            color: activePath === '/copilot/' ? '#ffffff' : '#9ca3af',
            background: activePath === '/copilot/' ? 'rgba(99, 102, 241, 0.15)' : 'none',
            border: activePath === '/copilot/' ? '1px solid rgba(99, 102, 241, 0.25)' : '1px solid transparent',
            textDecoration: 'none',
            fontSize: '12px',
            fontWeight: '600',
            padding: '5px 12px',
            borderRadius: '6px',
            transition: 'all 0.2s'
          }}>
            📊 GSC & 竞品分析
          </a>
          <a href="/writer/" style={{
            color: activePath === '/writer/' ? '#ffffff' : '#9ca3af',
            background: activePath === '/writer/' ? 'rgba(99, 102, 241, 0.15)' : 'none',
            border: activePath === '/writer/' ? '1px solid rgba(99, 102, 241, 0.25)' : '1px solid transparent',
            textDecoration: 'none',
            fontSize: '12px',
            fontWeight: '600',
            padding: '5px 12px',
            borderRadius: '6px',
            transition: 'all 0.2s'
          }}>
            ✍️ 深度内容优化
          </a>
        </div>
      </div>

      <div className="app-body-layout" style={{ display: 'flex', flex: 1, overflow: 'hidden', width: '100%' }}>
      {/* Sidebar */}
      <Sidebar
        articles={articles}
        currentId={currentId}
        activeMainTab={activeMainTab}
        onSelectMainTab={setActiveMainTab}
        onSelectArticle={handleSelectArticle}
        onNewArticle={handleNewArticle}
        onDeleteArticle={handleDeleteArticle}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      {/* Main Content Pane */}
      <main className="main-content">
        {activeMainTab === 'gsc' ? (
          <GscPanel
            keywords={gscKeywords}
            articles={articles}
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onImportKeywords={handleImportKeywords}
            onDeleteKeyword={handleDeleteKeyword}
            onClearKeywords={handleClearKeywords}
            onStartWriting={handleStartWriting}
            onUpdateKeywords={handleUpdateKeywords}
            onBatchStartWriting={handleBatchStartWriting}
          />
        ) : (
          <div className="workspace-view">
            <header className="workspace-header card-glass">
              <div className="header-info">
                <h2>{activeArticle ? activeArticle.title : '加载中...'}</h2>
                {activeArticle && activeArticle.gscTimeframe && activeArticle.gscTimeframe !== 'none' && (
                  <span className={`timeframe-tag tf-${activeArticle.gscTimeframe}`}>
                    GSC 绑定: {activeArticle.keyword} ({activeArticle.gscTimeframe})
                  </span>
                )}
              </div>

              <nav className="workspace-tabs">
                <button
                  className={`tab-btn ${activeTab === 'editor' ? 'active' : ''}`}
                  onClick={() => setActiveTab('editor')}
                >
                  ✍️ 编辑器与协作者
                </button>
                <button
                  className={`tab-btn ${activeTab === 'evaluator' ? 'active' : ''}`}
                  onClick={() => setActiveTab('evaluator')}
                >
                  🔍 评分与审计 (
                  {activeArticle && activeArticle.score !== null ? (
                    <span className={activeArticle.score >= 80 ? 'text-green' : 'text-red'}>
                      {activeArticle.score}分
                    </span>
                  ) : (
                    '--'
                  )}
                  )
                </button>
                <button
                  className={`tab-btn ${activeTab === 'serp' ? 'active' : ''}`}
                  onClick={() => setActiveTab('serp')}
                >
                  💻 搜索结果 SERP 模拟
                </button>
              </nav>

              <div className="header-actions-group" style={{ display: 'flex', gap: '8px' }}>
                <button
                  className="export-action-btn"
                  onClick={() => {
                    if (activeArticle) localStorage.setItem('seo_writer_current_id', activeArticle.id);
                    window.location.href = '/writer/';
                  }}
                  disabled={!activeArticle}
                  style={{ background: 'linear-gradient(135deg, #6366f1 0%, #a855f7 100%)', color: 'white', border: 'none', fontWeight: '600' }}
                >
                  ✍️ 去 PWA 深度编辑器
                </button>
                <button className="export-action-btn" onClick={handleCopyFullText} disabled={!activeArticle}>
                  {copyStatus}
                </button>
                <button className="export-action-btn" onClick={handleExportMarkdown} disabled={!activeArticle}>
                  ⬇️ 导出 Markdown
                </button>
                <button className="export-action-btn" onClick={handleExportWord} disabled={!activeArticle}>
                  📝 导出 Word
                </button>
              </div>
            </header>

            {/* Inner Tabs panels */}
            <div className="workspace-body">
              {activeArticle ? (
                <>
                  {activeTab === 'editor' && (
                    <Editor
                      article={activeArticle}
                      onChangeArticle={handleChangeArticle}
                      settings={settings}
                      onGenerateArticle={handleGenerateAIMarkdown}
                      isGenerating={isGenerating}
                      generationProgress={generationProgress}
                    />
                  )}
                  {activeTab === 'evaluator' && (
                    <EvaluatorPanel
                      article={activeArticle}
                      settings={settings}
                      onUpdateArticle={handleChangeArticle}
                    />
                  )}
                  {activeTab === 'serp' && (
                    <SERPPreview
                      article={activeArticle}
                      onChangeArticle={handleChangeArticle}
                      onGenerateAIMeta={async () => {
                        // Optional AI Meta variations helper inside SERPPreview
                        const prompt = `Please suggest 3 different clickable Meta Title and Description pairs for an article targeting key: "${activeArticle.keyword}".
Return JSON in this format:
[
  { "category": "CTR-Optimized", "title": "...", "description": "...", "score": 95, "rationale": "..." },
  { "category": "SEO-Focused", "title": "...", "description": "...", "score": 90, "rationale": "..." },
  { "category": "AI-friendly", "title": "...", "description": "...", "score": 88, "rationale": "..." }
]`;
                        const res = await callLLM(prompt, settings, 'SEO Meta Generator', true);
                        return JSON.parse(res);
                      }}
                    />
                  )}
                </>
              ) : (
                <div className="empty-workspace card-glass">
                  <h2>无选定文章</h2>
                  <p>请点击侧边栏的“新建”或者前往“GSC 效果关键词”面板建立文章草稿。</p>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
      </div>

      {/* API Settings Modal */}
      {isSettingsOpen && (
        <div className="modal-overlay">
          <div className="modal-content settings-modal card-glass">
            <h2>⚙️ 系统 API 设置中心</h2>
            <p className="description">配置不同的大语言模型引擎、API 密钥以及端点地址。密钥保存在当前浏览器中，请勿在公共设备上保存。</p>

            <div className="settings-section">
              <h3>选择大模型提供商</h3>
              <div className="provider-grid">
                {Object.entries(PROVIDERS_INFO).map(([key, info]) => (
                  <button
                    key={key}
                    className={`provider-card-btn ${settings.apiType === key ? 'active' : ''}`}
                    onClick={() => handleUpdateSettings('apiType', key)}
                  >
                    <span className="provider-name">{info.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="settings-section form-inputs">
              <h3>{currentProviderInfo.name} 详细配置</h3>
              
              <div className="input-field">
                <label>API Key</label>
                <input
                  type="password"
                  value={providerConfig.apiKey || ''}
                  onChange={(e) => handleProviderSettingsChange(currentProvider, 'apiKey', e.target.value)}
                  placeholder="输入 API Key / 令牌"
                />
              </div>

              <div className="input-field">
                <label>API Base URL (自定义端点/中转网址)</label>
                <input
                  type="text"
                  value={providerConfig.apiBaseUrl || ''}
                  onChange={(e) => handleProviderSettingsChange(currentProvider, 'apiBaseUrl', e.target.value)}
                  placeholder={currentProviderInfo.placeholderBase}
                />
              </div>

              <div className="input-field">
                <label>指定模型名称 (Model Name)</label>
                <select
                  value={modelSelectValue}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'custom') {
                      setIsCustomModel(true);
                    } else {
                      setIsCustomModel(false);
                      handleProviderSettingsChange(currentProvider, 'modelName', val);
                    }
                  }}
                >
                  {currentProviderModels.map(model => (
                    <option key={model.value} value={model.value}>{model.label}</option>
                  ))}
                  <option value="custom">⚙️ 自定义模型...</option>
                </select>
              </div>

              {(modelSelectValue === 'custom' || isCustomModel) && (
                <div className="input-field">
                  <label>自定义模型代码 (Model Code)</label>
                  <input
                    type="text"
                    value={providerConfig.modelName || ''}
                    onChange={(e) => handleProviderSettingsChange(currentProvider, 'modelName', e.target.value)}
                    placeholder="请输入特定模型代码，例如 grok-4.5, deepseek-reasoner, claude-3-5-sonnet 等"
                  />
                </div>
              )}

              {currentProvider === 'custom' && (
                <>
                  <div className="input-field">
                    <label>API 调用协议</label>
                    <select
                      value={providerConfig.apiFormat || 'openai'}
                      onChange={(e) => handleProviderSettingsChange(currentProvider, 'apiFormat', e.target.value)}
                    >
                      <option value="openai">OpenAI 兼容协议</option>
                      <option value="gemini">Gemini 官方协议</option>
                      <option value="custom_http">完全自定义 HTTP 请求</option>
                    </select>
                  </div>

                  {(providerConfig.apiFormat || 'openai') === 'custom_http' && (
                    <>
                      <div className="input-field">
                        <label>API 完整 URL</label>
                        <input
                          type="text"
                          value={providerConfig.customUrl || ''}
                          onChange={(e) => handleProviderSettingsChange(currentProvider, 'customUrl', e.target.value)}
                          placeholder="https://api.anthropic.com/v1/messages"
                        />
                      </div>
                      <div className="input-field">
                        <label>HTTP 请求头 (JSON)</label>
                        <textarea
                          value={providerConfig.customHeaders || ''}
                          onChange={(e) => handleProviderSettingsChange(currentProvider, 'customHeaders', e.target.value)}
                          rows={4}
                        />
                      </div>
                      <div className="input-field">
                        <label>请求体 JSON 模板</label>
                        <textarea
                          value={providerConfig.customBodyTemplate || ''}
                          onChange={(e) => handleProviderSettingsChange(currentProvider, 'customBodyTemplate', e.target.value)}
                          rows={8}
                        />
                      </div>
                      <div className="input-field">
                        <label>响应提取路径 (JSON Path)</label>
                        <input
                          type="text"
                          value={providerConfig.customResponsePath || ''}
                          onChange={(e) => handleProviderSettingsChange(currentProvider, 'customResponsePath', e.target.value)}
                          placeholder="choices.0.message.content"
                        />
                      </div>
                    </>
                  )}
                </>
              )}
            </div>

            <div className="settings-section" style={{ borderTop: '1px solid var(--color-border)', paddingTop: '16px', marginTop: '8px' }}>
              <h3 style={{ fontSize: '13px', fontWeight: '700', color: 'var(--color-text-primary)', marginBottom: '6px' }}>🌐 网站定位与品牌背景描述</h3>
              <p className="description" style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginBottom: '8px', lineHeight: '1.4' }}>
                设定当前绑定网站的商业定位或主要受众（例如产品特色、主营服务），AI 在生成文章和大纲时将自动适应此背景，让产出的内容与您的站点高度相关，并自然融入业务推广。
              </p>
              <div className="input-field">
                <textarea
                  value={settings.siteContext || ''}
                  onChange={(e) => handleUpdateSettings('siteContext', e.target.value)}
                  placeholder="示例：我们的网站是一站式远程招聘平台（SaaS），面向有出海招聘需求的科技企业，提供海外技术人才对接和薪酬代发。核心卖点是合规、快速定位精准人才..."
                  rows={3}
                  style={{
                    width: '100%',
                    background: 'rgba(0, 0, 0, 0.2)',
                    border: '1px solid var(--color-border)',
                    color: 'var(--color-text-primary)',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    outline: 'none',
                    fontSize: '12px',
                    resize: 'vertical',
                    fontFamily: 'var(--font-sans)',
                    lineHeight: '1.5',
                    marginTop: '4px'
                  }}
                />
              </div>
            </div>

            <div className="modal-footer">
              <button className="primary-glow-btn w-100" onClick={() => setIsSettingsOpen(false)}>
                ✓ 保存并应用配置
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
