/**
 * Official OpenAI-compatible Chat Completions SSE streaming client.
 * Never uses unauthorized web cookies or private reverse-engineered endpoints.
 */

export const DEFAULT_MODELS = [
  "gpt-4o",
  "gpt-4o-mini",
  "gpt-4.1",
  "gpt-4.1-mini",
  "o3-mini",
];

/**
 * Parse one SSE data line and return text delta (or null if none / done).
 * @param {string} line
 * @returns {{ done: boolean, delta: string }}
 */
export function parseSseLine(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith("data:")) {
    return { done: false, delta: "" };
  }
  const payload = trimmed.slice(5).trim();
  if (payload === "[DONE]") {
    return { done: true, delta: "" };
  }
  try {
    const parsed = JSON.parse(payload);
    const content = parsed?.choices?.[0]?.delta?.content;
    if (typeof content === "string") {
      return { done: false, delta: content };
    }
    if (Array.isArray(content)) {
      const joined = content
        .map((part) => (typeof part?.text === "string" ? part.text : ""))
        .join("");
      return { done: false, delta: joined };
    }
    return { done: false, delta: "" };
  } catch {
    return { done: false, delta: "" };
  }
}

/**
 * Build standard chat messages payload including optional system prompt and memories.
 */
export function buildMessages({ systemPrompt, memories, history }) {
  const out = [];
  const sysParts = [];
  if (systemPrompt && systemPrompt.trim()) {
    sysParts.push(systemPrompt.trim());
  }
  if (Array.isArray(memories) && memories.length > 0) {
    sysParts.push(
      "用户本地记忆：\n" + memories.map((m, i) => `${i + 1}. ${m.content}`).join("\n")
    );
  }
  if (sysParts.length > 0) {
    out.push({ role: "system", content: sysParts.join("\n\n") });
  }
  for (const msg of history) {
    if (msg.role !== "user" && msg.role !== "assistant") continue;
    if (Array.isArray(msg.attachments) && msg.attachments.length > 0) {
      const parts = [{ type: "text", text: msg.content || "" }];
      for (const att of msg.attachments) {
        if (att.dataUrl && att.mime?.startsWith("image/")) {
          parts.push({ type: "image_url", image_url: { url: att.dataUrl } });
        } else if (att.textPreview) {
          parts.push({
            type: "text",
            text: `\n[附件 ${att.name}]\n${att.textPreview}`,
          });
        }
      }
      out.push({ role: msg.role, content: parts });
    } else {
      out.push({ role: msg.role, content: msg.content });
    }
  }
  return out;
}

/**
 * Stream completion from an official OpenAI API endpoint, or simulate in local preview mode.
 */
export async function streamChatCompletion({
  baseUrl,
  apiKey,
  model,
  messages,
  temperature = 0.7,
  signal,
  onDelta,
}) {
  const cleanKey = String(apiKey || "").trim();
  if (!cleanKey) {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    const previewText =
      typeof lastUser?.content === "string" ? lastUser.content : "（包含图片/附件输入）";
    const demoReply =
      `[离线演示模式 · 未配置官方 API Key]\n\n` +
      `已收到你的消息：**${previewText.slice(0, 120)}**\n\n` +
      `请在右侧面板填入官方 OpenAI API Key（默认端点 \`https://api.openai.com/v1\`）以启用真实流式对话。`;
    for (const ch of demoReply) {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      onDelta(ch);
      await new Promise((r) => setTimeout(r, 8));
    }
    return demoReply;
  }

  const endpoint = `${String(baseUrl || "https://api.openai.com/v1").replace(/\/+$/, "")}/chat/completions`;
  const resp = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${cleanKey}`,
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: Number(temperature),
      stream: true,
    }),
    signal,
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    throw new Error(`HTTP ${resp.status}: ${errText.slice(0, 240) || resp.statusText}`);
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let full = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || "";
    for (const line of lines) {
      const parsed = parseSseLine(line);
      if (parsed.done) return full;
      if (parsed.delta) {
        full += parsed.delta;
        onDelta(parsed.delta);
      }
    }
  }
  return full;
}
