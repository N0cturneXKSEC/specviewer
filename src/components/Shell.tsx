import { useEffect, useState } from "react";
import { inTauri, win } from "../lib/api";
import { clockStamp, splitPath } from "../lib/format";
import type { Doc, Vault } from "../lib/types";
import { AgentPill } from "./AgentPill";
import { IconClose, IconFolderOpen, IconMax, IconMin, IconRefresh } from "./Icons";
import { ThemeSwatch } from "./ThemeSwatch";

export function TitleBar({
  vault,
  busy,
  accent,
  onOpen,
  onRefresh,
  onAccent,
  onHelp,
}: {
  vault: Vault | null;
  busy: boolean;
  accent: string;
  onOpen: () => void;
  onRefresh: () => void;
  onAccent: (next: string) => void;
  onHelp: () => void;
}) {
  return (
    <header className="titlebar" data-tauri-drag-region onDoubleClick={() => win.toggleMaximize()}>
      <div className="tb-mark" data-tauri-drag-region>
        <i />
        <b>SPEC</b>
        <span>//</span>
        <b>VIEWER</b>
      </div>

      <div className="tb-sep" />

      <div className="tb-path" data-tauri-drag-region>
        {vault ? (
          <>
            <span className="tb-root">{splitPath(vault.root).dir}</span>
            <em>{vault.name}</em>
          </>
        ) : (
          <span className="tb-root">未选择文件夹</span>
        )}
      </div>

      <div className="tb-right">
        <button className="btn btn-sm" data-variant="ghost" onClick={onOpen}>
          <IconFolderOpen width={13} height={13} />
          打开文件夹
        </button>
        <button
          className="btn btn-sm"
          data-variant="ghost"
          onClick={onRefresh}
          disabled={!vault || busy}
          title="重新扫描（F5）"
        >
          <IconRefresh width={13} height={13} />
          刷新
        </button>
        <button className="tb-btn tb-help" onClick={onHelp} title="快捷键（?）" aria-label="快捷键">
          ?
        </button>
        <div className="tb-sep" />
        <ThemeSwatch value={accent} onChange={onAccent} />
        <div className="tb-sep" />
        <button className="tb-btn" onClick={() => win.minimize()} aria-label="最小化">
          <IconMin width={14} height={14} />
        </button>
        <button className="tb-btn" onClick={() => win.toggleMaximize()} aria-label="最大化">
          <IconMax width={13} height={13} />
        </button>
        <button className="tb-btn" data-kind="close" onClick={() => win.close()} aria-label="关闭">
          <IconClose width={13} height={13} />
        </button>
      </div>
    </header>
  );
}

export function StatusBar({
  vault,
  doc,
  busy,
  state,
}: {
  vault: Vault | null;
  doc: Doc | null;
  busy: boolean;
  state: "reading" | "searching" | "waiting" | "done";
}) {
  const [time, setTime] = useState(clockStamp());

  useEffect(() => {
    const id = window.setInterval(() => setTime(clockStamp()), 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <footer className="statusbar">
      {busy ? (
        <AgentPill
          state={state}
          label={state === "reading" ? "扫描文件夹" : state === "searching" ? "检索中" : "读取中"}
          quiet
          size={16}
        />
      ) : (
        <div className="sb-item">
          <i className="sb-dot" />
          <b>{inTauri() ? "本地文件夹" : "示例库 · 预览"}</b>
        </div>
      )}
      <div className="sb-item" title={vault?.root ?? ""}>
        <b className="sb-path">{vault?.root ?? "—"}</b>
      </div>
      <div className="sb-item">
        MD <b>{vault?.count ?? 0}</b>
      </div>
      <div className="sb-item">
        字数 <b>{vault?.words.toLocaleString("zh-CN") ?? 0}</b>
      </div>
      {doc && (
        <div className="sb-item">
          / <b>{doc.rel}</b>
        </div>
      )}
      <div className="spacer" />
      <div className="sb-item">
        SPECVIEWER <b>0.2.0</b>
      </div>
      <div className="sb-item">{time}</div>
    </footer>
  );
}
