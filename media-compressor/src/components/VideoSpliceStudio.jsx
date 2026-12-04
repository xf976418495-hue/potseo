import React, { useState, useRef, useEffect } from 'react';
import { spliceVideoClips, SPLICE_RATIO_PRESETS } from '../utils/videoSplicer';
import { formatFileSize } from '../utils/imageCompressor';

const SPEED_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export default function VideoSpliceStudio({ onPushToWriter, onSendToCompressor, externalVideo }) {
  const [clips, setClips] = useState([]);
  const [targetRatio, setTargetRatio] = useState('9:16');
  const [fitMode, setFitMode] = useState('cover'); // 'cover' | 'contain'
  const [quality, setQuality] = useState('source'); // 'source' | 'lossless' | 'balanced'
  
  // Rendering state
  const [isRendering, setIsRendering] = useState(false);
  const [renderProgress, setRenderProgress] = useState(0);
  const [currentRenderingClip, setCurrentRenderingClip] = useState({ current: 0, total: 0 });

  // Rendered history
  const [renderedResults, setRenderedResults] = useState([]);
  const [isStudioDragOver, setIsStudioDragOver] = useState(false);
  const studioDragCounterRef = useRef(0);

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
    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length > 0) {
      handleAddVideoFiles(files);
    }
  };

  // Sync external video if passed from another tab
  useEffect(() => {
    if (externalVideo && externalVideo.file) {
      handleAddVideoFiles([externalVideo.file]);
    }
  }, [externalVideo]);

  // Handle uploaded files
  const handleAddVideoFiles = (fileList) => {
    if (!fileList || fileList.length === 0) return;

    const newClips = Array.from(fileList).map((file, idx) => {
      const previewUrl = URL.createObjectURL(file);
      return {
        id: `clip_${Date.now()}_${idx}_${Math.random().toString(36).substr(2, 5)}`,
        file,
        name: file.name,
        previewUrl,
        size: file.size,
        duration: 0,
        startTime: 0,
        endTime: 0,
        speedRate: 1,
        isLoaded: false
      };
    });

    setClips(prev => [...prev, ...newClips]);
  };

  // When a video element loads metadata, update its natural duration & initial end time
  const handleVideoLoaded = (clipId, e) => {
    const vid = e.target;
    const dur = vid.duration || 10;
    setClips(prev => prev.map(c => {
      if (c.id === clipId) {
        return {
          ...c,
          duration: dur,
          endTime: c.endTime === 0 ? dur : Math.min(c.endTime, dur),
          isLoaded: true
        };
      }
      return c;
    }));
  };

  // Update start time
  const handleUpdateStartTime = (clipId, val) => {
    setClips(prev => prev.map(c => {
      if (c.id === clipId) {
        const num = Math.max(0, Math.min(parseFloat(val) || 0, c.endTime - 0.2));
        return { ...c, startTime: num };
      }
      return c;
    }));
  };

  // The player above each range selector is a source preview, not an exported
  // file. Keep playback inside the selected range so the preview matches what
  // will be rendered, and prevent the browser's native controls from offering
  // the untouched source as a misleading "download" action.
  const handlePreviewPlay = (clip, video) => {
    video.playbackRate = clip.speedRate || 1;
    const previewEnd = clip.endTime || clip.duration;
    if (video.currentTime < clip.startTime || video.currentTime >= previewEnd) {
      video.currentTime = clip.startTime;
    }
  };

  const handleUpdateSpeedRate = (clipId, speedRate) => {
    setClips(prev => prev.map(c => c.id === clipId ? { ...c, speedRate } : c));
  };

  const handlePreviewTimeUpdate = (clip, video) => {
    const previewEnd = clip.endTime || clip.duration;
    if (video.currentTime < clip.startTime) {
      video.currentTime = clip.startTime;
      return;
    }
    if (previewEnd > clip.startTime && video.currentTime >= previewEnd) {
      video.pause();
      video.currentTime = clip.startTime;
    }
  };

  // Update end time
  const handleUpdateEndTime = (clipId, val) => {
    setClips(prev => prev.map(c => {
      if (c.id === clipId) {
        const num = Math.min(c.duration, Math.max(parseFloat(val) || 0, c.startTime + 0.2));
        return { ...c, endTime: num };
      }
      return c;
    }));
  };

  // Move clip up / down
  const handleMoveClip = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= clips.length) return;

    setClips(prev => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[targetIndex];
      next[targetIndex] = temp;
      return next;
    });
  };

  // Duplicate clip (useful to cut another segment from the same video)
  const handleDuplicateClip = (index) => {
    const source = clips[index];
    const newClip = {
      ...source,
      id: `clip_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      name: `${source.name} (副本)`
    };
    setClips(prev => {
      const next = [...prev];
      next.splice(index + 1, 0, newClip);
      return next;
    });
  };

  // Remove clip
  const handleRemoveClip = (clipId) => {
    setClips(prev => {
      const target = prev.find(c => c.id === clipId);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter(c => c.id !== clipId);
    });
  };

  // Calculate total combined output duration
  const totalCombinedDuration = clips.reduce((sum, c) => {
    const dur = Math.max(0, (c.endTime || c.duration) - c.startTime) / (c.speedRate || 1);
    return sum + dur;
  }, 0);

  // Start Montage Splicing Render
  const handleStartSplice = async () => {
    if (clips.length === 0) {
      alert('请先导入至少 1 个待拼接的视频！');
      return;
    }

    setIsRendering(true);
    setRenderProgress(1);
    setCurrentRenderingClip({ current: 1, total: clips.length });

    try {
      const result = await spliceVideoClips(clips, {
        targetRatio,
        fitMode,
        quality,
        format: 'mp4',
        fps: 30
      }, (pct, currentIdx, total) => {
        setRenderProgress(pct);
        setCurrentRenderingClip({ current: currentIdx, total });
      });

      setIsRendering(false);

      const ratioTag = targetRatio.replace(':', '-');
      const outputName = `montage_${clips.length}clips_${ratioTag}_${result.duration.toFixed(0)}s${result.ext || '.mp4'}`;

      const newEntry = {
        id: `splice_${Date.now()}`,
        name: outputName,
        blob: result.blob,
        url: result.url,
        width: result.width,
        height: result.height,
        duration: result.duration,
        clipCount: result.clipCount,
        size: result.size,
        ratioLabel: targetRatio,
        createdAt: new Date().toLocaleTimeString()
      };

      setRenderedResults(prev => [newEntry, ...prev]);
    } catch (err) {
      setIsRendering(false);
      alert('视频拼接渲染失败: ' + err.message);
    }
  };

  // Export one selected range directly from its card. This is intentionally
  // separate from the browser's native video download, which always points at
  // the untouched source file.
  const handleExportSingleClip = async (clip) => {
    if (!clip?.isLoaded) {
      alert('视频仍在读取中，请稍后再试。');
      return;
    }

    setIsRendering(true);
    setRenderProgress(1);
    setCurrentRenderingClip({ current: 1, total: 1 });

    try {
      const result = await spliceVideoClips([clip], {
        targetRatio,
        fitMode,
        quality,
        format: 'mp4',
        fps: 30
      }, (pct) => {
        setRenderProgress(pct);
        setCurrentRenderingClip({ current: 1, total: 1 });
      });

      const sourceBase = clip.name.replace(/\.[^.]+$/, '') || 'video';
      const startTag = clip.startTime.toFixed(1).replace('.', '_');
      const endTag = (clip.endTime || clip.duration).toFixed(1).replace('.', '_');
      const speedTag = clip.speedRate && clip.speedRate !== 1 ? `_${clip.speedRate}x` : '';
      const outputName = `${sourceBase}_trim_${startTag}s-${endTag}s${speedTag}${result.ext || '.mp4'}`;
      const newEntry = {
        id: `splice_${Date.now()}`,
        name: outputName,
        blob: result.blob,
        url: result.url,
        width: result.width,
        height: result.height,
        duration: result.duration,
        clipCount: 1,
        size: result.size,
        ratioLabel: targetRatio,
        createdAt: new Date().toLocaleTimeString()
      };

      setRenderedResults(prev => [newEntry, ...prev]);
      handleDownload(newEntry);
    } catch (err) {
      alert('片段裁剪导出失败: ' + err.message);
    } finally {
      setIsRendering(false);
    }
  };

  // Download
  const handleDownload = (res) => {
    const a = document.createElement('a');
    a.href = res.url;
    a.download = res.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Push to writer library
  const handlePushWriter = (res) => {
    if (!res.blob) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      const mediaEntry = {
        id: `media_${Date.now()}`,
        name: res.name,
        type: 'video',
        dataUrl: reader.result,
        size: res.size,
        createdAt: new Date().toISOString()
      };
      try {
        const existing = JSON.parse(localStorage.getItem('seo_writer_media_library') || '[]');
        existing.unshift(mediaEntry);
        localStorage.setItem('seo_writer_media_library', JSON.stringify(existing));
        alert(`✅ 成功将拼接成片【${res.name}】存入写文系统媒体库！`);
      } catch (err) {
        alert('无法保存至浏览器 LocalStorage: ' + err.message);
      }
    };
    reader.readAsDataURL(res.blob);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      {/* 1. Header & Summary Bar */}
      <div className="glass-panel" style={{
        padding: '16px 20px',
        background: 'rgba(255, 255, 255, 0.02)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '14px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            width: '40px',
            height: '40px',
            borderRadius: '10px',
            background: 'linear-gradient(135deg, #06b6d4 0%, #3b82f6 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '20px',
            boxShadow: '0 4px 12px rgba(6, 182, 212, 0.3)'
          }}>
            🎞️
          </div>
          <div>
            <h2 style={{ fontSize: '16px', fontWeight: '800', color: '#fff', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              多视频裁切与序列拼接工坊
              <span className="badge badge-green" style={{ fontSize: '10px' }}>
                {clips.length} 个片段
              </span>
            </h2>
            <p style={{ fontSize: '12px', color: 'var(--color-text-sub)', margin: '2px 0 0 0' }}>
              导入多个视频/片段 · 精准裁除废镜头 · 自由调序 · 统一导出 1080p 竖屏/横屏 MP4
            </p>
          </div>
        </div>

        {/* Global Summary & Big Action Button */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
          <div style={{ fontSize: '12.5px', color: 'var(--color-text-sub)', textAlign: 'right' }}>
            <div>成片总时长: <strong style={{ color: '#10b981', fontSize: '14px' }}>{totalCombinedDuration.toFixed(1)} 秒</strong></div>
            <div style={{ fontSize: '11px', color: '#94a3b8' }}>目标比例: {targetRatio} ({fitMode === 'cover' ? '居中铺满' : '完整包含'})</div>
          </div>

          <button
            type="button"
            onClick={handleStartSplice}
            disabled={isRendering || clips.length === 0}
            className="btn btn-primary"
            style={{
              padding: '10px 24px',
              fontSize: '13.5px',
              fontWeight: '700',
              background: 'linear-gradient(135deg, #06b6d4 0%, #3b82f6 100%)',
              boxShadow: '0 4px 16px rgba(6, 182, 212, 0.35)',
              border: 'none'
            }}
          >
            {isRendering 
              ? `⏳ 正在拼接第 ${currentRenderingClip.current}/${currentRenderingClip.total} 片段 (${renderProgress}%)` 
              : `⚡ 一键拼接导出连续成片 (${clips.length} 段 · ${totalCombinedDuration.toFixed(1)}s)`}
          </button>
        </div>
      </div>

      {/* 2. Global Preset Controls */}
      <div className="glass-panel" style={{
        padding: '14px 18px',
        background: 'rgba(255, 255, 255, 0.02)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '14px'
      }}>
        {/* Aspect Ratio */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '12px', color: 'var(--color-text-sub)', fontWeight: '600' }}>
            📐 输出比例:
          </span>
          {SPLICE_RATIO_PRESETS.map(p => {
            const isSelected = targetRatio === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setTargetRatio(p.id)}
                disabled={isRendering}
                style={{
                  border: 'none',
                  background: isSelected ? 'linear-gradient(135deg, #06b6d4 0%, #3b82f6 100%)' : 'rgba(255, 255, 255, 0.05)',
                  color: isSelected ? '#ffffff' : 'var(--color-text-secondary)',
                  padding: '5px 12px',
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

        {/* Fit Mode & Quality */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '12px', color: 'var(--color-text-sub)', fontWeight: '600' }}>画面适配:</span>
            <select
              className="select-input"
              style={{ fontSize: '12px', padding: '4px 8px' }}
              value={fitMode}
              disabled={isRendering}
              onChange={(e) => setFitMode(e.target.value)}
            >
              <option value="cover">居中裁切填满 (Cover · 无黑边)</option>
              <option value="contain">完整显示画面 (Contain · 黑底对齐)</option>
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '12px', color: 'var(--color-text-sub)', fontWeight: '600' }}>导出画质:</span>
            <select
              className="select-input"
              style={{ fontSize: '12px', padding: '4px 8px' }}
              value={quality}
              disabled={isRendering}
              onChange={(e) => setQuality(e.target.value)}
            >
              <option value="source">🎬 跟随原视频码率（推荐 · 体积接近原片）</option>
              <option value="lossless">💎 100% 极清原画无损 (20Mbps)</option>
              <option value="balanced">⚡ 高清平衡 (10Mbps)</option>
            </select>
          </div>
        </div>
      </div>

      {/* 3. Multi-Clip Queue (Sequential List) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        
        {clips.length === 0 ? (
          /* Empty Upload Dropzone */
          <div 
            onClick={() => fileInputRef.current?.click()}
            onDragEnter={handleStudioDragEnter}
            onDragOver={handleStudioDragOver}
            onDragLeave={handleStudioDragLeave}
            onDrop={handleStudioDrop}
            className={`dropzone ${isStudioDragOver ? 'active' : ''}`}
            style={{
              border: '2px dashed rgba(6, 182, 212, 0.4)',
              borderRadius: '16px',
              padding: '48px 20px',
              textAlign: 'center',
              cursor: 'pointer',
              background: isStudioDragOver ? 'rgba(6, 182, 212, 0.12)' : 'rgba(6, 182, 212, 0.03)',
              boxShadow: isStudioDragOver ? '0 0 30px rgba(6, 182, 212, 0.4)' : 'none',
              transition: 'all 0.2s'
            }}
          >
            <input 
              ref={fileInputRef}
              type="file" 
              multiple
              accept="video/*,.mp4,.mov,.webm" 
              style={{ display: 'none' }}
              onChange={(e) => handleAddVideoFiles(e.target.files)}
            />
            <div style={{ fontSize: '40px', marginBottom: '10px' }}>🎞️</div>
            <h3 style={{ fontSize: '17px', fontWeight: '700', color: '#fff', margin: '0 0 6px 0' }}>
              {isStudioDragOver ? '释放鼠标立即载入视频片段' : '点击或拖拽批量上传待拼接的视频文件'}
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--color-text-sub)', margin: 0 }}>
              支持同时选择 2 个或多个 MP4 / MOV / WebM 视频 · 支持单视频重复截取多片段穿插拼接
            </p>
          </div>
        ) : (
          /* Clip List */
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {clips.map((clip, index) => {
              const sourceDuration = Math.max(0, (clip.endTime || clip.duration) - clip.startTime);
              const clipDuration = (sourceDuration / (clip.speedRate || 1)).toFixed(1);
              return (
                <div 
                  key={clip.id}
                  className="glass-panel"
                  style={{
                    padding: '14px 16px',
                    background: '#0a0c13',
                    border: '1px solid var(--color-border)',
                    borderRadius: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px'
                  }}
                >
                  {/* Clip Header: Index + Title + Action Buttons */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{
                        background: 'linear-gradient(135deg, #06b6d4 0%, #3b82f6 100%)',
                        color: '#fff',
                        fontWeight: '800',
                        fontSize: '11.5px',
                        width: '24px',
                        height: '24px',
                        borderRadius: '6px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}>
                        {index + 1}
                      </span>
                      <strong style={{ color: '#fff', fontSize: '13.5px', maxWidth: '320px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={clip.name}>
                        {clip.name}
                      </strong>
                      <span style={{ fontSize: '11px', color: 'var(--color-text-sub)' }}>
                        ({formatFileSize(clip.size)} · 总长: {clip.duration.toFixed(1)}s)
                      </span>
                    </div>

                    {/* Order & Management Buttons */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <button
                        type="button"
                        onClick={() => handleMoveClip(index, -1)}
                        disabled={index === 0 || isRendering}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '3px 8px', fontSize: '11px' }}
                        title="向前移动此片段"
                      >
                        ⬆️ 前移
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveClip(index, 1)}
                        disabled={index === clips.length - 1 || isRendering}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '3px 8px', fontSize: '11px' }}
                        title="向后移动此片段"
                      >
                        ⬇️ 后移
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateClip(index)}
                        disabled={isRendering}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '3px 8px', fontSize: '11px', color: '#c084fc', borderColor: 'rgba(168,85,247,0.3)' }}
                        title="复制此片段（可用于从同一个视频中截取另外一段画面）"
                      >
                        📋 复制片段
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveClip(clip.id)}
                        disabled={isRendering}
                        style={{
                          background: 'rgba(244,63,94,0.1)',
                          border: '1px solid rgba(244,63,94,0.3)',
                          color: '#f43f5e',
                          borderRadius: '6px',
                          padding: '3px 8px',
                          fontSize: '11px',
                          cursor: 'pointer'
                        }}
                        title="删除此片段"
                      >
                        ✕
                      </button>
                    </div>
                  </div>

                  {/* Clip Body: Video Preview & Time Trim Controls */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', alignItems: 'center' }}>
                    
                    {/* Mini Video Player */}
                    <div style={{
                      height: '140px',
                      background: '#000',
                      borderRadius: '8px',
                      overflow: 'hidden',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      border: '1px solid rgba(255,255,255,0.06)'
                    }}>
                      <video 
                        src={clip.previewUrl} 
                        controls
                        controlsList="nodownload noremoteplayback"
                        disablePictureInPicture
                        playsInline
                        onLoadedMetadata={(e) => handleVideoLoaded(clip.id, e)}
                        onPlay={(e) => handlePreviewPlay(clip, e.currentTarget)}
                        onTimeUpdate={(e) => handlePreviewTimeUpdate(clip, e.currentTarget)}
                        onContextMenu={(e) => e.preventDefault()}
                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                      />
                    </div>

                    {/* Trimming Range Sliders & Inputs */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', fontSize: '12px', flexWrap: 'wrap' }}>
                        <span>
                          截取区间: <b style={{ color: '#06b6d4' }}>{clip.startTime.toFixed(1)}s</b> ~ <b style={{ color: '#10b981' }}>{(clip.endTime || clip.duration).toFixed(1)}s</b>
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span className="badge badge-green" style={{ fontSize: '11px' }}>
                            ⏱️ 该片段输出: {clipDuration} 秒
                          </span>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={isRendering || !clip.isLoaded}
                            onClick={() => handleExportSingleClip(clip)}
                            style={{ padding: '5px 10px', fontSize: '11.5px', whiteSpace: 'nowrap' }}
                            title="按当前起止时间裁剪，并立即下载处理后的视频"
                          >
                            {isRendering ? `⏳ 导出中 ${renderProgress}%` : '💾 裁剪并下载'}
                          </button>
                        </div>
                      </div>

                      <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                        点击“裁剪并下载”可直接下载当前片段；顶部“一键拼接导出”用于合并全部片段。
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '11px', color: 'var(--color-text-sub)', width: '56px' }}>播放倍速:</span>
                        {SPEED_PRESETS.map(rate => (
                          <button
                            key={rate}
                            type="button"
                            disabled={isRendering}
                            onClick={() => handleUpdateSpeedRate(clip.id, rate)}
                            style={{
                              minWidth: '46px',
                              padding: '4px 8px',
                              borderRadius: '6px',
                              cursor: isRendering ? 'not-allowed' : 'pointer',
                              border: (clip.speedRate || 1) === rate ? '1px solid #f59e0b' : '1px solid var(--color-border)',
                              background: (clip.speedRate || 1) === rate ? 'rgba(245,158,11,0.2)' : 'rgba(255,255,255,0.04)',
                              color: (clip.speedRate || 1) === rate ? '#fbbf24' : 'var(--color-text-sub)',
                              fontSize: '11px',
                              fontWeight: (clip.speedRate || 1) === rate ? '700' : '500'
                            }}
                          >
                            {rate}×
                          </button>
                        ))}
                      </div>

                      {/* Start Time Slider */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontSize: '11px', color: 'var(--color-text-sub)', width: '56px' }}>起点时间:</span>
                        <input 
                          type="range"
                          min="0"
                          max={Math.max(0.1, (clip.endTime || clip.duration) - 0.2)}
                          step="0.1"
                          value={clip.startTime}
                          disabled={isRendering}
                          onChange={(e) => handleUpdateStartTime(clip.id, e.target.value)}
                          style={{ flex: 1, accentColor: '#06b6d4' }}
                        />
                        <input 
                          type="number"
                          min="0"
                          max={Math.max(0.1, (clip.endTime || clip.duration) - 0.2)}
                          step="0.1"
                          value={clip.startTime}
                          disabled={isRendering}
                          onChange={(e) => handleUpdateStartTime(clip.id, e.target.value)}
                          style={{ width: '60px', padding: '3px 6px', fontSize: '11.5px' }}
                          className="text-input"
                        />
                        <span style={{ fontSize: '11px', color: 'var(--color-text-sub)' }}>秒</span>
                      </div>

                      {/* End Time Slider */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontSize: '11px', color: 'var(--color-text-sub)', width: '56px' }}>终点时间:</span>
                        <input 
                          type="range"
                          min={Math.max(0.2, clip.startTime + 0.2)}
                          max={clip.duration || 10}
                          step="0.1"
                          value={clip.endTime || clip.duration}
                          disabled={isRendering}
                          onChange={(e) => handleUpdateEndTime(clip.id, e.target.value)}
                          style={{ flex: 1, accentColor: '#10b981' }}
                        />
                        <input 
                          type="number"
                          min={Math.max(0.2, clip.startTime + 0.2)}
                          max={clip.duration || 10}
                          step="0.1"
                          value={(clip.endTime || clip.duration).toFixed(1)}
                          disabled={isRendering}
                          onChange={(e) => handleUpdateEndTime(clip.id, e.target.value)}
                          style={{ width: '60px', padding: '3px 6px', fontSize: '11.5px' }}
                          className="text-input"
                        />
                        <span style={{ fontSize: '11px', color: 'var(--color-text-sub)' }}>秒</span>
                      </div>

                    </div>

                  </div>

                </div>
              );
            })}

            {/* Append more video clips button */}
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '6px' }}>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isRendering}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '12px', padding: '8px 18px', borderColor: 'rgba(6,182,212,0.4)', color: '#06b6d4' }}
              >
                ➕ 继续添加更多视频片段
              </button>
              <input 
                ref={fileInputRef}
                type="file" 
                multiple
                accept="video/*,.mp4,.mov,.webm" 
                style={{ display: 'none' }}
                onChange={(e) => handleAddVideoFiles(e.target.files)}
              />
            </div>
          </div>
        )}

      </div>

      {/* 4. Rendered Results History Panel */}
      {renderedResults.length > 0 && (
        <div className="glass-panel" style={{ padding: '20px', background: 'rgba(255, 255, 255, 0.02)' }}>
          <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#fff', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            🎉 拼接成片历史 ({renderedResults.length} 个)
          </h3>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
            {renderedResults.map(res => (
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
                  <video src={res.url} controls style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                </div>

                <div style={{ fontSize: '13px', fontWeight: '600', color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={res.name}>
                  {res.name}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', color: 'var(--color-text-sub)' }}>
                  <span>📐 {res.width} × {res.height} ({res.ratioLabel})</span>
                  <span>⏱️ {res.duration.toFixed(1)}s · {formatFileSize(res.size)}</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px', marginTop: '4px' }}>
                  <button 
                    className="btn btn-primary btn-sm"
                    onClick={() => handleDownload(res)}
                    style={{ fontSize: '11.5px', padding: '6px 4px' }}
                    title="下载 100% 极清原画拼接成片"
                  >
                    💾 下载成片
                  </button>
                  <button 
                    className="btn btn-secondary btn-sm"
                    onClick={() => onSendToCompressor && onSendToCompressor(res)}
                    style={{ fontSize: '11.5px', padding: '6px 4px', borderColor: 'rgba(16, 185, 129, 0.5)', color: '#34d399', background: 'rgba(16, 185, 129, 0.08)' }}
                    title="将此拼接成片一键导入压缩中心进行体积瘦身"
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
