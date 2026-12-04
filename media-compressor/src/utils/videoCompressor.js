/**
 * Video Compression & Format Conversion Engine (Canvas + MediaRecorder Stream)
 */
import { getExtFromMime } from './imageCompressor.js';
import { videoUploadError } from './videoUploadError.js';
import { waitForCompressionJob } from './compressionJob.js';

/**
 * Calculate a continuous, resolution-aware target bitrate.
 *
 * The quality slider is a bitrate/quality preference, not a real codec CRF.
 * Keeping this formula continuous prevents a tiny slider change (such as
 * 90% -> 88%) from cutting the bitrate and file size by several times.
 */
export function calculateVideoBitrate({
  width,
  height,
  fps = 30,
  quality = 0.9,
  originalBitrate = 0,
  isResizeNeeded = false,
  format = 'webm'
}) {
  const safeWidth = Math.max(2, Number(width) || 2);
  const safeHeight = Math.max(2, Number(height) || 2);
  const safeFps = Math.max(1, Number(fps) || 30);
  const normalizedQuality = Math.min(1, Math.max(0.1, Number(quality) || 0.9));

  // Smoothly ranges from about 0.07 to 0.20 bits per pixel per frame.
  const bitsPerPixel = 0.055 + (0.145 * normalizedQuality);
  const containerFactor = format === 'mp4' ? 1.10 : 1;
  const resolutionTarget = safeWidth * safeHeight * safeFps * bitsPerPixel * containerFactor;

  let targetBitrate = resolutionTarget;
  if (!isResizeNeeded && originalBitrate > 0) {
    // When pixels are preserved, anchor the request to the source bitrate.
    // A resolution-only ceiling can severely under-budget short or highly
    // detailed source videos (for example turning 88% into an 80% size cut).
    // This maps 80/88/90/100% to 88/92.8/94/100% of source bitrate.
    const sourceQualityFactor = 0.40 + (0.60 * normalizedQuality);
    targetBitrate = originalBitrate * sourceQualityFactor;
  }

  // Avoid unusably low output while never inflating a low-bitrate source.
  const practicalFloor = !isResizeNeeded && originalBitrate > 0
    ? Math.min(600000, originalBitrate * 1.05)
    : 600000;
  targetBitrate = Math.max(practicalFloor, targetBitrate);

  if (!isResizeNeeded && originalBitrate > 0) {
    targetBitrate = Math.min(targetBitrate, originalBitrate * 1.05);
  }

  return Math.round(targetBitrate);
}

function waitForPlayableVideo(blob) {
  return new Promise((resolve, reject) => {
    const probe = document.createElement('video');
    const probeUrl = URL.createObjectURL(blob);
    const cleanup = () => URL.revokeObjectURL(probeUrl);
    probe.preload = 'metadata';
    probe.muted = true;
    probe.onloadedmetadata = () => {
      cleanup();
      resolve();
    };
    probe.onerror = () => {
      cleanup();
      reject(new Error('输出视频容器或编码无效，浏览器无法播放'));
    };
    probe.src = probeUrl;
  });
}

export function readVideoMetadata(blob) {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(blob);
    const cleanup = () => URL.revokeObjectURL(url);
    video.preload = 'metadata';
    video.muted = true;
    video.onloadedmetadata = () => {
      const metadata = {
        width: video.videoWidth,
        height: video.videoHeight,
        duration: video.duration || 0
      };
      cleanup();
      resolve(metadata);
    };
    video.onerror = () => {
      cleanup();
      reject(new Error('无法读取视频分辨率或时长'));
    };
    video.src = url;
  });
}

