import React, { useState, useEffect } from 'react';
import { readVideoMetadata } from '../utils/videoCompressor.js';
import { planVideoTarget } from '../../../video-target.js';
import { recognizeMediaKeyword } from '../utils/aiVisionService';

export default function BatchSettings({ 
  mediaType = 'video',
  settings, 
  onUpdateSettings, 
  onRunBatchCompress, 
  isProcessing,
  totalCount,
  items = []
}) {
  const [aiRecognizing, setAiRecognizing] = useState(false);
  const [videoMetadata, setVideoMetadata] = useState(null);
  const previewVideo = items.find(item => item.isVideo);
  const isVideo = mediaType === 'video';
  const sizeMode = isVideo && settings.videoMode === 'size';
  const originalMode = settings.format === 'original';
  const hasImages = items.some(item => !item.isVideo);
  const invalidTarget = sizeMode && !originalMode && (!Number.isFinite(Number(settings.targetMB)) || Number(settings.targetMB) < 0.01 || Number(settings.targetMB) > 1024);
  useEffect(() => {
    let active = true;
    setVideoMetadata(null);
    if (previewVideo?.file) readVideoMetadata(previewVideo.file)
      .then(metadata => { if (active) setVideoMetadata(metadata); })
      .catch(() => { if (active) setVideoMetadata({ error: true }); });
    return () => { active = false; };
  }, [previewVideo?.file]);
  let targetPreview = '';
  if (sizeMode && !invalidTarget && Number(settings.targetMB) > 0 && videoMetadata && !videoMetadata.error) {
    try {
      const plan = planVideoTarget({ ...videoMetadata, targetBytes: Number(settings.targetMB) * 1000000, maxWidth: 0 });
      const detailLoss = plan.width < videoMetadata.width * 0.6 || plan.videoBitrate < 250000;
      targetPreview = `时长 ${videoMetadata.duration.toFixed(1)} 秒 → 预计 ${plan.width} × ${plan.height}，24 帧/秒，视频 ${Math.round(plan.videoBitrate / 1000)} kbps，音频 ${Math.round(plan.audioBitrate / 1000)} kbps。${detailLoss ? '画质会明显下降，文字和细节可能模糊。' : '有损压缩，实际清晰度取决于画面运动和细节。'}`;
    } catch (error) { targetPreview = error.message; }
  }

  const handleAiRecognize = async () => {
    if (!items || items.length === 0) {
      alert('请先在上方的【本地上传】或【网络 URL 抓取】中载入至少 1 个图片或视频文件！');
      return;
    }

    setAiRecognizing(true);
    try {
      const targetItem = items[0];
      const source = targetItem.file || targetItem.previewUrl;
      const aiKeyword = await recognizeMediaKeyword(source);
      onUpdateSettings({ keyword: aiKeyword, namingRule: 'keyword_seq' });
    } catch (err) {
      alert('AI 识图提取失败: ' + err.message);
    } finally {
      setAiRecognizing(false);
    }
  };

  const handlePreset = (presetType) => {
    onUpdateSettings({ videoMode: 'quality' });
    switch (presetType) {
      case 'lossless':
        onUpdateSettings({ format: 'original', quality: 0.95, maxWidth: 0 });
        break;
      case 'webp_high':
        onUpdateSettings({ format: 'webp', quality: 0.90, maxWidth: 0 });
        break;
      case 'jpeg_high':
        onUpdateSettings({ format: 'jpeg', quality: 0.90, maxWidth: 0 });
        break;
      case 'web720p':
        onUpdateSettings({ format: 'webp', quality: 0.90, maxWidth: 1280 });
        break;
      default:
        break;
    }
  };

  return (
    <div className="glass-panel" style={{ marginBottom: '24px', background: 'rgba(255,255,255,0.02)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
        <h3 style={{ fontSize: '15px', fontWeight: '600', color: '#fff', display: 'flex', alignItems: 'center', gap: '8px' }}>
          ⚙️ {isVideo ? '视频压缩设置' : '图片压缩设置'}
        </h3>
      </div>

      {!isVideo && <p style={{ fontSize: '13px', color: 'var(--color-text-sub)', lineHeight: 1.7 }}>
        当前：画质 {Math.round(settings.quality * 100)}% · {settings.maxEdge ? `最长边 ${settings.maxEdge}px` : '保留原始像素'}。不设固定 KB 上限，实际大小取决于图片内容、尺寸与所选画质。WebP 尝试精细编码并取更小结果；缩小尺寸需手动选择。
      </p>}
      {!isVideo && <div style={{ marginBottom: '18px' }}>
        <label htmlFor="image-max-edge" style={{ display: 'block', marginBottom: '6px' }}>图片尺寸（最长边）</label>
        <select id="image-max-edge" className="select-input" value={settings.maxEdge ?? 0} disabled={isProcessing || originalMode} onChange={e => onUpdateSettings({ maxEdge: Number(e.target.value) })}>
          <option value={1280}>1280px（网页配图）</option>
          <option value={1920}>1920px（更多细节）</option>
          <option value={960}>960px（更小体积）</option>
          <option value={800}>800px（小尺寸配图）</option>
          <option value={0}>保留原始像素（文件可能较大）</option>
        </select>
      </div>}

      {isVideo && <fieldset disabled={isProcessing} style={{ border: 0, padding: 0, margin: '0 0 20px', minWidth: 0 }}>
        <legend style={{ marginBottom: '12px' }}>先选择视频压缩方式</legend>
        <div role="group" aria-label="视频压缩方式" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          {[['quality', '画质', '自己选画质，文件大小不固定'], ['size', '目标大小', '指定 MB 上限，自动匹配参数']].map(([mode, label, description]) => <button key={mode} type="button" aria-pressed={(sizeMode ? 'size' : 'quality') === mode} className={`btn ${(sizeMode ? 'size' : 'quality') === mode ? 'btn-primary' : 'btn-secondary'}`} style={{ padding: '16px', whiteSpace: 'normal', display: 'flex', flexDirection: 'column', gap: '6px' }} onClick={() => onUpdateSettings({ videoMode: mode, ...(originalMode ? { format: 'mp4' } : {}) })}>
            <strong style={{ fontSize: '17px' }}>{label}</strong><span style={{ fontSize: '12px', fontWeight: 400 }}>{description}</span>
          </button>)}
        </div>
        <p style={{ margin: '10px 0 0', fontSize: '13px', color: 'var(--color-text-sub)' }}>
          {originalMode ? '当前：保留原文件，不压缩。选择上方模式即可恢复压缩。' : sizeMode ? (invalidTarget ? '当前：目标大小模式，请填写下方 MB 上限。' : `当前生效：每个视频 ≤ ${settings.targetMB} MB · 画质、分辨率自动匹配`) : `当前生效：画质 ${Math.round(settings.quality * 100)}% · ${settings.maxWidth ? `视频宽度上限 ${settings.maxWidth}px` : '保留原始分辨率'} · 文件大小不固定`}
        </p>
      </fieldset>}

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '20px',
        alignItems: 'center'
      }}>
        {/* Quality */}
        {sizeMode && <div style={{ gridColumn: '1 / -1', padding: '16px', background: 'rgba(255,255,255,0.03)', borderRadius: '12px' }}>
          <label htmlFor="target-video-size" style={{ display: 'block', marginBottom: '6px' }}>视频目标大小（MB）</label>
          <input id="target-video-size" className="select-input" style={{ width: '100%' }} type="number" min="0.01" max="1024" step="0.01" placeholder="必填，例如 1 或 20" value={settings.targetMB || ''} disabled={isProcessing || originalMode} aria-invalid={invalidTarget} onChange={e => onUpdateSettings({ targetMB: e.target.value })} />
          <small>每个视频独立计算；1 MB = 1,000,000 字节。会自动降低分辨率和码率，优先满足大小上限。</small>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px' }}>{[1, 5, 10, 20, 50].map(mb => <button type="button" key={mb} className="btn btn-secondary btn-sm" disabled={isProcessing || originalMode} onClick={() => onUpdateSettings({ targetMB: String(mb) })}>{mb} MB</button>)}</div>
          {invalidTarget && <div style={{ color: '#f59e0b', fontSize: '13px' }}>请输入 0.01～1024 MB；如不限制大小，请切换到“按品质压缩”。</div>}
        </div>}
        {sizeMode && !invalidTarget && <div style={{ gridColumn: '1 / -1', color: 'var(--color-text-sub)', fontSize: '13px', lineHeight: 1.7 }}>
          {settings.format === 'original' ? '当前选择保持原始文件，不会执行压缩。请选择 MP4 或 WebM。' : <>
            <strong>压缩参数预估{previewVideo ? `（${previewVideo.file?.name || '首个视频'}）` : ''}：</strong>
            {targetPreview || (videoMetadata?.error ? '无法读取视频信息。' : previewVideo ? '正在读取视频信息…' : '上传视频后显示时长、分辨率与码率预估。')}
            <div>视频品质和分辨率由系统自动计算，仅作用于视频；批量时每个视频单独计算。大小超出时会自动重试，耗时可能增加；无法达标会明确报错。</div>
          </>}
        </div>}
        {(!sizeMode || hasImages) && <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
            <label style={{ fontSize: '12px', color: 'var(--color-text-sub)', fontWeight: '600' }}>
              {sizeMode ? '图片品质（仅对图片生效）' : '画质'}
            </label>
            <span style={{ fontSize: '12px', color: 'var(--color-primary)', fontWeight: 'bold' }}>
              {sizeMode && !hasImages ? '自动' : `${Math.round(settings.quality * 100)}%`}
            </span>
          </div>
          <input 
            type="range"
            min="0.1"
            max="1.0"
            step="0.02"
            value={settings.quality}
            disabled={isProcessing || originalMode || (sizeMode && !hasImages)}
            onChange={(e) => onUpdateSettings({ quality: parseFloat(e.target.value) })}
            style={{ width: '100%', accentColor: 'var(--color-primary)', opacity: sizeMode && !hasImages ? 0.35 : 1 }}
          />
        </div>}

        <details style={{ gridColumn: '1 / -1', border: '1px solid var(--color-border)', borderRadius: '12px', padding: '14px' }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>高级设置 · 格式、速度、分辨率与命名</summary>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px', marginTop: '16px' }}>
        {/* Format */}
        <div>
          <label style={{ display: 'block', fontSize: '12px', color: 'var(--color-text-sub)', marginBottom: '6px', fontWeight: '600' }}>
            目标输出格式
          </label>
          <select 
            className="select-input" 
            style={{ width: '100%' }}
            value={settings.format}
            onChange={(e) => onUpdateSettings({ format: e.target.value })}
          >
            {!isVideo && <option value="webp">WebP (最佳高压缩比推荐)</option>}
            {!isVideo && <option value="jpeg">JPEG / JPG (标准通用)</option>}
            {!isVideo && <option value="png">PNG (保留无损透明度)</option>}
            {isVideo && <option value="mp4">MP4 (浏览器支持时转码，通用推荐)</option>}
            {isVideo && <option value="webm">WebM (视频高清高压缩)</option>}
            <option value="original">保持原始文件（不转码、不压缩）</option>
          </select>
        </div>

        {isVideo && <div>
          <label htmlFor="video-speed" style={{ display: 'block', marginBottom: '6px' }}>视频压缩速度</label>
          <select id="video-speed" className="select-input" style={{ width: '100%' }} value={settings.speed || 'fast'} disabled={isProcessing} onChange={e => onUpdateSettings({ speed: e.target.value })}>
            <option value="veryfast">极速（同等画质文件可能更大）</option>
            <option value="fast">快速（推荐）</option>
            <option value="medium">精细（耗时较长）</option>
          </select>
        </div>
        }
        {/* Video Resolution / Max Width */}
        {isVideo && <>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <label style={{ fontSize: '12px', color: 'var(--color-text-sub)', fontWeight: '600' }}>
              {sizeMode ? '视频分辨率（系统自动计算）' : '视频分辨率限制'}
            </label>
            {!sizeMode && settings.maxWidth > 0 && (
              <span style={{ fontSize: '11px', color: '#f59e0b' }} title="只会缩放视频；图片始终保持原始像素尺寸">
                ⚠️ 仅改变视频像素
              </span>
            )}
          </div>
          <select 
            className="select-input"
            style={{ width: '100%' }}
            value={sizeMode ? 'auto' : settings.maxWidth}
            disabled={isProcessing || originalMode || sizeMode}
            onChange={(e) => onUpdateSettings({ maxWidth: parseInt(e.target.value, 10) })}
          >
            {sizeMode && <option value="auto">自动匹配目标大小（见参数预估）</option>}
            <option value={0}>不缩放（视频与图片均保持原始像素）</option>
            <option value={1920}>视频 1080p（图片不缩放）</option>
            <option value={1280}>视频 720p（图片不缩放）</option>
            <option value={800}>视频最长边 800px（图片不缩放）</option>
          </select>
        </div>

        </>}
        {/* SEO Keyword Auto-Renaming */}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <label style={{ fontSize: '12px', color: 'var(--color-text-sub)', fontWeight: '600' }}>
              🏷️ SEO 关键词命名
            </label>
            <button 
              className="btn btn-secondary btn-sm"
              onClick={handleAiRecognize}
              disabled={aiRecognizing || totalCount === 0}
              style={{ fontSize: '11px', padding: '2px 8px', borderColor: 'rgba(168, 85, 247, 0.4)', color: '#c084fc' }}
              title="复用大模型 API 自动识别画面主要物体与主题出词"
            >
              {aiRecognizing ? '⏳ AI 识别中...' : '🤖 AI 自动识图出词'}
            </button>
          </div>
          <input 
            type="text"
            className="input-text"
            placeholder="手动输入或点击右上角 AI 自动识别"
            value={settings.keyword || ''}
            onChange={(e) => onUpdateSettings({ keyword: e.target.value })}
            style={{ width: '100%', fontSize: '13px' }}
          />
        </div>

        {/* Naming Rule */}
        <div>
          <label style={{ display: 'block', fontSize: '12px', color: 'var(--color-text-sub)', marginBottom: '6px', fontWeight: '600' }}>
            📁 重命名命名规则
          </label>
          <select 
            className="select-input"
            style={{ width: '100%' }}
            value={settings.namingRule || 'keyword_seq'}
            onChange={(e) => onUpdateSettings({ namingRule: e.target.value })}
          >
            <option value="keyword_seq">关键词 + 序号 (例如: seo-tools-01.webp)</option>
            <option value="keyword_original">关键词_原文件名 (例如: seo-tools_demo.mp4)</option>
            <option value="original">保持原始文件名</option>
          </select>
        </div>

          </div>
          <details style={{ marginTop: '16px' }}><summary style={{ cursor: 'pointer' }}>快捷预设（应用后切换至画质模式）</summary>        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button className="btn btn-primary btn-sm" onClick={() => handlePreset('lossless')} title="直接保留原文件，不执行压缩">
            💎 保留原文件（不压缩）
          </button>
          <button className="btn btn-secondary btn-sm" disabled={isVideo} onClick={() => handlePreset('webp_high')}>
            ⚡ WebP 高清 (90%)
          </button>
          <button className="btn btn-secondary btn-sm" disabled={isVideo} onClick={() => handlePreset('jpeg_high')}>
            🎨 JPEG (90%)
          </button>
          <button className="btn btn-secondary btn-sm" disabled={!isVideo} onClick={() => onUpdateSettings({ format: 'mp4', videoMode: 'quality', maxWidth: 1280, quality: 0.9 })}>
            📐 视频 720p
          </button>
        </div></details>
        </details>

        {/* Run / Re-compress Button */}
        <div style={{ alignSelf: 'end' }}>
          {(() => {
            const hasItems = totalCount > 0;
            const allDone = hasItems && items.every(i => i.status === 'done');
            return (
              <button 
                className="btn btn-primary"
                style={{
                  width: '100%',
                  padding: '10px',
                  background: allDone ? 'linear-gradient(135deg, #eab308 0%, #ca8a04 100%)' : undefined,
                  borderColor: allDone ? '#eab308' : undefined
                }}
                onClick={() => onRunBatchCompress(allDone)}
                disabled={isProcessing || totalCount === 0 || invalidTarget}
              >
                {isProcessing 
                  ? '⏳ 正在批量压缩中...' 
                  : allDone 
                  ? `🔄 按新参数重新压缩全部 (${totalCount} 个文件)` 
                  : `⚡ 一键开始压缩 (${totalCount} 个文件)`}
              </button>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
