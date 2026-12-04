/**
 * 高清多图宫格矩阵拼贴引擎 (Image Grid & Collage Engine)
 * 支持 4 宫格 (2×2)、上下两分屏 (1×2)、左右两分屏 (2×1)、3 宫格、9 宫格 (3×3) 及长图拼贴
 */

import { getExtFromMime } from './imageCompressor';

export const IMAGE_GRID_LAYOUTS = [
  { id: '4-grid', label: '🔲 4 宫格 (2×2 矩阵)', slotCount: 4, desc: '经典 4 宫格小红书/短视频爆款封面' },
  { id: '2-grid-v', label: '↕️ 上下两分屏 (1×2)', slotCount: 2, desc: 'Before / After 垂直对比拼图' },
  { id: '2-grid-h', label: '↔️ 左右两分屏 (2×1)', slotCount: 2, desc: '双图左右并排对比' },
  { id: '3-grid', label: '⏹️ 3 宫格 (1大2小)', slotCount: 3, desc: '主图突出，两张副图补充' },
  { id: '9-grid', label: '🔢 9 宫格 (3×3 矩阵)', slotCount: 9, desc: '朋友圈/图文全景九宫格大图' }
];

export const IMAGE_GRID_RATIOS = [
  { id: '9:16', label: '9:16 竖屏 (短视频/小红书/Pinterest)', w: 1080, h: 1920 },
  { id: '1:1', label: '1:1 正方形 (Feed 社区/头图)', w: 1200, h: 1200 },
  { id: '4:3', label: '4:3 经典标准 (横)', w: 1440, h: 1080 },
  { id: '3:4', label: '3:4 竖屏电商/海报 (竖)', w: 1080, h: 1440 },
  { id: '3:2', label: '3:2 单反相机 (横)', w: 1620, h: 1080 },
  { id: '2:3', label: '2:3 单反相机 (竖)', w: 1080, h: 1620 },
  { id: '16:9', label: '16:9 横屏 (大图展示/Banner)', w: 1920, h: 1080 }
];

/**
 * 载入单张图片为 Image 元素
 */
function loadImage(source) {
  return new Promise((resolve, reject) => {
    if (!source) {
      resolve(null);
      return;
    }
    const img = new Image();
    const isBlobOrFile = source instanceof Blob || source instanceof File;
    const url = isBlobOrFile ? URL.createObjectURL(source) : source;

    img.onload = () => {
      if (isBlobOrFile) URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      if (isBlobOrFile) URL.revokeObjectURL(url);
      resolve(null); // 加载失败时静默返回空
    };
    img.src = url;
  });
}

/**
 * 合成多图宫格成片
 * @param {Array<File|Blob|string>} imageSources 图片列表
 * @param {Object} options 配置项
 * @returns {Promise<{blob: Blob, url: string, width: number, height: number, size: number, ext: string}>}
 */
