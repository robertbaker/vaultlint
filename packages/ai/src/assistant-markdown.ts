import { renderAssistantMarkdown as render } from "@r5industries/assistant-core";

const CLASSES = {
  h: "font-semibold text-sm",
  ul: "list-disc space-y-1 pl-5",
  ol: "list-decimal space-y-1 pl-5",
  a: "underline underline-offset-2",
  code: "bg-muted rounded px-1 py-0.5 font-mono text-[0.85em]",
  pre: "bg-muted overflow-x-auto rounded-md p-2 font-mono text-xs",
  table: "w-full border-collapse text-xs",
  th: "border-border border-b px-2 py-1 text-start font-semibold",
  td: "border-border border-b px-2 py-1 align-top",
};

/** XSS-safe Markdown-to-HTML for assistant replies, with the Web UI's Tailwind classes. */
export function renderAssistantMarkdown(source: string): string {
  return render(source, { classes: CLASSES });
}
