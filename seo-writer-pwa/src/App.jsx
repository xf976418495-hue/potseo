import { useState, useEffect, useRef } from 'react';
import Sidebar from './components/Sidebar';
import Editor from './components/Editor';
import SERPPreview from './components/SERPPreview';
import GscPanel from './components/GscPanel';
import {
  getArticles,
  saveArticles,
  saveArticle,
  deleteArticle as dbDeleteArticle,
  getCurrentArticleId,
  setCurrentArticleId as dbSetCurrentArticleId,
  getSettings,
  saveSettings,
  getGscKeywords,
  saveGscKeywords,
  addGscKeywords,
  deleteGscKeyword,
  clearGscKeywords,
  linkKeywordToArticle
} from './utils/storage';
import { generateArticle, callLLM } from './utils/evaluationService';
import { translateContent } from './utils/translationService';
import { parseMarkdown } from './utils/markdownParser';

const PROVIDERS_INFO = {
  gemini: { name: 'Google Gemini', desc: 'Google 官方 Gemini API', icon: 'G', defaultModel: 'gemini-2.5-flash', placeholderBase: 'https://generativelanguage.googleapis.com/v1beta' },
  openai: { name: 'OpenAI 兼容接口', desc: 'OpenAI API 或兼容网关', icon: 'O', defaultModel: 'gpt-4o-mini', placeholderBase: 'https://api.openai.com/v1' },
  deepseek: { name: 'DeepSeek', desc: 'DeepSeek 对话与推理模型', icon: 'D', defaultModel: 'deepseek-chat', placeholderBase: 'https://api.deepseek.com/v1' },
  qwen: { name: '阿里通义千问', desc: 'DashScope 兼容模式接口', icon: 'Q', defaultModel: 'qwen-plus', placeholderBase: 'https://dashscope.aliyuncs.com/compatible-mode/v1' },
  grok: { name: 'xAI Grok', desc: 'xAI OpenAI 兼容接口', icon: 'X', defaultModel: 'grok-4.5', placeholderBase: 'https://api.x.ai/v1' },
  zhipu: { name: '智谱 AI', desc: 'BigModel GLM 接口', icon: 'Z', defaultModel: 'glm-4-flash', placeholderBase: 'https://open.bigmodel.cn/api/paas/v4' },
  agnes: { name: 'Agnes AI', desc: 'Agnes AI 模型网关', icon: 'A', defaultModel: 'Agnes-2.0-Flash', placeholderBase: 'https://apihub.agnes-ai.com/v1' },
  custom: { name: '自定义中转/引擎', desc: 'OneAPI、私有 API 或任意 HTTP 请求', icon: '*', defaultModel: '', placeholderBase: 'https://your-proxy.example.com/v1' }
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

function getInitialRouteState() {
  const params = new URLSearchParams(window.location.search);
  const view = params.get('view');
  const rightTab = params.get('tab');
  const hasOAuth = params.has('code') || params.has('error');
  const storedMode = localStorage.getItem('seo_writer_open_mode');
  if (storedMode) {
    localStorage.removeItem('seo_writer_open_mode');
  }

  if (hasOAuth || view === 'gsc' || storedMode === 'gsc') {
    return { mainTab: 'gsc', rightTab: 'preview' };
  }
  if (rightTab === 'copilot' || storedMode === 'copilot') {
    return { mainTab: 'workspace', rightTab: 'copilot' };
  }
  return { mainTab: 'workspace', rightTab: 'preview' };
}

export default function App() {
  const initialRoute = getInitialRouteState();
  const [articles, setArticles] = useState([]);
  const [currentId, setCurrentId] = useState('');
  const [activeMainTab, setActiveMainTab] = useState(initialRoute.mainTab); // 'gsc' | 'workspace'
  const [activeTab, setActiveTab] = useState('editor'); // 'editor' | 'evaluator' | 'serp'
  const [editorRightTab, setEditorRightTab] = useState(initialRoute.rightTab); // 'preview' | 'copilot'

  // GSC & Semrush Keywords State
  const [gscKeywords, setGscKeywords] = useState([]);

  // API Settings State (synced with potseo.com global header)
  const [settings, setSettings] = useState(() => getSettings());
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isCustomModel, setIsCustomModel] = useState(false);

  // AI Generator & Translation states
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState('');
  const [isTranslating, setIsTranslating] = useState(false);
  const [isTranslateOpen, setIsTranslateOpen] = useState(false);
  const [translationError, setTranslationError] = useState('');
  const [translateTargets, setTranslateTargets] = useState(['英语 (English)']);
  const [translationProgress, setTranslationProgress] = useState(null);
  const [translateSaveMode, setTranslateSaveMode] = useState('new');
  const saveTimerRef = useRef(null);
  const pendingArticleRef = useRef(null);
  const [saveStatus, setSaveStatus] = useState('saved');

  // Sync settings when modified from potseo.com Global Header modal or another tab
  useEffect(() => {
    const syncAll = (e) => {
      if (!e || !e.key || e.key === 'seo_writer_settings') {
        setSettings(getSettings());
      }
      if (e?.key === 'seo_writer_articles') {
        setArticles(getArticles());
      }
    };
    const handleGlobalCustomEvent = () => {
      setSettings(getSettings());
    };
    window.addEventListener('storage', syncAll);
    window.addEventListener('app_api_config_changed', handleGlobalCustomEvent);
    return () => {
      window.removeEventListener('storage', syncAll);
      window.removeEventListener('app_api_config_changed', handleGlobalCustomEvent);
    };
  }, []);

  // Load initial data on mount
  useEffect(() => {
    const list = getArticles();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setArticles(list);

    const savedId = getCurrentArticleId();
    if (list.some(a => a.id === savedId)) {
      setCurrentId(savedId);
    } else if (list.length > 0) {
      setCurrentId(list[0].id);
      dbSetCurrentArticleId(list[0].id);
    }

    setGscKeywords(getGscKeywords());
  }, []);

  useEffect(() => {
    const flushPendingSave = () => {
      if (!pendingArticleRef.current) return;
      try {
        saveArticle(pendingArticleRef.current);
        pendingArticleRef.current = null;
      } catch (error) {
        console.error('保存文章失败', error);
      }
    };
    window.addEventListener('beforeunload', flushPendingSave);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      flushPendingSave();
      window.removeEventListener('beforeunload', flushPendingSave);
    };
  }, []);

  const activeArticle = articles.find(a => a.id === currentId) || null;

  const handleSelectArticle = (id) => {
    setCurrentId(id);
    dbSetCurrentArticleId(id);
  };

  const handleNewArticle = () => {
    const newArt = {
      id: `article-${Date.now()}`,
      title: '未命名文章',
      keyword: '',
      secondaryKeywords: '',
      metaTitle: '',
      metaDescription: '',
      content: '# 新文章\n\n在这里开始写下你的内容...',
      score: null,
      gscTimeframe: 'none',
      status: 'draft',
      evaluationReport: null,
      updatedAt: new Date().toISOString()
    };
    const saved = saveArticle(newArt);
    const updatedList = getArticles();
    setArticles(updatedList);
    setCurrentId(saved.id);
    dbSetCurrentArticleId(saved.id);
    setActiveMainTab('workspace');
    setActiveTab('editor');
  };

  const handleDeleteArticle = (id) => {
    const list = dbDeleteArticle(id);
    setArticles(list);
    if (currentId === id && list.length > 0) {
      setCurrentId(list[0].id);
      dbSetCurrentArticleId(list[0].id);
    }
  };

  const handleImportArticle = (title, content) => {
    const h1Match = content.split('\n').find(line => line.startsWith('# '));
    const metaTitle = h1Match ? h1Match.replace('# ', '').trim() : title;

    const newArt = {
      id: `article-${Date.now()}`,
      title,
      keyword: '',
      secondaryKeywords: '',
      metaTitle,
      metaDescription: '',
      content,
      score: null,
      gscTimeframe: 'none',
      status: 'draft',
      evaluationReport: null,
      updatedAt: new Date().toISOString()
    };
    const saved = saveArticle(newArt);
    setArticles(getArticles());
    setCurrentId(saved.id);
    dbSetCurrentArticleId(saved.id);
    setActiveMainTab('workspace');
    setActiveTab('editor');
  };

  const handleExportArticle = (format) => {
    if (!activeArticle) return;
    const safeTitle = (activeArticle.title || 'untitled').replace(/[\\/:*?"<>|\s]+/g, '_');

    if (format === 'doc') {
      const htmlContent = parseMarkdown(activeArticle.content || '');
      const docHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8">
  <title>${activeArticle.title}</title>
  <style>
    body { font-family: Calibri, "Microsoft YaHei", sans-serif; line-height: 1.65; padding: 20px; }
    h1 { font-size: 22pt; color: #1e3a8a; margin-bottom: 12pt; font-weight: bold; }
    h2 { font-size: 16pt; color: #0f766e; margin-top: 18pt; margin-bottom: 6pt; font-weight: bold; }
    h3 { font-size: 13pt; margin-top: 12pt; margin-bottom: 4pt; font-weight: bold; }
    p { margin-bottom: 10pt; font-size: 11pt; color: #333333; }
    table { border-collapse: collapse; width: 100%; margin: 12pt 0; }
    th, td { border: 1pt solid #cbd5e1; padding: 6pt 8pt; font-size: 10.5pt; }
    blockquote { border-left: 3pt solid #6366f1; padding-left: 10pt; color: #555555; background: #f9fafb; margin-bottom: 10pt; }
  </style>
</head>
<body>${htmlContent}</body>
</html>`;
      const blob = new Blob(['\ufeff' + docHtml], { type: 'application/msword;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${safeTitle}.doc`;
      link.click();
      URL.revokeObjectURL(url);
      return;
    }

    let content = '';
    if (format === 'md') {
      const metaBlock = `---\ntitle: ${activeArticle.title || ''}\nkeyword: ${activeArticle.keyword || ''}\nmeta_title: ${activeArticle.metaTitle || ''}\nmeta_description: ${activeArticle.metaDescription || ''}\nscore: ${activeArticle.score ?? 'unrated'}\n---\n\n`;
      content = metaBlock + (activeArticle.content || '');
    } else if (format === 'html') {
      content = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${activeArticle.metaTitle || activeArticle.title}</title>
  <meta name="description" content="${activeArticle.metaDescription || ''}">
  <style>
    body { font-family: system-ui, sans-serif; line-height: 1.8; max-width: 800px; margin: 40px auto; padding: 0 20px; color: #1a1a1a; }
    h1 { font-size: 2.2em; border-bottom: 1px solid #eaecef; padding-bottom: 0.3em; }
    h2 { font-size: 1.65em; border-bottom: 1px solid #eaecef; padding-bottom: 0.3em; margin-top: 36px; }
    h3 { font-size: 1.35em; margin-top: 24px; }
    table { border-collapse: collapse; width: 100%; margin: 20px 0; }
    th, td { border: 1px solid #e2e8f0; padding: 8px 12px; text-align: left; }
    blockquote { border-left: 4px solid #ddd; padding-left: 16px; color: #666; margin: 20px 0; }
  </style>
</head>
<body>
${parseMarkdown(activeArticle.content || '')}
</body>
</html>`;
    }

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeTitle}.${format}`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleChangeArticle = (updatedArt) => {
    const contentChanged = activeArticle && (
      activeArticle.content !== updatedArt.content ||
      activeArticle.title !== updatedArt.title ||
      activeArticle.keyword !== updatedArt.keyword ||
      activeArticle.metaTitle !== updatedArt.metaTitle ||
      activeArticle.metaDescription !== updatedArt.metaDescription
    );

    const hasSyncedScore = updatedArt.score !== null && updatedArt.score !== undefined;
    const withScore = {
      ...updatedArt,
      healthCheckDirty: hasSyncedScore && contentChanged ? true : Boolean(updatedArt.healthCheckDirty),
      updatedAt: new Date().toISOString()
    };

    setArticles(prev => prev.map(a => a.id === withScore.id ? withScore : a));
    pendingArticleRef.current = withScore;
    setSaveStatus('saving');

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      try {
        saveArticle(withScore);
        pendingArticleRef.current = null;
        setSaveStatus('saved');
      } catch (error) {
        console.error('保存文章失败', error);
        setSaveStatus('error');
      }
      saveTimerRef.current = null;
    }, 300);
  };

  const handleSendToHealthCheck = (articleToCheck = activeArticle) => {
    if (!articleToCheck) return;
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const latest = pendingArticleRef.current?.id === articleToCheck.id
      ? pendingArticleRef.current
      : articleToCheck;
    saveArticle(latest);
    pendingArticleRef.current = null;

    localStorage.setItem('potseo_pending_single_check', JSON.stringify({
      writerArticleId: latest.id,
      healthCheckArticleId: latest.healthCheckArticleId || null,
      title: latest.title || '未命名文章',
      keyword: latest.keyword || '',
      secondaryKeywords: latest.secondaryKeywords || '',
      metaTitle: latest.metaTitle || '',
      metaDescription: latest.metaDescription || '',
      content: latest.content || '',
      sourceUrl: latest.sourceHealthCheckUrl || ''
    }));
    window.location.href = '/health-check/?from=writer';
  };

  // Keyword operations
  const handleImportKeywords = (newKws) => {
    const list = addGscKeywords(newKws);
    setGscKeywords(list);
  };

  const handleDeleteKeyword = (id) => {
    const list = deleteGscKeyword(id);
    setGscKeywords(list);
  };

  const handleClearKeywords = () => {
    if (confirm('确定要清空所有已导入的关键词记录吗？')) {
      const list = clearGscKeywords();
      setGscKeywords(list);
    }
  };

  const handleUpdateKeywords = (updatedList) => {
    saveGscKeywords(updatedList);
    setGscKeywords(updatedList);
  };

  const handleStartWriting = (kwItem, existingArticle = null) => {
    const found = existingArticle || articles.find(a =>
      a.keyword === kwItem.query &&
      (kwItem.source === 'gsc' ? a.gscTimeframe === kwItem.timeframe : true)
    );

    if (found) {
      handleSelectArticle(found.id);
      setActiveMainTab('workspace');
      setActiveTab('editor');
      return;
    }

    const newArt = {
      id: `article-${Date.now()}`,
      title: `${kwItem.query} - 深度优化指南`,
      keyword: kwItem.query,
      secondaryKeywords: '',
      metaTitle: `${kwItem.query} - 快速指引与实用指南`,
      metaDescription: `想要了解关于 ${kwItem.query} 的具体操作？本文提供深入详实的解答、核心步骤及实战干货。`,
      content: `# ${kwItem.query} - 深度优化指南\n\n在这里开始撰写关于 **${kwItem.query}** 的专业文章...\n\n## 1. 核心定义与选型结论\n\n## 2. 关键步骤与实战技巧\n- 步骤一：说明核心要点\n- 步骤二：细节展开与对比分析\n\n## 3. 常见问题解答与总结\n`,
      score: null,
      gscTimeframe: kwItem.timeframe || 'none',
      gscSource: kwItem.source || 'gsc',
      status: 'draft',
      evaluationReport: null,
      updatedAt: new Date().toISOString()
    };

    const saved = saveArticle(newArt);
    setArticles(getArticles());
    setCurrentId(saved.id);
    dbSetCurrentArticleId(saved.id);

    linkKeywordToArticle(kwItem.query, kwItem.timeframe || 'none', kwItem.source || 'gsc', saved.id);
    setGscKeywords(getGscKeywords());

    setActiveMainTab('workspace');
    setActiveTab('editor');
  };

  const handleBatchStartWriting = (selectedKeywords) => {
    const newArticles = [];
    const updatedKeywords = [...gscKeywords];

    selectedKeywords.forEach((kw, idx) => {
      const articleId = `article-${Date.now()}-${idx}`;
      const newArt = {
        id: articleId,
        title: `${kw.query} - 深度优化指南`,
        keyword: kw.query,
        secondaryKeywords: '',
        metaTitle: `${kw.query} - 快速指引与实用指南`,
        metaDescription: `深入了解 ${kw.query} 的核心结论、实操步骤与避坑指南。`,
        content: `# ${kw.query} - 深度优化指南\n\n在本节中开始撰写关于 **${kw.query}** 的专业内容...\n\n`,
        score: null,
        gscTimeframe: kw.timeframe || 'none',
        gscSource: kw.source || 'gsc',
        status: 'draft',
        evaluationReport: null,
        updatedAt: new Date().toISOString()
      };

      newArticles.push(newArt);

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
      dbSetCurrentArticleId(newArticles[0].id);
    }
    setActiveMainTab('workspace');
    setActiveTab('editor');
  };

  const handleAIAutoWrite = async () => {
    if (!activeArticle || !activeArticle.keyword) {
      alert('请先在编辑器上方输入核心关键词！');
      return;
    }

    const activeProvider = settings.apiType || 'gemini';
    const providerCfg = settings.providers?.[activeProvider];
    if (!providerCfg?.apiKey && (activeProvider !== 'custom' || providerCfg?.apiFormat !== 'custom_http')) {
      if (window.openGlobalApiModal) {
        window.openGlobalApiModal();
      } else {
        setIsSettingsOpen(true);
      }
      return;
    }

    if (!confirm(`确定要使用主站大模型一键撰写针对关键词 “${activeArticle.keyword}” 的深度文章吗？生成的正文将覆盖当前编辑器内容。`)) {
      return;
    }

    setIsGenerating(true);
    setGenerationProgress('正在初始化并接入主站大模型写作引擎...');

    try {
      const result = await generateArticle({
        keyword: activeArticle.keyword,
        secondaryKeywords: activeArticle.secondaryKeywords,
        timeframe: activeArticle.gscTimeframe,
        settings,
        onProgress: (msg) => setGenerationProgress(msg)
      });

      const updated = {
        ...activeArticle,
        title: result.title,
        content: result.content,
        metaTitle: result.metaTitle,
        metaDescription: result.metaDescription,
        healthCheckDirty: activeArticle.score !== null
      };

      handleChangeArticle(updated);
      if (confirm('🎉 AI 写作完成！是否立即送入「全站健检」执行单篇三栏深度检查（GEO 编辑评分 + 技术证据 + 待核验项）？')) {
        handleSendToHealthCheck(updated);
      }
    } catch (err) {
      alert(err.message || 'AI 写作失败，请检查右上角 API 配置。');
    } finally {
      setIsGenerating(false);
      setGenerationProgress('');
    }
  };

  const handleRestructureArticle = async () => {
    if (!activeArticle?.content?.trim()) {
      alert('请先输入文章正文。');
      return;
    }
    const sourceLines = activeArticle.content.replace(/\r\n/g, '\n').split('\n');
    let previousHeadingLevel = 0;
    const normalized = [];
    for (const rawLine of sourceLines) {
      let line = rawLine.trimEnd();
      const heading = line.match(/^(#{1,6})\s*(.+)$/);
      if (heading) {
        let level = heading[1].length;
        if (previousHeadingLevel && level > previousHeadingLevel + 1) level = previousHeadingLevel + 1;
        previousHeadingLevel = level;
        line = `${'#'.repeat(level)} ${heading[2].trim()}`;
        if (normalized.at(-1) !== '') normalized.push('');
        normalized.push(line, '');
        continue;
      }
      if (/^\s*[-*+]\s+/.test(line)) line = line.replace(/^\s*[-*+]\s+/, '- ');
      if (!line.trim()) {
        if (normalized.length && normalized.at(-1) !== '') normalized.push('');
      } else {
        normalized.push(line.trim());
      }
    }
    while (normalized.at(-1) === '') normalized.pop();
    if (!normalized.some(line => /^#\s+/.test(line))) {
      normalized.unshift(`# ${activeArticle.title || '未命名文章'}`, '');
    }
    handleChangeArticle({ ...activeArticle, content: normalized.join('\n') });
    alert('✨ 排版已整理：标题层级、列表符号和空行已统一。');
  };

  const handleExtractKeywords = async () => {
    if (!activeArticle?.content?.trim()) {
      alert('请先输入文章正文。');
      return;
    }
    const candidates = [];
    const pushCandidate = value => {
      const cleaned = String(value || '')
        .replace(/[\u005B\u005D#*`_()]/g, ' ')
        .replace(/^\d+[.、)\s-]*/, '')
        .trim();
      if (cleaned.length >= 2 && cleaned.length <= 18) candidates.push(cleaned);
    };
    activeArticle.content.match(/^#{1,4}\s+.+$/gm)?.forEach(pushCandidate);
    activeArticle.content.match(/\*\*([^*]+)\*\*/g)?.forEach(value => pushCandidate(value.replace(/\*\*/g, '')));
    const latinWords = activeArticle.content.toLowerCase().match(/[a-z][a-z0-9-]{2,}/g) || [];
    latinWords.forEach(pushCandidate);
    const primary = String(activeArticle.keyword || '').toLowerCase();
    const genericTerms = new Set(['seo', 'h1', 'h2', 'h3', 'h4', 'h2-h4', '结论', '总结', '前言', '介绍']);
    const counts = candidates.reduce((map, item) => {
      const key = item.toLowerCase();
      if (!key || genericTerms.has(key) || primary.includes(key) || key.includes(primary) || key === String(activeArticle.title || '').toLowerCase()) return map;
      map.set(item, (map.get(item) || 0) + 1);
      return map;
    }, new Map());
    const extracted = [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)
      .slice(0, 6)
      .map(([item]) => item);
    if (!extracted.length) {
      alert('没有提取到稳定的关键词。建议先补充小标题或用粗体标出核心概念。');
      return;
    }
    handleChangeArticle({ ...activeArticle, secondaryKeywords: extracted.join(', ') });
    alert(`已提取副关键词：${extracted.join('、')}`);
  };

  const handleGenerateMeta = async () => {
    if (!activeArticle) return [];
    const keyword = activeArticle.keyword?.trim() || activeArticle.title?.trim() || '内容指南';
    const providerCfg = settings.providers?.[settings.apiType || 'gemini'];

    if (providerCfg?.apiKey) {
      try {
        const prompt = `Please suggest 3 distinct clickable Meta Title and Meta Description pairs for the following article targeting keyword: "${keyword}". Match the language of the article.
Article snippet:
${(activeArticle.content || '').substring(0, 1200)}

Return a JSON object:
{
  "items": [
    { "category": "CTR-Optimized", "title": "...", "description": "...", "score": 95, "rationale": "..." },
    { "category": "SEO-Focused", "title": "...", "description": "...", "score": 91, "rationale": "..." },
    { "category": "AI-Friendly", "title": "...", "description": "...", "score": 89, "rationale": "..." }
  ]
}`;
        const raw = await callLLM(prompt, settings, 'SEO & GEO Meta Specialist', true);
        const cleanJson = raw.substring(raw.indexOf('{'), raw.lastIndexOf('}') + 1);
        const parsed = JSON.parse(cleanJson);
        if (Array.isArray(parsed.items) && parsed.items.length > 0) {
          return parsed.items;
        }
      } catch (e) {
        console.warn('AI meta generation fell back to local template:', e.message);
      }
    }

    const title = activeArticle.title?.replace(/^#+\s*/, '').trim() || keyword;
    const firstParagraph = (activeArticle.content || '')
      .split(/\n+/)
      .map(line => line.replace(/^#+\s*/, '').replace(/[\u005B\u005D*_`>]/g, '').trim())
      .find(line => line && line !== title) || `围绕${keyword}整理关键步骤、常见问题与实战建议。`;
    const clip = (value, length) => value.length > length ? `${value.slice(0, length - 1)}…` : value;
    return [
      { category: 'CTR-Optimized', score: 92, title: clip(`${keyword}怎么做？一篇讲透关键流程与避坑点`, 55), description: clip(`从入门到落地拆解${keyword}，包含清晰步骤、实用技巧和常见误区，适合需要快速上手并持续优化的人。`, 155), rationale: '用问题和避坑点增强点击意愿。' },
      { category: 'SEO-Focused', score: 90, title: clip(`${keyword}完整指南：方法、步骤与实战技巧`, 55), description: clip(`${firstParagraph} 本文讲清${keyword}核心做法、常见误区及可直接照着执行的步骤。`, 155), rationale: '核心关键词前置，并覆盖方法、步骤等搜索意图。' },
      { category: 'AI-Friendly', score: 88, title: clip(`${title}｜清晰结论与实操对比方案`, 55), description: clip(`围绕${keyword}汇总核心定义、选型对比、操作流程与常见问题，便于快速检索引用。`, 155), rationale: '用清晰实体和内容范围帮助搜索与 AI 检索理解。' }
    ];
  };

  const handleTranslate = () => {
    if (!activeArticle?.content?.trim()) {
      alert('请先在文章编辑器中输入需要翻译的内容。');
      return;
    }
    setTranslationError('');
    setIsTranslateOpen(true);
  };

  const handleTranslateArticle = async (targetLangs, mode) => {
    if (!activeArticle || !targetLangs?.length) return false;
    const provider = settings.providers?.[settings.apiType || 'gemini'];
    if (!provider?.apiKey && !settings.apiKey) {
      setIsTranslateOpen(false);
      if (window.openGlobalApiModal) {
        window.openGlobalApiModal();
      } else {
        setIsSettingsOpen(true);
      }
      return false;
    }

    setIsTranslating(true);
    setTranslationError('');
    try {
      let lastId = currentId;
      for (let i = 0; i < targetLangs.length; i += 1) {
        const targetLang = targetLangs[i];
        setTranslationProgress({ current: i + 1, total: targetLangs.length, langName: targetLang });
        const translatedContent = await translateContent({ content: activeArticle.content, targetLang, settings });
        const suffix = ` (${targetLang.split(' ')[0]}版)`;

        if (mode === 'new') {
          const newArticle = {
            ...activeArticle,
            id: `article-${Date.now()}-${i}`,
            title: `${activeArticle.title || '未命名文章'}${suffix}`,
            metaTitle: `${activeArticle.metaTitle || activeArticle.title || '文章'}${suffix}`,
            content: translatedContent,
            updatedAt: new Date().toISOString()
          };
          saveArticle(newArticle);
          lastId = newArticle.id;
        } else {
          handleChangeArticle({ ...activeArticle, title: `${activeArticle.title || '未命名文章'}${suffix}`, content: translatedContent });
        }
      }

      setArticles(getArticles());
      if (mode === 'new') {
        setCurrentId(lastId);
        dbSetCurrentArticleId(lastId);
      }
      return true;
    } catch (err) {
      setTranslationError(err.message || '翻译失败，请检查 API 配置与网络连接。');
      return false;
    } finally {
      setIsTranslating(false);
      setTranslationProgress(null);
    }
  };

  const handleUpdateSettings = (key, value) => {
    setSettings(prev => {
      const updated = { ...prev, [key]: value };
      if (key === 'apiType') {
        if (!updated.providers[value]) updated.providers[value] = {};
        if (!updated.providers[value].modelName) {
          updated.providers[value].modelName = PROVIDERS_INFO[value]?.defaultModel || '';
        }
      }
      saveSettings(updated);
      return updated;
    });
  };

  const handleProviderSettingsChange = (provider, field, value) => {
    setSettings(prev => {
      const updated = { ...prev };
      if (!updated.providers[provider]) updated.providers[provider] = {};
      updated.providers[provider][field] = value;
      saveSettings(updated);
      return updated;
    });
  };

  const currentProvider = settings.apiType || 'gemini';
  const currentProviderInfo = PROVIDERS_INFO[currentProvider] || PROVIDERS_INFO.gemini;
  const currentModels = PROVIDERS_MODELS[currentProvider] || [];
  const currentProviderConfig = settings.providers?.[currentProvider] || { apiKey: '', apiBaseUrl: '', modelName: '' };
  const isPresetModel = currentModels.some(model => model.value === currentProviderConfig.modelName);
  const modelSelectValue = (isCustomModel || !isPresetModel) ? 'custom' : currentProviderConfig.modelName;

  return (
    <div className="app-container">
      <div className="app-body-layout">
        {/* Sidebar */}
        <Sidebar
          articles={articles}
          currentId={currentId}
          activeMainTab={activeMainTab}
          onSelectMainTab={setActiveMainTab}
          onSelectArticle={handleSelectArticle}
          onNewArticle={handleNewArticle}
          onDeleteArticle={handleDeleteArticle}
          onImportArticle={handleImportArticle}
          onOpenSettings={() => setIsSettingsOpen(true)}
        />

        {/* Main Area */}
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
              <header className="workspace-header">
                <div className="header-info">
                  <h1>智能写作</h1>
                  {activeArticle && activeArticle.gscTimeframe && activeArticle.gscTimeframe !== 'none' && (
                    <span className={`timeframe-tag tf-${activeArticle.gscTimeframe}`}>
                      词库绑定: {activeArticle.keyword} ({activeArticle.gscTimeframe})
                    </span>
                  )}
                </div>

                <div className="workspace-tabs" role="group" aria-label="写作视图">
                  <button
                    className={`tab-btn ${activeTab === 'editor' ? 'active' : ''}`}
                    aria-pressed={activeTab === 'editor'}
                    onClick={() => setActiveTab('editor')}
                  >
                    正文编辑
                  </button>
                  <button
                    className={`tab-btn ${activeTab === 'serp' ? 'active' : ''}`}
                    aria-pressed={activeTab === 'serp'}
                    onClick={() => setActiveTab('serp')}
                  >
                    SERP 预览
                  </button>
                </div>

                <div className="workspace-actions">
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => handleSendToHealthCheck(activeArticle)}
                    disabled={!activeArticle}
                    title="将当前文章送入全站健检"
                  >
                    单篇健检{activeArticle?.score != null
                      ? ' · ' + activeArticle.score + ' 分' + (activeArticle.healthCheckDirty ? '（待复检）' : '')
                      : ''}
                  </button>
                  <button
                    className="ai-write-btn primary-btn"
                    onClick={handleAIAutoWrite}
                    disabled={isGenerating || !activeArticle}
                    title="使用主站大模型一键策划大纲并撰写全文"
                  >
                    AI 成文
                  </button>
                  <button
                    className="export-btn secondary-btn"
                    onClick={() => handleExportArticle('md')}
                    disabled={!activeArticle}
                  >
                    导出 MD
                  </button>
                  <button
                    className="export-btn secondary-btn"
                    onClick={() => handleExportArticle('doc')}
                    disabled={!activeArticle}
                  >
                    导出 Word
                  </button>
                </div>
              </header>

              {isGenerating && (
                <div className="generation-overlay">
                  <div className="generation-card glass text-center">
                    <div className="generation-loader">
                      <div className="loading-spinner" />
                    </div>
                    <h3>主站 AI 写作引擎正在运行...</h3>
                    <p className="generation-progress-text">{generationProgress}</p>
                    <span className="generation-tip">正在按核心词策划结构化大纲、撰写正文并生成 SEO Meta 标签，约需 30–90 秒。</span>
                  </div>
                </div>
              )}

              <div className="workspace-content-pane">
                {activeArticle ? (
                  <>
                    {activeTab === 'editor' && (
                      <Editor
                        article={activeArticle}
                        onChangeArticle={handleChangeArticle}
                        settings={settings}
                        onOpenTranslate={handleTranslate}
                        onRestructure={handleRestructureArticle}
                        isRestructuring={isTranslating}
                        onExtractKeywords={handleExtractKeywords}
                        saveStatus={saveStatus}
                        defaultRightTab={editorRightTab}
                        onSendToHealthCheck={() => handleSendToHealthCheck(activeArticle)}
                      />
                    )}
                    {activeTab === 'serp' && (
                      <SERPPreview
                        article={activeArticle}
                        onChangeArticle={handleChangeArticle}
                        onGenerateAIMeta={handleGenerateMeta}
                      />
                    )}
                  </>
                ) : (
                  <div className="no-active-article-view">
                    <p>没有选中的文章。请在左侧栏选择文章，或前往「GSC & 竞品词库」挑选关键词建档。</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Settings Modal (Synced with Global Portal Settings) */}
      {isSettingsOpen && (
        <div className="modal-overlay" onClick={() => setIsSettingsOpen(false)}>
          <div className="modal-content settings-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>⚙️ 全局 API 与高级协议设置（与主站实时同步）</h2>
              <button className="close-btn" onClick={() => setIsSettingsOpen(false)}>&times;</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>选择主站 AI 引擎</label>
                <div className="premium-options-grid">
                  {Object.entries(PROVIDERS_INFO).map(([key, provider]) => (
                    <button
                      key={key}
                      type="button"
                      className={`premium-option-card ${settings.apiType === key ? 'active' : ''}`}
                      onClick={() => handleUpdateSettings('apiType', key)}
                    >
                      <div className="card-icon">{provider.icon}</div>
                      <div className="card-info">
                        <div className="card-title">{provider.name}</div>
                        <div className="card-desc">{provider.desc}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-group">
                <label>API Key</label>
                <input
                  type="password"
                  placeholder="密钥 Key (例如 AIzaSy... 或 sk-...)"
                  value={currentProviderConfig.apiKey || ''}
                  onChange={(e) => handleProviderSettingsChange(currentProvider, 'apiKey', e.target.value)}
                  className="modal-input"
                />
                <span className="input-subtext">保存在浏览器本地，与主站顶栏、全站健检、提示词等全部模块自动共享。</span>
              </div>

              <div className="form-group">
                <label>API 自定义接口端点 (可选)</label>
                <input
                  type="text"
                  placeholder={currentProviderInfo.placeholderBase}
                  value={currentProviderConfig.apiBaseUrl || ''}
                  onChange={(e) => handleProviderSettingsChange(currentProvider, 'apiBaseUrl', e.target.value)}
                  className="modal-input"
                />
              </div>

              <div className="form-group">
                <label>选择使用模型</label>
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
                  className="modal-input modal-select"
                >
                  {currentModels.map(m => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                  <option value="custom">⚙️ 自定义模型...</option>
                </select>
              </div>

              {(modelSelectValue === 'custom' || isCustomModel) && (
                <div className="form-group nested-form-group">
                  <label>自定义模型代码 (Model Code)</label>
                  <input
                    type="text"
                    placeholder="例如 grok-4.5, deepseek-reasoner, claude-3-5-sonnet"
                    value={currentProviderConfig.modelName || ''}
                    onChange={(e) => handleProviderSettingsChange(currentProvider, 'modelName', e.target.value)}
                    className="modal-input"
                  />
                </div>
              )}

              {currentProvider === 'custom' && (
                <>
                  <div className="form-group">
                    <label>API 调用协议</label>
                    <select
                      value={currentProviderConfig.apiFormat || 'openai'}
                      onChange={(e) => handleProviderSettingsChange(currentProvider, 'apiFormat', e.target.value)}
                      className="modal-input modal-select"
                    >
                      <option value="openai">OpenAI 兼容协议</option>
                      <option value="gemini">Gemini 官方协议</option>
                      <option value="custom_http">完全自定义 HTTP 请求</option>
                    </select>
                  </div>

                  {(currentProviderConfig.apiFormat || 'openai') === 'custom_http' && (
                    <>
                      <div className="form-group">
                        <label>API 完整 URL</label>
                        <input
                          type="text"
                          placeholder="https://api.anthropic.com/v1/messages"
                          value={currentProviderConfig.customUrl || ''}
                          onChange={(e) => handleProviderSettingsChange(currentProvider, 'customUrl', e.target.value)}
                          className="modal-input"
                        />
                      </div>
                      <div className="form-group">
                        <label>HTTP 请求头 (JSON)</label>
                        <textarea
                          value={currentProviderConfig.customHeaders || ''}
                          onChange={(e) => handleProviderSettingsChange(currentProvider, 'customHeaders', e.target.value)}
                          className="modal-input"
                          rows={4}
                        />
                      </div>
                      <div className="form-group">
                        <label>请求体 JSON 模板</label>
                        <textarea
                          value={currentProviderConfig.customBodyTemplate || ''}
                          onChange={(e) => handleProviderSettingsChange(currentProvider, 'customBodyTemplate', e.target.value)}
                          className="modal-input"
                          rows={6}
                        />
                      </div>
                      <div className="form-group">
                        <label>响应提取路径 (JSON Path)</label>
                        <input
                          type="text"
                          placeholder="choices.0.message.content"
                          value={currentProviderConfig.customResponsePath || ''}
                          onChange={(e) => handleProviderSettingsChange(currentProvider, 'customResponsePath', e.target.value)}
                          className="modal-input"
                        />
                      </div>
                    </>
                  )}
                </>
              )}
            </div>

            <div className="modal-footer">
              <button className="primary-btn" onClick={() => setIsSettingsOpen(false)}>保存并同步全局配置</button>
            </div>
          </div>
        </div>
      )}

      {isTranslateOpen && (
        <div className="modal-overlay" onClick={() => !isTranslating && setIsTranslateOpen(false)}>
          <div className="modal-content translation-modal" role="dialog" aria-labelledby="writer-translation-title" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 id="writer-translation-title">多语种翻译</h2>
              <button className="close-btn" type="button" aria-label="关闭翻译" disabled={isTranslating} onClick={() => setIsTranslateOpen(false)}>&times;</button>
            </div>
            <div className="modal-body">
              {translationError && <div className="error-banner">⚠️ {translationError}</div>}
              {isTranslating ? (
                <div className="translating-loading-container">
                  <div className="loading-spinner-container"><div className="loading-spinner" /></div>
                  <p className="loading-text">正在翻译：{translationProgress?.langName || '处理中'} ({translationProgress?.current || 0} / {translationProgress?.total || 1})</p>
                  {translationProgress && <div className="translation-progress-bar-container"><div className="progress-bar-bg"><div className="progress-bar-fill progress-glow" style={{ width: `${(translationProgress.current / translationProgress.total) * 100}%` }} /></div><span>{Math.round((translationProgress.current / translationProgress.total) * 100)}%</span></div>}
                  <p className="loading-subtext">每个语种单独调用主站大模型，完成后自动保存。</p>
                </div>
              ) : (
                <>
                  <div className="form-group">
                    <label>选择目标语言（可多选）</label>
                    <div className="language-grid">
                      {[
                        ['英语 (English)', '🇬🇧'], ['繁体中文 (繁體中文)', '🇭🇰'], ['日语 (日本語)', '🇯🇵'],
                        ['韩语 (한국어)', '🇰🇷'], ['泰语 (ไทย)', '🇹🇭'], ['越南语 (Tiếng Việt)', '🇻🇳'],
                        ['印尼语 (Bahasa Indonesia)', '🇮🇩'], ['土耳其语 (Türkçe)', '🇹🇷'], ['西班牙语 (Español)', '🇪🇸'],
                        ['法语 (Français)', '🇫🇷'], ['德语 (Deutsch)', '🇩🇪'], ['意大利语 (Italiano)', '🇮🇹'],
                        ['俄语 (Русский)', '🇷🇺'], ['葡萄牙语 (Português)', '🇵🇹'], ['阿拉伯语 (العربية)', '🇸🇦']
                      ].map(([label, flag]) => {
                        const selected = translateTargets.includes(label);
                        return <button key={label} type="button" aria-pressed={selected} className={`language-chip-card ${selected ? 'active' : ''}`} onClick={() => setTranslateTargets((prev) => selected ? (prev.length > 1 ? prev.filter((item) => item !== label) : prev) : [...prev, label])}>
                          <span className="lang-flag" aria-hidden="true">{flag}</span><span className="lang-name">{label}</span><span className="lang-checkbox-indicator" aria-hidden="true">{selected ? '✓' : ''}</span>
                        </button>;
                      })}
                    </div>
                  </div>
                  <div className="form-group">
                    <label>保存方式</label>
                    <div className="premium-options-grid mini">
                      <button type="button" className={`premium-option-card mini ${translateSaveMode === 'new' ? 'active' : ''}`} onClick={() => setTranslateSaveMode('new')}><div className="card-info"><div className="card-title">🆕 创建为新文章</div><div className="card-desc">每个语言生成独立文章，适合多选</div></div></button>
                      <button type="button" className={`premium-option-card mini ${translateSaveMode === 'overwrite' ? 'active' : ''}`} onClick={() => setTranslateSaveMode('overwrite')}><div className="card-info"><div className="card-title">📝 覆盖当前文章</div><div className="card-desc">直接替换当前文章，仅建议单选</div></div></button>
                    </div>
                  </div>
                </>
              )}
            </div>
            <div className="modal-footer">
              <button className="secondary-btn" disabled={isTranslating} onClick={() => setIsTranslateOpen(false)}>取消</button>
              <button className="primary-btn" disabled={isTranslating || !translateTargets.length} onClick={async () => { const ok = await handleTranslateArticle(translateTargets, translateSaveMode); if (ok) setIsTranslateOpen(false); }}>{isTranslating ? '正在翻译...' : '开始翻译'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
