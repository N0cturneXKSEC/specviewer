import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { copyText } from "../lib/api";
import { shortStamp } from "../lib/format";
import { renderMarkdown } from "../lib/markdown";
import { reportText, tidyMarkdown } from "../lib/tidy";
import { stripPrefix } from "../lib/discover";
import { formatBytes, type Doc, type OutlineItem } from "../lib/types";
import { DetentDial } from "./DetentDial";
import { HistoryView } from "./HistoryView";
import { IconArrow, IconChevron, IconCloseSmall, IconCopy, IconFocus } from "./Icons";
import { Odometer } from "./Odometer";

const TAB_W = 72;
const POS_KEY = "sv.pos";

/** 把文档里的相对链接解析成库内相对路径；不是 .md 则返回 null */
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

function readPosition(rel: string): number {
  if (!rel) return 0;
  try {
    const all = JSON.parse(window.localStorage.getItem(POS_KEY) ?? "{}") as Record<string, number>;
    return typeof all[rel] === "number" ? all[rel] : 0;
  } catch {
    return 0;
  }
}

function writePosition(rel: string, top: number) {
  if (!rel) return;
  try {
    const all = JSON.parse(window.localStorage.getItem(POS_KEY) ?? "{}") as Record<string, number>;
    all[rel] = Math.round(top);
    const keys = Object.keys(all);
    if (keys.length > 80) delete all[keys[0]];
    window.localStorage.setItem(POS_KEY, JSON.stringify(all));
  } catch {
    /* 配额满时忽略 */
  }
}

/** 正文字号档位（9 档 → 5 档） */
export const FONT_STEPS = [13, 14, 15, 16, 17];

