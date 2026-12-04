// On-Demand LLM Action Plan Generator (Reuses PotSEO Global LLM & /api/llm/proxy)

const PROVIDER_ENDPOINTS = {
  openai: 'https://api.openai.com/v1/chat/completions',
  grok: 'https://api.x.ai/v1/chat/completions',
  deepseek: 'https://api.deepseek.com/chat/completions',
  qwen: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
  zhipu: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
  agnes: 'https://apihub.agnes-ai.com/v1/chat/completions'
};

const DEFAULT_MODELS = {
  gemini: 'gemini-2.5-flash',
  openai: 'gpt-4o-mini',
  grok: 'grok-4.5',
  deepseek: 'deepseek-chat',
  qwen: 'qwen-plus',
  zhipu: 'glm-4-flash',
  agnes: 'Agnes-2.0-Flash',
  custom: 'gpt-4o-mini'
};

export function getPortalGlobalLlmConfig() {
  if (typeof window.getGlobalApiConfig === 'function') {
    const g = window.getGlobalApiConfig() || {};
    const provider = g.providerType || g.allSettings?.apiType || 'gemini';
    const pCfg = g.allSettings?.providers?.[provider] || {};
    return {
      provider,
      apiKey: String(g.apiKey || pCfg.apiKey || '').trim(),
      model: String(g.modelName || pCfg.modelName || DEFAULT_MODELS[provider] || 'gemini-2.5-flash').trim(),
      customBaseUrl: String(g.apiBaseUrl || pCfg.apiBaseUrl || '').trim(),
      customApiFormat: pCfg.apiFormat || 'openai',
      raw: pCfg
    };
  }
  let parsed = {};
  try {
    parsed = JSON.parse(localStorage.getItem('seo_writer_settings') || '{}');
  } catch {}
  const provider = parsed.apiType || 'gemini';
  const pCfg = parsed.providers?.[provider] || {};
  return {
    provider,
    apiKey: String(pCfg.apiKey || '').trim().replace(/^Bearer\s+/i, '').trim(),
    model: String(pCfg.modelName || DEFAULT_MODELS[provider] || 'gemini-2.5-flash').trim(),
    customBaseUrl: String(pCfg.apiBaseUrl || '').trim(),
    customApiFormat: pCfg.apiFormat || 'openai',
    raw: pCfg
  };
}

function extractJson(rawText) {
  let txt = String(rawText || '').trim();
  const fence = txt.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/i);
  if (fence) {
    txt = fence[1];
  } else {
    const first = txt.indexOf('{');
    const last = txt.lastIndexOf('}');
    if (first !== -1 && last !== -1 && last > first) txt = txt.slice(first, last + 1);
  }
  return JSON.parse(txt);
}

async function callGlobalLlm(systemPrompt, userPrompt) {
  const cfg = getPortalGlobalLlmConfig();
  if (!cfg.apiKey) {
    throw new Error('尚未配置主站全局大模型 API Key，请点击顶部导航栏「API 配置」设置');
  }

  const isGemini = cfg.provider === 'gemini' || (cfg.provider === 'custom' && cfg.customApiFormat === 'gemini');
  if (isGemini) {
    const cleanModel = (cfg.model || 'gemini-2.5-flash').replace(/^models\//, '');
    const base = cfg.customBaseUrl ? cfg.customBaseUrl.replace(/\/+$/, '') : 'https://generativelanguage.googleapis.com/v1beta';
    const url = `${base}/models/${cleanModel}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
    const resp = await fetch(`/api/llm/proxy?url=${encodeURIComponent(url)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
        generationConfig: { temperature: 0.25, responseMimeType: 'application/json' }
      })
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || data.error) throw new Error(data.error?.message || data.error || `Gemini 错误 (${resp.status})`);
    return (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
  }

  let endpoint = PROVIDER_ENDPOINTS[cfg.provider] || '';
  if (cfg.customBaseUrl) {
    const base = cfg.customBaseUrl.replace(/\/+$/, '');
    endpoint = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
  }
  if (!endpoint) throw new Error('自定义端点未配置 Base URL');

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt }
  ];

  for (const tryJson of [true, false]) {
    const resp = await fetch(`/api/llm/proxy?url=${encodeURIComponent(endpoint)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${cfg.apiKey}`
      },
      body: JSON.stringify({
        model: cfg.model || 'gpt-4o-mini',
        messages,
        temperature: 0.25,
        ...(tryJson ? { response_format: { type: 'json_object' } } : {})
      })
    });
    if (resp.status === 400 && tryJson) continue;
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || data.error) throw new Error(data.error?.message || data.error || `API 错误 (${resp.status})`);
    return data.choices?.[0]?.message?.content || '';
  }
  throw new Error('模型调用失败');
}

