import React, { useState, useEffect, useRef } from 'react';
import { extractVideoCovers, captureFrameFromVideo } from '../utils/videoCoverExtractor';
import { formatFileSize } from '../utils/imageCompressor';

export default function VideoCoversModal({ item, settings = {}, onClose, onPushToWriter }) {
  const [covers, setCovers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedCover, setSelectedCover] = useState(null);
  const [customCapturing, setCustomCapturing] = useState(false);

  const videoRef = useRef(null);
  const videoSrc = item.previewUrl || (item.file ? URL.createObjectURL(item.file) : '');

  useEffect(() => {
    let isSubscribed = true;

    async function loadAutoCovers() {
      setLoading(true);
      setErrorMsg('');
      try {
        const source = item.file || item.previewUrl;
        const resultCovers = await extractVideoCovers(source, 3);
        if (isSubscribed) {
          setCovers(resultCovers);
          if (resultCovers.length > 0) {
            setSelectedCover(resultCovers[0]);
          }
        }
      } catch (err) {
        console.error('Failed to extract video covers:', err);
        if (isSubscribed) {
          setErrorMsg('自动截取封面失败，您依然可以使用下方的视频播放器手动切帧截取！');
        }
      } finally {
        if (isSubscribed) setLoading(false);
      }
    }

    loadAutoCovers();

    return () => {
      isSubscribed = false;
    };
  }, [item]);

  const getCoverFilename = (cover, index) => {
    // 优先级 1: 识图后的专属关键词 (customKeyword)
    if (item.customKeyword && item.customKeyword.trim()) {
      const cleanCustom = item.customKeyword.trim().replace(/[\s\/\:\*\?\"\<\>\|]+/g, '-');
      return `${cleanCustom}-cover-${index + 1}.webp`;
    }

    // 优先级 2: 全局关键词
    const keyword = settings?.keyword?.trim();
    if (keyword) {
      const cleanKeyword = keyword.replace(/[\s\/\:\*\?\"\<\>\|]+/g, '-');
      return `${cleanKeyword}-cover-${index + 1}.webp`;
    }
    
    // 优先级 3: 自动清洗视频名中的哈希与乱码
    let cleanBase = (item.name.substring(0, item.name.lastIndexOf('.')) || item.name)
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '')
      .replace(/metadata_user_[a-z0-9]+/gi, '')
      .replace(/[^a-zA-Z0-9\u4e00-\u9fa5]+/g, '-')
      .replace(/^-+|-+$/g, '');

    if (!cleanBase || cleanBase.length < 2) cleanBase = 'video-cover';
    return `${cleanBase}-cover-${index + 1}.webp`;
  };

  // Handle single download
  const handleDownloadCover = (cover, index) => {
    const a = document.createElement('a');
    a.href = cover.dataUrl;
    a.download = getCoverFilename(cover, index);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Handle Push to Writer
  const handlePushCoverToWriter = (cover, index) => {
    const filename = getCoverFilename(cover, index);
    const mediaEntry = {
      id: `cover_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
      name: filename,
      type: 'image',
      dataUrl: cover.dataUrl,
      size: cover.sizeApprox,
      width: cover.width,
      height: cover.height,
      createdAt: new Date().toISOString()
    };

    try {
      const existing = JSON.parse(localStorage.getItem('seo_writer_media_library') || '[]');
      existing.unshift(mediaEntry);
      localStorage.setItem('seo_writer_media_library', JSON.stringify(existing));
      alert(`✅ 成功将封面图【${mediaEntry.name}】存入写文系统媒体库！在写作文章时可直接引用该封面。`);
    } catch (err) {
      alert('保存至浏览器库失败: ' + err.message);
    }
  };

  // Capture frame manually from video player
  const handleManualCapture = () => {
    if (!videoRef.current) return;
    setCustomCapturing(true);
    try {
      const manualCover = captureFrameFromVideo(videoRef.current);
      const count = covers.length + 1;
      manualCover.label = `手动截取 ${count} (${manualCover.formattedTime})`;
      setCovers(prev => [manualCover, ...prev]);
      setSelectedCover(manualCover);
    } catch (err) {
      alert('截图失败: ' + err.message);
    } finally {
      setCustomCapturing(false);
    }
  };

  // Download all covers
  const handleDownloadAllCovers = () => {
    covers.forEach((c, idx) => {
      setTimeout(() => handleDownloadCover(c, idx), idx * 250);
    });
  };

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      background: 'rgba(0, 0, 0, 0.82)',
      backdropFilter: 'blur(8px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000,
      padding: '20px'
    }}>
      <div className="glass-panel" style={{
        width: '1000px',
        maxWidth: '95vw',
        maxHeight: '92vh',
        display: 'flex',
        flexDirection: 'column',
        padding: '0',
        overflow: 'hidden',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7)',
        border: '1px solid rgba(255, 255, 255, 0.15)'
      }}>
        {/* Header */}
        <div style={{
          padding: '16px 24px',
          borderBottom: '1px solid var(--color-border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: 'rgba(255, 255, 255, 0.03)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '22px' }}>🖼️</span>
            <div>
              <h3 style={{ margin: 0, fontSize: '17px', color: '#fff' }}>视频自动封面提取与选择器</h3>
              <div style={{ fontSize: '12px', color: 'var(--color-text-sub)' }}>
                当前视频：<strong style={{ color: '#60a5fa' }}>{item.name}</strong>
              </div>
            </div>
          </div>
          <button 
            className="btn btn-secondary btn-sm"
            onClick={onClose}
            style={{ borderRadius: '50%', width: '32px', height: '32px', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            ✕
          </button>
        </div>

        {/* Modal Body */}
        <div style={{ padding: '24px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '24px' }}>
          
          {/* Top Section: Auto Covers Grid */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div style={{ fontWeight: '600', fontSize: '15px', color: '#fff', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span>✨ 智能推荐封面图 (自动生成3张)</span>
                {covers.length > 0 && <span className="badge badge-green">{covers.length} 张备选</span>}
              </div>

              {covers.length > 0 && (
                <button 
                  className="btn btn-secondary btn-sm" 
                  onClick={handleDownloadAllCovers}
                >
                  📦 一键打包下载全部封面
                </button>
              )}
            </div>

            {loading ? (
              <div style={{
                background: 'rgba(255, 255, 255, 0.02)',
                borderRadius: '12px',
                padding: '40px',
                textAlign: 'center',
                border: '1px dashed var(--color-border)',
                color: 'var(--color-text-sub)'
              }}>
                <div style={{ fontSize: '28px', marginBottom: '12px', animation: 'spin 2s linear infinite' }}>⚡</div>
                <div>正在分析视频画面，自动出图中，请稍候...</div>
              </div>
            ) : errorMsg ? (
              <div style={{ background: 'rgba(244, 63, 94, 0.1)', color: '#f43f5e', padding: '14px', borderRadius: '8px', fontSize: '13px' }}>
                ⚠️ {errorMsg}
              </div>
            ) : (
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                gap: '16px'
              }}>
                {covers.map((cover, idx) => {
                  const isSelected = selectedCover?.id === cover.id;
                  return (
                    <div 
                      key={cover.id}
                      onClick={() => setSelectedCover(cover)}
                      style={{
                        background: isSelected ? 'rgba(59, 130, 246, 0.12)' : 'rgba(255, 255, 255, 0.02)',
                        border: isSelected ? '2px solid #3b82f6' : '1px solid var(--color-border)',
                        borderRadius: '12px',
                        overflow: 'hidden',
                        cursor: 'pointer',
                        transition: 'all 0.2s ease',
                        position: 'relative'
                      }}
                    >
                      {/* Image Thumbnail */}
                      <div style={{
                        position: 'relative',
                        width: '100%',
                        aspectRatio: `${cover.width} / ${cover.height}`,
                        overflow: 'hidden',
                        background: 'rgba(255, 255, 255, 0.03)'
                      }}>
                        <img 
                          src={cover.dataUrl} 
                          alt={cover.label} 
                          style={{
                            display: 'block',
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover'
                          }} 
                        />
                        <div style={{
                          position: 'absolute',
                          bottom: '8px',
                          right: '8px',
                          background: 'rgba(0,0,0,0.75)',
                          color: '#fff',
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '11px',
                          fontFamily: 'monospace',
                          zIndex: 2
                        }}>
                          ⏱️ {cover.formattedTime}
                        </div>
                        {isSelected && (
                          <div style={{
                            position: 'absolute',
                            top: '8px',
                            left: '8px',
                            background: '#3b82f6',
                            color: '#fff',
                            borderRadius: '50%',
                            width: '24px',
                            height: '24px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '12px',
                            fontWeight: 'bold',
                            zIndex: 2
                          }}>
                            ✓
                          </div>
                        )}
                      </div>

                      {/* Card Info & Actions */}
                      <div style={{ padding: '12px' }}>
                        <div style={{ fontWeight: '600', fontSize: '13px', color: '#fff', marginBottom: '4px' }}>
                          {cover.label}
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--color-text-sub)', marginBottom: '12px' }}>
                          原视频像素: {cover.width} × {cover.height} | WebP 100% | 约 {formatFileSize(cover.sizeApprox)}
                        </div>

                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button 
                            className="btn btn-primary btn-sm"
                            style={{ flex: 1, fontSize: '12px', padding: '6px' }}
                            onClick={(e) => { e.stopPropagation(); handleDownloadCover(cover, idx); }}
                          >
                            💾 下载此封面
                          </button>
                          <button 
                            className="btn btn-outline-primary btn-sm"
                            style={{ flex: 1, fontSize: '12px', padding: '6px' }}
                            onClick={(e) => { e.stopPropagation(); handlePushCoverToWriter(cover, idx); }}
                            title="一键保存至写文系统的素材库"
                          >
                            🚀 存入写文库
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bottom Section: Manual Capture Control Console */}
          <div style={{
            background: 'rgba(255, 255, 255, 0.02)',
            border: '1px solid var(--color-border)',
            borderRadius: '12px',
            padding: '16px'
          }}>
            <div style={{ fontWeight: '600', fontSize: '14px', color: '#fff', marginBottom: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span>🎬 视频播放控制台 (拉动时间轴精准手动截图)</span>
              <button 
                className="btn btn-secondary btn-sm"
                onClick={handleManualCapture}
                disabled={customCapturing}
                style={{ background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', color: '#fff', border: 'none' }}
              >
                📸 捕获当前播放画面
              </button>
            </div>

            <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{
                flex: '1 1 400px',
                background: 'radial-gradient(circle at center, rgba(35, 84, 96, 0.72), rgba(7, 20, 28, 0.96))',
                borderRadius: '8px',
                overflow: 'hidden',
                maxHeight: '240px',
                display: 'flex',
                justifyContent: 'center'
              }}>
                <video 
                  ref={videoRef}
                  src={videoSrc}
                  controls
                  playsInline
                  style={{ maxHeight: '240px', maxWidth: '100%' }}
                />
              </div>
              <div style={{ flex: '1 1 240px', fontSize: '12.5px', color: 'var(--color-text-sub)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div>💡 <strong>使用技巧：</strong></div>
                <div>1. 自动截取的三张封面已能覆盖大多数典型场景（避开开头黑屏）。</div>
                <div>2. 如果需要特定的人物表情或关键字幕，可以在左侧播放器中按暂定或拖拉进度条，点击<strong>“📸 捕获当前播放画面”</strong>。</div>
                <div>3. 所有封面均按原视频像素尺寸导出为 WebP 100%，不会缩小分辨率。</div>
              </div>
            </div>
          </div>

        </div>

        {/* Footer */}
        <div style={{
          padding: '12px 24px',
          borderTop: '1px solid var(--color-border)',
          display: 'flex',
          justifyContent: 'flex-end',
          background: 'rgba(255, 255, 255, 0.02)'
        }}>
          <button className="btn btn-secondary" onClick={onClose}>
            关闭
          </button>
        </div>
      </div>
    </div>
  );
}
