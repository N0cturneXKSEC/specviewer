import { useEffect, useRef } from "react";
import { SHORTCUT_GROUPS } from "../lib/shortcuts";

/** `?` 唤出的快捷键面板：只读一张表，不承载任何操作 */
export function Shortcuts({ onClose }: { onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" || (event.key === "?" && !event.metaKey && !event.ctrlKey)) {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    panel.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="sheet" onPointerDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="sheet-panel" ref={panel} tabIndex={-1} role="dialog" aria-label="快捷键">
        <div className="sheet-head">
          <span className="t-mini">SHORTCUTS</span>
          <b>键盘与鼠标</b>
          <button className="sheet-x" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </div>

        <div className="sheet-body">
          {SHORTCUT_GROUPS.map((group) => (
            <section className="sheet-group" key={group.name}>
              <h3 className="t-mini">{group.name}</h3>
              {group.items.map((item) => (
                <div className="sheet-row" key={item.keys.join("+") + item.what}>
                  <span className="sheet-keys">
                    {item.keys.map((key, index) => (
                      <span key={key} className="sheet-key">
                        {index > 0 && <i>+</i>}
                        <kbd>{key}</kbd>
                      </span>
                    ))}
                  </span>
                  <span className="sheet-what">
                    {item.what}
                    {item.note && <em>{item.note}</em>}
                  </span>
                </div>
              ))}
            </section>
          ))}
        </div>

        <div className="sheet-foot">
          <span>
            <b>?</b> 或 <b>ESC</b> 关闭
          </span>
          <span>SPECVIEWER 0.2.0</span>
        </div>
      </div>
    </div>
  );
}
