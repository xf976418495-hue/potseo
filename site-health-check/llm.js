// Unified PotSEO Global LLM Adapter for Site Health Check & Native-Language Rewrite
import { GOOGLE_10_QUESTIONS, classifyArticleScore, classifyQuestionScore } from './analyzer.js';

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
  grok: 'grok-2-latest',
  deepseek: 'deepseek-chat',
  qwen: 'qwen-plus',
  zhipu: 'glm-4-flash',
  agnes: 'agnes-pro',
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
  } catch {
    parsed = {};
  }
  const provider = parsed.apiType || parsed.apiProvider || 'gemini';
  const pCfg = parsed.providers?.[provider] || {};
  const apiKey = pCfg.apiKey || parsed.apiKeys?.[provider] || parsed.apiKey || '';
  const model = pCfg.modelName || parsed.customModels?.[provider] || parsed.model || DEFAULT_MODELS[provider] || 'gemini-2.5-flash';
  return {
    provider,
    apiKey: String(apiKey || '').trim().replace(/^Bearer\s+/i, '').trim(),
    model: String(model || '').trim(),
    customBaseUrl: String(pCfg.apiBaseUrl || parsed.customBaseUrl || '').trim(),
    customApiFormat: pCfg.apiFormat || parsed.customApiFormat || 'openai',
    raw: pCfg
  };
}

function extractByDotPath(obj, pathStr) {
  if (!obj || !pathStr) return '';
  const tokens = String(pathStr).replace(/\[(\d+)\]/g, '.$1').split('.').filter(Boolean);
  let cur = obj;
  for (const t of tokens) {
    if (cur == null) return '';
    cur = cur[t];
  }
  return typeof cur === 'string' ? cur : (cur != null ? JSON.stringify(cur) : '');
}

function extractJsonDict(rawText) {
  let txt = String(rawText || '').trim();
  const fence = txt.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/i);
  if (fence) {
    txt = fence[1];
  } else {
    const first = txt.indexOf('{');
    const last = txt.lastIndexOf('}');
    if (first !== -1 && last !== -1 && last > first) {
      txt = txt.slice(first, last + 1);
    }
  }
  return JSON.parse(txt);
}

