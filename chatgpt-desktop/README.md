# ChatGPT Desktop 客户端（独立跨平台桌面端）

本目录位于 `110we/KaliDroid-Ops` 仓库的 `feature/chatgpt-android-client` 分支下，是与现有 KaliDroid `:app` / `backend` / `frontend` **完全隔离**的独立桌面客户端（支持 Windows / macOS / Linux）。

## 功能特点
- **中文优先三栏桌面工作区**：左侧项目工作区与历史会话检索、中间流式 Markdown 对话与附件预览、右侧模型/API/本地记忆面板（可折叠、深浅色切换）。
- **官方 API 边界**：仅调用官方 OpenAI Chat Completions API（可配置 Base URL 与 API Key），不使用未授权私有网页接口或 Cookie；未配置 Key 时自动进入本地离线演示模式。
- **桌面安全与便捷能力**：Electron 开启 `contextIsolation: true`、`nodeIntegration: false`、`sandbox: true`；支持系统级 `safeStorage` 加密保存 API Key、`Ctrl/Cmd + Shift + G` 全局唤起、`Ctrl/Cmd + K` 新建会话与一键导出 Markdown。

## 快速运行与打包（Node.js 20+）

```bash
cd chatgpt-desktop
npm install
npm test          # 运行单元测试（SSE 解析、Markdown 防 XSS、状态与安全配置）
npm run build     # 构建前端资源至 dist/
npm start         # 启动 Electron 桌面客户端

# 跨平台打包安装包
npm run dist:win   # Windows (NSIS .exe + portable)
npm run dist:mac   # macOS (.dmg)
npm run dist:linux # Linux (.AppImage / .deb)
```
