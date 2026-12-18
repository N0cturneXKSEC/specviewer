import sample from "../../shared/sample-vault.json";
import type { Commit, Doc, Hit, OutlineItem, TreeNode, Vault, VaultOutlineDoc } from "./types";

/**
 * 浏览器预览后端：把 shared/sample-vault.json 当成一个真实文件夹来读。
 * 用途是在没有 Tauri 运行时（`npm run dev`）时完整评审界面；
 * 打包后同样的调用会走 Rust 的文件系统扫描。
 */

interface SampleFile {
  rel: string;
  content: string;
  modified: string;
}

const root = sample.root;
const files = sample.files as SampleFile[];
const byteSize = (text: string) => new TextEncoder().encode(text).length;

function buildTree(list: SampleFile[]): TreeNode[] {
  const nodes: TreeNode[] = [];

  for (const file of list) {
    const parts = file.rel.split("/");
    const name = parts.pop()!;
    let level = nodes;
    let acc = "";
    for (const part of parts) {
      acc = acc ? `${acc}/${part}` : part;
      let dir = level.find((node) => node.dir && node.name === part);
      if (!dir) {
        dir = { name: part, path: `${root}/${acc}`, dir: true, children: [] };
        level.push(dir);
      }
      level = dir.children!;
    }
    level.push({
      name,
      path: `${root}/${file.rel}`,
      dir: false,
      size: byteSize(file.content),
      modified: file.modified,
    });
  }

  const countIn = (node: TreeNode): number => {
    if (!node.dir) return 1;
    const total = (node.children ?? []).reduce((sum, child) => sum + countIn(child), 0);
    node.count = total;
    return total;
  };

  const sort = (list: TreeNode[]) => {
    list.sort((a, b) => {
      if (a.dir !== b.dir) return a.dir ? -1 : 1;
      return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
    });
    list.forEach((node) => node.children && sort(node.children));
  };

  nodes.forEach(countIn);
  sort(nodes);
  return nodes;
}

function clean(text: string): string {
  return text.replace(/[`*_[\]\\]/g, "").trim();
}

function outlineOf(content: string): OutlineItem[] {
  const items: OutlineItem[] = [];
  let fence = false;
  content.split("\n").forEach((line, index) => {
    const trimmed = line.trimStart();
    if (trimmed.startsWith("```")) {
      fence = !fence;
      return;
    }
    if (fence || !trimmed.startsWith("#")) return;
    const level = trimmed.search(/[^#]/);
    if (level < 1 || level > 6) return;
    const text = clean(trimmed.slice(level));
    if (text) items.push({ level, text, line: index + 1 });
  });
  return items;
}

function resolveRel(fromRel: string, href: string): string | null {
  const clean = href.split("#")[0].split("?")[0];
  if (!/\.(md|markdown)$/i.test(clean)) return null;
  let decoded = clean;
  try {
    decoded = decodeURIComponent(clean);
  } catch {
    /* 保留原样 */
  }
  const out = clean.startsWith("/") ? [] : fromRel.split("/").slice(0, -1);
  for (const part of decoded.replace(/^\/+/, "").split("/")) {
    if (part === "..") out.pop();
    else if (part && part !== ".") out.push(part);
  }
  return out.join("/");
}

function backlinksOf(rel: string) {
  const out: { rel: string; name: string; line: number; text: string }[] = [];
  for (const file of files) {
    if (file.rel === rel) continue;
    let fence = false;
    file.content.split("\n").forEach((line, index) => {
      if (line.trimStart().startsWith("```")) fence = !fence;
      if (fence) return;
      const pattern = /\[([^\]]*)\]\(([^)]+)\)/g;
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(line)) !== null) {
        const target = resolveRel(file.rel, match[2]);
        if (target !== rel) continue;
        out.push({
          rel: file.rel,
          name: file.rel.split("/").pop() ?? file.rel,
          line: index + 1,
          text: match[1].trim(),
        });
      }
    });
  }
  return out;
}

