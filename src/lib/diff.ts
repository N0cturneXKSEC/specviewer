/** 行级 diff：先裁掉公共前后缀，再对中间段做 LCS。纯函数，不碰 DOM。 */

export type DiffKind = "ctx" | "add" | "del";

export interface DiffLine {
  kind: DiffKind;
  text: string;
  /** 旧版行号；新增行为 null */
  a: number | null;
  /** 新版行号；删除行为 null */
  b: number | null;
}

export interface DiffResult {
  lines: DiffLine[];
  added: number;
  removed: number;
  /** 文档太大时放弃精细对齐，把中段整块标成改动 */
  coarse: boolean;
}

/** 超过这个单元格数就退化成粗粒度 diff，避免大文件卡住主线程 */
const MAX_CELLS = 4_000_000;

const splitLines = (text: string) => text.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n");

export function diffLines(before: string, after: string): DiffResult {
  const a = splitLines(before);
  const b = splitLines(after);

  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;

  let tail = 0;
  while (
    tail < a.length - head &&
    tail < b.length - head &&
    a[a.length - 1 - tail] === b[b.length - 1 - tail]
  ) {
    tail++;
  }

  const midA = a.slice(head, a.length - tail);
  const midB = b.slice(head, b.length - tail);
  const lines: DiffLine[] = [];
  let added = 0;
  let removed = 0;

  for (let i = 0; i < head; i++) {
    lines.push({ kind: "ctx", text: a[i], a: i + 1, b: i + 1 });
  }

  const coarse = (midA.length + 1) * (midB.length + 1) > MAX_CELLS;

  if (coarse || midA.length === 0 || midB.length === 0) {
    midA.forEach((text, i) => {
      lines.push({ kind: "del", text, a: head + i + 1, b: null });
      removed++;
    });
    midB.forEach((text, i) => {
      lines.push({ kind: "add", text, a: null, b: head + i + 1 });
      added++;
    });
  } else {
    const n = midA.length;
    const m = midB.length;
    const width = m + 1;
    // dp[i][j] = midA[i..] 与 midB[j..] 的最长公共子序列长度
    const dp = new Uint32Array((n + 1) * width);
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i * width + j] =
          midA[i] === midB[j]
            ? dp[(i + 1) * width + j + 1] + 1
            : Math.max(dp[(i + 1) * width + j], dp[i * width + j + 1]);
      }
    }

    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (midA[i] === midB[j]) {
        lines.push({ kind: "ctx", text: midA[i], a: head + i + 1, b: head + j + 1 });
        i++;
        j++;
      } else if (dp[(i + 1) * width + j] >= dp[i * width + j + 1]) {
        lines.push({ kind: "del", text: midA[i], a: head + i + 1, b: null });
        removed++;
        i++;
      } else {
        lines.push({ kind: "add", text: midB[j], a: null, b: head + j + 1 });
        added++;
        j++;
      }
    }
    for (; i < n; i++) {
      lines.push({ kind: "del", text: midA[i], a: head + i + 1, b: null });
      removed++;
    }
    for (; j < m; j++) {
      lines.push({ kind: "add", text: midB[j], a: null, b: head + j + 1 });
      added++;
    }
  }

  const tailStartA = a.length - tail;
  for (let k = 0; k < tail; k++) {
    lines.push({
      kind: "ctx",
      text: a[tailStartA + k],
      a: tailStartA + k + 1,
      b: b.length - tail + k + 1,
    });
  }

  return { lines, added, removed, coarse };
}

export type Row = DiffLine | { kind: "gap"; count: number };

/** 只保留改动行前后各 context 行，其余折成「N 行未变」 */
export function collapse(diff: DiffLine[], context = 3): Row[] {
  const keep = new Array(diff.length).fill(false);
  diff.forEach((line, i) => {
    if (line.kind === "ctx") return;
    const from = Math.max(0, i - context);
    const to = Math.min(diff.length - 1, i + context);
    for (let k = from; k <= to; k++) keep[k] = true;
  });

  const rows: Row[] = [];
  let hidden = 0;
  diff.forEach((line, i) => {
    if (keep[i]) {
      if (hidden > 0) {
        rows.push({ kind: "gap", count: hidden });
        hidden = 0;
      }
      rows.push(line);
    } else {
      hidden++;
    }
  });
  if (hidden > 0) rows.push({ kind: "gap", count: hidden });
  return rows;
}
