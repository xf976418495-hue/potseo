/**
 * 智能去水印与 Delogo 修复引擎
 * 支持掩码画笔 (Mask Inpaint)、矩形选区 (Box Inpaint)、仿制图章 (Clone Stamp)、高斯模糊及视频动态 Delogo
 * 搭载零接缝泊松融合与真实胶片微质感合成算法 (Poisson Texture Synthesis)
 */

import { getExtFromMime } from './imageCompressor';
import { expandBinaryMask, getAdaptiveMaskExpansion, getMaskBounds } from './inpaintMask';

/**
 * 图像去水印修复主函数
 */
export async function removeImageWatermarks(imageSource, payload = {}, options = {}) {
  const {
    method = 'inpaint',
    rects = [],
    maskCanvas = null,
    cloneSource = null,
    blurRadius = 16,
    mosaicSize = 14
  } = payload;

  return new Promise((resolve, reject) => {
    const img = new Image();
    const isBlobOrFile = imageSource instanceof Blob || imageSource instanceof File;
    const objectUrl = isBlobOrFile ? URL.createObjectURL(imageSource) : imageSource;

    img.onload = () => {
      if (isBlobOrFile) URL.revokeObjectURL(objectUrl);

      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      // 1. 绘制底图
      ctx.drawImage(img, 0, 0, width, height);

      // 2. 仿制图章模式
      if (method === 'clone' && cloneSource) {
        applyCloneStamp(ctx, cloneSource, width, height);
      } 
      // 3. 合并画笔掩码与矩形选区，避免切换工具后漏处理其中一组水印
      else if (maskCanvas || (rects && rects.length > 0)) {
        const mCanvas = document.createElement('canvas');
        mCanvas.width = width;
        mCanvas.height = height;
        const mCtx = mCanvas.getContext('2d');

        if (maskCanvas) {
          mCtx.drawImage(maskCanvas, 0, 0, width, height);
        }
        if (rects && rects.length > 0) {
          mCtx.fillStyle = '#ff0000';
          for (const rawRect of rects) {
            mCtx.fillRect(rawRect.x, rawRect.y, rawRect.width, rawRect.height);
          }
        }

        applyMaskInpaint(ctx, mCanvas, width, height, method, blurRadius, mosaicSize);
      }

      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error('去水印图像生成失败'));
          return;
        }
        resolve({
          blob,
          url: URL.createObjectURL(blob),
          width,
          height,
          size: blob.size,
          ext: '.jpg'
        });
      }, 'image/jpeg', 0.98);
    };

    img.onerror = (err) => {
      if (isBlobOrFile) URL.revokeObjectURL(objectUrl);
      reject(new Error('无法加载待处理图片: ' + (err.message || '格式不支持')));
    };

    img.src = objectUrl;
  });
}

function applyCloneStamp(ctx, cloneInfo, canvasW, canvasH) {
  const { sx, sy, dx, dy, width, height, feather = 12 } = cloneInfo;
  
  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = width;
  tempCanvas.height = height;
  const tCtx = tempCanvas.getContext('2d');

  tCtx.drawImage(ctx.canvas, sx, sy, width, height, 0, 0, width, height);

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = width;
  maskCanvas.height = height;
  const mCtx = maskCanvas.getContext('2d');

  mCtx.fillStyle = '#ffffff';
  mCtx.fillRect(feather, feather, width - feather * 2, height - feather * 2);
  mCtx.filter = `blur(${feather}px)`;
  mCtx.drawImage(maskCanvas, 0, 0);

  tCtx.globalCompositeOperation = 'destination-in';
  tCtx.drawImage(maskCanvas, 0, 0);

  ctx.save();
  ctx.drawImage(tempCanvas, dx, dy);
  ctx.restore();
}

