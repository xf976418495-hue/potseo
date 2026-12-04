/**
 * Multi-Clip Video Splicing & Sequential Montage Rendering Engine
 * Pure in-browser Canvas + Web Audio API + MediaRecorder stream composition
 */
import { getExtFromMime } from './imageCompressor.js';

export const SPLICE_RATIO_PRESETS = [
  { id: '9:16', label: '9:16 竖屏 (短视频/TikTok/Reels)', width: 1080, height: 1920, ratio: 9 / 16 },
  { id: '16:9', label: '16:9 横屏 (高清宽屏/YouTube/Banner)', width: 1920, height: 1080, ratio: 16 / 9 },
  { id: '1:1', label: '1:1 正方形 (社交媒体/Instagram)', width: 1080, height: 1080, ratio: 1 },
  { id: '4:3', label: '4:3 标准屏幕 (横)', width: 1440, height: 1080, ratio: 4 / 3 },
  { id: '3:4', label: '3:4 标准屏幕 (竖)', width: 1080, height: 1440, ratio: 3 / 4 },
  { id: '3:2', label: '3:2 单反相机 (横)', width: 1620, height: 1080, ratio: 3 / 2 },
  { id: '2:3', label: '2:3 单反相机 (竖)', width: 1080, height: 1620, ratio: 2 / 3 },
  { id: 'auto', label: '自适应首个视频原始尺寸', width: 0, height: 0, ratio: null }
];

export function hasMp4FileSignature(bytes) {
  if (!bytes || bytes.length < 8) return false;
  return String.fromCharCode(...bytes.slice(4, 8)) === 'ftyp';
}

/**
 * Preload a video element with metadata
 */
function loadVideoElement(fileOrUrl) {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    const objectUrl = typeof fileOrUrl === 'string' ? fileOrUrl : URL.createObjectURL(fileOrUrl);
    video.src = objectUrl;
    video.crossOrigin = 'anonymous';
    video.playsInline = true;
    video.muted = false; // We connect audio track or capture

    video.onloadedmetadata = () => {
      resolve({ video, objectUrl, width: video.videoWidth || 1280, height: video.videoHeight || 720, duration: video.duration || 1 });
    };

    video.onerror = (err) => {
      reject(new Error(`无法加载视频文件: ${err?.message || '未知错误'}`));
    };
  });
}

export function readRecordedDuration(blob, fallbackDuration, timeoutMs = 5000) {
  return new Promise((resolve) => {
    const probe = document.createElement('video');
    const probeUrl = URL.createObjectURL(blob);
    let settled = false;
    const finish = (duration) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      probe.onloadedmetadata = null;
      probe.onerror = null;
      probe.removeAttribute('src');
      probe.load();
      URL.revokeObjectURL(probeUrl);
      resolve(Number.isFinite(duration) && duration > 0 ? duration : fallbackDuration);
    };
    // Detached video elements do not always emit metadata/error events.
    // Metadata is optional: never block delivery of an already encoded file.
    const timer = setTimeout(() => finish(fallbackDuration), timeoutMs);
    probe.preload = 'metadata';
    probe.muted = true;
    probe.onloadedmetadata = () => finish(probe.duration);
    probe.onerror = () => finish(fallbackDuration);
    probe.src = probeUrl;
    probe.load();
  });
}

function seekVideo(video, time) {
  return new Promise((resolve, reject) => {
    if (Math.abs(video.currentTime - time) < 0.01) {
      resolve();
      return;
    }
    const cleanup = () => {
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
    };
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('视频定位到裁剪起点失败'));
    };
    video.addEventListener('seeked', onSeeked, { once: true });
    video.addEventListener('error', onError, { once: true });
    video.currentTime = time;
  });
}

/**
 * Splice multiple trimmed video clips into a single continuous video file
 * @param {Array} clips - Array of { file, previewUrl, startTime, endTime, name }
 * @param {Object} options - { targetRatio, fitMode, quality ('source' | 'lossless' | 'balanced'), format, fps }
 * @param {Function} onProgress - (progress: number, currentClipIndex: number, totalClips: number) => void
 */
