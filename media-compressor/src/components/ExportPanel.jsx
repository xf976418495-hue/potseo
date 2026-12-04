import React, { useEffect, useState } from 'react';
import JSZip from 'jszip';
import { formatFileSize } from '../utils/imageCompressor';

export default function ExportPanel({ items, settings = {}, onClearAll }) {
  const [isZipping, setIsZipping] = useState(false);
  const [zipProgress, setZipProgress] = useState(0);
  const [preparedZip, setPreparedZip] = useState(null);
  const [zipMessage, setZipMessage] = useState('');

  const doneItems = items.filter(i => i.status === 'done' && i.resultBlob);
  const totalOriginal = doneItems.reduce((sum, i) => sum + (i.originalSize || 0), 0);
  const totalCompressed = doneItems.reduce((sum, i) => sum + (i.compressedSize || 0), 0);
  const savedBytes = Math.max(0, totalOriginal - totalCompressed);
  const totalSavedRatio = totalOriginal > 0 ? Math.round((savedBytes / totalOriginal) * 100) : 0;
  const zipSourceKey = doneItems
    .map(item => `${item.id}:${item.compressedSize || item.resultBlob?.size || 0}`)
    .join('|');

  useEffect(() => () => {
    if (preparedZip?.url) URL.revokeObjectURL(preparedZip.url);
  }, [preparedZip]);

  useEffect(() => {
    setPreparedZip(prev => (prev?.sourceKey && prev.sourceKey !== zipSourceKey ? null : prev));
    setZipMessage('');
  }, [zipSourceKey]);

  const triggerZipDownload = (url, filename) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleDownloadZip = async () => {
    if (doneItems.length === 0) return;

    if (preparedZip?.sourceKey === zipSourceKey) {
      triggerZipDownload(preparedZip.url, preparedZip.filename);
      setZipMessage('已再次发起下载；请查看浏览器下载列表。');
      return;
    }

    setIsZipping(true);
    setZipProgress(0);
    setZipMessage('正在浏览器本地打包，不会重复上传文件，请稍候…');

    try {
      const zip = new JSZip();
      const keyword = settings?.keyword?.trim();
      const namingRule = settings?.namingRule;

      doneItems.forEach((item, index) => {
        const ext = item.resultExt || (item.isVideo ? '.mp4' : '.webp');
        const seq = (index + 1).toString().padStart(2, '0');
        let filename = '';

        if (item.customKeyword && item.customKeyword.trim()) {
          const cleanCustom = item.customKeyword.trim().replace(/[\s\/\:\*\?\"\<\>\|]+/g, '-');
          filename = `${cleanCustom}${ext}`;
        } else if (keyword) {
          const cleanKeyword = keyword.replace(/[\s\/\:\*\?\"\<\>\|]+/g, '-');
          if (namingRule === 'keyword_original') {
            const baseName = item.name.substring(0, item.name.lastIndexOf('.')) || item.name;
            filename = `${cleanKeyword}_${baseName}${ext}`;
          } else {
            filename = `${cleanKeyword}-${seq}${ext}`;
          }
        } else {
          let cleanBase = (item.name.substring(0, item.name.lastIndexOf('.')) || item.name)
            .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '')
            .replace(/metadata_user_[a-z0-9]+/gi, '')
            .replace(/[^a-zA-Z0-9\u4e00-\u9fa5]+/g, '-')
            .replace(/^-+|-+$/g, '');
          if (!cleanBase || cleanBase.length < 2) cleanBase = item.isVideo ? `video-media-${seq}` : `image-media-${seq}`;
          filename = `${cleanBase}${ext}`;
        }

        zip.file(filename, item.resultBlob);
      });

      // 图片和视频本身已经是压缩格式，再做 DEFLATE 几乎不会变小，只会拖慢打包。
      // STORE + streamFiles 可以更快完成，并通过回调给用户明确进度。
      const zipBlob = await zip.generateAsync({
        type: 'blob',
        compression: 'STORE',
        streamFiles: true,
        mimeType: 'application/zip'
      }, ({ percent }) => {
        setZipProgress(Math.max(0, Math.min(100, Math.round(percent))));
      });

      const filename = `compressed_media_${new Date().toISOString().slice(0, 10)}.zip`;
      const url = URL.createObjectURL(zipBlob);
      setPreparedZip({ url, filename, sourceKey: zipSourceKey });
      setZipProgress(100);

      // 先尝试自动下载；若浏览器阻止异步下载，按钮会保留为可手动点击的下载入口。
      triggerZipDownload(url, filename);
      setZipMessage('ZIP 已打包完成。若没有自动下载，请点击“ZIP 已就绪”按钮。');
    } catch (err) {
      console.error('Failed to create ZIP', err);
      setZipMessage(`打包失败：${err.message}`);
      alert('打包 ZIP 压缩包失败: ' + err.message);
    } finally {
      setIsZipping(false);
    }
  };

  if (doneItems.length === 0) return null;

  return (
    <div className="glass-panel" style={{
      background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.08) 0%, rgba(99, 102, 241, 0.08) 100%)',
      borderColor: 'rgba(16, 185, 129, 0.2)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: '16px'
    }}>
      <div>
        <h4 style={{ fontSize: '16px', fontWeight: '700', color: '#fff', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          🎉 压缩完成统计汇总
        </h4>
        <p style={{ fontSize: '13.5px', color: 'var(--color-text-main)' }}>
          已成功处理 <b style={{ color: '#10b981' }}>{doneItems.length}</b> 个媒体文件！
          总体积从 <b style={{ color: '#fff' }}>{formatFileSize(totalOriginal)}</b> 减少至 <b style={{ color: '#10b981' }}>{formatFileSize(totalCompressed)}</b>
          （累计释放 <span style={{ color: '#10b981', fontWeight: 'bold' }}>{formatFileSize(savedBytes)}</span> 磁盘空间，总体节约了 <span style={{ color: '#10b981', fontWeight: 'bold' }}>{totalSavedRatio}%</span> 体积！）
        </p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px' }}>
        <div style={{ display: 'flex', gap: '12px' }}>
          <button 
            className="btn btn-secondary"
            onClick={onClearAll}
            disabled={isZipping}
          >
            🧹 清空处理列表
          </button>

          <button 
            className="btn btn-primary"
            onClick={handleDownloadZip}
            disabled={isZipping}
          >
            {isZipping
              ? `📦 正在打包 ${zipProgress}%...`
              : preparedZip?.sourceKey === zipSourceKey
                ? '⬇️ ZIP 已就绪，点击下载'
                : '📦 一键打包下载全部 ZIP'}
          </button>
        </div>

        {zipMessage && (
          <div style={{
            maxWidth: '420px',
            color: zipMessage.startsWith('打包失败') ? 'var(--color-error)' : 'var(--color-text-sub)',
            fontSize: '12px',
            textAlign: 'right'
          }}>
            {zipMessage}
          </div>
        )}
      </div>
    </div>
  );
}
