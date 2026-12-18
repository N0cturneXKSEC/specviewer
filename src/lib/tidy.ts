/**
 * Markdown 格式规整。保守规则，只动空白与表格对齐，不改写正文内容：
 * 行尾空白、连续空行、标题井号后空格、列表符号后空格、表格竖线对齐。
 * 代码块（``` / ~~~）内部一律原样保留。
 */

export interface TidyReport {
  trailing: number;
  blanks: number;
  headings: number;
  lists: number;
  tables: number;
}

export function tidyMarkdown(source: string): { text: string; report: TidyReport } {
  const report: TidyReport = { trailing: 0, blanks: 0, headings: 0, lists: 0, tables: 0 };
  const lines = source.split("\n");
  const out: string[] = [];
  let fence: string | null = null;

  for (const raw of lines) {
    const fenceMatch = /^\s*(```+|~~~+)/.exec(raw);
    if (fenceMatch) {
      if (fence === null) fence = fenceMatch[1][0];
      else if (raw.trim().startsWith(fence)) fence = null;
      out.push(raw.replace(/[ \t]+$/, ""));
      continue;
    }
    if (fence !== null) {
      out.push(raw);
      continue;
    }

    let line = raw;
    // 行尾恰好两个空格是 Markdown 硬换行语法，必须保留；其余去掉，三个以上归一成两个
    const tail = /[ \t]+$/.exec(line);
    if (tail) {
      const spaces = tail[0];
      const keep = spaces.length >= 2 ? "  " : "";
      const fixed = line.slice(0, line.length - spaces.length) + keep;
      if (fixed !== line) report.trailing += 1;
      line = fixed;
    }

    const heading = /^(#{1,6})(\s*)(.*)$/.exec(line);
    if (heading) {
      const fixed = `${heading[1]} ${heading[3].trim()}`;
      if (fixed !== line) report.headings += 1;
      line = fixed;
    } else {
      const bullet = /^([ \t]*)([-*+])([ \t]+)(.*)$/.exec(line);
      if (bullet && bullet[4].trim() !== "") {
        const indent = bullet[1].replace(/\t/g, "  ");
        const fixed = `${indent}${bullet[2]} ${bullet[4].trim()}`;
        if (fixed !== line) report.lists += 1;
        line = fixed;
      }
    }

    out.push(line);
  }

  const aligned = alignTables(out, report);

  // 连续空行压成一个
  const compact: string[] = [];
  let blanks = 0;
  for (const line of aligned) {
    if (line.trim() === "") {
      blanks += 1;
      if (blanks > 1) {
        report.blanks += 1;
        continue;
      }
    } else {
      blanks = 0;
    }
    compact.push(line);
  }

  // 去掉首尾多余空行
  while (compact.length > 0 && compact[0].trim() === "") compact.shift();
  while (compact.length > 0 && compact[compact.length - 1].trim() === "") compact.pop();

  return { text: compact.join("\n") + "\n", report };
}

function alignTables(lines: string[], report: TidyReport): string[] {
  const out: string[] = [];
  let fence: string | null = null;
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const fenceMatch = /^\s*(```+|~~~+)/.exec(line);
    if (fenceMatch) {
      if (fence === null) fence = fenceMatch[1][0];
      else if (line.trim().startsWith(fence)) fence = null;
      out.push(line);
      i += 1;
      continue;
    }

    const isRow = /^\s*\|.*\|\s*$/.test(line);
    const isDivider = i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1]);
    if (fence === null && isRow && isDivider) {
      const block: string[] = [];
      let j = i;
      while (j < lines.length && /^\s*\|/.test(lines[j])) {
        block.push(lines[j]);
        j += 1;
      }
      const before = block.join("\n");
      const after = formatTable(block);
      if (after.join("\n") !== before) report.tables += 1;
      out.push(...after);
      i = j;
      continue;
    }

    out.push(line);
    i += 1;
  }

  return out;
}

function splitCells(row: string): string[] {
  return row
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function formatTable(block: string[]): string[] {
  if (block.length < 2) return block;
  const rows = block.map(splitCells);
  const columns = Math.max(...rows.map((row) => row.length));

  const alignOf = (cell: string): "left" | "right" | "center" => {
    const left = cell.startsWith(":");
    const right = cell.endsWith(":");
    if (left && right) return "center";
    if (right) return "right";
    return "left";
  };
  const aligns = Array.from({ length: columns }, (_, c) => alignOf(rows[1][c] ?? ""));

  const widths = Array.from({ length: columns }, (_, c) =>
    Math.max(
      3,
      ...rows.map((row, r) => (r === 1 ? 3 : displayWidth(row[c] ?? ""))),
    ),
  );

  return rows.map((row, r) => {
    if (r === 1) {
      return (
        "|" +
        widths
          .map((width, c) => {
            const align = aligns[c];
            const head = row[c] ?? "";
            if (align === "center") return ":" + "-".repeat(Math.max(1, width - 2)) + ":";
            if (align === "right") return "-".repeat(Math.max(1, width - 1)) + ":";
            if (head.startsWith(":")) return ":" + "-".repeat(Math.max(1, width - 1));
            return "-".repeat(width);
          })
          .map((cell) => ` ${cell} `)
          .join("|") +
        "|"
      );
    }

    return (
      "|" +
      widths
        .map((width, c) => {
          const cell = row[c] ?? "";
          const pad = Math.max(0, width - displayWidth(cell));
          const align = aligns[c];
          if (align === "right") return ` ${" ".repeat(pad)}${cell} `;
          if (align === "center") {
            const left = Math.floor(pad / 2);
            return ` ${" ".repeat(left)}${cell}${" ".repeat(pad - left)} `;
          }
          return ` ${cell}${" ".repeat(pad)} `;
        })
        .join("|") +
      "|"
    );
  });
}

/** 中日韩全角字符按 2 列宽计算，表格才对得齐 */
export function displayWidth(text: string): number {
  let width = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    const wide =
      (code >= 0x1100 && code <= 0x115f) ||
      (code >= 0x2e80 && code <= 0x303e) ||
      (code >= 0x3041 && code <= 0x33ff) ||
      (code >= 0x3400 && code <= 0x4dbf) ||
      (code >= 0x4e00 && code <= 0x9fff) ||
      (code >= 0xa000 && code <= 0xa4cf) ||
      (code >= 0xac00 && code <= 0xd7a3) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xfe30 && code <= 0xfe6f) ||
      (code >= 0xff00 && code <= 0xff60) ||
      (code >= 0xffe0 && code <= 0xffe6);
    width += wide ? 2 : 1;
  }
  return width;
}

export function reportText(report: TidyReport): string {
  const parts: string[] = [];
  if (report.tables) parts.push(`${report.tables} 张表格对齐`);
  if (report.headings) parts.push(`${report.headings} 个标题`);
  if (report.lists) parts.push(`${report.lists} 个列表项`);
  if (report.trailing) parts.push(`${report.trailing} 处行尾空白`);
  if (report.blanks) parts.push(`${report.blanks} 个多余空行`);
  return parts.length > 0 ? parts.join("、") : "格式已经规整";
}
