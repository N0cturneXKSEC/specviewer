import { useEffect, useRef } from "react";

export interface RadialItem {
  key: string;
  label: string;
  icon: React.ReactNode;
  run: () => void;
}

/** 03 · Radial Menu：角度 200° + i×46.7°，半径 66px，错峰 30ms 展开，Esc 关闭。 */
export function RadialMenu({
  x,
  y,
  items,
  onClose,
}: {
  x: number;
  y: number;
  items: RadialItem[];
  onClose: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const first = root.current?.querySelector<HTMLButtonElement>(".radial-item");
    first?.focus({ preventScroll: true });

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    const onDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown, true);
    };
  }, [onClose]);

  const radius = 80;
  // 5 项时按 46.7° 会绕回起点，项多就把弧摊窄一点
  const step = items.length > 4 ? 38 : 46.7;
  // 靠近左边缘时把弧镜像到右侧，避免按钮被视口裁掉
  const flip = x < 176;
  const cx = Math.min(Math.max(x + (flip ? 18 : -6), 6), window.innerWidth - 14);
  const cy = Math.min(Math.max(y, 104), window.innerHeight - 30);

  return (
    <div
      className="radial"
      ref={root}
      style={{ left: cx, top: cy }}
      role="menu"
      aria-label="文件操作"
    >
      <span className="radial-center" aria-hidden />
      {items.map((item, index) => {
        const angle = ((flip ? 340 - index * step : 200 + index * step) * Math.PI) / 180;
        const dx = Math.cos(angle) * radius;
        const dy = Math.sin(angle) * radius + 20;
        return (
          <button
            key={item.key}
            className="radial-item"
            role="menuitem"
            style={{
              ["--dx" as string]: `${dx}px`,
              ["--dy" as string]: `${dy}px`,
              ["--i" as string]: index,
            }}
            onClick={() => {
              item.run();
              onClose();
            }}
            title={item.label}
            aria-label={item.label}
          >
            {item.icon}
            <span className="radial-label">{item.label}</span>
          </button>
        );
      })}
      <div className="radial-scan" aria-hidden />
    </div>
  );
}
