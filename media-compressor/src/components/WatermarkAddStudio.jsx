import React, { useState, useEffect, useRef } from 'react';
import JSZip from 'jszip';
import { extractExifDate, formatDate } from '../utils/exifParser';

// 9 宫格锚点配置
const ANCHOR_POINTS = [
  { id: 'top-left', label: '↖ 左上', xAlign: 'left', yAlign: 'top' },
  { id: 'top-center', label: '↑ 中上', xAlign: 'center', yAlign: 'top' },
  { id: 'top-right', label: '↗ 右上', xAlign: 'right', yAlign: 'top' },
  { id: 'middle-left', label: '← 左中', xAlign: 'left', yAlign: 'middle' },
  { id: 'center', label: '┼ 正中', xAlign: 'center', yAlign: 'middle' },
  { id: 'middle-right', label: '→ 右中', xAlign: 'right', yAlign: 'middle' },
  { id: 'bottom-left', label: '↙ 左下', xAlign: 'left', yAlign: 'bottom' },
  { id: 'bottom-center', label: '↓ 中下', xAlign: 'center', yAlign: 'bottom' },
  { id: 'bottom-right', label: '↘ 右下', xAlign: 'right', yAlign: 'bottom' },
];

// 预设配色
const COLOR_PRESETS = [
  { label: '胶片复古橙', color: '#ff9900', border: '#000000' },
  { label: '纯白极简', color: '#ffffff', border: '#000000' },
  { label: '曜石酷黑', color: '#111827', border: '#ffffff' },
  { label: '荧光薄荷', color: '#10b981', border: '#064e3b' },
  { label: '落日樱粉', color: '#f43f5e', border: '#881337' },
  { label: '柠檬晶黄', color: '#fbbf24', border: '#78350f' },
];

