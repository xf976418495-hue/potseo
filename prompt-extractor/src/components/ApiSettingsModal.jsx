import React, { useState, useEffect } from 'react';
import { getGlobalApiSettings, saveGlobalApiSettings } from '../utils/promptApi';

export default function ApiSettingsModal({ isOpen, onClose }) {
  const [providerType, setProviderType] = useState('gemini');
  const [apiKey, setApiKey] = useState('');
  const [apiBaseUrl, setApiBaseUrl] = useState('');
  const [modelName, setModelName] = useState('gemini-2.5-flash');
  const [saveStatus, setSaveStatus] = useState(null);

  useEffect(() => {
    if (isOpen) {
      const current = getGlobalApiSettings();
      setProviderType(current.providerType);
      setApiKey(current.apiKey);
      setApiBaseUrl(current.apiBaseUrl);
      setModelName(current.modelName);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = (e) => {
    e.preventDefault();
    const success = saveGlobalApiSettings({
      providerType,
      apiKey,
      apiBaseUrl,
      modelName
    });

    if (success) {
      setSaveStatus('✓ API 配置已成功全局保存！所有模块即刻生效。');
      setTimeout(() => {
        setSaveStatus(null);
        onClose();
      }, 1200);
    } else {
      setSaveStatus('✕ 保存配置失败，请检查浏览器 LocalStorage 权限。');
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0, 0, 0, 0.7)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
      <div className="glass-panel" style={{ width: '100%', maxWidth: '520px', padding: '28px', border: '1.5px solid var(--color-border)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <h2 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--color-text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            ⚙️ 全局 AI API 配置中心
          </h2>
          <button type="button" style={{ background: 'transparent', border: 'none', color: 'var(--color-text-sub)', fontSize: '20px', cursor: 'pointer' }} onClick={onClose}>
            ✕
          </button>
        </div>

        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: 'var(--color-text-muted)', marginBottom: '6px' }}>
              模型服务商 (AI Provider)
            </label>
            <select
              className="select-control"
              style={{ width: '100%', padding: '10px 12px' }}
              value={providerType}
              onChange={(e) => {
                const val = e.target.value;
                setProviderType(val);
                const saved = getGlobalApiSettings(val);
                setApiKey(saved.apiKey);
                setApiBaseUrl(saved.apiBaseUrl);
                setModelName(saved.modelName);
              }}
            >
              <option value="gemini">Google Gemini (多模态推荐, 极其稳定)</option>
              <option value="openai">OpenAI (GPT-4o / GPT-4o-mini)</option>
              <option value="grok">xAI Grok (Grok-Vision / Grok 2.0)</option>
              <option value="zhipu">智谱 AI (GLM 视觉模型)</option>
              <option value="qwen">通义千问 (请选择视觉模型)</option>
              <option value="deepseek">DeepSeek (需支持视觉的接口)</option>
              <option value="agnes">Agnes AI</option>
              <option value="custom">Custom OpenAI 兼容中转接口 (OneAPI/NewAPI)</option>
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: 'var(--color-text-muted)', marginBottom: '6px' }}>
              API Key (秘钥)
            </label>
            <input
              type="password"
              placeholder="请输入对应 AI 服务商的 API Key (AI-xxxx)"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', background: 'var(--color-surface-card)', border: '1px solid var(--color-border)', color: 'var(--color-text-main)', fontSize: '13.5px', outline: 'none' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: 'var(--color-text-muted)', marginBottom: '6px' }}>
              模型名称 (Model Name)
            </label>
            <input
              type="text"
              placeholder="例如: gemini-2.5-flash, gpt-4o-mini, grok-4.5"
              value={modelName}
              onChange={(e) => setModelName(e.target.value)}
              style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', background: 'var(--color-surface-card)', border: '1px solid var(--color-border)', color: 'var(--color-text-main)', fontSize: '13.5px', outline: 'none' }}
            />
            {providerType === 'zhipu' && <p style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>反推需要视觉模型。首页选择文本 GLM 模型时，这里自动使用 glm-4.6v-flash。</p>}
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: 'var(--color-text-muted)', marginBottom: '6px' }}>
              自定义 Proxy/Base URL (选填)
            </label>
            <input
              type="text"
              placeholder="默认留空即可。仅中转站需填写，如 https://api.openai-proxy.com"
              value={apiBaseUrl}
              onChange={(e) => setApiBaseUrl(e.target.value)}
              style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', background: 'var(--color-surface-card)', border: '1px solid var(--color-border)', color: 'var(--color-text-main)', fontSize: '13.5px', outline: 'none' }}
            />
          </div>

          {saveStatus && (
            <div style={{ fontSize: '13px', padding: '10px', borderRadius: '8px', background: 'rgba(16, 185, 129, 0.2)', color: '#34d399', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
              {saveStatus}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px' }}>
            <button type="button" className="btn-secondary" onClick={onClose}>
              取消
            </button>
            <button type="submit" className="btn-primary">
              💾 保存并应用于全站
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
