import test from 'node:test';
import assert from 'node:assert/strict';
import { getFileExtension, getOriginalExtension, isVideoFile } from './mediaTypes.js';

test('recognizes common and legacy video extensions when MIME is missing', () => {
  for (const name of ['clip.3gp', 'clip.MKV', 'clip.m4v', 'clip.mts', 'clip.avi']) {
    assert.equal(isVideoFile({ name, type: '' }), true, name);
  }
});

test('prefers declared video MIME and preserves the real original extension', () => {
  assert.equal(isVideoFile({ name: 'upload.bin', type: 'video/3gpp' }), true);
  assert.equal(getFileExtension('Customer.Video.MOV'), '.mov');
  assert.equal(getOriginalExtension({ name: 'Customer.Video.3GP' }), '.3gp');
});