async function compressVideoWithFfmpegServer(fileOrBlob, options, onProgress) {
  const {
    quality = 0.9,
    format = 'mp4',
    maxWidth = 0,
    targetMB = 0,
    speed = 'fast'
  } = options;
  const targetFormat = format === 'webm' ? 'webm' : 'mp4';
  const endpoint = new URL('/api/media/compress-video', window.location.origin);
  endpoint.searchParams.set('quality', String(quality));
  endpoint.searchParams.set('format', targetFormat);
  endpoint.searchParams.set('maxWidth', String(maxWidth || 0));
  endpoint.searchParams.set('targetMB', String(targetMB || 0));
  endpoint.searchParams.set('speed', speed);
  endpoint.searchParams.set('async', '1');

  onProgress(5);
  const sourceMetadata = await readVideoMetadata(fileOrBlob);
  onProgress(10);

  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': fileOrBlob.type || 'application/octet-stream'
      },
      body: fileOrBlob
    });
  } catch (error) {
    throw new Error(`无法连接服务器 FFmpeg 压缩服务：${error.message}`);
  }

  if (!response.ok) {
    throw await videoUploadError(response);
  }
  if (response.status === 202) {
    const { jobId } = await response.json();
    response = await waitForCompressionJob(jobId);
  }

  onProgress(90);
  const resultBlob = await response.blob();
  const resultMetadata = await readVideoMetadata(resultBlob);

  if (!targetMB && maxWidth === 0 && (
    resultMetadata.width !== sourceMetadata.width ||
    resultMetadata.height !== sourceMetadata.height
  )) {
    throw new Error(
      `服务器输出分辨率异常：原始 ${sourceMetadata.width}×${sourceMetadata.height}，` +
      `输出 ${resultMetadata.width}×${resultMetadata.height}`
    );
  }

  await waitForPlayableVideo(resultBlob);
  const originalSize = fileOrBlob.size;
  const compressedSize = resultBlob.size;
  const mimeType = resultBlob.type || (targetFormat === 'webm' ? 'video/webm' : 'video/mp4');
  onProgress(100);

  return {
    blob: resultBlob,
    url: URL.createObjectURL(resultBlob),
    width: resultMetadata.width,
    height: resultMetadata.height,
    duration: resultMetadata.duration || sourceMetadata.duration,
    originalSize,
    compressedSize,
    savedRatio: originalSize > 0
      ? Math.max(0, Math.round(((originalSize - compressedSize) / originalSize) * 100))
      : 0,
    mimeType,
    ext: getExtFromMime(mimeType),
    encoder: response.headers.get('X-Video-Encoder') || 'ffmpeg',
    crf: Number(response.headers.get('X-Video-Crf'))
  };
}

