import { countWords, analyzeHeadings, analyzeKeyword } from './seoAnalyzer';

/**
 * Calculates a rule-based SEO score locally (provisional draft score, capped at 70).
 */
export function evaluateLocally(article) {
  const { title, keyword, secondaryKeywords, metaTitle, metaDescription, content } = article;
  
  if (!content) {
    return {
      totalScore: 0,
      dimensionScores: { keywordUsage: 0, structure: 0, depth: 0, seoMeta: 0, engagement: 0 },
      feedback: ['文章正文为空，请编写或生成内容。'],
      isProvisional: true
    };
  }

  const feedback = [];
  const words = countWords(content);
  
  // 1. Keyword density & integration (Max 20 pts)
  let keywordUsageScore = 0;
  const kwAnalysis = analyzeKeyword(content, keyword);
  
  if (keyword) {
    const density = kwAnalysis.density;
    if (density >= 1.0 && density <= 2.5) {
      keywordUsageScore += 8;
      feedback.push(`✓ 核心关键词密度为 ${density.toFixed(2)}%，处于最佳范围 (1.0% - 2.5%)。`);
    } else if (density > 0 && density < 1.0) {
      keywordUsageScore += 4;
      feedback.push(`⚠️ 核心关键词密度较稀疏 (${density.toFixed(2)}%)，建议多融入 1-2 次。`);
    } else if (density > 2.5 && density <= 4.0) {
      keywordUsageScore += 4;
      feedback.push(`⚠️ 核心关键词密度略高 (${density.toFixed(2)}%)，建议适当精简。`);
    } else {
      feedback.push(`❌ 核心关键词 "${keyword}" 未在正文中检测到。`);
    }

    if (kwAnalysis.checks.inTitle || (title && title.toLowerCase().includes(keyword.toLowerCase()))) {
      keywordUsageScore += 4;
      feedback.push(`✓ 核心关键词已包含在主标题 (H1) 中。`);
    } else {
      feedback.push(`⚠️ 建议在文章 H1 标题中包含核心词。`);
    }

    if (kwAnalysis.checks.inIntroduction) {
      keywordUsageScore += 4;
      feedback.push(`✓ 核心关键词在首段前 150 字内出现。`);
    } else {
      feedback.push(`⚠️ 建议在文章首段（前 150 字）包含核心关键词。`);
    }

    if (kwAnalysis.checks.inConclusion) {
      keywordUsageScore += 4;
      feedback.push(`✓ 核心关键词在尾段中出现。`);
    } else {
      feedback.push(`⚠️ 建议在结尾总结段落中融入核心词。`);
    }
  }

  const secondaryList = String(secondaryKeywords || '')
    .split(/[,，\n]/)
    .map(item => item.trim())
    .filter(Boolean);
  if (secondaryList.length > 0) {
    const matchedSecondary = secondaryList.filter(item => content.toLowerCase().includes(item.toLowerCase()));
    if (matchedSecondary.length > 0) {
      keywordUsageScore = Math.min(20, keywordUsageScore + Math.min(2, matchedSecondary.length));
      feedback.push(`✓ 已覆盖 ${matchedSecondary.length}/${secondaryList.length} 个副关键词：${matchedSecondary.join('、')}。`);
    }
    const missingSecondary = secondaryList.filter(item => !matchedSecondary.includes(item));
    if (missingSecondary.length > 0) feedback.push(`⚠️ 尚未覆盖的副关键词：${missingSecondary.join('、')}。`);
  }

  // 2. Structure & Formatting (Max 20 pts)
  let structureScore = 0;
  const headingAnalysis = analyzeHeadings(content);
  
  const h1s = headingAnalysis.headings.filter(h => h.level === 1);
  if (h1s.length === 1) {
    structureScore += 6;
    feedback.push(`✓ 正确包含且仅包含一个 H1 主标题。`);
  } else if (h1s.length === 0) {
    feedback.push(`❌ 未检测到 H1 标题，请确保文章最顶端有一个以 '# 主标题' 格式的 H1。`);
  } else {
    feedback.push(`❌ 检测到多个 H1 标题 (${h1s.length}个)，可能会混淆搜索引擎，建议只保留一个。`);
  }

  const skips = headingAnalysis.errors.filter(e => e.message.includes('skip'));
  if (headingAnalysis.headings.length > 1) {
    if (skips.length === 0) {
      structureScore += 6;
      feedback.push(`✓ 标题层级逻辑清晰，未出现层级跨跳。`);
    } else {
      feedback.push(`⚠️ 标题跨层级跳跃：${skips.map(s => s.message).join('; ')}。`);
    }
  } else {
    feedback.push(`⚠️ 文章小标题太少，建议使用 H2 和 H3 板块规划结构。`);
  }

  const hasLists = /^\s*[*+0-9.-]+\s+/m.test(content);
  const hasBold = /\*\*.*?\*\*/.test(content);
  
  if (hasLists) {
    structureScore += 4;
    feedback.push(`✓ 使用了列表格式，语义清晰。`);
  } else {
    feedback.push(`⚠️ 建议适当使用无序或有序列表，使长文章更易读。`);
  }

  if (hasBold) {
    structureScore += 4;
    feedback.push(`✓ 使用了粗体强调核心词。`);
  } else {
    feedback.push(`⚠️ 建议使用粗体标出核心结论或重点概念。`);
  }

  // 3. Content Depth (Max 30 pts)
  let depthScore = 0;
  if (words >= 1500) {
    depthScore = 30;
    feedback.push(`✓ 文章字数非常丰富 (${words} 字)，有助于建立主题深度。`);
  } else if (words >= 800) {
    depthScore = 24;
    feedback.push(`✓ 文章字数达到标准 (${words} 字)。`);
  } else if (words >= 400) {
    depthScore = 12;
    feedback.push(`⚠️ 文章偏短 (${words} 字)，信息深度可能不足。`);
  } else {
    depthScore = 4;
    feedback.push(`❌ 文章字数过少 (${words} 字)，在搜索引擎中很难竞争。`);
  }

  // 4. SEO Meta Quality (Max 15 pts)
  let metaScore = 0;
  if (metaTitle) {
    const metaTitleLen = metaTitle.length;
    if (metaTitleLen >= 20 && metaTitleLen <= 60) {
      metaScore += 4;
      feedback.push(`✓ SEO Meta 标题长度适中 (${metaTitleLen} 字符)。`);
    } else {
      feedback.push(`⚠️ SEO Meta 标题长度 (${metaTitleLen}) 不佳，建议保持在 20-60 字符之间。`);
    }
    if (keyword && metaTitle.toLowerCase().includes(keyword.toLowerCase())) {
      metaScore += 3;
      feedback.push(`✓ SEO Meta 标题中包含了核心关键词。`);
    } else {
      feedback.push(`⚠️ 建议在 SEO Meta 标题中融入核心词。`);
    }
  } else {
    feedback.push(`❌ 缺失 SEO Meta 标题。`);
  }

  if (metaDescription) {
    const metaDescLen = metaDescription.length;
    if (metaDescLen >= 80 && metaDescLen <= 160) {
      metaScore += 4;
      feedback.push(`✓ SEO Meta 描述长度适中 (${metaDescLen} 字符)。`);
    } else {
      feedback.push(`⚠️ SEO Meta 描述长度 (${metaDescLen}) 不佳，建议保持在 80-160 字符之间。`);
    }
    if (keyword && metaDescription.toLowerCase().includes(keyword.toLowerCase())) {
      metaScore += 4;
      feedback.push(`✓ SEO Meta 描述中包含了核心词。`);
    } else {
      feedback.push(`⚠️ 建议在 SEO Meta 描述中融入核心关键词以提升点击率。`);
    }
  } else {
    feedback.push(`❌ 缺失 SEO Meta 网页描述。`);
  }

  // 5. Readability & Heuristics (Max 15 pts)
  let engagementScore = 0;
  const paras = content.split(/\n\s*\n/).filter(p => p.trim());
  const longParas = paras.filter(p => countWords(p) > 180);
  
  if (longParas.length === 0) {
    engagementScore += 7;
    feedback.push(`✓ 文章段落字数控制良好，有利于移动端阅读。`);
  } else {
    feedback.push(`⚠️ 检测到有 ${longParas.length} 个段落过长（超过 180 字），建议拆细。`);
  }

  const hasInteractivity = /[?？!！]|结论|总结|如何|解决|步骤/i.test(content);
  if (hasInteractivity) {
    engagementScore += 8;
    feedback.push(`✓ 包含总结性段落、疑问句或步骤指引，阅读体验良好。`);
  } else {
    feedback.push(`⚠️ 建议在文章中融入疑问句或步骤，增加互动性。`);
  }

  const rawScore = keywordUsageScore + structureScore + depthScore + metaScore + engagementScore;
  
  // Strict rule: Local score is capped at 70 to force AI semantic review for qualified status (>=80)
  const totalScore = Math.min(70, rawScore);
  
  if (rawScore > 70) {
    feedback.unshift(`⚠️ 本地静态估分封顶 70 分。未运行 AI 语义深度审计的文章无法评为“合格”。请点击下方“运行 AI 深度审计与评分”以进行严格测定。`);
  } else {
    feedback.unshift(`⚠️ 当前评分为本地静态估分（上限 70 分）。`);
  }

  return {
    totalScore,
    dimensionScores: {
      keywordUsage: Math.min(14, keywordUsageScore),
      structure: Math.min(14, structureScore),
      depth: Math.min(21, depthScore),
      seoMeta: Math.min(10, metaScore),
      engagement: Math.min(11, engagementScore)
    },
    feedback,
    isProvisional: true
  };
}

