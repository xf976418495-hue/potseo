import { useState } from 'react';
import {
  analyzeGEO,
  getGEOScore,
  analyzeReadability,
  countWords,
  diffLines
} from '../utils/seoAnalyzer';
import { parseMarkdown } from '../utils/markdownParser';

const highlightMarkdown = (text) => {
  if (!text) return ' ';
  
  let escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
    
  if (escaped.trim().startsWith('#')) {
    return `<span style="font-weight: 800; color: #a855f7;">${escaped}</span>`;
  }
  
  escaped = escaped.replace(/(\[)(.+?)(\]\()(.+?)(\))/g, 
    `$1<span style="color: #c084fc; font-weight: 600; text-decoration: underline;">$2</span>$3<span style="opacity: 0.5; font-size: 11px;">$4</span>$5`
  );

  escaped = escaped.replace(/(\*\*)(.+?)(\*\*)/g,
    `$1<span style="font-weight: bold; color: inherit;">$2</span>$3`
  );
  
  return escaped;
};

export default function GEOPanel({
  article,
  onAuditGEO,
  isAuditing,
  onOptimizeGEO,
  onChangeArticle,
  settings
}) {
  const content = article.content || '';
  const primaryKeyword = article.keyword || '';

  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optimizedContent, setOptimizedContent] = useState(null);

  const handleGEOOptimize = async () => {
    if (!settings.apiKey) {
      alert('请先在设置中填写 API Key！');
      return;
    }
    setIsOptimizing(true);
    try {
      const optimized = await onOptimizeGEO(content, primaryKeyword);
      if (optimized) {
        setOptimizedContent(optimized);
      }
    } catch (err) {
      console.error(err);
      alert(err.message || 'GEO 优化失败，请检查网络与 API 设置。');
    } finally {
      setIsOptimizing(false);
    }
  };

  // Local GEO analysis
  const wordCount = countWords(content);
  const readabilityResult = analyzeReadability(content);
  const geoResult = analyzeGEO(content);
  const score = getGEOScore(geoResult, readabilityResult, wordCount);

  // Circular Score Dial configurations (SVG Circle)
  const radius = 45;
  const strokeWidth = 8;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (score / 100) * circumference;

  let scoreClass = 'score-low';
  if (score >= 80) scoreClass = 'score-good-geo'; // Custom purple theme class for GEO
  else if (score >= 60) scoreClass = 'score-warn';

  return (
    <div className="seo-panel geo-panel-grid">
      {/* Score Section */}
      <div className="panel-card score-card geo-score-theme">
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
            <span className="score-number" style={{ color: 'var(--color-secondary)' }}>{score}</span>
            <span className="score-label">GEO 得分</span>
          </div>
        </div>
        <div className="score-summary">
          {score >= 80 ? (
            <p className="summary-status good-geo" style={{ color: 'var(--color-secondary)' }}>🎉 RAG 亲和度极高！大模型非常喜欢引用此类结构。</p>
          ) : score >= 60 ? (
            <p className="summary-status warn">⚡ 还可以优化，大模型检索时可能漏掉部分结构。</p>
          ) : (
            <p className="summary-status low">❌ GEO 适配性不足，AI 很难检索到清晰的事实表格与答案。</p>
          )}
          <span className="word-count-badge">字数：{wordCount} / 建议 600+ </span>
        </div>
        <div className="score-actions" style={{ marginTop: '16px', display: 'flex', gap: '8px', borderTop: '1px solid var(--color-border)', paddingTop: '16px' }}>
          <button
            className={`seo-audit-btn ${isAuditing ? 'loading' : ''}`}
            onClick={onAuditGEO}
            disabled={isAuditing}
            style={{
              flex: 1,
              background: 'linear-gradient(135deg, var(--color-secondary) 0%, var(--color-primary) 100%)',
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
              transition: 'all 0.2s',
              boxShadow: '0 4px 15px rgba(168, 85, 247, 0.2)'
            }}
          >
            {isAuditing ? (
              <>
                <span className="spinner-mini"></span>
                正在 AI 诊断中...
              </>
            ) : (
              '🔍 AI 深度 GEO 检索诊断'
            )}
          </button>
        </div>
      </div>

      {/* AI Deep GEO Audit Report Card */}
      {article.geoReport && (
        <div className="panel-card ai-report-card">
          <div className="ai-report-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--color-border)', paddingBottom: '10px', marginBottom: '12px' }}>
            <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '6px', borderLeft: '3px solid var(--color-secondary)' }}>🤖 AI 深度 GEO 诊断报告</h3>
            <button
              className="re-audit-btn"
              onClick={onAuditGEO}
              disabled={isAuditing}
              style={{
                background: 'none',
                border: '1px solid var(--color-secondary)',
                color: 'var(--color-secondary)',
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
            dangerouslySetInnerHTML={{ __html: parseMarkdown(article.geoReport) }}
          />
        </div>
      )}

      {/* GEO Diagnostics Checklist Card */}
      <div className="panel-card">
        <h3 style={{ borderLeft: '3px solid var(--color-secondary)' }}>GEO 检索适配性指标</h3>
        <div className="keyword-metrics">
          <ul className="checklist">
            <li className={geoResult.hasBulletSummary ? 'checked' : 'unchecked'}>
              <span className="check-icon">{geoResult.hasBulletSummary ? '✓' : '✗'}</span>
              首段核心结论列表前置 (Bullet Summary)
              <span className="info-badge secondary" style={{ marginLeft: '6px' }}>已检测 {geoResult.listItemsCount} 条</span>
            </li>
            <li className={geoResult.hasQuestionHeadings ? 'checked' : 'unchecked'}>
              <span className="check-icon">{geoResult.hasQuestionHeadings ? '✓' : '✗'}</span>
              H2/H3 采用问答型标题 (Q&A Headings)
              <span className="info-badge secondary" style={{ marginLeft: '6px' }}>已检测 {geoResult.questionHeadingCount} 个</span>
            </li>
            <li className={geoResult.hasTables ? 'checked' : 'unchecked'}>
              <span className="check-icon">{geoResult.hasTables ? '✓' : '✗'}</span>
              对比或结构化 Markdown 表格 (Structured Table)
              <span className="info-badge secondary" style={{ marginLeft: '6px' }}>已检测 {geoResult.tableCount} 个</span>
            </li>
            <li className={geoResult.hasQuotes ? 'checked' : 'unchecked'}>
              <span className="check-icon">{geoResult.hasQuotes ? '✓' : '✗'}</span>
              引用行内权威/专家观点 (Citations)
              <span className="info-badge secondary" style={{ marginLeft: '6px' }}>已检测 {geoResult.quoteCount} 处</span>
            </li>
            <li className={geoResult.hasDataPoints ? 'checked' : 'unchecked'}>
              <span className="check-icon">{geoResult.hasDataPoints ? '✓' : '✗'}</span>
              事实度量与具体数据指标 (Statistics & Data)
              <span className="info-badge secondary" style={{ marginLeft: '6px' }}>已检测 {geoResult.dataPointCount} 个</span>
            </li>
          </ul>

          <button
            className={`seo-optimize-btn ${isOptimizing ? 'loading' : ''}`}
            onClick={handleGEOOptimize}
            disabled={isOptimizing}
            style={{
              marginTop: '16px',
              width: '100%',
              background: 'linear-gradient(135deg, var(--color-secondary) 0%, #a855f7 100%)',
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
              boxShadow: '0 4px 12px rgba(168, 85, 247, 0.2)',
              transition: 'all 0.2s'
            }}
          >
            {isOptimizing ? (
              <>
                <span className="spinner-mini"></span>
                正在 AI 生成 GEO 格式中...
              </>
            ) : (
              '✨ AI 一键重构 GEO 友好版本'
            )}
          </button>
        </div>
      </div>

      {/* GEO Readability */}
      <div className="panel-card">
        <h3 style={{ borderLeft: '3px solid var(--color-secondary)' }}>AI 引擎可读性评估</h3>
        <div className="readability-stats">
          <div className="stat-row">
            <span>平均段落/句子字数</span>
            <span className="stat-value">{readabilityResult.averageSentenceLength} 字</span>
          </div>
          <div className="stat-row">
            <span>RAG 分割长短适应性</span>
            <span className={`readability-badge ${readabilityResult.status}`}>
              {readabilityResult.status === 'good' ? '易于切片' : readabilityResult.status === 'moderate' ? '长度适中' : '段落偏长，建议切分'}
            </span>
          </div>
        </div>
        <p style={{ fontSize: '12px', color: 'var(--color-text-muted)', lineHeight: '1.5', margin: 0 }}>
          💡 <strong>GEO 贴士</strong>：AI 搜索的检索切片（Chunks）一般为 150-300 字。如果段落句式过长，不利于 RAG 的高准确度向量召回。
        </p>
      </div>

      {/* Diff Preview Modal */}
      {optimizedContent !== null && (
        <div className="modal-overlay" onClick={() => setOptimizedContent(null)}>
          <div className="modal-content diff-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '800px', width: '90%', maxHeight: '80vh', display: 'flex', flexDirection: 'column' }}>
            <div className="modal-header" style={{ borderBottom: '1px solid var(--color-border)' }}>
              <h2>✨ AI GEO 友好版面优化效果预览</h2>
              <button className="close-btn" onClick={() => setOptimizedContent(null)}>&times;</button>
            </div>
            <div className="modal-body diff-modal-body" style={{ overflowY: 'auto', padding: '20px', flex: 1 }}>
              <p className="diff-desc" style={{ marginBottom: '16px', fontSize: '13.5px', color: 'var(--color-text-secondary)', lineHeight: '1.5' }}>
                以下是 AI 为您注入 bullet 总结、Q&A 标题、Markdown 结构表格和专家观点的 GEO 优化版本。
              </p>
              <div className="diff-viewer-container" style={{
                fontFamily: 'Consolas, Monaco, monospace',
                fontSize: '12.5px',
                lineHeight: '1.6',
                background: '#12131a',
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
                      backgroundColor: line.type === 'added' ? 'rgba(16, 185, 129, 0.15)' : line.type === 'removed' ? 'rgba(244, 63, 94, 0.15)' : 'transparent',
                      color: line.type === 'added' ? 'var(--color-success)' : line.type === 'removed' ? 'var(--color-error)' : 'var(--color-text)',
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
                style={{ background: 'var(--color-secondary)' }}
                onClick={() => {
                  onChangeArticle({
                    ...article,
                    content: optimizedContent
                  });
                  setOptimizedContent(null);
                }}
              >
                应用 GEO 修改
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
