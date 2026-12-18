import { useEffect, useMemo, useState } from "react";
import { api } from "../lib/api";
import { collapse, diffLines } from "../lib/diff";
import type { Commit, Doc } from "../lib/types";

/**
 * 历史视图：左边是这篇文档的提交列表，右边是「选中提交 → 当前工作区」的行级 diff。
 * 只读，不做还原——把旧版本写回去是需要单独设计的事。
 */
export function HistoryView({ doc, onToast }: { doc: Doc; onToast: (text: string) => void }) {
  const [commits, setCommits] = useState<Commit[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [oldText, setOldText] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [initing, setIniting] = useState(false);
  const [openCommit, setOpenCommit] = useState(false);
  const [message, setMessage] = useState("");
  const [committing, setCommitting] = useState(false);

  useEffect(() => {
    let alive = true;
    setCommits(null);
    setPicked(null);
    setOldText(null);
    setError("");
    void api
      .history(doc.rel)
      .then((list) => {
        if (!alive) return;
        setCommits(list);
        setPicked(list[0]?.sha ?? null);
      })
      .catch((err) => {
        if (!alive) return;
        setCommits([]);
        setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      alive = false;
    };
  }, [doc.rel]);

  useEffect(() => {
    if (!picked) {
      setOldText(null);
      return;
    }
    let alive = true;
    setOldText(null);
    void api
      .revision(doc.rel, picked)
      .then((text) => alive && setOldText(text))
      .catch((err) => alive && setError(err instanceof Error ? err.message : String(err)));
    return () => {
      alive = false;
    };
  }, [doc.rel, picked]);

  const notRepo = /不在 git 仓库/.test(error);

  async function initRepo() {
    setIniting(true);
    try {
      const message = await api.initRepo();
      // 建完重新取一遍历史
      const list = await api.history(doc.rel);
      setCommits(list);
      setPicked(list[0]?.sha ?? null);
      setError(list.length ? message : "");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIniting(false);
    }
  }

  const defaultMessage = `docs: 更新 ${doc.name.replace(/\.(md|markdown)$/i, "")}`;

  async function refresh(nextSha?: string) {
    const list = await api.history(doc.rel);
    setCommits(list);
    setPicked(nextSha ?? list[0]?.sha ?? null);
  }

  async function commit() {
    setCommitting(true);
    try {
      const short = await api.commit(doc.rel, message || defaultMessage);
      onToast(`已提交 ${short}`);
      setOpenCommit(false);
      await refresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err));
    } finally {
      setCommitting(false);
    }
  }

  const diff = useMemo(
    () => (oldText === null ? null : diffLines(oldText, doc.content)),
    [oldText, doc.content],
  );
  const rows = useMemo(() => (diff ? collapse(diff.lines, 3) : []), [diff]);
  const identical = diff !== null && diff.added === 0 && diff.removed === 0;
  const dirtyVsHead = diff !== null && !identical;

  return (
    <div className="hist">
      <div className="hist-list">
        <div className="hist-caption t-mini">
          提交记录 {commits ? `· ${commits.length}` : ""}
        </div>
        {commits?.map((commit) => (
          <button
            key={commit.sha}
            className="hist-item"
            data-active={commit.sha === picked ? "1" : "0"}
            onClick={() => setPicked(commit.sha)}
            title={commit.sha}
          >
            <span className="hist-subject">{commit.subject || "(无提交说明)"}</span>
            <span className="hist-meta">
              <em>{commit.short}</em>
              {commit.date}
            </span>
          </button>
        ))}
        {commits?.length === 0 && (
          <div className="hist-none">
            {error || "这篇还没有提交记录"}
            {notRepo && (
              <button className="hist-init" onClick={() => void initRepo()} disabled={initing}>
                {initing ? "正在初始化…" : "为这个库建立 git 仓库"}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="hist-main">
        <div className="hist-head">
          {diff ? (
            <>
              <span className="hist-stat" data-kind="add">
                +{diff.added}
              </span>
              <span className="hist-stat" data-kind="del">
                −{diff.removed}
              </span>
              <span className="hist-vs">该提交 → 当前工作区</span>
              {diff.coarse && <span className="hist-warn">文档较大，按整段对比</span>}
            </>
          ) : (
            <span className="hist-vs">{commits === null ? "读取提交列表…" : "读取版本内容…"}</span>
          )}
          <span className="spacer" />
          {dirtyVsHead && !openCommit && (
            <button
              className="hist-commit-btn"
              onClick={() => {
                setMessage(defaultMessage);
                setOpenCommit(true);
              }}
            >
              提交这次改动
            </button>
          )}
          <span className="t-mini hist-file">{doc.name}</span>
        </div>

        {openCommit && (
          <div className="hist-commit">
            <input
              value={message}
              autoFocus
              spellCheck={false}
              onChange={(event) => setMessage(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void commit();
                if (event.key === "Escape") setOpenCommit(false);
              }}
              placeholder="提交说明"
            />
            <button className="btn btn-sm" data-variant="primary" onClick={() => void commit()} disabled={committing}>
              {committing ? "提交中…" : "提交"}
            </button>
            <button className="btn btn-sm" data-variant="ghost" onClick={() => setOpenCommit(false)} disabled={committing}>
              取消
            </button>
          </div>
        )}

        <div className="hist-diff">
          {identical && <div className="hist-none">这次提交之后没有再改动</div>}
          {!identical &&
            rows.map((row, i) =>
              row.kind === "gap" ? (
                <div className="dl-gap" key={`gap-${i}`}>
                  ⋯ {row.count} 行未改动
                </div>
              ) : (
                <div className="dl" data-kind={row.kind} key={i}>
                  <span className="dl-s">{row.kind === "add" ? "+" : row.kind === "del" ? "−" : ""}</span>
                  <span className="dl-n">{row.a ?? ""}</span>
                  <span className="dl-n">{row.b ?? ""}</span>
                  <span className="dl-t">{row.text === "" ? " " : row.text}</span>
                </div>
              ),
            )}
          {!diff && commits?.length !== 0 && <div className="hist-none">读取中…</div>}
        </div>
      </div>
    </div>
  );
}