export async function callPortalGlobalLlm(systemInstruction, userPrompt, { jsonMode = true } = {}) {
  const cfg = getPortalGlobalLlmConfig();
  if (!cfg.apiKey) {
    throw new Error('尚未配置主站大模型 API Key，请点击顶部导航栏「API 未配置 / 已就绪」统一设置');
  }

  const isGeminiFormat = cfg.provider === 'gemini' || (cfg.provider === 'custom' && cfg.customApiFormat === 'gemini');
  const isCustomHttp = cfg.provider === 'custom' && cfg.customApiFormat === 'custom_http';

  if (isGeminiFormat) {
    const cleanModel = (cfg.model || 'gemini-2.5-flash').replace(/^models\//, '');
    const base = cfg.customBaseUrl
      ? cfg.customBaseUrl.replace(/\/+$/, '')
      : 'https://generativelanguage.googleapis.com/v1beta';
    const targetUrl = `${base}/models/${cleanModel}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
    const payload = {
      contents: [{ parts: [{ text: `${systemInstruction}\n\n${userPrompt}` }] }],
      generationConfig: {
        temperature: 0.2,
        ...(jsonMode ? { responseMimeType: 'application/json' } : {})
      }
    };
    const resp = await fetch(`/api/llm/proxy?url=${encodeURIComponent(targetUrl)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || data.error) {
      throw new Error(data.error?.message || data.error || `Gemini 接口异常 (${resp.status})`);
    }
    const text = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
    if (!text) throw new Error('Gemini 未返回有效内容');
    return text;
  }

  if (isCustomHttp) {
    if (!cfg.customBaseUrl) throw new Error('自定义 HTTP 协议未填写请求端点 URL');
    let headers = { 'Content-Type': 'application/json' };
    try {
      if (cfg.raw.customHttpHeaders) headers = { ...headers, ...JSON.parse(cfg.raw.customHttpHeaders) };
    } catch {}
    const tpl = cfg.raw.customHttpBodyTemplate || '{"model":"{{model}}","messages":[{"role":"user","content":"{{prompt}}"}]}';
    const combinedPrompt = `${systemInstruction}\n\n${userPrompt}`;
    const bodyStr = tpl
      .replace(/\{\{apiKey\}\}/g, cfg.apiKey)
      .replace(/\{\{model\}\}/g, cfg.model)
      .replace(/\{\{prompt\}\}/g, JSON.stringify(combinedPrompt).slice(1, -1));
    const resp = await fetch(`/api/llm/proxy?url=${encodeURIComponent(cfg.customBaseUrl)}`, {
      method: cfg.raw.customHttpMethod || 'POST',
      headers,
      body: bodyStr
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data.error?.message || data.error || `自定义接口异常 (${resp.status})`);
    return extractByDotPath(data, cfg.raw.customHttpResponsePath || 'choices.0.message.content');
  }

  // Standard OpenAI-compatible providers (openai, deepseek, qwen, zhipu, grok, agnes, custom/openai)
  let endpoint = PROVIDER_ENDPOINTS[cfg.provider] || '';
  if (cfg.customBaseUrl) {
    const cleanBase = cfg.customBaseUrl.replace(/\/+$/, '');
    endpoint = cleanBase.endsWith('/chat/completions') ? cleanBase : `${cleanBase}/chat/completions`;
  } else if (cfg.provider === 'custom') {
    throw new Error('自定义端点协议尚未配置 Base URL');
  }

  const messages = [
    { role: 'system', content: systemInstruction },
    { role: 'user', content: userPrompt }
  ];

  for (const tryJsonFormat of (jsonMode ? [true, false] : [false])) {
    const payload = {
      model: cfg.model || 'gpt-4o-mini',
      messages,
      temperature: 0.2,
      ...(tryJsonFormat ? { response_format: { type: 'json_object' } } : {})
    };
    const resp = await fetch(`/api/llm/proxy?url=${encodeURIComponent(endpoint)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${cfg.apiKey}`
      },
      body: JSON.stringify(payload)
    });
    if (resp.status === 400 && tryJsonFormat) continue;
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || data.error) {
      throw new Error(data.error?.message || data.error || `模型接口错误 (${resp.status})`);
    }
    const content = data.choices?.[0]?.message?.content || '';
    if (!content) throw new Error('模型未返回 choices 结果');
    return content;
  }
  throw new Error('模型接口调用失败');
}

