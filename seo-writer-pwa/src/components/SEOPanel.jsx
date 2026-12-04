import { useState } from 'react';
import {
  analyzeHeadings,
  analyzeKeyword,
  analyzeReadability,
  getSEOScore,
  countWords,
  diffLines
} from '../utils/seoAnalyzer';
import { parseMarkdown } from '../utils/markdownParser';

const highlightMarkdown = (text) => {
  if (!text) return ' ';
  
  // Escape HTML characters to prevent rendering problems
  let escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
    
  // 1. Highlight Heading (start with #)
  if (escaped.trim().startsWith('#')) {
    // Highlight headers in deep purple / dark indigo to make it extremely clear
    return `<span style="font-weight: 800; color: #6366f1;">${escaped}</span>`;
  }
  
  // 2. Highlight Links: [text](url) -> color the link text in bright blue and underline it
  escaped = escaped.replace(/(\[)(.+?)(\]\()(.+?)(\))/g, 
    `$1<span style="color: #60a5fa; font-weight: 600; text-decoration: underline;">$2</span>$3<span style="opacity: 0.5; font-size: 11px;">$4</span>$5`
  );

  // 3. Highlight Bold: **text**
  escaped = escaped.replace(/(\*\*)(.+?)(\*\*)/g,
    `$1<span style="font-weight: bold; color: inherit;">$2</span>$3`
  );
  
  return escaped;
};

