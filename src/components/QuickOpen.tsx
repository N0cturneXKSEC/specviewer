import { useEffect, useMemo, useRef, useState } from "react";
import { fuzzyMatch } from "../lib/discover";
import { relOf, type TreeNode } from "../lib/types";
import { IconFile, IconSearch } from "./Icons";

interface Row {
  rel: string;
  hits: number[];
  score: number;
}

/** Ctrl+P / ⌘P 快速跳转：文件名模糊匹配，↑↓ 选，Enter 开 */
export function QuickOpen({
  files,
  root,
  onPick,
  onClose,
}: {
  files: TreeNode[];
  root: string;
  onPick: (rel: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  const results = useMemo<Row[]>(() => {
    if (!query.trim()) {
      return files.slice(0, 24).map((file) => ({ rel: relOf(file.path, root), hits: [], score: 0 }));
    }
    return files
      .map((file) => {
        const rel = relOf(file.path, root);
        // 排序按完整路径（目录名也能搜到），高亮只认文件名上的命中
        const pathMatch = fuzzyMatch(rel, query);
        if (!pathMatch) return null;
        const name = rel.slice(rel.lastIndexOf("/") + 1);
        const nameMatch = fuzzyMatch(name, query);
        return { rel, score: pathMatch.score, hits: nameMatch ? nameMatch.hits : [] };
      })
      .filter((row): row is Row => row !== null)
      .sort((a, b) => b.score - a.score)
      .slice(0, 24);
  }, [files, query, root]);

  useEffect(() => {
    input.current?.focus();
  }, []);

  useEffect(() => {
    setActive(0);
  }, [query]);

  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const pick = (index: number) => {
    const row = results[index];
    if (!row) return;
    onPick(row.rel);
    onClose();
  };

  return (
    <div
      className="quick"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="quick-panel" role="dialog" aria-label="快速跳转">
        <div className="quick-input">
          <IconSearch width={14} height={14} />
          <input
            ref={input}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="跳转到文件…"
            spellCheck={false}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                onClose();
              } else if (event.key === "ArrowDown") {
                event.preventDefault();
                setActive((i) => Math.min(results.length - 1, i + 1));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setActive((i) => Math.max(0, i - 1));
              } else if (event.key === "Enter") {
                event.preventDefault();
                pick(active);
              }
            }}
          />
          <kbd>{results.length}</kbd>
        </div>

        <div className="quick-list" ref={list}>
          {results.map((row, index) => {
            const name = row.rel.slice(row.rel.lastIndexOf("/") + 1);
            const dir = row.rel.split("/").slice(0, -1).join("/");
            return (
              <button
                key={row.rel}
                className="quick-row rise"
                data-i={index}
                data-active={index === active ? "1" : "0"}
                style={{ ["--i" as string]: Math.min(index, 12) }}
                onPointerEnter={() => setActive(index)}
                onClick={() => pick(index)}
              >
                <IconFile width={12} height={12} />
                <span className="quick-name">
                  {row.hits.length > 0 ? highlight(name, row.hits) : name}
                </span>
                <span className="quick-dir">{dir || "根目录"}</span>
              </button>
            );
          })}
          {results.length === 0 && <div className="quick-empty">没有匹配的文件</div>}
        </div>

        <div className="quick-foot">
          <span>
            <b>↑↓</b> 选择
          </span>
          <span>
            <b>ENTER</b> 打开
          </span>
          <span>
            <b>ESC</b> 关闭
          </span>
        </div>
      </div>
    </div>
  );
}

function highlight(text: string, hits: number[]) {
  const set = new Set(hits);
  return [...text].map((char, i) =>
    set.has(i) ? <mark key={i}>{char}</mark> : <span key={i}>{char}</span>,
  );
}