export async function evaluateArticleEditorial({
  title,
  url,
  metaDescription,
  bodyText,
  citabilityScore,
  unverifiedClaimsCount = 0
}) {
  const questionsSpec = GOOGLE_10_QUESTIONS.map(
    q => `- "${q.id}"（${q.title}）：${q.short_desc}\n  评分标尺：${q.rubric}`
  ).join('\n');

  const fullLen = (bodyText || '').length;
  const maxChars = 48000;
  const trimmedBody = (bodyText || '').slice(0, maxChars);
  const truncNote = fullLen > maxChars ? `（原文共 ${fullLen} 字符，已截取前 ${maxChars} 字符）` : '';

  const systemPrompt = '你是一位严格客观的 Google 搜索实用内容质量评估员兼 GEO（AI 搜索引用）编辑审计专家。严禁因文章堆砌无出处统计数字而虚高给分；只输出合法 JSON 对象。';

  const userPrompt = `请审阅以下网页正文，对照 Google 10 个以人为本及 GEO 编辑维度逐题打分（每题 0~10 整数）。

【关键防误导审计铁律】
1. **严禁「统计数字多就加分」**：
   - 若文中出现百分比、金额、倍数或年份，但**没有明确标注可核查的权威机构、官方文档或具体实测环境/样本**，绝不允许因此在 q1/q2/q8 加分！
   - 相反，充斥「研究表明」「数据显示」「提升 300%」等无出处数字或疑似 AI 幻觉数据时，q8 必须严扣至 0~3 分，并将这些可疑断言列入 \`verification_items\`（待人工核验项）。
2. **严查低质 AI 水文红旗**（命中则 q1/q2/q4/q10 扣至 3 分以下）：
   - 空洞套话开场（「在当今数字化时代」「值得注意的是」「总而言之」「In today's fast-paced world」「delve into」）；
   - 漂亮小标题下全是两三句正确废话；缺少方案局限性与适用边界（Trade-offs）。
3. **重点奖励真正的编辑质量与可提取性**：
   - 各核心 H2/H3 首句直给定义或明确选型结论（Answer-First）；
   - 段落自包含、横向对比表格、清晰可执行步骤、透明可复现的一手实操细节。
4. **多语言审阅**：按原文母语读者视角评判质量，但输出的 JSON 诊断文案**统一使用简体中文**。

【待审阅文章】
- URL: ${url}
- 标题: ${title}
- Meta 描述: ${metaDescription || '（无）'}
- 程序预检：正文字符 ${fullLen}${truncNote}，GEO 段落结构提取分 ${citabilityScore ?? 0}/100，程序检出未标明出处的数字/断言 ${unverifiedClaimsCount} 处
- 正文内容：
"""
${trimmedBody}
"""

【10 个评估维度】
${questionsSpec}

请严格只输出以下合法 JSON 对象：
{
  "scores": [
    {"id": "q1", "score": 4, "reason": "一句话指出具体证据或缺失（40字以内）"},
    {"id": "q2", "score": 3, "reason": "..."},
    {"id": "q3", "score": 5, "reason": "..."},
    {"id": "q4", "score": 4, "reason": "..."},
    {"id": "q5", "score": 6, "reason": "..."},
    {"id": "q6", "score": 5, "reason": "..."},
    {"id": "q7", "score": 4, "reason": "..."},
    {"id": "q8", "score": 3, "reason": "..."},
    {"id": "q9", "score": 5, "reason": "..."},
    {"id": "q10", "score": 4, "reason": "..."}
  ],
  "ai_slop_risk": "高 / 中 / 低",
  "summary": "1~2 句话犀利指出该文在读者实用价值与 AI 引用提取上的核心瓶颈或亮点。",
  "quick_wins": [
    "5分钟结构快赢（指明具体章节如何改首句 Answer-First 或补适用边界，不涉及捏造数据）",
    "5分钟结构快赢 2"
  ],
  "evidence_needed": [
    "需人工补充的一手实测记录/真实截图/官方出处链接 1",
    "需人工补充的一手证据 2"
  ],
  "verification_items": [
    {
      "title": "文中具体哪处数字、事实断言或功能描述需要人工核实真伪/补齐来源",
      "detail": "说明为何存疑及核验建议（若无额外存疑项可返回空数组）"
    }
  ]
}`;

  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const rawText = await callPortalGlobalLlm(systemPrompt, userPrompt, { jsonMode: true });
      const parsed = extractJsonDict(rawText);
      return normalizeAiEvaluation(parsed);
    } catch (err) {
      lastErr = err;
      if (attempt === 0) await new Promise(r => setTimeout(r, 1200));
    }
  }
  throw lastErr || new Error('AI 编辑评分调用失败');
}

function normalizeAiEvaluation(data) {
  const scoreMap = {};
  if (Array.isArray(data?.scores)) {
    for (const item of data.scores) {
      if (item && item.id) scoreMap[String(item.id).trim()] = item;
    }
  }
  let totalScore = 0;
  const questionScores = GOOGLE_10_QUESTIONS.map(q => {
    const entry = scoreMap[q.id] || {};
    let s = Math.round(Number(entry.score));
    if (Number.isNaN(s)) s = 4;
    s = Math.max(0, Math.min(10, s));
    totalScore += s;
    return {
      id: q.id,
      title: q.title,
      score: s,
      status: classifyQuestionScore(s),
      reason: String(entry.reason || '已完成该维度评估').trim().slice(0, 180)
    };
  });

  const quickWins = Array.isArray(data?.quick_wins) ? data.quick_wins.map(x => String(x).trim()).filter(Boolean).slice(0, 4) : [];
  const evidenceNeeded = Array.isArray(data?.evidence_needed) ? data.evidence_needed.map(x => String(x).trim()).filter(Boolean).slice(0, 4) : [];
  const verificationItems = Array.isArray(data?.verification_items)
    ? data.verification_items
        .filter(x => x && x.title)
        .map(x => ({ title: String(x.title).trim(), detail: String(x.detail || '').trim() }))
        .slice(0, 4)
    : [];

  return {
    total_score: totalScore,
    light_status: classifyArticleScore(totalScore),
    question_scores: questionScores,
    ai_summary_obj: {
      summary: String(data?.summary || '').trim().slice(0, 450),
      ai_slop_risk: String(data?.ai_slop_risk || '').trim().slice(0, 30),
      quick_wins: quickWins,
      evidence_needed: evidenceNeeded,
      verification_items: verificationItems,
      suggestions: [...quickWins, ...evidenceNeeded]
    }
  };
}

