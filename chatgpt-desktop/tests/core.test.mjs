import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { buildMessages, parseSseLine } from "../src/api.js";
import { escapeHtml, renderMarkdown } from "../src/markdown.js";
import {
  addMemory,
  addProject,
  createConversation,
  createInitialState,
  deleteConversation,
  exportConversationMarkdown,
} from "../src/store.js";

test("parseSseLine handles standard OpenAI SSE chunks and [DONE]", () => {
  const chunk = parseSseLine(
    'data: {"choices":[{"delta":{"content":"你好，桌面端"}}]}'
  );
  assert.equal(chunk.done, false);
  assert.equal(chunk.delta, "你好，桌面端");

  const done = parseSseLine("data: [DONE]");
  assert.equal(done.done, true);
  assert.equal(done.delta, "");
});

test("buildMessages injects system prompt and local memories cleanly", () => {
  const msgs = buildMessages({
    systemPrompt: "中文助手",
    memories: [{ content: "用户偏好简洁回答" }],
    history: [{ role: "user", content: "你好" }],
  });
  assert.equal(msgs.length, 2);
  assert.equal(msgs[0].role, "system");
  assert.match(msgs[0].content, /用户偏好简洁回答/);
  assert.equal(msgs[1].content, "你好");
});

test("renderMarkdown escapes raw HTML to prevent XSS while rendering code blocks", () => {
  const rendered = renderMarkdown("<script>alert(1)</script>\n```js\nconst x = 1;\n```");
  assert.equal(rendered.includes("<script>"), false);
  assert.equal(rendered.includes("&lt;script&gt;"), true);
  assert.equal(rendered.includes("const x = 1;"), true);
  assert.equal(escapeHtml('a&"b'), "a&amp;&quot;b");
});

test("store supports projects, conversations, memories, and Markdown export", () => {
  const st = createInitialState();
  const proj = addProject(st, "研发项目");
  const conv = createConversation(st, proj.id);
  conv.title = "测试会话";
  conv.messages.push({ role: "user", content: "问题" });
  conv.messages.push({ role: "assistant", content: "回答" });
  addMemory(st, "记住这个偏好");
  assert.equal(st.memories.length, 1);

  const md = exportConversationMarkdown(conv);
  assert.match(md, /# 测试会话/);
  assert.match(md, /回答/);

  deleteConversation(st, conv.id);
  assert.equal(
    st.conversations.some((c) => c.id === conv.id),
    false
  );
});

test("electron main enforces contextIsolation, sandbox, and disables nodeIntegration", () => {
  const mainSrc = fs.readFileSync(
    path.resolve("electron/main.cjs"),
    "utf-8"
  );
  assert.match(mainSrc, /contextIsolation:\s*true/);
  assert.match(mainSrc, /nodeIntegration:\s*false/);
  assert.match(mainSrc, /sandbox:\s*true/);
});
