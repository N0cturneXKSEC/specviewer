import { useEffect, useRef } from "react";
import { bindDrag, createSpring, motionEnabled, rubberBand } from "../lib/motion";

const SWEEP = 135;

/**
 * 03 · Detent Dial。指针角度 → 档位吸附，越界橡皮筋。
 * 参数取自交互目录：总扫角 270°（±135°）、atan2(dx,-dy)、
 * 拖拽时向档位拉 32%、越界 limit 22。
 */
export function DetentDial({
  index,
  count,
  unit,
  onChange,
  label,
}: {
  index: number;
  count: number;
  unit: string;
  onChange: (next: number) => void;
  label: string;
}) {
  const dial = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  const output = useRef<HTMLSpanElement>(null);
  const ticks = useRef<HTMLDivElement>(null);
  const state = useRef(index);
  const spring = useRef<ReturnType<typeof createSpring> | null>(null);
  const pop = useRef<Animation | null>(null);

  const step = (SWEEP * 2) / Math.max(1, count - 1);
  const angleOf = (value: number) => -SWEEP + value * step;

  useEffect(() => {
    const springInstance = createSpring(angleOf(state.current), (turn) => {
      dial.current?.style.setProperty("--turn", `${turn}deg`);
    });
    spring.current = springInstance;
    springInstance.set(angleOf(state.current));

    // 刻度只生成一次
    if (ticks.current && ticks.current.childElementCount === 0) {
      for (let i = 0; i < count; i += 1) {
        const tick = document.createElement("i");
        tick.style.setProperty("--a", `${angleOf(i)}deg`);
        ticks.current.appendChild(tick);
      }
    }
    return () => springInstance.stop();
  }, [count]);

  // 外部值变化（键盘、重置）时落位
  useEffect(() => {
    if (state.current === index) return;
    const previous = state.current;
    state.current = index;
    spring.current?.to(angleOf(index));
    paintTicks(index);
    if (motionEnabled() && output.current) {
      pop.current?.cancel();
      pop.current = output.current.animate(
        [
          { transform: `translateY(${index > previous ? 7 : -7}px)`, opacity: 0.2 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 260, easing: "cubic-bezier(.2,.9,.3,1.2)" },
      );
      const tick = ticks.current?.children[index];
      tick?.animate([{ scale: "1 1.6" }, { scale: "1 1" }], { duration: 300, easing: "ease-out" });
    }
  }, [index]);

  function paintTicks(value: number) {
    Array.from(ticks.current?.children ?? []).forEach((tick, i) =>
      tick.toggleAttribute("data-on", i <= value),
    );
  }

  useEffect(() => {
    paintTicks(index);
  }, [index]);

  useEffect(() => {
    const handle = knob.current;
    if (!handle) return;
    let dragAngle = 0;
    let offset = 0;

    const pointerAngle = (event: PointerEvent) => {
      const box = handle.getBoundingClientRect();
      const dx = event.clientX - (box.left + box.width / 2);
      const dy = event.clientY - (box.top + box.height / 2);
      if (Math.hypot(dx, dy) < box.width * 0.07) return dragAngle;
      const angle = (Math.atan2(dx, -dy) * 180) / Math.PI;
      return Math.abs(angle) > SWEEP ? (dragAngle < 0 ? -SWEEP : SWEEP) : angle;
    };

    const off = bindDrag(handle, {
      horizontal: false,
      start(event) {
        spring.current?.stop();
        dragAngle = spring.current?.value ?? angleOf(state.current);
        offset = dragAngle - pointerAngle(event);
        dial.current?.setAttribute("data-dragging", "");
        return true;
      },
      move(event) {
        const angle = pointerAngle(event);
        dragAngle = angle;
        const turn = rubberBand(angle + offset, -SWEEP, SWEEP, 22);
        const next = Math.min(count - 1, Math.max(0, Math.round((turn + SWEEP) / step)));
        const detent = angleOf(next);
        const pulled = motionEnabled() ? detent + (turn - detent) * 0.32 : detent;
        spring.current?.set(pulled);
        if (next !== state.current) {
          state.current = next;
          paintTicks(next);
          onChange(next);
        }
      },
      end() {
        dial.current?.removeAttribute("data-dragging");
        spring.current?.to(angleOf(state.current));
      },
    });
    return off;
  }, [count, onChange, step]);

  return (
    <div className="dial-wrap">
      <div
        className="dial"
        ref={dial}
        style={{ ["--turn" as string]: `${angleOf(index)}deg` }}
      >
        <div className="dial-ticks" ref={ticks} aria-hidden />
        <div
          className="dial-knob"
          ref={knob}
          role="slider"
          tabIndex={0}
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={count - 1}
          aria-valuenow={index}
          aria-valuetext={`${index + 1} / ${count}`}
          onKeyDown={(event) => {
            const delta: Record<string, number> = {
              ArrowUp: 1,
              ArrowRight: 1,
              ArrowDown: -1,
              ArrowLeft: -1,
            };
            let next: number | null = delta[event.key] === undefined ? null : state.current + delta[event.key];
            if (event.key === "Home") next = 0;
            if (event.key === "End") next = count - 1;
            if (next === null) return;
            event.preventDefault();
            const clamped = Math.min(count - 1, Math.max(0, next));
            if (clamped === state.current) return;
            onChange(clamped);
          }}
        >
          <span className="dial-notch" aria-hidden />
        </div>
        <span className="dial-value" ref={output} aria-hidden>
          {index + 1}
        </span>
      </div>
      <div className="dial-label">
        <span>{label}</span>
        <b>{unit}</b>
      </div>
    </div>
  );
}
