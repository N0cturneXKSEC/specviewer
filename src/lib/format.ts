const pad = (n: number) => String(n).padStart(2, "0");

export function toDate(iso: string): Date | null {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** 2026-11-26 */
export function isoDate(iso: string): string {
  const d = toDate(iso);
  if (!d) return "—";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 11-26 17:40 */
export function shortStamp(iso: string): string {
  const d = toDate(iso);
  if (!d) return "—";
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 26 NOV 2026 · 17:40 */
export function hudStamp(iso: string): string {
  const d = toDate(iso);
  if (!d) return "—";
  const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  return `${pad(d.getDate())} ${months[d.getMonth()]} ${d.getFullYear()} · ${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}

export function relative(iso: string): string {
  const d = toDate(iso);
  if (!d) return "—";
  const diff = Date.now() - d.getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return "刚刚";
  if (min < 60) return `${min} 分钟前`;
  const hour = Math.round(min / 60);
  if (hour < 24) return `${hour} 小时前`;
  const day = Math.round(hour / 24);
  if (day < 30) return `${day} 天前`;
  return isoDate(iso);
}

export function percent(part: number, total: number): number {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

export function clockStamp(date = new Date()): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

const SEP = String.fromCharCode(92);

/** 把绝对路径拆成「省略的父级」+「最后一段」，避免长路径撑破标题栏 */
export function splitPath(full: string, keep = 2): { dir: string; base: string } {
  const parts = full.split(SEP).flatMap((chunk) => chunk.split("/")).filter(Boolean);
  const base = parts.pop() ?? full;
  if (parts.length === 0) return { dir: "", base };
  const tail = parts.slice(-keep);
  const omitted = parts.length > keep;
  const joined = tail.join(SEP);
  return { dir: omitted ? "…" + SEP + joined : joined, base };
}