async function spliceVideoClipsInBrowser(clips = [], options = {}, onProgress = () => {}) {
  if (!clips || clips.length === 0) {
    throw new Error('请至少载入 1 个待拼接的视频片段！');
  }

  const {
    targetRatio = '9:16',
    fitMode = 'cover',      // 'cover' (无黑边裁切铺满) | 'contain' (完整显示带底色)
    quality = 'source',      // 'source' follows source bitrate; lossless/balanced favor visual quality
    format = 'mp4',
    fps = 30
  } = options;

  // 1. Preload all clips
  const loadedClips = [];
  try {
    for (let i = 0; i < clips.length; i++) {
      const clip = clips[i];
      const source = clip.file || clip.previewUrl;
      const loaded = await loadVideoElement(source);
      
      const start = Math.max(0, parseFloat(clip.startTime) || 0);
      const rawEnd = parseFloat(clip.endTime);
      const end = (!isNaN(rawEnd) && rawEnd > start) ? Math.min(rawEnd, loaded.duration) : loaded.duration;
      const sourceDuration = Math.max(0.1, end - start);
      const speedRate = Math.max(0.5, Math.min(2, Number(clip.speedRate) || 1));
      const clipDuration = sourceDuration / speedRate;

      loadedClips.push({
        ...clip,
        video: loaded.video,
        objectUrl: loaded.objectUrl,
        natW: loaded.width,
        natH: loaded.height,
        natDuration: loaded.duration,
        clipStart: start,
        clipEnd: end,
        sourceDuration,
        speedRate,
        clipDuration
      });
    }
  } catch (err) {
    // Cleanup any created URLs
    loadedClips.forEach(c => c.objectUrl && URL.revokeObjectURL(c.objectUrl));
    throw err;
  }

  // 2. Determine Output Canvas Dimensions (must be even numbers for H.264 / MP4 compatibility)
  let outW = 1080;
  let outH = 1920;
  if (targetRatio === '16:9') {
    outW = 1920;
    outH = 1080;
  } else if (targetRatio === '1:1') {
    outW = 1080;
    outH = 1080;
  } else if (targetRatio === 'auto') {
    outW = loadedClips[0].natW || 1280;
    outH = loadedClips[0].natH || 720;
  } else if (targetRatio === '9:16') {
    outW = 1080;
    outH = 1920;
  }
  if (outW % 2 !== 0) outW += 1;
  if (outH % 2 !== 0) outH += 1;

  // Calculate total combined duration
  const totalCombinedDuration = loadedClips.reduce((sum, c) => sum + c.clipDuration, 0);

  // 3. Setup Master Canvas & Web Audio Mix
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Setup Web Audio Context for seamless multi-clip audio mixing
  let audioContext = null;
  let audioDest = null;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      audioContext = new AudioCtx();
      audioDest = audioContext.createMediaStreamDestination();
    }
  } catch (e) {
    console.warn('AudioContext not supported or restricted, proceeding with canvas stream:', e);
  }

  // Target Bitrate for High-Definition Mastering
  const qualityFactor = quality === 'lossless' ? 1.0 : 0.7;
  let targetBitrate = Math.round(outW * outH * fps * 0.45 * qualityFactor);
  if (quality === 'source') {
    const weightedBits = loadedClips.reduce((sum, clip) => {
      const sourceBitrate = clip.natDuration > 0 ? (clip.file.size * 8) / clip.natDuration : 2_000_000;
      return sum + (sourceBitrate * clip.clipDuration);
    }, 0);
    targetBitrate = Math.round(weightedBits / Math.max(0.1, totalCombinedDuration));
    targetBitrate = Math.max(500_000, Math.min(20_000_000, targetBitrate));
  } else {
    targetBitrate = Math.max(12000000, Math.min(30000000, targetBitrate));
  }

  const canvasStream = canvas.captureStream(fps);

  let finalStream = canvasStream;
  if (audioDest && audioDest.stream && audioDest.stream.getAudioTracks().length > 0) {
    finalStream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...audioDest.stream.getAudioTracks()
    ]);
  }

  // Determine optimal MediaRecorder MIME type
  let mimeType = 'video/webm';
  if (format === 'mp4') {
    if (MediaRecorder.isTypeSupported('video/mp4;codecs=avc1.640028')) {
      mimeType = 'video/mp4;codecs=avc1.640028';
    } else if (MediaRecorder.isTypeSupported('video/mp4;codecs=avc1.4d002a')) {
      mimeType = 'video/mp4;codecs=avc1.4d002a';
    } else if (MediaRecorder.isTypeSupported('video/mp4;codecs=avc1')) {
      mimeType = 'video/mp4;codecs=avc1';
    } else if (MediaRecorder.isTypeSupported('video/mp4;codecs=h264')) {
      mimeType = 'video/mp4;codecs=h264';
    } else if (MediaRecorder.isTypeSupported('video/mp4')) {
      mimeType = 'video/mp4';
    } else if (MediaRecorder.isTypeSupported('video/webm;codecs=vp9')) {
      mimeType = 'video/webm;codecs=vp9';
    }
  } else if (MediaRecorder.isTypeSupported('video/webm;codecs=vp9')) {
    mimeType = 'video/webm;codecs=vp9';
  } else if (MediaRecorder.isTypeSupported('video/webm')) {
    mimeType = 'video/webm';
  }

  let mediaRecorder;
  try {
    mediaRecorder = new MediaRecorder(finalStream, {
      mimeType,
      videoBitsPerSecond: targetBitrate
    });
  } catch (err) {
    try {
      mediaRecorder = new MediaRecorder(finalStream, { mimeType: 'video/webm', videoBitsPerSecond: targetBitrate });
      mimeType = 'video/webm';
    } catch (err2) {
      mediaRecorder = new MediaRecorder(finalStream);
      mimeType = mediaRecorder.mimeType || 'video/webm';
    }
  }

  const chunks = [];
  mediaRecorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      chunks.push(e.data);
    }
  };

  return new Promise((resolve, reject) => {
    mediaRecorder.onerror = (err) => {
      cleanup();
      reject(new Error('MediaRecorder 录制异常: ' + (err?.message || '编码失败')));
    };

    mediaRecorder.onstop = async () => {
      cleanup();
      if (chunks.length === 0) {
        reject(new Error('视频拼接生成了空数据，请重试'));
        return;
      }

      const resultBlob = new Blob(chunks, { type: mimeType });
      const finalUrl = URL.createObjectURL(resultBlob);
      const actualDuration = await readRecordedDuration(resultBlob, totalCombinedDuration);

      resolve({
        blob: resultBlob,
        url: finalUrl,
        width: outW,
        height: outH,
        duration: actualDuration,
        requestedDuration: totalCombinedDuration,
        clipCount: loadedClips.length,
        size: resultBlob.size,
        mimeType,
        ext: getExtFromMime(mimeType)
      });
    };

    function cleanup() {
      loadedClips.forEach(c => {
        try {
          if (c.video) {
            c.video.pause();
            c.video.removeAttribute('src');
            c.video.load();
          }
        } catch (e) {}
      });
      if (audioContext && audioContext.state !== 'closed') {
        try { audioContext.close(); } catch (e) {}
      }
    }

    // 4. Sequential Clip Player Loop
    let currentClipIndex = 0;
    let accumulatedTimeBefore = 0;
    let animId = null;
    let clipTimer = null;
    let isCancelled = false;
    let isChangingClip = false;

    const playNextClip = async () => {
      if (currentClipIndex >= loadedClips.length) {
        // All clips finished!
        if (animId) cancelAnimationFrame(animId);
        if (mediaRecorder.state !== 'inactive') {
          mediaRecorder.stop();
        }
        return;
      }

      const current = loadedClips[currentClipIndex];
      const video = current.video;
      video.playbackRate = current.speedRate;

      // Connect audio track for this clip if audioContext exists
      let audioSourceNode = null;
      if (audioContext && audioDest) {
        try {
          if (audioContext.state === 'suspended') {
            await audioContext.resume();
          }
          audioSourceNode = audioContext.createMediaElementSource(video);
          audioSourceNode.connect(audioDest);
        } catch (err) {
          // If already connected or CORS blocked
        }
      }

      await seekVideo(video, current.clipStart);
      await video.play();

      // Draw a valid first frame before the recorder resumes. During seeks
      // between clips the recorder stays paused, so decoder latency is not
      // added to the downloaded video's duration.
      drawVideoToCanvas(ctx, video, current.natW, current.natH, outW, outH, fitMode);
      if (mediaRecorder.state === 'inactive') {
        mediaRecorder.start(100);
      } else if (mediaRecorder.state === 'paused') {
        mediaRecorder.resume();
      }

      const clipStartedAt = performance.now();

      const finishCurrentClip = () => {
        if (isCancelled || isChangingClip) return;
        isChangingClip = true;
        if (animId) cancelAnimationFrame(animId);
        if (clipTimer) clearTimeout(clipTimer);
        video.pause();
        accumulatedTimeBefore += current.clipDuration;
        currentClipIndex += 1;

        if (currentClipIndex >= loadedClips.length) {
          if (mediaRecorder.state !== 'inactive') mediaRecorder.stop();
          return;
        }

        if (mediaRecorder.state === 'recording') mediaRecorder.pause();
        isChangingClip = false;
        playNextClip().catch((err) => {
          isCancelled = true;
          cleanup();
          reject(err);
        });
      };

      const renderFrame = () => {
        if (isCancelled || isChangingClip) return;

        const elapsed = Math.min(current.clipDuration, (performance.now() - clipStartedAt) / 1000);
        if (elapsed >= current.clipDuration || video.currentTime >= current.clipEnd || video.ended) {
          finishCurrentClip();
          return;
        }

        drawVideoToCanvas(ctx, video, current.natW, current.natH, outW, outH, fitMode);
        const totalPlayed = accumulatedTimeBefore + elapsed;
        const pct = Math.min(Math.round((totalPlayed / totalCombinedDuration) * 100), 99);
        onProgress(pct, currentClipIndex + 1, loadedClips.length);
        animId = requestAnimationFrame(renderFrame);
      };

      isChangingClip = false;
      clipTimer = setTimeout(finishCurrentClip, Math.ceil(current.clipDuration * 1000));
      animId = requestAnimationFrame(renderFrame);
    };

    // Start playback sequence
    playNextClip().catch((err) => {
      isCancelled = true;
      cleanup();
      reject(err);
    });
  });
}

