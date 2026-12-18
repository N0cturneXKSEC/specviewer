import { useState } from "react";
import { stripPrefix } from "../lib/discover";
import { relOf, type TreeNode } from "../lib/types";
import { IconChevron, IconFile } from "./Icons";

const INDENT = 13;

export function FileTree({
  nodes,
  root,
  activeRel,
  onPick,
  onMenu,
  depth = 0,
}: {
  nodes: TreeNode[];
  root: string;
  activeRel: string | null;
  onPick: (rel: string) => void;
  onMenu?: (rel: string, x: number, y: number) => void;
  depth?: number;
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const toggle = (path: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });

  return (
    <ul className="tree" style={{ ["--depth" as string]: depth }}>
      {nodes.map((node) => {
        const rel = relOf(node.path, root);
        const closed = collapsed.has(node.path);

        if (node.dir) {
          return (
            <li key={node.path}>
              <button
                className="tree-row"
                data-dir="1"
                onClick={() => toggle(node.path)}
                aria-expanded={!closed}
                style={{ paddingLeft: 8 + depth * INDENT }}
              >
                <IconChevron className="tree-chevron" data-closed={closed ? "1" : "0"} width={11} height={11} />
                <span className="tree-name">{node.name}</span>
                <span className="tree-count">{node.count ?? 0}</span>
              </button>
              {!closed && node.children && node.children.length > 0 && (
                <FileTree
                  nodes={node.children}
                  root={root}
                  activeRel={activeRel}
                  onPick={onPick}
                  onMenu={onMenu}
                  depth={depth + 1}
                />
              )}
            </li>
          );
        }

        return (
          <li key={node.path}>
            <button
              className="tree-row"
              data-active={rel === activeRel ? "1" : "0"}
              onClick={() => onPick(rel)}
              onContextMenu={(event) => {
                if (!onMenu) return;
                event.preventDefault();
                onMenu(rel, event.clientX, event.clientY);
              }}
              style={{ paddingLeft: 8 + depth * INDENT + 12 }}
              title={rel}
            >
              <IconFile width={12} height={12} className="tree-file" />
              <span className="tree-name">{node.name.replace(/\.(md|markdown)$/i, "")}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function GroupedFiles({
  groups,
  root,
  activeRel,
  onPick,
  onMenu,
}: {
  groups: import("../lib/discover").DocGroup[];
  root: string;
  activeRel: string | null;
  onPick: (rel: string) => void;
  onMenu?: (rel: string, x: number, y: number) => void;
}) {
  const [closed, setClosed] = useState<Set<string>>(new Set());

  return (
    <div className="groups">
      {groups.map((group) => {
        const shut = closed.has(group.key);
        return (
          <section className="group" key={group.key}>
            <button
              className="group-head"
              onClick={() =>
                setClosed((prev) => {
                  const next = new Set(prev);
                  if (next.has(group.key)) next.delete(group.key);
                  else next.add(group.key);
                  return next;
                })
              }
              aria-expanded={!shut}
            >
              <IconChevron className="tree-chevron" data-closed={shut ? "1" : "0"} width={11} height={11} />
              <span className="group-label">{group.label}</span>
              <span className="tree-count">{group.files.length}</span>
            </button>

            {!shut &&
              group.files.map((file) => {
                const rel = relOf(file.path, root);
                return (
                  <button
                    key={file.path}
                    className="tree-row"
                    data-active={rel === activeRel ? "1" : "0"}
                    onClick={() => onPick(rel)}
                    onContextMenu={(event) => {
                      if (!onMenu) return;
                      event.preventDefault();
                      onMenu(rel, event.clientX, event.clientY);
                    }}
                    style={{ paddingLeft: 26 }}
                    title={rel}
                  >
                    <IconFile width={12} height={12} className="tree-file" />
                    <span className="tree-name">{stripPrefix(file.name)}</span>
                  </button>
                );
              })}
          </section>
        );
      })}
    </div>
  );
}

export function RelList({
  items,
  activeRel,
  onPick,
  onMenu,
  emptyHint,
}: {
  items: string[];
  activeRel: string | null;
  onPick: (rel: string) => void;
  onMenu?: (rel: string, x: number, y: number) => void;
  emptyHint: string;
}) {
  if (items.length === 0) {
    return <div className="side-empty"><b>还没有记录</b><span>{emptyHint}</span></div>;
  }
  return (
    <div className="groups">
      {items.map((rel) => (
        <button
          key={rel}
          className="tree-row"
          data-active={rel === activeRel ? "1" : "0"}
          onClick={() => onPick(rel)}
          onContextMenu={(event) => {
            if (!onMenu) return;
            event.preventDefault();
            onMenu(rel, event.clientX, event.clientY);
          }}
          style={{ paddingLeft: 12, height: 34 }}
          title={rel}
        >
          <IconFile width={12} height={12} className="tree-file" />
          <span className="tree-name" style={{ display: "flex", flexDirection: "column", gap: 1 }}>
            <span style={{ fontSize: 12.5 }}>{stripPrefix(rel.split("/").pop() ?? rel)}</span>
            <span className="recent-dir">{rel.split("/").slice(0, -1).join("/") || "根目录"}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
