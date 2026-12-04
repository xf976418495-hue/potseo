const ARTICLES_KEY = 'seo_writer_articles';
const CURRENT_ARTICLE_ID_KEY = 'seo_writer_current_id';

const DEFAULT_ARTICLE = {
  id: 'default-seo-guide',
  title: '2026年 SEO 写作与内容优化指南',
  keyword: 'SEO 写作',
  secondaryKeywords: '内容优化, 结构化标题, 关键词密度',
  metaTitle: '2026年 SEO 写作与内容优化完全指南 - 实战技巧',
  metaDescription: '学习如何撰写搜索引擎喜爱的优质文章！本指南包含结构化标题设计、最佳关键词密度控制和实时 SERP 模拟展示。',
  content: `# 2026年 SEO 写作与内容优化指南

这是一篇为您准备的默认示例文章，旨在展示本工具的各项功能。您可以在此修改内容，或在左侧边栏中创建新文章！

## 为什么优质内容是 SEO 的核心？

在现代搜索引擎算法中，**高价值、高相关性的内容**是决定排名的关键因素。搜索引擎（如 Google）正变得越来越聪明，能够深度理解文章的语义和结构。因此，**SEO 写作**的核心在于生产为用户解决问题的高质量文字。

### 1. 结构化标题的作用

使用清晰的标题层级（H1、H2、H3）不仅能够帮助读者快速浏览，还能让搜索引擎蜘蛛更轻松地索引您的内容：

* **H1 标题**：通常就是文章的主标题，一个页面应该**有且仅有一个** H1 标题。
* **H2-H4 标题**：用于划分逻辑板块，不可跳过级别（例如直接从 H2 跳到 H4）。

### 2. 关键词密度的艺术

为了做好**内容优化**，我们应当自然地在文章中融入核心词汇。关键词堆砌（Keyword Stuffing）会被搜索引擎惩罚，而关键词太少则可能导致相关性评级不足。

* **最佳关键词密度**：通常保持在 1.0% 至 2.5% 之间最为适宜。
* **关键分布位置**：确保核心词汇出现在 H1 标题、文章首段（前150个词）以及文章总结段落中。

## 结论

优秀的 **SEO 写作** 是将用户体验与搜索引擎规范完美融合的艺术。通过结构清晰的标题和合理的**关键词密度**，您的优质内容终将在搜索引擎中脱颖而出！
`,
  score: null,
  gscTimeframe: 'none',
  status: 'draft', // 'qualified' | 'unqualified' | 'draft'
  evaluationReport: null,
  updatedAt: new Date().toISOString()
};

export function getArticles() {
  const data = localStorage.getItem(ARTICLES_KEY);
  if (!data) {
    // Initialize with default article
    const articles = [DEFAULT_ARTICLE];
    localStorage.setItem(ARTICLES_KEY, JSON.stringify(articles));
    return articles;
  }
  try {
    const list = JSON.parse(data);
    // Ensure all existing articles have score/status fields
    let migratedLegacyDemo = false;
    const normalized = list.map(art => {
      const hasLegacyDemoScore = art.id === DEFAULT_ARTICLE.id
        && art.score === 85
        && art.evaluationReport?.dimensionScores?.depth === 25
        && !art.evaluationReport?.isProvisional;
      if (hasLegacyDemoScore) migratedLegacyDemo = true;
      return ({
      score: null,
      gscTimeframe: 'none',
      status: 'draft',
      evaluationReport: null,
      secondaryKeywords: '',
      ...art,
      ...(hasLegacyDemoScore ? { score: null, status: 'draft', evaluationReport: null } : {})
      });
    });
    if (migratedLegacyDemo) {
      localStorage.setItem(ARTICLES_KEY, JSON.stringify(normalized));
    }
    return normalized;
  } catch (e) {
    console.error('Error parsing articles', e);
    return [DEFAULT_ARTICLE];
  }
}

export function saveArticles(articles) {
  localStorage.setItem(ARTICLES_KEY, JSON.stringify(articles));
}

