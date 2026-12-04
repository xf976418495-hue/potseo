/**
 * Prompt API Service - 多模态大模型 提示词反推与中英双语提升引擎
 * 共享系统全局 API 配置中心 (LocalStorage)
 */

export function getGlobalApiSettings(selectedProvider) {
  try {
    const rawGlobal = localStorage.getItem('seo_workspace_global_api_config');
    const rawWriter = localStorage.getItem('seo_writer_settings');
    const rawCopilot = localStorage.getItem('gsc_seo_copilot_settings');
    const rawMedia = localStorage.getItem('media_compressor_ai_settings');

    // 这些配置可能由不同子应用分别写入。不能用 `a || b` 只取第一份，
    // 否则第一份存在但没有当前服务商密钥时，会错误地判定为“未配置”。
    const sources = [rawCopilot, rawMedia, rawGlobal, rawWriter]
      .filter(Boolean)
      .map(raw => {
        try { return JSON.parse(raw); } catch { return {}; }
      });
    const merged = sources.reduce((result, source) => {
      const providers = Object.entries(source.providers || {}).reduce(
        (providerResult, [provider, config]) => {
          const meaningfulConfig = Object.fromEntries(
            Object.entries(config || {}).filter(([, value]) => value !== '' && value != null)
          );
          return {
            ...providerResult,
            [provider]: {
              ...(providerResult[provider] || {}),
              ...meaningfulConfig
            }
          };
        },
        { ...(result.providers || {}) }
      );

      return { ...result, ...source, providers };
    }, {});
    const providerType = selectedProvider || merged.apiType || merged.activeProvider || 'gemini';
    const config = merged.providers?.[providerType] || merged[providerType] || {};

    const apiKey = config.apiKey ? String(config.apiKey).trim().replace(/^Bearer\s+/i, '').trim() : '';
    const apiBaseUrl = config.apiBaseUrl || config.baseUrl || (providerType === 'zhipu' ? 'https://open.bigmodel.cn/api/paas/v4' : '');
    let modelName = config.modelName || (providerType === 'gemini' ? 'gemini-2.5-flash' : providerType === 'grok' ? 'grok-4.5' : providerType === 'zhipu' ? 'glm-4.6v-flash' : 'gpt-4o-mini');
    // 首页的文本模型仍用于写作；反推需要支持图像输入的视觉模型。
    if (providerType === 'zhipu' && /^glm-/i.test(modelName) && !/^glm-\d+(?:\.\d+)?v(?:-|$)/i.test(modelName)) {
      modelName = 'glm-4.6v-flash';
    }

    return {
      providerType,
      apiKey,
      apiBaseUrl,
      modelName,
      isConfigured: Boolean(apiKey && apiKey.length > 3),
      configurationError: apiKey && apiKey.length > 3 ? null : `尚未配置 ${providerType.toUpperCase()} API Key`
    };
  } catch (e) {
    return {
      providerType: 'gemini',
      apiKey: '',
      apiBaseUrl: '',
      modelName: 'gemini-2.5-flash',
      isConfigured: false,
      configurationError: 'API 配置读取失败'
    };
  }
}

export function saveGlobalApiSettings(settings) {
  try {
    const { providerType, apiKey, apiBaseUrl, modelName } = settings;
    
    const rawWriter = localStorage.getItem('seo_writer_settings');
    let current = {};
    try { current = JSON.parse(rawWriter || '{}'); } catch { current = {}; }
    
    if (!current.providers) current.providers = {};
    current.apiType = providerType;
    if (!current.providers[providerType]) current.providers[providerType] = {};
    
    current.providers[providerType].apiKey = apiKey ? apiKey.trim() : '';
    current.providers[providerType].apiBaseUrl = apiBaseUrl ? apiBaseUrl.trim() : '';
    current.providers[providerType].modelName = modelName ? modelName.trim() : '';

    const serialized = JSON.stringify(current);
    localStorage.setItem('seo_writer_settings', serialized);
    localStorage.setItem('seo_workspace_global_api_config', serialized);
    localStorage.setItem('media_compressor_ai_settings', serialized);
    return true;
  } catch (e) {
    console.error('Failed saving API settings:', e);
    return false;
  }
}

