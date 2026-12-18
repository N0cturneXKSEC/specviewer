import { useEffect, useMemo, useRef, useState } from "react";
import { stripPrefix } from "../lib/discover";
import type { VaultOutlineDoc } from "../lib/types";
import { IconChevron } from "./Icons";

/**
 * 全库大纲：左栏第 4 个标签页。
 * 按文档分组折叠，点任意 heading 直接跳到那一段（不是跳文件）。
 */
export function VaultOutlinePanel({
  docs,
  activeRel,
  onJump,
}: {
  docs: VaultOutlineDoc[];
  activeRel: string | null;
  onJump: (rel: string, sec: number) => void;
}) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [all, setAll] = useState(false);
  const list = useRef<HTMLDivElement>(null);

  // 换到别的文档时，把它展开——不然在大纲里找不到"我现在在哪"
  useEffect(() => {
    if (!activeRel) return;
    setOpen((prev) => (prev.has(activeRel) ? prev : new Set(prev).add(activeRel)));
  }, [activeRel]);

  // 展开后把当前文档滚进视野
  useEffect(() => {
    list.current?.querySelector<HTMLElement>('[data-active="1"]')?.scrollIntoView({ block: "nearest" });
  }, [activeRel]);

  const total = useMemo(() => docs.reduce((sum, doc) => sum + doc.outline.length, 0), [docs]);

  const toggleAll = () => {
    if (all) {
      setOpen(new Set());
      setAll(false);
    } else {
      setOpen(new Set(docs.map((doc) => doc.rel)));
      setAll(true);
    }
  };

  return (
    <div className="vout" ref={list}>
      <div className="vout-bar">
        <span className="t-mini">
          <b>{total}</b> 个标题 / <b>{docs.length}</b> 篇
        </span>
        <button className="vout-all" onClick={toggleAll}>
          {all ? "收起" : "展开全部"}
        </button>
      </div>

      {docs.map((doc) => {
        const expanded = open.has(doc.rel);
        const isActive = doc.rel === activeRel;
        return (
          <div className="vout-doc" key={doc.rel} data-active={isActive ? "1" : "0"}>
            <button
              className="vout-head"
              data-active={isActive ? "1" : "0"}
              data-open={expanded ? "1" : "0"}
              onClick={() =>
                setOpen((prev) => {
                  const next = new Set(prev);
                  if (next.has(doc.rel)) next.delete(doc.rel);
                  else next.add(doc.rel);
                  return next;
                })
              }
              title={doc.rel}
            >
              <i className="vout-chev">
                <IconChevron width={8} height={8} />
              </i>
              <span className="vout-title">{stripPrefix(doc.title)}</span>
              <span className="vout-count">{doc.outline.length}</span>
            </button>

            {expanded && (
              <div className="vout-rows">
                {doc.outline.map((item, index) => (
                  <button
                    className="vout-row"
                    key={`${item.line}-${index}`}
                    data-level={Math.min(4, Math.max(2, item.level))}
                    onClick={() => onJump(doc.rel, index)}
                    title={item.text}
                  >
                    {stripPrefix(item.text)}
                  </button>
                ))}
                {doc.outline.length === 0 && <div className="vout-none">没有标题</div>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
