import React, { useState, useEffect, useRef } from 'react';
import { removeImageWatermarks, removeVideoWatermarks } from '../utils/watermarkRemover';
import { detectWatermarksWithAi, executeAiGenerativeInpaint } from '../utils/aiWatermarkService';
import { formatFileSize } from '../utils/imageCompressor';
import WatermarkAddStudio from './WatermarkAddStudio';

const WATERMARK_PRESETS = [
  { id: 'tl', label: '📍 左上角台标', getRect: (w, h) => ({ x: Math.round(w * 0.02), y: Math.round(h * 0.02), width: Math.round(w * 0.28), height: Math.round(h * 0.1) }) },
  { id: 'tr', label: '📍 右上角台标', getRect: (w, h) => ({ x: Math.round(w * 0.70), y: Math.round(h * 0.02), width: Math.round(w * 0.28), height: Math.round(h * 0.1) }) },
  { id: 'br', label: '📍 右下角水印', getRect: (w, h) => ({ x: Math.round(w * 0.70), y: Math.round(h * 0.86), width: Math.round(w * 0.28), height: Math.round(h * 0.12) }) },
  { id: 'bl', label: '📍 左下角水印', getRect: (w, h) => ({ x: Math.round(w * 0.02), y: Math.round(h * 0.86), width: Math.round(w * 0.28), height: Math.round(h * 0.12) }) },
  { id: 'bottom_bar', label: '📍 底部字幕遮罩', getRect: (w, h) => ({ x: Math.round(w * 0.05), y: Math.round(h * 0.84), width: Math.round(w * 0.9), height: Math.round(h * 0.14) }) }
];

