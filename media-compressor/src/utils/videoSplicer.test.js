import test from 'node:test';
import assert from 'node:assert/strict';
import { hasMp4FileSignature, readRecordedDuration, spliceVideoClips } from './videoSplicer.js';

test('accepts an MP4 ftyp box signature', () => {
  const bytes = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 105, 115, 111, 109]);
  assert.equal(hasMp4FileSignature(bytes), true);
});

test('rejects HTML accidentally returned by an inactive FFmpeg API route', () => {
  const bytes = new TextEncoder().encode('<!doctype html><html>');
  assert.equal(hasMp4FileSignature(bytes), false);
});

test('delivers the encoded MP4 even when the browser never emits metadata', async (t) => {
  const originalDocument = globalThis.document;
  const originalFetch = globalThis.fetch;
  const probes = [];
  globalThis.document = { createElement() {
    const probe = { load() {}, removeAttribute() { this.src = ''; } };
    probes.push(probe);
    return probe;
  } };
  t.after(() => {
    globalThis.document = originalDocument;
    globalThis.fetch = originalFetch;
  });

  const startedAt = Date.now();
  assert.equal(await readRecordedDuration(new Blob(['video']), 10.5, 10), 10.5);
  assert.ok(Date.now() - startedAt < 1000);
  assert.equal(probes[0].src, '');
  assert.equal(probes[0].onloadedmetadata, null);

  // Exercise the real server-export path with successful metadata too.
  globalThis.document.createElement = () => ({
    duration: 10.5,
    removeAttribute() {},
    load() { if (this.onloadedmetadata) queueMicrotask(() => this.onloadedmetadata?.()); }
  });
  const bytes = new Uint8Array(2048);
  bytes.set(new TextEncoder().encode('ftyp'), 4);
  globalThis.fetch = async () => new Response(bytes, { headers: { 'Content-Type': 'video/mp4' } });
  const progress = [];
  const result = await spliceVideoClips([
    { file: new Blob(['source']), startTime: 0, endTime: 21, duration: 21, speedRate: 2 }
  ], {}, pct => progress.push(pct));
  t.after(() => URL.revokeObjectURL(result.url));
  assert.equal(result.duration, 10.5);
  assert.equal(result.size, 2048);
  assert.deepEqual(progress, [5, 90, 95, 98, 100]);
});
