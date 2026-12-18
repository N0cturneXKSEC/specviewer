import { useMemo, useState } from "react";
import { escapeRegExp, type Hit } from "../lib/types";

function Mark({ text, needle }: { text: string; needle: string }) {
  if (!needle.trim()) return <>{text}</>;
  const parts = text.split(new RegExp(`(${escapeRegExp(needle.trim())})`, "ig"));
  return (
    <>
      {parts.map((part, i) =>
        part.toLowerCase() === needle.trim().toLowerCase() ? <mark key={i}>{part}</mark> : part,
      )}
    </>
  );
}

const PREVIEW = 3;

export function SearchPanel({
  hits,
  query,
  activeIndex,
  onPick,
}: {
  hits: Hit[];
  query: string;
  activeIndex: number;
  onPick: (hit: Hit) => void;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const groups = useMemo(() => {
    const map = new Map<string, Hit[]>();
    for (const hit of hits) {
      const list = map.get(hit.rel) ?? [];
      list.push(hit);
      map.set(hit.rel, list);
    }
    return [...map.entries()].map(([rel, list]) => ({
      rel,
      name: list[0].name,
      dir: rel.split("/").slice(0, -1).join("/"),
      hits: list,
    }));
  }, [hits]);

  const flat = useMemo(() => groups.flatMap((group) => group.hits), [groups]);

  if (!query.trim()) return null;

  return (
    <div className="hits">
      <div className="hits-head">
        <span className="t-mini">MATCHES</span>
        <span className="t-mini">
          <b>{groups.length}</b> 文件 · <b>{hits.length}</b> 处
        </span>
      </div>

      {hits.length === 0 && (
        <div className="hits-empty">
          <b>没有命中</b>
          <span>换个关键词，或确认文件夹里有 .md</span>
        </div>
      )}

      {groups.map((group) => {
        const open = expanded.has(group.rel);
        const shown = open ? group.hits : group.hits.slice(0, PREVIEW);
        return (
          <section className="hit-group" key={group.rel}>
            <header className="hit-group-head">
              <span className="hit-name">{group.name}</span>
              <span className="hit-group-dir">{group.dir || "根目录"}</span>
              <span className="hit-group-count">{group.hits.length}</span>
            </header>

            {shown.map((hit) => (
              <button
                key={`${hit.rel}-${hit.line}`}
                className="hit"
                data-active={flat.indexOf(hit) === activeIndex ? "1" : "0"}
                onClick={() => onPick(hit)}
              >
                <span className="hit-line">L{hit.line}</span>
                <span className="hit-preview">
                  <Mark text={hit.preview} needle={query} />
                </span>
              </button>
            ))}

            {group.hits.length > PREVIEW && (
              <button
                className="hit-more"
                onClick={() =>
                  setExpanded((prev) => {
                    const next = new Set(prev);
                    if (next.has(group.rel)) next.delete(group.rel);
                    else next.add(group.rel);
                    return next;
                  })
                }
              >
                {open ? "收起" : `+${group.hits.length - PREVIEW} 处`}
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
}
