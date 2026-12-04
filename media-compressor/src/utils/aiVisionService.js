/**
 * AI Vision Recognition Service for Media Compressor
 * Uses multi-modal LLM APIs (Gemini, OpenAI, Custom) via the backend /api/llm/proxy endpoint
 * to automatically analyze image/video frames and generate SEO keywords.
 */

export async function recognizeMediaKeyword(fileOrDataUrl) {
  const isVideoInput = Boolean(
    fileOrDataUrl &&
    fileOrDataUrl.type &&
    fileOrDataUrl.type.startsWith('video/')
  );

  // 1. Convert File/Blob to Base64 Data URL if needed
  let dataUrl = '';
  if (typeof fileOrDataUrl === 'string') {
    dataUrl = fileOrDataUrl;
  } else if (fileOrDataUrl instanceof Blob || fileOrDataUrl instanceof File) {
    dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(fileOrDataUrl);
    });
  }

  // If input is video, draw first frame to canvas to get image DataURL
  if (isVideoInput) {
    dataUrl = await extractFirstFrameDataUrl(fileOrDataUrl);
  }

  // Keep the existing lightweight video-frame path unchanged. Images retain
  // substantially more detail so the vision model can produce a useful name.
  dataUrl = isVideoInput
    ? await downscaleImageForVision(dataUrl, 256, 0.4)
    : await downscaleImageForVision(dataUrl, 1024, 0.85);

  // 2. Retrieve existing LLM configuration from localStorage (shared with SEO Writer / Copilot)
  let settings = null;
  try {
    const rawWriter = localStorage.getItem('seo_writer_settings');
    const rawCopilot = localStorage.getItem('gsc_seo_copilot_settings');
    const rawMedia = localStorage.getItem('media_compressor_ai_settings');
    settings = JSON.parse(rawMedia || rawWriter || rawCopilot || '{}');
  } catch (e) {
    settings = {};
  }

  const providerType = settings.apiType || 'gemini';
  const config = settings.providers?.[providerType] || {};

  // If no custom API key set in localStorage, fallback to backend proxy defaults or Gemini
  const apiKey = config.apiKey ? String(config.apiKey).trim().replace(/^Bearer\s+/i, '').trim() : '';
  const apiBaseUrl = config.apiBaseUrl || '';
  const modelName = config.modelName || (providerType === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini');

  const imageSystemPrompt = `You are a precise image-understanding and SEO filename assistant.
Inspect the entire image carefully and output ONE specific, content-based English filename slug using 3-6 words.
Prioritize the most visually distinctive facts in this order: recognizable subject or object, action or pose, setting, and one important visual attribute such as color, clothing, material, or art style.
Use a person's, character's, product's, brand's, or landmark's proper name only when it is clearly recognizable from visible evidence. Otherwise use an accurate descriptive name and never guess an identity.

Examples:
- A woman in medieval armor holding a sword: armored-woman-holding-sword
- A black cat sitting beside a laptop: black-cat-beside-laptop
- Red running shoes photographed on a white background: red-running-shoes-white-background
- A fantasy castle above clouds at sunset: fantasy-castle-clouds-sunset

STRICT RULES:
1. Output only one lowercase English slug containing letters, numbers, and single hyphens.
2. Use 3-6 meaningful words. Do not output a sentence, explanation, quotes, or Markdown.
3. Avoid vague names such as image, photo, picture, media, preview, object, artwork, or wallpaper when a visible subject can be described.
4. Describe only visible content; do not invent names or hidden context.
5. If the subject is genuinely unclear, name the dominant visible colors, composition, and style as specifically as possible.`;

  const videoSystemPrompt = `You are a professional SEO expert and AI vision tagging system.
Analyze the image/video frame, identify the main subject/topic, and output ONLY ONE lowercase English hyphenated SEO slug keyword (2-3 words).
Examples:
- Shoes / running: running-shoes
- Meeting room: office-meeting
- Software UI: software-interface
- Flower: fresh-flowers

STRICT RULES:
1. ONLY output English lowercase letters and hyphens (a-z, 0-9, -).
2. DO NOT output Chinese characters, spaces, punctuation, quote marks, or explanations.
3. If unable to recognize, output: media-preview`;

  const systemPrompt = isVideoInput ? videoSystemPrompt : imageSystemPrompt;
  const userPrompt = isVideoInput
    ? `Extract 1 lowercase English hyphenated SEO keyword slug (e.g. running-shoes):`
    : `Create the most accurate, specific filename slug for the visible image content:`;

  const postVisionRequest = async (targetUrl, headers, payload) => {
    let lastError;
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 40000);
      try {
        const response = await fetch(`/api/llm/proxy?url=${encodeURIComponent(targetUrl)}`, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
          signal: controller.signal
        });
        if (response.ok || (response.status < 500 && response.status !== 429)) return response;
        lastError = new Error(`AI service returned HTTP ${response.status}`);
      } catch (err) {
        lastError = err.name === 'AbortError'
          ? new Error('AI request timed out after 40 seconds')
          : err;
      } finally {
        clearTimeout(timeoutId);
      }
      if (attempt === 1) await new Promise(resolve => setTimeout(resolve, 1200));
    }
    throw lastError || new Error('AI request failed');
  };

  try {
    // A. Gemini Vision Multi-modal Request
    if (providerType === 'gemini' || !apiKey) {
      let targetUrl = `https://generativelanguage.googleapis.com/v1beta/models/${modelName || 'gemini-2.5-flash'}:generateContent`;
      if (apiKey) targetUrl += `?key=${apiKey}`;
      if (apiBaseUrl) {
        targetUrl = `${apiBaseUrl.replace(/\/$/, '')}/models/${modelName || 'gemini-2.5-flash'}:generateContent`;
        if (apiKey) targetUrl += `?key=${apiKey}`;
      }

      // Extract raw base64 data & mime type
      const mimeMatch = dataUrl.match(/^data:(image\/[a-zA-Z]+);base64,(.+)$/);
      let mimeType = 'image/jpeg';
      let base64Data = '';
      if (mimeMatch) {
        mimeType = mimeMatch[1];
        base64Data = mimeMatch[2];
      } else {
        base64Data = dataUrl.split(',')[1] || dataUrl;
      }

      const payload = {
        contents: [{
          parts: [
            { text: `${systemPrompt}\n\n${userPrompt}` },
            {
              inline_data: {
                mime_type: mimeType,
                data: base64Data
              }
            }
          ]
        }],
        generationConfig: {
          maxOutputTokens: 25
        }
      };

      const response = await postVisionRequest(targetUrl, { 'Content-Type': 'application/json' }, payload);

      if (!response.ok) {
        throw new Error(`AI 服务返回 HTTP ${response.status}`);
      }

      const resData = await response.json();

      // Check if blocked by Gemini Safety Filter
      if (resData.candidates?.[0]?.finishReason === 'SAFETY') {
        console.warn('AI Vision request filtered by safety policy');
        return 'media-preview';
      }

      const text = resData.candidates?.[0]?.content?.parts?.[0]?.text || '';
      return cleanAiKeyword(text);
    } 
    // B. OpenAI Compatible Vision Request
    else {
      let targetUrl = apiBaseUrl ? `${apiBaseUrl.replace(/\/$/, '')}/chat/completions` : 'https://api.openai.com/v1/chat/completions';
      
      const payload = {
        model: modelName,
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: [
              { type: 'text', text: userPrompt },
              {
                type: 'image_url',
                image_url: { url: dataUrl }
              }
            ]
          }
        ],
        temperature: 0.3,
        max_tokens: 25
      };

      const headers = {
        'Content-Type': 'application/json'
      };
      if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;

      const response = await postVisionRequest(targetUrl, headers, payload);

      if (!response.ok) {
        throw new Error(`AI 服务返回 HTTP ${response.status}`);
      }

      const resData = await response.json();
      const text = resData.choices?.[0]?.message?.content || '';
      return cleanAiKeyword(text);
    }
  } catch (err) {
    if (err.name === 'AbortError') {
      console.warn('AI Vision request timed out (10s)');
      throw new Error('AI 请求网络超时（请检查 API 配置或网络代理）');
    }
    console.warn('AI Vision Recognition failed:', err);
    throw err;
  }
}

function cleanAiKeyword(text) {
  let clean = text.trim()
    .toLowerCase()
    .replace(/^```[a-z]*/i, '')
    .replace(/```$/i, '')
    .replace(/['"`]/g, '')
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9\-]+/g, '')
    .replace(/^-+|-+$/g, '');
  return clean || 'media-preview';
}

/**
 * Lightweight Canvas downscaling for Vision API
 */
function downscaleImageForVision(dataUrl, maxDim = 512, quality = 0.65) {
  if (!dataUrl) return Promise.resolve('');
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      let width = img.width;
      let height = img.height;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'medium';
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function extractFirstFrameDataUrl(videoBlob) {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    const objectUrl = URL.createObjectURL(videoBlob);
    video.src = objectUrl;
    video.muted = true;
    video.playsInline = true;

    video.onloadeddata = () => {
      video.currentTime = 0.5;
    };

    video.onseeked = () => {
      const maxDim = 256;
      let width = video.videoWidth || 640;
      let height = video.videoHeight || 360;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.4);
      URL.revokeObjectURL(objectUrl);
      video.remove();
      resolve(dataUrl);
    };

    video.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      video.remove();
      resolve('');
    };
  });
}