/**
 * Universal call to configured LLM APIs (Gemini, OpenAI, Agnes, DeepSeek, Custom).
 */
/**
 * Helper to replace placeholders in request body template recursively.
 */
function replacePlaceholders(obj, placeholders) {
  if (typeof obj === 'string') {
    let result = obj;
    for (const [key, val] of Object.entries(placeholders)) {
      if (result === `{{${key}}}`) {
        return val;
      }
      result = result.split(`{{${key}}}`).join(val);
    }
    return result;
  }
  if (Array.isArray(obj)) {
    return obj.map(item => replacePlaceholders(item, placeholders));
  }
  if (obj !== null && typeof obj === 'object') {
    const newObj = {};
    for (const [key, value] of Object.entries(obj)) {
      newObj[key] = replacePlaceholders(value, placeholders);
    }
    return newObj;
  }
  return obj;
}

/**
 * Helper to resolve value from object by JSON path (e.g. choices.0.message.content).
 */
function resolvePath(obj, path) {
  if (!path) return null;
  const parts = path.split('.');
  let current = obj;
  for (const part of parts) {
    if (current === null || current === undefined) return null;
    current = current[part];
  }
  return current;
}

function normalizeBearerToken(apiKey) {
  return String(apiKey || '').trim().replace(/^Bearer\s+/i, '').trim();
}

