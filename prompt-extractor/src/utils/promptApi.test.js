import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getGlobalApiSettings, extractPromptFromMedia } from './promptApi.js';

test('首页智谱配置用于视觉反推，保留 v4 路径和对应密钥', async () => {
  const data = new Map([
    ['seo_workspace_global_api_config', JSON.stringify({ apiType: 'openai', providers: { openai: { apiKey: 'old-key' } } })],
    ['seo_writer_settings', JSON.stringify({ apiType: 'zhipu', providers: { zhipu: { apiKey: ' Bearer test-key ', apiBaseUrl: 'https://open.bigmodel.cn/api/paas/v4/', modelName: 'glm-4-flash' } } })]
  ]);
  const oldStorage = globalThis.localStorage;
  const oldFetch = globalThis.fetch;
  globalThis.localStorage = { getItem: key => data.get(key) || null };
  try {
    const settings = getGlobalApiSettings();
    assert.equal(settings.providerType, 'zhipu');
    assert.equal(settings.modelName, 'glm-4.6v-flash');
    globalThis.fetch = async (url, init) => {
      assert.equal(new URL(url, 'http://localhost').searchParams.get('url'), 'https://open.bigmodel.cn/api/paas/v4/chat/completions');
      assert.equal(init.headers.Authorization, 'Bearer test-key');
      const body = JSON.parse(init.body);
      assert.equal(body.model, 'glm-4.6v-flash');
      assert.equal(body.max_tokens, 4096);
      assert.ok(body.messages[1].content.some(part => part.type === 'image_url'));
      return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ fullPromptEn: 'A lake.', fullPromptZh: '湖泊。' }) } }] }) };
    };
    const result = await extractPromptFromMedia({ type: 'image', dataUrl: 'data:image/png;base64,AAAA' });
    assert.equal(result.isApiSuccess, true);
    assert.equal(result.modelUsed, 'ZHIPU (glm-4.6v-flash)');
    assert.equal(JSON.parse(data.get('seo_writer_settings')).providers.zhipu.modelName, 'glm-4-flash');
    const config = JSON.parse(data.get('seo_writer_settings'));
    config.providers.zhipu.modelName = 'glm-4v-flash';
    data.set('seo_writer_settings', JSON.stringify(config));
    globalThis.fetch = async (url, init) => {
      const body = JSON.parse(init.body);
      assert.equal(body.model, 'glm-4v-flash');
      assert.equal(body.max_tokens, 1024);
      assert.match(body.messages[0].content, /OUTPUT BUDGET/);
      assert.ok(body.messages[1].content.some(part => part.type === 'image_url'));
      return { ok: true, json: async () => ({ choices: [{ message: { content: '{"fullPromptEn":"A lake.","fullPromptZh":"湖泊。"}' } }] }) };
    };
    const legacyResult = await extractPromptFromMedia({ type: 'image', dataUrl: 'data:image/png;base64,AAAA' });
    assert.equal(legacyResult.isApiSuccess, true);
    assert.equal(legacyResult.modelUsed, 'ZHIPU (glm-4v-flash)');
    config.providers.zhipu.modelName = 'glm-4.6v';
    config.providers.zhipu.apiBaseUrl = '';
    data.set('seo_writer_settings', JSON.stringify(config));
    assert.equal(getGlobalApiSettings().modelName, 'glm-4.6v');
    assert.equal(getGlobalApiSettings().apiBaseUrl, 'https://open.bigmodel.cn/api/paas/v4');
    globalThis.fetch = async () => ({ ok: false, status: 401, text: async () => JSON.stringify({ error: { message: 'invalid test-key' } }) });
    await assert.rejects(extractPromptFromMedia({ type: 'image', dataUrl: 'data:image/png;base64,AAAA' }), error => error.message.includes('ZHIPU 鉴权失败') && !error.message.includes('test-key'));
  } finally {
    globalThis.localStorage = oldStorage;
    globalThis.fetch = oldFetch;
  }
});