export async function generateNativeRewritePlan({
  title,
  url,
  metaDescription,
  bodyText,
  questionScores,
  citabilityDetail
}) {
  const weakQs = [...(questionScores || [])]
    .sort((a, b) => (a.score ?? 5) - (b.score ?? 5))
    .slice(0, 5)
    .map(q => `- ${q.title}（${q.score}/10 分）：${q.reason}`)
    .join('\n');

  const wb = citabilityDetail?.weakest_block;
  const wbHint = wb?.heading ? `\n程序定位到可提取性最弱章节为：「${wb.heading}」（得分 ${wb.total_score}/100）。` : '';

  const systemPrompt = '你是一位顶尖的 SEO / GEO 双语主编，严格保持原文语种改写薄弱段落，严禁编造任何虚假统计数字，只输出合法 JSON 对象。';
  const userPrompt = `请帮编辑改写下面这篇文章最薄弱的章节，提升 Google 实用内容质量与 AI 直接引用率。

【硬性铁律】
1. **保持原文语种**：自动识别原文语言（如英文则 \`optimized_title\`、\`optimized_meta_description\`、\`before_excerpt\`、\`after_rewrite\`、\`markdown_content\` 必须 100% 用地道英文撰写；中文则用中文）。仅 \`problem_zh\` 与 \`title_zh\` 用简体中文向编辑解释原因。
2. **严禁捏造统计数字**：绝对禁止为了提分凭空编造百分比、金额或调查数据！需要人工填入真实实测参数或来源链接的位置，必须用 \`[TODO: 填入真实实测耗时/官方来源]\`（英文用 \`[TODO: insert verified metric / source link]\`）显式标出。

【当前诊断短板】
- URL: ${url}
- 标题: ${title}
- Meta 描述: ${metaDescription || '（无）'}
- 主要失分项：
${weakQs || '需强化章节首句 Answer-First 结论与横向对比结构'}${wbHint}

【原文内容】
"""
${String(bodyText || '').slice(0, 42000)}
"""

请严格输出以下合法 JSON 对象：
{
  "article_lang": "en / zh / ja 等",
  "optimized_title": "保持原文语种的克制精准标题",
  "optimized_meta_description": "保持原文语种的开门见山摘要描述",
  "section_rewrites": [
    {
      "section_heading": "原文对应 H2/H3 标题（或优化的问句式标题，保持原文语种）",
      "problem_zh": "简体中文说明原段落差在哪里",
      "before_excerpt": "原段落开头 1~2 句摘录",
      "after_rewrite": "保持原文语种的 Answer-First 改写段落（120~165英文词或220~300中文字），需人工核实的数据统一标 [TODO: ...]"
    }
  ],
  "comparison_or_faq_addon": {
    "title_zh": "简体中文说明建议补充的高价值表格或问答模块",
    "markdown_content": "保持原文语种的 Markdown 横向对比表或 Q&A 模块"
  }
}`;

  const rawText = await callPortalGlobalLlm(systemPrompt, userPrompt, { jsonMode: true });
  const data = extractJsonDict(rawText);
  return {
    article_lang: String(data?.article_lang || ''),
    optimized_title: String(data?.optimized_title || ''),
    optimized_meta_description: String(data?.optimized_meta_description || ''),
    section_rewrites: Array.isArray(data?.section_rewrites) ? data.section_rewrites : [],
    comparison_or_faq_addon: (data?.comparison_or_faq_addon && typeof data.comparison_or_faq_addon === 'object')
      ? data.comparison_or_faq_addon
      : {},
    generated_at: new Date().toISOString().replace('T', ' ').slice(0, 19)
  };
}