async function spliceVideoClipsWithFfmpegServer(clips, options, onProgress) {
  const files = clips.map(clip => clip.file).filter(Boolean);
  if (files.length !== clips.length) {
    throw new Error('FFmpeg 拼接需要原始视频文件');
  }

  const manifest = {
    targetRatio: options.targetRatio || '9:16',
    fitMode: options.fitMode || 'cover',
    quality: options.quality || 'source',
    fps: options.fps || 30,
    clips: clips.map((clip, index) => ({
      name: clip.name || `clip-${index + 1}`,
      size: files[index].size,
      startTime: Number(clip.startTime) || 0,
      endTime: Number(clip.endTime) || Number(clip.duration) || 0.1,
      fullDuration: Number(clip.duration) || Number(clip.endTime) || 0.1,
      speedRate: Math.max(0.5, Math.min(2, Number(clip.speedRate) || 1))
    }))
  };
  const encoder = new TextEncoder();
  const header = encoder.encode(JSON.stringify(manifest));
  const prefix = new Uint8Array(4);
  new DataView(prefix.buffer).setUint32(0, header.byteLength, false);
  const requestBody = new Blob([prefix, header, ...files], { type: 'application/x-video-splice' });
  const requestedDuration = manifest.clips.reduce((sum, clip) => (
    sum + Math.max(0.1, clip.endTime - clip.startTime) / clip.speedRate
  ), 0);

  onProgress(5, 1, clips.length);
  const controller = new AbortController();
  let response;
  try {
    response = await fetch('/api/media/splice-video', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-video-splice' },
      signal: controller.signal,
      body: requestBody
    });
  } catch (error) {
    throw new Error(`无法连接服务器 FFmpeg 拼接服务：${error.message}`);
  }
  if (!response.ok) {
    let message = `服务器 FFmpeg 拼接失败（HTTP ${response.status}）`;
    try {
      const payload = await response.json();
      if (payload?.error) message = payload.error;
    } catch (_) {}
    throw new Error(message);
  }

  const contentType = (response.headers.get('Content-Type') || '').toLowerCase();
  if (!contentType.includes('video/mp4')) {
    throw new Error(
      'FFmpeg 拼接接口尚未生效（服务器返回的不是 MP4）。请重启主服务后再导出。'
    );
  }

  onProgress(90, clips.length, clips.length);
  // Bound the response-body wait too; fetch resolves when headers arrive.
  const downloadTimer = setTimeout(() => controller.abort(), 120_000);
  let blob;
  try {
    blob = await response.blob();
  } catch (error) {
    throw new Error(controller.signal.aborted
      ? '成片接收超时，请检查网络后重新导出。'
      : `成片接收失败：${error.message}`);
  } finally {
    clearTimeout(downloadTimer);
  }
  onProgress(95, clips.length, clips.length);
  const signature = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  if (blob.size < 1024 || !hasMp4FileSignature(signature)) {
    throw new Error('FFmpeg 返回的成片文件无效，请重启主服务后重试。');
  }
  onProgress(98, clips.length, clips.length);
  const duration = await readRecordedDuration(blob, requestedDuration);
  onProgress(100, clips.length, clips.length);
  return {
    blob,
    url: URL.createObjectURL(blob),
    width: Number(response.headers.get('X-Video-Width')) || 1080,
    height: Number(response.headers.get('X-Video-Height')) || 1920,
    duration,
    requestedDuration,
    clipCount: clips.length,
    size: blob.size,
    mimeType: blob.type || 'video/mp4',
    ext: '.mp4',
    encoder: response.headers.get('X-Video-Encoder') || 'ffmpeg'
  };
}

