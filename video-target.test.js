import test from 'node:test';
import assert from 'node:assert/strict';
import { planVideoTarget } from './video-target.js';

test('1 MB budget includes audio and leaves container headroom', () => {
  const plan = planVideoTarget({ targetBytes: 1000000, duration: 30, width: 1920, height: 1080 });
  assert.ok((plan.videoBitrate + plan.audioBitrate) * 30 / 8 < 1000000);
  assert.ok(plan.width < 1920);
  assert.equal(plan.width % 2, 0);
  assert.equal(plan.height % 2, 0);
});
test('respects user width cap without upscaling', () => {
  const plan = planVideoTarget({ targetBytes: 100000000, duration: 10, width: 1920, height: 1080, maxWidth: 800 });
  assert.equal(plan.width, 800);
  assert.equal(plan.height, 450);
});
test('rejects impossible budgets and unknown duration', () => {
  assert.throws(() => planVideoTarget({ targetBytes: 1000000, duration: 3600, width: 1920, height: 1080 }), /目标大小过小/);
  assert.throws(() => planVideoTarget({ targetBytes: 1000000, duration: 0 }), /有效时长/);
});