export async function compositeMultiGridImage(imageSources = [], options = {}) {
  const {
    layout = '4-grid',
    aspectRatio = '9:16',
    gap = 8,
    padding = 12,
    borderRadius = 12,
    bgColor = '#0a0c12',
    labels = [],
    fitMode = 'cover', // 'cover' | 'contain'
    format = 'jpeg', // 'jpeg' | 'png' | 'webp'
    quality = 0.96
  } = options;

  // 1. 获取目标画布尺寸
  const ratioDef = IMAGE_GRID_RATIOS.find(r => r.id === aspectRatio) || IMAGE_GRID_RATIOS[0];
  const canvasW = ratioDef.w;
  const canvasH = ratioDef.h;

  // 2. 异步载入所有图片
  const loadedImages = await Promise.all(imageSources.map(s => loadImage(s)));

  // 3. 创建极清 Canvas
  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 4. 填充背景
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvasW, canvasH);

  // 5. 计算各格子的矩形区域
  const slotRects = calculateSlotRects(layout, canvasW, canvasH, gap, padding);

  // 6. 依次绘制每个格子
  for (let i = 0; i < slotRects.length; i++) {
    const rect = slotRects[i];
    const img = loadedImages[i];
    const label = labels[i] || '';

    // 绘制格子背景占位
    ctx.save();
    roundRectPath(ctx, rect.x, rect.y, rect.w, rect.h, borderRadius);
    ctx.clip();

    ctx.fillStyle = '#161822';
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

    if (img) {
      drawImageFitted(ctx, img, rect.x, rect.y, rect.w, rect.h, fitMode);
    } else {
      // 空白占位文字
      ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.font = `bold ${Math.max(16, Math.round(rect.h * 0.08))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`+ 空卡槽 ${i + 1}`, rect.x + rect.w / 2, rect.y + rect.h / 2);
    }

    ctx.restore();

    // 绘制角标标签 (如有)
    if (label && label.trim()) {
      drawSlotLabel(ctx, rect, label.trim(), borderRadius);
    }
  }

  // 7. 导出 Blob 与 URL
  let targetMime = 'image/jpeg';
  if (format === 'png') targetMime = 'image/png';
  if (format === 'webp') targetMime = 'image/webp';

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('多宫格图片合成失败'));
        return;
      }
      resolve({
        blob,
        url: URL.createObjectURL(blob),
        width: canvasW,
        height: canvasH,
        size: blob.size,
        ext: getExtFromMime(targetMime)
      });
    }, targetMime, quality);
  });
}

/**
 * 计算不同布局下的格子几何坐标
 */
function calculateSlotRects(layout, canvasW, canvasH, gap, padding) {
  const contentW = canvasW - padding * 2;
  const contentH = canvasH - padding * 2;
  const rects = [];

  switch (layout) {
    case '4-grid': {
      // 2行2列
      const cellW = (contentW - gap) / 2;
      const cellH = (contentH - gap) / 2;
      rects.push({ x: padding, y: padding, w: cellW, h: cellH });
      rects.push({ x: padding + cellW + gap, y: padding, w: cellW, h: cellH });
      rects.push({ x: padding, y: padding + cellH + gap, w: cellW, h: cellH });
      rects.push({ x: padding + cellW + gap, y: padding + cellH + gap, w: cellW, h: cellH });
      break;
    }
    case '2-grid-v': {
      // 上下两分屏
      const cellW = contentW;
      const cellH = (contentH - gap) / 2;
      rects.push({ x: padding, y: padding, w: cellW, h: cellH });
      rects.push({ x: padding, y: padding + cellH + gap, w: cellW, h: cellH });
      break;
    }
    case '2-grid-h': {
      // 左右两分屏
      const cellW = (contentW - gap) / 2;
      const cellH = contentH;
      rects.push({ x: padding, y: padding, w: cellW, h: cellH });
      rects.push({ x: padding + cellW + gap, y: padding, w: cellW, h: cellH });
      break;
    }
    case '3-grid': {
      // 上面1大图，下面2小图
      const topH = (contentH - gap) * 0.58;
      const botH = contentH - gap - topH;
      const botW = (contentW - gap) / 2;
      rects.push({ x: padding, y: padding, w: contentW, h: topH });
      rects.push({ x: padding, y: padding + topH + gap, w: botW, h: botH });
      rects.push({ x: padding + botW + gap, y: padding + topH + gap, w: botW, h: botH });
      break;
    }
    case '9-grid': {
      // 3行3列
      const cellW = (contentW - gap * 2) / 3;
      const cellH = (contentH - gap * 2) / 3;
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
          rects.push({
            x: padding + col * (cellW + gap),
            y: padding + row * (cellH + gap),
            w: cellW,
            h: cellH
          });
        }
      }
      break;
    }
    default: {
      rects.push({ x: padding, y: padding, w: contentW, h: contentH });
    }
  }

  return rects;
}

/**
 * 绘制圆角路径
 */
function roundRectPath(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.arcTo(x + width, y, x + width, y + r, r);
  ctx.lineTo(x + width, y + height - r);
  ctx.arcTo(x + width, y + height, x + width - r, y + height, r);
  ctx.lineTo(x + r, y + height);
  ctx.arcTo(x, y + height, x, y + height - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

/**
 * 按 Cover 或 Contain 模式将图片绘制到矩形区域
 */
function drawImageFitted(ctx, img, dx, dy, dw, dh, fitMode) {
  const nw = img.naturalWidth || img.width;
  const nh = img.naturalHeight || img.height;

  if (fitMode === 'contain') {
    const scale = Math.min(dw / nw, dh / nh);
    const renderW = nw * scale;
    const renderH = nh * scale;
    const offsetX = dx + (dw - renderW) / 2;
    const offsetY = dy + (dh - renderH) / 2;
    ctx.drawImage(img, 0, 0, nw, nh, offsetX, offsetY, renderW, renderH);
  } else {
    // cover 居中充满并裁剪
    const scale = Math.max(dw / nw, dh / nh);
    const srcW = dw / scale;
    const srcH = dh / scale;
    const sx = Math.max(0, (nw - srcW) / 2);
    const sy = Math.max(0, (nh - srcH) / 2);
    ctx.drawImage(img, sx, sy, srcW, srcH, dx, dy, dw, dh);
  }
}

/**
 * 绘制醒目的角标标签
 */
function drawSlotLabel(ctx, rect, labelText, borderRadius) {
  ctx.save();
  const fontSize = Math.max(14, Math.round(rect.h * 0.065));
  ctx.font = `bold ${fontSize}px "Outfit", "Inter", -apple-system, sans-serif`;

  const textMetrics = ctx.measureText(labelText);
  const tagPadX = Math.round(fontSize * 0.5);
  const tagPadY = Math.round(fontSize * 0.25);
  const tagW = textMetrics.width + tagPadX * 2;
  const tagH = fontSize + tagPadY * 2;

  const tagX = rect.x + Math.max(8, borderRadius * 0.6);
  const tagY = rect.y + Math.max(8, borderRadius * 0.6);

  // 标签背景胶囊
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, tagX, tagY, tagW, tagH, 6);
  ctx.fill();
  ctx.stroke();

  // 标签发光文字
  ctx.fillStyle = '#67e8f9';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(labelText, tagX + tagPadX, tagY + tagPadY + 1);

  ctx.restore();
}
