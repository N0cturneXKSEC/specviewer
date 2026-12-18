import { useEffect, useRef, useState } from "react";
import { THEMES } from "../lib/theme";

/** 标题栏里的主题色点，点开是一块小色板 */
export function ThemeSwatch({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="theme-swatch" ref={root}>
      <button
        className="theme-btn"
        onClick={() => setOpen((v) => !v)}
        aria-label="主题色"
        aria-expanded={open}
        title="主题色"
      >
        <i />
      </button>

      {open && (
        <div className="theme-panel" role="menu" aria-label="主题色板">
          <div className="theme-panel-head t-mini">ACCENT</div>
          <div className="theme-grid">
            {THEMES.map((theme) => (
              <button
                key={theme.key}
                className="theme-cell"
                data-on={theme.value.toLowerCase() === value.toLowerCase() ? "1" : "0"}
                style={{ ["--c" as string]: theme.value }}
                onClick={() => {
                  onChange(theme.value);
                  setOpen(false);
                }}
                title={`${theme.label} ${theme.en}`}
                aria-label={theme.label}
              >
                <i />
              </button>
            ))}
          </div>
          <div className="theme-panel-foot t-mini">
            {THEMES.find((theme) => theme.value.toLowerCase() === value.toLowerCase())?.en ?? "CUSTOM"}
          </div>
        </div>
      )}
    </div>
  );
}
