export interface TreeNode {
  name: string;
  path: string;
  dir: boolean;
  children?: TreeNode[];
  size?: number;
  modified?: string;
  count?: number;
}

export interface Vault {
  root: string;
  name: string;
  tree: TreeNode[];
  count: number;
  words: number;
  bytes: number;
}

export interface OutlineItem {
  level: number;
  text: string;
  line: number;
}

/** 一次 git 提交（按文档过滤后） */
export interface Commit {
  sha: string;
  short: string;
  date: string;
  subject: string;
}

/** 全库大纲的一项：一篇文档的标题与各级 heading */
export interface VaultOutlineDoc {
  rel: string;
  name: string;
  title: string;
  outline: OutlineItem[];
}

export interface Backlink {
  rel: string;
  name: string;
  line: number;
  text: string;
}

export interface Doc {
  path: string;
  name: string;
  rel: string;
  title: string;
  content: string;
  size: number;
  modified: string;
  lines: number;
  words: number;
  outline: OutlineItem[];
  backlinks: Backlink[];
}

export interface Hit {
  path: string;
  name: string;
  rel: string;
  line: number;
  preview: string;
  before: string;
}

const BACKSLASH = String.fromCharCode(92);

/** 扁平化目录树，供搜索与键盘上下移动使用 */
export function flatten(nodes: TreeNode[], acc: TreeNode[] = []): TreeNode[] {
  for (const node of nodes) {
    if (!node.dir) acc.push(node);
  }
  for (const node of nodes) {
    if (node.dir && node.children) flatten(node.children, acc);
  }
  return acc;
}

/** 绝对路径 → 相对库根的路径（统一正斜杠） */
export function relOf(path: string, root: string): string {
  const rest = path.slice(root.length).split(BACKSLASH).join("/");
  return rest.replace(/^\/+/, "");
}

export function parentDir(rel: string): string {
  const parts = rel.split("/");
  parts.pop();
  return parts.join("/");
}

/** 路径里除文件名外的部分，用于面包屑 */
export function crumbs(rel: string): string[] {
  return rel.split("/").filter(Boolean).slice(0, -1);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

const SPECIAL = "^$.*+?()[]{}|" + BACKSLASH;

export function escapeRegExp(text: string): string {
  let out = "";
  for (const ch of text) {
    if (SPECIAL.includes(ch)) out += BACKSLASH;
    out += ch;
  }
  return out;
}
