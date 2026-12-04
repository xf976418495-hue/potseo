/**
 * Video Cover / Thumbnail Extractor Utility
 * Automatically extracts cover images at key timestamps from video files using HTML5 Video + Canvas.
 */

export function formatTimestamp(seconds) {
  if (isNaN(seconds) || seconds < 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 10);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${ms}`;
}

export const COVER_WEBP_QUALITY = 1.0;

export function captureFrameFromVideo(videoElement, quality = COVER_WEBP_QUALITY, type = 'image/webp') {
  const sourceWidth = Number(videoElement?.videoWidth) || 0;
  const sourceHeight = Number(videoElement?.videoHeight) || 0;

  if (!sourceWidth || !sourceHeight) {
    throw new Error('视频对象尚未加载完成或无法获取画面尺寸');
  }

  const canvas = document.createElement('canvas');
  // Always export the decoded frame at the video's intrinsic pixel size.
  // Cover encoding must never apply thumbnail/downscale dimensions.
  canvas.width = sourceWidth;
  canvas.height = sourceHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('浏览器无法创建高清封面画布');
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(videoElement, 0, 0, sourceWidth, sourceHeight);

  const dataUrl = canvas.toDataURL(type, quality);
  const currentTime = videoElement.currentTime || 0;

  return {
    id: `cover_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    timestamp: currentTime,
    formattedTime: formatTimestamp(currentTime),
    dataUrl,
    width: sourceWidth,
    height: sourceHeight,
    sizeApprox: Math.round((dataUrl.length * 3) / 4)
  };
}

export async function extractVideoCovers(fileOrBlob, count = 3, options = {}) {
  const { quality = COVER_WEBP_QUALITY, type = 'image/webp' } = options;

  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    let objectUrl = '';

    if (typeof fileOrBlob === 'string') {
      objectUrl = fileOrBlob;
    } else {
      objectUrl = URL.createObjectURL(fileOrBlob);
    }
    
    video.src = objectUrl;
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';

    let isCleanedUp = false;
    const cleanup = () => {
      if (isCleanedUp) return;
      isCleanedUp = true;
      if (typeof fileOrBlob !== 'string' && objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
      video.remove();
    };

    video.onloadedmetadata = async () => {
      try {
        const duration = video.duration || 1;
        const covers = [];

        // Define seek percentage distribution (e.g., 3 covers: 15%, 50%, 85%)
        let ratios = [];
        if (count === 1) {
          ratios = [0.5];
        } else if (count === 2) {
          ratios = [0.25, 0.75];
        } else if (count === 3) {
          ratios = [0.15, 0.50, 0.85];
        } else {
          for (let i = 0; i < count; i++) {
            ratios.push((i + 1) / (count + 1));
          }
        }

        const timestamps = ratios.map(r => Math.max(0.05, Math.min(duration - 0.05, duration * r)));

        for (let i = 0; i < timestamps.length; i++) {
          const targetTime = timestamps[i];
          await seekToTime(video, targetTime);

          const coverData = captureFrameFromVideo(video, quality, type);
          coverData.label = `自动封面 ${i + 1} (${Math.round(ratios[i] * 100)}% 节点)`;
          covers.push(coverData);
        }

        cleanup();
        resolve(covers);
      } catch (err) {
        cleanup();
        reject(err);
      }
    };

    video.onerror = (err) => {
      cleanup();
      reject(new Error('无法加载视频画面以自动截取封面'));
    };
  });
}

function seekToTime(video, time) {
  return new Promise((resolve) => {
    const handleSeeked = () => {
      video.removeEventListener('seeked', handleSeeked);
      setTimeout(resolve, 60);
    };
    video.addEventListener('seeked', handleSeeked);
    video.currentTime = time;
  });
}
