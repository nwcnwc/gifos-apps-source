// Procedural icon for Catch the Cat: a dark rounded card holding a honeycomb
// of hexes with a black cat on it. Walls blink in; the cat hops one cell.
// Pure Node, super-sample → box-downsample → small palette; deterministic.
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;

const CARD_A = [18, 24, 40];
const CARD_B = [10, 14, 26];
const HEX = [36, 48, 68];
const HEX_D = [22, 32, 48];
const WALL = [61, 143, 122];
const WALL_H = [140, 220, 190];
const GOLD = [232, 176, 90];
const CAT = [18, 16, 20];
const CAT_E = [240, 220, 160];

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD_A, CARD_B, HEX, HEX_D, WALL, WALL_H, GOLD, CAT, CAT_E]) {
    for (let s = 0; s <= 3; s++) pal.push(mix(b, [255, 255, 255], s * 0.1).map(Math.round));
    pal.push(mix(b, [0, 0, 0], 0.25).map(Math.round));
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

function inDot(px, py, cx, cy, r) {
  return (px - cx) * (px - cx) + (py - cy) * (py - cy) <= r * r;
}

function catBlob(px, py, cx, cy, sc, face) {
  // head
  const hx = cx + face * sc * 0.15, hy = cy - sc * 0.35;
  const hd = Math.hypot(px - hx, py - hy);
  if (hd < sc * 0.55) return 'body';
  // ears
  const e1x = hx - sc * 0.38, e1y = hy - sc * 0.42;
  const e2x = hx + sc * 0.32, e2y = hy - sc * 0.46;
  if (Math.hypot(px - e1x, py - e1y) < sc * 0.22) return 'body';
  if (Math.hypot(px - e2x, py - e2y) < sc * 0.20) return 'body';
  // body
  const bx = cx - face * sc * 0.05, by = cy + sc * 0.35;
  if (Math.hypot((px - bx) / 1.15, (py - by) / 0.85) < sc * 0.62) return 'body';
  // tail
  const tx = cx - face * sc * 0.85, ty = cy + sc * 0.15;
  const td = Math.hypot(px - tx, py - ty);
  if (td < sc * 0.18) return 'body';
  // eye
  const eyeX = hx + face * sc * 0.18, eyeY = hy - sc * 0.05;
  if (Math.hypot(px - eyeX, py - eyeY) < sc * 0.09) return 'eye';
  return null;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const t = f / FRAMES;
  const dx = 14.2, dy = 12.4, dotR = 5.1;
  const ox = 22, oy = 22;
  const catPath = [[2, 2], [3, 2], [3, 3], [4, 3], [4, 2], [5, 2]];
  const step = Math.min(catPath.length - 1, Math.floor(t * (catPath.length - 0.01)));
  const catCell = catPath[step];
  const walls = [[1, 1], [4, 1], [2, 3], [5, 3], [0, 4], [3, 5], [6, 4]];
  const lit = Math.floor(t * walls.length);
  const cell = (i, j) => ({ x: ox + i * dx + ((j & 1) ? dx / 2 : 0), y: oy + j * dy });

  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = px / SS, y = py / SS;
    let col = null, a = 0;
    if (inCard(x, y, 6, 22)) {
      a = 1;
      col = mix(CARD_A, CARD_B, Math.max(0, Math.min(1, (y - 6) / (OUT - 12))));
      for (let j = 0; j < 7; j++) for (let i = 0; i < 7; i++) {
        if (j === 0 && (i === 0 || i === 6)) continue;
        if (j === 6 && (i === 0 || i === 6)) continue;
        const c = cell(i, j);
        if (!inDot(x, y, c.x, c.y, dotR)) continue;
        const wallI = walls.findIndex((w) => w[0] === i && w[1] === j);
        if (wallI >= 0 && wallI <= lit) col = mix(WALL, WALL_H, wallI === lit ? 0.55 : 0.15);
        else col = mix(HEX, HEX_D, ((i + j) & 1) ? 0.35 : 0);
      }
      const cc = cell(catCell[0], catCell[1]);
      const bounce = Math.abs(Math.sin(t * Math.PI * catPath.length));
      const part = catBlob(x, y, cc.x, cc.y - bounce * 2.2, 6.2, 1);
      if (part === 'body') col = CAT;
      else if (part === 'eye') col = GOLD;
    }
    const o = (py * RW + px) * 4;
    if (a) { rgba[o] = col[0]; rgba[o + 1] = col[1]; rgba[o + 2] = col[2]; rgba[o + 3] = 1; }
  }
  const idx = new Uint8Array(OUT * OUT);
  for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
    let r = 0, g = 0, b = 0, a = 0, n = SS * SS;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const o = (((y * SS + sy) * RW) + (x * SS + sx)) * 4;
      r += rgba[o]; g += rgba[o + 1]; b += rgba[o + 2]; a += rgba[o + 3];
    }
    if (a / n < 0.5) { idx[y * OUT + x] = 0; continue; }
    idx[y * OUT + x] = nearest(pal, r / n, g / n, b / n);
  }
  return idx;
}

export function catchTheCatIcon() {
  const pal = buildPalette();
  const frames = [];
  for (let f = 0; f < FRAMES; f++) frames.push(frameIndices(pal, f));
  const CT = 64;
  const flat = new Array(CT * 3).fill(0);
  for (let i = 0; i < pal.length && i < CT; i++) {
    flat[i * 3] = pal[i][0] | 0; flat[i * 3 + 1] = pal[i][1] | 0; flat[i * 3 + 2] = pal[i][2] | 0;
  }
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 6, frames, delayCs: 10, transparentIndex: 0 };
}

import { deflateSync } from 'node:zlib';

const GLYPHS = {
  'A': [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  'B': [0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110],
  'C': [0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110],
  'D': [0b11110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b11110],
  'E': [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  'F': [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000],
  'H': [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  'I': [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b11111],
  'L': [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  'N': [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
  'O': [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  'P': [0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000],
  'S': [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  'T': [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  'W': [0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b11011, 0b10001],
  // The cover writes real sentences now, so the alphabet has to be a real
  // alphabet — a missing glyph fell through to a space and silently deleted a
  // letter out of the middle of a word.
  'G': [0b01110, 0b10001, 0b10000, 0b10111, 0b10001, 0b10001, 0b01110],
  'J': [0b00111, 0b00010, 0b00010, 0b00010, 0b00010, 0b10010, 0b01100],
  'K': [0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001],
  'M': [0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001],
  'Q': [0b01110, 0b10001, 0b10001, 0b10001, 0b10101, 0b10010, 0b01101],
  'R': [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  'U': [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  'V': [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b00100],
  'X': [0b10001, 0b10001, 0b01010, 0b00100, 0b01010, 0b10001, 0b10001],
  'Y': [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
  'Z': [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b10000, 0b11111],
  '.': [0, 0, 0, 0, 0, 0b00110, 0b00110],
  ',': [0, 0, 0, 0, 0b00110, 0b00110, 0b01100],
  ' ': [0, 0, 0, 0, 0, 0, 0],
};
