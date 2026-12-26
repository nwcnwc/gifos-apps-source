// Procedural icon: a green Jungle board, a rat, an elephant, a lion hopping
// the river. Pure Node, super-sample → box-downsample. Deterministic.
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;

const CARD = [16, 22, 16];
const FRAME = [22, 48, 28];
const LAND = [47, 106, 56];
const LAND2 = [58, 124, 68];
const WATER = [26, 74, 110];
const WATER2 = [36, 96, 140];
const RED_H = [224, 122, 90];
const RED = [196, 74, 58];
const BLUE_H = [106, 164, 216];
const BLUE = [58, 122, 184];
const DEN = [26, 18, 16];
const TRAP = [106, 90, 34];

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD, FRAME, LAND, LAND2, WATER, WATER2, RED_H, RED, BLUE_H, BLUE, DEN, TRAP]) {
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

// Geometric animals that still read at icon size: mane, ears, trunk, tail.
function animal(col, x, y, cx, cy, rad, hi, lo, rk) {
  const blob = (bx, by, br) => { col = disc(col, x, y, bx, by, br, hi, lo); };
  if (rk === 7) { // lion — spiked mane, then face
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      blob(cx + Math.cos(a) * rad * 1.08, cy + Math.sin(a) * rad * 1.08, rad * 0.36);
    }
    blob(cx, cy, rad * 0.74);
  } else if (rk === 8) { // elephant — ears + trunk
    blob(cx, cy, rad);
    blob(cx - rad * 0.88, cy + rad * 0.04, rad * 0.58);
    blob(cx + rad * 0.88, cy + rad * 0.04, rad * 0.58);
    blob(cx, cy + rad * 0.95, rad * 0.28);
    blob(cx, cy + rad * 1.28, rad * 0.22);
  } else if (rk === 1) { // rat — round ears, smaller head
    blob(cx - rad * 0.52, cy - rad * 0.62, rad * 0.42);
    blob(cx + rad * 0.52, cy - rad * 0.62, rad * 0.42);
    blob(cx, cy, rad);
  } else if (rk === 6) { // tiger — pointed ears
    blob(cx - rad * 0.55, cy - rad * 0.78, rad * 0.34);
    blob(cx + rad * 0.55, cy - rad * 0.78, rad * 0.34);
    blob(cx, cy, rad);
  } else if (rk === 2) { // cat — triangle-ish ears as discs
    blob(cx - rad * 0.48, cy - rad * 0.8, rad * 0.3);
    blob(cx + rad * 0.48, cy - rad * 0.8, rad * 0.3);
    blob(cx, cy, rad);
  } else {
    blob(cx, cy, rad);
  }
  return col;
}

function isWaterCell(r, c) {
  if (r < 3 || r > 5) return false;
  return c === 1 || c === 2 || c === 4 || c === 5;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const m = 8, rad = 18;
  const COLS = 7, ROWS = 9;
  const bx = 18, by = 14, bw = OUT - 36, bh = OUT - 28;
  const cellW = bw / COLS, cellH = bh / ROWS;
  const pieceR = Math.min(cellW, cellH) * 0.38;
  const t = f / (FRAMES - 1);
  // Lion on the left bank (row 4, col 0) hops across water to (row 4, col 3).
  const fromX = bx + 0.5 * cellW, fromY = by + 4.5 * cellH;
  const toX = bx + 3.5 * cellW, toY = by + 4.5 * cellH;
  const jumpT = Math.min(1, t * 1.12);
  const jx = fromX + (toX - fromX) * jumpT;
  const jy = fromY + (toY - fromY) * jumpT - Math.sin(jumpT * Math.PI) * cellH * 0.85;
  // Elephant on the right bank, rat in the left river. Lion hops the water.
  const elX = bx + 6.5 * cellW, elY = by + 6.5 * cellH;
  const ratX = bx + 1.5 * cellW, ratY = by + 4.5 * cellH;
  // r, c, red?, rank
  const settled = [
    [0, 0, false, 6], [0, 6, false, 7],
    [8, 0, true, 7], [8, 6, true, 6],
    [2, 0, false, 8], [6, 6, true, 8],
    [1, 1, false, 2], [7, 5, true, 2],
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
        const c = Math.min(COLS - 1, Math.max(0, Math.floor((x - bx) / cellW)));
        const r = Math.min(ROWS - 1, Math.max(0, Math.floor((y - by) / cellH)));
        const gx = bx + c * cellW, gy = by + r * cellH;
        const inset = 0.45;
        if (x > gx + inset && x < gx + cellW - inset && y > gy + inset && y < gy + cellH - inset) {
          if ((r === 0 && c === 3) || (r === 8 && c === 3)) col = DEN.slice();
          else if ((r === 0 && (c === 2 || c === 4)) || (r === 8 && (c === 2 || c === 4)) ||
                   (r === 1 && c === 3) || (r === 7 && c === 3)) col = TRAP.slice();
          else if (isWaterCell(r, c)) col = ((r + c) & 1) ? WATER2.slice() : WATER.slice();
          else col = ((r + c) & 1) ? LAND2.slice() : LAND.slice();
          const cx = bx + (c + 0.5) * cellW, cy = by + (r + 0.5) * cellH;
          for (const s of settled) {
            if (s[0] === r && s[1] === c) {
              col = animal(col, x, y, cx, cy, pieceR, s[2] ? RED_H : BLUE_H, s[2] ? RED : BLUE, s[3]);
            }
          }
        }
      }
    }
    col = animal(col, x, y, ratX, ratY, pieceR * 0.78, BLUE_H, BLUE, 1);
    col = animal(col, x, y, elX, elY, pieceR * 1.18, RED_H, RED, 8);
    col = animal(col, x, y, jx, jy, pieceR * 1.08, BLUE_H, BLUE, 7);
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

export function jungleIcon() {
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
  'G': [0b01110, 0b10001, 0b10000, 0b10111, 0b10001, 0b10001, 0b01110],
  'H': [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  'I': [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b11111],
  'J': [0b00111, 0b00010, 0b00010, 0b00010, 0b00010, 0b10010, 0b01100],
  'K': [0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001],
  'L': [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  'M': [0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001],
  'N': [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
  'O': [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  'P': [0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000],
  'R': [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  'S': [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  'T': [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  'U': [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  'V': [0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b01010, 0b00100],
  'W': [0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b11011, 0b10001],
  'Y': [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
  '0': [0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110],
  '1': [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  '2': [0b01110, 0b10001, 0b00001, 0b00110, 0b01000, 0b10000, 0b11111],
  '3': [0b11110, 0b00001, 0b00001, 0b01110, 0b00001, 0b00001, 0b11110],
  '4': [0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010],
  '5': [0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110],
  '6': [0b01110, 0b10000, 0b10000, 0b11110, 0b10001, 0b10001, 0b01110],
  '7': [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000],
  '8': [0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110],
  ' ': [0, 0, 0, 0, 0, 0, 0],
};