export const TARGET_ENGINES = {
  // 通用与热门图片 AI 引擎
  universal: { id: 'universal', name: '✨ 全通用标准 Prompt (通用任意模型)', type: 'image' },
  gpt_image: { id: 'gpt_image', name: 'GPT Image (DALL-E 3 / GPT-4o)', type: 'image' },
  google_nano: { id: 'google_nano', name: 'Google Nano / Imagen 3', type: 'image' },
  midjourney: { id: 'midjourney', name: 'Midjourney v6', type: 'image' },
  sd: { id: 'sd', name: 'Stable Diffusion XL / SD3', type: 'image' },
  flux: { id: 'flux', name: 'Flux.1 Pro / Schnell', type: 'image' },
  // 视频 AI 引擎
  seedance_2_5: { id: 'seedance_2_5', name: 'Seedance 2.5', type: 'video' },
  wan_3_0: { id: 'wan_3_0', name: 'Wan 3.0 (万相 3.0)', type: 'video' },
  kling_3_0: { id: 'kling_3_0', name: 'Kling 3.0 (可灵 3.0)', type: 'video' },
  veo_3_1: { id: 'veo_3_1', name: 'Google Veo 3.1', type: 'video' },
  sora_2: { id: 'sora_2', name: 'OpenAI Sora 2', type: 'video' },
  runway_gen3: { id: 'runway_gen3', name: 'Runway Gen-3 Alpha', type: 'video' }
};

/**
 * 反推图像或视频的关键提示词 (生成 100% 纯净通用 Prompt)
 */
