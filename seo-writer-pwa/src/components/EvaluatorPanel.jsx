import { useState } from 'react';
import { evaluateLocally, evaluateWithAI, optimizeToPass } from '../utils/evaluationService';

export default function EvaluatorPanel({
  article,
  settings,
  onUpdateArticle,
  onSaveArticle
}) {
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optProgress, setOptProgress] = useState('');

  // Fallback to local evaluation if no report exists
  const hasReport = article.evaluationReport !== null && article.score !== null;
  const currentReport = hasReport 
    ? article.evaluationReport 
    : evaluateLocally(article);
    
  const currentScore = hasReport ? article.score : currentReport.totalScore;
  const isPassed = currentScore >= 80;
  const isProvisional = !hasReport || !!currentReport.isProvisional;

  const handleRunAiEvaluation = async () => {
    setIsEvaluating(true);
    try {
      const report = await evaluateWithAI(article, settings);
      const updated = {
        ...article,
        score: report.totalScore,
        status: report.totalScore >= 80 ? 'qualified' : 'unqualified',
        evaluationReport: report
      };
      onUpdateArticle(updated);
      onSaveArticle(updated);
      alert(`AI 语义评审完成！综合得分：${report.totalScore}分。`);
    } catch (err) {
      alert(`AI 评估出错: ${err.message}`);
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleOneClickOptimize = async () => {
    if (isPassed) {
      if (!confirm('这篇文章当前已经合格 (80分+)，确定还要用 AI 进行重新重写优化吗？')) {
        return;
      }
    }
    
    setIsOptimizing(true);
    setOptProgress('正在分析审计扣分项...');
    
    try {
      setOptProgress('AI 正在根据审计报告针对性重写扩充内容...');
      const result = await optimizeToPass(article, currentReport, settings);
      
      setOptProgress('优化完成，正在重新计算 SEO 得分...');
      // Build dummy updated article to run local assessment first
      const dummyArticle = {
        ...article,
        content: result.content,
        metaTitle: result.metaTitle,
        metaDescription: result.metaDescription
      };
      
      // Re-run local check first to show changes, then trigger AI eval to verify
      const localReport = evaluateLocally(dummyArticle);
      
      const optimizedArticle = {
        ...article,
        content: result.content,
        metaTitle: result.metaTitle,
        metaDescription: result.metaDescription,
        score: localReport.totalScore,
        status: localReport.totalScore >= 80 ? 'qualified' : 'unqualified',
        evaluationReport: {
          totalScore: localReport.totalScore,
          dimensionScores: localReport.dimensionScores,
          feedback: [
            "✨ 一键智能优化已成功运行！以下是全新优化的文章报告。",
            ...localReport.feedback
          ]
        }
      };

      onUpdateArticle(optimizedArticle);
      onSaveArticle(optimizedArticle);
      alert(`文章已成功优化！优化后本地规则得分为：${localReport.totalScore}分。建议再次点击“运行 AI 深度审计”进行最终审核。`);
    } catch (err) {
      alert(`智能优化失败: ${err.message}`);
    } finally {
      setIsOptimizing(false);
      setOptProgress('');
    }
  };

  const getDimensionPercent = (score, max) => {
    return Math.min(100, Math.max(0, (score / max) * 100));
  };

  return (
    <div className="evaluator-panel">
      <div className="panel-header">
        <h2>🔍 SEO 文章质量与评分中心</h2>
        <p className="panel-subtitle">
          新站的每一个 GSC 索引动作都弥足珍贵。系统实行严格的评分机制，只有综合评分 <strong>&gt;= 80 分</strong> 的文章才算合格。
        </p>
      </div>

      <div className="eval-status-section grid-col-2">
        {/* Left: Score Card */}
        <div className={`score-card card text-center ${isPassed ? 'pass-theme' : 'fail-theme'}`}>
          <div className="score-ring-container">
            <svg viewBox="0 0 100 100" className="score-ring">
              <circle className="ring-bg" cx="50" cy="50" r="40" />
              <circle 
                className="ring-bar" 
                cx="50" 
                cy="50" 
                r="40" 
                strokeDasharray={`${2 * Math.PI * 40}`}
                strokeDashoffset={`${2 * Math.PI * 40 * (1 - currentScore / 100)}`}
                transform="rotate(-90 50 50)"
              />
            </svg>
            <div className="score-text">
              <span className="score-num">{currentScore}</span>
              <span className="score-total">/ 100</span>
            </div>
          </div>

          <div className="score-type-label" style={{ fontSize: '13px', fontWeight: '600', color: 'var(--color-text-muted, #9ca3af)', marginTop: '8px', marginBottom: '4px' }}>
            得分类型：{isProvisional ? '本地静态估分' : 'AI 协作者终审分'}
          </div>

          <div className="qualification-badge">
            {isPassed ? (
              <span className="badge qualified">🟢 合格文章 (Qualified)</span>
            ) : (
              <span className="badge unqualified">🔴 未达标文章 (Unqualified)</span>
            )}
          </div>

          <p className="status-desc">
            {isPassed 
              ? '🎉 极佳！您的文章质量达到新站收录门槛。文章结构清晰，关键词密度理想，搜索意图匹配度高，可以直接发布！'
              : '❌ 警告！本文章当前质量低于 80 分，无法保障新站的 Google 排名。请参考右侧审计建议进行修改，或使用下方的“一键智能优化”。'}
          </p>

          {currentReport && currentReport.isDirty && (
            <div className="dirty-warning-banner" style={{
              border: '1px solid #f59e0b',
              background: 'rgba(245, 158, 11, 0.05)',
              borderRadius: '8px',
              padding: '10px',
              margin: '12px auto',
              maxWidth: '90%',
              color: '#d97706',
              fontSize: '12px',
              textAlign: 'left',
              lineHeight: '1.5'
            }}>
              ⚠️ 检测到最近有正文修改，评分可能有偏差，建议重新运行 AI 协作者审计。
            </div>
          )}

          <div className="eval-actions">
            <button 
              className="run-eval-btn primary-btn"
              onClick={handleRunAiEvaluation}
              disabled={isEvaluating || isOptimizing}
            >
              {isEvaluating ? '⏳ AI 正在深度审计中...' : '🤖 运行 AI 协作者深度审计与评分'}
            </button>
            
            <button 
              className={`optimize-btn ${isPassed ? 'secondary-btn' : 'cta-btn'}`}
              onClick={handleOneClickOptimize}
              disabled={isEvaluating || isOptimizing}
              style={{ marginTop: '12px' }}
            >
              {isOptimizing ? '⏳ 智能优化中...' : '✨ 一键优化达标 (AI 重写)'}
            </button>
          </div>
          
          {optProgress && <div className="opt-progress-text">{optProgress}</div>}
        </div>

        {/* Right: Dimension Scores */}
        <div className="dimensions-card card">
          <h3>📊 分维度指标得分情况</h3>
          <div className="dimensions-list">
            <div className="dim-item">
              <div className="dim-header">
                <span className="dim-name">🎯 核心关键词布局 (Keyword Placement)</span>
                <span className="dim-val">{currentReport.dimensionScores.keywordUsage} <span className="dim-max">/ 20</span></span>
              </div>
              <div className="progress-track">
                <div 
                  className="progress-fill kw-fill" 
                  style={{ width: `${getDimensionPercent(currentReport.dimensionScores.keywordUsage, 20)}%` }}
                />
              </div>
            </div>

            <div className="dim-item">
              <div className="dim-header">
                <span className="dim-name">🧱 文章大纲与格式 (Outline & Structure)</span>
                <span className="dim-val">{currentReport.dimensionScores.structure} <span className="dim-max">/ 20</span></span>
              </div>
              <div className="progress-track">
                <div 
                  className="progress-fill struct-fill" 
                  style={{ width: `${getDimensionPercent(currentReport.dimensionScores.structure, 20)}%` }}
                />
              </div>
            </div>

            <div className="dim-item">
              <div className="dim-header">
                <span className="dim-name">💡 搜索意图与深度 (Relevance & Depth)</span>
                <span className="dim-val">{currentReport.dimensionScores.depth} <span className="dim-max">/ 30</span></span>
              </div>
              <div className="progress-track">
                <div 
                  className="progress-fill depth-fill" 
                  style={{ width: `${getDimensionPercent(currentReport.dimensionScores.depth, 30)}%` }}
                />
              </div>
            </div>

            <div className="dim-item">
              <div className="dim-header">
                <span className="dim-name">🏷️ SEO 网页元数据 (SEO Title/Meta)</span>
                <span className="dim-val">{currentReport.dimensionScores.seoMeta} <span className="dim-max">/ 15</span></span>
              </div>
              <div className="progress-track">
                <div 
                  className="progress-fill meta-fill" 
                  style={{ width: `${getDimensionPercent(currentReport.dimensionScores.seoMeta, 15)}%` }}
                />
              </div>
            </div>

            <div className="dim-item">
              <div className="dim-header">
                <span className="dim-name">📱 可读性与转化体验 (Readability)</span>
                <span className="dim-val">{currentReport.dimensionScores.engagement} <span className="dim-max">/ 15</span></span>
              </div>
              <div className="progress-track">
                <div 
                  className="progress-fill read-fill" 
                  style={{ width: `${getDimensionPercent(currentReport.dimensionScores.engagement, 15)}%` }}
                />
              </div>
            </div>
          </div>

          <div className="audit-source-indicator">
            {!isProvisional ? (
              <span className="source-label ai-source">🧠 当前评估得分：AI 协作者终审分</span>
            ) : (
              <span className="source-label local-source">⚙️ 当前评估得分：本地静态估分</span>
            )}
          </div>
        </div>
      </div>

      {/* Audit Suggestions Checklist */}
      <div className="audit-checklist-section card">
        <h3>📋 详细 SEO 审计反馈与修改清单</h3>
        <div className="checklist-items">
          {currentReport.feedback.map((item, idx) => {
            let itemClass = 'info';
            let icon = 'ℹ️';
            
            if (item.startsWith('✓') || item.startsWith('✅') || item.includes('成功') || item.includes('已包含')) {
              itemClass = 'pass';
              icon = '✓';
            } else if (item.startsWith('⚠️') || item.includes('警告') || item.includes('建议')) {
              itemClass = 'warning';
              icon = '⚠️';
            } else if (item.startsWith('❌') || item.includes('缺失') || item.includes('未出现') || item.includes('错误') || item.includes('过少')) {
              itemClass = 'error';
              icon = '❌';
            }

            const cleanText = item.replace(/^(?:✓|✅|⚠️|❌)/, '').trim();

            return (
              <div key={idx} className={`checklist-item ${itemClass}`}>
                <span className="item-icon">{icon}</span>
                <span className="item-text">{cleanText}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
