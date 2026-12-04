const readFileEntry = (entry) => new Promise((resolve) => {
  entry.file(resolve, () => resolve(null));
});

const readDirectoryEntries = (reader) => new Promise((resolve) => {
  reader.readEntries(resolve, () => resolve([]));
});

async function collectEntryFiles(entry) {
  if (!entry) return [];

  if (entry.isFile) {
    const file = await readFileEntry(entry);
    return file ? [file] : [];
  }

  if (!entry.isDirectory) return [];

  const reader = entry.createReader();
  const childEntries = [];

  // Chromium only returns a limited batch per readEntries call (usually 100).
  // Keep reading until an empty batch is returned so large folders work too.
  while (true) {
    const batch = await readDirectoryEntries(reader);
    if (batch.length === 0) break;
    childEntries.push(...batch);
  }

  const nestedFiles = await Promise.all(childEntries.map(collectEntryFiles));
  return nestedFiles.flat();
}

/**
 * Extract files from an OS drag operation, including recursively dropped folders.
 * Falls back to DataTransfer.files for browsers without the entry API.
 */
export async function getDroppedFiles(dataTransfer) {
  if (!dataTransfer) return [];

  // Snapshot the FileList synchronously: some WebViews clear DataTransfer after
  // the drop handler yields to an asynchronous directory read.
  const fallbackFiles = Array.from(dataTransfer.files || []);
  const items = Array.from(dataTransfer.items || []);
  const entryTasks = items
    .filter(item => item.kind === 'file')
    .map((item) => {
      const entry = item.webkitGetAsEntry?.();
      if (entry) return collectEntryFiles(entry);

      const file = item.getAsFile?.();
      return Promise.resolve(file ? [file] : []);
    });

  if (entryTasks.length > 0) {
    const extracted = (await Promise.all(entryTasks)).flat();
    if (extracted.length > 0) return extracted;
  }

  return fallbackFiles;
}
