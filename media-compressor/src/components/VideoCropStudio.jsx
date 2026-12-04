import React, { useState, useEffect, useRef, useCallback } from 'react';
import { cropAndTrimVideo } from '../utils/videoCompressor';
import { formatFileSize, getExtFromMime } from '../utils/imageCompressor';

const RATIO_PRESETS = [
  { id: '9:16', label: '9:16 竖屏 (短视频/Pin/Reels/Shorts)', ratio: 9 / 16 },
  { id: '1:1', label: '1:1 正方形 (Feed 社区/头图)', ratio: 1 },
  { id: '4:3', label: '4:3 标准屏幕 (横)', ratio: 4 / 3 },
  { id: '3:4', label: '3:4 标准屏幕 (竖)', ratio: 3 / 4 },
  { id: '3:2', label: '3:2 单反相机 (横)', ratio: 3 / 2 },
  { id: '2:3', label: '2:3 单反相机 (竖)', ratio: 2 / 3 },
  { id: '16:9', label: '16:9 横屏 (视频大图/Banner)', ratio: 16 / 9 },
  { id: 'free', label: '自由比例选区', ratio: null }
];

const SPEED_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export default function VideoCropStudio({ onPushToWriter, onSendToCompressor, externalVideo, externalMedia }) {
  const [currentMedia, setCurrentMedia] = useState(null); // { file, name, previewUrl, isVideo, size }
  const [selectedRatioId, setSelectedRatioId] = useState('9:16');

  // Image Transformations
  const [rotation, setRotation] = useState(0);
  const [flipX, setFlipX] = useState(false);
  const [flipY, setFlipY] = useState(false);

  // Sync external media when sent from compression list
  useEffect(() => {
    const target = externalMedia || externalVideo;
    if (target) {
      const isVideo = target.isVideo ?? (target.file?.type?.startsWith('video/') || /\.(mp4|mov|webm|avi)$/i.test(target.name));
      setCurrentMedia({
        ...target,
        isVideo
      });
    }
  }, [externalVideo, externalMedia]);

  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });
  const [displaySize, setDisplaySize] = useState({ width: 0, height: 0 });
  const [totalDuration, setTotalDuration] = useState(0);

  // Video Time trim range (seconds)
  const [startTime, setStartTime] = useState(0);
  const [endTime, setEndTime] = useState(0);

  // Quality mode for video
  const [qualityMode, setQualityMode] = useState('lossless');
  const [speedRate, setSpeedRate] = useState(1);

  // Crop rectangle in display pixel coordinates { x, y, width, height }
  const [cropBox, setCropBox] = useState({ x: 20, y: 10, width: 180, height: 320 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragMode, setDragMode] = useState(null);
  const [dragStart, setDragStart] = useState({ mouseX: 0, mouseY: 0, boxX: 0, boxY: 0, boxW: 0, boxH: 0 });

  // Rendering state
  const [isRendering, setIsRendering] = useState(false);
  const [renderProgress, setRenderProgress] = useState(0);

  // History of cropped results
  const [croppedResults, setCroppedResults] = useState([]);
  const [isStudioDragOver, setIsStudioDragOver] = useState(false);
  const studioDragCounterRef = useRef(0);

  const mediaRef = useRef(null);
  const fileInputRef = useRef(null);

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

  // Initialize crop box on display size change
  const initCropBox = useCallback((dispW, dispH, ratioId) => {
    if (!dispW || !dispH) return;
    const preset = RATIO_PRESETS.find(p => p.id === ratioId);
    let boxW = Math.round(dispW * 0.85);
    let boxH = Math.round(dispH * 0.85);

    if (preset && preset.ratio) {
      const targetRatio = preset.ratio;
      if (boxW / boxH > targetRatio) {
        boxW = Math.round(boxH * targetRatio);
      } else {
        boxH = Math.round(boxW / targetRatio);
      }
    }

    boxW = Math.max(30, Math.min(dispW, boxW));
    boxH = Math.max(30, Math.min(dispH, boxH));
    const boxX = Math.max(0, Math.round((dispW - boxW) / 2));
    const boxY = Math.max(0, Math.round((dispH - boxH) / 2));

    setCropBox({ x: boxX, y: boxY, width: boxW, height: boxH });
  }, []);

  const handleClearMedia = () => {
    if (mediaRef.current?.pause) mediaRef.current.pause();
    if (currentMedia?.ownsPreviewUrl) URL.revokeObjectURL(currentMedia.previewUrl);
    setCurrentMedia(null);
    setNaturalSize({ width: 0, height: 0 });
    setDisplaySize({ width: 0, height: 0 });
    setTotalDuration(0);
    setStartTime(0);
    setEndTime(0);
    setRotation(0);
    setFlipX(false);
    setFlipY(false);
    setSpeedRate(1);
    setIsDragging(false);
    setDragMode(null);
    setRenderProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Handle uploaded media file
  const handleSelectFile = (file) => {
    if (!file || isRendering) return;
    const isVideo = file.type.startsWith('video/') || /\.(mp4|mov|webm|avi)$/i.test(file.name);
    if (currentMedia?.ownsPreviewUrl) {
      URL.revokeObjectURL(currentMedia.previewUrl);
    }
    const previewUrl = URL.createObjectURL(file);
    setCurrentMedia({
      file,
      name: file.name,
      previewUrl,
      ownsPreviewUrl: true,
      isVideo,
      size: file.size
    });
    setRotation(0);
    setFlipX(false);
    setFlipY(false);
    setSpeedRate(1);
  };

  const handleMediaLoaded = (e) => {
    const el = e.target;
    const isVid = el.tagName === 'VIDEO';
    const natW = (isVid ? el.videoWidth : el.naturalWidth) || el.width || 800;
    const natH = (isVid ? el.videoHeight : el.naturalHeight) || el.height || 600;
    const dur = isVid ? (el.duration || 10) : 0;

    setNaturalSize({ width: natW, height: natH });
    setTotalDuration(dur);
    setStartTime(0);
    setEndTime(dur);

    const screenMaxW = typeof window !== 'undefined' ? Math.min(window.innerWidth - 48, 760) : 760;
    const maxW = Math.max(280, screenMaxW);
    const maxH = 400;
    const scale = Math.min(maxW / natW, maxH / natH, 1);
    const dispW = Math.max(120, Math.round(natW * scale));
    const dispH = Math.max(120, Math.round(natH * scale));

    setDisplaySize({ width: dispW, height: dispH });
    initCropBox(dispW, dispH, selectedRatioId);
  };

  const handleSelectRatio = (ratioId) => {
    setSelectedRatioId(ratioId);
    if (displaySize.width && displaySize.height) {
      initCropBox(displaySize.width, displaySize.height, ratioId);
    }
  };

  // Transformation actions
  const handleRotateLeft = () => setRotation(prev => (prev + 270) % 360);
  const handleRotateRight = () => setRotation(prev => (prev + 90) % 360);
  const handleFlipX = () => setFlipX(prev => !prev);
  const handleFlipY = () => setFlipY(prev => !prev);
  const handleReset = () => {
    setRotation(0);
    setFlipX(false);
    setFlipY(false);
    setSpeedRate(1);
    setSelectedRatioId('9:16');
    if (displaySize.width && displaySize.height) {
      initCropBox(displaySize.width, displaySize.height, '9:16');
    }
  };

  useEffect(() => {
    if (mediaRef.current && currentMedia?.isVideo) {
      mediaRef.current.playbackRate = speedRate;
    }
  }, [speedRate, currentMedia]);

  // Mouse & Touch drag & resize handlers
  const handleMouseDown = (e, mode) => {
    const clientX = e.clientX ?? e.touches?.[0]?.clientX;
    const clientY = e.clientY ?? e.touches?.[0]?.clientY;
    if (clientX === undefined || clientY === undefined) return;

    if (e.cancelable && e.type !== 'touchstart') e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
    setDragMode(mode);
    setDragStart({
      mouseX: clientX,
      mouseY: clientY,
      boxX: cropBox.x,
      boxY: cropBox.y,
      boxW: cropBox.width,
      boxH: cropBox.height
    });
  };

  useEffect(() => {
    const handleMouseMove = (e) => {
      if (!isDragging || !displaySize.width || !displaySize.height) return;

      const clientX = e.clientX ?? e.touches?.[0]?.clientX;
      const clientY = e.clientY ?? e.touches?.[0]?.clientY;
      if (clientX === undefined || clientY === undefined) return;

      const dx = clientX - dragStart.mouseX;
      const dy = clientY - dragStart.mouseY;
      const maxW = displaySize.width;
      const maxH = displaySize.height;

      const preset = RATIO_PRESETS.find(p => p.id === selectedRatioId);
      const ratio = preset?.ratio;

      if (dragMode === 'move') {
        const newX = Math.max(0, Math.min(maxW - dragStart.boxW, dragStart.boxX + dx));
        const newY = Math.max(0, Math.min(maxH - dragStart.boxH, dragStart.boxY + dy));
        setCropBox(prev => ({ ...prev, x: newX, y: newY }));
      } else {
        let newX = dragStart.boxX;
        let newY = dragStart.boxY;
        let newW = dragStart.boxW;
        let newH = dragStart.boxH;

        if (dragMode.includes('e')) newW = Math.max(30, Math.min(maxW - dragStart.boxX, dragStart.boxW + dx));
        if (dragMode.includes('s')) newH = Math.max(30, Math.min(maxH - dragStart.boxY, dragStart.boxH + dy));
        if (dragMode.includes('w')) {
          const clampedW = Math.max(30, Math.min(dragStart.boxX + dragStart.boxW, dragStart.boxW - dx));
          newX = dragStart.boxX + (dragStart.boxW - clampedW);
          newW = clampedW;
        }
        if (dragMode.includes('n')) {
          const clampedH = Math.max(30, Math.min(dragStart.boxY + dragStart.boxH, dragStart.boxH - dy));
          newY = dragStart.boxY + (dragStart.boxH - clampedH);
          newH = clampedH;
        }

        // Lock ratio
        if (ratio) {
          if (dragMode.includes('e') || dragMode.includes('w')) {
            newH = Math.round(newW / ratio);
            if (newY + newH > maxH) {
              newH = maxH - newY;
              newW = Math.round(newH * ratio);
            }
          } else {
            newW = Math.round(newH * ratio);
            if (newX + newW > maxW) {
              newW = maxW - newX;
              newH = Math.round(newW / ratio);
            }
          }
        }

        setCropBox({ x: Math.max(0, newX), y: Math.max(0, newY), width: Math.max(30, newW), height: Math.max(30, newH) });
      }
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      setDragMode(null);
    };

    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      window.addEventListener('touchmove', handleMouseMove, { passive: true });
      window.addEventListener('touchend', handleMouseUp);
    }

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('touchmove', handleMouseMove);
      window.removeEventListener('touchend', handleMouseUp);
    };
  }, [isDragging, dragMode, dragStart, displaySize, selectedRatioId]);

  // Output pixel calculation
  const isRot90 = rotation === 90 || rotation === 270;
  const currentEffW = isRot90 ? (naturalSize.height || 800) : (naturalSize.width || 800);
  const currentEffH = isRot90 ? (naturalSize.width || 600) : (naturalSize.height || 600);
  const scaleX = displaySize.width ? currentEffW / displaySize.width : 1;
  const scaleY = displaySize.height ? currentEffH / displaySize.height : 1;

  let outPixelsW = Math.round(cropBox.width * scaleX);
  let outPixelsH = Math.round(cropBox.height * scaleY);
  if (outPixelsW % 2 !== 0) outPixelsW += 1;
  if (outPixelsH % 2 !== 0) outPixelsH += 1;

  // Video time slider handlers
  const handleStartTimeChange = (val) => {
    const num = Math.min(parseFloat(val), Math.max(0, endTime - 0.5));
    setStartTime(num);
    if (mediaRef.current && currentMedia?.isVideo) mediaRef.current.currentTime = num;
  };

  const handleEndTimeChange = (val) => {
    const num = Math.max(parseFloat(val), startTime + 0.5);
    setEndTime(num);
    if (mediaRef.current && currentMedia?.isVideo) mediaRef.current.currentTime = num;
  };

  // Perform Image Crop
  const executeImageCrop = () => {
    if (!mediaRef.current) return;
    const img = mediaRef.current;

    // Step 1: Base Transformed Canvas
    const baseCanvas = document.createElement('canvas');
    const natW = img.naturalWidth || naturalSize.width || 800;
    const natH = img.naturalHeight || naturalSize.height || 600;

    if (rotation === 90 || rotation === 270) {
      baseCanvas.width = natH;
      baseCanvas.height = natW;
    } else {
      baseCanvas.width = natW;
      baseCanvas.height = natH;
    }

    const bCtx = baseCanvas.getContext('2d');
    bCtx.imageSmoothingEnabled = true;
    bCtx.imageSmoothingQuality = 'high';
    bCtx.save();
    bCtx.translate(baseCanvas.width / 2, baseCanvas.height / 2);
    bCtx.rotate((rotation * Math.PI) / 180);
    bCtx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
    bCtx.drawImage(img, -natW / 2, -natH / 2);
    bCtx.restore();

    // Step 2: Final Crop Region Canvas
    const finalCanvas = document.createElement('canvas');
    const cropNatX = Math.max(0, Math.round(cropBox.x * scaleX));
    const cropNatY = Math.max(0, Math.round(cropBox.y * scaleY));
    const cropNatW = Math.max(1, Math.min(baseCanvas.width - cropNatX, outPixelsW));
    const cropNatH = Math.max(1, Math.min(baseCanvas.height - cropNatY, outPixelsH));

    finalCanvas.width = cropNatW;
    finalCanvas.height = cropNatH;

    const fCtx = finalCanvas.getContext('2d');
    fCtx.imageSmoothingEnabled = true;
    fCtx.imageSmoothingQuality = 'high';
    fCtx.drawImage(
      baseCanvas,
      cropNatX, cropNatY, cropNatW, cropNatH,
      0, 0, cropNatW, cropNatH
    );

    const targetMime = currentMedia.file?.type || 'image/jpeg';
    finalCanvas.toBlob((croppedBlob) => {
      if (!croppedBlob) {
        alert('生成裁剪图片失败');
        return;
      }
      const croppedUrl = URL.createObjectURL(croppedBlob);
      const baseName = (currentMedia.name || 'image').replace(/\.[a-zA-Z0-9]+$/, '');
      const ratioTag = selectedRatioId.replace(':', '-');
      const outputName = `${baseName}_crop_${ratioTag}_${cropNatW}x${cropNatH}${getExtFromMime(targetMime)}`;

      const newEntry = {
        id: `crop_img_${Date.now()}`,
        name: outputName,
        blob: croppedBlob,
        url: croppedUrl,
        width: cropNatW,
        height: cropNatH,
        size: croppedBlob.size,
        isVideo: false,
        ratioLabel: selectedRatioId,
        createdAt: new Date().toLocaleTimeString()
      };

      setCroppedResults(prev => [newEntry, ...prev]);
    }, targetMime, 0.96);
  };

  // Perform Video Crop
  const executeVideoCrop = async () => {
    if (!currentMedia?.file && !currentMedia?.previewUrl) return;

    setIsRendering(true);
    setRenderProgress(1);

    try {
      const sourceFile = currentMedia.file || currentMedia.previewUrl;
      let cropNatX = Math.round(cropBox.x * scaleX);
      let cropNatY = Math.round(cropBox.y * scaleY);
      if (cropNatX % 2 !== 0) cropNatX -= 1;
      if (cropNatY % 2 !== 0) cropNatY -= 1;

      const qualityFactor = qualityMode === 'lossless' ? 1.0 : 0.85;

      const result = await cropAndTrimVideo(sourceFile, {
        cropX: Math.max(0, cropNatX),
        cropY: Math.max(0, cropNatY),
        cropW: outPixelsW,
        cropH: outPixelsH,
        startTime: startTime,
        endTime: endTime,
        format: 'mp4',
        quality: qualityFactor,
        fps: 30,
        speedRate
      }, (prog) => {
        setRenderProgress(prog);
      });

      setIsRendering(false);

      const baseName = (currentMedia.name || 'video').replace(/\.[a-zA-Z0-9]+$/, '');
      const ratioTag = selectedRatioId.replace(':', '-');
      const speedTag = speedRate === 1 ? '' : `_${speedRate}x`;
      const outputName = `${baseName}_${ratioTag}${speedTag}_${result.duration.toFixed(1)}s${result.ext || '.mp4'}`;

      const newEntry = {
        id: `crop_vid_${Date.now()}`,
        name: outputName,
        blob: result.blob,
        url: result.url,
        width: result.width,
        height: result.height,
        duration: result.duration,
        size: result.compressedSize,
        isVideo: true,
        ratioLabel: selectedRatioId,
        speedRate,
        createdAt: new Date().toLocaleTimeString()
      };

      setCroppedResults(prev => [newEntry, ...prev]);
    } catch (err) {
      setIsRendering(false);
      alert('视频裁剪渲染失败: ' + err.message);
    }
  };

  const handleStartCrop = () => {
    if (currentMedia?.isVideo) {
      executeVideoCrop();
    } else {
      executeImageCrop();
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
        alert(`✅ 成功将【${res.name}】存入写文系统媒体库！`);
      } catch (err) {
        alert('无法保存至浏览器 LocalStorage: ' + err.message);
      }
    };
    reader.readAsDataURL(res.blob);
  };

  const sourceClipDuration = Math.max(0.1, endTime - startTime);
  const clipDuration = sourceClipDuration.toFixed(1);
  const outputDuration = (sourceClipDuration / speedRate).toFixed(1);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      
      {/* 1. Upload & Workbench */}
      <div className="glass-panel" style={{ padding: '24px', background: 'rgba(255, 255, 255, 0.02)' }}>
        
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '20px' }}>
          <div>
            <h2 style={{ fontSize: '18px', fontWeight: '800', color: '#fff', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
              ✂️ 空间比例与构图裁剪工坊 (图片 / 视频通用)
            </h2>
            <p style={{ fontSize: '12.5px', color: 'var(--color-text-sub)', margin: '4px 0 0 0' }}>
              9:16 竖屏短视频/小红书构图 · 1:1 正方形 · 自由选区比例 · 旋转与翻转 · 毫秒级极清原画导出
            </p>
          </div>

          <div>
            <input 
              ref={fileInputRef}
              type="file" 
              accept="image/*,video/*,.mp4,.mov,.webm" 
              style={{ display: 'none' }}
              disabled={isRendering}
              onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) handleSelectFile(file); }}
            />
            <button
              type="button"
              disabled={isRendering}
              onClick={() => fileInputRef.current?.click()}
              className="btn btn-primary btn-sm"
              style={{ background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)', padding: '8px 16px', fontSize: '13px' }}
            >
              {currentMedia ? '📁 上传下一张 / 更换媒体' : '📁 上传媒体 (图片或视频)'}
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
              border: '2px dashed rgba(99, 102, 241, 0.4)',
              borderRadius: '16px',
              padding: '48px 20px',
              textAlign: 'center',
              cursor: 'pointer',
              background: isStudioDragOver ? 'rgba(99, 102, 241, 0.12)' : 'rgba(99, 102, 241, 0.03)',
              boxShadow: isStudioDragOver ? '0 0 30px rgba(99, 102, 241, 0.4)' : 'none',
              transition: 'all 0.2s'
            }}
          >
            <div style={{ fontSize: '38px', marginBottom: '10px' }}>✂️</div>
            <h3 style={{ fontSize: '17px', fontWeight: '700', color: '#fff', margin: '0 0 6px 0' }}>
              {isStudioDragOver ? '释放鼠标立即载入裁剪' : '点击或拖拽上传需要裁剪的图片 / 视频'}
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--color-text-sub)', margin: 0 }}>
              支持 PNG、JPG、WebP 图片，以及 MP4、MOV、WebM 视频 · 支持自由选区与标准画幅一键裁切
            </p>
          </div>
        ) : (
          /* Active Editing Workbench */
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

            {/* Media Info & Change */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className="badge badge-indigo" style={{ fontSize: '11px' }}>
                  {currentMedia.isVideo ? '🎥 视频' : '🖼️ 图片'}
                </span>
                <span style={{ fontWeight: '700', color: '#fff', fontSize: '15px' }}>
                  {currentMedia.name}
                </span>
                <span style={{ fontSize: '12px', color: 'var(--color-text-sub)' }}>
                  ({formatFileSize(currentMedia.size)} · 原尺寸 {naturalSize.width} × {naturalSize.height} px)
                </span>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '12px' }}
                >
                  🔄 更换文件
                </button>
                <button type="button" className="btn btn-secondary btn-sm" disabled={isRendering} onClick={handleClearMedia}>清空当前文件</button>
              </div>
            </div>

            {/* Toolbar: Ratio Presets & Transforms */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              padding: '12px 16px',
              background: 'rgba(255, 255, 255, 0.02)',
              borderRadius: '10px',
              border: '1px solid var(--color-border)'
            }}>
              {/* Ratio Buttons */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '12px', color: 'var(--color-text-sub)', fontWeight: '600' }}>目标比例:</span>
                {RATIO_PRESETS.map(p => {
                  const isSelected = selectedRatioId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectRatio(p.id)}
                      disabled={isRendering}
                      style={{
                        border: 'none',
                        background: isSelected ? 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)' : 'rgba(255, 255, 255, 0.05)',
                        color: isSelected ? '#ffffff' : 'var(--color-text-secondary)',
                        padding: '5px 12px',
                        borderRadius: '6px',
                        fontSize: '12.5px',
                        fontWeight: isSelected ? '700' : '500',
                        cursor: 'pointer',
                        transition: 'all 0.15s'
                      }}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              {/* Transform Buttons (For images) */}
              {!currentMedia.isVideo ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <button
                    type="button"
                    onClick={handleRotateLeft}
                    className="btn btn-secondary btn-sm"
                    style={{ padding: '4px 8px', fontSize: '11.5px' }}
                    title="向左旋转 90 度"
                  >
                    ↺ 左旋
                  </button>
                  <button
                    type="button"
                    onClick={handleRotateRight}
                    className="btn btn-secondary btn-sm"
                    style={{ padding: '4px 8px', fontSize: '11.5px' }}
                    title="向右旋转 90 度"
                  >
                    ↻ 右旋
                  </button>
                  <button
                    type="button"
                    onClick={handleFlipX}
                    className="btn btn-secondary btn-sm"
                    style={{ padding: '4px 8px', fontSize: '11.5px' }}
                    title="水平翻转"
                  >
                    ⇄ 翻转
                  </button>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="btn btn-secondary btn-sm"
                    style={{ padding: '4px 8px', fontSize: '11.5px' }}
                    title="重置"
                  >
                    🔄 重置
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--color-text-sub)', fontWeight: '600' }}>渲染画质:</span>
                  <select
                    className="select-input"
                    style={{ fontSize: '12px', padding: '4px 8px' }}
                    value={qualityMode}
                    onChange={(e) => setQualityMode(e.target.value)}
                  >
                    <option value="lossless">💎 100% 极清原画无损 (18Mbps)</option>
                    <option value="balanced">⚡ 高清平衡 (8Mbps)</option>
                  </select>
                </div>
              )}
            </div>

            {/* Viewport Canvas & Crop Box */}
            <div style={{
              padding: '24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#07080d',
              borderRadius: '12px',
              border: '1px solid var(--color-border)',
              position: 'relative',
              overflow: 'hidden',
              userSelect: 'none',
              minHeight: '380px'
            }}>
              <div style={{
                position: 'relative',
                boxShadow: '0 10px 40px rgba(0,0,0,0.85)',
                display: 'inline-block',
                lineHeight: 0
              }}>
                {/* Media Element */}
                {currentMedia.isVideo ? (
                  <video 
                    ref={mediaRef}
                    src={currentMedia.previewUrl} 
                    autoPlay
                    loop
                    muted
                    playsInline
                    onLoadedMetadata={handleMediaLoaded}
                    style={{
                      display: 'block',
                      width: displaySize.width > 0 ? `${displaySize.width}px` : 'auto',
                      height: displaySize.height > 0 ? `${displaySize.height}px` : 'auto',
                      maxWidth: '760px',
                      maxHeight: '400px',
                      objectFit: 'fill',
                      pointerEvents: 'none'
                    }}
                  />
                ) : (
                  <img 
                    ref={mediaRef}
                    src={currentMedia.previewUrl} 
                    alt=""
                    onLoad={handleMediaLoaded}
                    style={{
                      display: 'block',
                      width: displaySize.width > 0 ? `${displaySize.width}px` : 'auto',
                      height: displaySize.height > 0 ? `${displaySize.height}px` : 'auto',
                      maxWidth: '760px',
                      maxHeight: '400px',
                      objectFit: 'contain',
                      transform: `rotate(${rotation}deg) scale(${flipX ? -1 : 1}, ${flipY ? -1 : 1})`,
                      transition: isDragging ? 'none' : 'transform 0.15s ease',
                      pointerEvents: 'none'
                    }}
                  />
                )}

                {/* SVG Cutout Mask */}
                {displaySize.width > 0 && displaySize.height > 0 && (
                  <svg 
                    style={{ 
                      position: 'absolute', 
                      inset: 0, 
                      width: '100%', 
                      height: '100%', 
                      pointerEvents: 'none',
                      zIndex: 5
                    }}
                  >
                    <defs>
                      <mask id="media-crop-studio-mask">
                        <rect x="0" y="0" width="100%" height="100%" fill="white" />
                        <rect x={cropBox.x} y={cropBox.y} width={cropBox.width} height={cropBox.height} fill="black" />
                      </mask>
                    </defs>
                    <rect x="0" y="0" width="100%" height="100%" fill="rgba(0, 0, 0, 0.65)" mask="url(#media-crop-studio-mask)" />
                  </svg>
                )}

                {/* Interactive Crop Box */}
                {displaySize.width > 0 && displaySize.height > 0 && !isRendering && (
                  <div 
                    onMouseDown={(e) => handleMouseDown(e, 'move')}
                    style={{
                      position: 'absolute',
                      left: `${cropBox.x}px`,
                      top: `${cropBox.y}px`,
                      width: `${cropBox.width}px`,
                      height: `${cropBox.height}px`,
                      border: '2px solid #6366f1',
                      cursor: isDragging ? 'grabbing' : 'move',
                      zIndex: 10
                    }}
                  >
                    {/* Rule of Thirds Grid */}
                    <div style={{ position: 'absolute', left: '33.33%', top: 0, bottom: 0, width: '1px', background: 'rgba(255,255,255,0.3)', pointerEvents: 'none' }} />
                    <div style={{ position: 'absolute', left: '66.66%', top: 0, bottom: 0, width: '1px', background: 'rgba(255,255,255,0.3)', pointerEvents: 'none' }} />
                    <div style={{ position: 'absolute', top: '33.33%', left: 0, right: 0, height: '1px', background: 'rgba(255,255,255,0.3)', pointerEvents: 'none' }} />
                    <div style={{ position: 'absolute', top: '66.66%', left: 0, right: 0, height: '1px', background: 'rgba(255,255,255,0.3)', pointerEvents: 'none' }} />

                    {/* Dimension Tag */}
                    <div style={{
                      position: 'absolute',
                      top: '-24px',
                      left: '50%',
                      transform: 'translateX(-50%)',
                      background: '#4f46e5',
                      color: '#ffffff',
                      fontSize: '11px',
                      fontWeight: '700',
                      padding: '2px 8px',
                      borderRadius: '4px',
                      whiteSpace: 'nowrap',
                      pointerEvents: 'none',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.5)'
                    }}>
                      {outPixelsW} × {outPixelsH} px
                    </div>

                    {/* 8 Resize Handles */}
                    {['nw', 'ne', 'se', 'sw', 'n', 's', 'e', 'w'].map(handle => {
                      const isCorner = ['nw', 'ne', 'se', 'sw'].includes(handle);
                      let styleObj = {
                        position: 'absolute',
                        width: isCorner ? '10px' : '8px',
                        height: isCorner ? '10px' : '8px',
                        background: '#ffffff',
                        border: '1.5px solid #4f46e5',
                        borderRadius: '2px',
                        zIndex: 20
                      };

                      if (handle === 'nw') { styleObj.top = '-5px'; styleObj.left = '-5px'; styleObj.cursor = 'nwse-resize'; }
                      if (handle === 'ne') { styleObj.top = '-5px'; styleObj.right = '-5px'; styleObj.cursor = 'nesw-resize'; }
                      if (handle === 'se') { styleObj.bottom = '-5px'; styleObj.right = '-5px'; styleObj.cursor = 'nwse-resize'; }
                      if (handle === 'sw') { styleObj.bottom = '-5px'; styleObj.left = '-5px'; styleObj.cursor = 'nesw-resize'; }
                      if (handle === 'n') { styleObj.top = '-4px'; styleObj.left = '50%'; styleObj.transform = 'translateX(-50%)'; styleObj.cursor = 'ns-resize'; }
                      if (handle === 's') { styleObj.bottom = '-4px'; styleObj.left = '50%'; styleObj.transform = 'translateX(-50%)'; styleObj.cursor = 'ns-resize'; }
                      if (handle === 'w') { styleObj.left = '-4px'; styleObj.top = '50%'; styleObj.transform = 'translateY(-50%)'; styleObj.cursor = 'ew-resize'; }
                      if (handle === 'e') { styleObj.right = '-4px'; styleObj.top = '50%'; styleObj.transform = 'translateY(-50%)'; styleObj.cursor = 'ew-resize'; }

                      return (
                        <div 
                          key={handle}
                          onMouseDown={(e) => handleMouseDown(e, handle)}
                          style={styleObj}
                        />
                      );
                    })}
                  </div>
                )}

                {/* Rendering Overlay */}
                {isRendering && (
                  <div style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'rgba(0, 0, 0, 0.88)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 30,
                    padding: '20px'
                  }}>
                    <div style={{ fontSize: '17px', fontWeight: '700', color: '#fff', marginBottom: '12px' }}>
                      ⏳ 正在进行本地 100% 极清原画切片与音视频渲染...
                    </div>
                    <div style={{ width: '280px', height: '8px', background: 'rgba(255,255,255,0.1)', borderRadius: '4px', overflow: 'hidden', marginBottom: '10px' }}>
                      <div style={{ width: `${renderProgress}%`, height: '100%', background: 'linear-gradient(90deg, #6366f1, #10b981)', transition: 'width 0.1s' }} />
                    </div>
                    <span style={{ fontSize: '13px', color: '#10b981', fontWeight: 'bold' }}>
                      {renderProgress}% 完成
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Video-Only Time Trimming Slider */}
            {currentMedia.isVideo && (
              <div style={{
                padding: '14px 18px',
                background: 'rgba(255, 255, 255, 0.02)',
                borderRadius: '10px',
                border: '1px solid var(--color-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', color: 'var(--color-text-sub)' }}>
                  <span>⏱️ 起点: <b style={{ color: '#fff' }}>{startTime.toFixed(1)}s</b></span>
                  <span>截取区间: <b style={{ color: '#c084fc' }}>{startTime.toFixed(1)}s ~ {endTime.toFixed(1)}s</b> (时长: <b style={{ color: '#10b981' }}>{clipDuration} 秒</b>)</span>
                  <span>终点: <b style={{ color: '#fff' }}>{endTime.toFixed(1)}s</b></span>
                </div>

                <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <label style={{ fontSize: '11px', color: 'var(--color-text-sub)' }}>截取起点滑块</label>
                    <input 
                      type="range"
                      min="0"
                      max={Math.max(0.1, totalDuration - 0.2)}
                      step="0.1"
                      value={startTime}
                      disabled={isRendering}
                      onChange={(e) => handleStartTimeChange(e.target.value)}
                      style={{ width: '100%', accentColor: '#6366f1' }}
                    />
                  </div>

                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <label style={{ fontSize: '11px', color: 'var(--color-text-sub)' }}>截取终点滑块</label>
                    <input 
                      type="range"
                      min="0.2"
                      max={totalDuration || 10}
                      step="0.1"
                      value={endTime}
                      disabled={isRendering}
                      onChange={(e) => handleEndTimeChange(e.target.value)}
                      style={{ width: '100%', accentColor: '#10b981' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', marginTop: '4px' }}>
                  <div style={{ fontSize: '12px', color: 'var(--color-text-sub)' }}>
                    🎚️ 播放/导出倍速：<b style={{ color: '#fbbf24' }}>{speedRate}×</b>
                    <span style={{ marginLeft: '8px' }}>预计成片 <b style={{ color: '#10b981' }}>{outputDuration} 秒</b></span>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {SPEED_PRESETS.map(rate => (
                      <button
                        key={rate}
                        type="button"
                        disabled={isRendering}
                        onClick={() => setSpeedRate(rate)}
                        className="btn btn-sm"
                        style={{
                          minWidth: '50px',
                          padding: '5px 9px',
                          border: speedRate === rate ? '1px solid #f59e0b' : '1px solid var(--color-border)',
                          background: speedRate === rate ? 'rgba(245, 158, 11, 0.2)' : 'rgba(255,255,255,0.04)',
                          color: speedRate === rate ? '#fbbf24' : 'var(--color-text-sub)',
                          fontWeight: speedRate === rate ? '700' : '500'
                        }}
                      >
                        {rate}×
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Action Button */}
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={handleStartCrop}
                disabled={isRendering}
                className="btn btn-primary"
                style={{
                  padding: '11px 28px',
                  fontSize: '14px',
                  fontWeight: '700',
                  background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                  boxShadow: '0 4px 16px rgba(99, 102, 241, 0.4)'
                }}
              >
                {isRendering ? `⏳ 渲染中 (${renderProgress}%)` : `⚡ 导出 100% 极清原画裁剪成片 (${outPixelsW}×${outPixelsH}px)`}
              </button>
            </div>

          </div>
        )}
      </div>

      {/* 2. Cropped Results List */}
      {croppedResults.length > 0 && (
        <div className="glass-panel" style={{ padding: '20px', background: 'rgba(255, 255, 255, 0.02)' }}>
          <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#fff', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            🎉 裁剪成片历史 ({croppedResults.length} 个)
          </h3>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
            {croppedResults.map(res => (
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
                <div style={{ height: '180px', borderRadius: '8px', overflow: 'hidden', background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {res.isVideo ? (
                    <video src={res.url} controls style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                  ) : (
                    <img src={res.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                  )}
                </div>

                <div style={{ fontSize: '13px', fontWeight: '600', color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={res.name}>
                  {res.name}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', color: 'var(--color-text-sub)' }}>
                  <span>📐 {res.width} × {res.height} ({res.ratioLabel})</span>
                  <span>📦 {formatFileSize(res.size)} {res.duration ? `· ${res.duration.toFixed(1)}s` : ''} {res.speedRate && res.speedRate !== 1 ? `· ${res.speedRate}×` : ''}</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px', marginTop: '4px' }}>
                  <button 
                    className="btn btn-primary btn-sm"
                    onClick={() => handleDownload(res)}
                    style={{ fontSize: '11.5px', padding: '6px 4px' }}
                    title="下载 100% 极清原画裁剪成片"
                  >
                    💾 下载原画
                  </button>
                  <button 
                    className="btn btn-secondary btn-sm"
                    onClick={() => onSendToCompressor && onSendToCompressor(res)}
                    style={{ fontSize: '11.5px', padding: '6px 4px', borderColor: 'rgba(16, 185, 129, 0.5)', color: '#34d399', background: 'rgba(16, 185, 129, 0.08)' }}
                    title="将此裁剪成片一键导入压缩中心进行画质/体积瘦身"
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

    </div>
  );
}
