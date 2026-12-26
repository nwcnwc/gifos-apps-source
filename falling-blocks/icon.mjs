// Procedural Falling Blocks icon: a dark rounded card holding a well.
// Across the frames a T drops, LOCKS into a gap, the full line FLASHES
// and CLEARS, and the stack drops — a loop that reads at 64px. Pure Node,
// super-sample → box-downsample → small palette; deterministic so builds
// reproduce. screenshotPng() paints the 1200×720 store cover: two mid-game
// wells with a real stack, not an empty first boot.
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 16;

const CARD = [18, 22, 28];
const CARD_D = [10, 12, 16];
const WELL = [8, 10, 14];
const GRID = [28, 34, 42];
const INK = [230, 236, 240];
const CYAN = [0, 196, 204];
const FLASH = [240, 252, 255];
const SHAPE = [
  [0, 220, 220],
  [255, 140, 0],
  [50, 90, 220],
  [240, 210, 0],
  [220, 50, 50],
  [40, 170, 70],
  [170, 70, 200],
];

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function inCard(x, y, m, r) {
  const lo = m, hi = OUT - m;
  if (x < lo || x > hi || y < lo || y > hi) return false;
  const cx = Math.min(Math.max(x, lo + r), hi - r), cy = Math.min(Math.max(y, lo + r), hi - r);
  if (x >= lo + r && x <= hi - r) return true;
  if (y >= lo + r && y <= hi - r) return true;
  const dx = x - cx, dy = y - cy; return dx * dx + dy * dy <= r * r;
}
function rrPix(x, y, x0, y0, x1, y1, rad) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + rad), x1 - rad), cy = Math.min(Math.max(y, y0 + rad), y1 - rad);
  if (x >= x0 + rad && x <= x1 - rad) return true;
  if (y >= y0 + rad && y <= y1 - rad) return true;
  const dx = x - cx, dy = y - cy; return dx * dx + dy * dy <= rad * rad;
}

function buildPalette() {
  const pal = [[0, 0, 0]];
  const bases = [CARD, CARD_D, WELL, GRID, INK, CYAN, FLASH, ...SHAPE];
  for (const b of bases) {
    pal.push(b.map(Math.round));
    pal.push(mix(b, [255, 255, 255], 0.22).map(Math.round));
    pal.push(mix(b, [0, 0, 0], 0.28).map(Math.round));
  }
  pal.push([255, 255, 255]);
  return pal.slice(0, 64);
}
function nearest(pal, r, g, b) {
  let bi = 1, bd = 1e9;
  for (let i = 1; i < pal.length; i++) {
    const p = pal[i], dr = p[0] - r, dg = p[1] - g, db = p[2] - b, d = dr * dr + dg * dg + db * db;
    if (d < bd) { bd = d; bi = i; }
  }
  return bi;
}

// Settled pile in a 10×12 well, rows from the TOP. Bottom row 11 has a
// 3-wide gap at cols 4–6 for the T to lock into; row 10 is open at col 5
// for the stem. After the line clears, everything above row 11 drops.
const SETTLED = [
  [0, 11, 4], [1, 11, 4], [2, 11, 5], [3, 11, 5], [7, 11, 0], [8, 11, 0], [9, 11, 1],
  [0, 10, 2], [1, 10, 2], [2, 10, 3], [3, 10, 3], [4, 10, 1], [6, 10, 6], [7, 10, 1], [8, 10, 6], [9, 10, 6],
  [1, 9, 0], [2, 9, 0], [3, 9, 5], [7, 9, 4], [8, 9, 4], [9, 9, 2],
  [2, 8, 6], [8, 8, 3], [9, 8, 3],
];

function fallingT(y) {
  return [
    { c: 5, r: y, v: 6 },
    { c: 4, r: y + 1, v: 6 },
    { c: 5, r: y + 1, v: 6 },
    { c: 6, r: y + 1, v: 6 },
  ];
}