export async function compressVideo(fileOrBlob, options = {}, onProgress = () => {}) {
  const {
    quality = 0.9,         // Constant-quality preference (0.1 to 1.0)
    format = 'webm',       // 'webm' | 'mp4' | 'gif'
    maxWidth = 0,          // 0 means keep native resolution
    fps = 30,
    engine = 'server',
    targetMB = 0,
    speed = 'fast'
  } = options;

  if (engine !== 'browser') {
    return compressVideoWithFfmpegServer(fileOrBlob, { quality, format, maxWidth, targetMB, speed }, onProgress);
  }

  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    const objectUrl = URL.createObjectURL(fileOrBlob);
    video.src = objectUrl;
    video.muted = true;
    video.playsInline = true;

    video.onloadedmetadata = () => {
      let width = video.videoWidth || 1280;
      let height = video.videoHeight || 720;
      const duration = video.duration || 1;

      // Scale resolution
      if (maxWidth > 0 && width > maxWidth) {
        height = Math.round((height * maxWidth) / width);
        width = maxWidth;
      }
      // H.264 编码通常要求偶数尺寸。
      if (width % 2 !== 0) width -= 1;
      if (height % 2 !== 0) height -= 1;

      // Calculate original video bitrate (bps)
      const originalBitrate = duration > 0 ? Math.round((fileOrBlob.size * 8) / duration) : 8000000;
      const isResizeNeeded = maxWidth > 0 && video.videoWidth > maxWidth;

      const targetBitrate = calculateVideoBitrate({
        width,
        height,
        fps,
        quality,
        originalBitrate,
        isResizeNeeded,
        format
      });

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const canvasStream = canvas.captureStream(fps);

      // Preserve audio track if original video contains audio
      let finalStream = canvasStream;
      try {
        const nativeStream = video.captureStream ? video.captureStream() : (video.mozCaptureStream ? video.mozCaptureStream() : null);
        if (nativeStream && nativeStream.getAudioTracks().length > 0) {
          finalStream = new MediaStream([
            ...canvasStream.getVideoTracks(),
            ...nativeStream.getAudioTracks()
          ]);
        }
      } catch (e) {
        // Fallback to video-only canvas stream
      }

      // Determine robust mimeType supported by browser MediaRecorder
      let mimeType = 'video/webm';
      if (format === 'mp4') {
        if (MediaRecorder.isTypeSupported('video/mp4;codecs=avc1')) {
          mimeType = 'video/mp4;codecs=avc1';
        } else if (MediaRecorder.isTypeSupported('video/mp4;codecs=h264')) {
          mimeType = 'video/mp4;codecs=h264';
        } else if (MediaRecorder.isTypeSupported('video/mp4')) {
          mimeType = 'video/mp4';
        } else {
          // Fallback to webm if browser cannot encode mp4 stream directly
          mimeType = 'video/webm;codecs=vp9';
        }
      } else if (MediaRecorder.isTypeSupported('video/webm;codecs=vp9')) {
        mimeType = 'video/webm;codecs=vp9';
      } else if (MediaRecorder.isTypeSupported('video/webm;codecs=vp8')) {
        mimeType = 'video/webm;codecs=vp8';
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
          mimeType = 'video/webm';
          mediaRecorder = new MediaRecorder(finalStream, { mimeType: 'video/webm' });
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

      mediaRecorder.onerror = (errEvent) => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('MediaRecorder error during WebM/MP4 compression'));
      };

      mediaRecorder.onstop = async () => {
        if (chunks.length === 0) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Video recording emitted empty data'));
          return;
        }

        const actualMimeType = chunks.find(chunk => chunk.type)?.type || mediaRecorder.mimeType || mimeType;
        const resultBlob = new Blob(chunks, { type: actualMimeType });
        const originalSize = fileOrBlob.size;
        const compressedSize = resultBlob.size;

        // 不得用原文件冒充目标格式；即使转码后稍大，也保留真实转码结果。
        URL.revokeObjectURL(objectUrl);

        try {
          await waitForPlayableVideo(resultBlob);
        } catch (error) {
          reject(error);
          return;
        }
        const finalUrl = URL.createObjectURL(resultBlob);

        const savedRatio = originalSize > 0 
          ? Math.max(0, Math.round(((originalSize - compressedSize) / originalSize) * 100))
          : 0;

        resolve({
          blob: resultBlob,
          url: finalUrl,
          width,
          height,
          duration,
          originalSize,
          compressedSize,
          savedRatio,
          mimeType: actualMimeType,
          ext: getExtFromMime(actualMimeType)
        });
      };

      // Play video and record stream via canvas
      let hasStarted = false;
      let animId;

      const drawFrame = () => {
        if (video.ended || (hasStarted && video.currentTime >= duration - 0.05)) {
          cancelAnimationFrame(animId);
          if (mediaRecorder.state !== 'inactive') {
            mediaRecorder.stop();
          }
          return;
        }

        ctx.drawImage(video, 0, 0, width, height);

        // Progress callback
        if (duration > 0) {
          const progress = Math.min(Math.round((video.currentTime / duration) * 100), 99);
          onProgress(progress);
        }

        animId = requestAnimationFrame(drawFrame);
      };

      video.currentTime = 0;
      video.play().then(() => {
        hasStarted = true;
        mediaRecorder.start(100);
        drawFrame();
      }).catch((err) => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Failed to play video stream for compression: ' + err.message));
      });
    };

    video.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('浏览器无法解码该视频。请下载原格式，或使用服务端 FFmpeg 转为 MP4（常见于 3GP/AVI/MKV/HEVC）'));
    };
  });
}

/**
 * Video Spatial Crop & Time Trimming Engine (Canvas Slicing + Audio Track Preservation)
 * @param {File|Blob} fileOrBlob - Source video file or blob
 * @param {Object} options - { cropX, cropY, cropW, cropH, targetW, targetH, startTime, endTime, format, quality, fps, speedRate }
 * @param {Function} onProgress - (progress: number) => void
 */
