import React, { useState } from 'react';
import { evaluateWithAI, optimizeToPass } from '../utils/evaluationService';

export default function EvaluatorPanel({ article, settings, onUpdateArticle }) {
  const [loading, setLoading] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState('');

  const report = article.evaluationReport;
  const isProvisional = article.score === null || article.status === 'draft' || (report && report.isProvisional);

  const handleRunAiAudit = async () => {
    setLoading(true);
    setLoadingMsg('🤖 正在请求 AI 主编深入审计并撰写语义报告...');
    try {
      const newReport = await evaluateWithAI(article, settings);
      
      onUpdateArticle({
        ...article,
        score: newReport.totalScore,
        status: newReport.totalScore >= 80 ? 'qualified' : 'unqualified',
        evaluationReport: newReport
      });
      alert(`🎉 AI 深度审计完成！最终得分：${newReport.totalScore}分。`);
    } catch (err) {
      alert(`审计失败: ${err.message}`);
    } finally {
      setLoading(false);
      setLoadingMsg('');
    }
  };

  const handleOptimizeToPass = async () => {
    if (!report) {
      alert('请先运行“AI 深度审计”获取具体的错误反馈后再进行优化。');
      return;
    }

    setLoading(true);
    setLoadingMsg('✨ 正在针对性删除废话、丰富实例并重写网页元数据以达标...');
    try {
      // 1. Call AI optimizer
      const optimized = await optimizeToPass(article, report, settings);
      
      // 2. Build temporary article object to re-evaluate
      const tempArticle = {
        ...article,
        content: optimized.content,
        metaTitle: optimized.metaTitle,
        metaDescription: optimized.metaDescription
      };

      setLoadingMsg('🔍 正在对改写后的正文进行二次严格审计评估...');
      // 3. Immediately re-run AI audit to get new score
      const nextReport = await evaluateWithAI(tempArticle, settings);

      onUpdateArticle({
        ...tempArticle,
        score: nextReport.totalScore,
        status: nextReport.totalScore >= 80 ? 'qualified' : 'unqualified',
        evaluationReport: nextReport
      });

      alert(`🎉 优化成功！文章已重新打分并成功达标：${nextReport.totalScore}分（合格线 80分）。`);
    } catch (err) {
      alert(`一键优化失败: ${err.message}`);
    } finally {
      setLoading(false);
      setLoadingMsg('');
    }
  };

  // Get score label class
  const getScoreClass = (score) => {
    if (isProvisional) return 'provisional';
    return score >= 80 ? 'qualified' : 'unqualified';
  };

  // Safe checks for dimension percentages
  const getDimensionPercent = (value, max) => {
    return Math.min(100, Math.round((value / max) * 100)) || 0;
  };

  const dimensions = report ? [
    { label: '🔑 核心词与密度', value: report.dimensionScores?.keywordUsage || 0, max: 20 },
    { label: '🧱 结构与标题', value: report.dimensionScores?.structure || 0, max: 20 },
    { label: '🎯 意图与深度', value: report.dimensionScores?.depth || 0, max: 30 },
    { label: '🏷️ 元数据 CTR', value: report.dimensionScores?.seoMeta || 0, max: 15 },
    { label: '📊 可读与吸睛率', value: report.dimensionScores?.engagement || 0, max: 15 }
  ] : [
    { label: '🔑 核心词与密度', value: 0, max: 20 },
    { label: '🧱 结构与标题', value: 0, max: 20 },
    { label: '🎯 意图与深度', value: 0, max: 30 },
    { label: '🏷️ 元数据 CTR', value: 0, max: 15 },
    { label: '📊 可读与吸睛率', value: 0, max: 15 }
  ];

  return (
    <div className="evaluator-container">
      {loading ? (
        <div className="evaluator-loading card-glass">
          <div className="typing-loader">
            <span></span>
            <span></span>
            <span></span>
          </div>
          <p className="loading-msg">{loadingMsg}</p>
          <span className="loading-hint">这通常需要 10-20 秒，大模型正在深层理解语义...</span>
        </div>
      ) : (
        <div className="evaluator-grid">
          {/* Left panel: Score Ring */}
          <div className="score-summary-card card-glass">
            <h3>SEO 质量审核结果</h3>
            
            <div className={`score-ring ${getScoreClass(article.score)}`}>
              <div className="score-number">
                {article.score !== null ? article.score : '--'}
              </div>
              <div className="score-label">
                {isProvisional ? '预估草稿分' : 'AI 协作者终审分'}
              </div>
            </div>

            <div className="status-badge-container">
              {report && report.isDirty && (
                <div className="status-badge-box provisional" style={{ border: '1px dashed #f59e0b', background: 'rgba(245, 158, 11, 0.05)', marginBottom: '10px' }}>
                  <span className="status-icon">⚠️</span>
                  <div>
                    <h4 style={{ color: '#f59e0b' }}>正文内容已修改</h4>
                    <p>⚠️ 检测到最近有正文修改，评分可能有偏差，建议重新运行 AI 协作者审计。</p>
                  </div>
                </div>
              )}

              {isProvisional ? (
                <div className="status-badge-box provisional">
                  <span className="status-icon">⚠️</span>
                  <div>
                    <h4>本地草稿评估</h4>
                    <p>得分封顶 70分。必须运行 AI 协作者审计才能判定合格。</p>
                  </div>
                </div>
              ) : article.score >= 80 ? (
                <div className="status-badge-box qualified">
                  <span className="status-icon">🟢</span>
                  <div>
                    <h4>合格 (Qualified)</h4>
                    <p>文章无废话、深入解决了搜索意图，可以放心发表！</p>
                  </div>
                </div>
              ) : (
                <div className="status-badge-box unqualified">
                  <span className="status-icon">🔴</span>
                  <div>
                    <h4>未达标 (Unqualified)</h4>
                    <p>文章存在 AI 套路话、或意图覆盖不足（低于 80分）。</p>
                  </div>
                </div>
              )}
            </div>

            {/* Quality Action Buttons */}
            <div className="evaluator-actions">
              <button className="primary-glow-btn w-100" onClick={handleRunAiAudit}>
                🤖 运行 AI 协作者深度审计与评分
              </button>
              
              {!isProvisional && article.score < 80 && (
                <button className="optimize-accent-btn w-100 mt-10" onClick={handleOptimizeToPass}>
                  ✨ 一键优化达标 (AI 协作者重写)
                </button>
              )}
            </div>
          </div>

          {/* Right panel: Heuristics Detail */}
          <div className="score-details-card card-glass">
            <h3>五维深度审计指标</h3>
            <div className="dimensions-list">
              {dimensions.map((dim, idx) => {
                const pct = getDimensionPercent(dim.value, dim.max);
                return (
                  <div key={idx} className="dimension-row">
                    <div className="dim-label">
                      <span>{dim.label}</span>
                      <span className="font-mono">{dim.value} / {dim.max}</span>
                    </div>
                    <div className="dim-bar-track">
                      <div 
                        className={`dim-bar-fill ${pct > 80 ? 'green' : pct > 50 ? 'amber' : 'red'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="audit-checklist-section">
              <h3>审计明细检查项</h3>
              <ul className="checklist-items">
                {report && report.feedback ? (
                  report.feedback.map((item, idx) => {
                    let type = 'warning'; // Default warning icon
                    if (item.startsWith('✓')) type = 'pass';
                    if (item.startsWith('❌')) type = 'fail';

                    return (
                      <li key={idx} className={`checklist-item ${type}`}>
                        <span className="item-icon">
                          {type === 'pass' ? '✓' : type === 'fail' ? '✕' : '⚠️'}
                        </span>
                        <span className="item-text">{item.replace(/^(?:✓|❌|⚠️)\s*/, '')}</span>
                      </li>
                    );
                  })
                ) : (
                  <li className="checklist-item warning">
                    <span className="item-icon">⚠️</span>
                    <span className="item-text">暂无审计报告。请点击左侧按钮启动 AI 深度评审！</span>
                  </li>
                )}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
