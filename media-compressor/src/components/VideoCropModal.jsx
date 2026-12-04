import React, { useState, useEffect, useRef, useCallback } from 'react';
import { cropAndTrimVideo } from '../utils/videoCompressor';
import { formatFileSize } from '../utils/imageCompressor';

const VIDEO_RATIO_PRESETS = [
  { id: '9:16', label: '9:16 竖屏 (TikTok/Pin/Reels)', ratio: 9 / 16 },
  { id: '1:1', label: '1:1 正方形 (Feed)', ratio: 1 },
  { id: '4:3', label: '4:3 标准屏幕 (横)', ratio: 4 / 3 },
  { id: '3:4', label: '3:4 标准屏幕 (竖)', ratio: 3 / 4 },
  { id: '3:2', label: '3:2 单反相机 (横)', ratio: 3 / 2 },
  { id: '2:3', label: '2:3 单反相机 (竖)', ratio: 2 / 3 },
  { id: '16:9', label: '16:9 横屏 (视频大图)', ratio: 16 / 9 },
  { id: 'free', label: '自由比例', ratio: null }
];

export default function VideoCropModal({ item, onClose, onApplyVideoCrop }) {
  const [selectedRatioId, setSelectedRatioId] = useState('9:16');
  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });
  const [displaySize, setDisplaySize] = useState({ width: 0, height: 0 });
  const [totalDuration, setTotalDuration] = useState(0);

  // Time trim range (seconds)
  const [startTime, setStartTime] = useState(0);
  const [endTime, setEndTime] = useState(0);

  // Crop rectangle in display pixel coordinates { x, y, width, height }
  const [cropBox, setCropBox] = useState({ x: 20, y: 10, width: 180, height: 320 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragMode, setDragMode] = useState(null); // 'move' | 'nw' | 'ne' | 'se' | 'sw' | 'n' | 's' | 'e' | 'w'
  const [dragStart, setDragStart] = useState({ mouseX: 0, mouseY: 0, boxX: 0, boxY: 0, boxW: 0, boxH: 0 });

  // Rendering state
  const [isRendering, setIsRendering] = useState(false);
  const [renderProgress, setRenderProgress] = useState(0);

  const videoRef = useRef(null);
  const videoSrc = item?.previewUrl || '';

  // Initialize crop box on display size change
  const initCropBox = useCallback((dispW, dispH, ratioId) => {
    if (!dispW || !dispH) return;
    const preset = VIDEO_RATIO_PRESETS.find(p => p.id === ratioId);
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

  // Handle video metadata load
  const handleVideoLoadedMetadata = (e) => {
    const vid = e.target;
    const natW = vid.videoWidth || 1280;
    const natH = vid.videoHeight || 720;
    const dur = vid.duration || 10;

    setNaturalSize({ width: natW, height: natH });
    setTotalDuration(dur);
    setStartTime(0);
    setEndTime(dur);

    // Calculate display dimensions bounded to 680x380
    const maxW = 680;
    const maxH = 380;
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

  // Mouse drag & resize handlers
  const handleMouseDown = (e, mode) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
    setDragMode(mode);
    setDragStart({
      mouseX: e.clientX,
      mouseY: e.clientY,
      boxX: cropBox.x,
      boxY: cropBox.y,
      boxW: cropBox.width,
      boxH: cropBox.height
    });
  };

  useEffect(() => {
    const handleMouseMove = (e) => {
      if (!isDragging || !displaySize.width || !displaySize.height) return;

      const dx = e.clientX - dragStart.mouseX;
      const dy = e.clientY - dragStart.mouseY;
      const maxW = displaySize.width;
      const maxH = displaySize.height;

      const preset = VIDEO_RATIO_PRESETS.find(p => p.id === selectedRatioId);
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
    }

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, dragMode, dragStart, displaySize, selectedRatioId]);

  // Real-time output pixel resolution calculation
  const displayScale = displaySize.width ? (naturalSize.width || 1280) / displaySize.width : 1;
  const outPixelsW = Math.round(cropBox.width * displayScale);
  const outPixelsH = Math.round(cropBox.height * displayScale);

  // Time trim seeking preview
  const handleStartTimeChange = (val) => {
    const num = Math.min(parseFloat(val), Math.max(0, endTime - 0.5));
    setStartTime(num);
    if (videoRef.current) {
      videoRef.current.currentTime = num;
    }
  };

  const handleEndTimeChange = (val) => {
    const num = Math.max(parseFloat(val), startTime + 0.5);
    setEndTime(num);
    if (videoRef.current) {
      videoRef.current.currentTime = num;
    }
  };

  // Start Video Spatial Crop & Trimming Render
  const handleStartRender = async () => {
    if (!item.file && !item.previewUrl) return;

    setIsRendering(true);
    setRenderProgress(1);

    try {
      const sourceFile = item.file || item.resultBlob || item.previewUrl;
      const cropNatX = Math.round(cropBox.x * displayScale);
      const cropNatY = Math.round(cropBox.y * displayScale);
      const cropNatW = outPixelsW;
      const cropNatH = outPixelsH;

      const result = await cropAndTrimVideo(sourceFile, {
        cropX: cropNatX,
        cropY: cropNatY,
        cropW: cropNatW,
        cropH: cropNatH,
        startTime: startTime,
        endTime: endTime,
        format: 'mp4',
        quality: 0.88,
        fps: 30
      }, (prog) => {
        setRenderProgress(prog);
      });

      setIsRendering(false);
      onApplyVideoCrop(item.id, result.blob, result.url, result);
      onClose();
    } catch (err) {
      setIsRendering(false);
      alert('视频裁剪渲染失败: ' + err.message);
    }
  };

  const clipDuration = Math.max(0.1, (endTime - startTime)).toFixed(1);

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      zIndex: 99999,
      background: 'rgba(0, 0, 0, 0.85)',
      backdropFilter: 'blur(10px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '20px'
    }}>
      <div style={{
        background: '#12141c',
        border: '1px solid var(--color-border)',
        borderRadius: '20px',
        width: '100%',
        maxWidth: '920px',
        maxHeight: '94vh',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        boxShadow: '0 20px 50px rgba(0,0,0,0.6)'
      }}>
        
        {/* Header */}
        <div style={{
          padding: '16px 24px',
          borderBottom: '1px solid var(--color-border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: 'rgba(255, 255, 255, 0.02)'
        }}>
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#fff', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
              🎥 视频空间比例与片段裁剪工坊 - {item.name}
            </h3>
            <p style={{ fontSize: '12px', color: 'var(--color-text-sub)', margin: '4px 0 0 0' }}>
              原分辨率: {naturalSize.width || '--'} × {naturalSize.height || '--'} px · 裁剪输出: <b style={{ color: '#c084fc' }}>{outPixelsW || '--'} × {outPixelsH || '--'} px</b>
            </p>
          </div>
          <button 
            className="btn btn-secondary btn-sm"
            onClick={onClose}
            disabled={isRendering}
            style={{ borderRadius: '50%', width: '32px', height: '32px', padding: 0 }}
          >
            ✕
          </button>
        </div>

        {/* Toolbar: Aspect Ratio Presets */}
        <div style={{
          padding: '12px 24px',
          background: 'rgba(255, 255, 255, 0.03)',
          borderBottom: '1px solid var(--color-border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px'
        }}>
          {/* Ratio Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '12px', color: 'var(--color-text-sub)', fontWeight: '600' }}>目标比例:</span>
            {VIDEO_RATIO_PRESETS.map(p => {
              const isSelected = selectedRatioId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectRatio(p.id)}
                  disabled={isRendering}
                  style={{
                    border: 'none',
                    background: isSelected ? 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)' : 'rgba(255, 255, 255, 0.06)',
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

          <div style={{ fontSize: '12px', color: 'var(--color-text-sub)' }}>
            🎬 裁剪时长: <b style={{ color: '#10b981' }}>{clipDuration} 秒</b> (总长 {totalDuration.toFixed(1)}s)
          </div>
        </div>

        {/* Viewport Video & Crop Box Container */}
        <div 
          style={{
            padding: '20px',
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#08090d',
            position: 'relative',
            overflow: 'hidden',
            userSelect: 'none',
            minHeight: '360px'
          }}
        >
          {/* Main Visual Video & Interactive Layer */}
          <div style={{
            position: 'relative',
            boxShadow: '0 10px 40px rgba(0,0,0,0.85)',
            display: 'inline-block',
            lineHeight: 0
          }}>
            {/* The Source Video Playing in Loop */}
            <video 
              ref={videoRef}
              src={videoSrc} 
              autoPlay
              loop
              muted
              playsInline
              onLoadedMetadata={handleVideoLoadedMetadata}
              style={{
                display: 'block',
                maxWidth: '680px',
                maxHeight: '380px',
                objectFit: 'contain',
                pointerEvents: 'none'
              }}
            />

            {/* SVG Cutout Mask (Darkens outer area, keeps crop box crystal-clear) */}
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
                  <mask id="video-crop-mask-hole">
                    <rect x="0" y="0" width="100%" height="100%" fill="white" />
                    <rect x={cropBox.x} y={cropBox.y} width={cropBox.width} height={cropBox.height} fill="black" />
                  </mask>
                </defs>
                <rect x="0" y="0" width="100%" height="100%" fill="rgba(0, 0, 0, 0.65)" mask="url(#video-crop-mask-hole)" />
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

                {/* Pixel Dimension Tag */}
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
                background: 'rgba(0, 0, 0, 0.85)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 30,
                padding: '20px'
              }}>
                <div style={{ fontSize: '18px', fontWeight: '700', color: '#fff', marginBottom: '12px' }}>
                  ⏳ 正在进行本地极速切片与音视频渲染...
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

        {/* Timeline Trimming Slider */}
        <div style={{
          padding: '12px 24px',
          background: 'rgba(255, 255, 255, 0.02)',
          borderTop: '1px solid var(--color-border)',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--color-text-sub)' }}>
            <span>⏱️ 截取起点: <b style={{ color: '#fff' }}>{startTime.toFixed(1)}s</b></span>
            <span>截取区间: <b style={{ color: '#c084fc' }}>{startTime.toFixed(1)}s ~ {endTime.toFixed(1)}s</b></span>
            <span>截取终点: <b style={{ color: '#fff' }}>{endTime.toFixed(1)}s</b></span>
          </div>

          <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontSize: '11px', color: 'var(--color-text-sub)' }}>起点滑块</label>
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
              <label style={{ fontSize: '11px', color: 'var(--color-text-sub)' }}>终点滑块</label>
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
        </div>

        {/* Footer Actions */}
        <div style={{
          padding: '16px 24px',
          borderTop: '1px solid var(--color-border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: 'rgba(255,255,255,0.01)'
        }}>
          <span style={{ fontSize: '12px', color: 'var(--color-text-sub)' }}>
            💡 提示：按住选区可移动画面重心，拖拽时间轴可精准截取高光片段
          </span>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              onClick={onClose}
              disabled={isRendering}
              className="btn btn-secondary btn-sm"
            >
              取消
            </button>

            <button
              type="button"
              onClick={handleStartRender}
              disabled={isRendering}
              className="btn btn-primary btn-sm"
              style={{ padding: '8px 22px', fontSize: '13px', background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)' }}
            >
              {isRendering ? `⏳ 渲染中 (${renderProgress}%)` : '⚡ 确认裁剪并导出视频'}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