async function cropAndTrimVideoInBrowser(fileOrBlob, options = {}, onProgress = () => {}) {
  const {
    cropX = 0,
    cropY = 0,
    cropW = 0,
    cropH = 0,
    targetW = 0,
    targetH = 0,
    startTime = 0,
    endTime = 0,
    quality = 0.88,
    format = 'mp4',
    fps = 30,
    speedRate = 1
  } = options;

  const normalizedSpeedRate = normalizeVideoSpeedRate(speedRate);

  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    const objectUrl = URL.createObjectURL(fileOrBlob);
    video.src = objectUrl;
    video.muted = true;
    video.playsInline = true;

    video.onloadedmetadata = () => {
      const vidNatW = video.videoWidth || 1280;
      const vidNatH = video.videoHeight || 720;
      const totalDuration = video.duration || 1;

      const clipStart = Math.max(0, Math.min(startTime, totalDuration - 0.2));
      const clipEnd = endTime > clipStart ? Math.min(endTime, totalDuration) : totalDuration;
      const clipDuration = Math.max(0.2, clipEnd - clipStart);
      const outputDuration = clipDuration / normalizedSpeedRate;

      // Natural slice coordinates bounded to video dimensions
      const natCropX = Math.max(0, Math.min(vidNatW - 10, cropX));
      const natCropY = Math.max(0, Math.min(vidNatH - 10, cropY));
      const natCropW = Math.max(10, Math.min(vidNatW - natCropX, cropW || vidNatW));
      const natCropH = Math.max(10, Math.min(vidNatH - natCropY, cropH || vidNatH));

      // Output resolution (defaults to natural crop width and height)
      // Ensure even width and height for H.264 / MP4 codec compatibility (odd dimensions cause blur/errors)
      let outW = targetW || natCropW;
      let outH = targetH || natCropH;
      if (outW % 2 !== 0) outW += 1;
      if (outH % 2 !== 0) outH += 1;

      // Ultra-HD High Bitrate (15 Mbps ~ 35 Mbps) for pristine, blur-free original master video quality
      let targetBitrate = Math.round(outW * outH * fps * 0.45 * (quality || 1.0));
      targetBitrate = Math.max(15000000, Math.min(35000000, targetBitrate));

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const canvasStream = canvas.captureStream(fps || 30);

      // Preserve audio track if available
      let finalStream = canvasStream;
      try {
        const nativeStream = video.captureStream ? video.captureStream() : (video.mozCaptureStream ? video.mozCaptureStream() : null);
        if (nativeStream && nativeStream.getAudioTracks().length > 0) {
          finalStream = new MediaStream([
            ...canvasStream.getVideoTracks(),
            ...nativeStream.getAudioTracks()
          ]);
        }
      } catch (e) {
        // Fallback to video only
      }

      // MIME type negotiation: Prioritize High-Profile MP4 / VP9 for razor-sharp clarity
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

      mediaRecorder.onerror = (errEvent) => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('MediaRecorder error during video crop'));
      };

      mediaRecorder.onstop = async () => {
        URL.revokeObjectURL(objectUrl);
        if (chunks.length === 0) {
          reject(new Error('Video cropping produced empty output'));
          return;
        }

        const resultBlob = new Blob(chunks, { type: mimeType });
        const finalUrl = URL.createObjectURL(resultBlob);
        let actualDuration = outputDuration;
        try {
          const resultMetadata = await readVideoMetadata(resultBlob);
          if (Number.isFinite(resultMetadata.duration) && resultMetadata.duration > 0) {
            actualDuration = resultMetadata.duration;
          }
        } catch (error) {
          // Some browsers cannot immediately probe a freshly recorded blob.
          // The requested duration remains a safe fallback in that case.
        }

        resolve({
          blob: resultBlob,
          url: finalUrl,
          width: outW,
          height: outH,
          duration: actualDuration,
          requestedDuration: outputDuration,
          sourceDuration: clipDuration,
          speedRate: normalizedSpeedRate,
          originalSize: fileOrBlob.size,
          compressedSize: resultBlob.size,
          mimeType,
          ext: getExtFromMime(mimeType)
        });
      };

      let hasStarted = false;
      let animId;
      let stopTimer;
      let seekHandled = false;

      const stopRecording = () => {
        if (!hasStarted) return;
        hasStarted = false;
        if (animId) cancelAnimationFrame(animId);
        if (stopTimer) clearTimeout(stopTimer);
        video.pause();
        if (mediaRecorder.state !== 'inactive') {
          mediaRecorder.stop();
        }
      };

      const onSeeked = async () => {
        if (seekHandled) return;
        seekHandled = true;
        video.removeEventListener('seeked', onSeeked);

        try {
          // Do not start MediaRecorder until playback has actually begun.
          // Otherwise autoplay/decoder startup latency becomes extra footage.
          video.playbackRate = normalizedSpeedRate;
          await video.play();
        } catch (err) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Failed to play video for cropping: ' + err.message));
          return;
        }

        ctx.drawImage(
          video,
          natCropX, natCropY, natCropW, natCropH,
          0, 0, outW, outH
        );

        const drawFrame = () => {
          if (!hasStarted) return;

          if (video.currentTime >= clipEnd || video.ended || video.paused) {
            stopRecording();
            return;
          }

          // Draw cropped rectangle from source video onto full output canvas
          ctx.drawImage(
            video,
            natCropX, natCropY, natCropW, natCropH,
            0, 0, outW, outH
          );

          // Progress calculation
          const played = Math.max(0, video.currentTime - clipStart);
          const progress = Math.min(Math.round((played / clipDuration) * 100), 99);
          onProgress(progress);

          animId = requestAnimationFrame(drawFrame);
        };

        mediaRecorder.start(100);
        hasStarted = true;
        // A wall-clock guard keeps background-tab throttling or sparse source
        // timestamps from extending the downloaded file past the chosen range.
        stopTimer = setTimeout(stopRecording, Math.ceil(outputDuration * 1000) + 250);
        drawFrame();
      };

      video.addEventListener('seeked', onSeeked);
      // Assign only after the listener is attached. Seeking to 0 from 0 does
      // not reliably emit `seeked` in every browser, so start directly there.
      if (Math.abs(video.currentTime - clipStart) < 0.01) {
        queueMicrotask(onSeeked);
      } else {
        video.currentTime = clipStart;
      }
    };

    video.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to load video file for cropping'));
    };
  });
}