function applyMaskInpaint(ctx, maskCanvas, canvasW, canvasH, method, blurRadius, mosaicSize) {
  const origImgData = ctx.getImageData(0, 0, canvasW, canvasH);
  const origData = origImgData.data;
  const workingData = new Uint8ClampedArray(origData);

  const maskData = maskCanvas.getContext('2d').getImageData(0, 0, canvasW, canvasH).data;

  let mask = new Uint8Array(canvasW * canvasH);

  for (let y = 0; y < canvasH; y++) {
    for (let x = 0; x < canvasW; x++) {
      const idx = (y * canvasW + x) * 4;
      if (maskData[idx + 3] > 15 || maskData[idx] > 20) {
        mask[y * canvasW + x] = 1;
      }
    }
  }

  const initialBounds = getMaskBounds(mask, canvasW, canvasH);
  if (initialBounds.count === 0) return;

  const maskExpansion = getAdaptiveMaskExpansion(canvasW, canvasH);
  mask = expandBinaryMask(mask, canvasW, canvasH, maskExpansion);
  const { minX, maxX, minY, maxY } = getMaskBounds(mask, canvasW, canvasH);

  const pad = 48;
  const bx = Math.max(0, minX - pad);
  const by = Math.max(0, minY - pad);
  const bw = Math.min(canvasW - bx, (maxX - minX + 1) + pad * 2);
  const bh = Math.min(canvasH - by, (maxY - minY + 1) + pad * 2);

  if (method === 'blur') {
    blurRegion(ctx, minX, minY, maxX - minX + 1, maxY - minY + 1, blurRadius);
    return;
  }
  if (method === 'mosaic') {
    mosaicRegion(ctx, minX, minY, maxX - minX + 1, maxY - minY + 1, mosaicSize);
    return;
  }

  // 收集边界与真实高频纹理
  const borderPixels = [];
  const textureSamples = [];

  for (let y = by; y < by + bh; y++) {
    for (let x = bx; x < bx + bw; x++) {
      if (mask[y * canvasW + x] === 0) {
        const idx = (y * canvasW + x) * 4;
        const lum = 0.299 * origData[idx] + 0.587 * origData[idx + 1] + 0.114 * origData[idx + 2];

        if (hasHoleNeighbor(mask, x, y, canvasW, canvasH)) {
          borderPixels.push({ x, y, r: origData[idx], g: origData[idx + 1], b: origData[idx + 2], lum });
        }

        if (x > 0 && x < canvasW - 1 && y > 0 && y < canvasH - 1) {
          const idxL = (y * canvasW + (x - 1)) * 4;
          const idxR = (y * canvasW + (x + 1)) * 4;
          const avgL = (origData[idxL] + origData[idxR]) / 2;
          textureSamples.push(origData[idx] - avgL);
        }
      }
    }
  }

  if (borderPixels.length === 0) return;

  let noiseVariance = 0;
  if (textureSamples.length > 0) {
    const sumSq = textureSamples.reduce((acc, v) => acc + v * v, 0);
    noiseVariance = Math.sqrt(sumSq / textureSamples.length);
  }
  const textureIntensity = Math.min(6.0, Math.max(1.2, noiseVariance * 0.8));

  // 逐层波前修补
  let frontier = [];
  for (let y = by; y < by + bh; y++) {
    for (let x = bx; x < bx + bw; x++) {
      if (mask[y * canvasW + x] === 1 && hasCleanNeighbor(mask, x, y, canvasW, canvasH)) {
        frontier.push({ x, y });
      }
    }
  }

  const searchR = 14;
  let iterations = 0;

  const maxIterations = Math.max(160, Math.ceil(Math.max(maxX - minX + 1, maxY - minY + 1) / 2) + 2);
  while (frontier.length > 0 && iterations < maxIterations) {
    iterations++;
    const nextFrontier = [];

    for (let i = 0; i < frontier.length; i++) {
      const { x, y } = frontier[i];
      if (mask[y * canvasW + x] !== 1) continue;

      const guideLum = getClosestBorderLum(borderPixels, x, y);
      let rSum = 0, gSum = 0, bSum = 0, wSum = 0;

      for (let dy = -searchR; dy <= searchR; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= canvasH) continue;

        for (let dx = -searchR; dx <= searchR; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= canvasW) continue;

          if (mask[ny * canvasW + nx] === 0 || mask[ny * canvasW + nx] === 2) {
            const distSq = dx * dx + dy * dy;
            if (distSq <= searchR * searchR) {
              const pIdx = (ny * canvasW + nx) * 4;
              const sampleLum = 0.299 * workingData[pIdx] + 0.587 * workingData[pIdx + 1] + 0.114 * workingData[pIdx + 2];

              const lumDiff = Math.abs(sampleLum - guideLum);
              const lumWeight = 1 / (1 + (lumDiff / 32) ** 2);
              const dirWeight = 1.0 + (Math.abs(dx) / (Math.abs(dy) + 1)) * 0.4;
              const spatialWeight = 1 / Math.pow(distSq + 1, 1.2);
              const weight = spatialWeight * lumWeight * dirWeight;

              rSum += workingData[pIdx] * weight;
              gSum += workingData[pIdx + 1] * weight;
              bSum += workingData[pIdx + 2] * weight;
              wSum += weight;
            }
          }
        }
      }

      if (wSum > 0) {
        const curIdx = (y * canvasW + x) * 4;
        const organicNoise = (Math.random() - 0.5) * textureIntensity * 2.0;

        workingData[curIdx] = Math.max(0, Math.min(255, Math.round(rSum / wSum + organicNoise)));
        workingData[curIdx + 1] = Math.max(0, Math.min(255, Math.round(gSum / wSum + organicNoise)));
        workingData[curIdx + 2] = Math.max(0, Math.min(255, Math.round(bSum / wSum + organicNoise)));
        mask[y * canvasW + x] = 2;

        for (let ny = y - 1; ny <= y + 1; ny++) {
          for (let nx = x - 1; nx <= x + 1; nx++) {
            if (nx >= 0 && nx < canvasW && ny >= 0 && ny < canvasH && mask[ny * canvasW + nx] === 1) {
              nextFrontier.push({ x: nx, y: ny });
            }
          }
        }
      }
    }

    frontier = nextFrontier;
  }

  // 泊松残差扩散
  const errorR = new Float32Array(canvasW * canvasH);
  const errorG = new Float32Array(canvasW * canvasH);
  const errorB = new Float32Array(canvasW * canvasH);

  for (let i = 0; i < borderPixels.length; i++) {
    const bp = borderPixels[i];
    const idx = (bp.y * canvasW + bp.x) * 4;
    errorR[bp.y * canvasW + bp.x] = origData[idx] - workingData[idx];
    errorG[bp.y * canvasW + bp.x] = origData[idx + 1] - workingData[idx + 1];
    errorB[bp.y * canvasW + bp.x] = origData[idx + 2] - workingData[idx + 2];
  }

  for (let pass = 0; pass < 28; pass++) {
    for (let y = by; y < by + bh; y++) {
      for (let x = bx; x < bx + bw; x++) {
        if (mask[y * canvasW + x] === 2) {
          const eIdx = y * canvasW + x;
          let sumR = 0, sumG = 0, sumB = 0, count = 0;
          if (x > 0) { sumR += errorR[eIdx - 1]; sumG += errorG[eIdx - 1]; sumB += errorB[eIdx - 1]; count++; }
          if (x < canvasW - 1) { sumR += errorR[eIdx + 1]; sumG += errorG[eIdx + 1]; sumB += errorB[eIdx + 1]; count++; }
          if (y > 0) { sumR += errorR[eIdx - canvasW]; sumG += errorG[eIdx - canvasW]; sumB += errorB[eIdx - canvasW]; count++; }
          if (y < canvasH - 1) { sumR += errorR[eIdx + canvasW]; sumG += errorG[eIdx + canvasW]; sumB += errorB[eIdx + canvasW]; count++; }
          if (count > 0) {
            errorR[eIdx] = sumR / count;
            errorG[eIdx] = sumG / count;
            errorB[eIdx] = sumB / count;
          }
        }
      }
    }
  }

  const outImgData = ctx.createImageData(canvasW, canvasH);
  const outData = outImgData.data;

  for (let y = 0; y < canvasH; y++) {
    for (let x = 0; x < canvasW; x++) {
      const idx = (y * canvasW + x) * 4;
      if (mask[y * canvasW + x] === 2) {
        const eIdx = y * canvasW + x;
        outData[idx] = Math.max(0, Math.min(255, Math.round(workingData[idx] + errorR[eIdx])));
        outData[idx + 1] = Math.max(0, Math.min(255, Math.round(workingData[idx + 1] + errorG[eIdx])));
        outData[idx + 2] = Math.max(0, Math.min(255, Math.round(workingData[idx + 2] + errorB[eIdx])));
        outData[idx + 3] = 255;
      } else {
        outData[idx] = origData[idx];
        outData[idx + 1] = origData[idx + 1];
        outData[idx + 2] = origData[idx + 2];
        outData[idx + 3] = origData[idx + 3];
      }
    }
  }

  ctx.putImageData(outImgData, 0, 0);
  const featherRadius = Math.max(3, Math.min(8, maskExpansion - 2));
  cosineFeathering(ctx, origImgData, mask, bx, by, bw, bh, canvasW, canvasH, featherRadius);
}

