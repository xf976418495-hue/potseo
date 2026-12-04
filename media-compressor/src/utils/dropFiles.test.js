import test from 'node:test';
import assert from 'node:assert/strict';
import { getDroppedFiles } from './dropFiles.js';

test('uses DataTransfer.files when the entry API is unavailable', async () => {
  const files = [{ name: 'photo.jpg' }, { name: 'clip.mp4' }];
  assert.deepEqual(await getDroppedFiles({ files }), files);
});

test('recursively reads every batch from a dropped folder', async () => {
  const first = { name: 'first.png' };
  const second = { name: 'second.webp' };
  const fileEntry = (file) => ({
    isFile: true,
    isDirectory: false,
    file: (resolve) => resolve(file)
  });

  const batches = [[fileEntry(first)], [fileEntry(second)], []];
  const directoryEntry = {
    isFile: false,
    isDirectory: true,
    createReader: () => ({ readEntries: (resolve) => resolve(batches.shift()) })
  };

  const dataTransfer = {
    files: [],
    items: [{ kind: 'file', webkitGetAsEntry: () => directoryEntry }]
  };

  assert.deepEqual(await getDroppedFiles(dataTransfer), [first, second]);
});
