function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function isSafeUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function renderInline(escaped: string): string {
  let out = escaped.replace(
    /`([^`]+)`/g,
    '<code class="bg-muted rounded px-1 py-0.5 font-mono text-[0.85em]">$1</code>',
  );
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  out = out.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    (_match, label: string, url: string) => {
      const rawUrl = url.replaceAll("&amp;", "&");
      if (!isSafeUrl(rawUrl)) return label;
      return `<a href="${escapeHtml(rawUrl)}" target="_blank" rel="noopener noreferrer" class="underline underline-offset-2">${label}</a>`;
    },
  );
  return out;
}

/**
 * Lightweight, XSS-safe Markdown-to-HTML renderer for assistant replies. Escapes all HTML before
 * applying inline/block formatting.
 */
export function renderAssistantMarkdown(source: string): string {
  const lines = source.replaceAll("\r\n", "\n").split("\n");
  const blocks: string[] = [];
  let inCode = false;
  let codeLines: string[] = [];
  let listType: "ul" | "ol" | null = null;
  let listItems: string[] = [];

  const flushList = () => {
    if (!listType || !listItems.length) return;
    blocks.push(
      `<${listType} class="${listType === "ul" ? "list-disc" : "list-decimal"} space-y-1 pl-5">${listItems
        .map((item) => `<li>${item}</li>`)
        .join("")}</${listType}>`,
    );
    listType = null;
    listItems = [];
  };

  for (const rawLine of lines) {
    if (rawLine.trim().startsWith("```")) {
      flushList();
      if (inCode) {
        blocks.push(
          `<pre class="bg-muted overflow-x-auto rounded-md p-2 font-mono text-xs"><code>${escapeHtml(
            codeLines.join("\n"),
          )}</code></pre>`,
        );
        codeLines = [];
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeLines.push(rawLine);
      continue;
    }

    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushList();
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushList();
      const level = headingMatch[1].length + 2; // h3..h5
      blocks.push(
        `<h${level} class="font-semibold text-sm">${renderInline(escapeHtml(headingMatch[2]))}</h${level}>`,
      );
      continue;
    }

    const ulMatch = trimmed.match(/^[-*]\s+(.+)$/);
    if (ulMatch) {
      if (listType === "ol") flushList();
      listType = "ul";
      listItems.push(renderInline(escapeHtml(ulMatch[1])));
      continue;
    }

    const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      if (listType === "ul") flushList();
      listType = "ol";
      listItems.push(renderInline(escapeHtml(olMatch[1])));
      continue;
    }

    flushList();
    blocks.push(`<p>${renderInline(escapeHtml(trimmed))}</p>`);
  }

  flushList();
  if (inCode && codeLines.length) {
    blocks.push(
      `<pre class="bg-muted overflow-x-auto rounded-md p-2 font-mono text-xs"><code>${escapeHtml(
        codeLines.join("\n"),
      )}</code></pre>`,
    );
  }
  return blocks.join("");
}
