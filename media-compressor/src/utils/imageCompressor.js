/**
 * Image Compression & Format Conversion Engine
 */

export async function compressImage(fileOrBlob, options = {}) {
  const {
    quality = 0.80,       // Independent image encoder quality (80% default)
    format = 'webp',      // 'webp' | 'jpeg' | 'png' | 'original'
    maxEdge = 0
  } = options;

  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(fileOrBlob);

    img.onload = async () => {
      const sourceWidth = img.naturalWidth || img.width;
      const sourceHeight = img.naturalHeight || img.height;
      const { width, height } = getImageDimensions(sourceWidth, sourceHeight, maxEdge);

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      
      // Clear background or fill white if converting PNG to JPEG
      let targetMime = 'image/webp';
      if (format === 'jpeg' || format === 'jpg') {
        targetMime = 'image/jpeg';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
      } else if (format === 'png') {
        targetMime = 'image/png';
      } else if (format === 'webp') {
        targetMime = 'image/webp';
      } else if (format === 'original' || !format) {
        targetMime = fileOrBlob.type || 'image/jpeg';
      }

      ctx.drawImage(img, 0, 0, width, height);

      // Compare both encoders at the same requested quality and retain the
      // smaller output. A missing server still permits local compression.
      let optimizedBlob;
      if (targetMime === 'image/webp') {
        try {
          const response = await fetch(`/api/media/compress-image?quality=${encodeURIComponent(quality)}&maxEdge=${encodeURIComponent(maxEdge)}`, {
            method: 'POST', body: fileOrBlob, signal: AbortSignal.timeout(65000)
          });
          if (response.ok && response.headers.get('content-type')?.startsWith('image/webp')) {
            optimizedBlob = await response.blob();
          }
        } catch { /* Local encoder remains available offline. */ }
      }

      // PNG format ignores quality parameter in canvas.toBlob, but canvas export works well
      canvas.toBlob(
        (blob) => {
          if (optimizedBlob?.size > 0 && (!blob || optimizedBlob.size < blob.size)) blob = optimizedBlob;
          if (!blob) {
            reject(new Error('Canvas blob generation failed'));
            return;
          }

          const originalSize = fileOrBlob.size;
          let resultBlob = blob;
          let compressedSize = blob.size;
          let finalUrl;

          const sourceMime = (fileOrBlob.type || '').split(';')[0].toLowerCase();
          const outputMime = (blob.type || targetMime).split(';')[0].toLowerCase();
          if (compressedSize > originalSize && sourceMime === outputMime && width === sourceWidth && height === sourceHeight) {
            resultBlob = fileOrBlob;
            compressedSize = originalSize;
            finalUrl = objectUrl;
          } else {
            URL.revokeObjectURL(objectUrl);
            finalUrl = URL.createObjectURL(resultBlob);
          }

          const savedRatio = originalSize > 0 
            ? Math.max(0, Math.round(((originalSize - compressedSize) / originalSize) * 100))
            : 0;

          resolve({
            blob: resultBlob,
            url: finalUrl,
            width,
            height,
            originalSize,
            compressedSize,
            savedRatio,
            mimeType: resultBlob.type || targetMime,
            ext: getExtFromMime(resultBlob.type || targetMime)
          });
        },
        targetMime,
        quality
      );
    };

    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to load image file'));
    };

    img.src = objectUrl;
  });
}

export function getImageDimensions(width, height, maxEdge = 0) {
  const limit = Number(maxEdge);
  const scale = Number.isFinite(limit) && limit > 0 ? Math.min(1, limit / Math.max(width, height)) : 1;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function getExtFromMime(mime) {
  if (!mime) return '.img';
  // 提取纯 MIME 类型（忽略 ;codecs=vp9 等参数）
  const cleanMime = mime.split(';')[0].trim().toLowerCase();

  switch (cleanMime) {
    case 'image/webp': return '.webp';
    case 'image/png': return '.png';
    case 'image/jpeg': 
    case 'image/jpg': return '.jpg';
    case 'image/avif': return '.avif';
    case 'image/gif': return '.gif';
    case 'image/svg+xml': return '.svg';
    case 'video/mp4': return '.mp4';
    case 'video/webm': return '.webm';
    case 'video/ogg': return '.ogv';
    case 'video/quicktime': return '.mov';
    default: {
      if (cleanMime.startsWith('video/')) return '.webm';
      if (cleanMime.startsWith('image/')) return '.jpg';
      return '.img';
    }
  }
}

export function formatFileSize(bytes) {
  if (bytes === 0 || !bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}
