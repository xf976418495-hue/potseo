import test from 'node:test';
import assert from 'node:assert/strict';
import { videoUploadError } from './videoUploadError.js';

test('proxy HTML 413 gives actionable upload guidance', async () => {
  const error = await videoUploadError(new Response('<html>too large</html>', { status: 413 }));
  assert.match(error.message, /HTTP 413/);
  assert.match(error.message, /反向代理\/CDN/);
  assert.match(error.message, /MAX_VIDEO_UPLOAD_BYTES/);
});

test('application 413 preserves the server detail and upload guidance', async () => {
  const error = await videoUploadError(Response.json({ error: '超过 50 MB' }, { status: 413 }));
  assert.match(error.message, /超过 50 MB/);
  assert.match(error.message, /当前上传限制/);
});

test('other errors preserve server detail or HTTP fallback', async () => {
  assert.equal((await videoUploadError(Response.json({ error: 'FFmpeg unavailable' }, { status: 503 }))).message, 'FFmpeg unavailable');
  assert.match((await videoUploadError(new Response('', { status: 501 }), '裁剪')).message, /裁剪失败（HTTP 501）/);
});

test('gateway error includes diagnostic request identifier', async () => {
  const error = await videoUploadError(new Response('<html>gateway</html>', { status: 520, headers: { 'cf-ray': 'example-ray' } }));
  assert.match(error.message, /HTTP 520/);
  assert.match(error.message, /example-ray/);
  assert.match(error.message, /源站进程及代理日志/);
});
