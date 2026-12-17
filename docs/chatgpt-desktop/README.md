# ChatGPT Desktop 客户端（独立子项目说明）

本目录记录 `feature/chatgpt-android-client` 分支中与 Android 客户端配套的跨平台桌面端（[`chatgpt-desktop/`](../../chatgpt-desktop/)）。

- **工程隔离**：完全独立于 KaliDroid 现有 `:app`、`backend/`、`frontend/`，不改动 `main` 分支。
- **技术栈**：Electron 33 + Vite 6 + 无框架 ESM 前端 + `electron-builder`（Windows / macOS / Linux）。
- **接入边界**：仅通过用户自行提供的官方 OpenAI API Key 调用官方兼容接口；本地使用 Electron `safeStorage` 加密保存凭证。
