import { DEFAULT_MODELS, buildMessages, streamChatCompletion } from "./api.js";
import { renderMarkdown } from "./markdown.js";
import {
  addMemory,
  addProject,
  createConversation,
  createInitialState,
  deleteConversation,
  exportConversationMarkdown,
} from "./store.js";

const bridge = window.chatgptDesktop || null;
const STORAGE_KEY = "chatgpt_desktop_state_v1";

let state = createInitialState();
let apiKey = "";
let pendingAttachments = [];
let activeAbort = null;

const el = (id) => document.getElementById(id);

async function loadAll() {
  let saved = null;
  if (bridge) {
    saved = await bridge.loadState();
    apiKey = await bridge.loadApiKey();
  } else {
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    } catch {
      saved = null;
    }
  }
  if (saved && Array.isArray(saved.conversations)) {
    state = saved;
  }
  document.body.dataset.theme = state.settings.theme || "dark";
  hydrateControls();
  render();
}

async function persist() {
  if (bridge) {
    await bridge.saveState(state);
  } else {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }
}

function activeConv() {
  return (
    state.conversations.find((c) => c.id === state.activeConversationId) ||
    state.conversations[0]
  );
}

function hydrateControls() {
  const sel = el("modelSelect");
  sel.innerHTML = "";
  for (const m of DEFAULT_MODELS) {
    const opt = document.createElement("option");
    opt.value = m;
    opt.textContent = m;
    sel.appendChild(opt);
  }
  sel.value = state.settings.model || DEFAULT_MODELS[0];
  el("baseUrlInput").value = state.settings.baseUrl || "https://api.openai.com/v1";
  el("apiKeyInput").value = apiKey;
  el("tempInput").value = String(state.settings.temperature ?? 0.7);
  el("tempVal").textContent = String(state.settings.temperature ?? 0.7);
  el("sysPromptInput").value = state.settings.systemPrompt || "";
}

function render() {
  const conv = activeConv();
  el("chatTitle").textContent = conv?.title || "新对话";
  el("modelBadge").textContent = state.settings.model;

  // Projects
  const projEl = el("projectList");
  projEl.innerHTML = "";
  for (const p of state.projects) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = `project-chip${p.id === state.activeProjectId ? " active" : ""}`;
    chip.textContent = p.name;
    chip.onclick = () => {
      state.activeProjectId = p.id;
      const inProj = state.conversations.find((c) => c.projectId === p.id);
      if (inProj) state.activeConversationId = inProj.id;
      persist();
      render();
    };
    projEl.appendChild(chip);
  }

  // Conversations
  const query = el("searchInput").value.trim().toLowerCase();
  const convEl = el("convList");
  convEl.innerHTML = "";
  const filtered = state.conversations.filter(
    (c) =>
      c.projectId === state.activeProjectId &&
      (!query || c.title.toLowerCase().includes(query))
  );
  for (const c of filtered) {
    const row = document.createElement("div");
    row.className = `conv-item${c.id === state.activeConversationId ? " active" : ""}`;
    const title = document.createElement("span");
    title.className = "conv-title";
    title.textContent = c.title;
    row.onclick = () => {
      state.activeConversationId = c.id;
      persist();
      render();
    };
    const del = document.createElement("button");
    del.type = "button";
    del.className = "btn-ghost";
    del.textContent = "×";
    del.onclick = (e) => {
      e.stopPropagation();
      deleteConversation(state, c.id);
      persist();
      render();
    };
    row.append(title, del);
    convEl.appendChild(row);
  }

  // Messages
  const listEl = el("messageList");
  listEl.innerHTML = "";
  if (!conv || conv.messages.length === 0) {
    listEl.innerHTML =
      `<div class="empty-state"><h2>ChatGPT 桌面端</h2>` +
      `<p>中文优先三栏工作区 · 支持官方 OpenAI API 流式对话、项目分区、附件与本地记忆。<br/>` +
      `未填 API Key 时可直接发送体验离线演示模式。</p></div>`;
  } else {
    for (const m of conv.messages) {
      const card = document.createElement("div");
      card.className = `msg ${m.role}`;
      card.innerHTML =
        `<div class="msg-role">${m.role === "user" ? "你" : "ChatGPT"}</div>` +
        `<div class="msg-body">${renderMarkdown(m.content)}</div>`;
      listEl.appendChild(card);
    }
    listEl.scrollTop = listEl.scrollHeight;
  }

  // Attachments
  const attEl = el("attachmentBar");
  attEl.innerHTML = "";
  pendingAttachments.forEach((a, i) => {
    const pill = document.createElement("span");
    pill.className = "att-pill";
    pill.textContent = `${a.name} ×`;
    pill.style.cursor = "pointer";
    pill.onclick = () => {
      pendingAttachments.splice(i, 1);
      render();
    };
    attEl.appendChild(pill);
  });

  // Memories
  const memEl = el("memoryList");
  memEl.innerHTML = "";
  for (const mem of state.memories) {
    const row = document.createElement("div");
    row.className = "memory-item";
    const span = document.createElement("span");
    span.textContent = mem.content;
    const del = document.createElement("button");
    del.type = "button";
    del.className = "btn-ghost";
    del.textContent = "删";
    del.onclick = () => {
      state.memories = state.memories.filter((x) => x.id !== mem.id);
      persist();
      render();
    };
    row.append(span, del);
    memEl.appendChild(row);
  }
}

