import React, { useRef, useEffect, useState, useMemo } from 'react';
import { parseMarkdown, convertHtmlToMarkdown } from '../utils/markdownParser';
import { countWords } from '../utils/seoAnalyzer';
import { callLLM } from '../utils/evaluationService';
import ChatCopilot from './ChatCopilot';

function Editor({
  article,
  onChangeArticle,
  settings,
  onOpenTranslate,
  onRestructure,
  isRestructuring,
  onExtractKeywords,
  saveStatus = 'saved',
  defaultRightTab = 'preview',
  onSendToHealthCheck
}) {
  const textareaRef = useRef(null);
  const previewRef = useRef(null);
  const editorRef = useRef(null);
  const fileInputRef = useRef(null);
  
  const activePane = useRef(null); // 'editor' or 'preview'

  const [editMode, setEditMode] = useState('wysiwyg'); // 'wysiwyg' or 'markdown'
  const [rightPanelTab, setRightPanelTab] = useState(defaultRightTab || 'preview'); // 'preview' | 'copilot'
  const [mediaTypeToInsert, setMediaTypeToInsert] = useState(null); // 'image' or 'video'
  const [isExtracting, setIsExtracting] = useState(false);

  useEffect(() => {
    if (defaultRightTab) {
      setRightPanelTab(defaultRightTab);
    }
  }, [defaultRightTab]);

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
      
      setRewriteProgress('正在让 AI 阅读并提取该文章的结构与亮点...');
      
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

  // Sync content to WYSIWYG editor on article change OR editMode switch
  useEffect(() => {
    if (editMode === 'wysiwyg' && editorRef.current) {
      const targetHtml = parseMarkdown(article.content || '');
      editorRef.current.innerHTML = targetHtml;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [article.id, editMode]);

  // Sync content if modified externally (e.g. AI restructure/translation) when user is not focused
  useEffect(() => {
    if (editMode === 'wysiwyg' && editorRef.current) {
      const targetHtml = parseMarkdown(article.content || '');
      if (document.activeElement !== editorRef.current) {
        editorRef.current.innerHTML = targetHtml;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [article.content]);

  // Sync scroll from WYSIWYG editor to preview
  const handleWysiwygScroll = () => {
    if (activePane.current !== 'editor') return;

    const editor = editorRef.current;
    const preview = previewRef.current;
    if (!editor || !preview) return;

    const maxEditorScroll = editor.scrollHeight - editor.clientHeight;
    if (maxEditorScroll <= 0) return;

    const scrollRatio = editor.scrollTop / maxEditorScroll;
    preview.scrollTop = scrollRatio * (preview.scrollHeight - preview.clientHeight);
  };

  const handleWysiwygInput = () => {
    if (editorRef.current) {
      const html = editorRef.current.innerHTML;
      const markdown = convertHtmlToMarkdown(html);
      handleFieldChange('content', markdown);
    }
  };

  const handleFormat = (command, value = null) => {
    if (editMode === 'wysiwyg') {
      if (editorRef.current) {
        editorRef.current.focus();
        document.execCommand(command, false, value);
        handleWysiwygInput();
      }
    } else {
      // Markdown Mode
      switch (command) {
        case 'bold':
          insertMarkdown('**', '**');
          break;
        case 'italic':
          insertMarkdown('*', '*');
          break;
        case 'formatBlock':
          if (value === '<h1>') insertMarkdown('# ', '');
          else if (value === '<h2>') insertMarkdown('## ', '');
          else if (value === '<h3>') insertMarkdown('### ', '');
          else if (value === '<blockquote>') insertMarkdown('> ', '');
          break;
        case 'insertUnorderedList':
          insertMarkdown('- ', '');
          break;
        case 'insertHTML':
          if (value.includes('<code>')) {
            insertMarkdown('`', '`');
          } else if (value.includes('<pre>')) {
            insertMarkdown('```\n', '\n```');
          }
          break;
        default:
          break;
      }
    }
  };

  const handleLinkClick = () => {
    const url = prompt('请输入链接地址:', 'https://');
    if (!url) return;
    if (editMode === 'wysiwyg') {
      if (editorRef.current) {
        editorRef.current.focus();
        document.execCommand('createLink', false, url);
        handleWysiwygInput();
      }
    } else {
      insertMarkdown('[', `](${url})`);
    }
  };

  const handleBlockquoteClick = () => {
    if (editMode === 'wysiwyg') {
      document.execCommand('formatBlock', false, '<blockquote>');
      handleWysiwygInput();
    } else {
      insertMarkdown('> ', '');
    }
  };

  const handleMediaClick = (type) => {
    setMediaTypeToInsert(type);
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const maxPersistentBytes = 1.5 * 1024 * 1024;
    if (file.size > maxPersistentBytes) {
      alert('为确保刷新后媒体不丢失，本地插入仅支持 1.5MB 以内的文件。较大视频请先用媒体工具压缩并上传，再粘贴永久链接。');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => alert('读取媒体文件失败，请重试。');
    reader.onload = () => {
      const persistentUrl = String(reader.result || '');
      const safeName = file.name.replace(/[\u005B\u005D<>"']/g, '');
      if (editMode === 'wysiwyg') {
        if (editorRef.current) {
          editorRef.current.focus();
          const htmlToInsert = mediaTypeToInsert === 'image'
            ? `<img src="${persistentUrl}" alt="${safeName}" class="preview-image" />`
            : `<p><a href="${persistentUrl}" target="_blank" rel="noopener noreferrer">播放视频：${safeName}</a></p>`;
          document.execCommand('insertHTML', false, htmlToInsert);
          handleWysiwygInput();
        }
      } else if (mediaTypeToInsert === 'image') {
        insertMarkdown(`![${safeName}](${persistentUrl})`, '');
      } else {
        insertMarkdown(`[播放视频：${safeName}](${persistentUrl})`, '');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = ''; // Reset
  };

  // Sync scroll from textarea to preview
  const handleTextareaScroll = () => {
    if (activePane.current !== 'editor') return;

    const textarea = textareaRef.current;
    const preview = previewRef.current;
    if (!textarea || !preview) return;

    const maxTextareaScroll = textarea.scrollHeight - textarea.clientHeight;
    if (maxTextareaScroll <= 0) return;

    const scrollRatio = textarea.scrollTop / maxTextareaScroll;
    preview.scrollTop = scrollRatio * (preview.scrollHeight - preview.clientHeight);
  };

  // Sync scroll from preview to textarea or wysiwyg-editor
  const handlePreviewScroll = () => {
    if (activePane.current !== 'preview') return;

    const textarea = textareaRef.current;
    const editor = editorRef.current;
    const preview = previewRef.current;
    if (!preview) return;

    const maxPreviewScroll = preview.scrollHeight - preview.clientHeight;
    if (maxPreviewScroll <= 0) return;

    const scrollRatio = preview.scrollTop / maxPreviewScroll;
    if (editMode === 'markdown' && textarea) {
      textarea.scrollTop = scrollRatio * (textarea.scrollHeight - textarea.clientHeight);
    } else if (editMode === 'wysiwyg' && editor) {
      editor.scrollTop = scrollRatio * (editor.scrollHeight - editor.clientHeight);
    }
  };

  // Handle changes for various inputs
  const handleFieldChange = (field, value) => {
    onChangeArticle({
      ...article,
      [field]: value
    });
  };

  const insertMarkdown = (before, after = '') => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;
    const selectedText = text.substring(start, end);

    const placeholder = selectedText || '';
    const insertedText = `${before}${placeholder}${after}`;

    const newContent = text.substring(0, start) + insertedText + text.substring(end);
    handleFieldChange('content', newContent);

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(
        start + before.length,
        start + before.length + placeholder.length
      );
    }, 0);
  };

  const handlePaste = (e) => {
    const html = e.clipboardData.getData('text/html');
    if (html) {
      e.preventDefault();
      const markdown = convertHtmlToMarkdown(html);
      
      const textarea = textareaRef.current;
      if (!textarea) return;
      
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const text = textarea.value;
      
      const newContent = text.substring(0, start) + markdown + text.substring(end);
      handleFieldChange('content', newContent);
      
      setTimeout(() => {
        textarea.focus();
        textarea.setSelectionRange(start + markdown.length, start + markdown.length);
      }, 0);
    }
  };

  const handleExtractKeywordsClick = async () => {
    if (!onExtractKeywords) return;
    setIsExtracting(true);
    try {
      await onExtractKeywords();
    } catch (err) {
      console.error(err);
    } finally {
      setIsExtracting(false);
    }
  };

  const wordCount = useMemo(() => countWords(article.content), [article.content]);
  const charCount = article.content ? article.content.length : 0;
  const readingTime = Math.max(1, Math.ceil(wordCount / 300)); // ~300 words/min average reading speed

  const renderedHtml = useMemo(() => parseMarkdown(article.content || ''), [article.content]);

  const copyRichText = async () => {
    const previewElement = previewRef.current;
    if (!previewElement) throw new Error('预览内容尚未生成');
    const html = previewElement.innerHTML;
    const text = previewElement.innerText || previewElement.textContent || '';

    if (navigator.clipboard && window.ClipboardItem && window.isSecureContext) {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([text], { type: 'text/plain' })
        })
      ]);
      return;
    }

    // HTTP/IP pages often do not expose the modern Clipboard API. Use the browser's
    // user-gesture fallback so rich HTML can still be pasted into Word/公众号编辑器.
    const holder = document.createElement('div');
    holder.contentEditable = 'true';
    holder.innerHTML = html;
    holder.style.cssText = 'position:fixed;left:-99999px;top:-99999px;opacity:0;';
    document.body.appendChild(holder);
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(holder);
    selection.removeAllRanges();
    selection.addRange(range);
    const copied = document.execCommand('copy');
    selection.removeAllRanges();
    holder.remove();
    if (!copied) throw new Error('浏览器拒绝了复制操作');
  };

  return (
    <div className="editor-container">
      {/* Editor Fields Header */}
      <div className="editor-meta-fields">
        <div className="meta-input-group">
          <label htmlFor="writer-article-title">文章标题</label>
          <input
            id="writer-article-title"
            type="text"
            placeholder="输入文章标题"
            value={article.title || ''}
            onChange={(e) => handleFieldChange('title', e.target.value)}
            className="meta-input title-input"
          />
        </div>

        <div className="meta-field-row double">
          <div className="meta-input-group">
            <label htmlFor="writer-focus-keyword">核心关键词</label>
            <input
              id="writer-focus-keyword"
              type="text"
              placeholder="例如：SEO 写作"
              value={article.keyword || ''}
              onChange={(e) => handleFieldChange('keyword', e.target.value)}
              className="meta-input"
            />
          </div>
          <div className="meta-input-group">
            <label htmlFor="writer-secondary-keywords">次要关键词</label>
            <input
              id="writer-secondary-keywords"
              type="text"
              placeholder="用英文逗号分隔"
              value={article.secondaryKeywords || ''}
              onChange={(e) => handleFieldChange('secondaryKeywords', e.target.value)}
              className="meta-input"
            />
          </div>
          <button
            type="button"
            className="editor-action-btn keyword-extract-btn"
            onClick={handleExtractKeywordsClick}
            disabled={isExtracting}
            title="从文章标题、加粗概念和重复词中提取副关键词"
          >
            {isExtracting ? <><span className="spinner-mini" />提取中…</> : '提取关键词'}
          </button>
        </div>
      </div>

      {/* Editor Split Screen */}
      <div className="editor-workspace">
        {/* Left: Dual Mode Editor */}
        <div className="workspace-pane" onMouseEnter={() => { activePane.current = 'editor'; }}>
          <div className="pane-header">
            <div className="editor-mode-tabs" role="group" aria-label="编辑模式">
              <button
                className={`tab-btn ${editMode === 'wysiwyg' ? 'active' : ''}`}
                aria-pressed={editMode === 'wysiwyg'}
                onClick={() => setEditMode('wysiwyg')}
              >
                可视化
              </button>
              <button
                className={`tab-btn ${editMode === 'markdown' ? 'active' : ''}`}
                aria-pressed={editMode === 'markdown'}
                onClick={() => setEditMode('markdown')}
              >
                Markdown
              </button>
            </div>
            <div className="pane-actions">
              <button
                className="editor-action-btn"
                onClick={() => setIsRewriteOpen(true)}
                title="抓取或粘贴竞品网页一键生成改写"
              >
                竞品改写
              </button>
              <button
                className="editor-action-btn"
                onClick={onRestructure}
                disabled={isRestructuring}
                title="统一标题层级、列表符号和段落空行"
              >
                {isRestructuring ? '正在排版…' : '智能排版'}
              </button>
              <button className="editor-action-btn" onClick={onOpenTranslate} disabled={isRestructuring} title="智能翻译为其他语言">
                翻译
              </button>
            </div>
          </div>
          <div className="editor-toolbar">
            <button className="toolbar-btn" onClick={() => handleFormat('bold')} title="加粗">
              <strong>B</strong>
            </button>
            <button className="toolbar-btn" onClick={() => handleFormat('italic')} title="斜体">
              <em>I</em>
            </button>
            <button className="toolbar-btn" onClick={() => handleFormat('formatBlock', '<h1>')} title="一级标题">
              H1
            </button>
            <button className="toolbar-btn" onClick={() => handleFormat('formatBlock', '<h2>')} title="二级标题">
              H2
            </button>
            <button className="toolbar-btn" onClick={() => handleFormat('formatBlock', '<h3>')} title="三级标题">
              H3
            </button>
            <span className="toolbar-separator"></span>
            <button className="toolbar-btn" onClick={handleBlockquoteClick} title="块引用">
              “
            </button>
            <button className="toolbar-btn" onClick={() => handleFormat('insertHTML', '<code>code</code>')} title="行内代码">
              &lt;/&gt;
            </button>
            <button className="toolbar-btn" onClick={() => handleFormat('insertHTML', '<pre>code</pre>')} title="代码块">
              [Code]
            </button>
            <button className="toolbar-btn" onClick={handleLinkClick} title="插入链接">
              🔗
            </button>
            <button className="toolbar-btn" onClick={() => handleMediaClick('image')} title="插入图片">
              🖼️
            </button>
            <button className="toolbar-btn" onClick={() => handleMediaClick('video')} title="插入视频">
              🎥
            </button>
            <button className="toolbar-btn" onClick={() => handleFormat('insertUnorderedList')} title="无序列表">
              •
            </button>
            {/* Hidden File Input for local media uploading */}
            <input
              type="file"
              ref={fileInputRef}
              style={{ display: 'none' }}
              onChange={handleFileChange}
              accept="image/*,video/*"
            />
          </div>
          
          {editMode === 'markdown' ? (
            <textarea
              ref={textareaRef}
              className="markdown-textarea"
              aria-label="Markdown 正文"
              placeholder="# 在这里开始写你的 Markdown 文章...

## 这是一个二级标题
输入段落，可以使用 **加粗** 或者 *斜体*...
"
              value={article.content || ''}
              onChange={(e) => handleFieldChange('content', e.target.value)}
              onScroll={handleTextareaScroll}
              onPaste={handlePaste}
            />
          ) : (
            <div
              ref={editorRef}
              contentEditable="true"
              role="textbox"
              aria-label="正文编辑"
              aria-multiline="true"
              className="wysiwyg-editor markdown-body"
              onInput={handleWysiwygInput}
              onScroll={handleWysiwygScroll}
              placeholder="在这里开始写文章..."
            />
          )}
        </div>

        {/* Right: Live HTML Preview & AI Copilot Collaborator */}
        <div className="workspace-pane" onMouseEnter={() => { activePane.current = 'preview'; }}>
          <div className="pane-header">
            <div className="editor-mode-tabs" role="group" aria-label="辅助面板">
              <button
                type="button"
                aria-pressed={rightPanelTab === 'preview'}
                onClick={() => setRightPanelTab('preview')}
              >
                实时预览
              </button>
              <button
                type="button"
                aria-pressed={rightPanelTab === 'copilot'}
                onClick={() => setRightPanelTab('copilot')}
              >
                AI 协作者
              </button>
            </div>

            {rightPanelTab === 'preview' && (
              <div className="pane-actions">
                <button
                  className="editor-action-btn"
                  onClick={() => {
                    navigator.clipboard.writeText(article.content || '').then(() => {
                      alert('📋 Markdown 源码已成功复制到剪贴板！');
                    }).catch(() => alert('复制失败，请重试'));
                  }}
                  title="复制 Markdown 纯文本源码"
                >
                  复制 MD
                </button>
                <button
                  className="editor-action-btn"
                  onClick={() => copyRichText()
                    .then(() => alert('✨ 富文本（带格式）已成功复制！'))
                    .catch((err) => alert(`复制失败：${err.message || '请允许浏览器剪贴板权限后重试'}`))}
                  title="复制富文本，粘贴时可直接保留排版格式"
                >
                  复制富文本
                </button>
              </div>
            )}
          </div>

          {rightPanelTab === 'preview' ? (
            <div
              ref={previewRef}
              className="preview-container markdown-body"
              dangerouslySetInnerHTML={{ __html: renderedHtml || '<p style="color: var(--color-text-muted)">暂无内容预览，在左侧输入内容即可在此实时渲染...</p>' }}
              onScroll={handlePreviewScroll}
            />
          ) : (
            <div className="writer-copilot-pane">
              <ChatCopilot
                article={article}
                settings={settings}
                onUpdateArticle={onChangeArticle}
                onSendToHealthCheck={onSendToHealthCheck}
              />
            </div>
          )}
        </div>
      </div>

      {/* Editor Status Bar */}
      <div className="editor-status-bar">
        <div className="status-stat">
          <span className="status-label">字数:</span>
          <span className="status-value">{wordCount}</span>
        </div>
        <div className="status-stat">
          <span className="status-label">字符:</span>
          <span className="status-value">{charCount}</span>
        </div>
        <div className="status-stat">
          <span className="status-label">预计阅读时间:</span>
          <span className="status-value">约 {readingTime} 分钟</span>
        </div>
        <div className={`auto-save-indicator ${saveStatus}`}>
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="save-icon">
            <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
            <polyline points="17 21 17 13 7 13 7 21"></polyline>
            <polyline points="7 3 7 8 15 8"></polyline>
          </svg>
          {saveStatus === 'saving' ? '正在保存…' : saveStatus === 'error' ? '保存失败，请释放浏览器空间后重试' : '已保存至本地'}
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

// Opening/closing the translation modal should not re-parse the entire article.
export default React.memo(Editor, (prev, next) => (
  prev.article === next.article &&
  prev.settings === next.settings &&
  prev.isRestructuring === next.isRestructuring
));
