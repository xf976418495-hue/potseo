import test from 'node:test';
import assert from 'node:assert/strict';
import { getImageDimensions } from './imageCompressor.js';

test('image size limit handles landscape and portrait without upscaling', () => {
  assert.deepEqual(getImageDimensions(4000, 3000), { width: 4000, height: 3000 });
  assert.deepEqual(getImageDimensions(4000, 3000, 1280), { width: 1280, height: 960 });
  assert.deepEqual(getImageDimensions(3000, 4000, 1280), { width: 960, height: 1280 });
  assert.deepEqual(getImageDimensions(640, 480, 1280), { width: 640, height: 480 });
  assert.deepEqual(getImageDimensions(4000, 3000, 0), { width: 4000, height: 3000 });
  assert.deepEqual(getImageDimensions(100000, 1, 800), { width: 800, height: 1 });
});
