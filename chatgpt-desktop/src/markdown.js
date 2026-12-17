/**
 * Lightweight, XSS-safe Markdown renderer for desktop chat messages.
 */

export function escapeHtml(raw) {
  return String(raw ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function renderMarkdown(markdown) {
  const src = String(markdown ?? "");
  const codeBlocks = [];

  // Extract fenced code blocks first
  const withPlaceholders = src.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_m, lang, code) => {
    const idx = codeBlocks.length;
    const safeLang = escapeHtml(lang || "text");
    const safeCode = escapeHtml(code.replace(/\n$/, ""));
    codeBlocks.push(
      `<div class="code-block"><div class="code-head"><span>${safeLang}</span>` +
        `<button class="copy-code-btn" data-code-idx="${idx}" type="button">复制</button></div>` +
        `<pre><code>${safeCode}</code></pre></div>`
    );
    return `@@CODE_BLOCK_${idx}@@`;
  });

  let html = escapeHtml(withPlaceholders);

  // Inline code
  html = html.replace(/`([^`\n]+)`/g, '<code class="inline-code">$1</code>');
  // Bold & italic
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
  // Headings
  html = html.replace(/^### (.+)$/gm, "<h4>$1</h4>");
  html = html.replace(/^## (.+)$/gm, "<h3>$1</h3>");
  html = html.replace(/^# (.+)$/gm, "<h2>$1</h2>");
  // Bullet lists
  html = html.replace(/^- (.+)$/gm, "<li>$1</li>");
  // Line breaks
  html = html.replace(/\n/g, "<br />");

  // Restore code blocks
  html = html.replace(/@@CODE_BLOCK_(\d+)@@/g, (_m, idx) => codeBlocks[Number(idx)] || "");
  return html;
}