export async function extractPromptFromMedia(item, options = {}) {
  const apiSettings = getGlobalApiSettings();
  const targetModelKey = options.targetModelPreference || (item.type === 'video' ? 'wan_3_0' : 'universal');
  const customName = options.customEngineName ? options.customEngineName.trim() : null;

  const engineMeta = TARGET_ENGINES[targetModelKey] || {
    id: targetModelKey,
    name: customName || targetModelKey || '通用 AI 引擎',
    type: item.type
  };

  const systemPrompt = `You are an expert multimodal visual prompt writer.

Silently inspect the overview contact sheet and every individually labeled frame in chronological order. Produce ONE complete, directly usable generation prompt, not multiple versions and not a storyboard.

CONTENT RULES:
- Preserve the dominant subjects, their relationship, the main conflict/action, narrative turning point, and every distinctive visible physical interaction.
- Describe visible actions literally and precisely. Never replace fighting, restraining, teasing, touching, kissing, licking, grabbing, kicking, or other concrete acts with vague phrases such as "dynamic interaction".
- Include appearance, clothing, body position, indispensable props, environment, camera/framing, lighting, movement, mood, and visual style only when supported by the frames.
- Follow the supplied timestamps internally so later events are not described as earlier events, but do not output a storyboard or per-frame evidence table.
- Do not infer unsupported events. Do not add model names, branding, analysis commentary, or meta-instructions to the prompt.
- The English and Chinese prompts must describe the same complete scene and action progression. Favor concrete visual facts over decorative quality buzzwords.

OUTPUT ONLY valid raw JSON matching this schema:
{
  "fullPromptEn": "One comprehensive English generation prompt containing all decisive visible content and chronological action progression.",
  "fullPromptZh": "一份完整中文生成提示词，包含所有决定性画面要素和按时间发生的动作进程。",
  "keyElementsEn": ["Concrete subject/action/interaction checklist item"],
  "keyElementsZh": ["具体主体、动作或互动核对项"],
  "enhancementSuggestionsEn": [
    "Volumetric & Lighting: Add 'cinematic golden hour lighting, ray tracing, soft reflections'",
    "Lens & Camera: Add '85mm portrait macro lens, shallow depth of field, f/1.4 aperture'"
  ],
  "enhancementSuggestionsZh": [
    "光影与画质优化: 建议增加 'cinematic golden hour lighting, ray tracing' 体积漫射光影",
    "镜头与视角建议: 推荐使用 '85mm portrait macro lens' 景深特写镜头"
  ],
  "negativePrompt": "blurry, low quality, distorted face, extra limbs, bad anatomy, cropped, watermark, text, signature, low resolution, ugly"
}`;

  const mediaTypeDesc = item.type === 'video' ? 'Chronological Video Key Frames' : 'Image';
  const userPrompt = `TASK:
Target Context: ${engineMeta.name}
Media Type: ${mediaTypeDesc} (${item.filename || 'Uploaded File'})

Inspect every attached frame and return ONE complete generation prompt. Do not return a concise version, storyboard, or frame-evidence table.`;

  let jsonResult = null;
  let isApiSuccess = false;
  let apiErrorMessage = null;

  const videoFrames = item.type === 'video' && Array.isArray(item.frameDataUrls)
    ? item.frameDataUrls.map((dataUrl, index) => {
        const timestamp = Number(item.frameTimestamps?.[index]);
        const sourceIndex = Number.isInteger(item.frameIndexes?.[index]) ? item.frameIndexes[index] : index;
        return {
          dataUrl,
          timestamp,
          sourceIndex,
          label: Number.isFinite(timestamp)
            ? `[VIDEO FRAME ${index + 1} | source frame ${sourceIndex + 1} | original timestamp ${timestamp.toFixed(1)}s]`
            : `[VIDEO FRAME ${index + 1} | source frame ${sourceIndex + 1}]`
        };
      }).filter(frame => frame.dataUrl)
    : [];
  const withOverview = frames => {
    const media = [];
    if (typeof item.dataUrl === 'string' && item.dataUrl.startsWith('data:image')) {
      media.push({
        dataUrl: item.dataUrl,
        label: `[OVERVIEW CONTACT SHEET | ${item.overviewFrameCount || 'multiple'} deduplicated timeline samples | timestamp labels are drawn on tiles]`
      });
    }
    return [...media, ...frames];
  };

  if (!apiSettings.isConfigured) {
    throw new Error(`${apiSettings.configurationError || 'AI API 尚未配置'}。请在右上角“全局 AI API 配置”中填写并保存后重试。`);
  }

  if (!item.dataUrl && videoFrames.length === 0) {
    throw new Error('没有可发送给视觉模型的图片或视频关键帧，请重新上传文件。');
  }

  if (apiSettings.isConfigured && (item.dataUrl || videoFrames.length > 0)) {
    try {
      if (videoFrames.length > 0) {
        // 自动精选最多 20 帧时优先单次分析，省去多轮网络请求和最终汇总。
        if (videoFrames.length <= 20) {
          try {
            jsonResult = await callMultimodalLlm(systemPrompt, `${userPrompt}

All ${videoFrames.length} individually labeled frames are chronological. An overview contact sheet is supplied first to reveal brief actions between selected frames. Preserve briefly appearing decisive actions and props. Return only one complete prompt.`, withOverview(videoFrames), apiSettings);
          } catch (singleRequestError) {
            // 12 帧以内失败通常不是体积问题，直接交给外层错误处理。
            if (videoFrames.length <= 12) throw singleRequestError;
            apiErrorMessage = `单次分析失败，已自动降级分批: ${singleRequestError.message}`;
          }
        }

        if (!jsonResult) {
          const batchSize = 12;
          const batches = [];
          for (let start = 0; start < videoFrames.length; start += batchSize) {
            batches.push(videoFrames.slice(start, start + batchSize));
          }

          // 降级分批时并行执行，耗时接近最慢的单个批次，而不是所有批次相加。
          const settledBatches = await Promise.allSettled(batches.map((batch, index) => {
            const batchPrompt = `${userPrompt}

This is chronological frame batch ${index + 1} of ${batches.length}. Extract all concrete visible facts needed for the one final complete prompt. Keep events in timestamp order and preserve brief decisive actions.`;
            return callMultimodalLlm(systemPrompt, batchPrompt, withOverview(batch), apiSettings);
          }));

          const batchResults = settledBatches
            .filter(result => result.status === 'fulfilled')
            .map(result => result.value);
          const batchErrors = settledBatches
            .map((result, index) => result.status === 'rejected' ? `批次 ${index + 1}: ${result.reason?.message || '失败'}` : null)
            .filter(Boolean);

          if (batchResults.length === 0) {
            throw new Error(batchErrors.join('; ') || '全部视频帧分析批次均失败');
          }

          if (batchResults.length === 1) {
            jsonResult = batchResults[0];
          } else {
            const synthesisPrompt = `Combine the following chronological video-batch analyses into ONE complete generation prompt using the required schema.
Preserve the union of all concrete people, actions, physical interactions, environments, and briefly appearing decisive details. Keep their chronological progression. Do not output a storyboard.

Batch analyses:
${JSON.stringify(batchResults)}`;
            try {
              jsonResult = await callMultimodalLlm(systemPrompt, synthesisPrompt, null, apiSettings);
            } catch (synthesisError) {
              console.warn('[Prompt Extractor] Final synthesis failed; preserving batch details locally:', synthesisError.message);
              jsonResult = mergeBatchResults(batchResults);
            }
          }

          if (batchErrors.length > 0) {
            apiErrorMessage = [apiErrorMessage, ...batchErrors].filter(Boolean).join('; ');
          }
        }
      } else {
        jsonResult = await callMultimodalLlm(systemPrompt, userPrompt, item.dataUrl, apiSettings);
      }
      isApiSuccess = true;
    } catch (err) {
      console.warn('[Prompt Extractor] Multimodal API call failed:', err.message);
      apiErrorMessage = err.message;
    }
  }

  if (!jsonResult) {
    // 固定模板并没有分析用户画面，不能把它作为成功结果展示。
    // 保留明确错误，让用户修正 API/模型/网络后重试。
    throw new Error(`AI 视觉分析失败：${apiErrorMessage || '模型没有返回可用结果'}`);
  }

  const sanitizeText = (str, fallback = '') => (str || fallback)
    .replace(/,?\s*optimized for\s+[^,.]*/gi, '')
    .replace(/,?\s*created for\s+[^,.]*/gi, '')
    .replace(/，?\s*专为\s*[^，。]*\s*优化。?/gi, '。')
    .replace(/，?\s*适合\s*[^，。]*\s*生成。?/gi, '。')
    .trim();

  const fullEn = sanitizeText(
    jsonResult.fullPromptEn || jsonResult.fullDeconstructionEn || jsonResult.positivePromptEn,
    'A complete visual scene description with concrete subjects, actions, environment, camera, and lighting.'
  );
  const fullZh = sanitizeText(
    jsonResult.fullPromptZh || jsonResult.fullDeconstructionZh || jsonResult.positivePromptZh,
    '完整描述画面主体、具体动作、环境、镜头与光影。'
  );
  const keyElementsEn = Array.isArray(jsonResult.keyElementsEn) ? jsonResult.keyElementsEn.map(item => sanitizeText(item)).filter(Boolean) : [];
  const keyElementsZh = Array.isArray(jsonResult.keyElementsZh) ? jsonResult.keyElementsZh.map(item => sanitizeText(item)).filter(Boolean) : [];

  let sugEn = Array.isArray(jsonResult.enhancementSuggestionsEn) && jsonResult.enhancementSuggestionsEn.length > 0
    ? jsonResult.enhancementSuggestionsEn
    : (Array.isArray(jsonResult.enhancementSuggestions) ? jsonResult.enhancementSuggestions : []);

  let sugZh = Array.isArray(jsonResult.enhancementSuggestionsZh) && jsonResult.enhancementSuggestionsZh.length > 0
    ? jsonResult.enhancementSuggestionsZh
    : (Array.isArray(jsonResult.enhancementSuggestions) ? jsonResult.enhancementSuggestions : []);

  if (sugEn.length === 0) {
    sugEn = [
      `Lighting & Details: Add 'cinematic volumetric rays, ray tracing reflections, 8k resolution'`,
      `Camera & Angle: Recommend 'low angle medium shot, 85mm portrait lens, f/1.8 aperture'`,
      `Style Expansion: Add 'ultra-detailed textures, shallow depth of field, bokeh'`
    ];
  }

  if (sugZh.length === 0) {
    sugZh = [
      `💡 光影与渲染: 建议增加 'cinematic volumetric rays, ray tracing' 体积光与漫射`,
      `📹 镜头与视角: 推荐使用 '85mm portrait lens, f/1.8 aperture' 中景人像虚化`,
      `🎨 画风修饰: 可叠加 'ultra-detailed textures, shallow depth of field' 丰富微观材质`
    ];
  }

  return {
    targetEngineName: engineMeta.name,
    positivePromptEn: fullEn,
    positivePromptZh: fullZh,
    corePromptEn: fullEn,
    corePromptZh: fullZh,
    fullDeconstructionEn: fullEn,
    fullDeconstructionZh: fullZh,
    keyElementsEn,
    keyElementsZh,
    frameEvidence: [],
    storyboard: [],
    enhancementSuggestionsEn: sugEn,
    enhancementSuggestionsZh: sugZh,
    negativePrompt: jsonResult.negativePrompt || 'blurry, low quality, distorted face, bad anatomy, watermark, text, out of frame, extra limbs',
    isApiSuccess,
    apiErrorMessage,
    modelUsed: `${apiSettings.providerType.toUpperCase()} (${apiSettings.modelName})`
  };
}