export function saveArticle(article) {
  const articles = getArticles();
  const index = articles.findIndex(a => a.id === article.id);
  const updatedArticle = {
    ...article,
    updatedAt: new Date().toISOString()
  };

  if (index >= 0) {
    articles[index] = updatedArticle;
  } else {
    articles.push(updatedArticle);
  }
  saveArticles(articles);
  return updatedArticle;
}

export function deleteArticle(id) {
  let articles = getArticles();
  articles = articles.filter(a => a.id !== id);
  // Ensure we don't leave it completely empty
  if (articles.length === 0) {
    articles = [DEFAULT_ARTICLE];
  }
  saveArticles(articles);
  return articles;
}

export function getCurrentArticleId() {
  return localStorage.getItem(CURRENT_ARTICLE_ID_KEY) || DEFAULT_ARTICLE.id;
}

export function setCurrentArticleId(id) {
  localStorage.setItem(CURRENT_ARTICLE_ID_KEY, id);
}

const SETTINGS_KEY = 'seo_writer_settings';
const DEFAULT_SETTINGS = {
  apiType: 'gemini',
  providers: {
    gemini: {
      apiKey: '',
      apiBaseUrl: '',
      modelName: 'gemini-2.5-flash'
    },
    openai: {
      apiKey: '',
      apiBaseUrl: '',
      modelName: 'gpt-4o-mini'
    },
    agnes: {
      apiKey: '',
      apiBaseUrl: 'https://apihub.agnes-ai.com/v1',
      modelName: 'Agnes-2.0-Flash'
    },
    deepseek: {
      apiKey: '',
      apiBaseUrl: 'https://api.deepseek.com/v1',
      modelName: 'deepseek-chat'
    },
    qwen: {
      apiKey: '',
      apiBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      modelName: 'qwen-plus'
    },
    grok: {
      apiKey: '',
      apiBaseUrl: 'https://api.x.ai/v1',
      modelName: 'latest'
    },
    zhipu: {
      apiKey: '',
      apiBaseUrl: 'https://open.bigmodel.cn/api/paas/v4',
      modelName: 'glm-4-flash'
    },
    custom: {
      apiKey: '',
      apiBaseUrl: '',
      modelName: '',
      apiFormat: 'openai', // 'openai' | 'gemini' | 'custom_http'
      customUrl: '',
      customHeaders: '{\n  "Content-Type": "application/json"\n}',
      customBodyTemplate: '{\n  "model": "your-model-name",\n  "messages": [\n    {"role": "user", "content": "{{prompt}}"}\n  ]\n}',
      customResponsePath: 'choices.0.message.content'
    }
  },
  siteContext: '',
  gscConfig: {
    clientId: '',
    clientSecret: '',
    redirectUri: '',
    authorized: false,
    tokens: null,
    selectedProperty: ''
  }
};

export function getSettings() {
  const data = localStorage.getItem(SETTINGS_KEY);
  if (!data) {
    return JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  }
  try {
    const parsed = JSON.parse(data);
    const merged = {
      ...JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
      ...parsed
    };

    if (!merged.providers) {
      merged.providers = JSON.parse(JSON.stringify(DEFAULT_SETTINGS.providers));
    } else {
      const defaultProviders = JSON.parse(JSON.stringify(DEFAULT_SETTINGS.providers));
      merged.providers = Object.keys(defaultProviders).reduce((acc, provider) => {
        acc[provider] = {
          ...defaultProviders[provider],
          ...(merged.providers?.[provider] || {})
        };
        return acc;
      }, {});
    }

    if (!merged.gscConfig) {
      merged.gscConfig = { ...DEFAULT_SETTINGS.gscConfig };
    }

    const oldApiType = parsed.apiType || 'gemini';
    if (parsed.apiKey && !merged.providers[oldApiType].apiKey) {
      merged.providers[oldApiType].apiKey = parsed.apiKey;
    }
    if (parsed.apiBaseUrl && !merged.providers[oldApiType].apiBaseUrl) {
      merged.providers[oldApiType].apiBaseUrl = parsed.apiBaseUrl;
    }
    if (parsed.modelName && !merged.providers[oldApiType].modelName) {
      merged.providers[oldApiType].modelName = parsed.modelName;
    }

    return merged;
  } catch {
    return JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  }
}

