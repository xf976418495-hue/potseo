import React, { useRef, useState } from 'react';
import { parseMarkdown } from '../utils/markdownParser';
import { countWords } from '../utils/seoAnalyzer';
import ChatCopilot from './ChatCopilot';
import { callLLM } from '../utils/evaluationService';

export default function Editor({
  article,
  onChangeArticle,
  settings,
  onGenerateArticle,
  isGenerating,
  generationProgress
}) {
  const textareaRef = useRef(null);
  const previewRef = useRef(null);
  
  const [rightPanelTab, setRightPanelTab] = useState('preview'); // 'preview' | 'copilot'
  // Competitor Rewrite States
  const [isRewriteOpen, setIsRewriteOpen] = useState(false);
  const [competitorUrl, setCompetitorUrl] = useState('');
  const [competitorText, setCompetitorText] = useState('');
  const [rewriteProgress, setRewriteProgress] = useState('');
  const [isRewriting, setIsRewriting] = useState(false);
  const [rewriteMode, setRewriteMode] = useState('url'); // 'url' | 'text'

  const handleRewriteCompetitor = async () => {
    if (rewriteMode === 'url' && !competitorUrl.trim()) {
      alert('请输入竞品文章网址。');
      return;
    }
    if (rewriteMode === 'text' && !competitorText.trim()) {
      alert('请粘贴竞品文章正文。');
      return;
    }
    
    setIsRewriting(true);
    setRewriteProgress('正在连接写作引擎...');
    
    try {
      let rawText = '';
      if (rewriteMode === 'url') {
        setRewriteProgress('正在安全抓取竞品网页 HTML 结构...');
        const proxyUrl = `/api/proxy?url=${encodeURIComponent(competitorUrl)}`;
        const res = await fetch(proxyUrl);
        if (!res.ok) {
          throw new Error(`抓取失败: ${res.statusText}`);
        }
        const html = await res.text();
        
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = html;
        const elementsToRemove = tempDiv.querySelectorAll('script, style, header, footer, nav, iframe, noscript');
        elementsToRemove.forEach(el => el.remove());
        rawText = tempDiv.innerText || tempDiv.textContent || html;
        
        if (rawText.length > 15000) {
          rawText = rawText.substring(0, 15000) + '\n...[已截断过长网页]...';
        }
      } else {
        rawText = competitorText;
      }
      
      setRewriteProgress('正在让 AI 阅读并提取该文章 of 结构与亮点...');
      
      const systemPrompt = `You are an elite SEO editor. Your task is to rewrite a competitor's article to make it unique, comprehensive, and highly optimized for our primary keyword.
Requirements:
1. Write in Chinese (简体中文).
2. Natural keyword integration for primary keyword: "${article.keyword}" (target density 1.0% - 2.5%).
3. Naturally weave in secondary keywords: "${article.secondaryKeywords || 'none'}".
4. Output EXACTLY ONE H1 title, multiple H2 headings, and H3 subheadings.
5. Do NOT use generic AI clichés. Make the text highly detailed and actionable.
6. Return only the rewritten article in clean Markdown format. Start directly with the '# Title'. Do not include explanations, notes, or markdown wrappers outside the article.`;

      const prompt = `Here is the competitor's article content:
-----
${rawText}
-----

Please rewrite it into a top-ranking SEO article.`;
      
      const resultText = await callLLM(prompt, settings, systemPrompt, false);
      
      const titleMatch = resultText.match(/^#\s+(.+)$/m);
      const newTitle = titleMatch ? titleMatch[1].trim() : `${article.keyword || '竞品改写'} 深度优化版`;
      
      onChangeArticle({
        ...article,
        title: newTitle,
        content: resultText
      });
      
      alert('🎉 竞品文章一键改写成功！已为您更新编辑器中的正文与标题！');
      setIsRewriteOpen(false);
      setCompetitorUrl('');
      setCompetitorText('');
    } catch (err) {
      alert(`竞品改写失败: ${err.message}`);
    } finally {
      setIsRewriting(false);
      setRewriteProgress('');
    }
  };

  const wordCount = countWords(article.content);
  const charCount = article.content ? article.content.length : 0;
  const readingTime = Math.max(1, Math.ceil(wordCount / 250)); // average reading speed 250 words/min

  const handleFieldChange = (field, value) => {
    onChangeArticle({
      ...article,
      [field]: value
    });
  };

  const handleApplyHeading = (level) => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;
    const selectedText = text.substring(start, end);

    const headingMark = '#'.repeat(level) + ' ';
    const placeholder = selectedText || '小标题文字';
    const insertedText = `\n${headingMark}${placeholder}\n`;

    const newContent = text.substring(0, start) + insertedText + text.substring(end);
    handleFieldChange('content', newContent);

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(
        start + insertedText.length - 1,
        start + insertedText.length - 1
      );
    }, 0);
  };

  const handleInsertLink = () => {
    const url = prompt('请输入链接 URL:', 'https://');
    if (!url) return;
    
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;
    const selectedText = text.substring(start, end);
    const textToShow = selectedText || '链接文字';

    const insertedText = `[${textToShow}](${url})`;
    const newContent = text.substring(0, start) + insertedText + text.substring(end);
    handleFieldChange('content', newContent);
  };

  const handleInsertImage = () => {
    const url = prompt('请输入图片 URL:', 'https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=800&q=80');
    if (!url) return;
    
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;

    const insertedText = `\n![图片描述](${url})\n`;
    const newContent = text.substring(0, start) + insertedText + text.substring(end);
    handleFieldChange('content', newContent);
  };

  const renderedHtml = parseMarkdown(article.content || '');

  return (
    <div className="editor-workspace">
      {/* Meta Input Bar */}
      <div className="editor-meta-fields card-glass">
        <div className="meta-field-row">
          <div className="meta-input-group flex-2">
            <label>文章标题 (H1)</label>
            <input
              type="text"
              placeholder="输入文章标题..."
              value={article.title || ''}
              onChange={(e) => handleFieldChange('title', e.target.value)}
              className="meta-input title-input"
            />
          </div>
          <div className="meta-input-group">
            <label>核心关键词</label>
            <input
              type="text"
              placeholder="核心关键词..."
              value={article.keyword || ''}
              onChange={(e) => handleFieldChange('keyword', e.target.value)}
              className="meta-input keyword-input"
            />
          </div>
          <div className="meta-input-group flex-2">
            <label>次要关键词 (逗号分隔)</label>
            <input
              type="text"
              placeholder="内容优化, 结构化标题..."
              value={article.secondaryKeywords || ''}
              onChange={(e) => handleFieldChange('secondaryKeywords', e.target.value)}
              className="meta-input secondary-input"
            />
          </div>
        </div>
      </div>

      {/* Main Workspace split */}
      <div className="editor-split-view">
        {/* Left Side: Markdown Writing */}
        <div className="editor-write-pane card-glass">
          <div className="editor-toolbar">
            <div className="toolbar-group">
              <button className="tool-btn" onClick={() => handleApplyHeading(2)} title="二级标题 (H2)">H2</button>
              <button className="tool-btn" onClick={() => handleApplyHeading(3)} title="三级标题 (H3)">H3</button>
              <button className="tool-btn" style={{ fontWeight: 'bold' }} onClick={() => handleFieldChange('content', article.content + ' **加粗文字**')} title="加粗">B</button>
              <button className="tool-btn" style={{ fontStyle: 'italic' }} onClick={() => handleFieldChange('content', article.content + ' *斜体文字*')} title="斜体">I</button>
              <button className="tool-btn" onClick={handleInsertLink} title="插入超链接">🔗 链接</button>
              <button className="tool-btn" onClick={handleInsertImage} title="插入图片">🖼️ 图片</button>
            </div>
            <div className="toolbar-actions" style={{ display: 'flex', gap: '8px' }}>
              <button
                className="tool-btn"
                onClick={() => setIsRewriteOpen(true)}
                title="抓取或粘贴竞品网页一键生成改写"
                style={{ background: 'linear-gradient(135deg, #a855f7 0%, #6366f1 100%)', color: 'white', border: 'none', fontWeight: 'bold', padding: '0 12px', borderRadius: '4px', height: '28px', fontSize: '11px', cursor: 'pointer' }}
              >
                🔗 竞品一键改写
              </button>
              <button 
                className="ai-write-btn" 
                onClick={onGenerateArticle}
                disabled={isGenerating || !article.keyword}
                title="调用 AI 从核心词和次要词一键撰写整篇深度文章"
              >
                {isGenerating ? '🤖 AI 正在写作中...' : '🤖 一键智能生成文章'}
              </button>
            </div>
          </div>

          {isGenerating ? (
            <div className="ai-generation-overlay">
              <div className="spinner"></div>
              <h4>AI 全自动 SEO 撰写中</h4>
              <p>{generationProgress || '大模型正在深度构建文章结构...'}</p>
            </div>
          ) : (
            <textarea
              ref={textareaRef}
              className="markdown-textarea"
              value={article.content || ''}
              onChange={(e) => handleFieldChange('content', e.target.value)}
              placeholder="# 输入大标题&#10;&#10;使用 Markdown 格式在此处编写您的文章内容..."
            />
          )}

          <div className="editor-word-count-footer">
            <span>字数: <strong className="text-blue">{wordCount}</strong> 字</span>
            <span>字符数: <strong>{charCount}</strong></span>
            <span>预计阅读时间: <strong>{readingTime}</strong> 分钟</span>
          </div>
        </div>

        {/* Right Side: Preview & Chat Copilot */}
        <div className="editor-preview-pane card-glass">
          <div className="preview-tabs-header">
            <button 
              className={`preview-tab-btn ${rightPanelTab === 'preview' ? 'active' : ''}`}
              onClick={() => setRightPanelTab('preview')}
            >
              👁️ 网页实时预览
            </button>
            <button 
              className={`preview-tab-btn ${rightPanelTab === 'copilot' ? 'active' : ''}`}
              onClick={() => setRightPanelTab('copilot')}
            >
              🤖 AI 写作协作者
            </button>
          </div>

          <div className="preview-pane-content">
            {rightPanelTab === 'preview' ? (
              <div 
                ref={previewRef}
                className="html-preview-body markdown-body"
                dangerouslySetInnerHTML={{ __html: renderedHtml || '<p class="empty-preview">文章为空，预览区域暂无内容...</p>' }}
              />
            ) : (
              <ChatCopilot 
                article={article}
                settings={settings}
                onUpdateArticle={onChangeArticle}
              />
            )}
          </div>
        </div>
      </div>
      {/* Competitor Rewrite Modal */}
      {isRewriteOpen && (
        <div className="modal-overlay" style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.75)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 2000
        }} onClick={() => !isRewriting && setIsRewriteOpen(false)}>
          <div className="modal-content" style={{
            background: 'var(--color-bg-sidebar, #12131a)',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            borderRadius: '12px',
            padding: '24px',
            maxWidth: '600px',
            width: '90%',
            color: '#ffffff',
            boxShadow: '0 20px 40px rgba(0,0,0,0.5)',
            textAlign: 'left'
          }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header" style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '16px',
              borderBottom: '1px solid rgba(255,255,255,0.08)',
              paddingBottom: '12px'
            }}>
              <h2 style={{ fontSize: '18px', fontWeight: '700', color: '#ffffff', margin: 0 }}>🔗 竞品网页一键改写 (AI 重构)</h2>
              <button style={{
                background: 'none',
                border: 'none',
                color: 'var(--color-text-muted, #9ca3af)',
                fontSize: '24px',
                cursor: 'pointer',
                outline: 'none'
              }} onClick={() => !isRewriting && setIsRewriteOpen(false)}>&times;</button>
            </div>
            
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <p style={{ fontSize: '12.5px', color: 'var(--color-text-secondary, #9ca3af)', margin: 0, lineHeight: '1.5' }}>
                输入竞品的文章网址，系统将自动通过后端网关代理抓取内容，或者您可以直接粘贴竞品文章内容。大模型会自动重构，为您撰写一篇原创度高、格式完美且自然植入核心词的 SEO 篇章。
              </p>

              <div style={{
                display: 'flex',
                gap: '8px',
                background: 'rgba(0,0,0,0.2)',
                padding: '4px',
                borderRadius: '8px',
                border: '1px solid rgba(255,255,255,0.08)'
              }}>
                <button style={{
                  flex: 1,
                  padding: '6px',
                  borderRadius: '6px',
                  border: 'none',
                  fontSize: '12px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  background: rewriteMode === 'url' ? 'var(--color-primary, #6366f1)' : 'transparent',
                  color: rewriteMode === 'url' ? '#ffffff' : '#9ca3af'
                }} onClick={() => setRewriteMode('url')}>抓取竞品 URL</button>
                <button style={{
                  flex: 1,
                  padding: '6px',
                  borderRadius: '6px',
                  border: 'none',
                  fontSize: '12px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  background: rewriteMode === 'text' ? 'var(--color-primary, #6366f1)' : 'transparent',
                  color: rewriteMode === 'text' ? '#ffffff' : '#9ca3af'
                }} onClick={() => setRewriteMode('text')}>粘贴竞品文本</button>
              </div>

              {rewriteMode === 'url' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <label style={{ fontSize: '12px', fontWeight: '700', color: '#9ca3af' }}>竞品文章网址 URL</label>
                  <input
                    type="text"
                    placeholder="https://example.com/competitor-article"
                    value={competitorUrl}
                    onChange={(e) => setCompetitorUrl(e.target.value)}
                    disabled={isRewriting}
                    style={{
                      background: 'rgba(0,0,0,0.3)',
                      border: '1px solid rgba(255,255,255,0.08)',
                      borderRadius: '8px',
                      padding: '10px',
                      color: '#ffffff',
                      outline: 'none',
                      fontSize: '13.5px'
                    }}
                  />
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <label style={{ fontSize: '12px', fontWeight: '700', color: '#9ca3af' }}>粘贴竞品正文内容</label>
                  <textarea
                    placeholder="在此粘贴竞品文章的正文部分..."
                    value={competitorText}
                    onChange={(e) => setCompetitorText(e.target.value)}
                    disabled={isRewriting}
                    rows={6}
                    style={{
                      background: 'rgba(0,0,0,0.3)',
                      border: '1px solid rgba(255,255,255,0.08)',
                      borderRadius: '8px',
                      padding: '10px',
                      color: '#ffffff',
                      outline: 'none',
                      fontSize: '13px',
                      fontFamily: 'inherit',
                      resize: 'vertical'
                    }}
                  />
                </div>
              )}

              {isRewriting && (
                <div style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '12px',
                  background: 'rgba(99, 102, 241, 0.05)',
                  border: '1px solid rgba(99, 102, 241, 0.15)',
                  padding: '16px',
                  borderRadius: '8px'
                }}>
                  <div className="spinner-mini" style={{ width: '20px', height: '20px' }}></div>
                  <p style={{ fontSize: '13px', color: '#818cf8', fontWeight: '600', margin: 0 }}>{rewriteProgress}</p>
                </div>
              )}
            </div>

            <div className="modal-footer" style={{
              marginTop: '20px',
              borderTop: '1px solid rgba(255,255,255,0.08)',
              paddingTop: '16px',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '12px'
            }}>
              <button style={{
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(255,255,255,0.08)',
                color: '#ffffff',
                padding: '8px 16px',
                borderRadius: '8px',
                fontSize: '13px',
                fontWeight: '600',
                cursor: 'pointer'
              }} onClick={() => !isRewriting && setIsRewriteOpen(false)} disabled={isRewriting}>取消</button>
              <button style={{
                background: 'linear-gradient(135deg, #6366f1 0%, #a855f7 100%)',
                border: 'none',
                color: '#ffffff',
                padding: '8px 16px',
                borderRadius: '8px',
                fontSize: '13px',
                fontWeight: '600',
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(99, 102, 241, 0.2)'
              }} onClick={handleRewriteCompetitor} disabled={isRewriting}>🚀 立即开始重构改写</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