/**
 * Universal call to configured LLM APIs (Gemini, OpenAI, Agnes, DeepSeek, Custom).
 */
export async function callLLM(prompt, settings, systemPrompt = '', jsonMode = false) {
  const providerType = settings.apiType || 'gemini';
  const config = settings.providers[providerType];
  
  if (!config || (!config.apiKey && (providerType !== 'custom' || config.apiFormat !== 'custom_http'))) {
    throw new Error(`未配置 ${providerType.toUpperCase()} API Key，请先进入“设置”进行配置。`);
  }

  const apiKey = normalizeBearerToken(config.apiKey);
  const apiBaseUrl = config.apiBaseUrl;
  const modelName = config.modelName;

  // 1. Fully Custom HTTP request mode
  if (providerType === 'custom' && config.apiFormat === 'custom_http') {
    const customUrl = config.customUrl;
    if (!customUrl) {
      throw new Error('未配置自定义 API URL，请先在设置中填写。');
    }

    let headers = {};
    try {
      if (config.customHeaders) {
        headers = JSON.parse(config.customHeaders);
      }
    } catch (e) {
      throw new Error(`解析自定义请求头失败: ${e.message}。请确保为合法的 JSON 格式。`);
    }

    let bodyObj = {};
    try {
      if (config.customBodyTemplate) {
        bodyObj = JSON.parse(config.customBodyTemplate);
      }
    } catch (e) {
      throw new Error(`解析自定义请求体模板失败: ${e.message}。请确保为合法的 JSON 格式。`);
    }

    bodyObj = replacePlaceholders(bodyObj, {
      prompt: prompt,
      systemPrompt: systemPrompt || ''
    });

    const response = await fetch(`/api/llm/proxy?url=${encodeURIComponent(customUrl)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...headers
      },
      body: JSON.stringify(bodyObj)
    });

    const responseText = await response.text();

    if (!response.ok) {
      throw new Error(`自定义 API 代理返回错误 [${response.status}]: ${responseText.substring(0, 300)}`);
    }

    let data;
    try {
      data = JSON.parse(responseText);
    } catch (e) {
      throw new Error(`解析 JSON 响应失败: ${e.message}。返回的原始文本为: ${responseText.substring(0, 200)}`);
    }

    const path = config.customResponsePath || 'choices.0.message.content';
    const text = resolvePath(data, path);
    if (text === null || text === undefined) {
      throw new Error(`无法通过路径 "${path}" 在 API 响应中提取到文本。响应内容: ${responseText.substring(0, 400)}`);
    }
    return String(text);
  }

  // 2. Gemini Format (Gemini provider or Custom provider set to Gemini format)
  const isGeminiFormat = providerType === 'gemini' || (providerType === 'custom' && config.apiFormat === 'gemini');
  if (isGeminiFormat) {
    let url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName || 'gemini-2.5-flash-lite'}:generateContent?key=${apiKey}`;
    if (apiBaseUrl) {
      url = `${apiBaseUrl.replace(/\/$/, '')}/models/${modelName || 'gemini-2.5-flash-lite'}:generateContent?key=${apiKey}`;
    }

    const payload = {
      contents: [{
        parts: [{
          text: systemPrompt ? `${systemPrompt}\n\nUser Input:\n${prompt}` : prompt
        }]
      }]
    };

    if (jsonMode) {
      payload.generationConfig = {
        responseMimeType: 'application/json'
      };
    }

    const response = await fetch(`/api/llm/proxy?url=${encodeURIComponent(url)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const responseText = await response.text();

    if (!response.ok) {
      throw new Error(`API 代理返回错误 [${response.status}]: ${responseText.substring(0, 300)}`);
    }

    if (responseText.trim().startsWith('<!doctype') || responseText.trim().startsWith('<html') || responseText.trim().startsWith('<DOCTYPE')) {
      throw new Error(`服务端返回了 HTML 页面而不是 JSON 响应。这通常是因为大模型接口地址失效、网络超时被墙或请求被网关拦截跳转。返回的前 200 个字符为:\n${responseText.substring(0, 200)}`);
    }

    let data;
    try {
      data = JSON.parse(responseText);
    } catch (e) {
      throw new Error(`解析 JSON 响应失败: ${e.message}。返回的原始文本为: ${responseText.substring(0, 200)}`);
    }

    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('API 返回的数据为空。');
    return text;

  } else {
    // 3. OpenAI Compatible Format (OpenAI, DeepSeek, Qwen, Agnes, Grok, Zhipu, Custom set to OpenAI format)
    let url = 'https://api.openai.com/v1/chat/completions';
    if (apiBaseUrl) {
      url = `${apiBaseUrl.replace(/\/$/, '')}/chat/completions`;
    }

    const messages = [];
    if (systemPrompt) {
      messages.push({ role: 'system', content: systemPrompt });
    }
    messages.push({ role: 'user', content: prompt });

    const payload = {
      model: modelName,
      messages,
      temperature: 0.7
    };

    if (jsonMode) {
      payload.response_format = { type: 'json_object' };
    }

    const response = await fetch(`/api/llm/proxy?url=${encodeURIComponent(url)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify(payload)
    });

    const responseText = await response.text();

    if (!response.ok) {
      throw new Error(`API 代理返回错误 [${response.status}]: ${responseText.substring(0, 300)}`);
    }

    if (responseText.trim().startsWith('<!doctype') || responseText.trim().startsWith('<html') || responseText.trim().startsWith('<DOCTYPE')) {
      throw new Error(`服务端返回了 HTML 页面而不是 JSON 响应。这通常是因为大模型接口地址失效、网络超时被墙或请求被网关拦截跳转。返回的前 200 个字符为:\n${responseText.substring(0, 200)}`);
    }

    let data;
    try {
      data = JSON.parse(responseText);
    } catch (e) {
      throw new Error(`解析 JSON 响应失败: ${e.message}。返回的原始文本为: ${responseText.substring(0, 200)}`);
    }

    const text = data.choices?.[0]?.message?.content;
    if (!text) throw new Error('API 返回的聊天内容为空。');
    return text;
  }
}

/**
 * Conducts AI-based Semantic Content Audit and Scores it.
 * Acts as a strict Google Quality Rater / Chief Editor.
 */
export async function evaluateWithAI(article, settings) {
  const systemPrompt = `You are the "AI Writing Collaborator & Chief Editor" (AI 写作协作者兼主编) and Google Quality Rater.
Your goal is to perform a rigorous semantic audit of the provided article.
As the "AI Writing Collaborator & Chief Editor" (AI 写作协作者兼主编), all feedback items you provide in the "feedback" list must be written in this persona (i.e. authoritative, encouraging, yet critical like an experienced editor-in-chief). Provide clear reasons and specific suggestions on how to improve the article to meet professional standards.

You must return a JSON object with this exact structure:
{
  "totalScore": 85,
  "dimensionScores": {
    "keywordUsage": 18,
    "structure": 17,
    "depth": 25,
    "seoMeta": 13,
    "engagement": 12
  },
  "feedback": [
    "✓ Pass reason",
    "⚠️ Warning reason with improvement suggestion",
    "❌ Error reason indicating why points were deducted"
  ]
}

Strict Rubric (Total 100 points, 80+ is Qualified):
- keywordUsage (max 20): Keyword placement in H1, first 150 words, last paragraph, natural density.
- structure (max 20): Use of single H1, H2/H3 levels, bullet lists, formatting.
- depth (max 30): Strict intent matching and value depth. Penalize heavily (deduct 10-15 points) for:
  * Hollow, generic AI fluff sentences ("As is well known...", "In today's digital era...", "It is important to note that...").
  * Surface-level descriptions without concrete examples, data, or step-by-step instructions.
- seoMeta (max 15): Meta Title and Meta Description CTR friendliness, length check.
- engagement (max 15): Paragraph lengths, conversational hook, checklist clarity.`;

  const prompt = `Please audit this article:
- Primary Keyword: ${article.keyword}
- Secondary Keywords: ${article.secondaryKeywords || 'None'}
- Current Meta Title: ${article.metaTitle || 'None'}
- Current Meta Description: ${article.metaDescription || 'None'}

Content:
${article.content}`;

  try {
    const rawResult = await callLLM(prompt, settings, systemPrompt, true);
    const cleanJson = rawResult.substring(rawResult.indexOf('{'), rawResult.lastIndexOf('}') + 1);
    const parsed = JSON.parse(cleanJson);

    if (parsed.totalScore === undefined || !parsed.dimensionScores) {
      throw new Error('API returned incorrect format.');
    }
    return parsed;
  } catch (err) {
    throw new Error(`AI 深度审计失败: ${err.message}`);
  }
}

/**
 * AI-powered generator script.
 * Generates an article draft step-by-step based on outline, dynamically adapting language.
 */
export async function generateArticle({ keyword, secondaryKeywords, timeframe, settings, onProgress }) {
  const domain = settings.gscConfig?.selectedProperty || '';
  const siteContext = settings.siteContext || '';

  // Clean domain string if it is like "sc-domain:example.com" or "https://example.com/"
  const cleanDomain = domain
    ? domain.replace(/^sc-domain:/i, '').replace(/^https?:\/\//i, '').replace(/\/$/, '')
    : '该网站';

  const contextInstruction = siteContext
    ? `注意：这篇文章是为您绑定的网站 [${cleanDomain}] 撰写的。该网站的业务定位与背景如下：
"${siteContext}"
请在策划大纲和撰写正文时：
1. 确保文章的语气、专业深度与目标受众相契合；
2. 极其自然地将文章话题引向或结合该网站所提供的服务与产品（切记死板生硬地打广告），以形成高相关度的业务引流；
3. 将文章的出发点和解决的问题锚定在此网站背景之上。`
    : `注意：这篇文章是为您绑定的网站 [${cleanDomain}] 撰写的。请尽量结合该域名的内容调性进行针对性创作。`;

  const systemPrompt = `You are a world-class SEO strategist and writer. 
Your goal is to build Topical Authority for websites. You write highly engaging, original, structured, and informative content in Markdown format.
You avoid generic AI phrases like "In conclusion", "First and foremost", "It is crucial to remember", etc.
Instead of fluff, you write concrete examples, actionable steps, and structure the content beautifully using standard headings (H1, H2, H3).
You always ensure that the primary keyword is integrated naturally in the H1, the introduction, at least one H2/H3, and the conclusion.

${contextInstruction}`;

  const outlinePrompt = `Please write a detailed, optimized article outline for:
- Primary Keyword: ${keyword}
- Secondary Keywords: ${secondaryKeywords || 'None'}
- Time period context: ${timeframe === 'none' ? 'General SEO' : `GSC performance keyword in past ${timeframe}`}

We need a structure that has:
- A single H1 title
- Multiple H2 headings dividing the topic logically
- Subheadings (H3) for granular details under at least two H2s
- Word count expectation: around 1000-1500 words to ensure Topical Authority.
- Language: The language of the entire outline must match the language of the primary keyword "${keyword}". (For example, if the keyword is in English, write the outline in English. If it is in Chinese, write it in Chinese).

Output the outline in clean Markdown format.`;

  try {
    if (onProgress) onProgress('正在策划文章大纲与结构...');
    const outline = await callLLM(outlinePrompt, settings, systemPrompt, false);

    if (onProgress) onProgress('正在根据大纲撰写正文并融入关键词...');
    const contentPrompt = `Here is the approved outline:
${outline}

Please write the complete article based on this outline.
- Primary Keyword: "${keyword}" - must be used naturally (density 1.0% - 2.5%).
- Secondary Keywords: "${secondaryKeywords || 'None'}" - should be incorporated in relevant headings or body paragraphs.
- Tone: Professional, informative, highly actionable, avoiding AI fluff.
- Language: The language of the entire article must match the language of the primary keyword "${keyword}". (For example, if the keyword is in English, write the entire article in English. If the keyword is in Chinese, write in Chinese).

Write the complete article in clean Markdown, including H1 to H3 tags. Do not output anything else but the Markdown content.`;
    const body = await callLLM(contentPrompt, settings, systemPrompt, false);

    if (onProgress) onProgress('正在生成网页 SEO Meta 标题和描述...');
    const metaPrompt = `Based on the written article, generate optimized SEO Title and SEO Meta Description.
- SEO Title: Length 25-55 characters (or 50-60 characters for English), must contain the primary keyword "${keyword}", highly clickable (CTR optimized). Write in the same language as the article.
- Meta Description: Length 80-160 characters (or 120-160 characters for English), must contain the keyword "${keyword}", summarizes the article, has a call-to-action. Write in the same language as the article.

Return JSON in this format:
{
  "metaTitle": "SEO Title text",
  "metaDescription": "SEO Meta Description text"
}

Article snippet:
${body.substring(0, 1000)}`;
    const metaRaw = await callLLM(metaPrompt, settings, systemPrompt, true);
    const cleanMetaJson = metaRaw.substring(metaRaw.indexOf('{'), metaRaw.lastIndexOf('}') + 1);
    const meta = JSON.parse(cleanMetaJson);

    const defaultTitle = body.match(/^#\s+(.+)$/m)?.[1] || `${keyword} Outline`;
    return {
      title: defaultTitle,
      content: body,
      metaTitle: meta.metaTitle || defaultTitle,
      metaDescription: meta.metaDescription || `In-depth optimization guide for ${keyword}.`
    };
  } catch (err) {
    throw new Error(`AI 写作失败: ${err.message}`);
  }
}

/**
 * Optimizes an article to pass the 80-point threshold.
 */
export async function optimizeToPass(article, auditReport, settings) {
  const systemPrompt = `You are an elite SEO editor. Your job is to rewrite and optimize an article that has failed quality/SEO audit (score < 80).
Your goal is to raise the score to at least 85 by addressing all feedback in the audit report.
You must output a JSON object containing the optimized content and metas:
{
  "content": "Full markdown content with H1, H2, H3...",
  "metaTitle": "New SEO Meta Title",
  "metaDescription": "New SEO Meta Description"
}

Specific rules:
1. Ensure the primary keyword "${article.keyword}" is placed in:
   - H1 Title
   - The first paragraph (within 150 words)
   - The last paragraph
   - At least one H2 or H3 heading
   - Natural density throughout the body (between 1.0% and 2.2%).
2. Fix heading hierarchy (no skipped levels, exactly one H1).
3. Expand sections if they are brief to add details and depth.
4. Improve formatting with lists and bold items where appropriate.
5. Fix Meta Title (40-60 characters, with keyword) and Meta Description (100-160 characters, with keyword).`;

  const prompt = `Please optimize this article:
- Primary Keyword: ${article.keyword}
- Secondary Keywords: ${article.secondaryKeywords || 'None'}
- Current Meta Title: ${article.metaTitle}
- Current Meta Description: ${article.metaDescription}

Current Content:
${article.content}

Audit Feedback (Please address all of these points):
${auditReport.feedback.join('\n')}`;

  try {
    const rawResult = await callLLM(prompt, settings, systemPrompt, true);
    const cleanJson = rawResult.substring(rawResult.indexOf('{'), rawResult.lastIndexOf('}') + 1);
    const parsed = JSON.parse(cleanJson);

    if (!parsed.content) {
      throw new Error('API returned empty content during optimization.');
    }
    
    return parsed;
  } catch (err) {
    throw new Error(`一键优化失败: ${err.message}`);
  }
}

/**
 * Handles Interactive AI Copilot Chat communication.
 * Passes full article content, query metrics, settings, and conversation history.
 */
export async function callAICopilotChat({ article, messages, settings }) {
  const systemPrompt = `You are "AI Copilot" - an expert interactive SEO Co-Writer and Chief Editor.
You are helping the user write and optimize an article targeting the keyword: "${article.keyword}" (Source: ${article.gscTimeframe !== 'none' ? `GSC ${article.gscTimeframe}` : 'Manual Input'}).
The user is drafting this content in a side-by-side editor, and you have access to the current editor content.

Your goals:
1. Answer the user's specific questions or execute editing requests (e.g. "Add a paragraph about X", "make it more professional", "rewrite paragraph 3").
2. Provide concrete, actionable, and authoritative text. Avoid generic filler words or AI clichés.
3. Keep the focus on meeting user search intent and building Topical Authority.
4. If you write or modify the article, output the updated full text in a code block starting with \`\`\`markdown and ending with \`\`\`, so the user can easily overwrite their editor with a click.

Current Article Content in the Editor:
\`\`\`markdown
${article.content}
\`\`\`

Current Meta Title: "${article.metaTitle || 'None'}"
Current Meta Description: "${article.metaDescription || 'None'}"

Please communicate with the user, review their inputs, and help them refine the content.`;

  // Format messages for the API call
  // For Gemini or custom_http, we combine history. For OpenAI, we map them directly.
  const providerType = settings.apiType || 'gemini';
  const config = settings.providers[providerType] || {};
  
  const isGeminiFormat = providerType === 'gemini' || (providerType === 'custom' && config.apiFormat === 'gemini');
  const isCustomHttp = providerType === 'custom' && config.apiFormat === 'custom_http';

  if (isGeminiFormat || isCustomHttp) {
    // Standard Gemini/Custom-HTTP call combining messages
    const formattedPrompt = messages.map(m => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`).join('\n\n');
    return await callLLM(formattedPrompt, settings, systemPrompt, false);
  } else {
    // OpenAI compatible endpoints
    const apiKey = normalizeBearerToken(config.apiKey);
    const apiBaseUrl = config.apiBaseUrl;
    const modelName = config.modelName;

    let url = 'https://api.openai.com/v1/chat/completions';
    if (apiBaseUrl) {
      url = `${apiBaseUrl.replace(/\/$/, '')}/chat/completions`;
    }

    const payloadMessages = [
      { role: 'system', content: systemPrompt },
      ...messages.map(m => ({
        role: m.role,
        content: m.content
      }))
    ];

    const proxyUrl = `/api/llm/proxy?url=${encodeURIComponent(url)}`;
    const response = await fetch(proxyUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: modelName,
        messages: payloadMessages,
        temperature: 0.7
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`${providerType.toUpperCase()} Chat API Error: ${response.status} - ${errText}`);
    }

    const data = await response.json();
    const text = data.choices?.[0]?.message?.content;
    if (!text) throw new Error('API 返回的聊天内容为空。');
    return text;
  }
}

/**
 * AI-powered Keyword Recommendation and Filtering.
 * Evaluates a list of keywords and recommends the top 10-15 based on the chosen focus mode.
 */
export async function recommendKeywordsWithAI({ keywords, settings, focusMode, activeTab }) {
  // 1. Filter keywords by active tab
  const filtered = keywords.filter(k => k.source === activeTab);
  
  if (filtered.length === 0) {
    throw new Error('没有可供分析的关键词列表，请先导入或同步数据。');
  }

  // 2. Select top 100 keywords to send to AI (by impressions/volume, or if there are fewer, all of them)
  let sorted = [...filtered];
  if (activeTab === 'gsc') {
    sorted.sort((a, b) => (b.impressions || 0) - (a.impressions || 0));
  } else {
    sorted.sort((a, b) => (b.volume || 0) - (a.volume || 0));
  }

  const subset = sorted.slice(0, 100);

  // 3. Format keywords to a compact text representation to save tokens
  let keywordsDataString = '';
  if (activeTab === 'gsc') {
    keywordsDataString = subset.map((k, index) => 
      `${index + 1}. [${k.query}] Clicks:${k.clicks}, Impressions:${k.impressions}, CTR:${(k.ctr * 100).toFixed(2)}%, AvgPos:${k.position?.toFixed(1)}`
    ).join('\n');
  } else {
    keywordsDataString = subset.map((k, index) => 
      `${index + 1}. [${k.query}] MonthlyVolume:${k.volume}, KD:${k.kd}%, CPC:$${k.cpc?.toFixed(2)}, Comp:${k.competition?.toFixed(2)}`
    ).join('\n');
  }

  // 4. Map focus mode to prompt descriptions in Chinese
  let focusDescription = '';
  switch (focusMode) {
    case 'quick-wins':
      focusDescription = '【冲刺快速突破优先】关注在第一页边缘（排名11-20）或者有高曝光但点击率（CTR）异常偏低、极具点击优化空间的词。';
      break;
    case 'commercial':
      focusDescription = '【商业转化与高意向优先】关注搜索词背后的商业/交易意图，如包含“教程”、“对比”、“如何”、“买”、“评测”或高 CPC 值的词，注重转化潜力。';
      break;
    case 'long-tail':
      focusDescription = '【长尾主题构建优先】关注长尾疑问句、长尾细分需求词，以建立细分主题权威（Topical Authority）为主。';
      break;
    case 'balanced':
    default:
      focusDescription = '【综合潜力优先】平衡考虑搜索曝光/搜索量、竞争难度与优化空间，推荐整体回报率最高的词。';
      break;
  }

  const systemPrompt = `You are a world-class SEO Strategist and Growth Director.
Your task is to review the keywords and metrics provided, and select the top 10-15 most promising keywords to write articles or optimize.

You MUST return a JSON object with this exact structure:
{
  "recommendations": [
    {
      "query": "original keyword",
      "aiScore": 95, 
      "intent": "意图分类：信息型/商业型/交易型等",
      "tag": "4字以内短标签，如：冲刺首页、转化红利、流量突破、长尾蓝海等",
      "rationale": "详细专业的推荐分析评语（建议用中文，2-3句话说明为什么推荐，以及如何针对该词写文章或优化）"
    }
  ]
}`;

  const prompt = `这里是当前我们网站的关键词数据列表（属于 ${activeTab === 'gsc' ? 'Google Search Console 实际曝光词' : 'Semrush 竞品词规划'}）：
${keywordsDataString}

请根据以下推荐策略筛选出最突出的 top 10 - 15 个关键词：
策略倾向：${focusDescription}

要求：
1. 仅推荐 10 到 15 个最具商业价值或流量潜力且适合撰写新文章/深度优化的词。
2. 推荐分数 aiScore 为 0-100 的整数，表示该词匹配推荐策略的程度，越高越推荐。
3. 推荐原因 rationale 必须具体结合数据指标（例如曝光量、排名、搜索量、难度等），以中文给出具体为什么推荐及如何写文章的建议。
4. 返回的内容必须是合法的 JSON 对象，不要添加任何 \`\`\` 标记，仅输出以 { 开始以 } 结束的代码块。`;

  try {
    const rawResult = await callLLM(prompt, settings, systemPrompt, true);
    const startIdx = rawResult.indexOf('{');
    const endIdx = rawResult.lastIndexOf('}');
    if (startIdx === -1 || endIdx === -1) {
      throw new Error('AI 返回的格式不正确：未包含 JSON 对象。');
    }
    const cleanJson = rawResult.substring(startIdx, endIdx + 1);
    const parsed = JSON.parse(cleanJson);
    if (!parsed.recommendations || !Array.isArray(parsed.recommendations)) {
      throw new Error('AI 返回的 JSON 缺少 recommendations 数组。');
    }
    return parsed.recommendations;
  } catch (err) {
    throw new Error(`AI 智能推荐失败: ${err.message}`);
  }
}
