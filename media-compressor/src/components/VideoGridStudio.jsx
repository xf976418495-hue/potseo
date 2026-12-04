import React, { useState, useEffect, useRef } from 'react';
import { compositeMultiGridVideo } from '../utils/videoGridCompositor';
import { compositeMultiGridImage, IMAGE_GRID_LAYOUTS, IMAGE_GRID_RATIOS } from '../utils/imageGridCompositor';
import { formatFileSize } from '../utils/imageCompressor';

const VIDEO_LAYOUT_OPTIONS = [
  { id: '4-grid', label: '🔲 4 宫格 (2×2 矩阵)', slotCount: 4, desc: '四路视频同时播放，视觉霸屏' },
  { id: '2-grid-v', label: '↕️ 上下两分屏', slotCount: 2, desc: 'Before / After 对比神器' },
  { id: '2-grid-h', label: '↔️ 左右两分屏', slotCount: 2, desc: '左右并排对比展示' }
];

const VIDEO_RATIO_OPTIONS = [
  { id: '9:16', label: '9:16 竖屏短视频 (TikTok/Pin/Reels)' },
  { id: '1:1', label: '1:1 正方形 (Feed)' },
  { id: '16:9', label: '16:9 横屏' }
];

export default function VideoGridStudio({ onPushToWriter, onSendToCompressor }) {
  // Mode: 'image' | 'video'
  const [studioMode, setStudioMode] = useState('image');

  // Shared / Image Layout State
  const [imageLayout, setImageLayout] = useState('4-grid');
  const [imageRatio, setImageRatio] = useState('9:16');
  const [imageGap, setImageGap] = useState(8);
  const [imageRadius, setImageRadius] = useState(12);
  const [imageBgColor, setImageBgColor] = useState('#0a0c12');
  const [imageFitMode, setImageFitMode] = useState('cover'); // 'cover' | 'contain'

  // Video Layout State
  const [videoLayout, setVideoLayout] = useState('4-grid');
  const [videoRatio, setVideoRatio] = useState('9:16');
  const [showDividers, setShowDividers] = useState(true);
  const [audioSource, setAudioSource] = useState('slot1');
  const [videoQualityMode, setVideoQualityMode] = useState('lossless');

  // Slots (up to 9 slots for 9-grid)
  const [imageSlots, setImageSlots] = useState([
    { file: null, name: '', previewUrl: '', label: 'A' },
    { file: null, name: '', previewUrl: '', label: 'B' },
    { file: null, name: '', previewUrl: '', label: 'C' },
    { file: null, name: '', previewUrl: '', label: 'D' },
    { file: null, name: '', previewUrl: '', label: 'E' },
    { file: null, name: '', previewUrl: '', label: 'F' },
    { file: null, name: '', previewUrl: '', label: 'G' },
    { file: null, name: '', previewUrl: '', label: 'H' },
    { file: null, name: '', previewUrl: '', label: 'I' }
  ]);

  const [videoSlots, setVideoSlots] = useState([
    { file: null, name: '', previewUrl: '', label: 'A' },
    { file: null, name: '', previewUrl: '', label: 'B' },
    { file: null, name: '', previewUrl: '', label: 'C' },
    { file: null, name: '', previewUrl: '', label: 'D' }
  ]);

  // Rendering States
  const [isRendering, setIsRendering] = useState(false);
  const [renderProgress, setRenderProgress] = useState(0);

  // Result history
  const [gridResults, setGridResults] = useState([]);

  const batchImageInputRef = useRef(null);
  const batchVideoInputRef = useRef(null);
  const slotImageRefs = useRef([]);
  const slotVideoRefs = useRef([]);

  // Active Layout Objects & Slot counts
  const currentImageLayoutObj = IMAGE_GRID_LAYOUTS.find(l => l.id === imageLayout) || IMAGE_GRID_LAYOUTS[0];
  const activeImageSlots = imageSlots.slice(0, currentImageLayoutObj.slotCount);

  const currentVideoLayoutObj = VIDEO_LAYOUT_OPTIONS.find(l => l.id === videoLayout) || VIDEO_LAYOUT_OPTIONS[0];
  const activeVideoSlots = videoSlots.slice(0, currentVideoLayoutObj.slotCount);

  // --- Image Slots Handlers ---
  const handleBatchImageFiles = (fileList) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter(f => f.type.startsWith('image/') || /\.(png|jpe?g|webp|avif)$/i.test(f.name));

    setImageSlots(prev => {
      const updated = [...prev];
      files.forEach((file, idx) => {
        if (idx < 9) {
          if (updated[idx].previewUrl && updated[idx].previewUrl.startsWith('blob:')) {
            URL.revokeObjectURL(updated[idx].previewUrl);
          }
          updated[idx] = {
            ...updated[idx],
            file,
            name: file.name,
            previewUrl: URL.createObjectURL(file)
          };
        }
      });
      return updated;
    });
  };

  const handleSlotImageFile = (slotIdx, file) => {
    if (!file) return;
    setImageSlots(prev => {
      const updated = [...prev];
      if (updated[slotIdx].previewUrl && updated[slotIdx].previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(updated[slotIdx].previewUrl);
      }
      updated[slotIdx] = {
        ...updated[slotIdx],
        file,
        name: file.name,
        previewUrl: URL.createObjectURL(file)
      };
      return updated;
    });
  };

  const handleClearImageSlot = (slotIdx) => {
    setImageSlots(prev => {
      const updated = [...prev];
      if (updated[slotIdx].previewUrl && updated[slotIdx].previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(updated[slotIdx].previewUrl);
      }
      updated[slotIdx] = {
        ...updated[slotIdx],
        file: null,
        name: '',
        previewUrl: ''
      };
      return updated;
    });
  };

  const handleUpdateImageLabel = (slotIdx, text) => {
    setImageSlots(prev => {
      const updated = [...prev];
      updated[slotIdx] = { ...updated[slotIdx], label: text };
      return updated;
    });
  };

  const handleSwapImageSlots = (fromIdx, toIdx) => {
    setImageSlots(prev => {
      const updated = [...prev];
      const temp = updated[fromIdx];
      updated[fromIdx] = updated[toIdx];
      updated[toIdx] = temp;
      return updated;
    });
  };

  // --- Video Slots Handlers ---
  const handleBatchVideoFiles = (fileList) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter(f => f.type.startsWith('video/') || /\.(mp4|mov|webm|avi)$/i.test(f.name));
    
    setVideoSlots(prev => {
      const updated = [...prev];
      files.forEach((file, idx) => {
        if (idx < 4) {
          if (updated[idx].previewUrl && updated[idx].previewUrl.startsWith('blob:')) {
            URL.revokeObjectURL(updated[idx].previewUrl);
          }
          updated[idx] = {
            ...updated[idx],
            file,
            name: file.name,
            previewUrl: URL.createObjectURL(file)
          };
        }
      });
      return updated;
    });
  };

  const handleSlotVideoFile = (slotIdx, file) => {
    if (!file) return;
    setVideoSlots(prev => {
      const updated = [...prev];
      if (updated[slotIdx].previewUrl && updated[slotIdx].previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(updated[slotIdx].previewUrl);
      }
      updated[slotIdx] = {
        ...updated[slotIdx],
        file,
        name: file.name,
        previewUrl: URL.createObjectURL(file)
      };
      return updated;
    });
  };

  const handleClearVideoSlot = (slotIdx) => {
    setVideoSlots(prev => {
      const updated = [...prev];
      if (updated[slotIdx].previewUrl && updated[slotIdx].previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(updated[slotIdx].previewUrl);
      }
      updated[slotIdx] = {
        ...updated[slotIdx],
        file: null,
        name: '',
        previewUrl: ''
      };
      return updated;
    });
  };

  const handleUpdateVideoLabel = (slotIdx, text) => {
    setVideoSlots(prev => {
      const updated = [...prev];
      updated[slotIdx] = { ...updated[slotIdx], label: text };
      return updated;
    });
  };

  const handleSwapVideoSlots = (fromIdx, toIdx) => {
    setVideoSlots(prev => {
      const updated = [...prev];
      const temp = updated[fromIdx];
      updated[fromIdx] = updated[toIdx];
      updated[toIdx] = temp;
      return updated;
    });
  };

  // --- Synthesis Action ---
  const handleStartCompose = async () => {
    if (studioMode === 'image') {
      const validSources = activeImageSlots.map(s => s.file || s.previewUrl).filter(Boolean);
      if (validSources.length < currentImageLayoutObj.slotCount) {
        alert(`请将当前布局的 ${currentImageLayoutObj.slotCount} 个图片卡槽全部填满后再开始合成！`);
        return;
      }

      setIsRendering(true);
      setRenderProgress(30);

      try {
        const result = await compositeMultiGridImage(validSources, {
          layout: imageLayout,
          aspectRatio: imageRatio,
          gap: imageGap,
          padding: imageGap + 4,
          borderRadius: imageRadius,
          bgColor: imageBgColor,
          labels: activeImageSlots.map(s => s.label),
          fitMode: imageFitMode,
          format: 'jpeg',
          quality: 0.96
        });

        setIsRendering(false);
        setRenderProgress(100);

        const layoutTag = imageLayout === '4-grid' ? '4Grid' : imageLayout === '2-grid-v' ? '2GridV' : imageLayout === '9-grid' ? '9Grid' : 'Grid';
        const outputName = `grid_image_${layoutTag}_${result.width}x${result.height}${result.ext}`;

        const newEntry = {
          id: `grid_img_${Date.now()}`,
          name: outputName,
          blob: result.blob,
          url: result.url,
          width: result.width,
          height: result.height,
          size: result.size,
          isVideo: false,
          layout: imageLayout,
          aspectRatio: imageRatio,
          createdAt: new Date().toLocaleTimeString()
        };

        setGridResults(prev => [newEntry, ...prev]);
      } catch (err) {
        setIsRendering(false);
        alert('图片拼图合成失败: ' + err.message);
      }
    } else {
      // Video Compose
      const validSources = activeVideoSlots.map(s => s.file).filter(Boolean);
      if (validSources.length < currentVideoLayoutObj.slotCount) {
        alert(`请将当前布局的 ${currentVideoLayoutObj.slotCount} 个视频卡槽全部放满后再开始合成！`);
        return;
      }

      setIsRendering(true);
      setRenderProgress(1);

      try {
        const result = await compositeMultiGridVideo(validSources, {
          layout: videoLayout,
          aspectRatio: videoRatio,
          showDividers,
          dividerColor: '#0f172a',
          dividerWidth: showDividers ? 3 : 0,
          audioSource,
          labels: activeVideoSlots.map(s => s.label),
          quality: videoQualityMode === 'lossless' ? 1.0 : 0.85,
          fps: 30,
          format: 'mp4'
        }, (prog) => {
          setRenderProgress(prog);
        });

        setIsRendering(false);

        const layoutTag = videoLayout === '4-grid' ? '4Grid' : videoLayout === '2-grid-v' ? '2GridV' : '2GridH';
        const outputName = `grid_video_${layoutTag}_${result.duration.toFixed(0)}s${result.ext}`;

        const newEntry = {
          id: `grid_vid_${Date.now()}`,
          name: outputName,
          blob: result.blob,
          url: result.url,
          width: result.width,
          height: result.height,
          duration: result.duration,
          size: result.size,
          isVideo: true,
          layout: videoLayout,
          aspectRatio: videoRatio,
          createdAt: new Date().toLocaleTimeString()
        };

        setGridResults(prev => [newEntry, ...prev]);
      } catch (err) {
        setIsRendering(false);
        alert('多宫格视频合成失败: ' + err.message);
      }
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

  const filledImageCount = activeImageSlots.filter(s => s.file || s.previewUrl).length;
  const isImageReady = filledImageCount === currentImageLayoutObj.slotCount;

  const filledVideoCount = activeVideoSlots.filter(s => s.file).length;
  const isVideoReady = filledVideoCount === currentVideoLayoutObj.slotCount;

  const isReady = studioMode === 'image' ? isImageReady : isVideoReady;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>

      {/* 1. Main Configuration & Workbench */}
      <div className="glass-panel" style={{ padding: '24px', background: 'rgba(255, 255, 255, 0.02)' }}>
        
        {/* Top Mode Selector Tabs */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px', marginBottom: '20px' }}>
          <div>
            <h2 style={{ fontSize: '18px', fontWeight: '800', color: '#fff', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
              🔲 多媒体多宫格（图片拼图 / 视频分屏）矩阵工坊
            </h2>
            <p style={{ fontSize: '12.5px', color: 'var(--color-text-sub)', margin: '4px 0 0 0' }}>
              4 宫格、两分屏、九宫格拼图与视频多路同步合成 · 9:16 竖屏/1:1 极清原画 · 纯前端本地毫秒级输出
            </p>
          </div>

          {/* Mode Switcher */}
          <div style={{
            display: 'flex',
            background: 'rgba(255, 255, 255, 0.06)',
            padding: '4px',
            borderRadius: '10px',
            gap: '4px'
          }}>
            <button
              type="button"
              onClick={() => setStudioMode('image')}
              style={{
                border: 'none',
                background: studioMode === 'image' ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' : 'transparent',
                color: studioMode === 'image' ? '#fff' : 'var(--color-text-sub)',
                padding: '6px 14px',
                borderRadius: '8px',
                fontSize: '13px',
                fontWeight: '700',
                cursor: 'pointer',
                transition: 'all 0.15s'
              }}
            >
              🖼️ 图片 4 宫格 / 拼图模式
            </button>
            <button
              type="button"
              onClick={() => setStudioMode('video')}
              style={{
                border: 'none',
                background: studioMode === 'video' ? 'linear-gradient(135deg, #ec4899 0%, #d946ef 100%)' : 'transparent',
                color: studioMode === 'video' ? '#fff' : 'var(--color-text-sub)',
                padding: '6px 14px',
                borderRadius: '8px',
                fontSize: '13px',
                fontWeight: '700',
                cursor: 'pointer',
                transition: 'all 0.15s'
              }}
            >
              🎬 视频 4 宫格 / 分屏模式
            </button>
          </div>
        </div>

        {/* --- IMAGE MODE WORKBENCH --- */}
        {studioMode === 'image' && (
          <>
            {/* Toolbar: Layout + Ratio + Gap + Radius + Fit */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '14px',
              padding: '14px 18px',
              background: 'rgba(255, 255, 255, 0.02)',
              borderRadius: '12px',
              border: '1px solid var(--color-border)',
              marginBottom: '20px'
            }}>
              {/* Layout Presets */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '12px', color: 'var(--color-text-sub)', fontWeight: '600' }}>拼图布局:</span>
                {IMAGE_GRID_LAYOUTS.map(l => {
                  const isSelected = imageLayout === l.id;
                  return (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => setImageLayout(l.id)}
                      style={{
                        border: 'none',
                        background: isSelected ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' : 'rgba(255, 255, 255, 0.05)',
                        color: isSelected ? '#ffffff' : 'var(--color-text-secondary)',
                        padding: '6px 12px',
                        borderRadius: '8px',
                        fontSize: '12.5px',
                        fontWeight: isSelected ? '700' : '500',
                        cursor: 'pointer',
                        transition: 'all 0.15s'
                      }}
                    >
                      {l.label}
                    </button>
                  );
                })}
              </div>

              {/* Ratio Selector */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '12px', color: 'var(--color-text-sub)', fontWeight: '600' }}>画幅比例:</span>
                {IMAGE_GRID_RATIOS.map(r => {
                  const isSelected = imageRatio === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setImageRatio(r.id)}
                      style={{
                        border: 'none',
                        background: isSelected ? 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)' : 'rgba(255, 255, 255, 0.05)',
                        color: isSelected ? '#ffffff' : 'var(--color-text-secondary)',
                        padding: '5px 10px',
                        borderRadius: '6px',
                        fontSize: '12px',
                        fontWeight: isSelected ? '700' : '500',
                        cursor: 'pointer'
                      }}
                    >
                      {r.id}
                    </button>
                  );
                })}
              </div>

              {/* Adjustments: Gap / Radius / Fit */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--color-text-sub)' }}>间距:</span>
                  <select
                    className="select-input"
                    style={{ fontSize: '12px', padding: '3px 8px' }}
                    value={imageGap}
                    onChange={(e) => setImageGap(parseInt(e.target.value))}
                  >
                    <option value={0}>0px (无缝)</option>
                    <option value={4}>4px (极细)</option>
                    <option value={8}>8px (标准)</option>
                    <option value={14}>14px (大间距)</option>
                    <option value={20}>20px (海报边框)</option>
                  </select>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--color-text-sub)' }}>圆角:</span>
                  <select
                    className="select-input"
                    style={{ fontSize: '12px', padding: '3px 8px' }}
                    value={imageRadius}
                    onChange={(e) => setImageRadius(parseInt(e.target.value))}
                  >
                    <option value={0}>0px (直角)</option>
                    <option value={8}>8px (小圆角)</option>
                    <option value={14}>14px (卡片圆角)</option>
                    <option value={22}>22px (大胶囊)</option>
                  </select>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--color-text-sub)' }}>填充:</span>
                  <select
                    className="select-input"
                    style={{ fontSize: '12px', padding: '3px 8px' }}
                    value={imageFitMode}
                    onChange={(e) => setImageFitMode(e.target.value)}
                  >
                    <option value="cover">居中充满 (Cover)</option>
                    <option value="contain">完整留白 (Contain)</option>
                  </select>
                </div>
              </div>

              {/* Batch Upload Button */}
              <div>
                <input 
                  ref={batchImageInputRef}
                  type="file" 
                  multiple 
                  accept="image/*,.jpg,.jpeg,.png,.webp" 
                  style={{ display: 'none' }}
                  onChange={(e) => handleBatchImageFiles(e.target.files)}
                />
                <button
                  type="button"
                  onClick={() => batchImageInputRef.current?.click()}
                  className="btn btn-secondary btn-sm"
                  style={{ borderColor: 'rgba(16, 185, 129, 0.4)', color: '#34d399', fontSize: '12px' }}
                >
                  📁 一键批量选图填满卡槽
                </button>
              </div>
            </div>

            {/* Image Slots Grid */}
            <div 
              onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                const files = Array.from(e.dataTransfer?.files || []);
                if (files.length > 0) handleBatchImageFiles(files);
              }}
              style={{
                display: 'grid',
                gridTemplateColumns: imageLayout === '9-grid' 
                  ? 'repeat(auto-fit, minmax(140px, 1fr))' 
                  : imageLayout === '4-grid' 
                  ? 'repeat(auto-fit, minmax(220px, 1fr))' 
                  : 'repeat(auto-fit, minmax(280px, 1fr))',
                gap: '14px',
                marginBottom: '20px'
              }}
            >
              {activeImageSlots.map((slot, idx) => (
                <div 
                  key={idx}
                  onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const files = Array.from(e.dataTransfer?.files || []);
                    if (files.length === 1) {
                      handleSlotImageFile(idx, files[0]);
                    } else if (files.length > 1) {
                      handleBatchImageFiles(files);
                    }
                  }}
                  style={{
                    background: '#0a0c12',
                    border: slot.previewUrl ? '1px solid rgba(16, 185, 129, 0.5)' : '2px dashed rgba(255, 255, 255, 0.12)',
                    borderRadius: '12px',
                    padding: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px'
                  }}
                >
                  {/* Slot Header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '12px', fontWeight: '700', color: slot.previewUrl ? '#34d399' : 'var(--color-text-sub)' }}>
                      格子 {idx + 1}
                    </span>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <span style={{ fontSize: '10.5px', color: 'var(--color-text-sub)' }}>角标:</span>
                      <input 
                        type="text"
                        value={slot.label}
                        onChange={(e) => handleUpdateImageLabel(idx, e.target.value)}
                        placeholder="如 A/1"
                        style={{
                          width: '60px',
                          background: 'rgba(255,255,255,0.06)',
                          border: '1px solid var(--color-border)',
                          borderRadius: '4px',
                          color: '#fff',
                          fontSize: '11px',
                          padding: '1px 4px',
                          textAlign: 'center'
                        }}
                      />
                      {slot.previewUrl && (
                        <button
                          type="button"
                          onClick={() => handleClearImageSlot(idx)}
                          style={{ border: 'none', background: 'transparent', color: '#ef4444', cursor: 'pointer', fontSize: '12px', padding: '0 2px' }}
                          title="清空格子"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Slot Image Preview */}
                  {slot.previewUrl ? (
                    <div style={{
                      height: imageLayout === '9-grid' ? '120px' : '170px',
                      borderRadius: '8px',
                      overflow: 'hidden',
                      background: '#000',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      position: 'relative'
                    }}>
                      <img 
                        src={slot.previewUrl} 
                        alt="" 
                        style={{ width: '100%', height: '100%', objectFit: imageFitMode }}
                      />
                    </div>
                  ) : (
                    <div 
                      onClick={() => slotImageRefs.current[idx]?.click()}
                      style={{
                        height: imageLayout === '9-grid' ? '120px' : '170px',
                        borderRadius: '8px',
                        background: 'rgba(255, 255, 255, 0.02)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        textAlign: 'center',
                        padding: '10px'
                      }}
                    >
                      <div style={{ fontSize: '24px', marginBottom: '4px' }}>➕</div>
                      <span style={{ fontSize: '12px', fontWeight: '600', color: '#34d399' }}>
                        点击上传图片
                      </span>
                    </div>
                  )}

                  <input 
                    ref={el => slotImageRefs.current[idx] = el}
                    type="file"
                    accept="image/*,.jpg,.jpeg,.png,.webp"
                    style={{ display: 'none' }}
                    onChange={(e) => e.target.files?.[0] && handleSlotImageFile(idx, e.target.files[0])}
                  />

                  {/* Controls (Swap) */}
                  {slot.previewUrl && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <button
                        type="button"
                        onClick={() => slotImageRefs.current[idx]?.click()}
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: '11px', padding: '2px 6px' }}
                      >
                        🔄 换图
                      </button>

                      <div style={{ display: 'flex', gap: '4px' }}>
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => handleSwapImageSlots(idx, idx - 1)}
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: '10.5px', padding: '2px 5px' }}
                            title="与前一个互换"
                          >
                            ⬅️ 换
                          </button>
                        )}
                        {idx < currentImageLayoutObj.slotCount - 1 && (
                          <button
                            type="button"
                            onClick={() => handleSwapImageSlots(idx, idx + 1)}
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: '10.5px', padding: '2px 5px' }}
                            title="与后一个互换"
                          >
                            ➡️ 换
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}

        {/* --- VIDEO MODE WORKBENCH --- */}
        {studioMode === 'video' && (
          <>
            {/* Toolbar: Video Layout + Ratio + Audio */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '14px',
              padding: '14px 18px',
              background: 'rgba(255, 255, 255, 0.02)',
              borderRadius: '12px',
              border: '1px solid var(--color-border)',
              marginBottom: '20px'
            }}>
              {/* Layout Presets */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '12px', color: 'var(--color-text-sub)', fontWeight: '600' }}>宫格布局:</span>
                {VIDEO_LAYOUT_OPTIONS.map(l => {
                  const isSelected = videoLayout === l.id;
                  return (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => setVideoLayout(l.id)}
                      style={{
                        border: 'none',
                        background: isSelected ? 'linear-gradient(135deg, #ec4899 0%, #d946ef 100%)' : 'rgba(255, 255, 255, 0.05)',
                        color: isSelected ? '#ffffff' : 'var(--color-text-secondary)',
                        padding: '6px 14px',
                        borderRadius: '8px',
                        fontSize: '13px',
                        fontWeight: isSelected ? '700' : '500',
                        cursor: 'pointer'
                      }}
                    >
                      {l.label}
                    </button>
                  );
                })}
              </div>

              {/* Ratio Selector */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '12px', color: 'var(--color-text-sub)', fontWeight: '600' }}>输出画幅:</span>
                {VIDEO_RATIO_OPTIONS.map(r => {
                  const isSelected = videoRatio === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setVideoRatio(r.id)}
                      style={{
                        border: 'none',
                        background: isSelected ? 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)' : 'rgba(255, 255, 255, 0.05)',
                        color: isSelected ? '#ffffff' : 'var(--color-text-secondary)',
                        padding: '6px 12px',
                        borderRadius: '8px',
                        fontSize: '12px',
                        fontWeight: isSelected ? '700' : '500',
                        cursor: 'pointer'
                      }}
                    >
                      {r.label}
                    </button>
                  );
                })}
              </div>

              {/* Audio Source */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '12px', color: 'var(--color-text-sub)', fontWeight: '600' }}>音轨来源:</span>
                <select
                  className="select-input"
                  style={{ fontSize: '12px', padding: '4px 8px' }}
                  value={audioSource}
                  onChange={(e) => setAudioSource(e.target.value)}
                >
                  <option value="slot1">🔊 保留格子 1 声音</option>
                  <option value="slot2">🔊 保留格子 2 声音</option>
                  <option value="mute">🔇 静音 (配热门BGM)</option>
                </select>
              </div>

              {/* Batch Video Button */}
              <div>
                <input 
                  ref={batchVideoInputRef}
                  type="file" 
                  multiple 
                  accept="video/*,.mp4,.mov,.webm" 
                  style={{ display: 'none' }}
                  onChange={(e) => handleBatchVideoFiles(e.target.files)}
                />
                <button
                  type="button"
                  onClick={() => batchVideoInputRef.current?.click()}
                  className="btn btn-secondary btn-sm"
                  style={{ borderColor: 'rgba(236, 72, 153, 0.4)', color: '#f472b6', fontSize: '12px' }}
                >
                  📁 一键批量载入视频填满卡槽
                </button>
              </div>
            </div>

            {/* Video Slots Grid */}
            <div 
              onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                const files = Array.from(e.dataTransfer?.files || []);
                if (files.length > 0) handleBatchVideoFiles(files);
              }}
              style={{
                display: 'grid',
                gridTemplateColumns: videoLayout === '4-grid' ? 'repeat(auto-fit, minmax(240px, 1fr))' : 'repeat(auto-fit, minmax(320px, 1fr))',
                gap: '16px',
                marginBottom: '20px'
              }}
            >
              {activeVideoSlots.map((slot, idx) => (
                <div 
                  key={idx}
                  onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const files = Array.from(e.dataTransfer?.files || []);
                    if (files.length === 1) {
                      handleSlotVideoFile(idx, files[0]);
                    } else if (files.length > 1) {
                      handleBatchVideoFiles(files);
                    }
                  }}
                  style={{
                    background: '#0a0c12',
                    border: slot.file ? '1px solid rgba(236, 72, 153, 0.5)' : '2px dashed rgba(255, 255, 255, 0.12)',
                    borderRadius: '14px',
                    padding: '14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '13px', fontWeight: '700', color: slot.file ? '#f472b6' : 'var(--color-text-sub)' }}>
                      格子 {idx + 1}
                    </span>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '11px', color: 'var(--color-text-sub)' }}>角标:</span>
                      <input 
                        type="text"
                        value={slot.label}
                        onChange={(e) => handleUpdateVideoLabel(idx, e.target.value)}
                        placeholder="如 A/B"
                        style={{
                          width: '65px',
                          background: 'rgba(255,255,255,0.06)',
                          border: '1px solid var(--color-border)',
                          borderRadius: '4px',
                          color: '#fff',
                          fontSize: '11.5px',
                          padding: '2px 6px',
                          textAlign: 'center'
                        }}
                      />
                      {slot.file && (
                        <button
                          type="button"
                          onClick={() => handleClearVideoSlot(idx)}
                          style={{ border: 'none', background: 'transparent', color: '#ef4444', cursor: 'pointer', fontSize: '13px' }}
                          title="清空卡槽"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </div>

                  {slot.file ? (
                    <div style={{
                      height: '180px',
                      borderRadius: '8px',
                      overflow: 'hidden',
                      background: '#000',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      position: 'relative'
                    }}>
                      <video 
                        src={slot.previewUrl} 
                        autoPlay 
                        loop 
                        muted 
                        playsInline
                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                      />
                      <div style={{
                        position: 'absolute',
                        bottom: '6px',
                        left: '6px',
                        right: '6px',
                        background: 'rgba(0,0,0,0.65)',
                        padding: '3px 8px',
                        borderRadius: '4px',
                        fontSize: '11px',
                        color: '#fff',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}>
                        {slot.name} ({formatFileSize(slot.file.size)})
                      </div>
                    </div>
                  ) : (
                    <div 
                      onClick={() => slotVideoRefs.current[idx]?.click()}
                      style={{
                        height: '180px',
                        borderRadius: '8px',
                        background: 'rgba(255, 255, 255, 0.02)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        textAlign: 'center',
                        padding: '12px'
                      }}
                    >
                      <div style={{ fontSize: '28px', marginBottom: '6px' }}>➕</div>
                      <span style={{ fontSize: '13px', fontWeight: '600', color: '#f472b6' }}>
                        点击上传格子视频
                      </span>
                    </div>
                  )}

                  <input 
                    ref={el => slotVideoRefs.current[idx] = el}
                    type="file"
                    accept="video/*,.mp4,.mov,.webm"
                    style={{ display: 'none' }}
                    onChange={(e) => e.target.files?.[0] && handleSlotVideoFile(idx, e.target.files[0])}
                  />

                  {slot.file && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <button
                        type="button"
                        onClick={() => slotVideoRefs.current[idx]?.click()}
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: '11.5px', padding: '3px 8px' }}
                      >
                        🔄 换视频
                      </button>

                      <div style={{ display: 'flex', gap: '4px' }}>
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => handleSwapVideoSlots(idx, idx - 1)}
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: '11px', padding: '2px 6px' }}
                          >
                            ⬅️ 互换
                          </button>
                        )}
                        {idx < currentVideoLayoutObj.slotCount - 1 && (
                          <button
                            type="button"
                            onClick={() => handleSwapVideoSlots(idx, idx + 1)}
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: '11px', padding: '2px 6px' }}
                          >
                            ➡️ 互换
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}

        {/* Composition Action Bar */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingTop: '16px',
          borderTop: '1px solid var(--color-border)',
          flexWrap: 'wrap',
          gap: '14px'
        }}>
          <div style={{ fontSize: '13px', color: 'var(--color-text-sub)' }}>
            卡槽就绪状态: <b style={{ color: isReady ? '#10b981' : '#f59e0b' }}>
              {studioMode === 'image' ? `${filledImageCount} / ${currentImageLayoutObj.slotCount}` : `${filledVideoCount} / ${currentVideoLayoutObj.slotCount}`} 已就绪
            </b>
            {!isReady && ' (请先放满所有卡槽)'}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {isRendering && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '160px', height: '8px', background: 'rgba(255,255,255,0.1)', borderRadius: '4px', overflow: 'hidden' }}>
                  <div style={{ width: `${renderProgress}%`, height: '100%', background: 'linear-gradient(90deg, #10b981, #6366f1)', transition: 'width 0.1s' }} />
                </div>
                <span style={{ fontSize: '12.5px', color: '#10b981', fontWeight: 'bold' }}>{renderProgress}%</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleStartCompose}
              disabled={!isReady || isRendering}
              className="btn btn-primary"
              style={{
                padding: '10px 26px',
                fontSize: '14px',
                fontWeight: '700',
                background: isReady 
                  ? (studioMode === 'image' ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' : 'linear-gradient(135deg, #ec4899 0%, #d946ef 100%)')
                  : 'rgba(255,255,255,0.1)',
                cursor: isReady ? 'pointer' : 'not-allowed',
                boxShadow: isReady ? '0 4px 16px rgba(16, 185, 129, 0.4)' : 'none'
              }}
            >
              {isRendering ? `⏳ 正在极速合成 (${renderProgress}%)` : `⚡ 一键合成 ${studioMode === 'image' ? '4K 极清拼图' : '极清宫格视频'}`}
            </button>
          </div>
        </div>

      </div>

      {/* 2. Composition Results History */}
      {gridResults.length > 0 && (
        <div className="glass-panel" style={{ padding: '20px', background: 'rgba(255, 255, 255, 0.02)' }}>
          <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#fff', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            🎉 宫格拼贴成片历史 ({gridResults.length} 个)
          </h3>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
            {gridResults.map(res => (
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
                <div style={{ height: '220px', borderRadius: '8px', overflow: 'hidden', background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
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
                  <span>📐 {res.width} × {res.height} ({res.aspectRatio})</span>
                  <span>📦 {formatFileSize(res.size)}</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px', marginTop: '4px' }}>
                  <button 
                    className="btn btn-primary btn-sm"
                    onClick={() => handleDownload(res)}
                    style={{ fontSize: '11.5px', padding: '6px 4px' }}
                    title="下载 100% 极清原画成片"
                  >
                    💾 下载原画
                  </button>
                  <button 
                    className="btn btn-secondary btn-sm"
                    onClick={() => onSendToCompressor && onSendToCompressor(res)}
                    style={{ fontSize: '11.5px', padding: '6px 4px', borderColor: 'rgba(16, 185, 129, 0.5)', color: '#34d399', background: 'rgba(16, 185, 129, 0.08)' }}
                    title="将此成片一键导入压缩中心进行画质/体积瘦身"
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
