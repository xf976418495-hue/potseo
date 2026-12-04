import React, { useState } from 'react';
import { formatFileSize } from '../utils/imageCompressor';

export default function CompareModal({ item, onClose }) {
  const [sliderPos, setSliderPos] = useState(50); // percentage 0 - 100

  if (!item) return null;

  const originalUrl = item.previewUrl;
  const compressedUrl = item.resultUrl;

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      zIndex: 9999,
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
        maxWidth: '1000px',
        maxHeight: '90vh',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        boxShadow: '0 20px 50px rgba(0,0,0,0.5)'
      }}>
        {/* Header */}
        <div style={{
          padding: '16px 24px',
          borderBottom: '1px solid var(--color-border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#fff', display: 'flex', alignItems: 'center', gap: '8px' }}>
              🔍 视觉质量交互式滑块对比
            </h3>
            <p style={{ fontSize: '12px', color: 'var(--color-text-sub)' }}>
              左右拖动分界线，比对原画质与压缩后的视觉细节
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

        {/* Comparison Viewer Container */}
        <div style={{
          padding: '20px',
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden'
        }}>
          <div style={{
            position: 'relative',
            maxWidth: '100%',
            maxHeight: '60vh',
            borderRadius: '12px',
            overflow: 'hidden',
            userSelect: 'none',
            boxShadow: '0 8px 30px rgba(0,0,0,0.4)',
            background: '#08090d',
            border: '1px solid var(--color-border)'
          }}>
            {/* Left/Underneath: Original */}
            {item.isVideo ? (
              <video src={originalUrl} autoPlay loop muted style={{ display: 'block', maxWidth: '100%', maxHeight: '60vh' }} />
            ) : (
              <img src={originalUrl} alt="Original" style={{ display: 'block', maxWidth: '100%', maxHeight: '60vh', objectFit: 'contain' }} />
            )}

            {/* Right/Top clipped: Compressed */}
            <div style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              width: `${sliderPos}%`,
              overflow: 'hidden',
              borderRight: '2px solid #10b981'
            }}>
              {item.isVideo ? (
                <video src={compressedUrl} autoPlay loop muted style={{ display: 'block', maxWidth: 'none', height: '100%' }} />
              ) : (
                <img src={compressedUrl} alt="Compressed" style={{ display: 'block', maxWidth: 'none', height: '100%', objectFit: 'contain' }} />
              )}
            </div>

            {/* Drag Handle */}
            <input 
              type="range"
              min="0"
              max="100"
              value={sliderPos}
              onChange={(e) => setSliderPos(parseFloat(e.target.value))}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                opacity: 0,
                cursor: 'ew-resize',
                zIndex: 10
              }}
            />

            {/* Label overlays */}
            <div style={{
              position: 'absolute',
              top: '12px',
              left: '12px',
              background: 'rgba(16, 185, 129, 0.85)',
              color: '#fff',
              fontSize: '11px',
              fontWeight: '700',
              padding: '4px 10px',
              borderRadius: '6px',
              backdropFilter: 'blur(4px)',
              pointerEvents: 'none'
            }}>
              压缩后: {formatFileSize(item.compressedSize)} ({item.resultExt || '.webp'})
            </div>

            <div style={{
              position: 'absolute',
              top: '12px',
              right: '12px',
              background: 'rgba(0, 0, 0, 0.75)',
              color: '#fff',
              fontSize: '11px',
              fontWeight: '700',
              padding: '4px 10px',
              borderRadius: '6px',
              backdropFilter: 'blur(4px)',
              pointerEvents: 'none'
            }}>
              原始文件: {formatFileSize(item.originalSize)}
            </div>
          </div>
        </div>

        {/* Footer Metrics */}
        <div style={{
          padding: '16px 24px',
          borderTop: '1px solid var(--color-border)',
          background: 'rgba(255,255,255,0.01)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div style={{ fontSize: '13px', color: 'var(--color-text-sub)' }}>
            原文件：<b style={{ color: '#fff' }}>{formatFileSize(item.originalSize)}</b> ➔ 压缩后：<b style={{ color: '#10b981' }}>{formatFileSize(item.compressedSize)}</b>
            （成功减少了 <span style={{ color: '#10b981', fontWeight: 'bold' }}>{item.savedRatio}%</span> 的文件体积）
          </div>

          <button className="btn btn-primary btn-sm" onClick={onClose}>
            完成预览
          </button>
        </div>
      </div>
    </div>
  );
}
