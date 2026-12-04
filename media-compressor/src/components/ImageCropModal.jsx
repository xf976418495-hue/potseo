import React, { useState, useEffect, useRef, useCallback } from 'react';

const ASPECT_RATIO_PRESETS = [
  { id: 'free', label: '自由比例', ratio: null },
  { id: '1:1', label: '1:1 正方形', ratio: 1 },
  { id: '4:3', label: '4:3 标准屏幕 (横)', ratio: 4 / 3 },
  { id: '3:4', label: '3:4 标准屏幕 (竖)', ratio: 3 / 4 },
  { id: '3:2', label: '3:2 单反相机 (横)', ratio: 3 / 2 },
  { id: '2:3', label: '2:3 单反相机 (竖)', ratio: 2 / 3 },
  { id: '16:9', label: '16:9 视频横屏', ratio: 16 / 9 },
  { id: '9:16', label: '9:16 视频竖屏', ratio: 9 / 16 }
];

export default function ImageCropModal({ item, onClose, onApplyCrop }) {
  const [selectedRatioId, setSelectedRatioId] = useState('free');
  const [rotation, setRotation] = useState(0); // 0, 90, 180, 270
  const [flipX, setFlipX] = useState(false);
  const [flipY, setFlipY] = useState(false);

  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });
  const [displaySize, setDisplaySize] = useState({ width: 0, height: 0 });

  // Crop rectangle in display pixel coordinates { x, y, width, height }
  const [cropBox, setCropBox] = useState({ x: 20, y: 20, width: 260, height: 260 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragMode, setDragMode] = useState(null); // 'move' | 'nw' | 'ne' | 'se' | 'sw' | 'n' | 's' | 'e' | 'w'
  const [dragStart, setDragStart] = useState({ mouseX: 0, mouseY: 0, boxX: 0, boxY: 0, boxW: 0, boxH: 0 });

  const imageRef = useRef(null);
  const imageSrc = item?.previewUrl || '';

  // Initialize crop box on display size change
  const initCropBox = useCallback((dispW, dispH, ratioId) => {
    if (!dispW || !dispH) return;
    const preset = ASPECT_RATIO_PRESETS.find(p => p.id === ratioId);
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

    boxW = Math.max(40, Math.min(dispW, boxW));
    boxH = Math.max(40, Math.min(dispH, boxH));
    const boxX = Math.max(0, Math.round((dispW - boxW) / 2));
    const boxY = Math.max(0, Math.round((dispH - boxH) / 2));

    setCropBox({ x: boxX, y: boxY, width: boxW, height: boxH });
  }, []);

  // Update layout when image loads
  const handleImageLoad = (e) => {
    const img = e.target;
    const natW = img.naturalWidth || img.width || 800;
    const natH = img.naturalHeight || img.height || 600;

    setNaturalSize({ width: natW, height: natH });

    // Calculate display dimensions bounded to viewport & max 700x420
    const screenMaxW = typeof window !== 'undefined' ? Math.min(window.innerWidth - 48, 700) : 700;
    const maxW = Math.max(260, screenMaxW);
    const maxH = 420;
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
    setSelectedRatioId('free');
    if (displaySize.width && displaySize.height) {
      initCropBox(displaySize.width, displaySize.height, 'free');
    }
  };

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

      const preset = ASPECT_RATIO_PRESETS.find(p => p.id === selectedRatioId);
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

  // Real-time output pixel resolution calculation
  const isRot90 = rotation === 90 || rotation === 270;
  const currentEffW = isRot90 ? (naturalSize.height || 800) : (naturalSize.width || 800);
  const currentEffH = isRot90 ? (naturalSize.width || 600) : (naturalSize.height || 600);
  const displayScale = displaySize.width ? currentEffW / displaySize.width : 1;

  const outPixelsW = Math.round(cropBox.width * displayScale);
  const outPixelsH = Math.round(cropBox.height * displayScale);

  // Apply Crop and output Blob
  const handleConfirmCrop = () => {
    if (!imageRef.current) return;
    const img = imageRef.current;

    // Step 1: Base transformed canvas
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

    // Step 2: Crop region to final output canvas
    const finalCanvas = document.createElement('canvas');
    const cropNatX = Math.max(0, Math.round(cropBox.x * displayScale));
    const cropNatY = Math.max(0, Math.round(cropBox.y * displayScale));
    const cropNatW = Math.max(1, Math.min(baseCanvas.width - cropNatX, Math.round(cropBox.width * displayScale)));
    const cropNatH = Math.max(1, Math.min(baseCanvas.height - cropNatY, Math.round(cropBox.height * displayScale)));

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

    const targetMime = item.file?.type || 'image/jpeg';
    finalCanvas.toBlob((croppedBlob) => {
      if (!croppedBlob) {
        alert('生成裁剪图片失败');
        return;
      }
      const croppedUrl = URL.createObjectURL(croppedBlob);
      onApplyCrop(item.id, croppedBlob, croppedUrl, cropNatW, cropNatH);
      onClose();
    }, targetMime, 0.96);
  };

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
        maxHeight: '92vh',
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
              ✂️ 图片精准裁剪工坊 - {item.name}
            </h3>
            <p style={{ fontSize: '12px', color: 'var(--color-text-sub)', margin: '4px 0 0 0' }}>
              原尺寸: {naturalSize.width || '--'} × {naturalSize.height || '--'} px · 裁剪后: <b style={{ color: '#c084fc' }}>{outPixelsW || '--'} × {outPixelsH || '--'} px</b>
            </p>
          </div>
          <button 
            className="btn btn-secondary btn-sm"
            onClick={onClose}
            style={{ borderRadius: '50%', width: '32px', height: '32px', padding: 0 }}
          >
            ✕
          </button>
        </div>

        {/* Toolbar: Aspect Ratio Presets & Rotation */}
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '12px', color: 'var(--color-text-sub)', fontWeight: '600' }}>比例:</span>
            {ASPECT_RATIO_PRESETS.map(p => {
              const isSelected = selectedRatioId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectRatio(p.id)}
                  style={{
                    border: 'none',
                    background: isSelected ? 'var(--color-primary)' : 'rgba(255, 255, 255, 0.06)',
                    color: isSelected ? '#ffffff' : 'var(--color-text-secondary)',
                    padding: '4px 10px',
                    borderRadius: '6px',
                    fontSize: '12px',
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

          {/* Transform Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              type="button"
              onClick={handleRotateLeft}
              className="btn btn-secondary btn-sm"
              style={{ padding: '4px 10px', fontSize: '12px' }}
              title="向左旋转 90 度"
            >
              ↺ 左旋
            </button>
            <button
              type="button"
              onClick={handleRotateRight}
              className="btn btn-secondary btn-sm"
              style={{ padding: '4px 10px', fontSize: '12px' }}
              title="向右旋转 90 度"
            >
              ↻ 右旋
            </button>
            <button
              type="button"
              onClick={handleFlipX}
              className="btn btn-secondary btn-sm"
              style={{ padding: '4px 10px', fontSize: '12px' }}
              title="水平镜像翻转"
            >
              ⇄ 翻转
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="btn btn-secondary btn-sm"
              style={{ padding: '4px 10px', fontSize: '12px' }}
              title="重置回初始原图"
            >
              🔄 重置
            </button>
          </div>
        </div>

        {/* Viewport Canvas Container */}
        <div 
          style={{
            padding: '24px',
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#08090d',
            position: 'relative',
            overflow: 'hidden',
            userSelect: 'none',
            minHeight: '400px'
          }}
        >
          {/* Main Visual Image & Interactive Layer */}
          <div style={{
            position: 'relative',
            boxShadow: '0 10px 40px rgba(0,0,0,0.85)',
            display: 'inline-block',
            lineHeight: 0
          }}>
            {/* The Actual Source Image */}
            <img 
              ref={imageRef}
              src={imageSrc} 
              alt="Crop target"
              onLoad={handleImageLoad}
              style={{
                display: 'block',
                maxWidth: '700px',
                maxHeight: '420px',
                objectFit: 'contain',
                transform: `rotate(${rotation}deg) scale(${flipX ? -1 : 1}, ${flipY ? -1 : 1})`,
                transition: isDragging ? 'none' : 'transform 0.15s ease',
                pointerEvents: 'none'
              }}
            />

            {/* SVG Cutout Mask (Darkens outer area, keeps crop area 100% bright & visible) */}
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
                  <mask id="crop-mask-hole-view-2">
                    <rect x="0" y="0" width="100%" height="100%" fill="white" />
                    <rect x={cropBox.x} y={cropBox.y} width={cropBox.width} height={cropBox.height} fill="black" />
                  </mask>
                </defs>
                <rect x="0" y="0" width="100%" height="100%" fill="rgba(0, 0, 0, 0.65)" mask="url(#crop-mask-hole-view-2)" />
              </svg>
            )}

            {/* Interactive Crop Box (Positioned on top of cutout) */}
            {displaySize.width > 0 && displaySize.height > 0 && (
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
            💡 提示：按住选区可整体移动，拖拽边缘控制点可缩放尺寸
          </span>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary btn-sm"
            >
              取消
            </button>

            <button
              type="button"
              onClick={handleConfirmCrop}
              className="btn btn-primary btn-sm"
              style={{ padding: '8px 20px', fontSize: '13px' }}
            >
              ✓ 确认并应用裁剪
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
