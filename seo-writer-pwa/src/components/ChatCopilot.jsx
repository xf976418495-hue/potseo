import React, { useState, useEffect, useRef } from 'react';
import { callAICopilotChat } from '../utils/evaluationService';

export default function ChatCopilot({ article, settings, onUpdateArticle, onSendToHealthCheck }) {
  const [messages, setMessages] = useState([]);
  const [inputVal, setInputVal] = useState('');
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef(null);

  const hasConfiguredKey = () => {
    const providerType = settings?.apiType || 'gemini';
    const cfg = settings?.providers?.[providerType];
    if (providerType === 'custom' && cfg?.apiFormat === 'custom_http') {
      return Boolean(cfg?.customUrl);
    }
    return Boolean(cfg?.apiKey && cfg.apiKey.trim().length > 3);
  };

  useEffect(() => {
    const hc = article.healthCheckSummary;
    const hasHcScore = article.score !== null && article.score !== undefined;

    let welcomeContent = `👋 您好！我是您的 **AI 写作协作者兼主编**，已加载当前文章 \`“${article.title || '无标题文章'}”\` 的完整上下文。\n\n您可以：\n1. 在下方输入任意改稿要求（如：*“帮我重写开头段，前 80 字直接给出核心结论”* 或 *“补充一张 Markdown 对比表”*）。\n2. 点击下方**快捷优化指令**一键精修。\n3. 收到改写方案后点击 **【⚙️ 一键应用到编辑器】** 直接替换正文，再点击右上角 **【🛡️ 单篇深度健检】** 核验提分结果！\n\n---\n`;

    if (hasHcScore && hc) {
      const badge = article.score >= 64 ? '🟢 通过' : article.score >= 38 ? '🟡 留意' : '🔴 先改';
      welcomeContent += `### 🛡️ 最近一次全站健检单篇评分：**${article.score} / 100** (${badge})${article.healthCheckDirty ? ' · *文稿已修改，建议复检*' : ''}\n`;
      if (hc.citabilityScore !== undefined && hc.citabilityScore !== null) {
        welcomeContent += `- 📐 **章节可提取度**：${hc.citabilityScore} / 100（无出处数字不加分）\n`;
      }
      if (hc.verifyCount) {
        welcomeContent += `- 🔍 **待人工核验项**：${hc.verifyCount} 项\n`;
      }
      if (hc.summary) {
        welcomeContent += `- 💡 **健检总评**：${hc.summary}\n`;
      }
      if (Array.isArray(hc.quickWins) && hc.quickWins.length > 0) {
        welcomeContent += `\n#### ⚡ 待执行的 5 分钟快赢建议：\n${hc.quickWins.map(item => `- ${item}`).join('\n')}`;
      }
    } else if (!hasConfiguredKey()) {
      welcomeContent += `⚠️ **尚未配置大模型 API Key**：请点击页面最上方全局导航栏的 **「API 配置」** 设置主站模型，即可启用 AI 对话改稿与单篇 GEO 编辑评分。`;
    } else {
      welcomeContent += `💡 写完初稿后，随时点击右上角 **「🛡️ 单篇深度健检」**，即可联动全站健检引擎执行 **GEO 编辑评分 + 技术证据 + 待核验项** 三栏诊断。`;
    }

    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        content: welcomeContent
      }
    ]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [article.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleSendMessage = async (textToSend) => {
    const text = textToSend || inputVal.trim();
    if (!text) return;

    if (!hasConfiguredKey()) {
      if (window.openGlobalApiModal) {
        window.openGlobalApiModal();
      } else {
        alert('请先点击右上角「API 配置」设置大模型密钥。');
      }
      return;
    }

    if (!textToSend) setInputVal('');

    const newMsg = { id: Date.now().toString(), role: 'user', content: text };
    const updatedMessages = [...messages, newMsg];
    setMessages(updatedMessages);
    setLoading(true);

    try {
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

  const extractMarkdown = (text) => {
    const match = text.match(/```(?:markdown)?\n([\s\S]*?)\n```/i);
    return match ? match[1] : null;
  };

  const handleApplyChanges = (text) => {
    const extracted = extractMarkdown(text);
    const contentToApply = extracted || text;

    const titleMatch = contentToApply.match(/^#\s+(.+)$/m);
    const newTitle = titleMatch ? titleMatch[1].trim() : article.title;

    onUpdateArticle({
      ...article,
      title: newTitle,
      content: contentToApply
    });

    setMessages(prev => [
      ...prev,
      {
        id: `apply-${Date.now()}`,
        role: 'assistant',
        content: `⚙️ **修改已应用到左侧编辑器！** 您可以点击右上角 **「🛡️ 单篇深度健检」** 前往全站健检面板核验最新三栏得分。`
      }
    ]);
  };

  const QUICK_COMMANDS = [
    ...(article.healthCheckSummary?.quickWins?.length
      ? [{ label: '🎯 按健检快赢建议改稿', text: `请严格对照以下全站健检给出的快赢建议改写本文（严禁编造无出处统计数字，需真实测试数据处标 [TODO]）：\n${article.healthCheckSummary.quickWins.map((w, i) => `${i + 1}. ${w}`).join('\n')}` }]
      : []),
    { label: '⚡ Answer-First 改写', text: '请按 GEO 引用规范优化各 H2/H3 章节开头：每个章节前 1~2 句直接给出明确结论或定义，并补充一张横向对比 Markdown 表格（严禁捏造统计数字）。' },
    { label: '✍️ 补齐适用边界', text: '请为文中的核心方案补充明确的适用场景、不适用边界（Trade-offs）与实操注意事项，需人工实测的数据用 [TODO] 占位。' },
    { label: '💎 剔除 AI 水文套话', text: '请检查全文，删除“在当今快节奏时代”“值得注意的是”“总而言之”“研究表明”等无出处套话，使论述精炼果断。' },
    { label: '🔑 自然融入副关键词', text: `请检查并将次要关键词（${article.secondaryKeywords || '请根据主题自动提炼相关词'}）自然地融入到小标题或段落中，避免生硬堆砌。` }
  ];

  return (
    <div className="copilot-chat-container">
      <div className="copilot-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span className="robot-icon" style={{ fontSize: '18px' }}>🤖</span>
          <div>
            <h3 style={{ margin: 0, fontSize: '13px', fontWeight: '700' }}>AI 写作协作者兼主编</h3>
            <p style={{ margin: 0, fontSize: '11px', color: 'var(--color-text-muted, #9ca3af)' }}>
              健检评分：{article.score !== null && article.score !== undefined ? (
                <strong style={{ color: article.score >= 64 ? '#10b981' : article.score >= 38 ? '#eab308' : '#f43f5e' }}>
                  {article.score} / 100{article.healthCheckDirty ? ' (待复检)' : ''}
                </strong>
              ) : '尚未送检'}
            </p>
          </div>
        </div>
        {onSendToHealthCheck && (
          <button
            type="button"
            className="run-eval-btn"
            onClick={onSendToHealthCheck}
            disabled={loading}
            style={{
              background: 'rgba(16, 200, 118, 0.15)',
              border: '1px solid rgba(16, 200, 118, 0.35)',
              borderRadius: '6px',
              color: '#10c876',
              fontSize: '11.5px',
              padding: '5px 12px',
              cursor: 'pointer',
              fontWeight: '700'
            }}
          >
            🛡️ 单篇深度健检 ↗
          </button>
        )}
      </div>

      <div className="copilot-messages-list">
        {messages.map((msg) => {
          const hasMarkdownBlock = msg.role === 'assistant' && extractMarkdown(msg.content);
          const lines = msg.content.split('\n');
          return (
            <div key={msg.id} className={`chat-bubble-wrapper ${msg.role}`}>
              <div className="chat-bubble">
                <div className="chat-bubble-meta">
                  {msg.role === 'user' ? '👤 您的指令' : '🤖 AI 协作者'}
                </div>
                <div className="chat-bubble-content">
                  {lines.map((line, index) => {
                    if (line.startsWith('```') && (line.includes('markdown') || index === lines.length - 1)) {
                      return null;
                    }
                    return <p key={index}>{line}</p>;
                  })}
                </div>

                {hasMarkdownBlock && (
                  <div className="apply-changes-footer">
                    <button
                      className="apply-btn"
                      onClick={() => handleApplyChanges(msg.content)}
                      title="将 AI 修改后的完整文章覆盖到左侧编辑器"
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
          placeholder="输入改稿要求（如：把第二节改成对比表、精简导语... Enter 发送）"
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
