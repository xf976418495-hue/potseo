# PotSEO ChatGPT 本地订阅直连桥接

本工具用于在您的本机运行轻量桥接服务（默认监听 `http://127.0.0.1:19823`），通过 OpenAI 官方 **Sign in with ChatGPT** 本地 OAuth + PKCE 流程，让您在 `https://potseo.com/` 写作系统中直接使用自己的 ChatGPT Plus / Pro 订阅额度。

## 特性
- **零外部依赖**：仅需 Node.js 18+，无需 `npm install`。
- **客户自有账号、本机加密**：OAuth Token 使用 AES-256-GCM 加密保存在您的本机用户目录（`~/.potseo-chatgpt-bridge/`），绝不上传到任何公网服务器。
- **自动适配国内代理**：自动读取 Windows 系统代理或环境变量 `HTTPS_PROXY`，也可在网页端随时配置代理端口（如 Clash `127.0.0.1:7890`）。
- **个人本地中转站**：内置 OpenAI Responses API ↔ `/v1/chat/completions`（含流式 SSE）协议转译。

## 使用方法
1. **Windows**：双击 `start-bridge.bat`。
2. **macOS / Linux**：终端执行 `./start-bridge.sh` 或 `node bridge-server.js --open`。
3. 浏览器会自动打开 PotSEO「ChatGPT 订阅直连」控制台，按页面提示完成授权并点击「一键设为全局写作模型」即可。
