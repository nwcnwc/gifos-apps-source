// Procedural icon: a wood checkers board, a black man jumping a white one,
// a king already on the far side. Pure Node, super-sample → box-downsample.
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;

const CARD = [22, 16, 12];
const FRAME = [58, 36, 20];
const LIGHT = [232, 213, 176];
const DARK = [90, 56, 32];
const DARK2 = [106, 70, 40];
const BLACK_H = [90, 90, 90];
const BLACK = [17, 17, 17];
const WHITE_H = [255, 255, 250];
const WHITE = [196, 196, 196];
const GOLD = [232, 180, 64];
const GOLD2 = [255, 224, 138];

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD, FRAME, LIGHT, DARK, DARK2, BLACK_H, BLACK, WHITE_H, WHITE, GOLD, GOLD2]) {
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

function disc(col, x, y, cx, cy, rad, hi, lo) {
  const d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
  if (d > rad * rad) return col;
  const u = (x - (cx - 2)) / (rad * 2);
  return mix(hi, lo, Math.max(0, Math.min(1, u)));
}
function ring(col, x, y, cx, cy, rad, w, color) {
  const d = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy));
  if (d > rad || d < rad - w) return col;
  return color.slice();
}
function kingDisc(col, x, y, cx, cy, rad, hi, lo) {
  col = disc(col, x, y, cx, cy, rad, hi, lo);
  col = ring(col, x, y, cx, cy, rad * 0.58, rad * 0.12, GOLD);
  return col;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const m = 8, rad = 18;
  const N = 4;
  const bx = 14, by = 14, bw = OUT - 28, bh = OUT - 28;
  const cell = bw / N;
  const pieceR = cell * 0.40;
  const t = f / (FRAMES - 1);
  // Black on (0,1) jumps white on (1,2), lands on (2,3). A white king sits (3,0).
  const from = [0, 1], over = [1, 2], to = [2, 3];
  const fromX = bx + (from[1] + 0.5) * cell, fromY = by + (from[0] + 0.5) * cell;
  const toX = bx + (to[1] + 0.5) * cell, toY = by + (to[0] + 0.5) * cell;
  const overX = bx + (over[1] + 0.5) * cell, overY = by + (over[0] + 0.5) * cell;
  const jumpT = Math.min(1, t * 1.12);
  const jx = fromX + (toX - fromX) * jumpT;
  const jy = fromY + (toY - fromY) * jumpT - Math.sin(jumpT * Math.PI) * cell * 0.62;
  const captured = jumpT > 0.52;
  const settled = [
    [3, 0, false, true],  // white king
    [3, 2, false, false],
    [0, 3, true, false],
  ];
  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = px / SS, y = py / SS;
    let col = null, a = 0;
    if (inCard(x, y, m, rad)) {
      a = 1;
      col = CARD.slice();
      const inside = x >= bx && x <= bx + bw && y >= by && y <= by + bh;
      if (inside) {
        col = FRAME.slice();
        const c = Math.min(N - 1, Math.max(0, Math.floor((x - bx) / cell)));
        const r = Math.min(N - 1, Math.max(0, Math.floor((y - by) / cell)));
        const gx = bx + c * cell, gy = by + r * cell;
        const inset = 0.5;
        if (x > gx + inset && x < gx + cell - inset && y > gy + inset && y < gy + cell - inset) {
          const dark = (r + c) & 1;
          col = dark ? mix(DARK2, DARK, (x - gx) / cell) : LIGHT.slice();
          // dest ring before the jumper lands
          if (r === to[0] && c === to[1] && jumpT < 0.92) {
            col = ring(col, x, y, toX, toY, cell * 0.36, 2.2, GOLD2);
          }
          const cx = bx + (c + 0.5) * cell, cy = by + (r + 0.5) * cell;
          for (const s of settled) {
            if (s[0] === r && s[1] === c) {
              col = s[3]
                ? kingDisc(col, x, y, cx, cy, pieceR, s[2] ? BLACK_H : WHITE_H, s[2] ? BLACK : WHITE)
                : disc(col, x, y, cx, cy, pieceR, s[2] ? BLACK_H : WHITE_H, s[2] ? BLACK : WHITE);
            }
          }
          if (r === over[0] && c === over[1] && !captured) {
            col = disc(col, x, y, overX, overY, pieceR, WHITE_H, WHITE);
          }
        }
      }
    }
    col = disc(col, x, y, jx, jy, pieceR * (jumpT > 0.08 && jumpT < 0.92 ? 1.08 : 1), BLACK_H, BLACK);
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

export function checkersIcon() {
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
  '0': [0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110],
  '1': [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  '2': [0b01110, 0b10001, 0b00001, 0b00110, 0b01000, 0b10000, 0b11111],
  '3': [0b11110, 0b00001, 0b00001, 0b01110, 0b00001, 0b00001, 0b11110],
  '4': [0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010],
  '5': [0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110],
  '6': [0b01110, 0b10000, 0b11110, 0b10001, 0b10001, 0b10001, 0b01110],
  '7': [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000],
  '8': [0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110],
  '9': [0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00001, 0b01110],
  'A': [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  'C': [0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110],
  'E': [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  'H': [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  'I': [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b11111],
  'J': [0b01111, 0b00001, 0b00001, 0b00001, 0b10001, 0b10001, 0b01110],
  'K': [0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001],
  'M': [0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001],
  'N': [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
  'O': [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  'P': [0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000],
  'R': [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  'S': [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  'T': [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  'U': [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  'W': [0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b11011, 0b10001],
  'Y': [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
  ' ': [0, 0, 0, 0, 0, 0, 0],
  '.': [0, 0, 0, 0, 0, 0, 0b00100],
};