function hasHoleNeighbor(mask, x, y, w, h) {
  for (let dy = -1; dy <= 1; dy++) {
    const ny = y + dy;
    if (ny < 0 || ny >= h) continue;
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      if (nx < 0 || nx >= w) continue;
      if (mask[ny * w + nx] === 1 || mask[ny * w + nx] === 2) return true;
    }
  }
  return false;
}

function hasCleanNeighbor(mask, x, y, w, h) {
  for (let dy = -1; dy <= 1; dy++) {
    const ny = y + dy;
    if (ny < 0 || ny >= h) continue;
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      if (nx < 0 || nx >= w) continue;
      if (mask[ny * w + nx] === 0 || mask[ny * w + nx] === 2) return true;
    }
  }
  return false;
}

function getClosestBorderLum(borderPixels, x, y) {
  let minDistSq = Infinity;
  let closestLum = 128;
  const step = Math.max(1, Math.floor(borderPixels.length / 60));
  for (let i = 0; i < borderPixels.length; i += step) {
    const bp = borderPixels[i];
    const dx = x - bp.x;
    const dy = y - bp.y;
    const distSq = dx * dx + dy * dy;
    if (distSq < minDistSq) {
      minDistSq = distSq;
      closestLum = bp.lum;
    }
  }
  return closestLum;
}

