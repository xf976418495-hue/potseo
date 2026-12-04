import crypto from 'crypto';
import { upstreamRequest, readIncomingMessage } from './proxy-http.js';

const OPENAI_RESPONSES_URL = 'https://api.openai.com/v1/responses';
const OPENAI_MODELS_URL = 'https://api.openai.com/v1/models';

export const DEFAULT_CHATGPT_MODELS = [
  { id: 'gpt-5.4', label: 'GPT-5.4', object: 'model', owned_by: 'openai-chatgpt-plan' },
  { id: 'gpt-5.2', label: 'GPT-5.2', object: 'model', owned_by: 'openai-chatgpt-plan' },
  { id: 'gpt-5.1', label: 'GPT-5.1', object: 'model', owned_by: 'openai-chatgpt-plan' },
  { id: 'gpt-5', label: 'GPT-5', object: 'model', owned_by: 'openai-chatgpt-plan' },
  { id: 'gpt-5-mini', label: 'GPT-5 Mini', object: 'model', owned_by: 'openai-chatgpt-plan' },
  { id: 'o4-mini', label: 'o4-mini', object: 'model', owned_by: 'openai-chatgpt-plan' },
  { id: 'o3', label: 'o3', object: 'model', owned_by: 'openai-chatgpt-plan' },
  { id: 'gpt-4.1', label: 'GPT-4.1', object: 'model', owned_by: 'openai-chatgpt-plan' },
  { id: 'gpt-4o', label: 'GPT-4o', object: 'model', owned_by: 'openai-chatgpt-plan' },
  { id: 'gpt-4o-mini', label: 'GPT-4o Mini', object: 'model', owned_by: 'openai-chatgpt-plan' }
];

/**
 * 实时从 OpenAI 拉取当前 ChatGPT 账号可用的模型目录
 * 同时兼容 Sign in with ChatGPT 的 { models: [{ slug, display_name, visibility }] }
 * 以及标准 OpenAI 的 { data: [{ id }] } 格式
 */
export async function fetchAvailableModels({ accessToken, proxyUrl }) {
  const upstreamRes = await upstreamRequest(OPENAI_MODELS_URL, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json'
    },
    proxyUrl,
    timeoutMs: 20000
  });

  const statusCode = upstreamRes.statusCode || 502;
  const rawText = await readIncomingMessage(upstreamRes);
  if (statusCode < 200 || statusCode >= 300) {
    throw new Error(`拉取模型列表失败 [HTTP ${statusCode}]: ${rawText.slice(0, 200)}`);
  }

  const parsed = JSON.parse(rawText);
  const result = [];
  const seen = new Set();

  if (Array.isArray(parsed?.models)) {
    for (const item of parsed.models) {
      if (!item) continue;
      if (item.visibility && item.visibility !== 'list') continue;
      const slug = String(item.slug || item.id || '').trim();
      if (!slug || seen.has(slug)) continue;
      seen.add(slug);
      const displayName = String(item.display_name || item.title || slug).trim();
      result.push({
        id: slug,
        label: displayName !== slug ? `${displayName} (${slug})` : slug,
        object: 'model',
        owned_by: 'openai-chatgpt-plan'
      });
    }
  } else if (Array.isArray(parsed?.data)) {
    for (const item of parsed.data) {
      const id = String(item?.id || '').trim();
      if (!id || seen.has(id)) continue;
      if (!/^(gpt-|o[1-9]|chatgpt-)/i.test(id)) continue;
      seen.add(id);
      result.push({
        id,
        label: id,
        object: 'model',
        owned_by: item.owned_by || 'openai-chatgpt-plan'
      });
    }
  }

  return result.length > 0 ? result : DEFAULT_CHATGPT_MODELS;
}

/**
 * 将 OpenAI Chat Completions 请求体转换为 Responses API 请求体
 */
export function chatCompletionsToResponsesBody(chatBody) {
  const messages = Array.isArray(chatBody?.messages) ? chatBody.messages : [];
  const systemParts = [];
  const inputItems = [];

  for (const msg of messages) {
    if (!msg || !msg.role) continue;
    const contentText = normalizeMessageContent(msg.content);
    if (msg.role === 'system' || msg.role === 'developer') {
      if (contentText) systemParts.push(contentText);
    } else if (msg.role === 'assistant') {
      inputItems.push({
        type: 'message',
        role: 'assistant',
        content: [{ type: 'output_text', text: contentText }]
      });
    } else {
      inputItems.push({
        type: 'message',
        role: 'user',
        content: [{ type: 'input_text', text: contentText }]
      });
    }
  }

  const payload = {
    model: chatBody?.model || 'gpt-6.2-sol',
    input: inputItems.length > 0 ? inputItems : [{ type: 'message', role: 'user', content: [{ type: 'input_text', text: '' }] }],
    store: false,
    stream: true
  };

  if (systemParts.length > 0) {
    payload.instructions = systemParts.join('\n\n');
  }
  if (chatBody?.response_format?.type === 'json_object') {
    payload.text = { format: { type: 'json_object' } };
  }

  return payload;
}

function normalizeMessageContent(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part.text === 'string') return part.text;
        return '';
      })
      .filter(Boolean)
      .join('\n');
  }
  return content ? String(content) : '';
}

/**
 * 从 Responses API JSON 响应提取完整文本
 */
export function extractTextFromResponsesJson(data) {
  if (!data || typeof data !== 'object') return '';
  if (typeof data.output_text === 'string' && data.output_text) {
    return data.output_text;
  }
  if (Array.isArray(data.output)) {
    const parts = [];
    for (const item of data.output) {
      if (Array.isArray(item?.content)) {
        for (const c of item.content) {
          if (typeof c?.text === 'string') parts.push(c.text);
        }
      }
    }
    return parts.join('');
  }
  return '';
}

