import React from 'react';

/**
 * Approximates text pixel width in sans-serif fonts (Arial, Roboto)
 * which Google uses in SERPs.
 */
function getPixelWidth(text, isTitle = false) {
  if (!text) return 0;
  let width = 0;
  
  // Standard Google font sizes: Title ~20px, Description ~14px
  const scale = isTitle ? 1.25 : 0.9;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (/[\u4e00-\u9fa5\u3040-\u309f\u30a0-\u30ff\uac00-\ud7af]/.test(char)) {
      width += 14.0 * scale; // CJK characters are wide
    } else if (/[A-Z]/.test(char)) {
      width += 9.5 * scale;  // Upper case English
    } else if (/[a-z]/.test(char)) {
      width += 7.0 * scale;  // Lower case English
    } else if (/[0-9]/.test(char)) {
      width += 7.5 * scale;  // Digits
    } else if (/\s/.test(char)) {
      width += 4.0 * scale;  // Space
    } else {
      width += 5.5 * scale;  // Symbols / Punctuation
    }
  }
  return Math.ceil(width);
}

/**
 * Truncates text by approximated pixel width, adding ellipsis
 */
function truncateByPixel(text, maxWidth, isTitle = false) {
  if (!text) return '';
  
  let width = 0;
  let result = '';
  
  const scale = isTitle ? 1.25 : 0.9;
  const ellipsisWidth = 15 * scale; // Width of '...'

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    let charWidth = 5.5 * scale;
    
    if (/[\u4e00-\u9fa5\u3040-\u309f\u30a0-\u30ff\uac00-\ud7af]/.test(char)) {
      charWidth = 14.0 * scale;
    } else if (/[A-Z]/.test(char)) {
      charWidth = 9.5 * scale;
    } else if (/[a-z]/.test(char)) {
      charWidth = 7.0 * scale;
    } else if (/[0-9]/.test(char)) {
      charWidth = 7.5 * scale;
    } else if (/\s/.test(char)) {
      charWidth = 4.0 * scale;
    }

    if (width + charWidth > maxWidth - ellipsisWidth) {
      return result + '...';
    }
    
    width += charWidth;
    result += char;
  }
  
  return text;
}

function highlightKeywords(text, keywords = [], focusKeyword = '') {
  if (!text) return '';
  
  const allKeywords = [focusKeyword, ...keywords]
    .map(kw => kw ? kw.trim() : '')
    .filter(Boolean);
    
  if (allKeywords.length === 0) return text;
  
  // Sort by length descending to match longer keywords first and prevent overlapping issues
  allKeywords.sort((a, b) => b.length - a.length);
  
  // Escape regex special chars
  const escapeRegExp = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  
  // Create a regex to match any of the keywords
  const pattern = allKeywords.map(kw => escapeRegExp(kw)).join('|');
  const regex = new RegExp(`(${pattern})`, 'gi');
  
  const parts = text.split(regex);
  return parts.map((part, index) => {
    const isKeyword = allKeywords.some(kw => kw.toLowerCase() === part.toLowerCase());
    if (isKeyword) {
      const isFocus = part.toLowerCase() === focusKeyword.toLowerCase();
      return (
        <strong 
          key={index} 
          className={`kw-match-highlight ${isFocus ? 'focus-match' : 'secondary-match'}`}
        >
          {part}
        </strong>
      );
    }
    return part;
  });
}

