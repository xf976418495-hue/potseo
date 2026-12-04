import React, { useState, useEffect, useRef } from 'react';
import { callAICopilotChat, evaluateWithAI } from '../utils/evaluationService';

export default function ChatCopilot({ article, settings, onUpdateArticle }) {
  const [messages, setMessages] = useState([]);
  const [inputVal, setInputVal] = useState('');
  const [loading, setLoading] = useState(false);
  const [isAuditing, setIsAuditing] = useState(false);
  const messagesEndRef = useRef(null);

  // Initial audit when component loads or article ID changes
  useEffect(() => {
    const report = article.evaluationReport;
    const hasAiScore = report && !report.isProvisional;
    
    let welcomeContent = `👋 您好！我是您的 **AI 写作协作者兼主编**。我已经加载了当前文章 \`“${article.title || '无标题文章'}”\` 的上下文。

您可以：
1. 在下方输入任何指令（例如：*“帮我把第二段扩充一下”* 或 *“帮我修改标题使其更吸引人”*）。
2. 点击下方的**快捷优化指令**进行一键修改。
3. 点击消息中的 **【⚙️ 一键应用到编辑器】** 按钮直接合并修改！

---\n`;
    
    if (hasAiScore) {
      const scoreBadge = report.totalScore >= 80 ? '🟢 已合格' : '🔴 未达标';
      welcomeContent += `### 📊 AI 协作者终审评分：**${report.totalScore}分** (${scoreBadge})

#### **五维深度指标：**
- 🔑 **核心词与密度**：${report.dimensionScores?.keywordUsage || 0} / 20
- 🧱 **文章结构与标题**：${report.dimensionScores?.structure || 0} / 20
- 🎯 **意图匹配与深度**：${report.dimensionScores?.depth || 0} / 30
- 🏷️ **网页元数据 CTR**：${report.dimensionScores?.seoMeta || 0} / 15
- 📊 **可读性与吸睛率**：${report.dimensionScores?.engagement || 0} / 15

#### **详细审计反馈与修改清单：**
${report.feedback.map(item => {
  let emoji = 'ℹ️';
  if (item.startsWith('✓')) emoji = '✅';
  else if (item.startsWith('⚠️')) emoji = '⚠️';
  else if (item.startsWith('❌')) emoji = '❌';
  return `- ${emoji} ${item.replace(/^(?:✓|⚠️|❌)/, '').trim()}`;
}).join('\n')}

---
🔄 *正在后台自动重新为您评估以获取最新评分，请稍候...*`;
    } else {
      welcomeContent += `🔄 *正在对当前文章进行深度语义审计与评分，请稍候...*`;
    }

    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        content: welcomeContent
      }
    ]);
    
    triggerInitialReview();
    // This reset intentionally runs only when switching articles. Content edits
    // are handled by the explicit re-score action to avoid surprise API calls.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [article.id]);

  useEffect(() => {
    // Scroll to bottom on new messages
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const triggerInitialReview = async () => {
    setIsAuditing(true);
    try {
      const report = await evaluateWithAI(article, settings);
      
      onUpdateArticle({
        ...article,
        score: report.totalScore,
        status: report.totalScore >= 80 ? 'qualified' : 'unqualified',
        evaluationReport: report
      });

      const scoreBadge = report.totalScore >= 80 ? '🟢 已合格' : '🔴 未达标';
      const formattedReport = `👋 您好！我是您的 **AI 写作协作者兼主编**。我已经对当前文章进行了深度语义审计：

### 📊 AI 协作者终审评分：**${report.totalScore}分** (${scoreBadge})

#### **五维深度指标：**
- 🔑 **核心词与密度**：${report.dimensionScores?.keywordUsage || 0} / 20
- 🧱 **文章结构与标题**：${report.dimensionScores?.structure || 0} / 20
- 🎯 **意图匹配与深度**：${report.dimensionScores?.depth || 0} / 30
- 🏷️ **网页元数据 CTR**：${report.dimensionScores?.seoMeta || 0} / 15
- 📊 **可读性与吸睛率**：${report.dimensionScores?.engagement || 0} / 15

#### **详细审计反馈与修改清单：**
${report.feedback.map(item => {
  let emoji = 'ℹ️';
  if (item.startsWith('✓')) emoji = '✅';
  else if (item.startsWith('⚠️')) emoji = '⚠️';
  else if (item.startsWith('❌')) emoji = '❌';
  return `- ${emoji} ${item.replace(/^(?:✓|⚠️|❌)/, '').trim()}`;
}).join('\n')}

您可以直接在下方输入修改指令与我沟通（例如：*“帮我精简第三段废话”*），或点击快捷优化指令。`;

      setMessages(prev => 
        prev.map(m => m.id === 'welcome' ? { ...m, content: formattedReport } : m)
      );
    } catch (err) {
      setMessages(prev => 
        prev.map(m => m.id === 'welcome' ? {
          ...m,
          content: `👋 您好！我是您的 **AI 写作协作者兼主编**。语义审计打分失败（${err.message}）。您可以直接在下方输入修改意见与我进行沟通。`
        } : m)
      );
    } finally {
      setIsAuditing(false);
    }
  };

  const handleManualReScore = () => {
    setMessages(prev => 
      prev.map(m => m.id === 'welcome' ? {
        ...m,
        content: `👋 您好！我是您的 **AI 写作协作者兼主编**。我已经对当前文章进行了深度语义审计：\n\n---\n🔄 *正在重新评估文章以获取最新评分，请稍候...*`
      } : m)
    );
    triggerInitialReview();
  };

  const handleSendMessage = async (textToSend) => {
    const text = textToSend || inputVal.trim();
    if (!text) return;

    if (!textToSend) setInputVal('');

    const newMsg = { id: Date.now().toString(), role: 'user', content: text };
    const updatedMessages = [...messages, newMsg];
    setMessages(updatedMessages);
    setLoading(true);

    try {
      // Extract latest 6 messages for context to keep API payload light but coherent
      const recentHistory = updatedMessages.slice(-6);

      const response = await callAICopilotChat({
        article,
        messages: recentHistory,
        settings
      });

      setMessages(prev => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: response
        }
      ]);
    } catch (err) {
      setMessages(prev => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: `❌ 修改指令执行失败: ${err.message}`
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  // Helper to extract Markdown code block from AI message
  const extractMarkdown = (text) => {
    // Regex matching ```markdown ... ``` or ``` ... ```
    const match = text.match(/```(?:markdown)?\n([\s\S]*?)\n```/i);
    return match ? match[1] : null;
  };

  const handleApplyChanges = (text) => {
    const extracted = extractMarkdown(text);
    const contentToApply = extracted || text;

    // Guess H1 title if possible
    const titleMatch = contentToApply.match(/^#\s+(.+)$/m);
    const newTitle = titleMatch ? titleMatch[1].trim() : article.title;

    const updatedArticle = {
      ...article,
      title: newTitle,
      content: contentToApply
    };

    // 1. Instantly write to editor
    onUpdateArticle(updatedArticle);

    // 2. Add success notice and start background re-evaluation
    setMessages(prev => [
      ...prev,
      {
        id: `apply-${Date.now()}`,
        role: 'assistant',
        content: `⚙️ **修改已成功应用到左侧编辑器！** 正在自动重新为您评估并打分，请稍后...`
      }
    ]);

    setIsAuditing(true);
    evaluateWithAI(updatedArticle, settings)
      .then((nextReport) => {
        onUpdateArticle({
          ...updatedArticle,
          score: nextReport.totalScore,
          status: nextReport.totalScore >= 80 ? 'qualified' : 'unqualified',
          evaluationReport: nextReport
        });

        setMessages(prev => [
          ...prev,
          {
            id: `apply-eval-${Date.now()}`,
            role: 'assistant',
            content: `📊 **自动重新打分完成！**\nAI 协作者最终评分：**${nextReport.totalScore}分** (${nextReport.totalScore >= 80 ? '🟢 合格' : '🔴 未达标'})。您可以继续编辑或在此对话。`
          }
        ]);
      })
      .catch((err) => {
        setMessages(prev => [
          ...prev,
          {
            id: `apply-eval-err-${Date.now()}`,
            role: 'assistant',
            content: `⚠️ **自动重新评估失败：** ${err.message}。您可以切换到“评分与审计”面板手动运行深度审计。`
          }
        ]);
      })
      .finally(() => {
        setIsAuditing(false);
      });
  };

  const QUICK_COMMANDS = [
    { label: '✍️ 丰富案例', text: '请在文章的适当段落中，增加一到两个具体的实战案例或操作步骤，使内容更加详实。' },
    { label: '💎 精简废话', text: '请检查全文，帮我剔除所有无意义的 AI 废话和车轱辘话（如首尾的空洞客套），使论述更有实干价值。' },
    { label: '🔑 植入次要词', text: `请检查并把次要关键词（${article.secondaryKeywords || '无'}）自然地融入到段落或 H2 标题中。` },
    { label: '📝 润色首尾段', text: '请帮我精修文章的开头引入段和结尾总结段，要求开头建立强烈的读者共鸣，结尾给出强有力的行动号召。' }
  ];

  return (
    <div className="copilot-chat-container">
      <div className="copilot-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span className="robot-icon" style={{ fontSize: '20px' }}>🤖</span>
          <div>
            <h3 style={{ margin: 0, fontSize: '13.5px', fontWeight: '700', color: '#ffffff' }}>AI 写作协作者兼主编</h3>
            <p style={{ margin: 0, fontSize: '11px', color: 'var(--color-text-muted, #9ca3af)' }}>
              当前评分：{article.score !== null ? <strong style={{ color: article.score >= 80 ? '#10b981' : '#f43f5e' }}>{article.score}分</strong> : '待评估'}
            </p>
          </div>
        </div>
        <button 
          className="run-eval-btn"
          onClick={handleManualReScore}
          disabled={loading || isAuditing}
          style={{
            background: 'rgba(99, 102, 241, 0.15)',
            border: '1px solid rgba(99, 102, 241, 0.25)',
            borderRadius: '6px',
            color: '#818cf8',
            fontSize: '11px',
            padding: '5px 12px',
            cursor: 'pointer',
            fontWeight: '600',
            transition: 'all 0.2s',
            outline: 'none'
          }}
          title="运行 AI 写作协作者深度审计打分"
        >
          {isAuditing ? '⏳ 评分中...' : '📊 重新打分'}
        </button>
      </div>

      <div className="copilot-messages-list">
        {messages.map((msg) => {
          const hasMarkdownBlock = msg.role === 'assistant' && extractMarkdown(msg.content);
          return (
            <div key={msg.id} className={`chat-bubble-wrapper ${msg.role}`}>
              <div className="chat-bubble">
                <div className="chat-bubble-meta">
                  {msg.role === 'user' ? '👤 您的要求' : '🤖 AI 协作者'}
                </div>
                <div className="chat-bubble-content">
                  {msg.content.split('\n').map((line, index) => {
                    if (line.startsWith('```') && (line.includes('markdown') || index === msg.content.split('\n').length - 1)) {
                      return null; // Skip markdown wrappers visually if we want, or render code style
                    }
                    return <p key={index}>{line}</p>;
                  })}
                </div>
                
                {hasMarkdownBlock && (
                  <div className="apply-changes-footer">
                    <button 
                      className="apply-btn"
                      onClick={() => handleApplyChanges(msg.content)}
                      title="将 AI 修改的文章覆盖到左侧编辑器"
                    >
                      ⚙️ 一键应用到编辑器
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {loading && (
          <div className="chat-bubble-wrapper assistant loading">
            <div className="chat-bubble">
              <div className="typing-loader">
                <span></span>
                <span></span>
                <span></span>
              </div>
              <p className="loading-text">AI 正在阅读正文并构思修改方案...</p>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="copilot-quick-commands">
        <p className="section-label">💡 快捷优化指令：</p>
        <div className="commands-grid">
          {QUICK_COMMANDS.map((cmd, idx) => (
            <button 
              key={idx} 
              className="quick-cmd-btn"
              onClick={() => handleSendMessage(cmd.text)}
              disabled={loading}
            >
              {cmd.label}
            </button>
          ))}
        </div>
      </div>

      <div className="copilot-input-area">
        <textarea
          value={inputVal}
          onChange={(e) => setInputVal(e.target.value)}
          placeholder="请输入您的修改要求（例如：帮我重写第二节、加段总结...）"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSendMessage();
            }
          }}
          disabled={loading}
        />
        <button 
          className="send-btn" 
          onClick={() => handleSendMessage()}
          disabled={loading || !inputVal.trim()}
        >
          发送
        </button>
      </div>
    </div>
  );
}
