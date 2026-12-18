/**
 * 生成应用图标：切角面板 + 琥珀文档标记。
 * 零依赖，自带最小 PNG / ICO 编码器（无 canvas，无需原生编译）。
 */
import zlib from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";

const RES = 1024;
const OUT = "src-tauri/icons";

/* ---------- 绘制 ---------- */

const rgba = new Float32Array(RES * RES * 4); // 预乘前的线性叠加

function blend(x, y, [r, g, b], a) {
  if (x < 0 || y < 0 || x >= RES || y >= RES || a <= 0) return;
  const i = (y * RES + x) * 4;
  const sa = a;
  const da = rgba[i + 3];
  const oa = sa + da * (1 - sa);
  if (oa <= 0) return;
  rgba[i] = (r * sa + rgba[i] * da * (1 - sa)) / oa;
  rgba[i + 1] = (g * sa + rgba[i + 1] * da * (1 - sa)) / oa;
  rgba[i + 2] = (b * sa + rgba[i + 2] * da * (1 - sa)) / oa;
  rgba[i + 3] = oa;
}

const inChamfer = (px, py, x0, y0, x1, y1, cut) => {
  if (px < x0 || px > x1 || py < y0 || py > y1) return false;
  if (px < x0 + cut && py < y0 + cut) return px - x0 + (py - y0) >= cut;
  if (px > x1 - cut && py > y1 - cut) return x1 - px + (y1 - py) >= cut;
  return true;
};

function fillChamfer(x0, y0, x1, y1, cut, color) {
  for (let y = Math.floor(y0); y <= Math.ceil(y1); y += 1) {
    for (let x = Math.floor(x0); x <= Math.ceil(x1); x += 1) {
      if (inChamfer(x + 0.5, y + 0.5, x0, y0, x1, y1, cut)) blend(x, y, color, 1);
    }
  }
}

function fillRect(x0, y0, x1, y1, color, alpha = 1) {
  for (let y = Math.floor(y0); y < Math.ceil(y1); y += 1) {
    for (let x = Math.floor(x0); x < Math.ceil(x1); x += 1) {
      blend(x, y, color, alpha);
    }
  }
}

const s = (v) => v * RES;
const AMBER = [255, 180, 0];
const PANEL = [11, 13, 15];
const PANEL_2 = [17, 20, 23];
const WHITE = [255, 255, 255];

function draw() {
  const pad = s(0.035);
  const cut = s(0.15);

  // 外框：1px 琥珀描边 + 深色底
  fillChamfer(pad, pad, RES - pad, RES - pad, cut, AMBER);
  const inset = s(0.02);
  fillChamfer(pad + inset, pad + inset, RES - pad - inset, RES - pad - inset, cut - inset, PANEL);

  // 竖向微渐变：上亮下暗
  for (let y = 0; y < RES; y += 1) {
    const t = y / RES;
    const alpha = 0.5 * (1 - t) * 0.22;
    for (let x = 0; x < RES; x += 1) {
      const i = (y * RES + x) * 4;
      if (rgba[i + 3] < 0.9) continue;
      if (inChamfer(x + 0.5, y + 0.5, pad, pad, RES - pad, RES - pad, cut)) {
        blend(x, y, PANEL_2, alpha);
      }
    }
  }

  // 内衬细线
  const inner = s(0.075);
  for (let y = 0; y < RES; y += 1) {
    for (let x = 0; x < RES; x += 1) {
      const px = x + 0.5;
      const py = y + 0.5;
      const out = inChamfer(px, py, pad, pad, RES - pad, RES - pad, cut);
      const inside = inChamfer(
        px, py,
        pad + inner, pad + inner,
        RES - pad - inner, RES - pad - inner,
        cut * 0.72,
      );
      if (out && !inside) {
        const d = inChamfer(px, py, pad + inner - 2, pad + inner - 2, RES - pad - inner + 2, RES - pad - inner + 2, cut * 0.72);
        if (d) blend(x, y, WHITE, 0.1);
      }
    }
  }

  // 文档标记：左侧竖条 + 三条横线
  fillRect(s(0.235), s(0.32), s(0.285), s(0.70), AMBER);
  fillRect(s(0.32), s(0.315), s(0.755), s(0.375), AMBER);
  fillRect(s(0.32), s(0.475), s(0.755), s(0.535), AMBER);
  fillRect(s(0.32), s(0.635), s(0.60), s(0.695), AMBER);

}

draw();

/* ---------- 降采样 ---------- */

function resize(target) {
  const out = Buffer.alloc(target * target * 4);
  const ratio = RES / target;
  for (let y = 0; y < target; y += 1) {
    for (let x = 0; x < target; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let n = 0;
      const x0 = Math.floor(x * ratio);
      const y0 = Math.floor(y * ratio);
      const x1 = Math.min(RES, Math.ceil((x + 1) * ratio));
      const y1 = Math.min(RES, Math.ceil((y + 1) * ratio));
      for (let sy = y0; sy < y1; sy += 1) {
        for (let sx = x0; sx < x1; sx += 1) {
          const i = (sy * RES + sx) * 4;
          const alpha = rgba[i + 3];
          r += rgba[i] * alpha;
          g += rgba[i + 1] * alpha;
          b += rgba[i + 2] * alpha;
          a += alpha;
          n += 1;
        }
      }
      const o = (y * target + x) * 4;
      if (a > 0) {
        out[o] = Math.round(Math.min(255, r / a));
        out[o + 1] = Math.round(Math.min(255, g / a));
        out[o + 2] = Math.round(Math.min(255, b / a));
      }
      out[o + 3] = Math.round((a / n) * 255);
    }
  }
  return out;
}

/* ---------- PNG ---------- */

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(size, pixels) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (stride + 1)] = 0;
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/* ---------- ICO ---------- */

function encodeIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);
  const dir = Buffer.alloc(16 * entries.length);
  let offset = 6 + 16 * entries.length;
  entries.forEach((entry, index) => {
    const base = index * 16;
    dir[base] = entry.size >= 256 ? 0 : entry.size;
    dir[base + 1] = entry.size >= 256 ? 0 : entry.size;
    dir.writeUInt16LE(1, base + 4);
    dir.writeUInt16LE(32, base + 6);
    dir.writeUInt32LE(entry.png.length, base + 8);
    dir.writeUInt32LE(offset, base + 12);
    offset += entry.png.length;
  });
  return Buffer.concat([header, dir, ...entries.map((entry) => entry.png)]);
}

/* ---------- 输出 ---------- */

mkdirSync(OUT, { recursive: true });

const targets = [16, 24, 32, 48, 64, 128, 256, 512];
const pngs = new Map();
for (const size of targets) pngs.set(size, encodePng(size, resize(size)));

writeFileSync(`${OUT}/32x32.png`, pngs.get(32));
writeFileSync(`${OUT}/128x128.png`, pngs.get(128));
writeFileSync(`${OUT}/128x128@2x.png`, pngs.get(256));
writeFileSync(`${OUT}/icon.png`, pngs.get(512));
writeFileSync(
  `${OUT}/icon.ico`,
  encodeIco([16, 24, 32, 48, 64, 128, 256].map((size) => ({ size, png: pngs.get(size) }))),
);

console.log(`icons written to ${OUT} (${targets.join(", ")} px)`);