export function saveSettings(settings) {
  const serialized = JSON.stringify(settings);
  localStorage.setItem(SETTINGS_KEY, serialized);
  localStorage.setItem('seo_workspace_global_api_config', serialized);
  localStorage.setItem('gsc_seo_copilot_settings', serialized);
  try {
    if (window.updateGlobalApiStatus) window.updateGlobalApiStatus();
  } catch {
    // ignore cross-window notification errors
  }
}

// --- GSC KEYWORDS & SEMRUSH KEYWORDS STORAGE ---
const GSC_KEYWORDS_KEY = 'seo_writer_gsc_keywords';

export function getGscKeywords() {
  const data = localStorage.getItem(GSC_KEYWORDS_KEY);
  if (!data) return [];
  try {
    const list = JSON.parse(data);
    // Ensure all stored keywords have a source field, defaulting to 'gsc'
    return list.map(kw => ({
      source: 'gsc',
      volume: 0,
      kd: 0,
      cpc: 0,
      competition: 0,
      clicks: 0,
      impressions: 0,
      ctr: 0,
      position: 0,
      ...kw
    }));
  } catch (e) {
    console.error('Error parsing GSC keywords', e);
    return [];
  }
}

export function saveGscKeywords(keywords) {
  localStorage.setItem(GSC_KEYWORDS_KEY, JSON.stringify(keywords));
}

export function addGscKeywords(newKeywords) {
  const current = getGscKeywords();
  // Unique map key: query + source + timeframe
  const currentMap = new Map(current.map(k => [`${k.query}::${k.source}::${k.timeframe || ''}`, k]));
  
  newKeywords.forEach(keyword => {
    const source = keyword.source || 'gsc';
    const timeframe = keyword.timeframe || '1m';
    const key = `${keyword.query}::${source}::${source === 'gsc' ? timeframe : ''}`;
    const existing = currentMap.get(key);
    
    if (existing) {
      if (source === 'gsc') {
        existing.clicks = keyword.clicks;
        existing.impressions = keyword.impressions;
        existing.ctr = keyword.ctr;
        existing.position = keyword.position;
      } else {
        existing.volume = keyword.volume || 0;
        existing.kd = keyword.kd || 0;
        existing.cpc = keyword.cpc || 0;
        existing.competition = keyword.competition || 0;
      }
      existing.dateUpdated = new Date().toISOString();
    } else {
      current.push({
        id: `kw-${Math.random().toString(36).substr(2, 9)}`,
        query: keyword.query,
        source: source,
        timeframe: source === 'gsc' ? timeframe : 'none',
        clicks: keyword.clicks || 0,
        impressions: keyword.impressions || 0,
        ctr: keyword.ctr || 0,
        position: keyword.position || 0,
        volume: keyword.volume || 0,
        kd: keyword.kd || 0,
        cpc: keyword.cpc || 0,
        competition: keyword.competition || 0,
        dateAdded: new Date().toISOString(),
        articleId: null
      });
    }
  });
  
  saveGscKeywords(current);
  return current;
}

export function deleteGscKeyword(id) {
  let current = getGscKeywords();
  current = current.filter(k => k.id !== id);
  saveGscKeywords(current);
  return current;
}

export function clearGscKeywords() {
  localStorage.removeItem(GSC_KEYWORDS_KEY);
  return [];
}

export function linkKeywordToArticle(query, timeframe, source, articleId) {
  const keywords = getGscKeywords();
  const index = keywords.findIndex(k => 
    k.query === query && 
    k.source === source && 
    (source === 'gsc' ? k.timeframe === timeframe : true)
  );
  if (index >= 0) {
    keywords[index].articleId = articleId;
    saveGscKeywords(keywords);
  }
}
