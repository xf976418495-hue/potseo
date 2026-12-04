/**
 * SEO 倒推测算台 — 按需 AI 语义意图归类兜底与顾问摘要
 * 复用主站全局 API 配置 (Gemini / OpenAI / DeepSeek / 通义 / 智谱 / ChatGPT 本地直连)
 */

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
      customApiFormat: pCfg.apiFormat || 'openai'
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
    customApiFormat: pCfg.apiFormat || 'openai'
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

function isLocalhostEndpoint(url) {
  try {
    const u = new URL(url);
    return u.hostname === '127.0.0.1' || u.hostname === 'localhost';
  } catch {
    return false;
  }
}

async function callGlobalLlm(systemPrompt, userPrompt) {
  const cfg = getPortalGlobalLlmConfig();
  if (!cfg.apiKey) {
    throw new Error('请先点击顶部导航栏「API 配置」设置主站大模型密钥');
  }

  const isGemini = cfg.provider === 'gemini' || (cfg.provider === 'custom' && cfg.customApiFormat === 'gemini');
  if (isGemini) {
    const cleanModel = (cfg.model || 'gemini-2.5-flash').replace(/^models\//, '');
    const base = cfg.customBaseUrl ? cfg.customBaseUrl.replace(/\/+$/, '') : 'https://generativelanguage.googleapis.com/v1beta';
    const url = `${base}/models/${cleanModel}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
    const target = isLocalhostEndpoint(url) ? url : `/api/llm/proxy?url=${encodeURIComponent(url)}`;
    const resp = await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
        generationConfig: { temperature: 0.2, responseMimeType: 'application/json' }
      })
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || data.error) throw new Error(data.error?.message || data.error || `Gemini 请求失败 (${resp.status})`);
    return (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
  }

  let endpoint = PROVIDER_ENDPOINTS[cfg.provider] || '';
  if (cfg.customBaseUrl) {
    const base = cfg.customBaseUrl.replace(/\/+$/, '');
    endpoint = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
  }
  if (!endpoint) throw new Error('自定义端点未配置 Base URL');

  const target = isLocalhostEndpoint(endpoint) ? endpoint : `/api/llm/proxy?url=${encodeURIComponent(endpoint)}`;
  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt }
  ];

  for (const tryJson of [true, false]) {
    const resp = await fetch(target, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`
      },
      body: JSON.stringify({
        model: cfg.model || 'gpt-4o-mini',
        messages,
        temperature: 0.2,
        ...(tryJson ? { response_format: { type: 'json_object' } } : {})
      })
    });
    if (resp.status === 400 && tryJson) continue;
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || data.error) throw new Error(data.error?.message || data.error || `大模型请求失败 (${resp.status})`);
    return data.choices?.[0]?.message?.content || '';
  }
  throw new Error('大模型未返回有效响应');
}

/**
 * 附录 C：对未命中规则词典的关键词执行 AI 语义分层兜底 (L1 / L2 / L3)
 */
export async function classifyUnmatchedKeywordsWithAi(keywords, line = 'B', domain = '') {
  const batch = keywords.slice(0, 120);
  if (!batch.length) return {};

  const sys = `你是资深 SEO 搜索意图分类专家。请将给定的搜索词严格归入以下三层之一：
- L1：${line === 'B' ? 'BOFU 精准采购词/产品型号词/品类大词（用户明确在找设备/产品/供应商/规格型号）' : '交易词/商品品类筛选词（用户明确准备购买某品类或具体属性商品，如“真皮短靴女”）'}
- L2：${line === 'B' ? 'MOFU 选型对比词/方案评估词（比较优劣、选型参考、行业应用方案）' : '对比评测词/榜单参考词（牌子对比、测评、挑选比较）'}
- L3：${line === 'B' ? 'TOFU 科普知识词/操作维护词（原理、教程、参数问答、故障排查）' : '内容灵感词/穿搭使用教程（搭配、保养、送礼思路、科普问答）'}
仅输出严格 JSON 格式：{"items": {"关键词原文": "L1"}}，不要输出多余解释。`;

  const usr = `业务类型：${line === 'B' ? 'B2B 询盘独立站' : 'B2C 电商订单站'}${domain ? `（站点：${domain}）` : ''}
待分类关键词列表（共 ${batch.length} 个）：
${JSON.stringify(batch)}`;

  const raw = await callGlobalLlm(sys, usr);
  const parsed = extractJson(raw);
  const map = parsed?.items || parsed || {};
  const clean = {};
  for (const [k, v] of Object.entries(map)) {
    const val = String(v || '').toUpperCase().trim();
    if (val === 'L1' || val === 'L2' || val === 'L3') {
      clean[k.toLowerCase().trim()] = val;
    }
  }
  return clean;
}