export function DocView({
  doc,
  highlight,
  jumpTo,
  fontIndex,
  onFontChange,
  canBack,
  onBack,
  onNavigate,
  focus,
  onToggleFocus,
  onSave,
  onToast,
  pane = "main",
  onClose,
}: {
  doc: Doc | null;
  highlight?: string | null;
  /** main = 主窗格；compare = 右侧对照窗格（只读） */
  pane?: "main" | "compare";
  /** 对照窗格的关闭按钮 */
  onClose?: () => void;
  /** 从全库大纲跳进来时要定位的章节 id（sec-N）；用过一次就作废 */
  jumpTo?: string | null;
  fontIndex: number;
  onFontChange: (next: number) => void;
  canBack: boolean;
  onBack: () => void;
  onNavigate: (rel: string) => void;
  focus: boolean;
  onToggleFocus: () => void;
  onSave: (content: string) => Promise<void>;
  onToast: (text: string) => void;
}) {
  const [tab, setTab] = useState<"read" | "src" | "hist">("read");
  const [copied, setCopied] = useState(false);
  const [active, setActive] = useState(0);
  const [closedOutline, setClosedOutline] = useState<Set<number>>(new Set());
  const [draft, setDraft] = useState(doc?.content ?? "");
  const [saving, setSaving] = useState(false);
  const leaf = useRef<HTMLSpanElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const progress = useRef<HTMLElement>(null);
  const index = tab === "read" ? 0 : tab === "src" ? 1 : 2;
  const jumped = useRef<string | null>(null);
  // 对照窗格只读：不允许切到源码，否则会和主窗格抢同一篇文件的写权限
  const readOnly = pane === "compare";

  const html = useMemo(() => (doc ? renderMarkdown(doc.content) : ""), [doc]);
  const outlineTree = useMemo(() => buildOutline(doc?.outline ?? []), [doc]);

  useEffect(() => {
    setTab("read");
    setActive(0);
    setClosedOutline(new Set());
    jumped.current = null;
  }, [doc?.rel]);

  useEffect(() => {
    setDraft(doc?.content ?? "");
  }, [doc?.content]);

  const dirty = Boolean(doc) && draft !== doc?.content;

  const save = useCallback(async () => {
    if (!doc || !dirty || saving) return;
    setSaving(true);
    try {
      await onSave(draft);
      onToast("已保存");
    } catch (error) {
      onToast(error instanceof Error ? error.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }, [doc, dirty, saving, draft, onSave, onToast]);

  // Ctrl / Cmd + S 保存；Ctrl / Cmd + E 在阅读和编辑之间切换
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      if (key === "s") {
        event.preventDefault();
        void save();
      } else if (key === "e" && !readOnly) {
        event.preventDefault();
        setTab((current) => (current === "src" ? "read" : "src"));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save, readOnly]);

  // 渲染后的后处理：标题打 id、表格套横向滚动层、代码块加复制按钮
  useEffect(() => {
    const root = body.current;
    if (!root) return;

    root.querySelectorAll("h1,h2,h3,h4,h5,h6").forEach((node, i) => {
      node.id = `sec-${i}`;
    });

    root.querySelectorAll("table").forEach((table) => {
      if (!table.parentElement?.classList.contains("table-wrap")) {
        const wrap = document.createElement("div");
        wrap.className = "table-wrap";
        table.parentElement?.insertBefore(wrap, table);
        wrap.appendChild(table);
      }
      // 列头点击排序：数值列按大小，其他按本地化字符串，第三下复原
      table.querySelectorAll("th").forEach((th, col) => {
        if (th.dataset.bound === "1") return;
        th.dataset.bound = "1";
        th.classList.add("sortable");
        th.title = "点击排序";
        th.addEventListener("click", () => sortTable(table, col));
      });
    });

    root.querySelectorAll("pre").forEach((pre) => {
      if (pre.querySelector(".code-copy")) return;
      const code = pre.querySelector("code");
      const source = code?.textContent ?? "";

      const lang = /language-([\w+-]+)/.exec(code?.className ?? "")?.[1];
      if (lang) pre.dataset.lang = lang;
      pre.dataset.raw = source;

      // 逐行包一层，行号由 CSS counter 生成，复制时仍取 data-raw
      if (code) {
        const lines = source.replace(/\n$/, "").split("\n");
        code.textContent = "";
        lines.forEach((line) => {
          const row = document.createElement("span");
          row.className = "cl";
          row.textContent = line || " ";
          code.appendChild(row);
        });
      }

      const button = document.createElement("button");
      button.type = "button";
      button.className = "code-copy";
      button.textContent = "COPY";
      button.addEventListener("click", () => {
        const code = pre.dataset.raw ?? "";
        void copyText(code).then((ok) => {
          button.textContent = ok ? "COPIED" : "FAILED";
          window.setTimeout(() => {
            button.textContent = "COPY";
          }, 1400);
        });
      });
      pre.appendChild(button);
    });

    // 从全库大纲跳进来：定位到具体章节；否则回到上次读到的位置
    const target = jumpTo && jumpTo !== jumped.current ? jumpTo : null;
    if (target) {
      jumped.current = target;
      const node = root.querySelector<HTMLElement>(`#${CSS.escape(target)}`);
      // 等一帧，让 mermaid / 表格这类后渲染的内容先撑开高度
      requestAnimationFrame(() => {
        if (!node) return;
        // 文档大标题是 display:none 的（正文里不重复显示），点它等于回到顶部
        if (node.offsetParent === null) scroll.current?.scrollTo({ top: 0, behavior: "smooth" });
        else node.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } else if (!jumped.current) {
      // 对照窗格永远从头开始，也不写位置记忆（不和主窗格的阅读进度打架）
      const saved = readOnly ? 0 : readPosition(doc?.rel ?? "");
      scroll.current?.scrollTo({ top: saved });
    }

    // mermaid 图按需渲染：只有文档里真的存在 mermaid 块时才加载那 1MB 的库
    const blocks = Array.from(root.querySelectorAll<HTMLElement>("pre > code.language-mermaid"));
    if (blocks.length === 0) return;

    let cancelled = false;
    void (async () => {
      try {
        const mermaid = (await import("mermaid")).default;
        if (cancelled) return;
        const accent =
          getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#ffb400";
        mermaid.initialize({
          startOnLoad: false,
          theme: "dark",
          fontFamily: "inherit",
          themeVariables: {
            darkMode: true,
            background: "#0b0d0f",
            mainBkg: "#14181c",
            primaryColor: "#14181c",
            primaryTextColor: "#f2f3f5",
            primaryBorderColor: accent,
            nodeBorder: accent,
            nodeTextColor: "#e8eaed",
            lineColor: "rgba(255,255,255,.3)",
            edgeLabelBackground: "#0b0d0f",
            clusterBkg: "#0e1114",
            clusterBorder: "rgba(255,255,255,.14)",
            secondaryColor: "#16181d",
            tertiaryColor: "#0e1114",
            fontSize: "13px",
          },
          flowchart: { curve: "basis", padding: 14 },
        });

        let index = 0;
        for (const code of blocks) {
          const pre = code.closest("pre");
          if (!pre || cancelled) continue;
          const source = pre.dataset.raw ?? code.textContent ?? "";
          try {
            const { svg } = await mermaid.render(`mmd-${Date.now()}-${index++}`, source);
            if (cancelled) return;
            const box = document.createElement("div");
            box.className = "mermaid-box";
            box.innerHTML = svg;
            pre.replaceWith(box);
          } catch {
            // 语法有问题时保留原始代码块，不吞掉内容
          }
        }
      } catch {
        /* mermaid 加载失败就保持代码块原样 */
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [html, doc?.rel, jumpTo]);

  // 文档内 Markdown 链接：同库的 .md 就地跳转，锚点滚动，外部链接交给系统
  useEffect(() => {
    const root = body.current;
    if (!root || !doc) return;
    const onClick = (event: MouseEvent) => {
      const anchor = (event.target as HTMLElement | null)?.closest("a");
      if (!anchor || !root.contains(anchor)) return;
      const href = anchor.getAttribute("href");
      if (!href) return;

      if (href.startsWith("#")) {
        event.preventDefault();
        const id = href.slice(1);
        root.querySelector<HTMLElement>(`#${CSS.escape(id)}`)?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
        return;
      }
      if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return; // http/mailto 等交给浏览器

      const rel = resolveRel(doc.rel, href);
      if (!rel) return;
      event.preventDefault();
      onNavigate(rel);
    };
    root.addEventListener("click", onClick);
    return () => root.removeEventListener("click", onClick);
  }, [html, doc?.rel, onNavigate]);

  // 一次滚动监听同时做三件事：大纲跟随、顶部进度条、阅读位置落盘
  useEffect(() => {
    const root = scroll.current;
    if (!root) return;
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const max = root.scrollHeight - root.clientHeight;
        if (progress.current) {
          progress.current.style.width = `${max > 0 ? (root.scrollTop / max) * 100 : 0}%`;
        }
        if (doc && !readOnly) writePosition(doc.rel, root.scrollTop);
        if (tab !== "read") return;
        const heads = Array.from(root.querySelectorAll<HTMLElement>("h1,h2,h3,h4,h5,h6"));
        const base = root.getBoundingClientRect().top + 96;
        let next = 0;
        heads.forEach((head, i) => {
          if (head.getBoundingClientRect().top <= base) next = i;
        });
        setActive(next);
      });
    };
    root.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      root.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [html, tab, doc?.rel]);

  // 从搜索结果进入时，滚动到命中的第一处并短暂高亮
  useEffect(() => {
    if (!highlight || !body.current) return;
    const needle = highlight.trim().slice(0, 24).toLowerCase();
    if (needle.length < 2) return;
    const walker = document.createTreeWalker(body.current, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
      if ((node.textContent ?? "").toLowerCase().includes(needle)) {
        const parent = node.parentElement;
        if (parent) {
          parent.classList.add("flash");
          parent.scrollIntoView({ behavior: "smooth", block: "center" });
          window.setTimeout(() => parent.classList.remove("flash"), 2400);
        }
        return;
      }
      node = walker.nextNode();
    }
  }, [highlight, html]);

  function select(next: "read" | "src" | "hist") {
    if (next === tab) return;
    const from = index * TAB_W;
    const to = (next === "read" ? 0 : 1) * TAB_W;
    const turn = to > from ? -180 : 180;
    setTab(next);
    if (!leaf.current || !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      leaf.current?.animate(
        [
          { transform: `translateX(${from}px) rotateY(0deg)`, filter: "brightness(1)" },
          {
            transform: `translateX(${(from + to) / 2}px) translateZ(14px) rotateY(${turn / 2}deg) scaleY(1.08)`,
            filter: "brightness(.82)",
            offset: 0.5,
          },
          { transform: `translateX(${to}px) rotateY(${turn}deg)`, filter: "brightness(1)" },
        ],
        { duration: 460, easing: "cubic-bezier(.45,.05,.25,1)" },
      );
    }
  }

  async function copy() {
    if (!doc) return;
    const ok = await copyText(doc.content);
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  if (!doc) {
    return (
      <div className="doc-empty">
        <b>没有打开的文档</b>
        <span>从左侧选择一个 .md 文件 · 或按 / 搜索全文</span>
      </div>
    );
  }

  return (
    <div className="doc" data-pane={pane}>
      <div className="doc-head">
        <div className="doc-progress" aria-hidden>
          <i ref={progress} />
        </div>
        {canBack && !readOnly && (
          <button className="doc-back" onClick={onBack} title="返回上一篇（Alt + ←）" aria-label="返回">
            <IconArrow width={13} height={13} />
          </button>
        )}
        {readOnly ? (
          <div className="cmp-tag">
            <span className="t-mini">对照</span>
            <button className="doc-back" onClick={onClose} title="关闭对照" aria-label="关闭对照">
              <IconCloseSmall width={12} height={12} />
            </button>
          </div>
        ) : (
          <div className="leaf-tabs">
            <span
              className="leaf"
              ref={leaf}
              style={{ transform: `translateX(${index * TAB_W}px)` }}
              aria-hidden
            />
            <button role="tab" aria-selected={tab === "read"} onClick={() => select("read")}>
              阅读
            </button>
            <button
              role="tab"
              aria-selected={tab === "src"}
              onClick={() => select("src")}
              title="编辑 Markdown 源码（Ctrl + E）"
            >
              编辑
            </button>
            <button role="tab" aria-selected={tab === "hist"} onClick={() => select("hist")}>
              历史
            </button>
          </div>
        )}

        <div className="doc-meta">
          <span className="t-mini">
            <Odometer value={doc.lines} /> 行
          </span>
          <i />
          <span className="t-mini">
            <Odometer value={doc.words} /> 字
          </span>
          <i />
          <span className="t-mini">{formatBytes(doc.size)}</span>
          <i />
          <span className="t-mini">{shortStamp(doc.modified)}</span>
          {dirty && <span className="dirty-dot" title="有未保存的修改">未保存</span>}
          {tab === "src" ? (
            <>
              <button
                className="btn btn-sm"
                data-variant="ghost"
                disabled={!dirty || saving}
                onClick={() => {
                  if (!dirty) return;
                  const result = tidyMarkdown(draft);
                  setDraft(result.text);
                  onToast(`已整理：${reportText(result.report)}`);
                }}
              >
                整理格式
              </button>
              <button
                className={`btn btn-sm${dirty ? " is-dirty" : ""}`}
                data-variant="primary"
                disabled={!dirty || saving}
                onClick={() => void save()}
              >
                {saving ? "保存中…" : dirty ? "保存修改" : "已保存"}
              </button>
            </>
          ) : null}
          <button
            className="doc-icon"
            data-on={focus ? "1" : "0"}
            onClick={onToggleFocus}
            title="专注模式（Alt + Z）"
            aria-pressed={focus}
          >
            <IconFocus width={12} height={12} />
          </button>
          <button className="copy-btn" data-copied={copied ? "1" : "0"} onClick={copy}>
            <span className="copy-roll">
              <span>
                <IconCopy width={11} height={11} />
                复制正文
              </span>
              <span>
                <IconCopy width={11} height={11} />
                已复制
              </span>
            </span>
          </button>
        </div>
      </div>

      <div className="doc-body" data-mode={tab}>
        {tab === "hist" && <HistoryView doc={doc} onToast={onToast} />}
        <div className="doc-scroll" ref={scroll} data-mode={tab} hidden={tab === "hist"}>
          <div className="doc-title">
            <div className="crumbs">
              {doc.rel.split("/").map((part, i, all) => (
                <span key={i} data-last={i === all.length - 1 ? "1" : "0"}>
                  {part}
                  {i < all.length - 1 && <em>/</em>}
                </span>
              ))}
            </div>
            <h1>{doc.title}</h1>
          </div>

          {tab === "read" ? (
            <div className="prose" ref={body} dangerouslySetInnerHTML={{ __html: html }} />
          ) : (
            <div className="editor-shell" data-on={dirty ? "1" : "0"}>
              <div className="editor-hint">
                <span>编辑中</span>
                <em>Ctrl + S 保存 · Ctrl + E 回到阅读</em>
              </div>
              <textarea
                className="editor-area"
                value={draft}
                spellCheck={false}
                onChange={(event) => setDraft(event.target.value)}
                aria-label="编辑 Markdown 源码"
                placeholder="在这里直接编辑，Ctrl + S 保存"
              />
            </div>
          )}

          {tab === "read" && doc.backlinks.length > 0 && (
            <section className="backlinks">
              <div className="backlinks-head">
                <span className="t-mini">BACKLINKS</span>
                <span className="t-mini">
                  <b>{doc.backlinks.length}</b> 篇引用本篇
                </span>
              </div>
              {doc.backlinks.map((link, index) => (
                <button
                  key={`${link.rel}-${link.line}-${index}`}
                  className="backlink"
                  onClick={() => onNavigate(link.rel)}
                  title={link.rel}
                >
                  <span className="backlink-name">{stripPrefix(link.name)}</span>
                  <span className="backlink-text">{link.text || `第 ${link.line} 行`}</span>
                </button>
              ))}
            </section>
          )}
        </div>

        <nav className="outline" aria-label="文档大纲">
          <div className="outline-head t-mini">OUTLINE</div>
          <div className="outline-list">
            <OutlineTree
              nodes={outlineTree}
              depth={0}
              active={active}
              closed={closedOutline}
              onToggle={(index) =>
                setClosedOutline((prev) => {
                  const next = new Set(prev);
                  if (next.has(index)) next.delete(index);
                  else next.add(index);
                  return next;
                })
              }
              onJump={(index) => {
                setActive(index);
                document
                  .getElementById(`sec-${index}`)
                  ?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            />
            {doc.outline.length === 0 && (
              <div className="outline-row" style={{ color: "var(--ink-4)" }}>
                没有标题
              </div>
            )}
          </div>
          <div className="outline-info">
              <div>
                <span>SIZE</span>
                <b>{formatBytes(doc.size)}</b>
              </div>
              <div>
                <span>LINES</span>
                <b>{doc.lines}</b>
              </div>
              <div>
                <span>WORDS</span>
                <b>{doc.words.toLocaleString("zh-CN")}</b>
              </div>
            <div>
              <span>FILE</span>
              <b title={doc.rel}>{doc.name}</b>
            </div>
          </div>
          <DetentDial
            index={fontIndex}
            count={FONT_STEPS.length}
            unit={`${FONT_STEPS[fontIndex]}px`}
            label="字号"
            onChange={onFontChange}
          />
        </nav>
      </div>
    </div>
  );
}


function cellOf(row: HTMLTableRowElement, col: number): { text: string; num: number | null } {
  const text = (row.cells[col]?.textContent ?? "").trim();
  const numeric = Number(text.replace(/[,\s%¥$]/g, ""));
  return { text, num: text !== "" && Number.isFinite(numeric) ? numeric : null };
}

function sortTable(table: HTMLTableElement, col: number) {
  const body = table.tBodies[0];
  if (!body || body.rows.length === 0) return;

  const rows = Array.from(body.rows);
  if (!table.dataset.order) {
    table.dataset.order = "1";
    rows.forEach((row, index) => {
      row.dataset.origin = String(index);
    });
  }

  const head = table.tHead?.rows[0]?.cells[col] as HTMLTableCellElement | undefined;
  const current = head?.dataset.sort;
  const next: "asc" | "desc" | "none" =
    current === "asc" ? "desc" : current === "desc" ? "none" : "asc";

  table.querySelectorAll("th").forEach((cell) => {
    delete (cell as HTMLTableCellElement).dataset.sort;
  });

  if (next === "none") {
    rows.sort((a, b) => Number(a.dataset.origin) - Number(b.dataset.origin));
  } else {
    const dir = next === "asc" ? 1 : -1;
    rows.sort((a, b) => {
      const left = cellOf(a, col);
      const right = cellOf(b, col);
      if (left.num !== null && right.num !== null) return (left.num - right.num) * dir;
      return left.text.localeCompare(right.text, "zh-CN", { numeric: true }) * dir;
    });
    if (head) head.dataset.sort = next;
  }

  // 重新插入会保留事件监听之外的一切，行序变化不影响首列 sticky
  rows.forEach((row) => body.appendChild(row));
}

interface OutlineNode {
  item: OutlineItem;
  index: number;
  children: OutlineNode[];
}

function buildOutline(items: OutlineItem[]): OutlineNode[] {
  const roots: OutlineNode[] = [];
  const stack: OutlineNode[] = [];
  items.forEach((item, index) => {
    const node: OutlineNode = { item, index, children: [] };
    while (stack.length > 0 && stack[stack.length - 1].item.level >= item.level) stack.pop();
    if (stack.length > 0) stack[stack.length - 1].children.push(node);
    else roots.push(node);
    stack.push(node);
  });
  return roots;
}

function OutlineTree({
  nodes,
  depth,
  active,
  closed,
  onToggle,
  onJump,
}: {
  nodes: OutlineNode[];
  depth: number;
  active: number;
  closed: Set<number>;
  onToggle: (index: number) => void;
  onJump: (index: number) => void;
}) {
  return (
    <>
      {nodes.map((node) => {
        const hasKids = node.children.length > 0;
        const shut = closed.has(node.index);
        return (
          <div key={node.index}>
            <div className="outline-item" style={{ paddingLeft: depth * 10 }}>
              {hasKids ? (
                <button
                  className="outline-toggle"
                  data-closed={shut ? "1" : "0"}
                  onClick={() => onToggle(node.index)}
                  aria-label={shut ? "展开子标题" : "收起子标题"}
                  aria-expanded={!shut}
                >
                  <IconChevron width={9} height={9} />
                </button>
              ) : (
                <span className="outline-toggle" aria-hidden />
              )}
              <button
                className="outline-row"
                data-level={Math.min(node.item.level, 4)}
                data-active={node.index === active ? "1" : "0"}
                onClick={() => onJump(node.index)}
                title={node.item.text}
              >
                {node.item.text}
              </button>
            </div>
            {hasKids && !shut && (
              <OutlineTree
                nodes={node.children}
                depth={depth + 1}
                active={active}
                closed={closed}
                onToggle={onToggle}
                onJump={onJump}
              />
            )}
          </div>
        );
      })}
    </>
  );
}
