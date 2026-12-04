import React, { useState } from 'react';

export default function PromptResultCard({ item, onDelete, onRetry, onReanalyzeFrames }) {
  const [copiedSection, setCopiedSection] = useState(null);
  const [isFrameEditorOpen, setIsFrameEditorOpen] = useState(false);
  const [selectedFrameIndexes, setSelectedFrameIndexes] = useState([]);
  const [activeTab] = useState('full');
  const selectionLimit = item.automaticFrameLimit || 20;

  const getSuggestedFrameIndexes = () => {
    const frames = item.frameDataUrls || [];
    return item.automaticFrameIndexes?.length
      ? item.automaticFrameIndexes
      : frames.map((_, index) => index).slice(0, selectionLimit);
  };

  const openFrameEditor = () => {
    setSelectedFrameIndexes(item.selectedFrameIndexes?.length
      ? item.selectedFrameIndexes
      : getSuggestedFrameIndexes());
    setIsFrameEditorOpen(true);
  };

  const toggleFrame = (index) => {
    setSelectedFrameIndexes(current => {
      if (current.includes(index)) return current.filter(value => value !== index);
      if (current.length >= selectionLimit) return current;
      return [...current, index].sort((a, b) => a - b);
    });
  };

  const reanalyzeSelectedFrames = () => {
    if (selectedFrameIndexes.length === 0) return;
    setIsFrameEditorOpen(false);
    onReanalyzeFrames(item.id, selectedFrameIndexes);
  };

  const copyWithSelectionFallback = (text) => {
    const textArea = document.createElement('textarea');
    const activeElement = document.activeElement;
    const selection = document.getSelection();
    const selectedRange = selection?.rangeCount ? selection.getRangeAt(0) : null;

    textArea.value = text;
    textArea.setAttribute('readonly', '');
    textArea.setAttribute('aria-hidden', 'true');
    Object.assign(textArea.style, {
      position: 'fixed',
      top: '0',
      left: '-9999px',
      opacity: '0',
      pointerEvents: 'none'
    });

    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    textArea.setSelectionRange(0, textArea.value.length);

    let copied = false;
    try {
      copied = document.execCommand('copy');
    } finally {
      textArea.remove();
      activeElement?.focus?.();
      if (selectedRange && selection) {
        selection.removeAllRanges();
        selection.addRange(selectedRange);
      }
    }

    if (!copied) throw new Error('浏览器拒绝了复制操作');
  };

  const copyToClipboard = async (text, sectionName) => {
    if (!text) return;

    try {
      if (window.isSecureContext && navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          copyWithSelectionFallback(text);
        }
      } else {
        copyWithSelectionFallback(text);
      }

      setCopiedSection(sectionName);
      setTimeout(() => setCopiedSection(null), 2000);
      window.alert('复制成功！内容已写入剪贴板。');
    } catch (error) {
      console.error('复制失败:', error);
      window.alert(`复制失败：${error?.message || '请允许浏览器访问剪贴板后重试。'}`);
    }
  };

  const copyFullReport = () => {
    if (!item.result) return;
    const r = item.result;
    const sugZhText = r.enhancementSuggestionsZh ? r.enhancementSuggestionsZh.map((s, i) => `${i + 1}. ${s}`).join('\n') : '';
    const sugEnText = r.enhancementSuggestionsEn ? r.enhancementSuggestionsEn.map((s, i) => `${i + 1}. ${s}`).join('\n') : '';

    const fullText = `=== AI 完整生成提示词报告 ===
文件名称: ${item.filename}
目标适配引擎: ${r.targetEngineName || r.modelUsed}
反推算力来源: ${r.modelUsed}

【📜 完整生成提示词】:
• English: ${r.fullDeconstructionEn || r.positivePromptEn}
• 中文: ${r.fullDeconstructionZh || r.positivePromptZh}

【✅ 关键内容核对（中文）】:
${(r.keyElementsZh || []).map(element => `• ${element}`).join('\n')}

【✅ Key Content Checklist (English)】:
${(r.keyElementsEn || []).map(element => `• ${element}`).join('\n')}

【💡 提示词扩展与优化建议 (中文语境)】:
${sugZhText}

【💡 Enhancement & Refinement Suggestions (English)】:
${sugEnText}

【🚫 推荐负面提示词 (Negative Prompt)】:
${r.negativePrompt}
`;
    copyToClipboard(fullText, 'full');
  };

  const sugZhList = item.result?.enhancementSuggestionsZh || item.result?.enhancementSuggestions || [];
  const sugEnList = item.result?.enhancementSuggestionsEn || item.result?.enhancementSuggestions || [];

  const r = item.result || {};
  const storyboardList = [];
  const frameEvidenceList = [];

  return (
    <div className="glass-panel glass-panel-hover result-card">
      {/* Left Column: Media Preview & Actions */}
      <div>
        <div className="media-preview-box">
          <span className="media-type-tag">
            {item.type === 'video'
              ? `🎬 视频关键帧组${item.scannedFramesCount ? ` · 扫描 ${item.scannedFramesCount} 帧` : ''}${item.duplicateFramesRemoved ? ` · 去重 ${item.duplicateFramesRemoved} 帧` : ''}${item.framesCount > item.selectedFramesCount ? ` · 超限压缩 ${item.framesCount - item.selectedFramesCount} 帧` : ''}${item.selectedFramesCount ? ` · AI 读取 ${item.selectedFramesCount} 帧` : ''}`
              : '🖼️ 图片画面'}
          </span>
          {item.previewUrl ? (
            <img src={item.previewUrl} alt={item.filename} className="media-preview-img" />
          ) : (
            <div style={{ color: 'var(--color-text-sub)', fontSize: '13px' }}>画面生成中...</div>
          )}
        </div>

        <div style={{ marginTop: '12px', fontSize: '12.5px', color: 'var(--color-text-sub)' }}>
          <div style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={item.filename}>
            📁 {item.filename}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '6px', alignItems: 'center' }}>
            <span>适配引擎:</span>
            <span style={{ fontWeight: 800, color: 'var(--color-primary)', fontSize: '12px' }}>
              {item.result?.targetEngineName || (item.type === 'video' ? 'Wan 3.0 / Seedance' : 'GPT Image / MJ')}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px', alignItems: 'center' }}>
            <span>状态:</span>
            {item.status === 'pending' && <span className="status-badge loading"><span className="spinner"></span> 排队中...</span>}
            {item.status === 'processing' && <span className="status-badge loading"><span className="spinner"></span> {item.phase === 'extracting' ? '正在抽帧...' : '正在解构...'}</span>}
            {item.status === 'review' && <span className="status-badge" style={{ color: '#fbbf24' }}>◉ 待筛选帧</span>}
            {item.status === 'success' && <span className="status-badge success">✓ 完整提示词已生成</span>}
            {item.status === 'error' && <span className="status-badge error">✕ 失败</span>}
          </div>
        </div>

        {/* Buttons */}
        <div style={{ display: 'flex', gap: '8px', marginTop: '14px', flexWrap: 'wrap' }}>
          {item.status === 'success' && (
            <button 
              type="button" 
              className="btn-primary" 
              style={{ flex: 1, padding: '8px 12px', fontSize: '12px' }}
              onClick={copyFullReport}
            >
              {copiedSection === 'full' ? '✓ 完整提示词报告已复制' : '📋 复制完整报告'}
            </button>
          )}
          {item.status === 'error' && (
            <button 
              type="button" 
              className="btn-secondary" 
              style={{ flex: 1, padding: '8px 12px', fontSize: '12px' }}
              onClick={() => onRetry(item.id)}
            >
              🔄 重新提取
            </button>
          )}
          {item.type === 'video' && ['review', 'success'].includes(item.status) && item.frameDataUrls?.length > 0 && (
            <button
              type="button"
              className={item.status === 'review' ? 'btn-primary' : 'btn-secondary'}
              style={{ flex: 1, padding: '8px 12px', fontSize: '12px' }}
              onClick={openFrameEditor}
            >
              {item.status === 'review' ? '🎞️ 筛选关键帧并开始分析' : '🎞️ 调整关键帧'}
            </button>
          )}
          <button 
            type="button" 
            className="btn-secondary btn-icon-only"
            title="移除卡片"
            onClick={() => onDelete(item.id)}
          >
            🗑️
          </button>
        </div>
      </div>

      {/* Right Column: Breakdown Content */}
      <div className="result-content-body">
        {item.status === 'error' && (
          <div style={{ background: 'rgba(244, 63, 94, 0.15)', border: '1px solid rgba(244, 63, 94, 0.3)', padding: '16px', borderRadius: '12px', color: '#fb7185', fontSize: '13px' }}>
            ⚠️ 反推过程遇到异常：{item.errorMessage || '请检查网络连接或全局 API Key 设置'}
          </div>
        )}

        {item.status === 'processing' && (
          <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--color-text-sub)' }}>
            <div className="spinner" style={{ width: '28px', height: '28px', margin: '0 auto 16px', borderWidth: '3px' }}></div>
            <p style={{ fontWeight: 600, fontSize: '14px' }}>AI 正在针对 {item.result?.targetEngineName || '目标引擎'} 生成一份完整视觉提示词...</p>
          </div>
        )}

        {item.status === 'review' && (
          <div style={{ padding: '36px 20px', textAlign: 'center', border: '1px dashed var(--color-border)', borderRadius: '14px', color: 'var(--color-text-sub)' }}>
            <div style={{ fontSize: '28px', marginBottom: '10px' }}>🎞️</div>
            <p style={{ margin: 0, fontWeight: 700, color: 'var(--color-text-main)' }}>已提取 {item.framesCount} 个动态关键帧，尚未调用 AI</p>
            <p style={{ margin: '8px 0 0', fontSize: '12.5px' }}>请先筛选需要的画面，再开始生成提示词，可显著减少等待时间和 API 消耗。</p>
          </div>
        )}

        {item.status === 'success' && item.result && (
          <>
            <div className="prompt-tab-bar" style={{ marginBottom: '14px', borderBottom: '1.5px solid var(--color-border)', paddingBottom: '8px', fontWeight: 800, color: 'var(--color-primary)' }}>
              📜 完整生成提示词（单一结果）
            </div>

            {/* Tab 1: Core Prompt */}
            {activeTab === 'core' && (
              <div className="result-section-box">
                <div className="section-header">
                  <span className="section-title">
                    🎯 高密度核心生成提示词 (Core Generation Prompt)
                  </span>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button 
                      type="button" 
                      className="copy-btn-mini"
                      onClick={() => copyToClipboard(r.corePromptEn || r.positivePromptEn, 'core_en')}
                    >
                      {copiedSection === 'core_en' ? '✓ 已复制英文' : '📋 复制英文 Prompt'}
                    </button>
                    <button 
                      type="button" 
                      className="copy-btn-mini"
                      onClick={() => copyToClipboard(r.corePromptZh || r.positivePromptZh, 'core_zh')}
                    >
                      {copiedSection === 'core_zh' ? '✓ 已复制中文' : '📋 复制中文 Prompt'}
                    </button>
                  </div>
                </div>

                <div className="prompt-text-code" style={{ marginBottom: '10px' }}>
                  {r.corePromptEn || r.positivePromptEn}
                </div>

                <div className="prompt-text-content" style={{ fontSize: '12.5px', color: 'var(--color-text-sub)' }}>
                  🇨🇳 画面核心：{r.corePromptZh || r.positivePromptZh}
                </div>
              </div>
            )}

            {/* Tab 2: Storyboard Shots */}
            {activeTab === 'storyboard' && (
              <div className="result-section-box">
                <div className="section-header">
                  <span className="section-title">
                    🎞️ 时间轴分镜剧本 (Shot-by-Shot Storyboard)
                  </span>
                  <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                    适合可灵 / Wan 3.0 / Sora 分段提词生成
                  </div>
                </div>

                {frameEvidenceList.length > 0 && (
                  <details style={{ margin: '8px 0 12px', padding: '10px 12px', borderRadius: '10px', background: 'var(--color-surface-card)', border: '1px solid var(--color-border)' }}>
                    <summary style={{ cursor: 'pointer', fontSize: '12.5px', fontWeight: 800, color: 'var(--color-primary)' }}>
                      🔎 查看逐帧事实依据（{frameEvidenceList.length} 帧）
                    </summary>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '10px' }}>
                      {frameEvidenceList.map((evidence, index) => (
                        <div key={`${evidence.frameLabel}_${index}`} style={{ padding: '8px 10px', borderLeft: '3px solid var(--color-primary)', background: 'rgba(0,0,0,.12)', borderRadius: '6px' }}>
                          <div style={{ fontSize: '11.5px', fontWeight: 800 }}>
                            {evidence.frameLabel} · {evidence.timestamp || '时间未知'} · 可信度 {evidence.confidence || 'medium'}
                          </div>
                          <div style={{ marginTop: '4px', fontSize: '12px', color: 'var(--color-text-main)' }}>
                            {evidence.action || '未识别到明确动作'}{evidence.physicalInteraction ? `；身体互动：${evidence.physicalInteraction}` : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  </details>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '8px' }}>
                  {storyboardList.map((shot, idx) => (
                    <div 
                      key={idx} 
                      style={{
                        padding: '12px', borderRadius: '10px', background: 'var(--color-surface-card)',
                        border: '1px solid var(--color-border)'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontWeight: 800, fontSize: '13px', color: 'var(--color-primary)' }}>
                            {shot.title || `镜头 ${shot.shotIndex || idx + 1}`}
                          </span>
                          <span style={{ fontSize: '10px', padding: '2px 6px', borderRadius: '4px', background: 'rgba(59, 130, 246, 0.15)', color: '#60a5fa' }}>
                            ⏱️ {shot.timecode || `${idx * 3}-${(idx + 1) * 3}s`}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="copy-btn-mini"
                          onClick={() => copyToClipboard(shot.promptEn, `shot_${idx}`)}
                        >
                          {copiedSection === `shot_${idx}` ? '✓ 镜头已复制' : '📋 复制该镜头 Prompt'}
                        </button>
                      </div>

                      <div className="prompt-text-code" style={{ fontSize: '12px', padding: '8px', background: 'rgba(0, 0, 0, 0.2)', marginBottom: '6px' }}>
                        {shot.promptEn}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--color-text-sub)' }}>
                        🇨🇳 {shot.promptZh}
                      </div>
                      {(shot.sourceFrames?.length > 0 || shot.evidenceTimestamps?.length > 0) && (
                        <div style={{ marginTop: '7px', fontSize: '11px', color: 'var(--color-primary)', fontWeight: 700 }}>
                          证据：{shot.sourceFrames?.join('、') || '来源帧未标注'}{shot.evidenceTimestamps?.length ? ` · ${shot.evidenceTimestamps.join('、')}` : ''}
                        </div>
                      )}
                      {shot.actionProgression && (
                        <div style={{ marginTop: '5px', fontSize: '11.5px', color: 'var(--color-text-main)' }}>
                          动作进程：{shot.actionProgression}
                        </div>
                      )}
                      {shot.cameraAndTransition && (
                        <div style={{ marginTop: '4px', fontSize: '11.5px', color: 'var(--color-text-sub)' }}>
                          镜头衔接：{shot.cameraAndTransition}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tab 3: Full Deconstruction */}
            {activeTab === 'full' && (
              <div className="result-section-box">
                <div className="section-header">
                  <span className="section-title">
                    📜 完整生成提示词 (Complete Generation Prompt)
                  </span>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button 
                      type="button" 
                      className="copy-btn-mini"
                      onClick={() => copyToClipboard(r.fullDeconstructionEn || r.positivePromptEn, 'full_en')}
                    >
                      {copiedSection === 'full_en' ? '✓ 已复制英文' : '📋 复制英文 Prompt'}
                    </button>
                    <button 
                      type="button" 
                      className="copy-btn-mini"
                      onClick={() => copyToClipboard(r.fullDeconstructionZh || r.positivePromptZh, 'full_zh')}
                    >
                      {copiedSection === 'full_zh' ? '✓ 已复制中文' : '📋 复制中文 Prompt'}
                    </button>
                  </div>
                </div>

                <div className="prompt-text-code" style={{ marginBottom: '10px' }}>
                  {r.fullDeconstructionEn || r.positivePromptEn}
                </div>

                <div className="prompt-text-content" style={{ fontSize: '12.5px', color: 'var(--color-text-sub)' }}>
                  🇨🇳 完整提示词：{r.fullDeconstructionZh || r.positivePromptZh}
                </div>
              </div>
            )}

            {(r.keyElementsZh?.length > 0 || r.keyElementsEn?.length > 0) && (
              <div className="result-section-box">
                <div className="section-header">
                  <span className="section-title">✅ 关键内容核对 / Key Content Checklist</span>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {r.keyElementsZh?.length > 0 && (
                      <button
                        type="button"
                        className="copy-btn-mini"
                        onClick={() => copyToClipboard(r.keyElementsZh.join('\n'), 'key_elements_zh')}
                      >
                        {copiedSection === 'key_elements_zh' ? '✓ 已复制中文' : '📋 复制中文核对'}
                      </button>
                    )}
                    {r.keyElementsEn?.length > 0 && (
                      <button
                        type="button"
                        className="copy-btn-mini"
                        onClick={() => copyToClipboard(r.keyElementsEn.join('\n'), 'key_elements_en')}
                      >
                        {copiedSection === 'key_elements_en' ? '✓ English copied' : '📋 Copy English'}
                      </button>
                    )}
                  </div>
                </div>
                {r.keyElementsZh?.length > 0 && (
                  <div>
                    <div style={{ marginBottom: '7px', fontSize: '12px', fontWeight: 800, color: 'var(--color-primary)' }}>🇨🇳 中文关键内容</div>
                    <ul style={{ margin: 0, paddingLeft: '20px', color: 'var(--color-text-main)', fontSize: '12.5px' }}>
                      {r.keyElementsZh.map((element, index) => (
                        <li key={`zh_${index}`} style={{ marginBottom: '5px' }}>{element}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {r.keyElementsEn?.length > 0 && (
                  <div style={{ marginTop: r.keyElementsZh?.length ? '14px' : 0, paddingTop: r.keyElementsZh?.length ? '14px' : 0, borderTop: r.keyElementsZh?.length ? '1px dashed var(--color-border)' : 'none' }}>
                    <div style={{ marginBottom: '7px', fontSize: '12px', fontWeight: 800, color: 'var(--color-primary)' }}>🇺🇸 English Key Elements</div>
                    <ul style={{ margin: 0, paddingLeft: '20px', color: 'var(--color-text-main)', fontSize: '12.5px' }}>
                      {r.keyElementsEn.map((element, index) => (
                        <li key={`en_${index}`} style={{ marginBottom: '5px' }}>{element}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* Section 2: Bilingual Enhancement Suggestions */}
            <div className="result-section-box">
              <div className="section-header">
                <span className="section-title">
                  💡 提示词扩展与优化建议 (中英双语版)
                </span>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button 
                    type="button" 
                    className="copy-btn-mini"
                    onClick={() => copyToClipboard(sugEnList.join('\n'), 'sug_en')}
                  >
                    {copiedSection === 'sug_en' ? '✓ 已复制英文' : '📋 复制英文建议'}
                  </button>
                  <button 
                    type="button" 
                    className="copy-btn-mini"
                    onClick={() => copyToClipboard(sugZhList.join('\n'), 'sug_zh')}
                  >
                    {copiedSection === 'sug_zh' ? '✓ 已复制中文' : '📋 复制中文建议'}
                  </button>
                </div>
              </div>

              {/* Chinese Suggestions */}
              <div style={{ marginBottom: '10px' }}>
                <div style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--color-primary)', marginBottom: '4px' }}>🇨🇳 中文解析与方向推介：</div>
                <ul style={{ listStyle: 'none', paddingLeft: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {sugZhList.map((s, idx) => (
                    <li key={idx} style={{ fontSize: '13px', color: 'var(--color-text-main)', display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                      <span style={{ color: 'var(--color-primary)', fontWeight: 'bold' }}>•</span>
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* English Suggestions */}
              <div style={{ paddingTop: '8px', borderTop: '1px dashed var(--color-border)' }}>
                <div style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--color-accent)', marginBottom: '4px' }}>🇺🇸 English Instructions for Prompt Injection:</div>
                <ul style={{ listStyle: 'none', paddingLeft: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {sugEnList.map((s, idx) => (
                    <li key={idx} style={{ fontSize: '12.5px', color: 'var(--color-text-sub)', fontFamily: 'monospace', display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                      <span style={{ color: 'var(--color-accent)', fontWeight: 'bold' }}>›</span>
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Section 3: Negative Prompt */}
            <div className="result-section-box">
              <div className="section-header">
                <span className="section-title" style={{ color: '#fb7185' }}>
                  🚫 推荐负面提示词 (Negative Prompt)
                </span>
                <button 
                  type="button" 
                  className="copy-btn-mini"
                  onClick={() => copyToClipboard(item.result.negativePrompt, 'negative')}
                >
                  {copiedSection === 'negative' ? '✓ 已复制负面词' : '📋 复制负面词'}
                </button>
              </div>

              <div className="prompt-text-code" style={{ borderColor: 'rgba(244, 63, 94, 0.3)', color: '#fda4af', fontSize: '12px' }}>
                {item.result.negativePrompt}
              </div>
            </div>
          </>
        )}
      </div>

      {isFrameEditorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setIsFrameEditorOpen(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 100000, padding: '32px',
            background: 'rgba(0, 0, 0, 0.78)', display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}
        >
          <div
            className="glass-panel"
            onClick={(event) => event.stopPropagation()}
            style={{ width: 'min(1100px, 96vw)', maxHeight: '90vh', overflow: 'auto', padding: '20px' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '17px' }}>调整视频关键帧</h3>
                <p style={{ margin: '5px 0 0', color: 'var(--color-text-sub)', fontSize: '12px' }}>
                  点击画面取消或恢复选择；AI 将按时间顺序读取选中的高清帧。
                </p>
              </div>
              <button type="button" className="btn-secondary" onClick={() => setIsFrameEditorOpen(false)}>关闭</button>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
              <button type="button" className="btn-secondary" onClick={() => setSelectedFrameIndexes(getSuggestedFrameIndexes())}>恢复自动去重选择</button>
              <button type="button" className="btn-secondary" onClick={() => setSelectedFrameIndexes(item.frameDataUrls.map((_, index) => index).slice(0, selectionLimit))}>选满上限</button>
              <button type="button" className="btn-secondary" onClick={() => setSelectedFrameIndexes([])}>清空</button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '10px' }}>
              {item.frameDataUrls.map((frameUrl, index) => {
                const selected = selectedFrameIndexes.includes(index);
                return (
                  <button
                    type="button"
                    key={index}
                    onClick={() => toggleFrame(index)}
                    style={{
                      position: 'relative', padding: 0, overflow: 'hidden', borderRadius: '10px', cursor: 'pointer',
                      border: selected ? '3px solid var(--color-primary)' : '3px solid transparent',
                      background: '#000', opacity: selected ? 1 : 0.38
                    }}
                  >
                    <img src={frameUrl} alt={`关键帧 ${index + 1}`} style={{ width: '100%', display: 'block', aspectRatio: '16 / 10', objectFit: 'cover' }} />
                    <span style={{ position: 'absolute', left: '6px', bottom: '6px', padding: '3px 6px', borderRadius: '6px', background: 'rgba(0,0,0,.72)', color: '#fff', fontSize: '11px' }}>
                      {selected ? '✓ ' : ''}{item.frameTimestamps?.[index] ?? index + 1}s
                    </span>
                  </button>
                );
              })}
            </div>

            <div style={{ position: 'sticky', bottom: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginTop: '18px', padding: '12px', borderRadius: '12px', background: 'var(--color-surface-card)' }}>
              <span style={{ fontSize: '13px', fontWeight: 700 }}>已选择 {selectedFrameIndexes.length} / 上限 {selectionLimit} 帧（去重后共 {item.frameDataUrls.length} 帧）</span>
              <button type="button" className="btn-primary" disabled={selectedFrameIndexes.length === 0} onClick={reanalyzeSelectedFrames}>
                用所选帧重新分析
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