async function callMultimodalLlm(systemPrompt, userPrompt, imageBase64, settings) {
  const { providerType, apiKey, apiBaseUrl, modelName } = settings;
  const isGlm4vFlash = /^glm-4v-flash$/i.test((modelName || '').trim());
  const maxOutputTokens = isGlm4vFlash ? 1024 : 4096;
  if (isGlm4vFlash) {
    // 旧版免费视觉模型输出上限为 1024；精简辅助字段以保证 JSON 完整。
    systemPrompt += '\n\nOUTPUT BUDGET: You have at most 1024 output tokens. Return compact valid JSON. Prioritize fullPromptEn (at most 100 English words) and fullPromptZh (at most 160 Chinese characters), preserving decisive visible facts. Use at most 3 short key elements per language. Set both enhancementSuggestions arrays to [] and keep negativePrompt to at most 8 terms. Do not repeat descriptions in extra fields. Close all JSON strings, arrays and braces.';
  }
  let targetUrl = '';
  let headers = { 'Content-Type': 'application/json' };
  let payload = {};

  const images = (Array.isArray(imageBase64) ? imageBase64 : [imageBase64])
    .map((image, index) => {
      const dataUrl = typeof image === 'string' ? image : image?.dataUrl;
      const timestamp = typeof image === 'object' ? Number(image?.timestamp) : NaN;
      const explicitLabel = typeof image === 'object' ? image?.label : null;
      const sourceIndex = typeof image === 'object' && Number.isInteger(image?.sourceIndex)
        ? image.sourceIndex
        : index;
      return {
        dataUrl,
        label: explicitLabel || (Number.isFinite(timestamp)
          ? `[VIDEO FRAME ${index + 1} | source frame ${sourceIndex + 1} | original timestamp ${timestamp.toFixed(1)}s]`
          : `[IMAGE ${index + 1}]`)
      };
    })
    .filter(image => typeof image.dataUrl === 'string' && image.dataUrl.startsWith('data:image'));

  if (providerType === 'gemini') {
    const cleanModel = modelName || 'gemini-2.5-flash';
    targetUrl = `https://generativelanguage.googleapis.com/v1beta/models/${cleanModel}:generateContent?key=${apiKey}`;
    if (apiBaseUrl) {
      targetUrl = `${apiBaseUrl.replace(/\/$/, '')}/models/${cleanModel}:generateContent?key=${apiKey}`;
    }

    const parts = [{ text: `${systemPrompt}\n\n${userPrompt}` }];

    images.forEach((image) => {
      parts.push({ text: `\n${image.label}\n` });
      const mimeMatch = image.dataUrl.match(/^data:(image\/[a-zA-Z]+);base64,(.+)$/);
      const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
      const base64Data = mimeMatch ? mimeMatch[2] : image.dataUrl.split(',')[1] || image.dataUrl;
      parts.push({
        inline_data: { mime_type: mimeType, data: base64Data }
      });
    });

    payload = {
      contents: [{ parts }],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.7,
        maxOutputTokens: 4096
      }
    };
  } else {
    let cleanBase = apiBaseUrl ? apiBaseUrl.trim().replace(/\/+$/, '') : (providerType === 'zhipu' ? 'https://open.bigmodel.cn/api/paas/v4' : providerType === 'grok' ? 'https://api.x.ai/v1' : 'https://api.openai.com/v1');
    if (!/\/v\d+$/.test(cleanBase) && !cleanBase.endsWith('/chat/completions')) {
      cleanBase += '/v1';
    }
    targetUrl = cleanBase.endsWith('/chat/completions') ? cleanBase : `${cleanBase}/chat/completions`;
    if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;

    const userMessageContent = [];
    userMessageContent.push({ type: 'text', text: userPrompt });

    images.forEach((image) => {
      userMessageContent.push({ type: 'text', text: `\n${image.label}\n` });
      userMessageContent.push({
        type: 'image_url',
        image_url: { url: image.dataUrl }
      });
    });

    payload = {
      model: modelName || (providerType === 'grok' ? 'grok-4.5' : 'gpt-4o-mini'),
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessageContent }
      ],
      temperature: 0.7,
      max_tokens: maxOutputTokens
    };
  }

  const proxyUrl = `/api/llm/proxy?url=${encodeURIComponent(targetUrl)}`;
  const res = await fetch(proxyUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const errText = await res.text();
    let apiMessage = errText;
    try {
      const parsedError = JSON.parse(errText);
      apiMessage = parsedError?.error?.message || parsedError?.error || parsedError?.message || errText;
    } catch {
      // 保留非 JSON 错误正文。
    }
    const hint = res.status === 401
      ? `；${providerType.toUpperCase()} 鉴权失败，请在首页确认该服务商的 API Key 和接口地址是否匹配，并重新保存。`
      : '';
    throw new Error(`HTTP ${res.status}: ${String(apiMessage).split(apiKey).join('[REDACTED]').slice(0, 500)}${hint}`);
  }

  const resData = await res.json();
  let rawText = '';

  if (providerType === 'gemini') {
    const candidate = resData.candidates?.[0];
    rawText = candidate?.content?.parts?.map(part => part.text || '').join('') || '';
    if (!rawText && candidate?.finishReason) {
      throw new Error(`Gemini 未返回完整内容（finishReason: ${candidate.finishReason}）`);
    }
  } else {
    const content = resData.choices?.[0]?.message?.content;
    rawText = Array.isArray(content)
      ? content.map(part => part?.text || part?.content || '').join('')
      : (content || '');
  }

  rawText = rawText.replace(/^```json/im, '').replace(/^```/im, '').replace(/```$/im, '').trim();
  const match = rawText.match(/\{[\s\S]*\}/);
  if (match) rawText = match[0];

  if (!rawText) throw new Error('模型返回了空内容，请确认所选模型支持图片/视频视觉理解。');

  try {
    return JSON.parse(rawText);
  } catch (error) {
    const looksTruncated = rawText.startsWith('{') && !rawText.trimEnd().endsWith('}');
    throw new Error(looksTruncated
      ? '模型输出在 JSON 完成前被截断，请减少关键帧后重试。'
      : `模型返回格式不是有效 JSON：${error.message}`);
  }
}

function mergeBatchResults(results) {
  const unique = (values) => [...new Set(values.filter(Boolean))];
  const negativeTerms = unique(results
    .flatMap(result => String(result.negativePrompt || '').split(','))
    .map(term => term.trim()));

  return {
    fullPromptEn: unique(results.map(result => result.fullPromptEn || result.fullDeconstructionEn || result.positivePromptEn)).join('; '),
    fullPromptZh: unique(results.map(result => result.fullPromptZh || result.fullDeconstructionZh || result.positivePromptZh)).join('；'),
    keyElementsEn: unique(results.flatMap(result => result.keyElementsEn || [])),
    keyElementsZh: unique(results.flatMap(result => result.keyElementsZh || [])),
    enhancementSuggestionsEn: unique(results.flatMap(result => result.enhancementSuggestionsEn || result.enhancementSuggestions || [])),
    enhancementSuggestionsZh: unique(results.flatMap(result => result.enhancementSuggestionsZh || result.enhancementSuggestions || [])),
    negativePrompt: negativeTerms.join(', ')
  };
}
