import type { TreeNode } from "./types";

export interface DocGroup {
  key: string;
  label: string;
  files: TreeNode[];
}

const PREFIX = /^([a-z][a-z0-9]+)-\d/i;

/** 按文件名前缀分组：research-121 → research。无前缀的归入「其他」。 */
export function groupByPrefix(files: TreeNode[]): DocGroup[] {
  const buckets = new Map<string, TreeNode[]>();

  for (const file of files) {
    const match = PREFIX.exec(file.name);
    const key = match ? match[1].toLowerCase() : "_other";
    const list = buckets.get(key) ?? [];
    list.push(file);
    buckets.set(key, list);
  }

  const groups: DocGroup[] = [...buckets.entries()].map(([key, list]) => ({
    key,
    label: key === "_other" ? "其他" : key,
    files: list.sort((a, b) =>
      a.name.localeCompare(b.name, "zh-CN", { numeric: true, sensitivity: "base" }),
    ),
  }));

  // 大类在前，同数量按名称
  groups.sort((a, b) => {
    if (a.key === "_other") return 1;
    if (b.key === "_other") return -1;
    return b.files.length - a.files.length || a.key.localeCompare(b.key);
  });

  return groups;
}

/** 组内显示时去掉前缀，节省横向空间 */
export function stripPrefix(name: string): string {
  return name.replace(/^[a-z][a-z0-9]+-\d+-?/i, "").replace(/\.md$/i, "") || name.replace(/\.md$/i, "");
}

export interface FuzzyResult {
  score: number;
  hits: number[];
}

/**
 * 子序列模糊匹配：查询字符按顺序出现即命中。
 * 连续命中、靠前命中、词首命中加权。
 */
export function fuzzyMatch(text: string, query: string): FuzzyResult | null {
  const haystack = text.toLowerCase();
  const needle = query.toLowerCase().trim();
  if (!needle) return { score: 0, hits: [] };

  const hits: number[] = [];
  let cursor = 0;
  let score = 0;
  let streak = 0;

  for (const char of needle) {
    const found = haystack.indexOf(char, cursor);
    if (found === -1) return null;
    if (found === cursor && hits.length > 0) {
      streak += 1;
      score += 6 + streak * 2;
    } else {
      streak = 0;
      score += 2;
    }
    if (found === 0 || /[\s/\-_.]/.test(haystack[found - 1] ?? "")) score += 8;
    score -= Math.min(6, found - cursor);
    hits.push(found);
    cursor = found + 1;
  }

  // 整体越短越优先
  score += Math.max(0, 24 - Math.floor(haystack.length / 3));
  return { score, hits };
}
