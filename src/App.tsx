import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StatusBar, TitleBar } from "./components/Shell";
import { DocView, FONT_STEPS } from "./components/DocView";
import { FileTree, GroupedFiles, RelList } from "./components/FileTree";
import { LeafTabs } from "./components/LeafTabs";
import { NewDocDialog } from "./components/NewDocDialog";
import { QuickOpen } from "./components/QuickOpen";
import { Shortcuts } from "./components/Shortcuts";
import { TabBar, type OpenTab } from "./components/TabBar";
import { SearchPanel } from "./components/SearchPanel";
import { VaultOutlinePanel } from "./components/VaultOutlinePanel";
import { IconCopy, IconFolderOpen, IconSearch, IconSplit, IconStar } from "./components/Icons";
import { RadialMenu } from "./components/RadialMenu";
import { api, copyText } from "./lib/api";
import { groupByPrefix } from "./lib/discover";
import { bindDrag, createSpring, rubberBand } from "./lib/motion";
import { ACCENT_KEY, applyAccent, currentAccent } from "./lib/theme";
import { flatten, relOf, type Doc, type Hit, type Vault, type VaultOutlineDoc } from "./lib/types";
import "./styles/tokens.css";
import "./styles/app.css";

const SIDE_MIN = 208;
const SIDE_MAX = 460;

