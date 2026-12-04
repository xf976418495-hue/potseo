/**
 * 纯前端 HTML5 Video + Canvas 视频关键帧精准截取与多帧拼图工具
 */

export function createCompactFrameFingerprint(pixelData, width, height, sampleStep = 4) {
  const fingerprint = [];
  for (let y = 0; y < height; y += sampleStep) {
    for (let x = 0; x < width; x += sampleStep) {
      const offset = (y * width + x) * 4;
      fingerprint.push(pixelData[offset], pixelData[offset + 1], pixelData[offset + 2]);
    }
  }
  return Uint8Array.from(fingerprint);
}

export function normalizedFrameDifference(current, previous) {
  if (!previous || current.length !== previous.length) return 1;
  let difference = 0;
  for (let index = 0; index < current.length; index++) {
    difference += Math.abs(current[index] - previous[index]);
  }
  return difference / (current.length * 255);
}

export function findNearestFrameDifference(current, acceptedFingerprints) {
  if (!acceptedFingerprints.length) return 1;
  return acceptedFingerprints.reduce(
    (nearest, fingerprint) => Math.min(nearest, normalizedFrameDifference(current, fingerprint)),
    1
  );
}

export async function extractVideoFrames(videoFile, options = {}) {
  const {
    scanInterval = null,
    maxFrameGap = 2,
    changeThreshold = 0.025,
    significantChangeThreshold = 0.04,
    duplicateThreshold = 0.015,
    maxFrameWidth = 640
  } = options;

  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    const fileUrl = URL.createObjectURL(videoFile);
    video.src = fileUrl;

    video.onloadedmetadata = async () => {
      try {
        const duration = video.duration || 1;
        const effectiveScanInterval = Number.isFinite(scanInterval) && scanInterval > 0
          ? scanInterval
          : (duration <= 30 ? 0.2 : duration <= 60 ? 0.3 : 0.5);
        const frames = [];
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        const scale = Math.min(1, maxFrameWidth / (video.videoWidth || 640));
        const frameWidth = Math.round((video.videoWidth || 640) * scale);
        const frameHeight = Math.round((video.videoHeight || 360) * scale);
        const analysisCanvas = document.createElement('canvas');
        const analysisCtx = analysisCanvas.getContext('2d', { willReadFrequently: true });
        analysisCanvas.width = 48;
        analysisCanvas.height = Math.max(24, Math.round(48 * frameHeight / frameWidth));

        canvas.width = frameWidth;
        canvas.height = frameHeight;

        // 短视频提高扫描密度以捕捉一闪而过的动作；发送给 AI 前仍会去重并执行帧数上限。
        const timestamps = [];
        if (duration <= effectiveScanInterval) {
          timestamps.push(duration / 2);
        } else {
          for (let time = Math.min(0.1, duration / 2); time < duration; time += effectiveScanInterval) {
            timestamps.push(time);
          }
          const finalTime = Math.max(0, duration - 0.1);
          if (finalTime - timestamps[timestamps.length - 1] > 0.05) {
            timestamps.push(finalTime);
          }
        }

        let previousFingerprint = null;
        let lastKeptFingerprint = null;
        const acceptedFingerprints = [];
        let lastKeptTime = -Infinity;
        let duplicateFramesRemoved = 0;

        // 保留画面变化帧；即使变化不大，也至少每 2 秒保留一帧。
        for (const time of timestamps) {
          await new Promise((res) => {
            const onSeeked = () => {
              video.removeEventListener('seeked', onSeeked);
              res();
            };
            video.addEventListener('seeked', onSeeked);
            video.currentTime = time;
          });

          analysisCtx.drawImage(video, 0, 0, analysisCanvas.width, analysisCanvas.height);
          const pixels = analysisCtx.getImageData(0, 0, analysisCanvas.width, analysisCanvas.height).data;
          const fingerprint = createCompactFrameFingerprint(
            pixels,
            analysisCanvas.width,
            analysisCanvas.height
          );
          const difference = normalizedFrameDifference(fingerprint, previousFingerprint);
          const changeFromLastKept = normalizedFrameDifference(fingerprint, lastKeptFingerprint);
          const nearestKeptDifference = findNearestFrameDifference(fingerprint, acceptedFingerprints);
          const isDuplicate = acceptedFingerprints.length > 0 && nearestKeptDifference <= duplicateThreshold;
          const isFirstFrame = frames.length === 0;
          const isFinalFrame = time === timestamps[timestamps.length - 1];
          const isMeaningfulChange = difference >= changeThreshold
            || changeFromLastKept >= significantChangeThreshold;
          const isUsefulGapSample = time - lastKeptTime >= maxFrameGap
            && changeFromLastKept > duplicateThreshold;
          const shouldKeep = isFirstFrame
            || (!isDuplicate && (isMeaningfulChange || isUsefulGapSample || isFinalFrame));
          previousFingerprint = fingerprint;

          if (shouldKeep) {
            ctx.drawImage(video, 0, 0, frameWidth, frameHeight);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
            frames.push({
              time: Math.round(time * 10) / 10,
              dataUrl,
              score: Math.max(difference, changeFromLastKept),
              noveltyScore: nearestKeptDifference
            });
            acceptedFingerprints.push(fingerprint);
            lastKeptFingerprint = fingerprint;
            lastKeptTime = time;
          } else if (isDuplicate) {
            duplicateFramesRemoved += 1;
          }
        }

        // 预览图只负责展示抽帧概况；AI 会分批读取下面返回的全部独立高清帧。
        const previewFrames = frames.length <= 48
          ? frames
          : Array.from({ length: 48 }, (_, index) => frames[Math.round(index * (frames.length - 1) / 47)]);
        const gridCanvas = document.createElement('canvas');
        const cols = Math.min(6, previewFrames.length);
        const rows = Math.ceil(previewFrames.length / cols);
        const previewWidth = Math.min(240, frameWidth);
        const previewHeight = Math.round(frameHeight * previewWidth / frameWidth);
        gridCanvas.width = previewWidth * cols;
        gridCanvas.height = previewHeight * rows;
        const gridCtx = gridCanvas.getContext('2d');

        gridCtx.fillStyle = '#000000';
        gridCtx.fillRect(0, 0, gridCanvas.width, gridCanvas.height);

        for (let i = 0; i < previewFrames.length; i++) {
          const img = new Image();
          img.src = previewFrames[i].dataUrl;
          await new Promise(r => { img.onload = r; });
          const col = i % cols;
          const row = Math.floor(i / cols);
          gridCtx.drawImage(img, col * previewWidth, row * previewHeight, previewWidth, previewHeight);
          const label = `#${i + 1}  ${previewFrames[i].time.toFixed(1)}s`;
          gridCtx.font = `bold ${Math.max(12, Math.round(previewWidth * 0.065))}px sans-serif`;
          const labelWidth = gridCtx.measureText(label).width + 12;
          gridCtx.fillStyle = 'rgba(0, 0, 0, 0.78)';
          gridCtx.fillRect(col * previewWidth, row * previewHeight, labelWidth, Math.max(22, previewHeight * 0.16));
          gridCtx.fillStyle = '#ffffff';
          gridCtx.fillText(label, col * previewWidth + 6, row * previewHeight + Math.max(16, previewHeight * 0.115));
        }

        const gridDataUrl = gridCanvas.toDataURL('image/jpeg', 0.74);

        URL.revokeObjectURL(fileUrl);
        resolve({
          duration,
          // 预览 AI 实际收到的拼图，让用户能确认关键物体是否被采到。
          previewThumbnail: gridDataUrl,
          compositeGridDataUrl: gridDataUrl,
          frameDataUrls: frames.map(frame => frame.dataUrl),
          frameTimestamps: frames.map(frame => frame.time),
          frameScores: frames.map(frame => frame.score),
          frameNoveltyScores: frames.map(frame => frame.noveltyScore),
          framesCount: frames.length,
          scannedFramesCount: timestamps.length,
          duplicateFramesRemoved,
          overviewFrameCount: previewFrames.length
        });
      } catch (err) {
        URL.revokeObjectURL(fileUrl);
        reject(err);
      }
    };

    video.onerror = (e) => {
      URL.revokeObjectURL(fileUrl);
      reject(new Error('视频加载失败，请检查文件格式是否支持 (推荐 MP4 / WebM)'));
    };
  });
}

export async function processImageFile(imageFile) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxWidth = 1280;
        const scale = Math.min(1, maxWidth / img.width);
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
        resolve({
          dataUrl,
          width: img.width,
          height: img.height
        });
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(imageFile);
  });
}
