/**
 * 运动引擎：阻尼弹簧 + 减少动态降级。
 * 参数与 frontend-motion-atlas/02-motion-engine 一致：阻尼 15、角频率 13、稳定 0.48s。
 */

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const reducedQuery =
  typeof window !== "undefined"
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : null;

export function motionEnabled(): boolean {
  return !reducedQuery?.matches;
}

export function onMotionPreferenceChange(fn: (enabled: boolean) => void): () => void {
  if (!reducedQuery) return () => {};
  const handler = () => fn(!reducedQuery.matches);
  reducedQuery.addEventListener("change", handler);
  return () => reducedQuery.removeEventListener("change", handler);
}

/** 橡皮筋：越界后按 35% 衰减并收敛到 limit。 */
export function rubberBand(value: number, min: number, max: number, limit = 28) {
  const edge = clamp(value, min, max);
  const excess = (value - edge) * 0.35;
  return edge + excess / (1 + Math.abs(excess) / limit);
}

export interface Spring {
  readonly value: number;
  set(next: number): void;
  to(target: number, velocity?: number): void;
  stop(): void;
}

/**
 * 单值阻尼弹簧。paint 每帧收到插值，to() 永远从当前值继续，因此可随时反向。
 * 帧率无关：用真实经过时间计算。
 */
export function createSpring(
  initial: number,
  paint: (value: number) => void,
  still: () => boolean = () => !motionEnabled(),
): Spring {
  let value = initial;
  let frame = 0;

  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }

  function set(next: number) {
    stop();
    value = next;
    paint(value);
  }

  function to(target: number, velocity = 0) {
    stop();
    if (still() || Math.abs(target - value) < 0.4) return set(target);
    const from = value;
    const start = performance.now();

    function tick(now: number) {
      const time = Math.max(0, now - start) / 1000;
      if (still() || time >= 0.48) return set(target);
      const decay = Math.exp(-15 * time);
      const distance = from - target;
      const speed = clamp(velocity, -1100, 1100);
      value =
        target +
        decay *
          (distance * Math.cos(13 * time) +
            ((speed + 15 * distance) / 13) * Math.sin(13 * time));
      paint(value);
      frame = requestAnimationFrame(tick);
    }

    frame = requestAnimationFrame(tick);
  }

  return {
    get value() {
      return value;
    },
    set,
    to,
    stop,
  };
}

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export const smooth = (v: number) => {
  const x = clamp01(v);
  return x * x * (3 - 2 * x);
};

export function vibrate(kind: "tap" | "impact" = "tap") {
  if (kind === "tap") navigator.vibrate?.(10);
  if (kind === "impact") navigator.vibrate?.([8, 24, 12]);
}

export interface DragEndInfo {
  released: boolean;
  vx: number;
  vy: number;
}

/**
 * 统一指针拖拽（02 · 运动引擎）。返回的 end 回调给出释放速度与是否真正释放。
 * horizontal: 只允许水平拖拽，并在触屏上先赢过纵向滚动。
 */
export function bindDrag(
  handle: HTMLElement,
  options: {
    start?: (event: PointerEvent) => boolean | void;
    move?: (event: PointerEvent) => void;
    end?: (event: PointerEvent, info: DragEndInfo) => void;
    horizontal?: boolean;
  } = {},
): () => void {
  const { start, move, end, horizontal = false } = options;
  const view = handle.ownerDocument.defaultView;
  const doc = handle.ownerDocument;
  let active: AbortController | undefined;

  const onDown = (down: PointerEvent) => {
    if (active || down.button !== 0 || !down.isPrimary || down.ctrlKey) return;
    const listeners = new AbortController();
    const opts = { signal: listeners.signal, capture: true };
    const origin = down;
    const pendingTouch = horizontal && down.pointerType === "touch";
    let started = false;
    const samples = [{ x: down.clientX, y: down.clientY, time: down.timeStamp }];
    active = listeners;

    function begin() {
      if (start?.(origin) === false) return false;
      started = true;
      handle.dataset.pointerActive = "";
      handle.focus({ preventScroll: true });
      handle.setPointerCapture(origin.pointerId);
      return true;
    }

    function finish(event: PointerEvent, released = false) {
      if (active !== listeners) return;
      active = undefined;
      listeners.abort();
      if (!started) return;
      delete handle.dataset.pointerActive;
      if (handle.hasPointerCapture(origin.pointerId)) {
        handle.releasePointerCapture(origin.pointerId);
      }
      const last = samples[samples.length - 1];
      const first = samples[0];
      const age = released ? event.timeStamp - last.time : Infinity;
      const seconds = Math.max(0.008, (last.time - first.time) / 1000);
      const weight = Math.max(0, 1 - age / 100);
      end?.(event, {
        released,
        vx: ((last.x - first.x) * weight) / seconds,
        vy: ((last.y - first.y) * weight) / seconds,
      });
    }

    if (!pendingTouch && !begin()) return finish(down);
    if (down.pointerType === "mouse") down.preventDefault();

    view?.addEventListener(
      "pointermove",
      (event) => {
        if (event.pointerId !== origin.pointerId) return;
        if (event.pointerType === "mouse" && !(event.buttons & 1)) return finish(event);
        if (!started) {
          const x = Math.abs(event.clientX - origin.clientX);
          const y = Math.abs(event.clientY - origin.clientY);
          if (y >= 7 && y >= x) return finish(event);
          if (x < 7 || x <= y) return;
          if (!begin()) return finish(event);
        }
        const point = { x: event.clientX, y: event.clientY, time: event.timeStamp };
        samples.push(point);
        while (samples.length > 2 && point.time - samples[1].time >= 100) samples.shift();
        move?.(event);
      },
      opts,
    );

    for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
      view?.addEventListener(
        type,
        (event) => {
          if (event.pointerId !== origin.pointerId) return;
          if (type === "lostpointercapture" && event.composedPath()[0] !== handle) return;
          finish(event, type === "pointerup");
        },
        opts,
      );
    }

    for (const type of ["contextmenu", "blur", "pagehide"] as const) {
      view?.addEventListener(type, (event) => finish(event as PointerEvent), {
        signal: listeners.signal,
        capture: type === "contextmenu",
      });
    }
    doc.addEventListener("visibilitychange", () => finish(down), opts);
  };

  handle.addEventListener("pointerdown", onDown);
  return () => handle.removeEventListener("pointerdown", onDown);
}
