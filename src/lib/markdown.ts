import { marked } from "marked";

marked.use({
  gfm: true,
  breaks: true,
});

const SCRIPT = /<script[\s\S]*?<\/script>/gi;
const EVENT_ATTR = /\son\w+="[^"]*"/gi;
const JS_HREF = /href="javascript:[^"]*"/gi;

/**
 * 本地文档渲染：内容由使用者本人编写，仍做一次轻量清洗，
 * 避免粘贴外部文档时把脚本带进 WebView。
 */
export function renderMarkdown(source: string): string {
  const html = marked.parse(source ?? "", { async: false }) as string;
  return html.replace(SCRIPT, "").replace(EVENT_ATTR, "").replace(JS_HREF, 'href="#"');
}

/** 从正文提取标题，用于详情页右侧大纲（只取 h2）。 */
export function outline(source: string): { text: string; id: number }[] {
  return (source ?? "")
    .split("\n")
    .map((line, index) => ({ line: line.trim(), id: index }))
    .filter(({ line }) => /^##\s+\S/.test(line))
    .map(({ line, id }) => ({ text: line.replace(/^##\s+/, "").trim(), id }));
}

export function plainText(source: string, limit = 220): string {
  const text = (source ?? "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#>*|`\-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}