function wordCount(content: string): number {
  return (content.match(/[^\s#*`>\-|\[\]()!~]/g) ?? []).length;
}

/** 全库大纲：与 Rust 侧 outlines() 同构 */
function outlineAll(): VaultOutlineDoc[] {
  return files.map((file) => {
    const name = file.rel.split("/").pop() ?? file.rel;
    const first = outlineOf(file.content)[0];
    return {
      rel: file.rel,
      name,
      title: first?.text || name.replace(/\.(md|markdown)$/i, ""),
      outline: outlineOf(file.content),
    };
  });
}

/** 浏览器预览用的假历史：拿当前正文派生两个旧版本 */
function fakeHistory(rel: string): Commit[] {
  const base = Date.parse("2026-11-20T10:00:00Z");
  return [0, 1, 2].map((i) => ({
    sha: `${"0123456789abcdef"[i].repeat(40)}`,
    short: `mock00${i}`,
    date: new Date(base + i * 86_400_000).toISOString().slice(0, 16).replace("T", " "),
    subject: ["初稿", "补充数据表", "统一术语"][i] + `（${rel.split("/").pop()}）`,
  })).reverse();
}

export const mockApi = {
  async pickFolder(): Promise<string | null> {
    return root;
  },

  async scan(path: string): Promise<Vault> {
    return {
      root: path,
      name: path.split(/[\\/]/).pop() ?? path,
      tree: buildTree(files),
      count: files.length,
      words: files.reduce((sum, file) => sum + wordCount(file.content), 0),
      bytes: files.reduce((sum, file) => sum + byteSize(file.content), 0),
    };
  },

  async read(rel: string): Promise<Doc> {
    const file = files.find((item) => item.rel === rel);
    if (!file) throw new Error(`文档不存在：${rel}`);
    const name = rel.split("/").pop() ?? rel;
    const heading = file.content
      .split("\n")
      .find((line) => line.trimStart().startsWith("# "));
    return {
      path: `${root}/${rel}`,
      name,
      rel,
      title: heading ? clean(heading.replace(/^#\s*/, "")) : name.replace(/\.md$/, ""),
      content: file.content,
      size: byteSize(file.content),
      modified: file.modified,
      lines: file.content.split("\n").length,
      words: wordCount(file.content),
      outline: outlineOf(file.content),
      backlinks: backlinksOf(rel),
    };
  },

  async save(rel: string, content: string): Promise<Doc> {
    const file = files.find((item) => item.rel === rel);
    if (!file) throw new Error(`文档不存在：${rel}`);
    file.content = content;
    file.modified = new Date().toISOString();
    return mockApi.read(rel);
  },

  async create(dir: string, name: string, content: string): Promise<string> {
    const clean = name.trim().replace(/\.(md|markdown)$/i, "");
    if (!clean) throw new Error("文件名不能为空");
    const rel = dir ? `${dir}/${clean}.md` : `${clean}.md`;
    if (files.some((file) => file.rel === rel)) throw new Error(`文件已存在：${rel}`);
    files.push({ rel, content, modified: new Date().toISOString() });
    return rel;
  },

  async initRepo(): Promise<string> {
    return "浏览器预览模式不会真的建仓库";
  },

  async commit(rel: string, message: string): Promise<string> {
    return `mock-${message.length}-${rel.length}`;
  },

  async history(rel: string): Promise<Commit[]> {
    return fakeHistory(rel);
  },

  async revision(rel: string, rev: string): Promise<string> {
    const NL = String.fromCharCode(10);
    const file = files.find((f) => f.rel === rel);
    if (!file) throw new Error(`文档不存在：${rel}`);
    // 造一份"旧版"：砍掉后三分之一的行
    const lines = file.content.split(NL);
    const cut = Math.floor(lines.length * 0.66);
    return [`<!-- ${rev} 的旧版本 -->`, ...lines.slice(0, cut)].join(NL);
  },

  async vaultOutline(): Promise<VaultOutlineDoc[]> {
    return outlineAll();
  },

  async search(query: string): Promise<Hit[]> {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    const hits: Hit[] = [];
    for (const file of files) {
      if (hits.length >= 80) break;
      const name = file.rel.split("/").pop() ?? file.rel;
      const lines = file.content.split("\n");
      let matched = false;
      lines.forEach((line, index) => {
        if (hits.length >= 80 || !line.toLowerCase().includes(needle)) return;
        matched = true;
        hits.push({
          path: `${root}/${file.rel}`,
          name,
          rel: file.rel,
          line: index + 1,
          preview: line.trim().slice(0, 160),
          before: index > 0 ? lines[index - 1].trim().slice(0, 90) : "",
        });
      });
      if (!matched && file.rel.toLowerCase().includes(needle)) {
        hits.push({
          path: `${root}/${file.rel}`,
          name,
          rel: file.rel,
          line: 1,
          preview: "（文件名命中）",
          before: "",
        });
      }
    }
    return hits;
  },

  async lastVault(): Promise<string | null> {
    return root;
  },
};
