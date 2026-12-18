import { useEffect, useRef } from "react";
import { clamp01, motionEnabled, smooth } from "../lib/motion";

export type AgentState =
  | "thinking"
  | "reasoning"
  | "searching"
  | "reading"
  | "remembering"
  | "writing"
  | "waiting"
  | "done";

/**
 * 04 · Agent 八状态点阵。
 * 同一网格、同一胶囊尺寸，只换点阵与颜色；形状本身可区分（灰度下仍可读）。
 */
const STATES: Record<AgentState, { color: string; period: number }> = {
  thinking: { color: "#F5B544", period: 1.6 },
  reasoning: { color: "#A78BFA", period: 1.8 },
  searching: { color: "#22D3EE", period: 1.4 },
  reading: { color: "#3B82F6", period: 1.6 },
  remembering: { color: "#E879F9", period: 2.0 },
  writing: { color: "#FB7185", period: 1.2 },
  waiting: { color: "#E5E7EB", period: 2.4 },
  done: { color: "#34D399", period: 2.0 },
};

const PATH_CHECK = [[0, 3], [1, 4], [2, 3], [3, 1], [4, 0]];
const PATH_REASON = [[2, 4], [2, 3], [2, 2], [1, 1], [3, 1]];

function diamondWave(i: number, j: number, t: number, period: number) {
  const ring = Math.abs(i - 2) + Math.abs(j - 2);
  const phase = ((t % period) / period) * Math.PI * 2;
  return 0.1 + 0.9 * smooth(Math.sin(phase * 2 - ring * 1.1) * 0.5 + 0.5);
}

function reasonWave(i: number, j: number, t: number, period: number) {
  const lit = ((t % period) / period) * (PATH_REASON.length + 1);
  const index = PATH_REASON.findIndex(([x, y]) => x === i && y === j);
  if (index === -1) return 0.08;
  return 0.12 + 0.88 * Math.exp(-Math.pow(index - lit, 2) * 1.8);
}

function searchWave(i: number, j: number, t: number, period: number) {
  const dx = i - 2;
  const dy = j - 2;
  if (dx === 0 && dy === 0) return 0.5;
  const angle = Math.atan2(dy, dx);
  const sweep = ((t % period) / period) * Math.PI * 2 - Math.PI / 2;
  let delta = Math.abs(angle - sweep) % (Math.PI * 2);
  if (delta > Math.PI) delta = Math.PI * 2 - delta;
  const ring = Math.hypot(dx, dy) / 2.8;
  return 0.08 + 0.92 * Math.max(0, 1 - delta / 0.55) * (0.45 + ring * 0.55);
}

function readWave(i: number, j: number, t: number, period: number) {
  const progress = ((t % period) / period) * 5;
  const row = Math.floor(progress);
  if (j < row) return 0.82;
  if (j === row) return 0.12 + 0.78 * smooth((progress - row) * 1.1 - i * 0.12);
  return 0.08;
}

const SPIRAL = Array.from({ length: 25 }, (_, index) => {
  const i = index % 5;
  const j = Math.floor(index / 5);
  return { i, j, angle: Math.atan2(j - 2, i - 2) + Math.PI, radius: Math.hypot(i - 2, j - 2) };
}).sort((a, b) => a.angle - b.angle || b.radius - a.radius);

function rememberWave(i: number, j: number, t: number, period: number) {
  const lit = ((t % period) / period) * 25;
  const order = SPIRAL.findIndex((dot) => dot.i === i && dot.j === j);
  return 0.1 + 0.9 * Math.exp(-Math.pow(order - lit, 2) / 6);
}

function writeWave(i: number, j: number, t: number, period: number) {
  const cursor = ((t % period) / period) * 6;
  if (j !== 2 && j !== 3) return 0.06;
  if (i < cursor - 1) return 0.38;
  if (i < cursor) return 0.9;
  return 0.07;
}

function waitWave(i: number, j: number, t: number, period: number) {
  const progress = (t % period) / period;
  const grain = 0.55 + 0.45 * Math.cos(i * 0.9 + i * i * 0.08);
  if (j === 2) {
    const x = progress * 4;
    return 0.1 + 0.85 * Math.exp(-Math.pow(i - x, 2) * 2.2);
  }
  if (j < 2) return 0.72 * clamp01(1 - progress * 1.45) * grain;
  return 0.72 * clamp01(progress * 1.45 - 0.25) * grain;
}

function doneWave(i: number, j: number, t: number, period: number) {
  const progress = (t % period) / period;
  const lit = Math.min(PATH_CHECK.length, Math.floor(progress * (PATH_CHECK.length + 2)));
  const index = PATH_CHECK.findIndex(([x, y]) => x === i && y === j);
  if (index === -1) return 0.08 + 0.18 * smooth(progress);
  return index < lit ? 0.95 : 0.1;
}

const WAVES: Record<AgentState, typeof diamondWave> = {
  thinking: diamondWave,
  reasoning: reasonWave,
  searching: searchWave,
  reading: readWave,
  remembering: rememberWave,
  writing: writeWave,
  waiting: waitWave,
  done: doneWave,
};

const STATIC_T = 0.75;

function paint(canvas: HTMLCanvasElement, state: AgentState, time: number) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const size = canvas.clientWidth || 26;
  if (canvas.width !== Math.round(size * ratio)) {
    canvas.width = Math.round(size * ratio);
    canvas.height = Math.round(size * ratio);
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, size, size);
  const meta = STATES[state];
  const wave = WAVES[state];
  const pad = size * 0.1;
  const pitch = (size - pad * 2) / 4;
  const radius = pitch * 0.31;
  for (let j = 0; j < 5; j += 1) {
    for (let i = 0; i < 5; i += 1) {
      const alpha = clamp01(wave(i, j, time, meta.period));
      context.globalAlpha = alpha * 0.92;
      context.fillStyle = meta.color;
      context.beginPath();
      context.arc(pad + i * pitch, pad + j * pitch, radius * (0.7 + alpha * 0.45), 0, Math.PI * 2);
      context.fill();
    }
  }
  context.globalAlpha = 1;
}

export function AgentPill({
  state,
  label,
  active = true,
  size = 26,
  quiet = false,
}: {
  state: AgentState;
  label: string;
  active?: boolean;
  size?: number;
  quiet?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    let frame = 0;
    let visible = true;
    const start = performance.now();

    if (!active) {
      paint(node, state, STATIC_T);
      return;
    }

    const loop = (now: number) => {
      if (!visible) return;
      paint(node, state, motionEnabled() ? (now - start) / 1000 : STATIC_T);
      if (state === "done") return;
      frame = requestAnimationFrame(loop);
    };

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      cancelAnimationFrame(frame);
      if (visible) frame = requestAnimationFrame(loop);
    });
    io.observe(node);
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
    };
  }, [state, active]);

  return (
    <span
      className="agent-pill"
      data-quiet={quiet ? "1" : "0"}
      data-state={state}
      style={{ ["--state-color" as string]: STATES[state].color }}
      title={label}
    >
      <canvas ref={canvas} style={{ width: size, height: size }} aria-hidden />
      <span className="agent-label">{label}</span>
    </span>
  );
}