export function normalizeVideoSpeedRate(speedRate) {
  const numericRate = Number(speedRate);
  if (!Number.isFinite(numericRate)) return 1;
  return Math.max(0.5, Math.min(2, numericRate));
}

async function cropAndTrimVideoWithFfmpegServer(fileOrBlob, options, onProgress) {
  const {
    cropX = 0,
    cropY = 0,
    cropW = 0,
    cropH = 0,
    startTime = 0,
    endTime = 0,
    quality = 0.88,
    speedRate = 1,
    fps = 30
  } = options;
  const normalizedSpeedRate = normalizeVideoSpeedRate(speedRate);
  const endpoint = new URL('/api/media/crop-video', window.location.origin);
  for (const [key, value] of Object.entries({
    cropX, cropY, cropW, cropH, startTime, endTime, quality, speedRate: normalizedSpeedRate, fps
  })) {
    endpoint.searchParams.set(key, String(value));
  }

  onProgress(5);
  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': fileOrBlob.type || 'application/octet-stream' },
      body: fileOrBlob
    });
  } catch (error) {
    throw new Error(`无法连接服务器 FFmpeg 裁剪服务：${error.message}`);
  }

  if (!response.ok) {
    throw await videoUploadError(response, '裁剪');
  }

  onProgress(90);
  const resultBlob = await response.blob();
  const resultMetadata = await readVideoMetadata(resultBlob);
  await waitForPlayableVideo(resultBlob);
  onProgress(100);

  return {
    blob: resultBlob,
    url: URL.createObjectURL(resultBlob),
    width: resultMetadata.width,
    height: resultMetadata.height,
    duration: resultMetadata.duration,
    requestedDuration: Math.max(0.2, endTime - startTime) / normalizedSpeedRate,
    sourceDuration: Math.max(0.2, endTime - startTime),
    speedRate: normalizedSpeedRate,
    originalSize: fileOrBlob.size,
    compressedSize: resultBlob.size,
    mimeType: resultBlob.type || 'video/mp4',
    ext: '.mp4',
    encoder: response.headers.get('X-Video-Encoder') || 'ffmpeg'
  };
}

export async function cropAndTrimVideo(fileOrBlob, options = {}, onProgress = () => {}) {
  if (options.engine === 'browser') {
    return cropAndTrimVideoInBrowser(fileOrBlob, options, onProgress);
  }

  try {
    return await cropAndTrimVideoWithFfmpegServer(fileOrBlob, options, onProgress);
  } catch (error) {
    console.warn('FFmpeg crop unavailable; falling back to browser rendering.', error);
    return cropAndTrimVideoInBrowser(fileOrBlob, options, onProgress);
  }
}