/**
 * 将 OpenAI 错误包装为更易懂的中文提示（特别处理订阅额度 429）
 */
export function formatUpstreamError(statusCode, rawBody) {
  let parsed = null;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    // ignore
  }
  const errCode = parsed?.error?.code || parsed?.code || '';
  const errMsg = parsed?.error?.message || parsed?.message || rawBody.slice(0, 400);

  if (statusCode === 429 && (errCode === 'subscription_sharing_usage_limit_exceeded' || /subscription_sharing_usage_limit/i.test(rawBody))) {
    return {
      error: {
        message: '当前应用的 ChatGPT 订阅额度已达上限（subscription_sharing_usage_limit_exceeded）。请前往 https://chatgpt.com/settings/usage 调高本应用的额度比例，或稍后再试。',
        type: 'rate_limit_error',
        code: 'subscription_sharing_usage_limit_exceeded'
      }
    };
  }

  if (statusCode === 401) {
    return {
      error: {
        message: `ChatGPT 授权已过期或失效，请在「ChatGPT 订阅直连」页面重新点击登录授权。（原始信息: ${errMsg}）`,
        type: 'authentication_error',
        code: 'invalid_token'
      }
    };
  }

  return parsed?.error
    ? parsed
    : {
        error: {
          message: errMsg || `OpenAI 上游返回 HTTP ${statusCode}`,
          type: 'upstream_error',
          code: errCode || `http_${statusCode}`
        }
      };
}

/**
 * 执行 Chat Completions 请求并自动转译到 OpenAI Responses API
 */
export async function handleChatCompletionsProxy({
  chatBody,
  accessToken,
  proxyUrl,
  res
}) {
  const clientWantsStream = Boolean(chatBody?.stream);
  const responsesBody = chatCompletionsToResponsesBody(chatBody);
  const upstreamRes = await upstreamRequest(OPENAI_RESPONSES_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
      Accept: 'text/event-stream'
    },
    body: JSON.stringify(responsesBody),
    proxyUrl,
    timeoutMs: 180000
  });

  const statusCode = upstreamRes.statusCode || 502;

  // 错误响应直接统一格式返回
  if (statusCode < 200 || statusCode >= 300) {
    const rawErr = await readIncomingMessage(upstreamRes);
    const formatted = formatUpstreamError(statusCode, rawErr);
    res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(formatted));
    return;
  }

  const completionId = `chatcmpl-${crypto.randomBytes(12).toString('hex')}`;
  const created = Math.floor(Date.now() / 1000);
  const model = chatBody?.model || 'gpt-6.2-sol';

  // 客户端要求非流式（如 SEO 写作器）：在桥接层消费上游 SSE 流并拼装成标准 chat.completion JSON
  if (!clientWantsStream) {
    let buffer = '';
    let collectedText = '';
    let completedResp = null;

    for await (const rawChunk of upstreamRes) {
      buffer += rawChunk.toString('utf8');
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const dataStr = line.slice(5).trim();
        if (!dataStr || dataStr === '[DONE]') continue;
        let evt;
        try {
          evt = JSON.parse(dataStr);
        } catch {
          continue;
        }
        if (evt.type === 'response.output_text.delta' && typeof evt.delta === 'string') {
          collectedText += evt.delta;
        } else if (evt.type === 'response.completed' && evt.response) {
          completedResp = evt.response;
        }
      }
    }

    const finalContent = collectedText || extractTextFromResponsesJson(completedResp);
    const usageObj = completedResp?.usage
      ? {
          prompt_tokens: completedResp.usage.input_tokens || 0,
          completion_tokens: completedResp.usage.output_tokens || 0,
          total_tokens:
            completedResp.usage.total_tokens ||
            (completedResp.usage.input_tokens || 0) + (completedResp.usage.output_tokens || 0)
        }
      : undefined;

    const chatCompletion = {
      id: completedResp?.id || completionId,
      object: 'chat.completion',
      created,
      model: completedResp?.model || model,
      choices: [
        {
          index: 0,
          message: {
            role: 'assistant',
            content: finalContent
          },
          finish_reason: 'stop'
        }
      ],
      ...(usageObj ? { usage: usageObj } : {})
    };

    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(chatCompletion));
    return;
  }

  // 流式 SSE 响应转换：Responses SSE -> Chat Completions SSE
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive'
  });

  let buffer = '';
  let sentRole = false;

  const writeChunk = (delta, finishReason = null) => {
    const chunk = {
      id: completionId,
      object: 'chat.completion.chunk',
      created,
      model,
      choices: [
        {
          index: 0,
          delta,
          finish_reason: finishReason
        }
      ]
    };
    res.write(`data: ${JSON.stringify(chunk)}\n\n`);
  };

  for await (const rawChunk of upstreamRes) {
    buffer += rawChunk.toString('utf8');
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || '';

    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const dataStr = line.slice(5).trim();
      if (!dataStr || dataStr === '[DONE]') continue;

      let evt;
      try {
        evt = JSON.parse(dataStr);
      } catch {
        continue;
      }

      if (evt.type === 'response.output_text.delta' && typeof evt.delta === 'string') {
        if (!sentRole) {
          writeChunk({ role: 'assistant', content: '' });
          sentRole = true;
        }
        writeChunk({ content: evt.delta });
      } else if (evt.type === 'response.completed') {
        writeChunk({}, 'stop');
      } else if (evt.type === 'error' || evt.type === 'response.failed') {
        const msg = evt.error?.message || evt.response?.error?.message || '流式生成中断';
        writeChunk({ content: `\n\n[错误: ${msg}]` }, 'stop');
      }
    }
  }

  res.write('data: [DONE]\n\n');
  res.end();
}
