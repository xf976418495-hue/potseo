import React, { useState, useRef } from 'react';
import { fetchFileFromUrl } from '../utils/urlFetcher';
import { getDroppedFiles } from '../utils/dropFiles';

export default function ImportPanel({ onAddFiles, mediaType = 'image' }) {
  const [activeTab, setActiveTab] = useState('local'); // 'local' | 'url'
  const [urlText, setUrlText] = useState('');
  const [isFetchingUrl, setIsFetchingUrl] = useState(false);
  const [urlError, setUrlError] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);
  
  const fileInputRef = useRef(null);
  const dragCounterRef = useRef(0);

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      onAddFiles(files);
      e.target.value = '';
    }
  };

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

  const handleDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDragOver(false);

    const files = await getDroppedFiles(e.dataTransfer);
    if (files.length > 0) {
      onAddFiles(files);
    }
  };

  const handleFetchUrls = async () => {
    const urls = urlText.split('\n').map(u => u.trim()).filter(Boolean);
    if (urls.length === 0) {
      setUrlError('请输入有效的媒体 URL 链接');
      return;
    }

    setIsFetchingUrl(true);
    setUrlError('');
    const fetchedFiles = [];
    const errors = [];

    for (const url of urls) {
      try {
        const file = await fetchFileFromUrl(url);
        fetchedFiles.push(file);
      } catch (err) {
        errors.push(`[${url}] 抓取失败: ${err.message}`);
      }
    }

    setIsFetchingUrl(false);

    if (fetchedFiles.length > 0) {
      onAddFiles(fetchedFiles);
      setUrlText('');
    }

    if (errors.length > 0) {
      setUrlError(errors.join('; '));
    }
  };

  return (
    <div className="glass-panel" style={{ marginBottom: '24px' }}>
      <div className="tabs-nav">
        <button 
          className={`tab-btn ${activeTab === 'local' ? 'active' : ''}`}
          onClick={() => setActiveTab('local')}
        >
          📁 本地文件 / 文件夹上传
        </button>
        <button 
          className={`tab-btn ${activeTab === 'url' ? 'active' : ''}`}
          onClick={() => setActiveTab('url')}
        >
          🌐 网络 URL 批量抓取导入
        </button>
      </div>

      {activeTab === 'local' ? (
        <div 
          className={`dropzone ${isDragOver ? 'active' : ''}`}
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
        >
          <input 
            type="file" 
            ref={fileInputRef}
            multiple 
            accept={mediaType === 'video' ? 'video/*' : 'image/*'}
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />
          <div style={{ fontSize: '40px', marginBottom: '12px' }}>📥</div>
          <h3 style={{ fontSize: '16px', fontWeight: '600', color: '#fff', marginBottom: '6px' }}>
            点击选择文件，或直接拖拽{mediaType === 'video' ? '视频' : '图片'}到此处
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--color-text-sub)' }}>
            支持拖入文件或整个文件夹；可批量处理 PNG、JPG、WebP、AVIF、GIF、MP4、WebM
          </p>
        </div>
      ) : (
        <div>
          <p style={{ fontSize: '13px', color: 'var(--color-text-sub)', marginBottom: '10px' }}>
            在下方输入图片或视频的网络链接（每行一个 URL 链接）。系统将自动跨域抓取并载入处理列表：
          </p>
          <textarea
            className="input-text"
            rows="4"
            style={{ width: '100%', marginBottom: '12px', resize: 'vertical', fontFamily: 'monospace' }}
            placeholder={`https://example.com/images/banner.jpg\nhttps://example.com/videos/demo.mp4`}
            value={urlText}
            onChange={(e) => setUrlText(e.target.value)}
            disabled={isFetchingUrl}
          />
          
          {urlError && (
            <div style={{ color: 'var(--color-error)', fontSize: '13px', marginBottom: '12px', padding: '8px 12px', background: 'rgba(244,63,94,0.1)', borderRadius: '8px', border: '1px solid rgba(244,63,94,0.2)' }}>
              ⚠️ {urlError}
            </div>
          )}

          <button 
            className="btn btn-primary"
            onClick={handleFetchUrls}
            disabled={isFetchingUrl || !urlText.trim()}
          >
            {isFetchingUrl ? '⏳ 正在网络抓取并载入中...' : '🚀 抓取并载入到处理列表'}
          </button>
        </div>
      )}
    </div>
  );
}