/**
 * ✂️ 内容精简诊断（Google 质量评估员视角 5 项结构化审计：只给判断和修改建议，不改写全文）
 */
export async function runContentPruningAudit({
  title,
  url,
  keyword,
  bodyText,
  outputLang = 'zh'
}) {
  const targetKw = String(keyword || title || '').trim();
  const langInstruction = outputLang === 'native'
    ? '所有诊断理由、缺失建议与大纲说明均使用与原文章相同的语言输出。'
    : '所有诊断理由、缺失建议与大纲备注统一使用简体中文输出（引用的原文开头句、原 FAQ 问题及原 H2/H3 标题保留原文语种）。';

  const systemPrompt = '你是一位经验丰富的 Google 搜索质量评估员（Search Quality Rater）与高级内容编辑。你擅长识别无信息增益的通用注水内容（commodity content）、反制凑数型 PAA/FAQ 与 SEO 尾部堆砌。硬性原则：绝对不要改写全文，只给精准判断与可执行的删减/补充建议；只输出合法 JSON 对象。';

  const userPrompt = `下面是我网站上一个页面的全部正文（包括页面底部的 FAQ）：
- 页面 URL：${url || '（本地文稿）'}
- 页面标题：${title || '（无标题）'}
- 这个页面要排的主要关键词是：【${targetKw}】

【正文与底部 FAQ 内容】
"""
${String(bodyText || '').slice(0, 48000)}
"""

请站在谷歌质量评估员的角度帮我检查，逐条输出以下 5 项判断（${langInstruction}）：
1. 页面里哪些段落是「网上到处都能找到的通用信息」（commodity content），没有任何独家经验、数据、案例或观点？逐段指出（引用原段落开头句并标出位置）；
2. 页面底部的 FAQ 里，哪些问题只是为了覆盖「People also ask」或 AI 提示词而凑的，和主体内容重复，或者对读者没有帮助？逐条给出裁决：delete（删除）、merge（合并进正文）或 keep（保留）；若页面无底部 FAQ，请返回空数组并在 verdict_summary 说明；
3. 主体内容回答完用户的需求以后，下面还有没有为 SEO 堆的长段落？如果有，明确指出从哪一段/哪一节开始可以删；
4. 列出这个页面目前缺少的、能体现「只有我们才写得出来」的内容（例如实测数据、真实案例、对比表、工具、作者经验），每条说明放在页面哪个位置；
5. 最后给一个精简后的页面大纲（H2 / H3），并标出建议删除（delete）、保留（keep）与建议新增独家模块（add）的部分。

不要改写全文，只给判断和修改建议。请严格输出以下合法 JSON 对象（不要输出任何 Markdown 解释文字）：
{
  "estimated_cut_percent": 30,
  "verdict_summary": "一句话总评该页面的冗余度与信息增益短板",
  "commodity_paragraphs": [
    {
      "location": "段落位置，如：引言第 1-2 段 / H2「xxx」第 1 段",
      "excerpt": "引用原段落开头 1 句话",
      "reason": "为什么属于网上到处都能找到的通用信息，没有独家价值"
    }
  ],
  "faq_verdicts": [
    {
      "question": "原 FAQ 问题文本",
      "verdict": "delete | merge | keep",
      "reason": "为什么建议删除、合并进正文或保留"
    }
  ],
  "seo_bloat_cutoff": {
    "has_bloat": true,
    "cutoff_point": "明确指出从哪一段或哪个 H2 开始可以删除（若无则写“未发现明显尾部堆砌”）",
    "estimated_words_saved": "如：约 600 词（若无则留空）",
    "reason": "为什么此截断点之后的内容属于回答完需求后的 SEO 硬堆"
  },
  "unique_content_gaps": [
    {
      "category": "实测数据 / 真实案例 / 对比表 / 工具 / 作者经验",
      "title": "具体建议补充的独家模块标题",
      "description": "为什么只有我们能写出来，以及具体放什么素材",
      "placement": "明确说明插在页面哪个位置"
    }
  ],
  "slim_outline": [
    {
      "level": "H2 | H3",
      "text": "章节标题",
      "action": "keep | delete | add",
      "note": "简短说明（如：首屏直给结论 / 科普废话删除 / 新增独家实测）"
    }
  ]
}`;

  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const rawText = await callPortalGlobalLlm(systemPrompt, userPrompt, { jsonMode: true });
      const data = extractJsonDict(rawText);
      return normalizePruningAudit(data, targetKw, outputLang);
    } catch (err) {
      lastErr = err;
      if (attempt === 0) await new Promise(r => setTimeout(r, 1200));
    }
  }
  throw lastErr || new Error('内容精简诊断调用失败');
}

