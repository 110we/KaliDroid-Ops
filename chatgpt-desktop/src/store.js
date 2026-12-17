/**
 * Pure local state store for ChatGPT Desktop (conversations, projects, memories, settings).
 */

export function createId(prefix = "id") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createInitialState() {
  const defaultProject = {
    id: "proj_default",
    name: "默认工作区",
    createdAt: new Date().toISOString(),
  };
  const welcomeConv = {
    id: createId("conv"),
    projectId: defaultProject.id,
    title: "新对话",
    pinned: false,
    messages: [],
    updatedAt: new Date().toISOString(),
  };
  return {
    version: 1,
    activeProjectId: defaultProject.id,
    activeConversationId: welcomeConv.id,
    projects: [defaultProject],
    conversations: [welcomeConv],
    memories: [],
    settings: {
      baseUrl: "https://api.openai.com/v1",
      model: "gpt-4o-mini",
      temperature: 0.7,
      systemPrompt: "你是运行在桌面客户端中的中文优先智能助手，回答清晰、准确、简洁。",
      language: "zh-CN",
      theme: "dark",
    },
  };
}

export function addProject(state, name) {
  const clean = String(name || "").trim();
  if (!clean) throw new Error("project name cannot be empty");
  const proj = { id: createId("proj"), name: clean, createdAt: new Date().toISOString() };
  state.projects.push(proj);
  state.activeProjectId = proj.id;
  return proj;
}

export function createConversation(state, projectId = state.activeProjectId) {
  const conv = {
    id: createId("conv"),
    projectId: projectId || "proj_default",
    title: "新对话",
    pinned: false,
    messages: [],
    updatedAt: new Date().toISOString(),
  };
  state.conversations.unshift(conv);
  state.activeConversationId = conv.id;
  return conv;
}

export function deleteConversation(state, convId) {
  state.conversations = state.conversations.filter((c) => c.id !== convId);
  if (state.activeConversationId === convId) {
    if (state.conversations.length === 0) {
      createConversation(state, state.activeProjectId);
    } else {
      state.activeConversationId = state.conversations[0].id;
    }
  }
}

export function addMemory(state, content) {
  const clean = String(content || "").trim();
  if (!clean) throw new Error("memory cannot be empty");
  const item = { id: createId("mem"), content: clean, createdAt: new Date().toISOString() };
  state.memories.unshift(item);
  return item;
}

export function exportConversationMarkdown(conv) {
  const lines = [`# ${conv.title}`, "", `导出时间：${new Date().toISOString()}`, ""];
  for (const m of conv.messages) {
    const label = m.role === "user" ? "用户" : "ChatGPT";
    lines.push(`## ${label}`, "", m.content, "");
  }
  return lines.join("\n");
}
