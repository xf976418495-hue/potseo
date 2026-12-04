import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateVideoBitrate, normalizeVideoSpeedRate } from './videoCompressor.js';

const baseOptions = {
  width: 1280,
  height: 720,
  fps: 30,
  originalBitrate: 7_000_000,
  isResizeNeeded: false,
  format: 'mp4'
};

test('video bitrate changes smoothly around the former 90% threshold', () => {
  const at88 = calculateVideoBitrate({ ...baseOptions, quality: 0.88 });
  const at90 = calculateVideoBitrate({ ...baseOptions, quality: 0.90 });

  assert.ok(at90 > at88);
  assert.ok(at90 / at88 < 1.05, `unexpected bitrate jump: ${at88} -> ${at90}`);
});

test('video bitrate increases monotonically with quality', () => {
  const rates = [0.5, 0.7, 0.88, 0.9, 0.95, 1]
    .map(quality => calculateVideoBitrate({ ...baseOptions, quality }));

  for (let index = 1; index < rates.length; index += 1) {
    assert.ok(rates[index] >= rates[index - 1]);
  }
});

test('unchanged resolution does not exceed 105% of source bitrate', () => {
  const originalBitrate = 2_000_000;
  const rate = calculateVideoBitrate({
    ...baseOptions,
    width: 3840,
    height: 2160,
    quality: 1,
    originalBitrate
  });

  assert.ok(rate <= originalBitrate * 1.05);
});

test('high quality at native resolution stays anchored near source bitrate', () => {
  const originalBitrate = 32_000_000;
  const rate = calculateVideoBitrate({
    ...baseOptions,
    quality: 0.88,
    originalBitrate
  });

  assert.equal(rate, Math.round(originalBitrate * 0.928));
  assert.ok(rate >= originalBitrate * 0.90);
});

test('resolution-aware bitrate is lower for fewer pixels', () => {
  const common = {
    fps: 30,
    quality: 0.9,
    originalBitrate: 0,
    isResizeNeeded: true,
    format: 'webm'
  };
  const hd = calculateVideoBitrate({ ...common, width: 1280, height: 720 });
  const fullHd = calculateVideoBitrate({ ...common, width: 1920, height: 1080 });

  assert.ok(fullHd > hd);
});

test('video crop speed accepts the supported slow and fast rates', () => {
  for (const rate of [0.5, 0.75, 1, 1.25, 1.5, 2]) {
    assert.equal(normalizeVideoSpeedRate(rate), rate);
  }
});

test('video crop speed falls back or clamps unsafe values', () => {
  assert.equal(normalizeVideoSpeedRate('invalid'), 1);
  assert.equal(normalizeVideoSpeedRate(0.1), 0.5);
  assert.equal(normalizeVideoSpeedRate(5), 2);
});