function readList(key: string): string[] {
  try {
    const value = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function writeList(key: string, list: string[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(list.slice(0, 40)));
  } catch {
    /* 配额满时忽略 */
  }
}



export default function App() {
  const [vault, setVault] = useState<Vault | null>(null);
  const [doc, setDoc] = useState<Doc | null>(null);
  const [activeRel, setActiveRel] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [hitIndex, setHitIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [agent, setAgent] = useState<"reading" | "searching">("reading");
  const [error, setError] = useState("");
  const [highlight, setHighlight] = useState<string | null>(null);
  const [sideWidth, setSideWidth] = useState(288);
  const [fontIndex, setFontIndex] = useState(() => {
    const raw = window.localStorage.getItem("sv.font");
    const saved = raw === null ? Number.NaN : Number(raw);
    return Number.isInteger(saved) && saved >= 0 && saved < FONT_STEPS.length ? saved : 2;
  });
  const [shake, setShake] = useState(false);
  const [menu, setMenu] = useState<{ rel: string; x: number; y: number } | null>(null);
  const [sideTab, setSideTab] = useState(0);
  const [accent, setAccent] = useState(() => currentAccent());
  const [history, setHistory] = useState<string[]>([]);
  const [focus, setFocus] = useState(false);
  const [tabs, setTabs] = useState<OpenTab[]>([]);
  const [newDir, setNewDir] = useState<string | null>(null);
  const [quick, setQuick] = useState(false);
  const [help, setHelp] = useState(false);
  const [outline, setOutline] = useState<VaultOutlineDoc[]>([]);
  const [jump, setJump] = useState<number | null>(null);
  const [cmpDoc, setCmpDoc] = useState<Doc | null>(null);
  const [cmpWidth, setCmpWidth] = useState(48);
  const [recent, setRecent] = useState<string[]>(() => readList("sv.recent"));
  const [marks, setMarks] = useState<string[]>(() => readList("sv.marks"));
  const [toast, setToast] = useState<string | null>(null);

  const toastTimer = useRef<number | undefined>(undefined);
  const sayRef = useRef<(text: string) => void>(() => {});
  const activeRelRef = useRef<string | null>(null);
  const scannerRef = useRef<(path: string) => Promise<void>>(async () => {});
  const side = useRef<HTMLElement>(null);
  const grip = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLElement>(null);
  const cmpGrip = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const booted = useRef(false);

  /* ---------- 打开文档 / 扫描文件夹 ---------- */

  const openDoc = useCallback(
    async (rel: string, flash?: string | null, record = true, jumpSec: number | null = null) => {
    setBusy(true);
    setAgent("reading");
    try {
      const next = await api.read(rel);
      const from = activeRelRef.current;
      if (record && from && from !== rel) {
        setHistory((prev) => [...prev, from].slice(-60));
      }
      setDoc(next);
      setActiveRel(rel);
      setCmpDoc((prev) => (prev && prev.rel === rel ? null : prev));
      setTabs((prev) => {
        if (prev.some((tab) => tab.rel === rel)) return prev;
        return [...prev, { rel, title: next.title }].slice(-9);
      });
      setHighlight(flash ?? null);
      setJump(jumpSec);
      setError("");
      setRecent((prev) => {
        const list = [rel, ...prev.filter((item) => item !== rel)].slice(0, 30);
        writeList("sv.recent", list);
        return list;
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      // 文档内链接指向不存在的文件时，不把整个阅读区打成错误态
      if (message.includes("不存在")) {
        sayRef.current(`找不到文档：${rel}`);
        return;
      }
      setError(message);
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  // 保存正文：写盘 → 重读当前文档 → 后台刷新库统计（不打断阅读位置）
  const saveDoc = useCallback(
    async (content: string) => {
      if (!doc) return;
      const updated = await api.save(doc.rel, content);
      setDoc(updated);
      if (vault) {
        try {
          const next = await api.scan(vault.root);
          setVault(next);
        } catch {
          /* 统计刷新失败不影响保存结果 */
        }
      }
    },
    [doc, vault],
  );

  const createDoc = useCallback(
    async (name: string, content: string) => {
      if (!vault) return;
      const rel = await api.create(newDir ?? "", name, content);
      await scannerRef.current(vault.root);
      await openDoc(rel, null, false);
      setNewDir(null);
      sayRef.current(`已创建 ${rel}`);
    },
    [vault, newDir, openDoc],
  );

  /** 把某篇文档放到右侧对照窗格（只读，不参与标签页与历史） */
  const openCompare = useCallback(
    async (rel: string) => {
      if (rel === activeRelRef.current) {
        sayRef.current("这篇已经在左边了");
        return;
      }
      try {
        const next = await api.read(rel);
        setCmpDoc(next);
      } catch (err) {
        sayRef.current(err instanceof Error ? err.message : String(err));
      }
    },
    [],
  );

  const closeTab = useCallback(
    (rel: string) => {
      const index = tabs.findIndex((tab) => tab.rel === rel);
      const rest = tabs.filter((tab) => tab.rel !== rel);
      setTabs(rest);
      if (rel !== activeRelRef.current) return;
      const fallback = rest[Math.min(index, rest.length - 1)];
      if (fallback) void openDoc(fallback.rel, null, false);
      else {
        setDoc(null);
        setActiveRel(null);
      }
    },
    [tabs, openDoc],
  );

  const goBack = useCallback(() => {
    setHistory((prev) => {
      const target = prev[prev.length - 1];
      if (target) void openDoc(target, null, false);
      return prev.slice(0, -1);
    });
  }, [openDoc]);

  const scanner = useCallback(
    async (path: string) => {
      setBusy(true);
      setAgent("reading");
      try {
        const next = await api.scan(path);
        setVault(next);
        setError("");
        const files = flatten(next.tree);
        const current = files.find((node) => relOf(node.path, next.root) === activeRel);
        const target = current ?? files[0];
        if (target) {
          await openDoc(relOf(target.path, next.root));
        } else {
          setDoc(null);
          setActiveRel(null);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    },
    [activeRel, openDoc],
  );

  scannerRef.current = scanner;

  const pickFolder = useCallback(async () => {
    const path = await api.pickFolder();
    if (!path) return;
    setTabs([]);
    setHistory([]);
    await scanner(path);
  }, [scanner]);

  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    void (async () => {
      const last = await api.lastVault();
      if (last) await scanner(last);
    })();
    // 只在首次挂载时自动恢复上次的文件夹
  }, []);

  /* ---------- 全文检索 ---------- */

  useEffect(() => {
    if (!vault) return;
    const needle = query.trim();
    if (!needle) {
      setHits([]);
      setHitIndex(0);
      return;
    }
    let alive = true;
    const timer = window.setTimeout(async () => {
      const found = await api.search(needle);
      if (!alive) return;
      setHits(found);
      setHitIndex(0);
    }, 140);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [query, vault]);

  /* ---------- 全库大纲：打开第 4 个标签页时才拉，之后随库变化刷新 ---------- */

  useEffect(() => {
    if (!vault) {
      setOutline([]);
      return;
    }
    let alive = true;
    void api
      .vaultOutline()
      .then((list) => alive && setOutline(list))
      .catch(() => {
        /* 大纲取不到不影响阅读，保持空白即可 */
      });
    return () => {
      alive = false;
    };
  }, [vault?.root, vault?.count, sideTab === 3]);

  /* ---------- 左栏跟随当前文档 ---------- */

  useEffect(() => {
    if (!activeRel) return;
    const node = side.current?.querySelector<HTMLElement>('[data-active="1"]');
    node?.scrollIntoView({ block: "nearest" });
  }, [activeRel, sideTab]);

  /* ---------- 外部改动感知：窗口聚焦时校验 + 聚焦期间每 2s 轮询 ---------- */

  useEffect(() => {
    if (!vault) return;
    let checking = false;

    const check = async () => {
      if (checking || document.hidden) return;
      checking = true;
      try {
        if (await api.checkVault()) {
          await scannerRef.current(vault.root);
        }
      } catch {
        /* 目录被移走等情况保持现状，交给手动刷新 */
      } finally {
        checking = false;
      }
    };

    const onFocus = () => void check();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    const timer = window.setInterval(() => void check(), 2000);

    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
      window.clearInterval(timer);
    };
  }, [vault?.root]);

  /* ---------- 左栏宽度拖拽：弹簧 + 橡皮筋 + 速度接力 ---------- */

  useEffect(() => {
    const handle = grip.current;
    if (!handle) return;
    let originX = 0;
    let startWidth = 288;
    const spring = createSpring(288, (value) => {
      side.current?.style.setProperty("--side-w", `${value}px`);
    });

    const off = bindDrag(handle, {
      horizontal: true,
      start: (event) => {
        spring.stop();
        originX = event.clientX;
        startWidth = side.current?.getBoundingClientRect().width ?? 288;
        return true;
      },
      move: (event) => {
        spring.set(rubberBand(startWidth + (event.clientX - originX), SIDE_MIN, SIDE_MAX, 26));
      },
      end: (_event, { released, vx }) => {
        const projected = spring.value + vx * 0.12;
        const clamped = Math.min(SIDE_MAX, Math.max(SIDE_MIN, released ? projected : spring.value));
        spring.to(clamped, vx * 0.4);
        setSideWidth(clamped);
      },
    });

    return () => {
      off();
      spring.stop();
    };
  }, []);

  /* ---------- 压掉 WebView 自带的右键菜单与开发者快捷键 ---------- */

  useEffect(() => {
    const onContext = (event: MouseEvent) => {
      const el = event.target as HTMLElement | null;
      // 输入框、文本域保留系统菜单：复制粘贴和拼写检查还得靠它
      if (el?.closest("input, textarea")) return;
      event.preventDefault();
    };
    // F12 / Ctrl+Shift+I 由窗口配置里的 devtools:false 兜底，这里再拦一道
    const onDevKey = (event: KeyboardEvent) => {
      if (event.key === "F12") {
        event.preventDefault();
        return;
      }
      if (event.ctrlKey && event.shiftKey && ["i", "j", "c"].includes(event.key.toLowerCase())) {
        event.preventDefault();
      }
    };
    document.addEventListener("contextmenu", onContext);
    window.addEventListener("keydown", onDevKey, true);
    return () => {
      document.removeEventListener("contextmenu", onContext);
      window.removeEventListener("keydown", onDevKey, true);
    };
  }, []);

  /* ---------- 对照中缝拖拽：和左栏共用弹簧 + 橡皮筋 ---------- */

  useEffect(() => {
    const handle = cmpGrip.current;
    const host = stage.current;
    if (!handle || !host || !cmpDoc) return;

    let originX = 0;
    let startPct = 48;
    const room = () => host.getBoundingClientRect().width || 1;
    const spring = createSpring(cmpWidth, (value) => {
      host.style.setProperty("--cmp", `${value}%`);
    });

    const off = bindDrag(handle, {
      horizontal: true,
      start: (event) => {
        spring.stop();
        originX = event.clientX;
        startPct = parseFloat(host.style.getPropertyValue("--cmp")) || cmpWidth;
        return true;
      },
      move: (event) => {
        // 往左拖 = 右栏变宽
        const next = startPct - ((event.clientX - originX) / room()) * 100;
        spring.set(rubberBand(next, 26, 76, 12));
      },
      end: (_event, { released, vx }) => {
        // vx 是 px/s，先换算成 %/s 再外推，否则 800px/s 会被当成 800%
        const perSecond = (vx / room()) * 100;
        const projected = spring.value - perSecond * 0.12;
        const clamped = Math.min(76, Math.max(26, released ? projected : spring.value));
        spring.to(clamped, -perSecond * 0.2);
        setCmpWidth(clamped);
      },
    });

    return () => {
      off();
      spring.stop();
    };
  }, [cmpDoc, cmpWidth]);

  /* ---------- 键盘 ---------- */

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      const typing = tag === "INPUT" || tag === "TEXTAREA";

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "n") {
        event.preventDefault();
        if (vault) setNewDir(activeRel ? activeRel.split("/").slice(0, -1).join("/") : "");
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "p") {
        event.preventDefault();
        if (vault) setQuick(true);
        return;
      }

      if (event.key === "/" && !typing) {
        event.preventDefault();
        input.current?.focus();
        return;
      }

      // ? = Shift + /，只在不输入文字时生效
      if (event.key === "?" && !typing) {
        event.preventDefault();
        setHelp((open) => !open);
        return;
      }
      if (event.altKey && event.key === "ArrowLeft") {
        event.preventDefault();
        goBack();
        return;
      }

      if (event.altKey && event.key.toLowerCase() === "z") {
        event.preventDefault();
        setFocus((v) => !v);
        return;
      }

      if (event.key === "F5") {
        event.preventDefault();
        if (vault) void scanner(vault.root);
        return;
      }
      if (typing) {
        if (event.key === "Escape") {
          input.current?.blur();
          setQuery("");
        }
        return;
      }
      if (event.key === "Escape") {
        setHelp(false);
        setQuick(false);
        setQuery("");
        input.current?.blur();
        return;
      }
      if (!vault) return;
      const files = flatten(vault.tree);
      const current = files.findIndex((node) => relOf(node.path, vault.root) === activeRel);

      if (event.key === "j" || event.key === "ArrowDown") {
        event.preventDefault();
        const next = files[Math.min(files.length - 1, current + 1)];
        if (next) void openDoc(relOf(next.path, vault.root));
      } else if (event.key === "k" || event.key === "ArrowUp") {
        event.preventDefault();
        const next = files[Math.max(0, current - 1)];
        if (next) void openDoc(relOf(next.path, vault.root));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [vault, activeRel, openDoc, scanner, goBack]);

  // 主题色落到 CSS 变量，并记住选择
  useEffect(() => {
    applyAccent(accent);
    try {
      window.localStorage.setItem(ACCENT_KEY, accent);
    } catch {
      /* 忽略 */
    }
  }, [accent]);

  // 字号落到 CSS 变量，并记住选择
  useEffect(() => {
    document.documentElement.style.setProperty("--prose-size", `${FONT_STEPS[fontIndex]}px`);
    window.localStorage.setItem("sv.font", String(fontIndex));
  }, [fontIndex]);

  // 搜索从"有结果"变成"无结果"时，输入框轻抖一次（Code Shake）
  const prevHits = useRef(0);
  useEffect(() => {
    if (query.trim() && hits.length === 0 && prevHits.current > 0) {
      setShake(true);
      const timer = window.setTimeout(() => setShake(false), 300);
      prevHits.current = hits.length;
      return () => window.clearTimeout(timer);
    }
    prevHits.current = hits.length;
  }, [hits.length, query]);

  const say = useCallback((text: string) => {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2000);
  }, []);

  sayRef.current = say;
  activeRelRef.current = activeRel;

  const toggleMark = useCallback(
    (rel: string) => {
      setMarks((prev) => {
        const has = prev.includes(rel);
        const list = has ? prev.filter((item) => item !== rel) : [rel, ...prev];
        writeList("sv.marks", list);
        say(has ? "已取消书签" : "已加入书签");
        return list;
      });
    },
    [say],
  );

  const absoluteOf = useCallback(
    (rel: string) => `${vault?.root ?? ""}` + String.fromCharCode(92) + rel.split("/").join(String.fromCharCode(92)),
    [vault],
  );

  const totalWords = useMemo(() => vault?.words ?? 0, [vault]);

  // 全平铺的库（没有子目录）按文件名前缀分组，有子目录时仍用目录树
  const flat = useMemo(() => Boolean(vault) && vault!.tree.every((node) => !node.dir), [vault]);
  const groups = useMemo(
    () => (vault && flat ? groupByPrefix(vault.tree) : []),
    [vault, flat],
  );
  const allFiles = useMemo(() => (vault ? flatten(vault.tree) : []), [vault]);

  return (
    <div className="shell" data-busy={busy ? "1" : "0"} data-focus={focus ? "1" : "0"}>
      <TitleBar
        vault={vault}
        busy={busy}
        accent={accent}
        onOpen={pickFolder}
        onRefresh={() => vault && scanner(vault.root)}
        onAccent={setAccent}
        onHelp={() => setHelp((open) => !open)}
      />

      <TabBar
        tabs={tabs}
        activeRel={activeRel}
        onPick={(rel) => void openDoc(rel, null, false)}
        onClose={closeTab}
      />

      <div className="body">
        <aside className="side" ref={side} style={{ ["--side-w" as string]: `${sideWidth}px` }}>
          <div className="side-search" data-shake={shake ? "1" : "0"}>
            <IconSearch width={13} height={13} />
            <input
              ref={input}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索全部文档…"
              spellCheck={false}
              aria-label="全文搜索"
            />
            {query ? (
              <button className="side-clear" onClick={() => setQuery("")} aria-label="清空搜索">
                ×
              </button>
            ) : (
              <kbd>/</kbd>
            )}
          </div>

          {vault && !query.trim() && (
            <LeafTabs
              items={["文件", "最近", "书签", "大纲"]}
              index={sideTab}
              onChange={setSideTab}
              width={71}
            />
          )}

          <div className="side-body">
            {!vault ? (
              <div className="side-empty">
                <b>未选择文件夹</b>
                <span>选择一个包含 .md 的目录</span>
                <button className="btn btn-sm" data-variant="primary" onClick={pickFolder}>
                  <IconFolderOpen width={12} height={12} />
                  打开文件夹
                </button>
              </div>
            ) : query.trim() ? (
              <SearchPanel
                hits={hits}
                query={query}
                activeIndex={hitIndex}
                onPick={(hit) => {
                  setHitIndex(hits.indexOf(hit));
                  void openDoc(hit.rel, hit.preview);
                }}
              />
            ) : sideTab === 0 ? (
              flat ? (
                <GroupedFiles
                  groups={groups}
                  root={vault.root}
                  activeRel={activeRel}
                  onPick={(rel) => void openDoc(rel)}
                  onMenu={(rel, x, y) => setMenu({ rel, x, y })}
                />
              ) : (
                <FileTree
                  nodes={vault.tree}
                  root={vault.root}
                  activeRel={activeRel}
                  onPick={(rel) => void openDoc(rel)}
                  onMenu={(rel, x, y) => setMenu({ rel, x, y })}
                />
              )
            ) : sideTab === 1 ? (
              <RelList
                items={recent}
                activeRel={activeRel}
                onPick={(rel) => void openDoc(rel)}
                onMenu={(rel, x, y) => setMenu({ rel, x, y })}
                emptyHint="打开任意文档后会出现在这里"
              />
            ) : sideTab === 2 ? (
              <RelList
                items={marks}
                activeRel={activeRel}
                onPick={(rel) => void openDoc(rel)}
                onMenu={(rel, x, y) => setMenu({ rel, x, y })}
                emptyHint="在文件上右键即可加书签"
              />
            ) : (
              <VaultOutlinePanel
                docs={outline}
                activeRel={activeRel}
                onJump={(rel, sec) => void openDoc(rel, null, true, sec)}
              />
            )}
          </div>

          <div className="side-foot">
            <span className="t-mini">
              <b>{vault?.count ?? 0}</b> 篇
            </span>
            <span className="t-mini">
              <b>{totalWords.toLocaleString("zh-CN")}</b> 字
            </span>
            <button
              className="side-new"
              disabled={!vault}
              onClick={() => setNewDir(activeRel ? activeRel.split("/").slice(0, -1).join("/") : "")}
              title="新建文档（Ctrl + N）"
              aria-label="新建文档"
            >
              +
            </button>
          </div>

          <div className="side-grip" ref={grip} aria-hidden />
        </aside>

        <main
          className="stage"
          ref={stage}
          data-cmp={cmpDoc ? "1" : "0"}
          style={{ ["--cmp" as string]: `${cmpWidth}%` }}
        >
          {error ? (
            <div className="doc-empty" data-error="1">
              <b>读取失败</b>
              <span>{error}</span>
            </div>
          ) : (
            <DocView
              doc={doc}
              highlight={highlight}
              jumpTo={jump === null ? null : `sec-${jump}`}
              fontIndex={fontIndex}
              onFontChange={setFontIndex}
              canBack={history.length > 0}
              onBack={goBack}
              onNavigate={(rel) => void openDoc(rel)}
              focus={focus}
              onToggleFocus={() => setFocus((v) => !v)}
              onSave={saveDoc}
              onToast={say}
            />
          )}

          {cmpDoc && (
            <>
              <div className="cmp-grip" ref={cmpGrip} data-on="1" aria-hidden />
              <DocView
                doc={cmpDoc}
                pane="compare"
                onClose={() => setCmpDoc(null)}
                fontIndex={fontIndex}
                onFontChange={setFontIndex}
                canBack={false}
                onBack={() => {}}
                onNavigate={(rel) => void openCompare(rel)}
                focus={false}
                onToggleFocus={() => {}}
                onSave={async () => {}}
                onToast={say}
              />
            </>
          )}
        </main>
      </div>

      <StatusBar
        vault={vault}
        doc={doc}
        busy={busy}
        state={agent === "searching" ? "searching" : "reading"}
      />

      {menu && (
        <RadialMenu
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          items={[
            {
              key: "rel",
              label: "复制相对路径",
              icon: <IconCopy />,
              run: () => {
                void copyText(menu.rel).then((ok) => say(ok ? "已复制相对路径" : "复制失败"));
              },
            },
            {
              key: "abs",
              label: "复制绝对路径",
              icon: <IconCopy />,
              run: () => {
                void copyText(absoluteOf(menu.rel)).then((ok) =>
                  say(ok ? "已复制绝对路径" : "复制失败"),
                );
              },
            },
            {
              key: "cmp",
              label: cmpDoc?.rel === menu.rel ? "取消对比" : "并排对比",
              icon: <IconSplit />,
              run: () => {
                if (cmpDoc?.rel === menu.rel) setCmpDoc(null);
                else void openCompare(menu.rel);
              },
            },
            {
              key: "mark",
              label: marks.includes(menu.rel) ? "取消书签" : "加入书签",
              icon: <IconStar />,
              run: () => toggleMark(menu.rel),
            },
            {
              key: "reveal",
              label: "在资源管理器打开",
              icon: <IconFolderOpen />,
              run: () => {
                api
                  .reveal(absoluteOf(menu.rel))
                  .then(() => say("已在资源管理器中定位"))
                  .catch((err: Error) => say(err.message));
              },
            },
          ]}
        />
      )}

      <NewDocDialog
        open={newDir !== null}
        dir={newDir ?? ""}
        onClose={() => setNewDir(null)}
        onCreate={createDoc}
      />

      {quick && vault && (
        <QuickOpen
          files={allFiles}
          root={vault.root}
          onClose={() => setQuick(false)}
          onPick={(rel) => void openDoc(rel)}
        />
      )}

      {help && <Shortcuts onClose={() => setHelp(false)} />}


      {toast && (
        <div className="toast">
          <span>OK</span>
          {toast}
        </div>
      )}

      <div className="scan-line" aria-hidden />
    </div>
  );
}