const createWatermarkLayer = (overrides = {}) => ({
  id: `watermark_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  mode: 'date_only',
  dateFormat: 'YYYY-MM-DD',
  dateSource: 'exif',
  customDateValue: new Date().toISOString().slice(0, 10),
  customText: '© 版权所有',
  compoundTitle: 'PHOTO BY CREATOR',
  watermarkImage: null,
  imageWatermarkLayout: 'single',
  imageWatermarkSize: 22,
  imageWatermarkAngle: 0,
  anchor: 'bottom-right',
  positionX: 88,
  positionY: 90,
  tileDensity: 180,
  tileAngle: -25,
  fontSizePercent: 3.6,
  fontFamily: 'monospace',
  textColor: '#ff9900',
  opacity: 90,
  hasOutline: true,
  outlineColor: '#000000',
  hasShadow: true,
  hasBgCapsule: false,
  bgCapsuleColor: 'rgba(0,0,0,0.5)',
  ...overrides
});

export default function WatermarkAddStudio({ externalMedia, onSendToCompressor }) {
  // 图片列表
  const [imageList, setImageList] = useState([]);
  const [selectedIndex, setSelectedIndex] = useState(0);

  // 多水印图层：所有控件只编辑当前选中图层，预览与导出会合成全部图层。
  const [watermarks, setWatermarks] = useState(() => [createWatermarkLayer()]);
  const [activeWatermarkId, setActiveWatermarkId] = useState(() => null);
  const activeWatermark = watermarks.find(layer => layer.id === activeWatermarkId) || watermarks[0];

  useEffect(() => {
    if (!activeWatermarkId && watermarks[0]) setActiveWatermarkId(watermarks[0].id);
  }, [activeWatermarkId, watermarks]);

  const updateActiveWatermark = (patch) => {
    if (!activeWatermark) return;
    setWatermarks(prev => prev.map(layer => layer.id === activeWatermark.id ? { ...layer, ...patch } : layer));
  };

  const {
    mode, dateFormat, dateSource, customDateValue, customText, compoundTitle,
    watermarkImage, imageWatermarkLayout, imageWatermarkSize, imageWatermarkAngle,
    anchor, positionX, positionY, tileDensity, tileAngle, fontSizePercent, fontFamily,
    textColor, opacity, hasOutline, outlineColor, hasShadow, hasBgCapsule, bgCapsuleColor
  } = activeWatermark || createWatermarkLayer({ id: 'empty' });

  const setMode = value => updateActiveWatermark({ mode: value });
  const setDateFormat = value => updateActiveWatermark({ dateFormat: value });
  const setDateSource = value => updateActiveWatermark({ dateSource: value });
  const setCustomDateValue = value => updateActiveWatermark({ customDateValue: value });
  const setCustomText = value => updateActiveWatermark({ customText: value });
  const setCompoundTitle = value => updateActiveWatermark({ compoundTitle: value });
  const setWatermarkImage = value => updateActiveWatermark({ watermarkImage: value });
  const setImageWatermarkLayout = value => updateActiveWatermark({ imageWatermarkLayout: value });
  const setImageWatermarkSize = value => updateActiveWatermark({ imageWatermarkSize: value });
  const setImageWatermarkAngle = value => updateActiveWatermark({ imageWatermarkAngle: value });
  const setTileDensity = value => updateActiveWatermark({ tileDensity: value });
  const setTileAngle = value => updateActiveWatermark({ tileAngle: value });
  const setFontSizePercent = value => updateActiveWatermark({ fontSizePercent: value });
  const setFontFamily = value => updateActiveWatermark({ fontFamily: value });
  const setTextColor = value => updateActiveWatermark({ textColor: value });
  const setOpacity = value => updateActiveWatermark({ opacity: value });
  const setHasOutline = value => updateActiveWatermark({ hasOutline: value });
  const setOutlineColor = value => updateActiveWatermark({ outlineColor: value });
  const setHasShadow = value => updateActiveWatermark({ hasShadow: value });
  const setHasBgCapsule = value => updateActiveWatermark({ hasBgCapsule: value });

  // 渲染与批量处理状态
  const [isBatchProcessing, setIsBatchProcessing] = useState(false);
  const [processProgress, setProcessProgress] = useState(0);
  const [processedResults, setProcessedResults] = useState([]);
  const [isZipping, setIsZipping] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const dragCounterRef = useRef(0);

  useEffect(() => {
    // 图层或图片列表变更后，旧的批量结果已不再对应当前预览。
    setProcessedResults(prev => prev.length > 0 ? [] : prev);
  }, [watermarks, imageList]);

  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);
  const watermarkFileInputRef = useRef(null);
  const watermarkUrlsRef = useRef(new Set());
  const isDraggingRef = useRef(false);

  useEffect(() => () => {
    watermarkUrlsRef.current.forEach(url => URL.revokeObjectURL(url));
    watermarkUrlsRef.current.clear();
  }, []);

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current += 1;
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
      setIsDragOver(true);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
    if (!isDragOver) {
      setIsDragOver(true);
    }
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setIsDragOver(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDragOver(false);
    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length > 0) {
      handleImportFiles(files);
    }
  };

  // 初始化或导入外部媒体
  useEffect(() => {
    if (externalMedia) {
      handleImportFiles([externalMedia.file || externalMedia]);
    }
  }, [externalMedia]);

  // 处理文件导入
  const handleImportFiles = async (files) => {
    if (!files || files.length === 0) return;

    const newItems = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file.type && !file.type.startsWith('image/')) continue;

      const previewUrl = URL.createObjectURL(file);
      const exifDate = await extractExifDate(file);

      newItems.push({
        id: `${Date.now()}_${i}_${Math.random().toString(36).substr(2, 5)}`,
        file,
        name: file.name,
        size: file.size,
        previewUrl,
        exifDate: exifDate || new Date(),
        hasExif: !!exifDate
      });
    }

    if (newItems.length > 0) {
      setImageList(prev => [...prev, ...newItems]);
      if (imageList.length === 0) {
        setSelectedIndex(0);
      }
    }
  };

  const handleWatermarkImageImport = (file) => {
    if (!file) return;
    if (file.type && !file.type.startsWith('image/')) {
      alert('请选择 PNG、JPG、WebP、SVG 等图片文件作为水印。');
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      watermarkUrlsRef.current.add(previewUrl);
      setWatermarkImage({ file, name: file.name, previewUrl, image });
      setMode('image_logo');
    };
    image.onerror = () => {
      URL.revokeObjectURL(previewUrl);
      alert('水印图片读取失败，请换一张图片后重试。');
    };
    image.src = previewUrl;
  };

  const clearWatermarkImage = () => {
    setWatermarkImage(null);
  };

  const addWatermarkLayer = () => {
    const next = createWatermarkLayer({
      mode: 'text_only',
      customText: `© 新水印 ${watermarks.length + 1}`,
      positionX: 50,
      positionY: 50
    });
    setWatermarks(prev => [...prev, next]);
    setActiveWatermarkId(next.id);
  };

  const duplicateActiveWatermark = () => {
    if (!activeWatermark) return;
    const { id: _sourceId, ...copyableConfig } = activeWatermark;
    const next = createWatermarkLayer({
      ...copyableConfig,
      positionX: Math.min(96, (activeWatermark.positionX ?? 50) + 4),
      positionY: Math.min(96, (activeWatermark.positionY ?? 50) + 4)
    });
    setWatermarks(prev => [...prev, next]);
    setActiveWatermarkId(next.id);
  };

  const removeActiveWatermark = () => {
    if (!activeWatermark || watermarks.length <= 1) return;
    const index = watermarks.findIndex(layer => layer.id === activeWatermark.id);
    const remaining = watermarks.filter(layer => layer.id !== activeWatermark.id);
    setWatermarks(remaining);
    setActiveWatermarkId(remaining[Math.min(index, remaining.length - 1)].id);
  };

  const applyAnchor = (anchorId) => {
    const point = ANCHOR_POINTS.find(item => item.id === anchorId) || ANCHOR_POINTS[4];
    const positionMap = { left: 10, center: 50, right: 90, top: 10, middle: 50, bottom: 90 };
    updateActiveWatermark({
      anchor: anchorId,
      positionX: positionMap[point.xAlign],
      positionY: positionMap[point.yAlign]
    });
  };

  const currentImage = imageList[selectedIndex] || null;

  // 获取当前图片应显示的文字内容
  const getRenderText = (item, index = 0, layer = activeWatermark) => {
    if (!item) return '';

    const { dateSource, customDateValue, dateFormat, mode, customText, compoundTitle } = layer;

    let dateObj = item.exifDate || new Date();
    if (dateSource === 'today') {
      dateObj = new Date();
    } else if (dateSource === 'custom' && customDateValue) {
      dateObj = new Date(customDateValue);
    }

    const formattedDate = formatDate(dateObj, dateFormat);
    const fileNameWithoutExt = item.name ? item.name.substring(0, item.name.lastIndexOf('.')) || item.name : '';
    const seqStr = String(index + 1).padStart(2, '0');

    if (mode === 'date_only') {
      return formattedDate;
    } else if (mode === 'text_only' || mode === 'tile_repeat') {
      return customText
        .replace(/\{date\}/gi, formattedDate)
        .replace(/\{filename\}/gi, fileNameWithoutExt)
        .replace(/\{seq\}/gi, seqStr);
    } else if (mode === 'compound') {
      const title = compoundTitle
        .replace(/\{filename\}/gi, fileNameWithoutExt)
        .replace(/\{seq\}/gi, seqStr);
      return `${title}\n${formattedDate}`;
    }
    return formattedDate;
  };

  // 绘制一个水印图层，多个图层按列表顺序叠加。
  const drawWatermarkLayer = (ctx, w, h, item, index, layer) => {
    const {
      mode, watermarkImage, imageWatermarkLayout, imageWatermarkSize, imageWatermarkAngle,
      positionX, positionY, tileDensity, tileAngle, fontSizePercent, fontFamily, textColor,
      opacity, hasOutline, outlineColor, hasShadow, hasBgCapsule, bgCapsuleColor
    } = layer;
    const minDim = Math.min(w, h);

    // 2. 图片 / LOGO 水印
    if (mode === 'image_logo') {
      const logo = watermarkImage?.image;
      if (!logo) return;

      const logoWidth = Math.max(12, (minDim * imageWatermarkSize) / 100);
      const logoHeight = logoWidth * ((logo.naturalHeight || logo.height) / (logo.naturalWidth || logo.width));
      const rad = (imageWatermarkAngle * Math.PI) / 180;

      ctx.save();
      ctx.globalAlpha = opacity / 100;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      if (imageWatermarkLayout === 'tile') {
        const cellX = logoWidth + Math.max(24, (minDim * tileDensity) / 600);
        const cellY = logoHeight + Math.max(24, (minDim * tileDensity) / 600);
        const diag = Math.sqrt(w * w + h * h);
        ctx.translate(w / 2, h / 2);
        ctx.rotate(rad);
        for (let y = -diag; y <= diag; y += cellY) {
          for (let x = -diag; x <= diag; x += cellX) {
            ctx.drawImage(logo, x - logoWidth / 2, y - logoHeight / 2, logoWidth, logoHeight);
          }
        }
      } else {
        const centerX = (w * positionX) / 100;
        const centerY = (h * positionY) / 100;

        ctx.translate(centerX, centerY);
        ctx.rotate(rad);
        ctx.drawImage(logo, -logoWidth / 2, -logoHeight / 2, logoWidth, logoHeight);
      }
      ctx.restore();
      return;
    }

    // 3. 准备水印文字与字号
    const text = getRenderText(item, index, layer);
    if (!text) return;

    const fontSize = Math.max(14, Math.round((minDim * fontSizePercent) / 100));

    // 字体样式
    let resolvedFont = `${fontSize}px sans-serif`;
    if (fontFamily === 'monospace') {
      resolvedFont = `700 ${fontSize}px "Courier New", Courier, monospace`;
    } else if (fontFamily === 'serif') {
      resolvedFont = `italic 600 ${fontSize}px "Times New Roman", Georgia, serif`;
    } else if (fontFamily === 'cursive') {
      resolvedFont = `600 ${fontSize}px "Brush Script MT", cursive, sans-serif`;
    } else {
      resolvedFont = `600 ${fontSize}px "Segoe UI", -apple-system, Roboto, sans-serif`;
    }

    ctx.font = resolvedFont;
    ctx.globalAlpha = opacity / 100;
    ctx.fillStyle = textColor;
    ctx.textBaseline = 'middle';

    // 3. 全屏平铺防盗模式
    if (mode === 'tile_repeat') {
      ctx.save();
      const density = Math.max(100, Math.round((minDim * (tileDensity / 600))));
      const rad = (tileAngle * Math.PI) / 180;
      
      const diag = Math.sqrt(w * w + h * h);
      ctx.translate(w / 2, h / 2);
      ctx.rotate(rad);

      for (let y = -diag; y <= diag; y += density) {
        for (let x = -diag; x <= diag; x += density * 1.8) {
          if (hasShadow) {
            ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
            ctx.shadowBlur = 4;
            ctx.shadowOffsetX = 1;
            ctx.shadowOffsetY = 1;
          }
          if (hasOutline) {
            ctx.strokeStyle = outlineColor;
            ctx.lineWidth = Math.max(2, fontSize * 0.08);
            ctx.strokeText(text, x, y);
          }
          ctx.fillText(text, x, y);
        }
      }
      ctx.restore();
      return;
    }

    // 4. 常规单点/双行排版模式
    const lines = text.split('\n');
    const lineHeight = fontSize * 1.25;
    const totalTextHeight = lines.length * lineHeight;
    
    // 计算多行最大宽度
    let maxLineWidth = 0;
    lines.forEach(l => {
      const metric = ctx.measureText(l);
      if (metric.width > maxLineWidth) maxLineWidth = metric.width;
    });

    // 自由坐标以百分比存储，因此对不同分辨率的批量图片也能保持相同相对位置。
    const targetX = (w * positionX) / 100;
    const targetY = (h * positionY) / 100 - totalTextHeight / 2 + lineHeight / 2;
    const textAlign = 'center';

    // 绘制胶囊背景底框
    if (hasBgCapsule) {
      ctx.save();
      const capPadX = fontSize * 0.5;
      const capPadY = fontSize * 0.3;
      let bgX = targetX;
      if (textAlign === 'center') bgX = targetX - maxLineWidth / 2 - capPadX;
      else if (textAlign === 'right') bgX = targetX - maxLineWidth - capPadX;
      else bgX = targetX - capPadX;

      const bgY = targetY - lineHeight / 2 - capPadY;
      const bgW = maxLineWidth + capPadX * 2;
      const bgH = totalTextHeight + capPadY * 2;
      const radius = Math.min(8, fontSize * 0.3);

      ctx.fillStyle = bgCapsuleColor;
      ctx.beginPath();
      ctx.roundRect(bgX, bgY, bgW, bgH, radius);
      ctx.fill();
      ctx.restore();
    }

    // 绘制文字
    ctx.textAlign = textAlign;
    lines.forEach((line, i) => {
      const curY = targetY + i * lineHeight;

      if (hasShadow) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
        ctx.shadowBlur = Math.max(3, fontSize * 0.1);
        ctx.shadowOffsetX = Math.max(1, fontSize * 0.05);
        ctx.shadowOffsetY = Math.max(1, fontSize * 0.05);
      } else {
        ctx.shadowColor = 'transparent';
      }

      if (hasOutline) {
        ctx.strokeStyle = outlineColor;
        ctx.lineWidth = Math.max(2, fontSize * 0.09);
        ctx.lineJoin = 'round';
        ctx.strokeText(line, targetX, curY);
      }

      ctx.fillText(line, targetX, curY);
    });

    ctx.globalAlpha = 1.0;
  };

  const drawWatermarkOnCanvas = (canvas, img, item, index) => {
    if (!canvas || !img) return;
    const ctx = canvas.getContext('2d');
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    canvas.width = w;
    canvas.height = h;
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = 1;
    ctx.drawImage(img, 0, 0, w, h);
    watermarks.forEach(layer => {
      ctx.save();
      drawWatermarkLayer(ctx, w, h, item, index, layer);
      ctx.restore();
    });
    ctx.globalAlpha = 1;
  };

  // 实时重新渲染当前预览
  useEffect(() => {
    if (!currentImage) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      drawWatermarkOnCanvas(canvasRef.current, img, currentImage, selectedIndex);
    };
    img.src = currentImage.previewUrl;
  }, [
    currentImage,
    selectedIndex,
    watermarks
  ]);

  // 画布上直接拖拽当前水印图层，位置以百分比保存。
  const handleCanvasMouseDown = (e) => {
    if (mode === 'tile_repeat' || (mode === 'image_logo' && imageWatermarkLayout === 'tile')) return;
    isDraggingRef.current = true;
    updateOffsetByMouse(e);
  };

  const handleCanvasMouseMove = (e) => {
    if (!isDraggingRef.current || mode === 'tile_repeat' || (mode === 'image_logo' && imageWatermarkLayout === 'tile')) return;
    updateOffsetByMouse(e);
  };

  const handleCanvasMouseUp = () => {
    isDraggingRef.current = false;
  };

  const updateOffsetByMouse = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    const pctX = Math.min(98, Math.max(2, Number(((clickX / rect.width) * 100).toFixed(1))));
    const pctY = Math.min(98, Math.max(2, Number(((clickY / rect.height) * 100).toFixed(1))));
    updateActiveWatermark({ positionX: pctX, positionY: pctY, anchor: 'free' });
  };

  // 单张下载当前预览图
  const handleDownloadSingle = () => {
    const canvas = canvasRef.current;
    if (!canvas || !currentImage) return;

    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const baseName = currentImage.name.substring(0, currentImage.name.lastIndexOf('.')) || currentImage.name;
      a.href = url;
      a.download = `${baseName}_watermarked.jpg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 'image/jpeg', 0.95);
  };

  // 批量全量生成
  const handleBatchProcessAll = async () => {
    if (imageList.length === 0) return;

    setIsBatchProcessing(true);
    setProcessProgress(0);
    setProcessedResults([]);

    const results = [];
    const offCanvas = document.createElement('canvas');

    for (let i = 0; i < imageList.length; i++) {
      const item = imageList[i];
      try {
        const blob = await new Promise((resolve, reject) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            drawWatermarkOnCanvas(offCanvas, img, item, i);
            offCanvas.toBlob((b) => {
              if (b) resolve(b);
              else reject(new Error('Canvas toBlob failed'));
            }, 'image/jpeg', 0.95);
          };
          img.onerror = reject;
          img.src = item.previewUrl;
        });

        results.push({
          id: item.id,
          name: item.name,
          blob,
          url: URL.createObjectURL(blob),
          size: blob.size
        });
      } catch (err) {
        console.error(`处理第 ${i + 1} 张图片失败:`, err);
      }

      setProcessProgress(Math.round(((i + 1) / imageList.length) * 100));
    }

    setProcessedResults(results);
    setIsBatchProcessing(false);
  };

  // 一键打包为 ZIP 下载
  const handleDownloadZip = async () => {
    if (processedResults.length === 0) return;
    setIsZipping(true);

    try {
      const zip = new JSZip();
      processedResults.forEach((item, index) => {
        const baseName = item.name.substring(0, item.name.lastIndexOf('.')) || item.name;
        const seq = String(index + 1).padStart(2, '0');
        const filename = `${baseName}_stamp_${seq}.jpg`;
        zip.file(filename, item.blob);
      });

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(zipBlob);
      a.download = `watermark_photos_${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      alert('打包 ZIP 失败: ' + err.message);
    } finally {
      setIsZipping(false);
    }
  };

  // 移除单张图片
  const handleRemoveImage = (indexToRemove, e) => {
    e.stopPropagation();
    setImageList(prev => prev.filter((_, idx) => idx !== indexToRemove));
    if (selectedIndex >= indexToRemove && selectedIndex > 0) {
      setSelectedIndex(selectedIndex - 1);
    }
  };

  return (
    <div className="watermark-add-studio" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* 顶部快速操作与导入横幅 */}
      <div className="glass-panel" style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '16px',
        background: 'linear-gradient(135deg, rgba(255, 153, 0, 0.08) 0%, rgba(99, 102, 241, 0.08) 100%)',
        border: '1px solid rgba(255, 153, 0, 0.25)'
      }}>
        <div>
          <h3 style={{ fontSize: '17px', fontWeight: '700', color: '#fff', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', margin: 0 }}>
            <span>✍️ 图片批量加日期、文字与图片水印工坊</span>
            <span style={{ fontSize: '12px', padding: '2px 8px', borderRadius: '12px', background: 'rgba(255, 153, 0, 0.2)', color: '#ffb74d', fontWeight: '600' }}>
              无损原图直出 · EXIF拍摄时间提取
            </span>
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--color-text-main)', marginTop: '4px', margin: 0 }}>
            支持同时载入多张照片，智能提取拍摄日期，也可批量叠加透明 PNG / WebP / JPG / SVG LOGO、版权文字与自增序号。
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <input
            type="file"
            ref={fileInputRef}
            style={{ display: 'none' }}
            multiple
            accept="image/*"
            onChange={(e) => {
              handleImportFiles(Array.from(e.target.files || []));
              e.target.value = '';
            }}
          />
          <button
            className="btn btn-primary"
            onClick={() => fileInputRef.current?.click()}
            style={{ background: 'linear-gradient(135deg, #ff9900 0%, #f59e0b 100%)', border: 'none' }}
          >
            ➕ 批量添加图片 ({imageList.length})
          </button>
          {imageList.length > 0 && (
            <button
              className="btn btn-secondary"
              onClick={() => {
                if (confirm('确认清空当前所有导入的图片吗？')) {
                  setImageList([]);
                  setProcessedResults([]);
                }
              }}
            >
              🧹 全部清空
            </button>
          )}
        </div>
      </div>

      {imageList.length > 0 && (
        <div className="glass-panel watermark-export-bar" aria-label="水印处理与下载">
          <div role="status" aria-live="polite" className="watermark-export-status">
            <strong>{isBatchProcessing ? `正在加水印 ${processProgress}%` : processedResults.length > 0 ? `✓ 已完成 ${processedResults.length} 张，点击下载 ZIP` : `已导入 ${imageList.length} 张图片`}</strong>
            <span>{processedResults.length > 0 ? '修改水印后，请重新批量处理再下载。' : '调整水印 → 批量加水印 → 下载 ZIP 压缩包'}</span>
          </div>
          <div className="watermark-export-actions">
            <button className="btn btn-secondary" onClick={handleBatchProcessAll}
              disabled={isBatchProcessing || isZipping || watermarks.some(layer => layer.mode === 'image_logo' && !layer.watermarkImage)}>
              {isBatchProcessing ? `正在处理 ${processProgress}%` : '① 批量加水印'}
            </button>
            <button className="btn btn-primary watermark-download-button" onClick={handleDownloadZip}
              disabled={processedResults.length === 0 || isBatchProcessing || isZipping}>
              {isZipping ? '正在打包 ZIP…' : `② 下载 ZIP 压缩包${processedResults.length > 0 ? `（${processedResults.length} 张）` : ''}`}
            </button>
          </div>
        </div>
      )}

      {imageList.length === 0 ? (
        /* 空状态上传区域 */
        <div
          onClick={() => fileInputRef.current?.click()}
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`glass-panel dropzone ${isDragOver ? 'active' : ''}`}
          style={{
            border: '2px dashed rgba(255, 153, 0, 0.4)',
            padding: '60px 20px',
            textAlign: 'center',
            cursor: 'pointer',
            borderRadius: '16px',
            background: isDragOver ? 'rgba(255, 153, 0, 0.12)' : 'rgba(255, 255, 255, 0.02)',
            boxShadow: isDragOver ? '0 0 30px rgba(255, 153, 0, 0.4)' : 'none',
            transition: 'all 0.3s ease'
          }}
        >
          <div style={{ fontSize: '48px', marginBottom: '12px' }}>📅</div>
          <h4 style={{ fontSize: '18px', fontWeight: '600', color: '#fff', marginBottom: '8px' }}>
            {isDragOver ? '释放鼠标立即载入照片' : '点击或将照片批量拖拽至此处'}
          </h4>
          <p style={{ fontSize: '14px', color: 'var(--color-text-muted)', maxWidth: '460px', margin: '0 auto 16px auto' }}>
            支持 JPG、PNG、WebP 等常见图片格式。系统会自动读取照片文件内部的 EXIF 拍摄时间并转换为日期戳。
          </p>
          <button className="btn btn-primary" style={{ background: 'linear-gradient(135deg, #ff9900 0%, #f59e0b 100%)', border: 'none' }}>
            📂 选择本地照片
          </button>
        </div>
      ) : (
        /* 主工作区：左侧控制参数，右侧画布预览，下方图片列表 */
        <div className="watermark-workspace">
          
          {/* 左侧：水印配置面板 */}
          <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '18px', maxHeight: '820px', overflowY: 'auto' }}>
            {/* 水印图层管理 */}
            <div style={{ background: 'rgba(255, 153, 0, 0.06)', padding: '12px', borderRadius: '10px', border: '1px solid rgba(255, 153, 0, 0.24)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '9px' }}>
                <label style={{ fontSize: '13px', fontWeight: '700', color: '#ffb74d' }}>🧱 水印图层 ({watermarks.length})</label>
                <div style={{ display: 'flex', gap: '5px' }}>
                  <button className="btn btn-secondary btn-sm" onClick={duplicateActiveWatermark} title="复制当前水印">复制</button>
                  <button className="btn btn-primary btn-sm" onClick={addWatermarkLayer} style={{ background: '#ff9900', border: 'none' }}>＋ 添加水印</button>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '150px', overflowY: 'auto' }}>
                {watermarks.map((layer, index) => {
                  const modeNames = { date_only: '日期戳', text_only: '文字', compound: '双行文字', tile_repeat: '文字平铺', image_logo: '图片 / LOGO' };
                  const detail = layer.mode === 'image_logo'
                    ? (layer.watermarkImage?.name || '尚未上传图片')
                    : (layer.mode === 'date_only' ? layer.dateFormat : (layer.mode === 'compound' ? layer.compoundTitle : layer.customText));
                  return (
                    <button
                      key={layer.id}
                      className={`btn btn-sm ${activeWatermark?.id === layer.id ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => setActiveWatermarkId(layer.id)}
                      style={{
                        width: '100%', display: 'flex', alignItems: 'center', gap: '8px', textAlign: 'left',
                        ...(activeWatermark?.id === layer.id ? { background: '#ff9900', border: 'none' } : {})
                      }}
                    >
                      <span style={{ flex: '0 0 auto', fontWeight: 800 }}>#{index + 1}</span>
                      <span style={{ minWidth: 0, flex: 1 }}>
                        <span style={{ display: 'block', fontWeight: 700 }}>{modeNames[layer.mode]}</span>
                        <span title={detail} style={{ display: 'block', fontSize: '10px', opacity: 0.75, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{detail}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px' }}>
                <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>点选图层后再编辑或拖动</span>
                <button className="btn btn-secondary btn-sm" onClick={removeActiveWatermark} disabled={watermarks.length <= 1}>🗑 删除当前</button>
              </div>
            </div>

            {/* 1. 模式选择 */}
            <div>
              <label style={{ fontSize: '13px', fontWeight: '700', color: '#fff', marginBottom: '8px', display: 'block' }}>
                📌 1. 水印内容类型
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <button
                  className={`btn ${mode === 'date_only' ? 'btn-primary' : 'btn-secondary'} btn-sm`}
                  onClick={() => setMode('date_only')}
                  style={mode === 'date_only' ? { background: '#ff9900', border: 'none' } : {}}
                >
                  📅 纯日期戳 (EXIF)
                </button>
                <button
                  className={`btn ${mode === 'text_only' ? 'btn-primary' : 'btn-secondary'} btn-sm`}
                  onClick={() => setMode('text_only')}
                  style={mode === 'text_only' ? { background: '#ff9900', border: 'none' } : {}}
                >
                  ✍️ 自定义文字
                </button>
                <button
                  className={`btn ${mode === 'compound' ? 'btn-primary' : 'btn-secondary'} btn-sm`}
                  onClick={() => setMode('compound')}
                  style={mode === 'compound' ? { background: '#ff9900', border: 'none' } : {}}
                >
                  🔤 双行(标题+日期)
                </button>
                <button
                  className={`btn ${mode === 'tile_repeat' ? 'btn-primary' : 'btn-secondary'} btn-sm`}
                  onClick={() => setMode('tile_repeat')}
                  style={mode === 'tile_repeat' ? { background: '#ff9900', border: 'none' } : {}}
                >
                  🛡️ 全屏防盗平铺
                </button>
                <button
                  className={`btn ${mode === 'image_logo' ? 'btn-primary' : 'btn-secondary'} btn-sm`}
                  onClick={() => setMode('image_logo')}
                  style={{
                    gridColumn: '1 / -1',
                    ...(mode === 'image_logo' ? { background: '#ff9900', border: 'none' } : {})
                  }}
                >
                  🖼️ 图片 / LOGO 水印
                </button>
              </div>
            </div>

            {/* 2. 日期专属配置 (当处于日期模式或复合模式时展示) */}
            {(mode === 'date_only' || mode === 'compound') && (
              <div style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '12px', borderRadius: '8px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
                <label style={{ fontSize: '13px', fontWeight: '700', color: '#ffb74d', marginBottom: '8px', display: 'block' }}>
                  🗓️ 日期源与展示格式
                </label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div>
                    <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>日期提取源：</span>
                    <select
                      className="form-select"
                      style={{ width: '100%', marginTop: '4px' }}
                      value={dateSource}
                      onChange={(e) => setDateSource(e.target.value)}
                    >
                      <option value="exif">📷 优先提取照片拍摄时间 (EXIF)</option>
                      <option value="today">⏱️ 使用今天当前日期</option>
                      <option value="custom">✏️ 指定统一固定日期</option>
                    </select>
                  </div>

                  {dateSource === 'custom' && (
                    <input
                      type="date"
                      className="form-input"
                      value={customDateValue}
                      onChange={(e) => setCustomDateValue(e.target.value)}
                    />
                  )}

                  <div>
                    <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>日期显示格式：</span>
                    <select
                      className="form-select"
                      style={{ width: '100%', marginTop: '4px' }}
                      value={dateFormat}
                      onChange={(e) => setDateFormat(e.target.value)}
                    >
                      <option value="YYYY-MM-DD">标准破折号 (2026-08-19)</option>
                      <option value="YYYY.MM.DD">标准点号 (2026.08.19)</option>
                      <option value="YYYY/MM/DD">标准斜杠 (2026/08/19)</option>
                      <option value="YYYY年MM月DD日">中文格式 (2026年08月19日)</option>
                      <option value="retro_camera">🎞️ 经典胶片相机 ('26 08 19)</option>
                      <option value="retro_camera_time">🎞️ 胶片相机带时间 ('26 08 19 14:05)</option>
                      <option value="date_and_time">日期与分秒 (2026-08-19 14:05)</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* 3. 文本输入 (文字模式/复合模式/平铺模式) */}
            {(mode === 'text_only' || mode === 'tile_repeat') && (
              <div>
                <label style={{ fontSize: '13px', fontWeight: '700', color: '#fff', marginBottom: '6px', display: 'block' }}>
                  ✍️ 水印文本 (支持变量: {'{filename}'}, {'{seq}'}, {'{date}'})
                </label>
                <input
                  type="text"
                  className="form-input"
                  value={customText}
                  onChange={(e) => setCustomText(e.target.value)}
                  placeholder="例如: © 摄影版权所有 {seq}"
                  style={{ width: '100%' }}
                />
              </div>
            )}

            {mode === 'compound' && (
              <div>
                <label style={{ fontSize: '13px', fontWeight: '700', color: '#fff', marginBottom: '6px', display: 'block' }}>
                  🏷️ 第一行主标题文本
                </label>
                <input
                  type="text"
                  className="form-input"
                  value={compoundTitle}
                  onChange={(e) => setCompoundTitle(e.target.value)}
                  placeholder="例如: SHOT ON IPHONE / 摄影师署名"
                  style={{ width: '100%' }}
                />
              </div>
            )}

            {mode === 'image_logo' && (
              <div style={{ background: 'rgba(255, 153, 0, 0.06)', padding: '12px', borderRadius: '8px', border: '1px solid rgba(255, 153, 0, 0.22)' }}>
                <label style={{ fontSize: '13px', fontWeight: '700', color: '#ffb74d', marginBottom: '8px', display: 'block' }}>
                  🖼️ 上传图片水印
                </label>
                <input
                  ref={watermarkFileInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    handleWatermarkImageImport(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />

                {watermarkImage ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
                    <div style={{ width: '72px', height: '56px', borderRadius: '6px', background: 'repeating-conic-gradient(#d1d5db 0 25%, #fff 0 50%) 50% / 12px 12px', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                      <img src={watermarkImage.previewUrl} alt="当前图片水印" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div title={watermarkImage.name} style={{ color: '#fff', fontSize: '12px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{watermarkImage.name}</div>
                      <div style={{ display: 'flex', gap: '6px', marginTop: '5px' }}>
                        <button className="btn btn-secondary btn-sm" onClick={() => watermarkFileInputRef.current?.click()}>更换</button>
                        <button className="btn btn-secondary btn-sm" onClick={clearWatermarkImage}>移除</button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <button className="btn btn-secondary" onClick={() => watermarkFileInputRef.current?.click()} style={{ width: '100%', marginBottom: '10px', borderStyle: 'dashed' }}>
                    ＋ 选择 PNG / JPG / WebP / SVG
                  </button>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '10px' }}>
                  <button className={`btn btn-sm ${imageWatermarkLayout === 'single' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setImageWatermarkLayout('single')} style={imageWatermarkLayout === 'single' ? { background: '#ff9900', border: 'none' } : {}}>📍 单点放置</button>
                  <button className={`btn btn-sm ${imageWatermarkLayout === 'tile' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setImageWatermarkLayout('tile')} style={imageWatermarkLayout === 'tile' ? { background: '#ff9900', border: 'none' } : {}}>🛡️ 全屏平铺</button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div>
                    <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>图片缩放 / 收缩: {imageWatermarkSize}%（相对底图短边）</span>
                    <input type="range" min="1" max="100" value={imageWatermarkSize} onChange={(e) => setImageWatermarkSize(Number(e.target.value))} style={{ width: '100%' }} />
                    <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                      {[5, 10, 20, 40].map(size => (
                        <button
                          key={size}
                          className={`btn btn-sm ${imageWatermarkSize === size ? 'btn-primary' : 'btn-secondary'}`}
                          onClick={() => setImageWatermarkSize(size)}
                          style={{ flex: 1, padding: '3px 4px', fontSize: '11px', ...(imageWatermarkSize === size ? { background: '#ff9900', border: 'none' } : {}) }}
                        >
                          {size}%
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>旋转角度: {imageWatermarkAngle}°</span>
                    <input type="range" min="-180" max="180" value={imageWatermarkAngle} onChange={(e) => setImageWatermarkAngle(Number(e.target.value))} style={{ width: '100%' }} />
                  </div>
                  <div>
                    <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>不透明度: {opacity}%</span>
                    <input type="range" min="5" max="100" value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} style={{ width: '100%' }} />
                  </div>
                </div>
                <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '8px' }}>透明 PNG / WebP 会保留透明背景，导出时合成到底图中。</div>
              </div>
            )}

            {/* 4. 位置与排版 */}
            {mode !== 'tile_repeat' && !(mode === 'image_logo' && imageWatermarkLayout === 'tile') ? (
              <div>
                <label style={{ fontSize: '13px', fontWeight: '700', color: '#fff', marginBottom: '8px', display: 'block' }}>
                  📍 2. 水印位置 (9 宫格快捷锚点)
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px', marginBottom: '10px' }}>
                  {ANCHOR_POINTS.map(pt => (
                    <button
                      key={pt.id}
                      className={`btn btn-sm ${anchor === pt.id ? 'btn-primary' : 'btn-secondary'}`}
                      style={{
                        padding: '6px 2px',
                        fontSize: '12px',
                        ...(anchor === pt.id ? { background: '#ff9900', border: 'none' } : {})
                      }}
                      onClick={() => applyAnchor(pt.id)}
                    >
                      {pt.label}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div>
                    <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>水平位置 X: {positionX}%</span>
                    <input
                      type="range"
                      min="2"
                      max="98"
                      step="0.5"
                      value={positionX}
                      onChange={(e) => updateActiveWatermark({ positionX: Number(e.target.value), anchor: 'free' })}
                      style={{ width: '100%' }}
                    />
                  </div>
                  <div>
                    <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>垂直位置 Y: {positionY}%</span>
                    <input
                      type="range"
                      min="2"
                      max="98"
                      step="0.5"
                      value={positionY}
                      onChange={(e) => updateActiveWatermark({ positionY: Number(e.target.value), anchor: 'free' })}
                      style={{ width: '100%' }}
                    />
                  </div>
                </div>
                <div style={{ fontSize: '11px', color: '#ffb74d', marginTop: '6px' }}>
                  也可在右侧图片上按住并拖动，当前选中的水印会跟随鼠标移动。
                </div>
              </div>
            ) : (
              <div>
                <label style={{ fontSize: '13px', fontWeight: '700', color: '#fff', marginBottom: '8px', display: 'block' }}>
                  🛡️ 平铺参数
                </label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div>
                    <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>密度间距: {tileDensity}px</span>
                    <input
                      type="range"
                      min="100"
                      max="350"
                      value={tileDensity}
                      onChange={(e) => setTileDensity(Number(e.target.value))}
                      style={{ width: '100%' }}
                    />
                  </div>
                  {mode === 'tile_repeat' && <div>
                    <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>旋转倾斜: {tileAngle}°</span>
                    <input
                      type="range"
                      min="-60"
                      max="60"
                      value={tileAngle}
                      onChange={(e) => setTileAngle(Number(e.target.value))}
                      style={{ width: '100%' }}
                    />
                  </div>}
                </div>
              </div>
            )}

            {/* 5. 字体与视觉样式 */}
            {mode !== 'image_logo' && <div>
              <label style={{ fontSize: '13px', fontWeight: '700', color: '#fff', marginBottom: '8px', display: 'block' }}>
                🎨 3. 字体样式与视觉效果
              </label>

              {/* 预设色板 */}
              <div style={{ display: 'flex', gap: '6px', marginBottom: '10px', flexWrap: 'wrap' }}>
                {COLOR_PRESETS.map((p, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      setTextColor(p.color);
                      setOutlineColor(p.border);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '3px 8px',
                      borderRadius: '4px',
                      background: 'rgba(255, 255, 255, 0.06)',
                      border: textColor === p.color ? '1px solid #ff9900' : '1px solid transparent',
                      cursor: 'pointer',
                      fontSize: '11px',
                      color: '#fff'
                    }}
                  >
                    <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: p.color, display: 'inline-block' }} />
                    {p.label}
                  </button>
                ))}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                <div>
                  <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>字体族：</span>
                  <select
                    className="form-select"
                    style={{ width: '100%', marginTop: '4px' }}
                    value={fontFamily}
                    onChange={(e) => setFontFamily(e.target.value)}
                  >
                    <option value="monospace">📟 复古相机点阵 (Monospace)</option>
                    <option value="sans-serif">🔤 极简现代黑体 (Sans-Serif)</option>
                    <option value="serif">📜 经典优雅宋体 (Serif)</option>
                    <option value="cursive">✍️ 艺术手写体 (Cursive)</option>
                  </select>
                </div>
                <div>
                  <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>文字颜色：</span>
                  <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                    <input
                      type="color"
                      value={textColor}
                      onChange={(e) => setTextColor(e.target.value)}
                      style={{ width: '36px', height: '36px', padding: 0, border: 'none', borderRadius: '4px', cursor: 'pointer' }}
                    />
                    <input
                      type="text"
                      className="form-input"
                      value={textColor}
                      onChange={(e) => setTextColor(e.target.value)}
                      style={{ flex: 1 }}
                    />
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                <div>
                  <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>字号大小: {fontSizePercent}%</span>
                  <input
                    type="range"
                    min="1.5"
                    max="10.0"
                    step="0.1"
                    value={fontSizePercent}
                    onChange={(e) => setFontSizePercent(Number(e.target.value))}
                    style={{ width: '100%' }}
                  />
                </div>
                <div>
                  <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>不透明度: {opacity}%</span>
                  <input
                    type="range"
                    min="10"
                    max="100"
                    value={opacity}
                    onChange={(e) => setOpacity(Number(e.target.value))}
                    style={{ width: '100%' }}
                  />
                </div>
              </div>

              {/* 增强抗干扰样式 */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', background: 'rgba(255,255,255,0.02)', padding: '8px', borderRadius: '6px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#fff', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={hasOutline}
                    onChange={(e) => setHasOutline(e.target.checked)}
                  />
                  <span>🔲 边缘描边 (浅色/深色背景防吞字)</span>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#fff', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={hasShadow}
                    onChange={(e) => setHasShadow(e.target.checked)}
                  />
                  <span>🌘 文字投影立体发光</span>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#fff', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={hasBgCapsule}
                    onChange={(e) => setHasBgCapsule(e.target.checked)}
                  />
                  <span>🏷️ 胶片黑色半透明底框</span>
                </label>
              </div>
            </div>}

            {/* 6. 执行按钮 */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
              <button
                className="btn btn-primary"
                onClick={handleBatchProcessAll}
                disabled={isBatchProcessing || watermarks.some(layer => layer.mode === 'image_logo' && !layer.watermarkImage)}
                style={{
                  background: 'linear-gradient(135deg, #ff9900 0%, #ea580c 100%)',
                  border: 'none',
                  padding: '12px',
                  fontWeight: '700',
                  fontSize: '15px'
                }}
              >
                {isBatchProcessing ? `⚡ 正在批量渲染 (${processProgress}%)...` : `⚡ 一键批量加水印 (共 ${imageList.length} 张)`}
              </button>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  className="btn btn-secondary"
                  onClick={handleDownloadSingle}
                  style={{ flex: 1 }}
                >
                  💾 保存当前预览图
                </button>
                {onSendToCompressor && (
                  <button
                    className="btn btn-secondary"
                    onClick={() => {
                      if (currentImage) onSendToCompressor(currentImage);
                    }}
                    title="将当前图片发送到压缩工坊进行体积压缩"
                  >
                    📦 发送去压缩
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 右侧：主交互预览画布 */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0 }}>
            <div className="glass-panel" style={{ padding: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '280px', position: 'relative' }}>
              <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <div style={{ fontSize: '13px', color: 'var(--color-text-muted)' }}>
                  当前预览：<b style={{ color: '#fff' }}>{currentImage?.name}</b>
                  {currentImage?.hasExif && (
                    <span style={{ marginLeft: '8px', color: '#10b981', fontSize: '12px' }}>
                      ✓ EXIF 拍摄时间: {formatDate(currentImage.exifDate, 'YYYY-MM-DD HH:mm')}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '12px', color: '#ffb74d' }}>
                  💡 提示：按住拖动当前选中的水印
                </div>
              </div>

              {/* 主 Canvas 画布 */}
              <div style={{ maxWidth: '100%', maxHeight: '560px', overflow: 'hidden', display: 'flex', justifyContent: 'center', alignItems: 'center', background: '#0a0a0c', borderRadius: '8px', padding: '4px' }}>
                <canvas
                  ref={canvasRef}
                  onMouseDown={handleCanvasMouseDown}
                  onMouseMove={handleCanvasMouseMove}
                  onMouseUp={handleCanvasMouseUp}
                  onMouseLeave={handleCanvasMouseUp}
                  style={{
                    maxWidth: '100%',
                    maxHeight: 'min(540px, 55vh)',
                    objectFit: 'contain',
                    cursor: mode === 'tile_repeat' ? 'default' : 'crosshair',
                    boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
                    borderRadius: '4px'
                  }}
                />
              </div>
            </div>

            {/* 批量渲染结果汇总与打包下载 */}
            {processedResults.length > 0 && (
              <div className="glass-panel" style={{
                background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.08) 0%, rgba(255, 153, 0, 0.08) 100%)',
                border: '1px solid rgba(16, 185, 129, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px'
              }}>
                <div>
                  <h4 style={{ fontSize: '15px', fontWeight: '700', color: '#fff', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    🎉 批量渲染完成！共 {processedResults.length} 张图片已打标完毕
                  </h4>
                  <p style={{ fontSize: '13px', color: 'var(--color-text-main)', marginTop: '4px', margin: 0 }}>
                    所有图片均已按原图原始分辨率极清输出，无质量损失。
                  </p>
                </div>
                <button
                  className="btn btn-primary"
                  onClick={handleDownloadZip}
                  disabled={isZipping}
                  style={{ background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', border: 'none', fontWeight: '700' }}
                >
                  {isZipping ? '📦 正在打包 ZIP...' : '📦 一键打包下载全部 ZIP 压缩包'}
                </button>
              </div>
            )}

            {/* 底部横向缩略图轮播列表 */}
            <div className="glass-panel" style={{ padding: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '13px', fontWeight: '600', color: '#fff' }}>
                  🖼️ 批量图片列表 ({imageList.length} 张)
                </span>
                <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                  点击切换主预览图
                </span>
              </div>
              
              <div style={{
                display: 'flex',
                gap: '10px',
                overflowX: 'auto',
                paddingBottom: '8px'
              }}>
                {imageList.map((item, idx) => (
                  <div
                    key={item.id}
                    onClick={() => setSelectedIndex(idx)}
                    style={{
                      flex: '0 0 100px',
                      height: '85px',
                      borderRadius: '6px',
                      border: selectedIndex === idx ? '2px solid #ff9900' : '1px solid rgba(255,255,255,0.1)',
                      overflow: 'hidden',
                      position: 'relative',
                      cursor: 'pointer',
                      background: '#18181b'
                    }}
                  >
                    <img
                      src={item.previewUrl}
                      alt={item.name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                    {item.hasExif && (
                      <span style={{
                        position: 'absolute',
                        top: '2px',
                        left: '2px',
                        background: 'rgba(16,185,129,0.85)',
                        color: '#fff',
                        fontSize: '9px',
                        padding: '1px 4px',
                        borderRadius: '3px',
                        fontWeight: 'bold'
                      }}>
                        EXIF
                      </span>
                    )}
                    <button
                      onClick={(e) => handleRemoveImage(idx, e)}
                      style={{
                        position: 'absolute',
                        top: '2px',
                        right: '2px',
                        background: 'rgba(0,0,0,0.6)',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '50%',
                        width: '18px',
                        height: '18px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '11px',
                        cursor: 'pointer'
                      }}
                      title="移除此图"
                    >
                      ×
                    </button>
                    <div style={{
                      position: 'absolute',
                      bottom: 0,
                      left: 0,
                      right: 0,
                      background: 'rgba(0,0,0,0.7)',
                      fontSize: '10px',
                      color: '#eee',
                      padding: '2px 4px',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}>
                      {item.name}
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>

        </div>
      )}
    </div>
  );
}