export default function SEOPanel({
  article,
  onFixHeadings,
  onRestructure,
  onAuditSEO,
  isAuditing,
  onOptimizeSEOContent,
  onChangeArticle
}) {
  const content = article.content || '';
  const primaryKeyword = article.keyword || '';

  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optimizedContent, setOptimizedContent] = useState(null);

  const handleKeywordOptimize = async () => {
    if (!primaryKeyword) return;
    setIsOptimizing(true);
    const optimized = await onOptimizeSEOContent(primaryKeyword);
    setIsOptimizing(false);
    if (optimized) {
      setOptimizedContent(optimized);
    }
  };
  
  // 1. Core SEO calculations
  const wordCount = countWords(content);
  const headingResult = analyzeHeadings(content);
  const primaryMetrics = analyzeKeyword(content, primaryKeyword);
  const readabilityResult = analyzeReadability(content);
  
  const score = getSEOScore(
    headingResult.errors,
    primaryMetrics,
    readabilityResult,
    wordCount
  );

  // 2. Parse secondary keywords and analyze each
  const secondaryKeywordsRaw = article.secondaryKeywords || '';
  const secondaryKeywords = secondaryKeywordsRaw
    .split(',')
    .map(k => k.trim())
    .filter(Boolean);
  
  const secondaryMetrics = secondaryKeywords.map(k => {
    return {
      keyword: k,
      ...analyzeKeyword(content, k)
    };
  });

  // 3. Score Dial configurations (SVG Circle)
  const radius = 45;
  const strokeWidth = 8;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (score / 100) * circumference;

  // Determine score color class
  let scoreClass = 'score-low';
  if (score >= 80) scoreClass = 'score-good';
  else if (score >= 60) scoreClass = 'score-warn';

  return (
    <div className="seo-panel">
      {/* Score Section */}
      <div className="panel-card score-card">
        <div className="score-dial-container">
          <svg className="score-dial" width="120" height="120" viewBox="0 0 120 120">
            <circle
              className="dial-bg"
              cx="60"
              cy="60"
              r={radius}
              strokeWidth={strokeWidth}
            />
            <circle
              className={`dial-progress ${scoreClass}`}
              cx="60"
              cy="60"
              r={radius}
              strokeWidth={strokeWidth}
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              transform="rotate(-90 60 60)"
            />
          </svg>
          <div className="score-text">
            <span className="score-number">{score}</span>
            <span className="score-label">SEO 得分</span>
          </div>
        </div>
        <div className="score-summary">
          {score >= 80 ? (
            <p className="summary-status good">🎉 表现极佳！内容优化非常到位。</p>
          ) : score >= 60 ? (
            <p className="summary-status warn">⚡ 还可以更好，请查看下方的优化建议。</p>
          ) : (
            <p className="summary-status low">❌ 优化不足，需要进行较多调整。</p>
          )}
          <span className="word-count-badge">字数：{wordCount} / 建议 600+</span>
        </div>
        <div className="score-actions" style={{ marginTop: '16px', display: 'flex', gap: '8px', borderTop: '1px solid var(--color-border)', paddingTop: '16px' }}>
          <button
            className={`seo-audit-btn ${isAuditing ? 'loading' : ''}`}
            onClick={onAuditSEO}
            disabled={isAuditing}
            style={{
              flex: 1,
              background: 'linear-gradient(135deg, var(--color-primary-dark) 0%, var(--color-primary) 100%)',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              padding: '10px',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              transition: 'all 0.2s'
            }}
          >
            {isAuditing ? (
              <>
                <span className="spinner-mini"></span>
                正在 AI 诊断中...
              </>
            ) : (
              '🔍 AI 一键深度诊断'
            )}
          </button>
        </div>
      </div>

      {/* AI Deep Audit Report Card */}
      {article.seoReport && (
        <div className="panel-card ai-report-card">
          <div className="ai-report-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--color-border)', paddingBottom: '10px', marginBottom: '12px' }}>
            <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>🤖 AI 深度诊断报告</h3>
            <button
              className="re-audit-btn"
              onClick={onAuditSEO}
              disabled={isAuditing}
              style={{
                background: 'none',
                border: '1px solid var(--color-primary)',
                color: 'var(--color-primary)',
                borderRadius: '4px',
                padding: '4px 8px',
                fontSize: '12px',
                cursor: 'pointer',
                fontWeight: '500'
              }}
            >
              {isAuditing ? '重新诊断中...' : '重新诊断'}
            </button>
          </div>
          <div
            className="ai-report-content markdown-body"
            style={{ fontSize: '13.5px', lineHeight: '1.7', color: 'var(--color-text)' }}
            dangerouslySetInnerHTML={{ __html: parseMarkdown(article.seoReport) }}
          />
        </div>
      )}

      {/* Focus Keyword Section */}
      <div className="panel-card">
        <h3>核心关键词分析</h3>
        {primaryKeyword ? (
          <div className="keyword-metrics">
            <div className="keyword-header">
              <span className="keyword-name">“{primaryKeyword}”</span>
              <span className={`density-badge ${primaryMetrics.checks.densityStatus}`}>
                密度: {primaryMetrics.density}%
              </span>
            </div>
            
            {/* Density Progress Bar */}
            <div className="progress-bar-bg">
              <div
                className={`progress-bar-fill ${primaryMetrics.checks.densityStatus}`}
                style={{ width: `${Math.min(100, (primaryMetrics.density / 4) * 100)}%` }}
              />
            </div>
            <div className="progress-bar-labels">
              <span>0%</span>
              <span className="target-marker">建议区: 1.0% - 2.5%</span>
              <span>4%</span>
            </div>

            {/* Keyword Location Checklist */}
            <ul className="checklist">
              <li className={primaryMetrics.checks.inTitle ? 'checked' : 'unchecked'}>
                <span className="check-icon">{primaryMetrics.checks.inTitle ? '✓' : '✗'}</span>
                出现在文章标题 (H1) 中
              </li>
              <li className={primaryMetrics.checks.inIntroduction ? 'checked' : 'unchecked'}>
                <span className="check-icon">{primaryMetrics.checks.inIntroduction ? '✓' : '✗'}</span>
                出现在开头前 150 字（引入段）中
              </li>
              <li className={primaryMetrics.checks.inHeadings ? 'checked' : 'unchecked'}>
                <span className="check-icon">{primaryMetrics.checks.inHeadings ? '✓' : '✗'}</span>
                出现在 H2/H3 副标题中
              </li>
              <li className={primaryMetrics.checks.inConclusion ? 'checked' : 'unchecked'}>
                <span className="check-icon">{primaryMetrics.checks.inConclusion ? '✓' : '✗'}</span>
                出现在结尾总结段落中
              </li>
            </ul>
            {/* AI Keyword Embedding Button */}
            <button
              className={`seo-optimize-btn ${isOptimizing ? 'loading' : ''}`}
              onClick={handleKeywordOptimize}
              disabled={isOptimizing}
              style={{
                marginTop: '16px',
                width: '100%',
                background: 'linear-gradient(135deg, var(--color-success) 0%, #2ecc71 100%)',
                color: 'white',
                border: 'none',
                borderRadius: '6px',
                padding: '10px',
                fontWeight: '600',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                boxShadow: '0 4px 12px rgba(46, 204, 113, 0.2)',
                transition: 'all 0.2s'
              }}
            >
              {isOptimizing ? (
                <>
                  <span className="spinner-mini"></span>
                  正在 AI 嵌入并优化中...
                </>
              ) : (
                '✨ AI 一键自然嵌入与优化'
              )}
            </button>
          </div>
        ) : (
          <p className="empty-message">请在编辑区设置“核心关键词”以启用分析功能。</p>
        )}
      </div>

      {/* Secondary Keywords Section */}
      {secondaryKeywords.length > 0 && (
        <div className="panel-card">
          <h3>次要关键词密度</h3>
          <div className="secondary-keywords-list">
            {secondaryMetrics.map((m, idx) => (
              <div key={idx} className="secondary-kw-item">
                <span className="sec-kw-name">{m.keyword}</span>
                <span className="sec-kw-count">出现 {m.count} 次</span>
                <span className={`sec-kw-density ${m.checks.densityStatus}`}>
                  {m.density}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Heading Audit Area */}
      <div className="panel-card">
        <h3>标题结构诊断 (Heading Tree)</h3>
        {headingResult.headings.length > 0 ? (
          <div className="heading-inspector">
            {/* Render Heading Hierarchical Tree */}
            <div className="heading-tree">
              {headingResult.headings.map((h, idx) => (
                <div
                  key={idx}
                  className="tree-node"
                  style={{ paddingLeft: `${(h.level - 1) * 16}px` }}
                >
                  <span className={`h-badge h${h.level}`}>H{h.level}</span>
                  <span className="node-text" title={h.text}>{h.text}</span>
                </div>
              ))}
            </div>

            {/* Error notifications */}
            {headingResult.errors.length > 0 && (
              <div className="heading-warnings">
                <div className="warning-title">发现 {headingResult.errors.length} 个结构问题:</div>
                <ul className="error-list">
                  {headingResult.errors.map((err, idx) => (
                    <li key={idx} className={`error-item ${err.type}`}>
                      <span className="alert-bullet">!</span>
                      {err.message}
                    </li>
                  ))}
                </ul>
                <button className="seo-fix-btn" onClick={onFixHeadings}>
                  🛠️ 一键智能修复标题层级
                </button>
              </div>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <p className="empty-message">文章中没有检测到 Markdown 标题 (如: # H1, ## H2)。</p>
            <p style={{ fontSize: '12.5px', color: 'var(--color-text-secondary)', lineHeight: '1.5' }}>
              💡 <strong>提示</strong>：缺少 H 标题结构会严重影响 SEO 表现。可使用智能排版统一标题层级、列表符号和段落空行。
            </p>
            <button className="seo-fix-btn" style={{ background: 'linear-gradient(135deg, var(--color-primary-dark) 0%, var(--color-primary) 100%)', color: 'white', border: 'none', cursor: 'pointer', marginTop: '4px' }} onClick={onRestructure}>
              ✨ 一键整理文章排版
            </button>
          </div>
        )}
      </div>

      {/* Readability Metrics */}
      <div className="panel-card">
        <h3>可读性评估</h3>
        <div className="readability-stats">
          <div className="stat-row">
            <span>平均每句字数</span>
            <span className="stat-value">{readabilityResult.averageSentenceLength} 字</span>
          </div>
          <div className="stat-row">
            <span>句式长短评估</span>
            <span className={`readability-badge ${readabilityResult.status}`}>
              {readabilityResult.status === 'good' ? '易于阅读' : readabilityResult.status === 'moderate' ? '长度中等' : '句子过长，建议拆分'}
            </span>
          </div>
        </div>
      </div>

      {/* Diff Modal */}
      {optimizedContent !== null && (
        <div className="modal-overlay" onClick={() => setOptimizedContent(null)}>
          <div className="modal-content diff-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '800px', width: '90%', maxHeight: '80vh', display: 'flex', flexDirection: 'column' }}>
            <div className="modal-header">
              <h2>✨ AI 一键自然嵌入优化预览</h2>
              <button className="close-btn" onClick={() => setOptimizedContent(null)}>&times;</button>
            </div>
            <div className="modal-body diff-modal-body" style={{ overflowY: 'auto', padding: '20px', flex: 1 }}>
              <p className="diff-desc" style={{ marginBottom: '16px', fontSize: '13.5px', color: 'var(--color-text-secondary)', lineHeight: '1.5' }}>
                以下是 AI 自动为您文章优化的效果预览。绿色背景表示 AI 新增/修改的内容，红色背景加中划线表示删除的内容。
              </p>
              <div className="diff-viewer-container" style={{
                fontFamily: 'Consolas, Monaco, monospace',
                fontSize: '12.5px',
                lineHeight: '1.6',
                background: '#f8f9fa',
                border: '1px solid var(--color-border)',
                borderRadius: '6px',
                padding: '12px',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-all'
              }}>
                {diffLines(content, optimizedContent).map((line, idx) => {
                  let className = 'diff-line';
                  let prefix = ' ';
                  if (line.type === 'added') {
                    className += ' diff-added';
                    prefix = '+';
                  } else if (line.type === 'removed') {
                    className += ' diff-removed';
                    prefix = '-';
                  }
                  return (
                    <div key={idx} className={className} style={{
                      display: 'flex',
                      backgroundColor: line.type === 'added' ? '#e6ffec' : line.type === 'removed' ? '#ffebe9' : 'transparent',
                      color: line.type === 'added' ? '#1e7e34' : line.type === 'removed' ? '#d73a49' : 'var(--color-text)',
                      textDecoration: line.type === 'removed' ? 'line-through' : 'none',
                      padding: '2px 8px',
                      borderRadius: '2px'
                    }}>
                      <span className="diff-prefix" style={{ width: '20px', userSelect: 'none', opacity: 0.6, fontWeight: 'bold' }}>{prefix}</span>
                      <pre className="diff-text" style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'inherit' }} dangerouslySetInnerHTML={{ __html: highlightMarkdown(line.text) }} />
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="modal-footer" style={{ borderTop: '1px solid var(--color-border)', padding: '16px 20px', display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button className="secondary-btn" onClick={() => setOptimizedContent(null)}>
                放弃修改
              </button>
              <button
                className="primary-btn"
                onClick={() => {
                  onChangeArticle({
                    ...article,
                    content: optimizedContent
                  });
                  setOptimizedContent(null);
                }}
              >
                应用修改
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