export function normalizePruningAudit(data, keyword = '', outputLang = 'zh') {
  const cutPct = Math.max(0, Math.min(85, Math.round(Number(data?.estimated_cut_percent) || 0)));
  const commodities = Array.isArray(data?.commodity_paragraphs)
    ? data.commodity_paragraphs
        .filter(x => x && (x.location || x.excerpt || x.reason))
        .map(x => ({
          location: String(x.location || '正文段落').trim(),
          excerpt: String(x.excerpt || '').trim().slice(0, 220),
          reason: String(x.reason || '').trim().slice(0, 280)
        }))
        .slice(0, 12)
    : [];

  const faqs = Array.isArray(data?.faq_verdicts)
    ? data.faq_verdicts
        .filter(x => x && x.question)
        .map(x => {
          const rawV = String(x.verdict || '').toLowerCase().trim();
          const verdict = rawV.includes('del') || rawV.includes('删')
            ? 'delete'
            : rawV.includes('merg') || rawV.includes('合')
              ? 'merge'
              : 'keep';
          return {
            question: String(x.question).trim(),
            verdict,
            reason: String(x.reason || '').trim().slice(0, 260)
          };
        })
        .slice(0, 20)
    : [];

  const cutoffRaw = data?.seo_bloat_cutoff || {};
  const cutoff = {
    has_bloat: Boolean(cutoffRaw.has_bloat),
    cutoff_point: String(cutoffRaw.cutoff_point || (cutoffRaw.has_bloat ? '正文回答完核心需求后的尾部段落' : '未发现明显 SEO 尾部堆砌')).trim(),
    estimated_words_saved: String(cutoffRaw.estimated_words_saved || '').trim(),
    reason: String(cutoffRaw.reason || '').trim().slice(0, 320)
  };

  const uniqueGaps = Array.isArray(data?.unique_content_gaps)
    ? data.unique_content_gaps
        .filter(x => x && (x.title || x.description))
        .map(x => ({
          category: String(x.category || '独家经验').trim(),
          title: String(x.title || '').trim(),
          description: String(x.description || '').trim().slice(0, 300),
          placement: String(x.placement || '核心结论下方').trim()
        }))
        .slice(0, 8)
    : [];

  const slimOutline = Array.isArray(data?.slim_outline)
    ? data.slim_outline
        .filter(x => x && x.text)
        .map(x => {
          const lvl = String(x.level || 'H2').toUpperCase().includes('3') ? 'H3' : 'H2';
          const rawA = String(x.action || 'keep').toLowerCase().trim();
          const action = rawA.includes('del') || rawA.includes('删')
            ? 'delete'
            : rawA.includes('add') || rawA.includes('增') || rawA.includes('补')
              ? 'add'
              : 'keep';
          return {
            level: lvl,
            text: String(x.text).trim(),
            action,
            note: String(x.note || '').trim().slice(0, 120)
          };
        })
        .slice(0, 28)
    : [];

  return {
    keyword,
    output_lang: outputLang,
    generated_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
    estimated_cut_percent: cutPct,
    verdict_summary: String(data?.verdict_summary || '').trim().slice(0, 320),
    commodity_paragraphs: commodities,
    faq_verdicts: faqs,
    seo_bloat_cutoff: cutoff,
    unique_content_gaps: uniqueGaps,
    slim_outline: slimOutline
  };
}
