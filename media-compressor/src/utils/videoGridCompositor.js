/**
 * Multi-Grid Video Compositor Engine (Canvas 2-Grid / 4-Grid Multi-Stream Recording)
 * 100% Client-side local rendering at master-grade 20+ Mbps bitrate
 */

export async function compositeMultiGridVideo(videoSources, options = {}, onProgress = () => {}) {
  const {
    layout = '4-grid',          // '4-grid' (2x2) | '2-grid-v' (top/bottom) | '2-grid-h' (left/right)
    aspectRatio = '9:16',       // '9:16' (1080x1920) | '1:1' (1080x1080) | '16:9' (1920x1080)
    durationMode = 'shortest',  // 'shortest' | 'custom'
    customDuration = 10,
    audioSource = 'slot1',      // 'slot1' | 'slot2' | 'mute'
    showDividers = true,
    dividerColor = '#1e293b',
    dividerWidth = 3,
    labels = [],                // e.g. ['A', 'B', 'C', 'D']
    fps = 30,
    quality = 0.95,
    format = 'mp4'
  } = options;

  if (!videoSources || videoSources.length === 0) {
    throw new Error('请至少提供 1 个或多个视频源');
  }

  // 1. Determine Master Canvas Resolution
  let masterW = 1080;
  let masterH = 1920;
  if (aspectRatio === '1:1') {
    masterW = 1080;
    masterH = 1080;
  } else if (aspectRatio === '16:9') {
    masterW = 1920;
    masterH = 1080;
  }

  // 2. Compute Sub-Cell Coordinates for each slot
  let cellRects = [];
  if (layout === '4-grid') {
    const halfW = Math.floor(masterW / 2);
    const halfH = Math.floor(masterH / 2);
    cellRects = [
      { x: 0, y: 0, w: halfW, h: halfH },             // Slot 1: Top-Left
      { x: halfW, y: 0, w: halfW, h: halfH },         // Slot 2: Top-Right
      { x: 0, y: halfH, w: halfW, h: halfH },         // Slot 3: Bottom-Left
      { x: halfW, y: halfH, w: halfW, h: halfH }      // Slot 4: Bottom-Right
    ];
  } else if (layout === '2-grid-v') {
    const halfH = Math.floor(masterH / 2);
    cellRects = [
      { x: 0, y: 0, w: masterW, h: halfH },           // Slot 1: Top
      { x: 0, y: halfH, w: masterW, h: halfH }        // Slot 2: Bottom
    ];
  } else {
    // 2-grid-h
    const halfW = Math.floor(masterW / 2);
    cellRects = [
      { x: 0, y: 0, w: halfW, h: masterH },           // Slot 1: Left
      { x: halfW, y: 0, w: halfW, h: masterH }        // Slot 2: Right
    ];
  }

  // 3. Load & Initialize all Video Elements in parallel
  const videoElements = [];
  const objectUrls = [];

  const loadVideo = (src, index) => {
    return new Promise((resolve, reject) => {
      const vid = document.createElement('video');
      const url = src instanceof File || src instanceof Blob ? URL.createObjectURL(src) : (src.previewUrl || src);
      objectUrls.push(url);
      vid.src = url;
      vid.muted = true;
      vid.playsInline = true;
      vid.crossOrigin = 'anonymous';

      vid.onloadedmetadata = () => {
        resolve({
          vid,
          index,
          duration: vid.duration || 5,
          width: vid.videoWidth || 1280,
          height: vid.videoHeight || 720
        });
      };
      vid.onerror = () => {
        reject(new Error(`视频卡槽 [${index + 1}] 载入失败`));
      };
    });
  };

  const loadedVideoInfos = await Promise.all(
    videoSources.slice(0, cellRects.length).map((src, idx) => loadVideo(src, idx))
  );

  loadedVideoInfos.forEach(info => videoElements.push(info.vid));

  // 4. Calculate Composite Output Duration
  const durations = loadedVideoInfos.map(i => i.duration);
  let totalClipDuration = Math.min(...durations);
  if (durationMode === 'custom' && customDuration > 0) {
    totalClipDuration = customDuration;
  }
  totalClipDuration = Math.max(1.0, totalClipDuration);

  // 5. Setup Master Canvas & Bitrate
  const canvas = document.createElement('canvas');
  canvas.width = masterW;
  canvas.height = masterH;
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const canvasStream = canvas.captureStream(fps);

  // 6. Audio Track Preservation (from selected slot)
  let finalStream = canvasStream;
  if (audioSource !== 'mute') {
    const audioIdx = audioSource === 'slot2' && videoElements[1] ? 1 : 0;
    const targetAudioVid = videoElements[audioIdx];
    try {
      const nativeStream = targetAudioVid.captureStream ? targetAudioVid.captureStream() : (targetAudioVid.mozCaptureStream ? targetAudioVid.mozCaptureStream() : null);
      if (nativeStream && nativeStream.getAudioTracks().length > 0) {
        finalStream = new MediaStream([
          ...canvasStream.getVideoTracks(),
          ...nativeStream.getAudioTracks()
        ]);
      }
    } catch (e) {
      console.warn('Audio capture failed, falling back to video stream only:', e);
    }
  }

  // 7. MIME type & High-Bitrate (20 Mbps ~ 35 Mbps)
  let mimeType = 'video/webm';
  if (format === 'mp4') {
    if (MediaRecorder.isTypeSupported('video/mp4;codecs=avc1.640028')) {
      mimeType = 'video/mp4;codecs=avc1.640028';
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
  }

  let targetBitrate = Math.round(masterW * masterH * fps * 0.45 * (quality || 1.0));
  targetBitrate = Math.max(18000000, Math.min(38000000, targetBitrate));

  return new Promise((resolve, reject) => {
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
      cleanup();
      reject(new Error('MediaRecorder error during grid video composition'));
    };

    mediaRecorder.onstop = () => {
      cleanup();
      if (chunks.length === 0) {
        reject(new Error('多宫格视频合成输出为空'));
        return;
      }

      const resultBlob = new Blob(chunks, { type: mimeType });
      const finalUrl = URL.createObjectURL(resultBlob);

      resolve({
        blob: resultBlob,
        url: finalUrl,
        width: masterW,
        height: masterH,
        duration: totalClipDuration,
        size: resultBlob.size,
        mimeType,
        layout,
        aspectRatio,
        ext: mimeType.includes('mp4') ? '.mp4' : '.webm'
      });
    };

    const cleanup = () => {
      objectUrls.forEach(url => URL.revokeObjectURL(url));
    };

    // Helper: Draw single video with aspect-fill center crop inside cell
    const drawVideoToCell = (vid, rect) => {
      const vw = vid.videoWidth || 1280;
      const vh = vid.videoHeight || 720;
      const cellAspect = rect.w / rect.h;
      const vidAspect = vw / vh;

      let sx, sy, sw, sh;
      if (vidAspect > cellAspect) {
        // Video is wider than cell: crop left & right
        sh = vh;
        sw = Math.round(vh * cellAspect);
        sx = Math.round((vw - sw) / 2);
        sy = 0;
      } else {
        // Video is taller than cell: crop top & bottom
        sw = vw;
        sh = Math.round(vw / cellAspect);
        sx = 0;
        sy = Math.round((vh - sh) / 2);
      }

      ctx.drawImage(vid, sx, sy, sw, sh, rect.x, rect.y, rect.w, rect.h);
    };

    // Helper: Draw Dividers and Labels
    const drawOverlays = () => {
      // 1. Dividers
      if (showDividers && dividerWidth > 0) {
        ctx.fillStyle = dividerColor || '#1e293b';
        if (layout === '4-grid') {
          const halfW = Math.floor(masterW / 2);
          const halfH = Math.floor(masterH / 2);
          // Vertical Line
          ctx.fillRect(halfW - Math.floor(dividerWidth / 2), 0, dividerWidth, masterH);
          // Horizontal Line
          ctx.fillRect(0, halfH - Math.floor(dividerWidth / 2), masterW, dividerWidth);
        } else if (layout === '2-grid-v') {
          const halfH = Math.floor(masterH / 2);
          ctx.fillRect(0, halfH - Math.floor(dividerWidth / 2), masterW, dividerWidth);
        } else if (layout === '2-grid-h') {
          const halfW = Math.floor(masterW / 2);
          ctx.fillRect(halfW - Math.floor(dividerWidth / 2), 0, dividerWidth, masterH);
        }
      }

      // 2. Corner Labels (e.g. A, B, C, D or custom)
      if (labels && labels.length > 0) {
        labels.forEach((label, idx) => {
          if (!label || !cellRects[idx]) return;
          const rect = cellRects[idx];
          const tagX = rect.x + 20;
          const tagY = rect.y + 20;

          // Draw Badge Background
          ctx.save();
          ctx.font = 'bold 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          const textMetrics = ctx.measureText(label);
          const bgW = textMetrics.width + 24;
          const bgH = 38;

          ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
          ctx.beginPath();
          ctx.roundRect(tagX, tagY, bgW, bgH, 8);
          ctx.fill();

          ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
          ctx.lineWidth = 1;
          ctx.stroke();

          // Draw Text
          ctx.fillStyle = '#ffffff';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, tagX + 12, tagY + bgH / 2);
          ctx.restore();
        });
      }
    };

    // 8. Start Synchronous Playback & Recording
    videoElements.forEach(vid => {
      vid.currentTime = 0;
    });

    const playPromises = videoElements.map(vid => vid.play());

    Promise.all(playPromises).then(() => {
      mediaRecorder.start(100);

      const startTime = performance.now();
      let animId;

      const renderLoop = () => {
        const elapsed = (performance.now() - startTime) / 1000;

        if (elapsed >= totalClipDuration) {
          cancelAnimationFrame(animId);
          videoElements.forEach(vid => vid.pause());
          if (mediaRecorder.state !== 'inactive') {
            mediaRecorder.stop();
          }
          return;
        }

        // Draw each video cell
        cellRects.forEach((rect, idx) => {
          const vid = videoElements[idx];
          if (vid) {
            // Loop video if it ended before total duration
            if (vid.ended) {
              vid.currentTime = 0;
              vid.play().catch(() => {});
            }
            drawVideoToCell(vid, rect);
          } else {
            // Empty placeholder cell
            ctx.fillStyle = '#0a0c10';
            ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
          }
        });

        // Draw dividers and labels
        drawOverlays();

        // Progress
        const prog = Math.min(Math.round((elapsed / totalClipDuration) * 100), 99);
        onProgress(prog);

        animId = requestAnimationFrame(renderLoop);
      };

      animId = requestAnimationFrame(renderLoop);
    }).catch(err => {
      cleanup();
      reject(new Error('无法同步启动多路视频流播放: ' + err.message));
    });
  });
}