export default function SERPPreview({
  article,
  onChangeArticle,
  onGenerateAIMeta
}) {
  const metaTitle = article.metaTitle || '';
  const metaDescription = article.metaDescription || '';

  // Width Limits (Google Desktop standards)
  const TITLE_MAX_PX = 580;
  const DESC_MAX_PX = 990;

  const titlePx = getPixelWidth(metaTitle, true);
  const descPx = getPixelWidth(metaDescription, false);

  const titlePercent = Math.min(100, (titlePx / TITLE_MAX_PX) * 100);
  const descPercent = Math.min(100, (descPx / DESC_MAX_PX) * 100);

  const isTitleOver = titlePx > TITLE_MAX_PX;
  const isDescOver = descPx > DESC_MAX_PX;

  // AI Meta states
  const [variations, setVariations] = React.useState([]);
  const [isGenerating, setIsGenerating] = React.useState(false);

  // Extract from article content if requested
  const handleAutoExtract = () => {
    const content = article.content || '';
    
    // 1. Find H1 heading
    const h1Match = content.split('\n').find(line => line.startsWith('# '));
    const extractedTitle = h1Match ? h1Match.replace('# ', '').trim() : article.title || '';

    // 2. Find first paragraph (non-empty line, not starting with markdown formatting)
    const paragraphs = content
      .split('\n')
      .map(line => line.trim())
      .filter(line => line && !line.startsWith('#') && !line.startsWith('*') && !line.startsWith('-') && !line.startsWith('>') && !line.startsWith('`'));
    
    let extractedDesc = '';
    if (paragraphs.length > 0) {
      // Strip markdown links [text](url) -> text, and bold/italic indicators
      extractedDesc = paragraphs[0]
        .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
        .replace(/[*_`~]/g, '')
        .substring(0, 160); // standard character length hint
    }

    onChangeArticle({
      ...article,
      metaTitle: extractedTitle,
      metaDescription: extractedDesc
    });
  };

  const handleFieldChange = (field, value) => {
    onChangeArticle({
      ...article,
      [field]: value
    });
  };

  const handleGenerateAI = async () => {
    if (!onGenerateAIMeta) return;
    setIsGenerating(true);
    try {
      const result = await onGenerateAIMeta();
      if (result && result.length > 0) {
        setVariations(result);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleApplyVariation = (v) => {
    onChangeArticle({
      ...article,
      metaTitle: v.title,
      metaDescription: v.description
    });
  };

  // Google previews render truncated versions if they exceed bounds
  const previewTitle = isTitleOver ? truncateByPixel(metaTitle, TITLE_MAX_PX, true) : metaTitle;
  const previewDesc = isDescOver ? truncateByPixel(metaDescription, DESC_MAX_PX, false) : metaDescription;

  // Keyword check setup
  const focusKeyword = article.keyword || '';
  const secondaryKws = article.secondaryKeywords 
    ? article.secondaryKeywords.split(/[,，]/).map(k => k.trim()).filter(Boolean)
    : [];

  const isFocusMatchedTitle = focusKeyword ? metaTitle.toLowerCase().includes(focusKeyword.toLowerCase()) : false;
  const isFocusMatchedDesc = focusKeyword ? metaDescription.toLowerCase().includes(focusKeyword.toLowerCase()) : false;
  const isFocusMatched = isFocusMatchedTitle || isFocusMatchedDesc;

  const secondaryKwMatches = secondaryKws.map(kw => {
    const matchedTitle = metaTitle.toLowerCase().includes(kw.toLowerCase());
    const matchedDesc = metaDescription.toLowerCase().includes(kw.toLowerCase());
    return {
      keyword: kw,
      matched: matchedTitle || matchedDesc,
      matchedTitle,
      matchedDesc
    };
  });

  return (
    <div className="serp-container">
      {/* Editor & Sync control */}
      <div className="panel-card input-card">
        <div className="card-header-row">
          <h3>Meta Tags 优化区</h3>
          <button className="sync-btn" onClick={handleAutoExtract} title="从编辑区文章中自动提取标题和首段">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"></path>
            </svg>
            从文章中一键提取
          </button>
        </div>

        {/* Meta Title Field */}
        <div className="meta-field-group">
          <div className="field-labels">
            <label>SEO Meta Title (标题标签)</label>
            <span className={`width-counter ${isTitleOver ? 'over-limit' : ''}`}>
              {titlePx}px / {TITLE_MAX_PX}px ({metaTitle.length}字)
            </span>
          </div>
          <input
            type="text"
            placeholder="输入搜索引擎结果页中显示的标题..."
            value={metaTitle}
            onChange={(e) => handleFieldChange('metaTitle', e.target.value)}
            className="meta-input"
          />
          <div className="progress-bar-bg small">
            <div
              className={`progress-bar-fill ${isTitleOver ? 'error' : titlePercent > 80 ? 'good' : 'warn'}`}
              style={{ width: `${titlePercent}%` }}
            />
          </div>
        </div>

        {/* Meta Description Field */}
        <div className="meta-field-group">
          <div className="field-labels">
            <label>SEO Meta Description (元描述标签)</label>
            <span className={`width-counter ${isDescOver ? 'over-limit' : ''}`}>
              {descPx}px / {DESC_MAX_PX}px ({metaDescription.length}字)
            </span>
          </div>
          <textarea
            placeholder="输入搜索引擎结果页中显示的元描述，吸引用户点击..."
            value={metaDescription}
            onChange={(e) => handleFieldChange('metaDescription', e.target.value)}
            className="meta-textarea"
          />
          <div className="progress-bar-bg small">
            <div
              className={`progress-bar-fill ${isDescOver ? 'error' : descPercent > 80 ? 'good' : 'warn'}`}
              style={{ width: `${descPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* On-Page Keyword Highlight Checker */}
      <div className="panel-card keyword-checker-card">
        <h3>🎯 关键词匹配检测 (On-Page Keyword Match)</h3>
        <div className="keyword-widget-grid">
          {focusKeyword ? (
            <div className={`keyword-match-item ${isFocusMatched ? 'matched' : 'missing'}`}>
              <div className="kw-match-header">
                <span className="kw-badge focus">核心词</span>
                <span className="kw-name">{focusKeyword}</span>
                <span className="kw-status-icon">{isFocusMatched ? '✓' : '✗'}</span>
              </div>
              <div className="kw-match-details">
                <span className={isFocusMatchedTitle ? 'tag-green' : 'tag-gray'}>标题: {isFocusMatchedTitle ? '已匹配' : '未匹配'}</span>
                <span className={isFocusMatchedDesc ? 'tag-green' : 'tag-gray'}>描述: {isFocusMatchedDesc ? '已匹配' : '未匹配'}</span>
              </div>
            </div>
          ) : (
            <div className="keyword-match-item missing">
              <div className="kw-match-header">
                <span className="kw-badge focus">核心词</span>
                <span className="kw-name">未设定核心关键词</span>
              </div>
            </div>
          )}

          {secondaryKwMatches.map((item, idx) => (
            <div key={idx} className={`keyword-match-item ${item.matched ? 'matched' : 'missing'}`}>
              <div className="kw-match-header">
                <span className="kw-badge secondary">次要词</span>
                <span className="kw-name">{item.keyword}</span>
                <span className="kw-status-icon">{item.matched ? '✓' : '✗'}</span>
              </div>
              <div className="kw-match-details">
                <span className={item.matchedTitle ? 'tag-green' : 'tag-gray'}>标题: {item.matchedTitle ? '已匹配' : '未匹配'}</span>
                <span className={item.matchedDesc ? 'tag-green' : 'tag-gray'}>描述: {item.matchedDesc ? '已匹配' : '未匹配'}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Meta Generation Section */}
      <div className="panel-card ai-meta-card">
        <div className="card-header-row">
          <h3>✨ Meta 标签智能优化生成</h3>
          <button 
            className="ai-gen-btn" 
            onClick={handleGenerateAI} 
            disabled={isGenerating}
          >
            {isGenerating ? (
              <>
                <span className="mini-spinner"></span>
                正在分析并智能生成方案...
              </>
            ) : (
              <>
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '6px' }}>
                  <polygon points="12 2 2 7 12 12 22 7 12 2"></polygon>
                  <polyline points="2 17 12 22 22 17"></polyline>
                  <polyline points="2 12 12 17 22 12"></polyline>
                </svg>
                智能推荐 3 套方案
              </>
            )}
          </button>
        </div>
        
        {variations.length > 0 && (
          <div className="ai-variations-grid">
            {variations.map((v, index) => (
              <div key={index} className="ai-variation-card">
                <div className="variation-header">
                  <span className={`category-badge ${String(v.category || 'AI-Friendly').toLowerCase().replace(/[^a-z0-9]/g, '')}`}>
                    {v.category === 'CTR-Optimized' ? '🎯 CTR 优化版' : 
                     v.category === 'SEO-Focused' ? '🔍 SEO 权重版' : '🤖 AI 检索友好版'}
                  </span>
                  <span className="score-badge" style={{ 
                    backgroundColor: v.score >= 90 ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)', 
                    color: v.score >= 90 ? 'var(--color-success)' : 'var(--color-warn)' 
                  }}>
                    得分: {v.score}
                  </span>
                </div>
                <div className="variation-body">
                  <div className="variation-field">
                    <span className="field-title">Meta Title</span>
                    <p className="field-value">{v.title}</p>
                  </div>
                  <div className="variation-field">
                    <span className="field-title">Meta Description</span>
                    <p className="field-value">{v.description}</p>
                  </div>
                  <p className="variation-rationale">💡 <strong>优化建议:</strong> {v.rationale}</p>
                </div>
                <div className="variation-footer">
                  <button className="apply-variation-btn" onClick={() => handleApplyVariation(v)}>
                    应用该方案
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Real-time Google SERP Desktop Simulation */}
      <div className="panel-card preview-card">
        <h3>💻 桌面端搜索结果预览 (Google Desktop SERP)</h3>
        <div className="google-desktop-mockup">
          <div className="google-header">
            <span className="google-favicon">G</span>
            <div className="google-url-details">
              <span className="google-site-name">您的网站</span>
              <span className="google-url-path">https://example.com › article</span>
            </div>
          </div>
          <a href="#" className="google-title-link" onClick={e => e.preventDefault()}>
            {highlightKeywords(previewTitle, secondaryKws, focusKeyword) || '请在上方输入 Meta Title...'}
          </a>
          <p className="google-snippet-text">
            {highlightKeywords(previewDesc, secondaryKws, focusKeyword) || '请在上方输入 Meta Description，这里将展示搜索页面摘要信息...'}
          </p>
        </div>
      </div>

      {/* Real-time Google SERP Mobile Simulation */}
      <div className="panel-card preview-card">
        <h3>📱 移动端搜索结果预览 (Google Mobile SERP)</h3>
        <div className="google-mobile-mockup">
          <div className="google-mobile-header">
            <div className="google-mobile-logo-circle">G</div>
            <div className="google-mobile-site-info">
              <span className="google-mobile-site-name">您的网站</span>
              <span className="google-mobile-url">https://example.com/article</span>
            </div>
            <span className="google-mobile-menu">⋮</span>
          </div>
          <a href="#" className="google-mobile-title" onClick={e => e.preventDefault()}>
            {highlightKeywords(previewTitle, secondaryKws, focusKeyword) || '请在上方输入 Meta Title...'}
          </a>
          <p className="google-mobile-snippet">
            {highlightKeywords(previewDesc, secondaryKws, focusKeyword) || '请在上方输入 Meta Description，这里将展示搜索页面摘要信息...'}
          </p>
        </div>
      </div>

      {/* Baidu SERP Desktop Simulation */}
      <div className="panel-card preview-card">
        <div className="card-header-row">
          <h3>🇨🇳 百度搜索结果预览 (Baidu SERP)</h3>
          <span className={`width-counter ${metaTitle.length > 30 ? 'over-limit' : ''}`} style={{ fontSize: '12px' }}>
            标题: {metaTitle.length}字 / 限30字 | 描述: {metaDescription.length}字 / 限120字
          </span>
        </div>
        <div className="baidu-desktop-mockup">
          <div className="baidu-title">
            <a href="#" onClick={e => e.preventDefault()}>
              {highlightKeywords(metaTitle.length > 30 ? metaTitle.substring(0, 29) + '...' : metaTitle, secondaryKws, focusKeyword) || '请在上方输入 Meta Title...'}
            </a>
          </div>
          <div className="baidu-snippet-row">
            <p className="baidu-snippet-text">
              {highlightKeywords(metaDescription.length > 120 ? metaDescription.substring(0, 118) + '...' : metaDescription, secondaryKws, focusKeyword) || '请在上方输入 Meta Description，这里将展示百度搜索摘要...'}
            </p>
          </div>
          <div className="baidu-footer">
            <span className="baidu-url">https://example.com/article.html</span>
            <span className="baidu-snapshot-btn">百度快照</span>
          </div>
        </div>
      </div>

      {/* WeChat Share Card Preview */}
      <div className="panel-card preview-card">
        <h3>💚 微信分享卡片预览 (WeChat Share Card)</h3>
        <div className="wechat-share-card-container">
          <div className="wechat-share-card">
            <h4 className="wechat-share-title">
              {metaTitle || '请在上方输入文章标题...'}
            </h4>
            <div className="wechat-share-content">
              <p className="wechat-share-desc">
                {metaDescription || '请在上方输入分享描述，这里将作为发送给好友时的副标题展示...'}
              </p>
              <div className="wechat-share-thumb">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                  <circle cx="8.5" cy="8.5" r="1.5"></circle>
                  <polyline points="21 15 16 10 5 21"></polyline>
                </svg>
              </div>
            </div>
            <div className="wechat-share-footer">
              <span className="wechat-share-brand">微信文章分享</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