function cosineFeathering(ctx, origImgData, mask, bx, by, bw, bh, cw, ch, featherRadius = 10) {
  const currentImgData = ctx.getImageData(0, 0, cw, ch);
  const cur = currentImgData.data;
  const orig = origImgData.data;

  for (let y = by; y < by + bh; y++) {
    for (let x = bx; x < bx + bw; x++) {
      if (mask[y * cw + x] === 2) {
        const dist = getMinDistToClean(mask, x, y, cw, ch, featherRadius);
        if (dist < featherRadius) {
          const t = dist / featherRadius;
          const alpha = 0.5 - 0.5 * Math.cos(Math.PI * t);

          const idx = (y * cw + x) * 4;
          cur[idx] = Math.round(orig[idx] * (1 - alpha) + cur[idx] * alpha);
          cur[idx + 1] = Math.round(orig[idx + 1] * (1 - alpha) + cur[idx + 1] * alpha);
          cur[idx + 2] = Math.round(orig[idx + 2] * (1 - alpha) + cur[idx + 2] * alpha);
        }
      }
    }
  }

  ctx.putImageData(currentImgData, 0, 0);
}

function getMinDistToClean(mask, x, y, w, h, maxR) {
  let minDist = maxR;
  for (let dy = -maxR; dy <= maxR; dy++) {
    const ny = y + dy;
    if (ny < 0 || ny >= h) continue;
    for (let dx = -maxR; dx <= maxR; dx++) {
      const nx = x + dx;
      if (nx < 0 || nx >= w) continue;
      if (mask[ny * w + nx] === 0) {
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < minDist) minDist = d;
      }
    }
  }
  return minDist;
}

function blurRegion(ctx, x, y, w, h, radius = 16) {
  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = w;
  tempCanvas.height = h;
  const tCtx = tempCanvas.getContext('2d');
  tCtx.drawImage(ctx.canvas, x, y, w, h, 0, 0, w, h);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.filter = `blur(${radius}px)`;
  ctx.drawImage(tempCanvas, -radius, -radius, w + radius * 2, h + radius * 2, x, y, w, h);
  ctx.restore();
}

function mosaicRegion(ctx, x, y, w, h, blockSize = 14) {
  const imgData = ctx.getImageData(x, y, w, h);
  const data = imgData.data;

  for (let py = 0; py < h; py += blockSize) {
    for (let px = 0; px < w; px += blockSize) {
      const sampleX = Math.min(px + Math.floor(blockSize / 2), w - 1);
      const sampleY = Math.min(py + Math.floor(blockSize / 2), h - 1);
      const sampleIdx = (sampleY * w + sampleX) * 4;

      const r = data[sampleIdx];
      const g = data[sampleIdx + 1];
      const b = data[sampleIdx + 2];
      const a = data[sampleIdx + 3];

      for (let by = py; by < Math.min(py + blockSize, h); by++) {
        for (let bx = px; bx < Math.min(px + blockSize, w); bx++) {
          const idx = (by * w + bx) * 4;
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = a;
        }
      }
    }
  }

  ctx.putImageData(imgData, x, y);
}