export async function generateAiActionPlan(opportunity, topSitePages = []) {
  const systemPrompt = '你是资深技术 SEO 与内容增长专家。严禁输出空泛建议（如“提高内容质量”），必须输出可直接落地的标题、锚文本、Slug、大纲或改写后的 Title/Meta。严格只输出合法 JSON 对象。';

  const topPagesText = (topSitePages || [])
    .slice(0, 5)
    .map(p => `- ${p.page} (${p.clicks} 点击)`)
    .join('\n') || '（暂无额外高流量页数据，请结合站点路径给出合理站内高权重来源页建议）';

  let schemaSpec = '';
  if (opportunity.category === 'boost') {
    schemaSpec = `{
  "scoreReason": "1~2句简体中文打分依据与提权逻辑",
  "actionPlan": {
    "type": "boost",
    "supportingArticles": [
      { "title": "与目标搜索词同语种的高相关支撑文章标题1", "anchor": "建议回链目标页的精准锚文本" },
      { "title": "支撑文章标题2", "anchor": "锚文本2" },
      { "title": "支撑文章标题3", "anchor": "锚文本3" }
    ],
    "internalLinkSources": [
      { "url": "站内高点击来源页路径", "clicks": "点击量", "suggestion": "简体中文说明具体在哪个段落加链" }
    ]
  }
}`;
  } else if (opportunity.category === 'new_page') {
    schemaSpec = `{
  "scoreReason": "1~2句简体中文说明为何现有页词页错配、建新页为何能快速提权",
  "actionPlan": {
    "type": "new_page",
    "suggestedSlug": "/建议的新URL路径（英文短横线规范）",
    "suggestedH1": "与搜索词同语种的高转化 H1 主标题",
    "pageType": "简体中文说明页面类型定位（如：商业报价页 / 深度评测对比页）",
    "outline": [
      "H2: 核心大纲1（与搜索词同语种）",
      "H2: 核心大纲2",
      "H2: 核心大纲3",
      "H2: 核心大纲4"
    ],
    "migrationTip": "简体中文说明新页上线后如何从旧页导流"
  }
}`;
  } else if (opportunity.category === 'tdk') {
    schemaSpec = `{
  "scoreReason": "1~2句简体中文说明为何排前5但CTR偏低",
  "actionPlan": {
    "type": "tdk",
    "currentTitle": "推测现有平淡标题风格或现状描述",
    "currentMeta": "现有描述缺失的点击钩子说明",
    "optimizedTitle": "与搜索词同语种的高点击率 Title（50~65字符，前置核心词）",
    "optimizedMeta": "与搜索词同语种的高点击率 Meta Description（130~155字符，含明确差异化卖点）",
    "whyBetter": "简体中文分点解释改写逻辑"
  }
}`;
  } else {
    const compList = JSON.stringify(opportunity.actionPlan?.competingPages || []);
    schemaSpec = `{
  "scoreReason": "1~2句简体中文说明站内多页蚕食的危害与合并预期收益",
  "actionPlan": {
    "type": "cannibal",
    "competingPages": ${compList},
    "steps": [
      "简体中文具体可执行步骤1（含301或去重改词）",
      "步骤2",
      "步骤3"
    ]
  }
}`;
  }

  const userPrompt = `请为以下 GSC 真实流量机会定制高落地性的 SEO 提权执行方案：
- 核心搜索词 (Query): ${opportunity.query}
- 当前承接页面 (Page): ${opportunity.page}
- 诊断分类: ${opportunity.category}
- GSC 指标: 平均排名 #${opportunity.position}，展示量 ${opportunity.impressions}，点击量 ${opportunity.clicks}，CTR ${opportunity.ctr}%
- 机会分: ${opportunity.score}/100，预估月增点击: +${opportunity.estimatedGain}
- 站内高点击页面候选池:
${topPagesText}

【语言要求】：文章标题、H1、大纲、锚文本、Title/Meta 请严格匹配搜索词「${opportunity.query}」的语种；解释说明字段使用简体中文。严禁凭空捏造未经核实的统计数字。

请严格按以下 JSON 格式返回：
${schemaSpec}`;

  const raw = await callGlobalLlm(systemPrompt, userPrompt);
  const parsed = extractJson(raw);
  if (!parsed || !parsed.actionPlan) {
    throw new Error('模型返回格式缺少 actionPlan 字段');
  }
  return {
    scoreReason: parsed.scoreReason || opportunity.scoreReason,
    actionPlan: {
      ...opportunity.actionPlan,
      ...parsed.actionPlan,
      type: opportunity.category
    }
  };
}