async function sendPrompt() {
  const input = el("promptInput");
  const text = input.value.trim();
  if (!text && pendingAttachments.length === 0) return;

  const conv = activeConv();
  if (conv.messages.length === 0 && text) {
    conv.title = text.slice(0, 28);
  }
  conv.messages.push({
    role: "user",
    content: text,
    attachments: [...pendingAttachments],
  });
  pendingAttachments = [];
  input.value = "";

  const assistantMsg = { role: "assistant", content: "" };
  conv.messages.push(assistantMsg);
  conv.updatedAt = new Date().toISOString();
  render();

  activeAbort = new AbortController();
  el("stopBtn").hidden = false;
  el("sendBtn").disabled = true;
  el("statusHint").textContent = "正在生成...";

  try {
    const payload = buildMessages({
      systemPrompt: state.settings.systemPrompt,
      memories: state.memories,
      history: conv.messages.slice(0, -1),
    });
    await streamChatCompletion({
      baseUrl: state.settings.baseUrl,
      apiKey,
      model: state.settings.model,
      messages: payload,
      temperature: state.settings.temperature,
      signal: activeAbort.signal,
      onDelta: (chunk) => {
        assistantMsg.content += chunk;
        const bodies = el("messageList").querySelectorAll(".msg.assistant .msg-body");
        const last = bodies[bodies.length - 1];
        if (last) last.innerHTML = renderMarkdown(assistantMsg.content);
        el("messageList").scrollTop = el("messageList").scrollHeight;
      },
    });
    el("statusHint").textContent = "完成";
  } catch (err) {
    if (err.name === "AbortError") {
      el("statusHint").textContent = "已停止生成";
    } else {
      assistantMsg.content += `\n\n> 错误：${err.message}`;
      el("statusHint").textContent = "请求失败";
      render();
    }
  } finally {
    activeAbort = null;
    el("stopBtn").hidden = true;
    el("sendBtn").disabled = false;
    await persist();
  }
}

function bindEvents() {
  el("newChatBtn").onclick = () => {
    createConversation(state, state.activeProjectId);
    persist();
    render();
  };
  el("addProjectBtn").onclick = () => {
    const name = prompt("输入新项目名称：");
    if (!name || !name.trim()) return;
    addProject(state, name);
    createConversation(state, state.activeProjectId);
    persist();
    render();
  };
  el("searchInput").oninput = () => render();
  el("sendBtn").onclick = () => sendPrompt();
  el("stopBtn").onclick = () => activeAbort?.abort();
  el("promptInput").onkeydown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendPrompt();
    }
  };
  el("toggleInspectorBtn").onclick = () => {
    document.querySelector(".workspace").classList.toggle("hide-inspector");
  };
  el("themeBtn").onclick = () => {
    state.settings.theme = state.settings.theme === "dark" ? "light" : "dark";
    document.body.dataset.theme = state.settings.theme;
    persist();
  };
  el("tempInput").oninput = (e) => {
    el("tempVal").textContent = e.target.value;
  };
  el("saveSettingsBtn").onclick = async () => {
    state.settings.model = el("modelSelect").value;
    state.settings.baseUrl = el("baseUrlInput").value.trim() || "https://api.openai.com/v1";
    state.settings.temperature = Number(el("tempInput").value);
    state.settings.systemPrompt = el("sysPromptInput").value;
    apiKey = el("apiKeyInput").value.trim();
    if (bridge) await bridge.saveApiKey(apiKey);
    await persist();
    el("statusHint").textContent = "设置已保存";
    render();
  };
  el("addMemoryBtn").onclick = () => {
    const val = el("memoryInput").value.trim();
    if (!val) return;
    addMemory(state, val);
    el("memoryInput").value = "";
    persist();
    render();
  };
  el("exportBtn").onclick = async () => {
    const conv = activeConv();
    if (!conv) return;
    const md = exportConversationMarkdown(conv);
    if (bridge) {
      await bridge.exportFile(`${conv.title || "chat"}.md`, md);
    } else {
      const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${conv.title || "chat"}.md`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };
  el("fileInput").onchange = async (e) => {
    for (const file of e.target.files || []) {
      if (file.type.startsWith("image/")) {
        const dataUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.readAsDataURL(file);
        });
        pendingAttachments.push({ name: file.name, mime: file.type, dataUrl });
      } else {
        const textPreview = (await file.text()).slice(0, 6000);
        pendingAttachments.push({ name: file.name, mime: file.type, textPreview });
      }
    }
    e.target.value = "";
    render();
  };

  window.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      createConversation(state, state.activeProjectId);
      persist();
      render();
    }
  });
}

bindEvents();
loadAll();