/**
 * 视频动态去水印 (Delogo)
 */
export async function removeVideoWatermarks(videoSource, options = {}, onProgress = () => {}) {
  const {
    rects = [],
    method = 'blur',
    blurRadius = 18,
    mosaicSize = 16,
    startTime = 0,
    endTime = 0,
    quality = 1.0,
    fps = 30
  } = options;

  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.playsInline = true;
    video.autoplay = false;

    const isBlobOrFile = videoSource instanceof Blob || videoSource instanceof File;
    const objectUrl = isBlobOrFile ? URL.createObjectURL(videoSource) : videoSource;
    video.src = objectUrl;

    video.onloadedmetadata = async () => {
      const vidW = video.videoWidth || 1280;
      const vidH = video.videoHeight || 720;
      const dur = video.duration || 10;
      const renderStart = Math.max(0, startTime);
      const renderEnd = (endTime > renderStart && endTime <= dur) ? endTime : dur;
      const totalRenderDuration = Math.max(0.1, renderEnd - renderStart);

      const canvas = document.createElement('canvas');
      canvas.width = vidW;
      canvas.height = vidH;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      let audioTrack = null;
      try {
        if (video.captureStream || video.mozCaptureStream) {
          const rawStream = (video.captureStream || video.mozCaptureStream).call(video);
          const tracks = rawStream.getAudioTracks();
          if (tracks && tracks.length > 0) {
            audioTrack = tracks[0];
          }
        }
      } catch (e) {
        console.warn('Could not extract audio track:', e);
      }

      const stream = canvas.captureStream(fps);
      if (audioTrack) {
        stream.addTrack(audioTrack);
      }

      const bitrate = quality >= 1.0 ? 20000000 : 12000000;
      let mimeType = 'video/mp4; codecs="avc1.42E01E, mp4a.40.2"';
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = 'video/mp4';
        if (!MediaRecorder.isTypeSupported(mimeType)) {
          mimeType = 'video/webm; codecs=vp9';
          if (!MediaRecorder.isTypeSupported(mimeType)) {
            mimeType = 'video/webm';
          }
        }
      }

      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: bitrate
      });

      const chunks = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = () => {
        const resultBlob = new Blob(chunks, { type: chunks[0]?.type || mimeType });
        const resultUrl = URL.createObjectURL(resultBlob);
        if (isBlobOrFile) URL.revokeObjectURL(objectUrl);

        resolve({
          blob: resultBlob,
          url: resultUrl,
          width: vidW,
          height: vidH,
          duration: totalRenderDuration,
          size: resultBlob.size,
          ext: getExtFromMime(resultBlob.type)
        });
      };

      video.currentTime = renderStart;
      video.muted = false;

      video.onseeked = () => {
        video.onseeked = null;
        recorder.start(100);
        video.play();

        const intervalTime = 1000 / fps;
        const renderTimer = setInterval(() => {
          if (video.paused || video.ended || video.currentTime >= renderEnd) {
            clearInterval(renderTimer);
            video.pause();
            if (recorder.state !== 'inactive') {
              recorder.stop();
            }
            onProgress(100);
            return;
          }

          ctx.drawImage(video, 0, 0, vidW, vidH);

          for (const rawRect of rects) {
            const rx = Math.max(0, Math.min(vidW - 1, Math.round(rawRect.x)));
            const ry = Math.max(0, Math.min(vidH - 1, Math.round(rawRect.y)));
            const rw = Math.max(2, Math.min(vidW - rx, Math.round(rawRect.width)));
            const rh = Math.max(2, Math.min(vidH - ry, Math.round(rawRect.height)));

            if (method === 'blur') {
              blurRegion(ctx, rx, ry, rw, rh, blurRadius);
            } else if (method === 'mosaic') {
              mosaicRegion(ctx, rx, ry, rw, rh, mosaicSize);
            }
          }

          const progress = Math.min(99, Math.round(((video.currentTime - renderStart) / totalRenderDuration) * 100));
          onProgress(progress);
        }, intervalTime);
      };
    };

    video.onerror = (err) => {
      if (isBlobOrFile) URL.revokeObjectURL(objectUrl);
      reject(new Error('视频载入或解析失败: ' + (err.message || '格式不支持')));
    };
  });
}