function cellsForFrame(f) {
  // 0–8 fall (T bar lands on row 11 at f=8), 9 lock flash, 10–11 line flash,
  // 12 line gone, 13–15 stack dropped + a new T peeking in for the loop.
  const cells = [];
  const LOCK_Y = 10;
  if (f <= 8) {
    const y = 1 + (LOCK_Y - 1) * (f / 8);
    for (const p of SETTLED) cells.push({ c: p[0], r: p[1], v: p[2], flash: 0 });
    for (const t of fallingT(y)) cells.push({ c: t.c, r: t.r, v: t.v, flash: f === 8 ? 0.4 : 0 });
  } else if (f === 9) {
    for (const p of SETTLED) cells.push({ c: p[0], r: p[1], v: p[2], flash: p[1] === 11 ? 0.55 : 0 });
    for (const t of fallingT(LOCK_Y)) cells.push({ c: t.c, r: t.r, v: t.v, flash: 0.7 });
  } else if (f === 10 || f === 11) {
    const flash = f === 10 ? 1 : 0.55;
    for (const p of SETTLED) cells.push({ c: p[0], r: p[1], v: p[2], flash: p[1] === 11 ? flash : 0 });
    for (const t of fallingT(LOCK_Y)) cells.push({ c: t.c, r: t.r, v: t.v, flash: t.r === 11 ? flash : 0.15 });
  } else if (f === 12) {
    // Line vanishing — only the rows above, not yet dropped.
    for (const p of SETTLED) {
      if (p[1] === 11) continue;
      cells.push({ c: p[0], r: p[1], v: p[2], flash: 0 });
    }
    cells.push({ c: 5, r: 10, v: 6, flash: 0 });
  } else {
    // Stack dropped one row. New T at the top, easing into the loop.
    for (const p of SETTLED) {
      if (p[1] === 11) continue;
      cells.push({ c: p[0], r: p[1] + 1, v: p[2], flash: 0 });
    }
    cells.push({ c: 5, r: 11, v: 6, flash: 0 });
    const y = 0.4 + (f - 13) * 0.35;
    for (const t of fallingT(y)) cells.push({ c: t.c, r: t.r, v: t.v, flash: 0 });
  }
  return cells;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const m = 8, rad = 20;
  const cols = 10, rows = 12;
  const gx0 = 24, gy0 = 16, cell = 8, gap = 0.6;
  const cells = cellsForFrame(f);

  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = px / SS, y = py / SS;
    let col = null, a = 0;
    if (inCard(x, y, m, rad)) {
      a = 1;
      col = mix(CARD, CARD_D, Math.max(0, Math.min(1, (y - m) / (OUT - 2 * m))));
      const wx1 = gx0 + cols * cell, wy1 = gy0 + rows * cell;
      if (rrPix(x, y, gx0 - 3, gy0 - 3, wx1 + 3, wy1 + 3, 4)) col = GRID;
      if (x >= gx0 && x < wx1 && y >= gy0 && y < wy1) col = WELL;
      for (const t of cells) {
        const x0 = gx0 + t.c * cell, y0 = gy0 + t.r * cell;
        if (x >= x0 + gap && x < x0 + cell - gap && y >= y0 + gap && y < y0 + cell - gap) {
          col = t.flash ? mix(SHAPE[t.v], FLASH, t.flash) : SHAPE[t.v];
        }
      }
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

export function fallingBlocksIcon() {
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
  'B': [0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110],
  'C': [0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110],
  'D': [0b11110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b11110],
  'E': [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  'F': [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000],
  'G': [0b01110, 0b10001, 0b10000, 0b10111, 0b10001, 0b10001, 0b01110],
  'H': [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  'I': [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b11111],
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
  'V': [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b00100],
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
  '9': [0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00001, 0b01110],
  ' ': [0, 0, 0, 0, 0, 0, 0],
  '.': [0, 0, 0, 0, 0, 0b00100, 0b00100],
  '!': [0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0, 0b00100],
  '·': [0, 0, 0, 0b00100, 0b00100, 0, 0],
};