export default function WatermarkStudio({ externalMedia, onPushToWriter, onSendToCompressor }) {
  // 水印工坊子模式: 'remove' (去水印/消除) | 'add' (批量加水印/日期戳)
  const [subMode, setSubMode] = useState('add');
  const [currentMedia, setCurrentMedia] = useState(null);
  const [originalMediaBackup, setOriginalMediaBackup] = useState(null);
  const [latestResultUrl, setLatestResultUrl] = useState(null);
  const [isComparingOriginal, setIsComparingOriginal] = useState(false);
  
  // Tool mode: 'box' (矩形框选) | 'brush' (画笔涂抹) | 'clone' (仿制图章)
  const [toolMode, setToolMode] = useState('box');
  const [inpaintEngine, setInpaintEngine] = useState('ai_generative');
  const [method, setMethod] = useState('inpaint');

  // Brush settings
  const [brushSize, setBrushSize] = useState(28);
  const [isEraser, setIsEraser] = useState(false);

  // Clone Stamp State
  const [cloneStage, setCloneStage] = useState('pick_source');
  const [cloneSourcePos, setCloneSourcePos] = useState(null);
  const [cloneOffset, setCloneOffset] = useState(null);
  const [liveSamplePos, setLiveSamplePos] = useState(null);

  // Zoom scale
  const [zoomScale, setZoomScale] = useState(1.0);

  // Bounding Box Selection Array [{ id, x, y, width, height, label }]
  const [boxes, setBoxes] = useState([]);
  const [activeBoxId, setActiveBoxId] = useState(null);

  // Dimensions
  const [naturalSize, setNaturalSize] = useState({ width: 800, height: 600 });
  const [displaySize, setDisplaySize] = useState({ width: 640, height: 480 });

  // AI Scanning & Processing State
  const [isAiScanning, setIsAiScanning] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processProgress, setProcessProgress] = useState(0);
  const [processedResults, setProcessedResults] = useState([]);

  // Preview Lightbox Modal
  const [previewModalItem, setPreviewModalItem] = useState(null);

  // Mask History for Undo
  const [hasDrawnMask, setHasDrawnMask] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [isStudioDragOver, setIsStudioDragOver] = useState(false);
  const studioDragCounterRef = useRef(0);

  const fileInputRef = useRef(null);
  const sourceImageRef = useRef(null);
  const activeCanvasRef = useRef(null);
  const maskCanvasRef = useRef(null);
  const fullResMaskCanvasRef = useRef(null);
  const cursorIndicatorRef = useRef(null);
  const historyStackRef = useRef([]);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef(null);
  const dragBoxStartRef = useRef(null);

  const handleStudioDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    studioDragCounterRef.current += 1;
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
      setIsStudioDragOver(true);
    }
  };

  const handleStudioDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
    if (!isStudioDragOver) {
      setIsStudioDragOver(true);
    }
  };

  const handleStudioDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    studioDragCounterRef.current -= 1;
    if (studioDragCounterRef.current <= 0) {
      studioDragCounterRef.current = 0;
      setIsStudioDragOver(false);
    }
  };

  const handleStudioDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    studioDragCounterRef.current = 0;
    setIsStudioDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      handleSelectFile(file);
    }
  };

  const scaleX = displaySize.width > 0 ? naturalSize.width / displaySize.width : 1;
  const scaleY = displaySize.height > 0 ? naturalSize.height / displaySize.height : 1;

  const initDimensions = (natW, natH) => {
    const validW = Math.max(100, natW || 800);
    const validH = Math.max(100, natH || 600);
    setNaturalSize({ width: validW, height: validH });

    const screenMaxW = typeof window !== 'undefined' ? Math.min(window.innerWidth - 64, 860) : 860;
    const maxW = Math.max(280, screenMaxW);
    const maxH = 500;
    const scale = Math.min(maxW / validW, maxH / validH, 1);
    const dispW = Math.max(160, Math.round(validW * scale));
    const dispH = Math.max(120, Math.round(validH * scale));

    setDisplaySize({ width: dispW, height: dispH });

    const fullCanvas = document.createElement('canvas');
    fullCanvas.width = validW;
    fullCanvas.height = validH;
    const fCtx = fullCanvas.getContext('2d');
    fCtx.clearRect(0, 0, validW, validH);
    fullResMaskCanvasRef.current = fullCanvas;

    setCloneSourcePos(null);
    setCloneStage('pick_source');
    setLiveSamplePos(null);
    historyStackRef.current = [];
    setCanUndo(false);
    setHasDrawnMask(false);
    setBoxes([]);
  };

  useEffect(() => {
    if (externalMedia) {
      handleSelectFile(externalMedia.file || externalMedia);
    }
  }, [externalMedia]);

  useEffect(() => {
    if (maskCanvasRef.current && displaySize.width > 0 && displaySize.height > 0) {
      maskCanvasRef.current.width = displaySize.width;
      maskCanvasRef.current.height = displaySize.height;
      const ctx = maskCanvasRef.current.getContext('2d');
      ctx.clearRect(0, 0, displaySize.width, displaySize.height);
    }
    if (activeCanvasRef.current && displaySize.width > 0 && displaySize.height > 0) {
      activeCanvasRef.current.width = displaySize.width;
      activeCanvasRef.current.height = displaySize.height;
      const aCtx = activeCanvasRef.current.getContext('2d');
      aCtx.clearRect(0, 0, displaySize.width, displaySize.height);
    }
  }, [displaySize.width, displaySize.height]);

  const handleSelectFile = (fileOrMedia) => {
    if (!fileOrMedia) return;

    let file = null;
    let name = 'image.jpg';
    let size = 0;
    let isVideo = false;
    let previewUrl = '';

    if (fileOrMedia instanceof File || fileOrMedia instanceof Blob) {
      file = fileOrMedia;
      name = fileOrMedia.name || 'image.jpg';
      size = fileOrMedia.size || 0;
      isVideo = fileOrMedia.type?.startsWith('video/') || /\.(mp4|mov|webm|avi)$/i.test(name);
      previewUrl = URL.createObjectURL(fileOrMedia);
    } else if (fileOrMedia.previewUrl || fileOrMedia.url) {
      file = fileOrMedia.file || null;
      name = fileOrMedia.name || 'media';
      size = fileOrMedia.size || 0;
      isVideo = !!fileOrMedia.isVideo;
      previewUrl = fileOrMedia.previewUrl || fileOrMedia.url;
    }

    if (currentMedia?.previewUrl && currentMedia.previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(currentMedia.previewUrl);
    }

    const mediaObj = { file, name, previewUrl, isVideo, size };
    setCurrentMedia(mediaObj);
    setOriginalMediaBackup(mediaObj);
    setLatestResultUrl(null);

    // 默认开启直观拉框模式
    setToolMode('box');
    setMethod(isVideo ? 'blur' : 'inpaint');

    if (isVideo) {
      const v = document.createElement('video');
      v.src = previewUrl;
      v.onloadedmetadata = () => initDimensions(v.videoWidth || 1280, v.videoHeight || 720);
    } else {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        sourceImageRef.current = img;
        initDimensions(img.naturalWidth || 800, img.naturalHeight || 600);
      };
      img.src = previewUrl;
    }
  };

  // --- 1-CLICK PRESET BOX ---
  const handleApplyPreset = (preset) => {
    if (!displaySize.width || !displaySize.height) return;
    const rect = preset.getRect(displaySize.width, displaySize.height);
    const newBox = { id: `box_${Date.now()}`, ...rect, label: preset.label.replace('📍 ', '') };
    setBoxes(prev => [...prev, newBox]);
    setActiveBoxId(newBox.id);
    setToolMode('box');
  };

  const handleDeleteBox = (boxId, e) => {
    e?.stopPropagation();
    setBoxes(prev => prev.filter(b => b.id !== boxId));
  };

  // --- AI AUTO WATERMARK DETECTION ---
  const handleAiAutoDetect = async () => {
    if (!currentMedia || !displaySize.width) return;

    setIsAiScanning(true);
    try {
      const source = currentMedia.file || currentMedia.previewUrl;
      const detectedBoxes = await detectWatermarksWithAi(source);

      if (detectedBoxes.length === 0) {
        alert('AI 未在图中扫描到明显的水印文字，您可以直接在画面拖拽鼠标拉框，或用画笔涂抹！');
      } else {
        const mappedBoxes = detectedBoxes.map(b => ({
          id: b.id,
          x: Math.round(b.normX * displaySize.width),
          y: Math.round(b.normY * displaySize.height),
          width: Math.max(24, Math.round(b.normW * displaySize.width)),
          height: Math.max(18, Math.round(b.normH * displaySize.height)),
          label: b.label
        }));

        setBoxes(mappedBoxes);
        setActiveBoxId(mappedBoxes[0].id);
        setToolMode('box');
      }
    } catch (err) {
      alert('AI 水印检测失败: ' + err.message);
    } finally {
      setIsAiScanning(false);
    }
  };

  // --- DRAWING & BOX DRAG PIPELINE ---
  const saveMaskHistory = () => {
    if (!maskCanvasRef.current || !fullResMaskCanvasRef.current) return;
    const dispCopy = document.createElement('canvas');
    dispCopy.width = maskCanvasRef.current.width;
    dispCopy.height = maskCanvasRef.current.height;
    dispCopy.getContext('2d').drawImage(maskCanvasRef.current, 0, 0);

    const fullCopy = document.createElement('canvas');
    fullCopy.width = fullResMaskCanvasRef.current.width;
    fullCopy.height = fullResMaskCanvasRef.current.height;
    fullCopy.getContext('2d').drawImage(fullResMaskCanvasRef.current, 0, 0);

    let activeCopy = null;
    if (activeCanvasRef.current) {
      activeCopy = document.createElement('canvas');
      activeCopy.width = activeCanvasRef.current.width;
      activeCopy.height = activeCanvasRef.current.height;
      activeCopy.getContext('2d').drawImage(activeCanvasRef.current, 0, 0);
    }

    const boxesCopy = [...boxes];
    historyStackRef.current.push({ disp: dispCopy, full: fullCopy, active: activeCopy, boxes: boxesCopy });
    if (historyStackRef.current.length > 12) historyStackRef.current.shift();
    setCanUndo(true);
  };

  const handleUndo = () => {
    if (historyStackRef.current.length === 0) return;
    const last = historyStackRef.current.pop();
    if (last) {
      if (maskCanvasRef.current) {
        const ctx = maskCanvasRef.current.getContext('2d');
        ctx.clearRect(0, 0, maskCanvasRef.current.width, maskCanvasRef.current.height);
        ctx.drawImage(last.disp, 0, 0);
      }
      if (fullResMaskCanvasRef.current) {
        const fCtx = fullResMaskCanvasRef.current.getContext('2d');
        fCtx.clearRect(0, 0, fullResMaskCanvasRef.current.width, fullResMaskCanvasRef.current.height);
        fCtx.drawImage(last.full, 0, 0);
      }
      if (activeCanvasRef.current && last.active) {
        const aCtx = activeCanvasRef.current.getContext('2d');
        aCtx.clearRect(0, 0, activeCanvasRef.current.width, activeCanvasRef.current.height);
        aCtx.drawImage(last.active, 0, 0);
      }
      if (last.boxes) {
        setBoxes(last.boxes);
      }
    }
    setCanUndo(historyStackRef.current.length > 0);
  };

  const handleClearMask = () => {
    saveMaskHistory();
    if (maskCanvasRef.current) {
      const ctx = maskCanvasRef.current.getContext('2d');
      ctx.clearRect(0, 0, maskCanvasRef.current.width, maskCanvasRef.current.height);
    }
    if (fullResMaskCanvasRef.current) {
      const fCtx = fullResMaskCanvasRef.current.getContext('2d');
      fCtx.clearRect(0, 0, fullResMaskCanvasRef.current.width, fullResMaskCanvasRef.current.height);
    }
    if (activeCanvasRef.current) {
      const aCtx = activeCanvasRef.current.getContext('2d');
      aCtx.clearRect(0, 0, activeCanvasRef.current.width, activeCanvasRef.current.height);
    }
    setCloneSourcePos(null);
    setCloneStage('pick_source');
    setLiveSamplePos(null);
    setBoxes([]);
    setHasDrawnMask(false);
  };

  const getCanvasCoords = (e) => {
    if (!maskCanvasRef.current) return { x: 0, y: 0 };
    const rect = maskCanvasRef.current.getBoundingClientRect();
    const clientX = e.clientX;
    const clientY = e.clientY;
    
    const scaleFactorX = maskCanvasRef.current.width / Math.max(1, rect.width);
    const scaleFactorY = maskCanvasRef.current.height / Math.max(1, rect.height);

    return {
      x: (clientX - rect.left) * scaleFactorX,
      y: (clientY - rect.top) * scaleFactorY
    };
  };

  const handlePointerDown = (e) => {
    if (latestResultUrl) {
      setLatestResultUrl(null);
    }
    if (e.target.setPointerCapture) {
      try { e.target.setPointerCapture(e.pointerId); } catch (_) {}
    }
    const { x, y } = getCanvasCoords(e);
    isDrawingRef.current = true;

    if (toolMode === 'box') {
      saveMaskHistory();
      const newBoxId = `box_${Date.now()}`;
      dragBoxStartRef.current = { startX: x, startY: y, id: newBoxId };
      setBoxes(prev => [...prev, { id: newBoxId, x, y, width: 8, height: 8, label: '选区' }]);
      setActiveBoxId(newBoxId);
    } else if (toolMode === 'brush') {
      saveMaskHistory();
      lastPointRef.current = { x, y };
      drawBrushDot(x, y);
      setHasDrawnMask(true);
    } else if (toolMode === 'clone') {
      if (cloneStage === 'pick_source' || !cloneSourcePos) {
        setCloneSourcePos({ x, y });
        setCloneStage('stamp_target');
        isDrawingRef.current = false;
      } else {
        saveMaskHistory();
        const offset = { dx: cloneSourcePos.x - x, dy: cloneSourcePos.y - y };
        setCloneOffset(offset);
        lastPointRef.current = { x, y };
        performLiveCloneStamp(x, y, offset);
        setHasDrawnMask(true);
      }
    }
  };

  const handlePointerMove = (e) => {
    const { x, y } = getCanvasCoords(e);

    if (cursorIndicatorRef.current && toolMode !== 'box') {
      cursorIndicatorRef.current.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      cursorIndicatorRef.current.style.display = 'block';
    }

    if (toolMode === 'clone' && cloneSourcePos) {
      if (cloneOffset) {
        setLiveSamplePos({ x: x + cloneOffset.dx, y: y + cloneOffset.dy });
      } else {
        setLiveSamplePos(cloneSourcePos);
      }
    } else {
      setLiveSamplePos(null);
    }

    if (!isDrawingRef.current) return;

    if (toolMode === 'box' && dragBoxStartRef.current) {
      const minX = Math.min(dragBoxStartRef.current.startX, x);
      const minY = Math.min(dragBoxStartRef.current.startY, y);
      const w = Math.abs(x - dragBoxStartRef.current.startX);
      const h = Math.abs(y - dragBoxStartRef.current.startY);

      setBoxes(prev => prev.map(b => b.id === dragBoxStartRef.current.id ? { ...b, x: minX, y: minY, width: Math.max(8, w), height: Math.max(8, h) } : b));
    } else if (toolMode === 'brush') {
      if (lastPointRef.current) {
        drawBrushLine(lastPointRef.current.x, lastPointRef.current.y, x, y);
      } else {
        drawBrushDot(x, y);
      }
      lastPointRef.current = { x, y };
    } else if (toolMode === 'clone' && cloneOffset) {
      performLiveCloneStamp(x, y, cloneOffset);
      lastPointRef.current = { x, y };
    }
  };

  const handlePointerUp = (e) => {
    if (e?.target?.releasePointerCapture) {
      try { e.target.releasePointerCapture(e.pointerId); } catch (_) {}
    }
    isDrawingRef.current = false;
    lastPointRef.current = null;
    dragBoxStartRef.current = null;
  };

  const handlePointerLeave = () => {
    if (cursorIndicatorRef.current) {
      cursorIndicatorRef.current.style.display = 'none';
    }
    setLiveSamplePos(null);
  };

  const performLiveCloneStamp = (targetX, targetY, offset) => {
    if (!activeCanvasRef.current || !sourceImageRef.current) return;
    const aCtx = activeCanvasRef.current.getContext('2d');
    const radius = brushSize / 2;

    const srcX = targetX + offset.dx;
    const srcY = targetY + offset.dy;

    aCtx.save();
    aCtx.beginPath();
    aCtx.arc(targetX, targetY, radius, 0, Math.PI * 2);
    aCtx.clip();

    aCtx.drawImage(
      sourceImageRef.current,
      srcX * scaleX - radius * scaleX,
      srcY * scaleY - radius * scaleY,
      brushSize * scaleX,
      brushSize * scaleY,
      targetX - radius,
      targetY - radius,
      brushSize,
      brushSize
    );
    aCtx.restore();

    if (fullResMaskCanvasRef.current) {
      const fCtx = fullResMaskCanvasRef.current.getContext('2d');
      fCtx.fillStyle = '#ff0000';
      fCtx.beginPath();
      fCtx.arc(targetX * scaleX, targetY * scaleY, (radius + 2) * scaleX, 0, Math.PI * 2);
      fCtx.fill();
    }
  };

  const drawBrushDot = (x, y) => {
    if (maskCanvasRef.current) {
      const ctx = maskCanvasRef.current.getContext('2d');
      ctx.save();
      if (isEraser) {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath();
        ctx.arc(x, y, brushSize / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = 'rgba(244, 63, 94, 0.8)';
        ctx.beginPath();
        ctx.arc(x, y, brushSize / 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (fullResMaskCanvasRef.current) {
      const fCtx = fullResMaskCanvasRef.current.getContext('2d');
      const natX = x * scaleX;
      const natY = y * scaleY;
      const natBrush = brushSize * scaleX;

      fCtx.save();
      if (isEraser) {
        fCtx.globalCompositeOperation = 'destination-out';
        fCtx.beginPath();
        fCtx.arc(natX, natY, natBrush / 2, 0, Math.PI * 2);
        fCtx.fill();
      } else {
        fCtx.globalCompositeOperation = 'source-over';
        fCtx.fillStyle = '#ff0000';
        fCtx.beginPath();
        fCtx.arc(natX, natY, natBrush / 2, 0, Math.PI * 2);
        fCtx.fill();
      }
      fCtx.restore();
    }
  };

  const drawBrushLine = (x1, y1, x2, y2) => {
    if (maskCanvasRef.current) {
      const ctx = maskCanvasRef.current.getContext('2d');
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = brushSize;

      if (isEraser) {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.strokeStyle = '#000000';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      } else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.8)';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (fullResMaskCanvasRef.current) {
      const fCtx = fullResMaskCanvasRef.current.getContext('2d');
      const natBrush = brushSize * scaleX;

      fCtx.save();
      fCtx.lineCap = 'round';
      fCtx.lineJoin = 'round';
      fCtx.lineWidth = natBrush;

      if (isEraser) {
        fCtx.globalCompositeOperation = 'destination-out';
        fCtx.strokeStyle = '#000000';
        fCtx.beginPath();
        fCtx.moveTo(x1 * scaleX, y1 * scaleY);
        fCtx.lineTo(x2 * scaleX, y2 * scaleY);
        fCtx.stroke();
      } else {
        fCtx.globalCompositeOperation = 'source-over';
        fCtx.strokeStyle = '#ff0000';
        fCtx.beginPath();
        fCtx.moveTo(x1 * scaleX, y1 * scaleY);
        fCtx.lineTo(x2 * scaleX, y2 * scaleY);
        fCtx.stroke();
      }
      fCtx.restore();
    }
  };

  // Perform Removal
  const handleExecuteRemoval = async () => {
    if (!currentMedia) return;

    const hasBoxes = boxes.length > 0;
    const hasBrushMask = hasDrawnMask && fullResMaskCanvasRef.current;

    if (toolMode === 'clone' && activeCanvasRef.current) {
      setIsProcessing(true);
      setProcessProgress(40);
      try {
        const finalCanvas = document.createElement('canvas');
        finalCanvas.width = naturalSize.width;
        finalCanvas.height = naturalSize.height;
        const fCtx = finalCanvas.getContext('2d');
        fCtx.drawImage(sourceImageRef.current, 0, 0, naturalSize.width, naturalSize.height);
        fCtx.drawImage(activeCanvasRef.current, 0, 0, naturalSize.width, naturalSize.height);

        finalCanvas.toBlob((blob) => {
          setIsProcessing(false);
          const resultUrl = URL.createObjectURL(blob);
          const baseName = (currentMedia.name || 'media').replace(/\.[a-zA-Z0-9]+$/, '');
          const newEntry = {
            id: `clone_${Date.now()}`,
            name: `${baseName}_cloned.jpg`,
            blob: blob,
            url: resultUrl,
            originalUrl: originalMediaBackup?.previewUrl || currentMedia.previewUrl,
            width: naturalSize.width,
            height: naturalSize.height,
            size: blob.size,
            isVideo: false,
            createdAt: new Date().toLocaleTimeString()
          };
          setLatestResultUrl(resultUrl);
          setProcessedResults(prev => [newEntry, ...prev]);
        }, 'image/jpeg', 0.98);
        return;
      } catch (err) {
        setIsProcessing(false);
        alert('图章合成失败: ' + err.message);
        return;
      }
    }

    if (!hasBoxes && !hasBrushMask) {
      alert('💡 请先在画面拖拽鼠标拉出一个选区，或用画笔在水印处涂抹一层红色！');
      return;
    }

    setIsProcessing(true);
    setProcessProgress(15);

    try {
      const source = currentMedia.file || currentMedia.previewUrl;
      let result;

      if (currentMedia.isVideo) {
        const naturalRects = boxes.map(b => ({
          x: Math.round(b.x * scaleX),
          y: Math.round(b.y * scaleY),
          width: Math.round(b.width * scaleX),
          height: Math.round(b.height * scaleY)
        }));

        result = await removeVideoWatermarks(source, {
          rects: naturalRects,
          method: method === 'inpaint' ? 'blur' : method,
          blurRadius: 18,
          mosaicSize: 16,
          quality: 1.0,
          fps: 30
        }, (prog) => {
          setProcessProgress(prog);
        });
      } else {
        setProcessProgress(45);
        
        if (inpaintEngine === 'ai_generative' && method === 'inpaint') {
          const naturalRects = boxes.map(b => ({
            x: Math.round(b.x * scaleX),
            y: Math.round(b.y * scaleY),
            width: Math.round(b.width * scaleX),
            height: Math.round(b.height * scaleY)
          }));

          result = await executeAiGenerativeInpaint(source, {
            maskCanvas: hasBrushMask ? fullResMaskCanvasRef.current : null,
            rects: naturalRects
          });
        } else {
          if (toolMode === 'brush' && hasBrushMask) {
            const naturalRects = boxes.map(b => ({
              x: Math.round(b.x * scaleX),
              y: Math.round(b.y * scaleY),
              width: Math.round(b.width * scaleX),
              height: Math.round(b.height * scaleY)
            }));
            result = await removeImageWatermarks(source, {
              method: method,
              maskCanvas: fullResMaskCanvasRef.current || maskCanvasRef.current,
              rects: naturalRects
            });
          } else {
            const naturalRects = boxes.map(b => ({
              x: Math.round(b.x * scaleX),
              y: Math.round(b.y * scaleY),
              width: Math.round(b.width * scaleX),
              height: Math.round(b.height * scaleY)
            }));
            result = await removeImageWatermarks(source, {
              method: method,
              rects: naturalRects
            });
          }
        }
        setProcessProgress(100);
      }

      setIsProcessing(false);

      const baseName = (currentMedia.name || 'media').replace(/\.[a-zA-Z0-9]+$/, '');
      const engineTag = inpaintEngine === 'ai_generative' ? 'ai_clean' : 'delogo';
      const outputName = `${baseName}_${engineTag}${result.ext || (currentMedia.isVideo ? '.mp4' : '.jpg')}`;

      const newEntry = {
        id: `delogo_${Date.now()}`,
        name: outputName,
        blob: result.blob,
        url: result.url,
        originalUrl: originalMediaBackup?.previewUrl || currentMedia.previewUrl,
        width: result.width,
        height: result.height,
        size: result.size,
        isVideo: currentMedia.isVideo,
        createdAt: new Date().toLocaleTimeString()
      };

      setLatestResultUrl(result.url);

      if (maskCanvasRef.current) {
        const ctx = maskCanvasRef.current.getContext('2d');
        ctx.clearRect(0, 0, displaySize.width, displaySize.height);
      }
      setBoxes([]);
      setProcessedResults(prev => [newEntry, ...prev]);
    } catch (err) {
      setIsProcessing(false);
      alert('去水印修复失败: ' + err.message);
    }
  };

  const handleDownload = (res) => {
    const a = document.createElement('a');
    a.href = res.url;
    a.download = res.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handlePushWriter = (res) => {
    if (!res.blob) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      const mediaEntry = {
        id: `media_${Date.now()}`,
        name: res.name,
        type: res.isVideo ? 'video' : 'image',
        dataUrl: reader.result,
        size: res.size,
        createdAt: new Date().toISOString()
      };
      try {
        const existing = JSON.parse(localStorage.getItem('seo_writer_media_library') || '[]');
        existing.unshift(mediaEntry);
        localStorage.setItem('seo_writer_media_library', JSON.stringify(existing));
        alert(`✅ 成功将去水印成片【${res.name}】存入写文系统媒体库！`);
      } catch (err) {
        alert('无法保存至浏览器 LocalStorage: ' + err.message);
      }
    };
    reader.readAsDataURL(res.blob);
  };

  const activeDisplayUrl = (latestResultUrl && !isComparingOriginal)
    ? latestResultUrl
    : (originalMediaBackup?.previewUrl || currentMedia?.previewUrl);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* 顶部主子模式切换 Segmented Control */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(255, 255, 255, 0.04)',
        padding: '6px',
        borderRadius: '12px',
        border: '1px solid var(--color-border)',
        maxWidth: '560px',
        margin: '0 auto',
        width: '100%'
      }}>
        <button
          type="button"
          onClick={() => setSubMode('add')}
          style={{
            flex: 1,
            padding: '10px 16px',
            borderRadius: '8px',
            border: 'none',
            fontSize: '14px',
            fontWeight: '700',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            transition: 'all 0.2s ease',
            background: subMode === 'add' ? 'linear-gradient(135deg, #ff9900 0%, #f59e0b 100%)' : 'transparent',
            color: subMode === 'add' ? '#fff' : 'var(--color-text-sub)',
            boxShadow: subMode === 'add' ? '0 4px 12px rgba(255, 153, 0, 0.3)' : 'none'
          }}
        >
          <span>✍️ 批量加水印 / 日期戳</span>
          <span style={{ fontSize: '11px', padding: '1px 6px', borderRadius: '10px', background: subMode === 'add' ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.08)' }}>
            无损打标
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSubMode('remove')}
          style={{
            flex: 1,
            padding: '10px 16px',
            borderRadius: '8px',
            border: 'none',
            fontSize: '14px',
            fontWeight: '700',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            transition: 'all 0.2s ease',
            background: subMode === 'remove' ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' : 'transparent',
            color: subMode === 'remove' ? '#fff' : 'var(--color-text-sub)',
            boxShadow: subMode === 'remove' ? '0 4px 12px rgba(16, 185, 129, 0.3)' : 'none'
          }}
        >
          <span>🪄 智能去水印 / 消除</span>
          <span style={{ fontSize: '11px', padding: '1px 6px', borderRadius: '10px', background: subMode === 'remove' ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.08)' }}>
            AI 擦除
          </span>
        </button>
      </div>

      {subMode === 'add' ? (
        <WatermarkAddStudio 
          externalMedia={externalMedia} 
          onSendToCompressor={onSendToCompressor} 
        />
      ) : (
        <>
          {/* 1. Main Workbench */}
          <div className="glass-panel" style={{ padding: '24px', background: 'rgba(255, 255, 255, 0.02)' }}>
            
            {/* Top Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '20px' }}>
              <div>
                <h2 style={{ fontSize: '18px', fontWeight: '800', color: '#fff', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
                  🪄 智能去水印与无痕修补工坊
                  <span className="badge badge-green" style={{ fontSize: '10px' }}>AI 深度重构</span>
                </h2>
                <p style={{ fontSize: '12.5px', color: 'var(--color-text-sub)', margin: '4px 0 0 0' }}>
                  📐 鼠标自由拉框 · 🤖 AI 一键智能识水印 · 🖌️ 实时画笔涂抹 · 🎨 实时仿制图章克隆
                </p>
              </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <input 
              ref={fileInputRef}
              type="file" 
              accept="image/*,video/*,.mp4,.mov,.webm" 
              style={{ display: 'none' }}
              onChange={(e) => e.target.files?.[0] && handleSelectFile(e.target.files[0])}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="btn btn-primary btn-sm"
              style={{ background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', padding: '8px 16px', fontSize: '13px' }}
            >
              📁 上传媒体 (图片或视频)
            </button>
          </div>
        </div>

        {!currentMedia ? (
          /* Empty Dropzone */
          <div 
            onClick={() => fileInputRef.current?.click()}
            onDragEnter={handleStudioDragEnter}
            onDragOver={handleStudioDragOver}
            onDragLeave={handleStudioDragLeave}
            onDrop={handleStudioDrop}
            className={`dropzone ${isStudioDragOver ? 'active' : ''}`}
            style={{
              border: '2px dashed rgba(16, 185, 129, 0.4)',
              borderRadius: '16px',
              padding: '48px 20px',
              textAlign: 'center',
              cursor: 'pointer',
              background: isStudioDragOver ? 'rgba(16, 185, 129, 0.12)' : 'rgba(16, 185, 129, 0.03)',
              boxShadow: isStudioDragOver ? '0 0 30px rgba(16, 185, 129, 0.4)' : 'none',
              transition: 'all 0.2s'
            }}
          >
            <div style={{ fontSize: '38px', marginBottom: '10px' }}>🪄</div>
            <h3 style={{ fontSize: '17px', fontWeight: '700', color: '#fff', margin: '0 0 6px 0' }}>
              {isStudioDragOver ? '释放鼠标立即载入去水印' : '点击或拖拽上传带水印的图片 / 视频'}
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--color-text-sub)', margin: 0 }}>
              支持鼠标自由拉框、AI 一键识别或画笔涂抹消除 · 零接缝真实质感修复
            </p>
          </div>
        ) : (
          /* Active Editing Workbench */
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

            {/* Media Info Bar & Action Controls */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className="badge badge-green" style={{ fontSize: '11px' }}>
                  {currentMedia.isVideo ? '🎥 视频' : '🖼️ 图片'}
                </span>
                <span style={{ fontWeight: '700', color: '#fff', fontSize: '15px' }}>
                  {currentMedia.name}
                </span>
                <span style={{ fontSize: '12px', color: 'var(--color-text-sub)' }}>
                  ({formatFileSize(currentMedia.size)} · {naturalSize.width} × {naturalSize.height} px)
                </span>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {!currentMedia.isVideo && (
                  <button
                    type="button"
                    onClick={handleAiAutoDetect}
                    disabled={isAiScanning}
                    className="btn btn-secondary btn-sm"
                    style={{
                      background: 'linear-gradient(135deg, rgba(168, 85, 247, 0.15) 0%, rgba(99, 102, 241, 0.15) 100%)',
                      borderColor: 'rgba(168, 85, 247, 0.5)',
                      color: '#c084fc',
                      fontSize: '12px',
                      fontWeight: '700'
                    }}
                    title="调用视觉 AI 模型自动扫描画面中的水印并框选"
                  >
                    {isAiScanning ? '⏳ 正在 AI 视觉扫描...' : '🤖 AI 一键智能识水印'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleClearMask}
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '12px', color: '#f43f5e', borderColor: 'rgba(244,63,94,0.3)' }}
                >
                  🗑️ 清空选区/图章
                </button>
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={!canUndo}
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '12px' }}
                >
                  ↩️ 撤销
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '12px' }}
                >
                  🔄 换文件
                </button>
              </div>
            </div>

            {/* Toolbar: Tool Selector + Preset Fast Boxes */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '14px',
              padding: '12px 16px',
              background: 'rgba(255, 255, 255, 0.02)',
              borderRadius: '10px',
              border: '1px solid var(--color-border)'
            }}>
              {/* Tool Selector */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '12px', color: 'var(--color-text-sub)', fontWeight: '600' }}>选区工具:</span>

                <button
                  type="button"
                  onClick={() => setToolMode('box')}
                  style={{
                    border: 'none',
                    background: toolMode === 'box' ? 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)' : 'rgba(255, 255, 255, 0.05)',
                    color: toolMode === 'box' ? '#ffffff' : 'var(--color-text-secondary)',
                    padding: '5px 12px',
                    borderRadius: '6px',
                    fontSize: '12px',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                >
                  📐 鼠标直接拉框 (推荐)
                </button>

                {!currentMedia.isVideo && (
                  <button
                    type="button"
                    onClick={() => { setToolMode('brush'); setIsEraser(false); }}
                    style={{
                      border: 'none',
                      background: toolMode === 'brush' && !isEraser ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' : 'rgba(255, 255, 255, 0.05)',
                      color: toolMode === 'brush' && !isEraser ? '#ffffff' : 'var(--color-text-secondary)',
                      padding: '5px 10px',
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontWeight: '700',
                      cursor: 'pointer'
                    }}
                  >
                    🖌️ 画笔涂抹
                  </button>
                )}

                {!currentMedia.isVideo && toolMode === 'brush' && (
                  <button
                    type="button"
                    onClick={() => setIsEraser(prev => !prev)}
                    style={{
                      border: 'none',
                      background: isEraser ? '#f43f5e' : 'rgba(255, 255, 255, 0.05)',
                      color: isEraser ? '#ffffff' : 'var(--color-text-secondary)',
                      padding: '5px 8px',
                      borderRadius: '6px',
                      fontSize: '11.5px',
                      fontWeight: '600',
                      cursor: 'pointer'
                    }}
                  >
                    🧽 橡皮擦
                  </button>
                )}

                {!currentMedia.isVideo && (
                  <button
                    type="button"
                    onClick={() => { setToolMode('clone'); setCloneStage('pick_source'); }}
                    style={{
                      border: 'none',
                      background: toolMode === 'clone' ? 'linear-gradient(135deg, #06b6d4 0%, #3b82f6 100%)' : 'rgba(255, 255, 255, 0.05)',
                      color: toolMode === 'clone' ? '#ffffff' : 'var(--color-text-secondary)',
                      padding: '5px 10px',
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontWeight: '700',
                      cursor: 'pointer'
                    }}
                  >
                    🎨 仿制图章
                  </button>
                )}
              </div>

              {/* Fast Presets Shortcuts when in Box mode */}
              {toolMode === 'box' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '11px', color: 'var(--color-text-sub)' }}>快捷框选:</span>
                  {WATERMARK_PRESETS.map(p => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleApplyPreset(p)}
                      style={{
                        background: 'rgba(255,255,255,0.06)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text-main)',
                        borderRadius: '6px',
                        padding: '3px 8px',
                        fontSize: '11px',
                        cursor: 'pointer'
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Clone Stamp Controls or Brush Controls */}
              {toolMode === 'clone' && !currentMedia.isVideo ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => { setCloneStage('pick_source'); setCloneSourcePos(null); }}
                    style={{
                      border: '1px solid #06b6d4',
                      background: cloneStage === 'pick_source' || !cloneSourcePos ? 'rgba(6, 182, 212, 0.2)' : 'transparent',
                      color: '#06b6d4',
                      padding: '4px 10px',
                      borderRadius: '6px',
                      fontSize: '11.5px',
                      fontWeight: 'bold',
                      cursor: 'pointer'
                    }}
                  >
                    🎯 重新点击取样点
                  </button>
                </div>
              ) : null}

              {/* Size & Zoom */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                {(toolMode === 'brush' || toolMode === 'clone') && !currentMedia.isVideo && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '11px', color: 'var(--color-text-sub)' }}>粗细 ({brushSize}px):</span>
                    <input 
                      type="range"
                      min="8"
                      max="80"
                      value={brushSize}
                      onChange={(e) => setBrushSize(parseInt(e.target.value))}
                      style={{ width: '70px', accentColor: toolMode === 'clone' ? '#06b6d4' : '#f43f5e' }}
                    />
                  </div>
                )}

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '11px', color: 'var(--color-text-sub)' }}>缩放:</span>
                  <select
                    className="select-input"
                    style={{ fontSize: '11px', padding: '2px 6px' }}
                    value={zoomScale}
                    onChange={(e) => setZoomScale(parseFloat(e.target.value))}
                  >
                    <option value={1.0}>100% 适应</option>
                    <option value={1.3}>130% 放大</option>
                    <option value={1.6}>160% 精细</option>
                    <option value={2.0}>200% 像素</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Viewport Canvas & Interactive Area */}
            <div 
              style={{
                padding: '24px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: '#07080d',
                borderRadius: '12px',
                border: '1px solid var(--color-border)',
                position: 'relative',
                overflow: 'auto',
                userSelect: 'none',
                minHeight: '380px'
              }}
            >
              <div style={{
                position: 'relative',
                boxShadow: '0 10px 40px rgba(0,0,0,0.85)',
                display: 'inline-block',
                lineHeight: 0,
                transform: `scale(${zoomScale})`,
                transformOrigin: 'top center',
                transition: 'transform 0.1s ease',
                width: `${displaySize.width}px`,
                height: `${displaySize.height}px`
              }}>
                {/* Media Image / Video */}
                {currentMedia.isVideo ? (
                  <video 
                    src={activeDisplayUrl} 
                    autoPlay
                    loop
                    muted
                    playsInline
                    style={{
                      display: 'block',
                      width: `${displaySize.width}px`,
                      height: `${displaySize.height}px`,
                      objectFit: 'contain',
                      pointerEvents: 'none'
                    }}
                  />
                ) : (
                  <img 
                    src={activeDisplayUrl} 
                    alt=""
                    style={{
                      display: 'block',
                      width: `${displaySize.width}px`,
                      height: `${displaySize.height}px`,
                      objectFit: 'contain',
                      pointerEvents: 'none'
                    }}
                  />
                )}

                {/* 实时图章合成渲染层 (Active Canvas) */}
                {!currentMedia.isVideo && (
                  <canvas 
                    ref={activeCanvasRef}
                    width={displaySize.width}
                    height={displaySize.height}
                    style={{
                      position: 'absolute',
                      inset: 0,
                      width: `${displaySize.width}px`,
                      height: `${displaySize.height}px`,
                      zIndex: 22,
                      pointerEvents: 'none'
                    }}
                  />
                )}

                {/* 成片预览态悬浮状态指示条 */}
                {latestResultUrl && (
                  <div style={{
                    position: 'absolute',
                    top: '12px',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    zIndex: 60,
                    background: 'rgba(15, 23, 42, 0.92)',
                    backdropFilter: 'blur(12px)',
                    padding: '6px 14px',
                    borderRadius: '24px',
                    border: '1px solid rgba(16, 185, 129, 0.4)',
                    boxShadow: '0 4px 20px rgba(0,0,0,0.6)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px'
                  }}>
                    <span style={{ fontSize: '12px', color: '#34d399', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      ✨ 修复已完成！
                    </span>
                    <button
                      type="button"
                      onMouseDown={() => setIsComparingOriginal(true)}
                      onMouseUp={() => setIsComparingOriginal(false)}
                      onMouseLeave={() => setIsComparingOriginal(false)}
                      onTouchStart={() => setIsComparingOriginal(true)}
                      onTouchEnd={() => setIsComparingOriginal(false)}
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: '11px', padding: '3px 8px', background: isComparingOriginal ? '#f43f5e' : 'rgba(255,255,255,0.1)', color: '#fff' }}
                      title="长按此按钮可即时查看去水印前的原图"
                    >
                      {isComparingOriginal ? '👀 正在查看原图' : '👀 按住对比原图'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewModalItem({
                        url: latestResultUrl,
                        originalUrl: originalMediaBackup?.previewUrl,
                        name: currentMedia.name,
                        width: naturalSize.width,
                        height: naturalSize.height
                      })}
                      className="btn btn-primary btn-sm"
                      style={{ fontSize: '11px', padding: '3px 8px' }}
                    >
                      🔍 放大细节比对
                    </button>
                  </div>
                )}

                {/* Interactive Brush / Box / Clone Canvas Layer */}
                <canvas 
                  ref={maskCanvasRef}
                  width={displaySize.width}
                  height={displaySize.height}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerLeave={handlePointerLeave}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: `${displaySize.width}px`,
                    height: `${displaySize.height}px`,
                    zIndex: 25,
                    touchAction: 'none',
                    cursor: toolMode === 'box' ? 'crosshair' : (toolMode === 'clone' ? (cloneStage === 'pick_source' ? 'crosshair' : 'cell') : 'crosshair'),
                    background: 'transparent'
                  }}
                />

                {/* 🎯 图章取样锚点标记 */}
                {toolMode === 'clone' && cloneSourcePos && !currentMedia.isVideo && (
                  <div style={{
                    position: 'absolute',
                    left: `${(liveSamplePos || cloneSourcePos).x}px`,
                    top: `${(liveSamplePos || cloneSourcePos).y}px`,
                    width: `${brushSize}px`,
                    height: `${brushSize}px`,
                    borderRadius: '50%',
                    border: '2px solid #06b6d4',
                    background: 'rgba(6, 182, 212, 0.25)',
                    boxShadow: '0 0 12px #06b6d4, inset 0 0 6px #06b6d4',
                    transform: 'translate(-50%, -50%)',
                    pointerEvents: 'none',
                    zIndex: 34
                  }}>
                    <div style={{
                      position: 'absolute',
                      top: '-18px',
                      left: '50%',
                      transform: 'translateX(-50%)',
                      background: '#06b6d4',
                      color: '#000',
                      fontSize: '9px',
                      fontWeight: '800',
                      padding: '0px 4px',
                      borderRadius: '3px',
                      whiteSpace: 'nowrap'
                    }}>
                      🎯 取样源
                    </div>
                  </div>
                )}

                {/* 主鼠标光圈跟随指示器 */}
                {toolMode !== 'box' && (
                  <div 
                    ref={cursorIndicatorRef}
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: 0,
                      width: `${brushSize}px`,
                      height: `${brushSize}px`,
                      borderRadius: '50%',
                      border: toolMode === 'clone' ? '2px solid #38bdf8' : (isEraser ? '2px dashed #f43f5e' : '2px solid #ffffff'),
                      background: toolMode === 'clone' ? 'rgba(56, 189, 248, 0.3)' : (isEraser ? 'rgba(244,63,94,0.3)' : 'rgba(244, 63, 94, 0.45)'),
                      boxShadow: toolMode === 'clone' ? '0 0 10px #38bdf8' : '0 0 10px rgba(244, 63, 94, 0.8)',
                      pointerEvents: 'none',
                      zIndex: 35,
                      display: 'none'
                    }}
                  />
                )}

                {/* 📐 高亮矩形选区覆盖层 (高 z-index 确保 100% 绝对可见) */}
                {boxes.map((box, idx) => {
                  const natBoxW = Math.round(box.width * scaleX);
                  const natBoxH = Math.round(box.height * scaleY);

                  return (
                    <div 
                      key={box.id}
                      style={{
                        position: 'absolute',
                        left: `${box.x}px`,
                        top: `${box.y}px`,
                        width: `${box.width}px`,
                        height: `${box.height}px`,
                        border: '2px solid #ef4444',
                        background: 'rgba(239, 68, 68, 0.28)',
                        boxShadow: '0 0 14px rgba(239, 68, 68, 0.6), inset 0 0 10px rgba(239, 68, 68, 0.3)',
                        pointerEvents: 'none',
                        zIndex: 36
                      }}
                    >
                      <div style={{
                        position: 'absolute',
                        top: '-22px',
                        left: 0,
                        background: '#ef4444',
                        color: '#fff',
                        fontSize: '10px',
                        fontWeight: '700',
                        padding: '1px 6px',
                        borderRadius: '3px',
                        whiteSpace: 'nowrap',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        pointerEvents: 'auto'
                      }}>
                        <span>{box.label ? `🎯 ${box.label}` : `选区 ${idx + 1}`} ({natBoxW}×{natBoxH}px)</span>
                        <span 
                          onClick={(e) => handleDeleteBox(box.id, e)}
                          style={{ cursor: 'pointer', fontWeight: 'bold', fontSize: '11px', padding: '0 2px' }}
                          title="删除此选区"
                        >
                          ✕
                        </span>
                      </div>
                    </div>
                  );
                })}

                {/* AI Radar Scan Animation Overlay */}
                {isAiScanning && (
                  <div style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'rgba(168, 85, 247, 0.25)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 40,
                    border: '2px solid #c084fc'
                  }}>
                    <div style={{
                      width: '100%',
                      height: '4px',
                      background: 'linear-gradient(90deg, transparent, #c084fc, #67e8f9, transparent)',
                      position: 'absolute',
                      top: '0',
                      animation: 'radarScan 1.5s infinite ease-in-out'
                    }} />
                    <div style={{ background: 'rgba(15, 23, 42, 0.85)', padding: '8px 18px', borderRadius: '20px', color: '#c084fc', fontSize: '13px', fontWeight: 'bold' }}>
                      🤖 AI 正在全图智能定位水印与 LOGO...
                    </div>
                  </div>
                )}

                {/* Processing Overlay */}
                {isProcessing && (
                  <div style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'rgba(0, 0, 0, 0.88)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 50,
                    padding: '20px'
                  }}>
                    <div style={{ fontSize: '17px', fontWeight: '700', color: '#fff', marginBottom: '12px' }}>
                      {toolMode === 'clone' ? '🎨 正在合成全高清仿制图章成片...' : (inpaintEngine === 'ai_generative' ? '✨ 正在进行零接缝泊松融合与结构质感生成式修复...' : '⏳ 正在进行本地极速去水印渲染...')}
                    </div>
                    <div style={{ width: '280px', height: '8px', background: 'rgba(255,255,255,0.1)', borderRadius: '4px', overflow: 'hidden', marginBottom: '10px' }}>
                      <div style={{ width: `${processProgress}%`, height: '100%', background: 'linear-gradient(90deg, #a855f7, #10b981)', transition: 'width 0.1s' }} />
                    </div>
                    <span style={{ fontSize: '13px', color: '#10b981', fontWeight: 'bold' }}>
                      {processProgress}% 完成
                    </span>
                  </div>
                )}

              </div>
            </div>

            {/* Action Bar */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              paddingTop: '6px'
            }}>
              <span style={{ fontSize: '12px', color: 'var(--color-text-sub)' }}>
                {toolMode === 'box' ? (
                  <span>💡 <b>鼠标拉框用法</b>：按住鼠标左键在水印处拖拽即可画出红色方框；也可用顶部【📍 快捷框选】一键打标！</span>
                ) : toolMode === 'clone' ? (
                  <span>💡 <b>仿制图章用法</b>：1.在干净区域点击一次设为【🎯 取样源】 2.在水印处按住涂抹，源点纹理将<b>实时镜像克隆覆盖</b>！</span>
                ) : (
                  <span>💡 <b>画笔涂抹提示</b>：用鼠标直接在水印文字上涂抹，涂抹轨迹会呈现<b>高亮珊瑚红色</b>；涂完一键消除！</span>
                )}
              </span>

              <button
                type="button"
                onClick={handleExecuteRemoval}
                disabled={isProcessing}
                className="btn btn-primary"
                style={{
                  padding: '11px 32px',
                  fontSize: '14.5px',
                  fontWeight: '700',
                  background: toolMode === 'clone'
                    ? 'linear-gradient(135deg, #06b6d4 0%, #3b82f6 100%)'
                    : (inpaintEngine === 'ai_generative' 
                      ? 'linear-gradient(135deg, #a855f7 0%, #6366f1 100%)'
                      : 'linear-gradient(135deg, #10b981 0%, #059669 100%)'),
                  boxShadow: toolMode === 'clone' ? '0 4px 16px rgba(6, 182, 212, 0.4)' : '0 4px 16px rgba(168, 85, 247, 0.4)'
                }}
              >
                {isProcessing ? `⏳ 修复中 (${processProgress}%)` : (toolMode === 'clone' ? `💾 确认并导出图章克隆成片` : (inpaintEngine === 'ai_generative' ? `✨ AI 一键零接缝生成消除` : `⚡ 本地极速消除`))}
              </button>
            </div>

          </div>
        )}

      </div>

      {/* 2. Processed Results History */}
      {processedResults.length > 0 && (
        <div className="glass-panel" style={{ padding: '20px', background: 'rgba(255, 255, 255, 0.02)' }}>
          <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#fff', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            🎉 去水印修复成片历史 ({processedResults.length} 个)
          </h3>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
            {processedResults.map(res => (
              <div 
                key={res.id} 
                style={{
                  background: '#0d0f17',
                  borderRadius: '12px',
                  border: '1px solid var(--color-border)',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}
              >
                <div 
                  onClick={() => setPreviewModalItem(res)}
                  style={{
                    height: '190px',
                    borderRadius: '8px',
                    overflow: 'hidden',
                    background: '#000',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    position: 'relative'
                  }}
                  title="点击全屏放大预览成片与细节对比"
                >
                  {res.isVideo ? (
                    <video src={res.url} controls style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                  ) : (
                    <img src={res.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                  )}
                  <div style={{
                    position: 'absolute',
                    bottom: '8px',
                    right: '8px',
                    background: 'rgba(0,0,0,0.7)',
                    color: '#fff',
                    fontSize: '11px',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    pointerEvents: 'none'
                  }}>
                    🔍 放大对比
                  </div>
                </div>

                <div style={{ fontSize: '13px', fontWeight: '600', color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={res.name}>
                  {res.name}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', color: 'var(--color-text-sub)' }}>
                  <span>📐 {res.width} × {res.height} px</span>
                  <span>📦 {formatFileSize(res.size)}</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px', marginTop: '4px' }}>
                  <button 
                    className="btn btn-primary btn-sm"
                    onClick={() => handleDownload(res)}
                    style={{ fontSize: '11.5px', padding: '6px 4px' }}
                    title="下载无水印成片"
                  >
                    💾 下载原画
                  </button>
                  <button 
                    className="btn btn-secondary btn-sm"
                    onClick={() => onSendToCompressor && onSendToCompressor(res)}
                    style={{ fontSize: '11.5px', padding: '6px 4px', borderColor: 'rgba(16, 185, 129, 0.5)', color: '#34d399', background: 'rgba(16, 185, 129, 0.08)' }}
                    title="送去压缩中心进行画质/体积瘦身"
                  >
                    ⚡ 送去压缩
                  </button>
                  <button 
                    className="btn btn-secondary btn-sm"
                    onClick={() => handlePushWriter(res)}
                    style={{ fontSize: '11.5px', padding: '6px 4px', borderColor: 'rgba(99, 102, 241, 0.4)', color: '#818cf8' }}
                    title="存入 SEO 写作媒体库"
                  >
                    🚀 存写作库
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Full-Scale Comparison Lightbox Modal */}
      {previewModalItem && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.88)',
          backdropFilter: 'blur(12px)',
          zIndex: 9999,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px'
        }}>
          <div style={{
            background: '#0d111a',
            border: '1px solid var(--color-border)',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '1080px',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 20px 60px rgba(0,0,0,0.9)'
          }}>
            {/* Modal Header */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '16px 20px',
              borderBottom: '1px solid var(--color-border)'
            }}>
              <div>
                <h3 style={{ fontSize: '16px', fontWeight: '800', color: '#fff', margin: 0 }}>
                  🔍 去水印修复画质与细节比对
                </h3>
                <span style={{ fontSize: '12px', color: 'var(--color-text-sub)' }}>
                  {previewModalItem.name} ({previewModalItem.width} × {previewModalItem.height} px)
                </span>
              </div>

              <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                <button 
                  className="btn btn-primary btn-sm"
                  onClick={() => handleDownload(previewModalItem)}
                >
                  💾 下载成片
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewModalItem(null)}
                  style={{
                    background: 'rgba(255,255,255,0.1)',
                    border: 'none',
                    color: '#fff',
                    borderRadius: '50%',
                    width: '32px',
                    height: '32px',
                    cursor: 'pointer',
                    fontSize: '16px'
                  }}
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Modal Body: Split Compare View */}
            <div style={{
              flex: 1,
              padding: '20px',
              overflow: 'auto',
              display: 'grid',
              gridTemplateColumns: previewModalItem.originalUrl ? '1fr 1fr' : '1fr',
              gap: '16px',
              alignItems: 'center'
            }}>
              {previewModalItem.originalUrl && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 'bold', color: '#f43f5e' }}>
                    🔴 去除前原图 (带水印):
                  </span>
                  <div style={{ background: '#000', borderRadius: '8px', overflow: 'hidden', maxHeight: '560px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <img src={previewModalItem.originalUrl} alt="" style={{ maxWidth: '100%', maxHeight: '560px', objectFit: 'contain' }} />
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: 'bold', color: '#10b981' }}>
                  🟢 去除后成片 (✨ 零接缝无痕修复):
                </span>
                <div style={{ background: '#000', borderRadius: '8px', overflow: 'hidden', maxHeight: '560px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <img src={previewModalItem.url} alt="" style={{ maxWidth: '100%', maxHeight: '560px', objectFit: 'contain' }} />
                </div>
              </div>
            </div>

          </div>
        </div>
      )}
        </>
      )}

    </div>
  );
}
