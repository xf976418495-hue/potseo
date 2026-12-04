import React from 'react';

export default function TaskQueueManager({
  items,
  activeFilter,
  setActiveFilter,
  targetModel,
  setTargetModel,
  customEngineName,
  setCustomEngineName,
  onClearAll,
  onExportAllJson,
  onExportAllTxt,
  onRetryFailed
}) {
  const totalCount = items.length;
  const successCount = items.filter(i => i.status === 'success').length;
  const processingCount = items.filter(i => i.status === 'processing' || i.status === 'pending').length;
  const errorCount = items.filter(i => i.status === 'error').length;
  const progressPercent = totalCount > 0 ? Math.round((successCount / totalCount) * 100) : 0;

  if (totalCount === 0) return null;

  return (
    <div className="glass-panel toolbar-container">
      {/* Target Engine Selector & Filter Dropdown */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
        <div>
          <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--color-text-muted)', marginRight: '6px' }}>🎯 目标 AI 引擎:</span>
          <select 
            className="select-control"
            value={targetModel}
            onChange={(e) => setTargetModel(e.target.value)}
          >
            <optgroup label="🖼️ 图片 AI 引擎 (Image Models)">
              <option value="gpt_image">GPT Image (DALL-E 3 / GPT-4o Vision)</option>
              <option value="google_nano">Google Nano / Imagen 3</option>
              <option value="midjourney">Midjourney v6</option>
              <option value="sd">Stable Diffusion XL / SD3</option>
              <option value="flux">Flux.1 Pro / Schnell</option>
            </optgroup>
            <optgroup label="🎬 视频 AI 引擎 (Video Models)">
              <option value="seedance_2_5">Seedance 2.5</option>
              <option value="wan_3_0">Wan 3.0 (万相 3.0)</option>
              <option value="kling_3_0">Kling 3.0 (可灵 3.0)</option>
              <option value="veo_3_1">Google Veo 3.1</option>
              <option value="sora_2">OpenAI Sora 2</option>
              <option value="runway_gen3">Runway Gen-3 Alpha</option>
            </optgroup>
            <optgroup label="✨ 零代码扩展">
              <option value="custom">➕ 自定义新增 AI 引擎名称...</option>
            </optgroup>
          </select>
        </div>

        {/* Inline input for custom engine name if custom is selected */}
        {targetModel === 'custom' && (
          <div>
            <input
              type="text"
              placeholder="请输入新引擎名称 (如: Wan 3.5 / Hailuo AI)"
              value={customEngineName}
              onChange={(e) => setCustomEngineName(e.target.value)}
              style={{
                padding: '8px 14px',
                borderRadius: '10px',
                background: 'var(--color-surface-card)',
                border: '1px solid var(--color-primary)',
                color: 'var(--color-text-main)',
                fontSize: '13px',
                outline: 'none'
              }}
            />
          </div>
        )}

        <div>
          <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--color-text-muted)', marginRight: '6px' }}>🔍 筛选:</span>
          <select
            className="select-control"
            value={activeFilter}
            onChange={(e) => setActiveFilter(e.target.value)}
          >
            <option value="all">全部 ({totalCount})</option>
            <option value="image">仅图片 ({items.filter(i => i.type === 'image').length})</option>
            <option value="video">仅视频 ({items.filter(i => i.type === 'video').length})</option>
            <option value="success">已成功 ({successCount})</option>
          </select>
        </div>

        {/* Global Progress Bar */}
        {processingCount > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '120px', height: '8px', background: 'var(--color-surface-card)', borderRadius: '4px', overflow: 'hidden', border: '1px solid var(--color-border)' }}>
              <div style={{ width: `${progressPercent}%`, height: '100%', background: 'var(--color-primary-gradient)', transition: 'width 0.3s' }}></div>
            </div>
            <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--color-primary)' }}>{progressPercent}% ({processingCount} 处理中)</span>
          </div>
        )}
      </div>

      {/* Batch Export & Clear Actions */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        {errorCount > 0 && (
          <button type="button" className="btn-secondary" style={{ color: '#fb7185' }} onClick={onRetryFailed}>
            🔄 重试失败项 ({errorCount})
          </button>
        )}

        {successCount > 0 && (
          <>
            <button type="button" className="btn-secondary" onClick={onExportAllTxt}>
              📥 导出全量中英提示词报告
            </button>
            <button type="button" className="btn-secondary" onClick={onExportAllJson}>
              📦 导出 JSON 结构
            </button>
          </>
        )}

        <button type="button" className="btn-secondary" onClick={onClearAll}>
          🗑️ 清空列表
        </button>
      </div>
    </div>
  );
}
