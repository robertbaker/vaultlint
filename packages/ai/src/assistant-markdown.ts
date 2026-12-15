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
    if (parsed.username || parsed.password) return false;
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function formatEmphasis(escaped: string): string {
  return escaped
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");
}

function renderInline(raw: string): string {
  const slots: string[] = [];
  const hold = (html: string) => {
    const idx = slots.length;
    slots.push(html);
    return `\uE000${idx}\uE000`;
  };

  let out = raw.replaceAll("\uE000", "");
  out = out.replace(/`([^`]+)`/g, (_match, code: string) =>
    hold(
      `<code class="bg-muted rounded px-1 py-0.5 font-mono text-[0.85em]">${escapeHtml(code)}</code>`,
    ),
  );
  out = out.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    (_match, label: string, url: string) => {
      const renderedLabel = formatEmphasis(escapeHtml(label));
      if (!isSafeUrl(url)) return hold(renderedLabel);
      return hold(
        `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" class="underline underline-offset-2">${renderedLabel}</a>`,
      );
    },
  );
  out = formatEmphasis(escapeHtml(out));
  return out.replace(/\uE000(\d+)\uE000/g, (_match, index: string) => slots[Number(index)] ?? "");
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
        `<h${level} class="font-semibold text-sm">${renderInline(headingMatch[2])}</h${level}>`,
      );
      continue;
    }

    const ulMatch = trimmed.match(/^[-*]\s+(.+)$/);
    if (ulMatch) {
      if (listType === "ol") flushList();
      listType = "ul";
      listItems.push(renderInline(ulMatch[1]));
      continue;
    }

    const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      if (listType === "ul") flushList();
      listType = "ol";
      listItems.push(renderInline(olMatch[1]));
      continue;
    }

    flushList();
    blocks.push(`<p>${renderInline(trimmed)}</p>`);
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
