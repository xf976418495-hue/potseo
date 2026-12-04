import test from 'node:test';
import assert from 'node:assert/strict';
import { waitForCompressionJob } from './compressionJob.js';
const jobId = '01234567-0123-0123-0123-012345678901';
const pause = async () => {};
test('polling tolerates transient gateway failure without reuploading the video', async () => {
  const replies = [new Response('', { status: 520 }), Response.json({ status: 'processing' }), Response.json({ status: 'done' }), new Response('video')];
  const calls = [];
  const result = await waitForCompressionJob(jobId, { pause, fetchImpl: async (url, options) => { calls.push([url, options]); return replies.shift(); } });
  assert.equal(await result.text(), 'video');
  assert.equal(calls.length, 4);
  assert.ok(calls.every(([, options]) => !options.method && !options.body));
  assert.match(calls.at(-1)[0], /\/result$/);
});
test('task failures and expired jobs are reported clearly', async () => {
  await assert.rejects(waitForCompressionJob(jobId, { pause, fetchImpl: async () => Response.json({ status: 'failed', error: 'FFmpeg failed' }) }), /FFmpeg failed/);
  await assert.rejects(waitForCompressionJob(jobId, { pause, fetchImpl: async () => Response.json({ error: '任务已过期' }, { status: 404 }) }), /任务已过期/);
});
test('repeated gateway errors stop after bounded retries', async () => {
  let count = 0;
  await assert.rejects(waitForCompressionJob(jobId, { pause, fetchImpl: async () => { count++; return new Response('', { status: 520 }); } }), /520/);
  assert.equal(count, 5);
});