export async function spliceVideoClips(clips = [], options = {}, onProgress = () => {}) {
  if (!clips || clips.length === 0) throw new Error('请至少载入 1 个待拼接的视频片段！');
  if (options.engine === 'browser') return spliceVideoClipsInBrowser(clips, options, onProgress);
  return spliceVideoClipsWithFfmpegServer(clips, options, onProgress);
}

/**
 * Draw video frame to canvas with aspect ratio geometry handling
 */
function drawVideoToCanvas(ctx, video, natW, natH, outW, outH, fitMode) {
  // Clear canvas with deep black
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, outW, outH);

  if (!natW || !natH) {
    ctx.drawImage(video, 0, 0, outW, outH);
    return;
  }

  const srcRatio = natW / natH;
  const destRatio = outW / outH;

  if (fitMode === 'cover') {
    // Fill entire canvas, crop overflow (no black bars)
    let sW, sH, sX, sY;
    if (srcRatio > destRatio) {
      sH = natH;
      sW = Math.round(natH * destRatio);
      sX = Math.round((natW - sW) / 2);
      sY = 0;
    } else {
      sW = natW;
      sH = Math.round(natW / destRatio);
      sX = 0;
      sY = Math.round((natH - sH) / 2);
    }
    ctx.drawImage(video, sX, sY, sW, sH, 0, 0, outW, outH);
  } else {
    // Contain: Keep complete video aspect ratio, centered with clean black padding
    let dW, dH, dX, dY;
    if (srcRatio > destRatio) {
      dW = outW;
      dH = Math.round(outW / srcRatio);
      dX = 0;
      dY = Math.round((outH - dH) / 2);
    } else {
      dH = outH;
      dW = Math.round(outH * srcRatio);
      dX = Math.round((outW - dW) / 2);
      dY = 0;
    }
    ctx.drawImage(video, 0, 0, natW, natH, dX, dY, dW, dH);
  }
}
