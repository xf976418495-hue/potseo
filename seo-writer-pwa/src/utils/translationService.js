function resolveProvider(settings) {
  const apiType = settings?.apiType || 'gemini';
  const provider = settings?.providers?.[apiType] || settings || {};
  const defaults = {
    gemini: { baseUrl: 'https://generativelanguage.googleapis.com', model: 'gemini-2.5-flash' },
    openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
    deepseek: { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
    qwen: { baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
    grok: { baseUrl: 'https://api.x.ai/v1', model: 'latest' },
    zhipu: { baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash' },
    agnes: { baseUrl: 'https://apihub.agnes-ai.com/v1', model: 'Agnes-2.0-Flash' },
    custom: { baseUrl: '', model: '' }
  }[apiType] || {};
  return {
    apiType,
    apiKey: provider.apiKey || settings?.apiKey || '',
    baseUrl: (provider.apiBaseUrl || settings?.apiBaseUrl || defaults.baseUrl || '').replace(/\/$/, ''),
    model: provider.modelName || settings?.modelName || defaults.model || ''
  };
}

function openAiEndpoint(baseUrl) {
  if (baseUrl.endsWith('/chat/completions')) return baseUrl;
  return `${baseUrl}${baseUrl.endsWith('/v1') ? '' : '/v1'}/chat/completions`;
}

export async function translateContent({ content, targetLang, settings }) {
  const { apiType, apiKey, baseUrl, model } = resolveProvider(settings);
  if (!apiKey) throw new Error('请先在系统设置中填写 API Key。');
  const systemPrompt = `You are a professional translator and SEO copywriter. Translate the Markdown content into ${targetLang}. Preserve Markdown structure, HTML tags, URLs, code blocks, and link/image URLs exactly. Translate only visible text. Return only the translated Markdown.`;
  let response;
  if (apiType === 'gemini') {
    const endpoint = `${baseUrl.endsWith('/v1beta') ? baseUrl : `${baseUrl}/v1beta`}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: systemPrompt }] }, contents: [{ role: 'user', parts: [{ text: content }] }] })
    });
  } else {
    response = await fetch(openAiEndpoint(baseUrl), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content }] })
    });
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || `翻译接口请求失败（HTTP ${response.status}）。`);
  const result = apiType === 'gemini'
    ? data?.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('')
    : data?.choices?.[0]?.message?.content;
  if (!result?.trim()) throw new Error('翻译接口没有返回有效内容。');
  return result.trim();
}
