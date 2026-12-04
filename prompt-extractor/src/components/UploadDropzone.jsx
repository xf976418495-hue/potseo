import React, { useState, useRef } from 'react';

export default function UploadDropzone({ onFilesSelected, isProcessing = false }) {
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef(null);

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesSelected(Array.from(e.dataTransfer.files));
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      onFilesSelected(Array.from(e.target.files));
      e.target.value = ''; // Reset input
    }
  };

  return (
    <div
      className={`dropzone-container ${isDragOver ? 'is-dragover' : ''}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={() => fileInputRef.current?.click()}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,video/mp4,video/webm,video/quicktime,video/mov"
        style={{ display: 'none' }}
        onChange={handleFileChange}
      />
      <div className="dropzone-icon">
        📤
      </div>
      <h2 className="dropzone-title">
        {isProcessing ? '正在智能提取画面提示词...' : '拖拽图片 / 视频到此处，或点击批量选择'}
      </h2>
      <p className="dropzone-subtitle">
        支持单张/多张 PNG, JPG, WebP 图片 及 MP4, WebM 视频 · 前端 Canvas 关键帧抽样 · 毫秒级分析
      </p>

      <div className="dropzone-tags">
        <span className="badge-tag">✨ Midjourney v6 / SDXL / Flux 适配</span>
        <span className="badge-tag">🎬 Runway Gen-3 / Sora 视频关键帧抽样</span>
        <span className="badge-tag">⚡ 智能正负提示词解构</span>
        <span className="badge-tag">📋 一键高亮复制与报告导出</span>
      </div>
    </div>
  );
}
