const VIDEO_EXTENSIONS = new Set([
  '.mp4', '.webm', '.mov', '.avi', '.mkv', '.m4v', '.3gp', '.3g2',
  '.ogv', '.mpeg', '.mpg', '.ts', '.mts', '.m2ts'
]);

export function getFileExtension(filename = '') {
  const match = String(filename).trim().match(/(\.[a-z0-9]+)$/i);
  return match ? match[1].toLowerCase() : '';
}

export function isVideoFile(file) {
  return Boolean(
    file?.type?.toLowerCase().startsWith('video/') ||
    VIDEO_EXTENSIONS.has(getFileExtension(file?.name))
  );
}

export function getOriginalExtension(file, fallback = '.bin') {
  return getFileExtension(file?.name) || fallback;
}

export function cleanMimeType(mime = '') {
  return String(mime).split(';')[0].trim().toLowerCase();
}
