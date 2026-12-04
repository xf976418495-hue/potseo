import React, { useState } from 'react';
import { formatFileSize } from '../utils/imageCompressor';
import { recognizeMediaKeyword } from '../utils/aiVisionService';

export default function MediaTable({ 
  items, 
  settings = {},
  onRemoveItem, 
  onSingleCompress, 
  onCompare, 
  onPushToWriter,
  onExtractCovers,
  onUpdateItemKeyword,
  onCropItem,
  onSendToCropper,
  onSendToSplicer,
  onSendToFxStudio,
  onSendToWatermark
}) {
  const [loadingAiIds, setLoadingAiIds] = useState(new Set());

  if (items.length === 0) {
    return (
      <div className="glass-panel" style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--color-text-sub)' }}>
        <p style={{ fontSize: '15px' }}>处理列表暂无文件。请在上方的【本地上传】或【网络 URL 抓取】中载入文件！</p>
      </div>
    );
  }

  const handleSingleRowRecognize = async (item) => {
    setLoadingAiIds(prev => new Set(prev).add(item.id));
    try {
      const source = item.file || item.previewUrl;
      const aiKeyword = await recognizeMediaKeyword(source);
      if (onUpdateItemKeyword) {
        onUpdateItemKeyword(item.id, aiKeyword);
      }
    } catch (err) {
      alert('AI 单图识别失败: ' + err.message);
    } finally {
      setLoadingAiIds(prev => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  };

  const getSeoFilename = (item, index) => {
    const { keyword, namingRule } = settings;
    const ext = item.resultExt || (item.isVideo ? '.mp4' : '.webp');
    const seq = (index + 1).toString().padStart(2, '0');
    
    // 优先级 1: 该行有单独识别或修改的专属关键词 (customKeyword)
    if (item.customKeyword && item.customKeyword.trim()) {
      const cleanCustom = item.customKeyword.trim().replace(/[\s\/\:\*\?\"\<\>\|]+/g, '-');
      return `${cleanCustom}${ext}`;
    }

    // 优先级 2: 全局关键词
    if (keyword && keyword.trim()) {
      const cleanKeyword = keyword.trim().replace(/[\s\/\:\*\?\"\<\>\|]+/g, '-');
      if (namingRule === 'keyword_original') {
        const baseName = item.name.substring(0, item.name.lastIndexOf('.')) || item.name;
        return `${cleanKeyword}_${baseName}${ext}`;
      }
      return `${cleanKeyword}-${seq}${ext}`;
    }

    // 优先级 3: 自动智能清洗原文件名
    let cleanBase = (item.name.substring(0, item.name.lastIndexOf('.')) || item.name)
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '')
      .replace(/metadata_user_[a-z0-9]+/gi, '')
      .replace(/[^a-zA-Z0-9\u4e00-\u9fa5]+/g, '-')
      .replace(/^-+|-+$/g, '');

    if (!cleanBase || cleanBase.length < 2) {
      cleanBase = item.isVideo ? `video-media-${seq}` : `image-media-${seq}`;
    }

    return `${cleanBase}${ext}`;
  };

  const handleDownloadSingle = (item, index) => {
    if (!item.resultUrl) return;
    const a = document.createElement('a');
    a.href = item.resultUrl;
    a.download = getSeoFilename(item, index);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div style={{ marginBottom: '24px' }}>
      
      {/* Desktop Table View */}
      <div className="glass-panel desktop-table-only" style={{ padding: '0', overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
            <thead>
              <tr style={{ background: 'rgba(255,255,255,0.02)', borderBottom: '1px solid var(--color-border)' }}>
                <th style={{ padding: '12px 14px', color: 'var(--color-text-sub)' }}>文件名称与预览</th>
                <th style={{ padding: '12px 14px', color: 'var(--color-text-sub)' }}>原始大小</th>
                <th style={{ padding: '12px 14px', color: 'var(--color-text-sub)' }}>目标格式/结果</th>
                <th style={{ padding: '12px 14px', color: 'var(--color-text-sub)' }}>体积缩减</th>
                <th style={{ padding: '12px 14px', color: 'var(--color-text-sub)' }}>状态</th>
                <th style={{ padding: '12px 14px', color: 'var(--color-text-sub)', textAlign: 'right' }}>快捷操作</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, index) => {
                const targetName = getSeoFilename(item, index);
                return (
                  <tr key={item.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                    {/* Preview + Name */}
                    <td style={{ padding: '10px 14px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div 
                          onClick={() => {
                            if (item.isVideo && onExtractCovers) onExtractCovers(item);
                            else if (!item.isVideo && onCompare && item.status === 'done') onCompare(item);
                          }}
                          style={{
                            width: '40px',
                            height: '40px',
                            borderRadius: '8px',
                            background: 'var(--color-surface-hover)',
                            overflow: 'hidden',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            border: '1px solid var(--color-border)',
                            flexShrink: 0,
                            cursor: item.isVideo || (!item.isVideo && item.status === 'done') ? 'pointer' : 'default'
                          }}
                          title={item.isVideo ? '点击提取视频封面' : (!item.isVideo && item.status === 'done' ? '点击查看原图对比' : '')}
                        >
                          {item.isVector ? (
                            <span style={{ fontSize: '18px' }}>🖼️</span>
                          ) : item.isVideo ? (
                            <span style={{ fontSize: '18px' }}>🎥</span>
                          ) : item.previewUrl ? (
                            <img src={item.previewUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            <span style={{ fontSize: '18px' }}>📄</span>
                          )}
                        </div>
                        <div style={{ maxWidth: '220px', overflow: 'hidden' }}>
                          <div style={{ fontWeight: '600', color: 'var(--color-text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={item.name}>
                            {item.name}
                          </div>
                          <div style={{ fontSize: '11px', color: item.aiStatus === 'analyzing' || loadingAiIds.has(item.id) ? '#d97706' : item.customKeyword ? '#9333ea' : '#2563eb', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={`SEO 导出名: ${targetName}`}>
                            {item.aiStatus === 'analyzing' || loadingAiIds.has(item.id) ? (
                              <span>⏳ AI 识图中...</span>
                            ) : (
                              <span>🏷️ {targetName}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Original Size */}
                    <td style={{ padding: '10px 14px', color: 'var(--color-text-main)', fontWeight: '500' }}>
                      {formatFileSize(item.originalSize)}
                    </td>

                    {/* Compressed Size & Format */}
                    <td style={{ padding: '10px 14px' }}>
                      {item.status === 'done' ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          <span style={{ color: '#10b981', fontWeight: '600' }}>
                            {formatFileSize(item.compressedSize)}
                          </span>
                          <span style={{ fontSize: '10.5px', color: 'var(--color-text-sub)' }}>
                            {item.resultFormat?.toUpperCase() || item.resultExt?.replace(/^\./, '').toUpperCase() || '未知'}
                          </span>
                        </div>
                      ) : (
                        <span style={{ color: 'var(--color-text-muted)' }}>等待处理</span>
                      )}
                    </td>

                    {/* Ratio */}
                    <td style={{ padding: '10px 14px' }}>
                      {item.status === 'done' ? (
                        <span className="badge badge-green">
                          -{item.savedRatio || 0}%
                        </span>
                      ) : (
                        <span style={{ color: 'var(--color-text-muted)' }}>--</span>
                      )}
                    </td>

                    {/* Status */}
                    <td style={{ padding: '10px 14px' }}>
                      {item.status === 'processing' ? (
                        <div style={{ color: '#f59e0b', fontSize: '11.5px', fontWeight: '600' }}>
                          ⏳ {item.progress ? `${item.progress}%` : '处理中...'}
                        </div>
                      ) : item.status === 'done' ? (
                        <div style={{ color: '#10b981', fontSize: '11.5px', fontWeight: '600' }}>
                          ✓ 成功
                        </div>
                      ) : item.status === 'error' ? (
                        <div style={{ color: '#f43f5e', fontSize: '11.5px' }} title={item.errorMessage || ''}>
                          ❌ {item.errorMessage || '失败'}
                        </div>
                      ) : (
                        <div style={{ color: 'var(--color-text-sub)', fontSize: '11.5px' }}>
                          未处理
                        </div>
                      )}
                    </td>

                    {/* Actions */}
                    <td style={{ padding: '10px 14px', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '4px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        
                        {/* 1. AI 识图 */}
                        <button 
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleSingleRowRecognize(item)}
                          disabled={loadingAiIds.has(item.id) || item.aiStatus === 'analyzing'}
                          title="AI 识图提取专属 SEO 关键词"
                          style={{ borderColor: 'rgba(168, 85, 247, 0.4)', color: '#c084fc', padding: '4px 8px', fontSize: '11px' }}
                        >
                          🤖 识图
                        </button>

                        {/* 2. 智能去水印 (图片 & 视频全支持) */}
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => onSendToWatermark && onSendToWatermark(item)}
                          style={{ borderColor: 'rgba(16, 185, 129, 0.4)', color: '#34d399', background: 'rgba(16, 185, 129, 0.08)', padding: '4px 8px', fontSize: '11px' }}
                          title="智能框选去水印、擦除修补或局部模糊遮盖"
                        >
                          🪄 去水印
                        </button>

                        {/* 3. 专属视频工具 或 图片裁剪 */}
                        {item.isVideo ? (
                          <>
                            <button 
                              className="btn btn-secondary btn-sm"
                              onClick={() => onExtractCovers && onExtractCovers(item)}
                              style={{ borderColor: 'rgba(59, 130, 246, 0.4)', color: '#60a5fa', background: 'rgba(59, 130, 246, 0.08)', padding: '4px 8px', fontSize: '11px' }}
                              title="智能提取3张高清视频封面，或手动精准选帧截图"
                            >
                              🖼️ 封面
                            </button>
                            <button 
                              className="btn btn-secondary btn-sm"
                              onClick={() => onSendToSplicer && onSendToSplicer(item)}
                              style={{ borderColor: 'rgba(6, 182, 212, 0.4)', color: '#06b6d4', background: 'rgba(6, 182, 212, 0.08)', padding: '4px 8px', fontSize: '11px' }}
                              title="送入多视频裁切与序列拼接工坊"
                            >
                              🎞️ 拼接
                            </button>
                            <button 
                              className="btn btn-secondary btn-sm"
                              onClick={() => onSendToFxStudio && onSendToFxStudio(item)}
                              style={{ borderColor: 'rgba(168, 85, 247, 0.4)', color: '#c084fc', background: 'rgba(168, 85, 247, 0.08)', padding: '4px 8px', fontSize: '11px' }}
                              title="画中画与智能特效"
                            >
                              ✨ 特效
                            </button>
                            <button 
                              className="btn btn-secondary btn-sm"
                              onClick={() => onSendToCropper && onSendToCropper(item)}
                              style={{ borderColor: 'rgba(99, 102, 241, 0.4)', color: '#818cf8', background: 'rgba(99, 102, 241, 0.08)', padding: '4px 8px', fontSize: '11px' }}
                              title="9:16/1:1 比例空间裁剪工坊"
                            >
                              ✂️ 裁剪
                            </button>
                          </>
                        ) : !item.isVector && (
                          <button 
                            className="btn btn-secondary btn-sm"
                            onClick={() => onCropItem && onCropItem(item)}
                            style={{ borderColor: 'rgba(99, 102, 241, 0.4)', color: '#818cf8', background: 'rgba(99, 102, 241, 0.08)', padding: '4px 8px', fontSize: '11px' }}
                            title="图片比例、九宫格参考线与旋转翻转裁剪"
                          >
                            ✂️ 裁剪
                          </button>
                        )}

                        {/* 单独压缩 / 重新压缩 & 对比 */}
                        {item.status !== 'done' ? (
                          <button 
                            className="btn btn-primary btn-sm"
                            onClick={() => onSingleCompress && onSingleCompress(item)}
                            disabled={item.status === 'processing'}
                            style={{ padding: '4px 8px', fontSize: '11px' }}
                            title="单独压缩此项"
                          >
                            {item.status === 'processing' ? '⏳' : '⚡ 压缩'}
                          </button>
                        ) : (
                          <>
                            <button 
                              className="btn btn-secondary btn-sm"
                              onClick={() => onSingleCompress && onSingleCompress(item)}
                              style={{ borderColor: 'rgba(234, 179, 8, 0.4)', color: '#eab308', background: 'rgba(234, 179, 8, 0.08)', padding: '4px 8px', fontSize: '11px' }}
                              title="按当前新参数重新压缩此项"
                            >
                              🔄 重压
                            </button>
                            <button 
                              className="btn btn-secondary btn-sm"
                              onClick={() => onCompare && onCompare(item)}
                              style={{ borderColor: 'rgba(16, 185, 129, 0.4)', color: '#10b981', padding: '4px 8px', fontSize: '11px' }}
                              title="压缩前后画质对比"
                            >
                              🔍 对比
                            </button>
                            <button 
                              className="btn btn-primary btn-sm"
                              onClick={() => handleDownloadSingle(item, index)}
                              style={{ padding: '4px 8px', fontSize: '11px' }}
                            >
                              💾 下载
                            </button>
                            <button 
                              className="btn btn-outline-primary btn-sm"
                              onClick={() => onPushToWriter({ ...item, name: targetName })}
                              style={{ padding: '4px 8px', fontSize: '11px' }}
                            >
                              🚀 存写作库
                            </button>
                          </>
                        )}

                        <button 
                          className="btn btn-danger btn-sm"
                          onClick={() => onRemoveItem(item.id)}
                          style={{ padding: '4px 6px', fontSize: '11px' }}
                          title="移除此项"
                        >
                          ✕
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Card List View */}
      <div className="mobile-cards-only" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {items.map((item, index) => {
          const targetName = getSeoFilename(item, index);
          return (
            <div 
              key={item.id}
              className="glass-panel"
              style={{
                padding: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                borderRadius: '12px',
                boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
              }}
            >
              {/* Card Header */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div 
                  onClick={() => {
                    if (item.isVideo && onExtractCovers) onExtractCovers(item);
                    else if (!item.isVideo && onCompare && item.status === 'done') onCompare(item);
                  }}
                  style={{
                    width: '44px',
                    height: '44px',
                    borderRadius: '8px',
                    background: 'var(--color-surface-hover)',
                    overflow: 'hidden',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '1px solid var(--color-border)',
                    flexShrink: 0,
                    cursor: item.isVideo || (!item.isVideo && item.status === 'done') ? 'pointer' : 'default'
                  }}
                >
                  {item.isVector ? (
                    <span style={{ fontSize: '20px' }}>🖼️</span>
                  ) : item.isVideo ? (
                    <span style={{ fontSize: '20px' }}>🎥</span>
                  ) : item.previewUrl ? (
                    <img src={item.previewUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <span style={{ fontSize: '20px' }}>📄</span>
                  )}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--color-text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {item.name}
                  </div>
                  <div style={{ fontSize: '11px', color: '#2563eb', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    🏷️ {targetName}
                  </div>
                </div>

                <button 
                  type="button"
                  onClick={() => onRemoveItem(item.id)}
                  style={{
                    background: 'rgba(244,63,94,0.1)',
                    border: '1px solid rgba(244,63,94,0.3)',
                    color: '#f43f5e',
                    borderRadius: '6px',
                    width: '26px',
                    height: '26px',
                    cursor: 'pointer',
                    fontSize: '12px'
                  }}
                >
                  ✕
                </button>
              </div>

              {/* Stats Bar */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', color: 'var(--color-text-sub)', background: 'var(--color-surface-hover)', padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--color-border)' }}>
                <span>原大小: <b style={{ color: 'var(--color-text-main)' }}>{formatFileSize(item.originalSize)}</b></span>
                {item.status === 'done' ? (
                  <>
                    <span>压缩后: <b style={{ color: '#10b981' }}>{formatFileSize(item.compressedSize)}</b></span>
                    <span className="badge badge-green" style={{ fontSize: '10px' }}>-{item.savedRatio || 0}%</span>
                  </>
                ) : (
                  <span style={{ color: item.status === 'processing' ? '#f59e0b' : '#94a3b8' }}>
                    {item.status === 'processing' ? '⏳ 压缩中...' : item.status === 'error' ? `❌ ${item.errorMessage || '处理失败'}` : '待处理'}
                  </span>
                )}
              </div>

              {/* Action Buttons Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(70px, 1fr))', gap: '6px' }}>
                <button 
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleSingleRowRecognize(item)}
                  disabled={loadingAiIds.has(item.id) || item.aiStatus === 'analyzing'}
                  style={{ fontSize: '11px', padding: '6px 4px', justifyContent: 'center' }}
                >
                  🤖 识图
                </button>

                <button 
                  className="btn btn-secondary btn-sm"
                  onClick={() => onSendToWatermark && onSendToWatermark(item)}
                  style={{ fontSize: '11px', padding: '6px 4px', color: '#34d399', borderColor: 'rgba(16,185,129,0.3)', justifyContent: 'center' }}
                >
                  🪄 去水印
                </button>

                {item.isVideo ? (
                  <>
                    <button 
                      className="btn btn-secondary btn-sm"
                      onClick={() => onExtractCovers && onExtractCovers(item)}
                      style={{ fontSize: '11px', padding: '6px 4px', color: '#60a5fa', borderColor: 'rgba(59,130,246,0.3)', background: 'rgba(59,130,246,0.08)', justifyContent: 'center' }}
                      title="智能提取视频封面"
                    >
                      🖼️ 封面
                    </button>
                    <button 
                      className="btn btn-secondary btn-sm"
                      onClick={() => onSendToSplicer && onSendToSplicer(item)}
                      style={{ fontSize: '11px', padding: '6px 4px', color: '#06b6d4', borderColor: 'rgba(6,182,212,0.3)', background: 'rgba(6,182,212,0.08)', justifyContent: 'center' }}
                      title="送入拼接工坊"
                    >
                      🎞️ 拼接
                    </button>
                    <button 
                      className="btn btn-secondary btn-sm"
                      onClick={() => onSendToFxStudio && onSendToFxStudio(item)}
                      style={{ fontSize: '11px', padding: '6px 4px', color: '#c084fc', borderColor: 'rgba(168,85,247,0.3)', justifyContent: 'center' }}
                    >
                      ✨ 特效
                    </button>
                    <button 
                      className="btn btn-secondary btn-sm"
                      onClick={() => onSendToCropper && onSendToCropper(item)}
                      style={{ fontSize: '11px', padding: '6px 4px', color: '#818cf8', borderColor: 'rgba(99,102,241,0.3)', justifyContent: 'center' }}
                    >
                      ✂️ 裁剪
                    </button>
                  </>
                ) : !item.isVector && (
                  <button 
                    className="btn btn-secondary btn-sm"
                    onClick={() => onCropItem && onCropItem(item)}
                    style={{ fontSize: '11px', padding: '6px 4px', color: '#818cf8', borderColor: 'rgba(99,102,241,0.3)', justifyContent: 'center' }}
                  >
                    ✂️ 裁剪
                  </button>
                )}

                {item.status !== 'done' ? (
                  <button 
                    className="btn btn-primary btn-sm"
                    onClick={() => onSingleCompress && onSingleCompress(item)}
                    disabled={item.status === 'processing'}
                    style={{ fontSize: '11px', padding: '6px 4px', justifyContent: 'center' }}
                  >
                    {item.status === 'processing' ? '⏳ 压缩中' : '⚡ 压缩'}
                  </button>
                ) : (
                  <>
                    <button 
                      className="btn btn-secondary btn-sm"
                      onClick={() => onSingleCompress && onSingleCompress(item)}
                      style={{ fontSize: '11px', padding: '6px 4px', color: '#eab308', borderColor: 'rgba(234,179,8,0.3)', justifyContent: 'center' }}
                      title="按新参数重新压缩"
                    >
                      🔄 重压
                    </button>
                    <button 
                      className="btn btn-secondary btn-sm"
                      onClick={() => onCompare && onCompare(item)}
                      style={{ fontSize: '11px', padding: '6px 4px', color: '#10b981', borderColor: 'rgba(16,185,129,0.3)', justifyContent: 'center' }}
                      title="画质对比"
                    >
                      🔍 对比
                    </button>
                    <button 
                      className="btn btn-primary btn-sm"
                      onClick={() => handleDownloadSingle(item, index)}
                      style={{ fontSize: '11px', padding: '6px 4px', justifyContent: 'center' }}
                    >
                      💾 下载
                    </button>
                    <button 
                      className="btn btn-outline-primary btn-sm"
                      onClick={() => onPushToWriter({ ...item, name: targetName })}
                      style={{ fontSize: '11px', padding: '6px 4px', justifyContent: 'center' }}
                    >
                      🚀 存库
                    </button>
                  </>
                )}
              </div>

            </div>
          );
        })}
      </div>

    </div>
  );
}
