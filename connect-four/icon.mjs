// Procedural icon: a grey Connect Four grid, a red disc dropping into a
// column. Pure Node, super-sample → box-downsample. Deterministic.
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 16;

const CARD = [22, 28, 42];
const MASK = [216, 216, 216];
const MASK_D = [176, 180, 188];
const HOLE = [16, 20, 30];
const RED_H = [255, 138, 122];
const RED = [239, 69, 59];
const BLUE_H = [110, 164, 255];
const BLUE = [0, 89, 255];

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD, MASK, MASK_D, HOLE, RED_H, RED, BLUE_H, BLUE]) {
    for (let s = 0; s <= 3; s++) pal.push(mix(b, [255, 255, 255], s * 0.1).map(Math.round));
    pal.push(mix(b, [0, 0, 0], 0.35).map(Math.round));
  }
  return pal;
}
function nearest(pal, r, g, b) {
  let bi = 1, bd = 1e9;
  for (let i = 1; i < pal.length; i++) {
    const p = pal[i], dr = p[0] - r, dg = p[1] - g, db = p[2] - b, d = dr * dr + dg * dg + db * db;
    if (d < bd) { bd = d; bi = i; }
  }
  return bi;
}
function inCard(x, y, m, r) {
  const lo = m, hi = OUT - m;
  if (x < lo || x > hi || y < lo || y > hi) return false;
  const cx = Math.min(Math.max(x, lo + r), hi - r), cy = Math.min(Math.max(y, lo + r), hi - r);
  if (x >= lo + r && x <= hi - r) return true;
  if (y >= lo + r && y <= hi - r) return true;
  const dx = x - cx, dy = y - cy; return dx * dx + dy * dy <= r * r;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const m = 8, rad = 18;
  const COLS = 7, ROWS = 6;
  const bx = 14, by = 28, bw = OUT - 28, bh = OUT - 40;
  const cellW = bw / COLS, cellH = bh / ROWS;
  const holeR = Math.min(cellW, cellH) * 0.42;
  const dropCol = 3;
  const dropRow = 4;
  const dropY0 = 18;
  const dropY1 = by + (dropRow + 0.5) * cellH;
  const hold = 3;
  const dropFrames = FRAMES - 1 - hold;
  let u = f <= dropFrames ? f / dropFrames : 1;
  if (u < 1) u = u * u; // gravity
  let dropY = dropY0 + (dropY1 - dropY0) * u;
  if (f > dropFrames && f < FRAMES - 1) {
    const b = (f - dropFrames) / hold;
    dropY = dropY1 - Math.sin(b * Math.PI) * 5;
  }
  // settled discs (row, col, red?) — a short game; the dropping red lands on 4,3
  const settled = [
    [5, 1, false], [5, 2, true], [5, 3, false], [5, 4, true],
    [4, 2, false], [4, 4, true],
    [3, 4, false],
  ];
  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = px / SS, y = py / SS;
    let col = null, a = 0;
    if (inCard(x, y, m, rad)) {
      a = 1;
      col = CARD.slice();
      const inside = x >= bx && x <= bx + bw && y >= by && y <= by + bh;
      if (inside) {
        col = mix(MASK, MASK_D, Math.max(0, Math.min(1, (x + y) / (OUT * 2))));
        for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
          const cx = bx + (c + 0.5) * cellW, cy = by + (r + 0.5) * cellH;
          const d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
          if (d <= holeR * holeR) {
            col = HOLE.slice();
            for (const s of settled) {
              if (s[0] === r && s[1] === c) {
                const u = (x - (cx - 2)) / (holeR * 2);
                col = s[2] ? mix(RED_H, RED, Math.max(0, Math.min(1, u)))
                           : mix(BLUE_H, BLUE, Math.max(0, Math.min(1, u)));
              }
            }
            if (c === dropCol && r === dropRow) {
              const dd = (x - cx) * (x - cx) + (y - dropY) * (y - dropY);
              if (dd <= holeR * holeR && Math.abs(dropY - cy) < holeR * 1.1) {
                const du = (x - (cx - 2)) / (holeR * 2);
                col = mix(RED_H, RED, Math.max(0, Math.min(1, du)));
              }
            }
          }
        }
      }
      // falling disc — including the frames where it is still above the grid
      {
        const cx = bx + (dropCol + 0.5) * cellW;
        const dd = (x - cx) * (x - cx) + (y - dropY) * (y - dropY);
        if (dd <= holeR * holeR) {
          const du = (x - (cx - 2)) / (holeR * 2);
          col = mix(RED_H, RED, Math.max(0, Math.min(1, du)));
        }
      }
    }
    const o = (py * RW + px) * 4;
    if (a) { rgba[o] = col[0]; rgba[o + 1] = col[1]; rgba[o + 2] = col[2]; rgba[o + 3] = 1; }
  }
  const idx = new Uint8Array(OUT * OUT);
  for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
    let r = 0, g = 0, b = 0, a = 0, nss = SS * SS;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const o = (((y * SS + sy) * RW) + (x * SS + sx)) * 4;
      r += rgba[o]; g += rgba[o + 1]; b += rgba[o + 2]; a += rgba[o + 3];
    }
    if (a / nss < 0.5) { idx[y * OUT + x] = 0; continue; }
    idx[y * OUT + x] = nearest(pal, r / nss, g / nss, b / nss);
  }
  return idx;
}

export function connectFourIcon() {
  const pal = buildPalette();
  const frames = [];
  for (let f = 0; f < FRAMES; f++) frames.push(frameIndices(pal, f));
  const CT = 64;
  const flat = new Array(CT * 3).fill(0);
  for (let i = 0; i < pal.length && i < CT; i++) {
    flat[i * 3] = pal[i][0] | 0; flat[i * 3 + 1] = pal[i][1] | 0; flat[i * 3 + 2] = pal[i][2] | 0;
  }
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 6, frames, delayCs: 8, transparentIndex: 0 };
}

import { deflateSync } from 'node:zlib';

const GLYPHS = {
  'A': [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  'C': [0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110],
  'D': [0b11110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b11110],
  'E': [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  'F': [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000],
  'G': [0b01110, 0b10001, 0b10000, 0b10111, 0b10001, 0b10001, 0b01110],
  'H': [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  'I': [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b11111],
  'M': [0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001],
  'N': [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
  'O': [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  'P': [0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000],
  'R': [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  'S': [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  'T': [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  'U': [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  ' ': [0, 0, 0, 0, 0, 0, 0],
};
