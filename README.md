# PotSEO · SEO Matrix Hub

PotSEO 是一套面向独立站和内容团队的 SEO 增长工作台，涵盖选题布局、内容诊断、AI 写作和媒体处理。

[在线体验](https://potseo.com/)

## 功能

| 模块 | 本地入口 |
| --- | --- |
| 从询盘和订单目标倒推关键词与页面布局 | `/seo-planner/` |
| 结合 Google Search Console 数据识别可提升的页面 | `/gsc-boost/` |
| 检查站点页面的 SEO 与 GEO 信号 | `/health-check/` |
| 在编辑器中创作、评估和优化 SEO 内容 | `/writer/` |
| 压缩图片和视频 | `/media/` |
| 从图片提取生成提示词 | `/prompt/` |

## 本地启动

安装 Node.js 24，在仓库根目录执行以下命令。仓库包含前端构建产物，可直接启动。

```sh
npm start
```

打开 [http://localhost:3000](http://localhost:3000)。服务端视频压缩需要 FFmpeg，可将其加入 `PATH`，也可以通过 `FFMPEG_PATH` 指定可执行文件。使用 AI 功能前，在页面的 **API 配置** 中填写自己的服务商凭据。使用写作模块的 GSC 授权功能前，按页面提示配置自己的 Google OAuth 应用。

## 构建与测试

仓库根目录包含主服务和静态工具，React 模块各自维护依赖和构建脚本。修改前端源码后，在对应目录执行 `npm ci` 和 `npm run build`。

- `seo-writer-pwa/` 提供当前写作页面。
- `media-compressor/` 提供媒体工坊。
- `prompt-extractor/` 提供提示词反推。
- `gsc-seo-copilot/` 保留独立 Copilot 源码。主站的 `/copilot/` 入口跳转到 `/writer/`。

在根目录运行 `npm run dev` 可以同时启动主服务及写作、媒体、提示词模块的开发服务。先在这三个模块目录安装依赖。

```sh
npm run test:themes
npm run test:planner
node --test video-target.test.js
```

本地 ChatGPT 桥接模块的独立启动方式见 [桥接文档](chatgpt-local-bridge/README.md)。

## 许可证

项目自有代码使用 [ISC 许可证](LICENSE)。第三方依赖、素材及 PotSEO 品牌分别受各自的许可或权利约束。
