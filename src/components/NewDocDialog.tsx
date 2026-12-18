import { useEffect, useRef, useState } from "react";
import { TEMPLATES } from "../lib/templates";

/** 新建文档：文件名 + 模板，直接落在指定目录 */
export function NewDocDialog({
  open,
  dir,
  onClose,
  onCreate,
}: {
  open: boolean;
  dir: string;
  onClose: () => void;
  onCreate: (name: string, content: string) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [template, setTemplate] = useState(TEMPLATES[1].key);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setName("");
    setTemplate(TEMPLATES[1].key);
    setError("");
    setBusy(false);
    window.setTimeout(() => input.current?.focus(), 80);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        void submit();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  async function submit() {
    const clean = name.trim();
    if (!clean) {
      setError("请输入文件名");
      return;
    }
    const picked = TEMPLATES.find((item) => item.key === template) ?? TEMPLATES[0];
    const date = new Date().toISOString().slice(0, 10);
    setBusy(true);
    try {
      await onCreate(clean, picked.body(clean.replace(/\.md$/i, ""), date));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  if (!open) return null;

  return (
    <div className="confirm">
      <div className="confirm-panel" style={{ width: "min(520px, calc(100vw - 48px))" }}>
        <div className="confirm-head">
          <span className="t-mini">NEW DOCUMENT</span>
          <span className="t-mini">{dir || "根目录"}</span>
        </div>

        <div className="newdoc-field">
          <label htmlFor="newdoc-name">文件名</label>
          <input
            id="newdoc-name"
            ref={input}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setError("");
            }}
            placeholder="research-136-某款游戏"
            spellCheck={false}
          />
          <span className="newdoc-ext">.md</span>
        </div>

        <div className="newdoc-templates">
          {TEMPLATES.map((item) => (
            <button
              key={item.key}
              className="newdoc-template"
              data-on={template === item.key ? "1" : "0"}
              onClick={() => setTemplate(item.key)}
            >
              <b>{item.label}</b>
              <span>{item.hint}</span>
            </button>
          ))}
        </div>

        <div className="confirm-foot">
          {error && <span className="err">{error}</span>}
          <div style={{ flex: 1 }} />
          <button className="btn btn-sm" data-variant="ghost" onClick={onClose}>
            取消
          </button>
          <button className="btn btn-sm" data-variant="primary" onClick={() => void submit()} disabled={busy}>
            {busy ? "创建中…" : "创建并打开"}
          </button>
        </div>
      </div>
    </div>
  );
}
