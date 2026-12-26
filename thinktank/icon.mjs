// Procedural icon: a dark 15×18 board, a red tank sliding then firing.
// Pure Node, super-sample → box-downsample. Deterministic.
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;

const CARD = [10, 10, 15];
const FRAME = [30, 30, 44];
const CELL = [16, 16, 24];
const GRID = [28, 28, 40];
const HOME_R = [52, 18, 22];
const HOME_B = [16, 28, 56];
const RED_H = [255, 140, 140];
const RED = [226, 74, 74];
const BLUE_H = [140, 190, 255];
const BLUE = [77, 159, 255];
const HINT = [245, 215, 110];
const BASE = [240, 220, 160];

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD, FRAME, CELL, GRID, HOME_R, HOME_B, RED_H, RED, BLUE_H, BLUE, HINT, BASE]) {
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

function fillTri(col, x, y, ax, ay, bx, by, cx, cy, hi, lo) {
  const v0x = cx - ax, v0y = cy - ay, v1x = bx - ax, v1y = by - ay, v2x = x - ax, v2y = y - ay;
  const dot00 = v0x * v0x + v0y * v0y, dot01 = v0x * v1x + v0y * v1y, dot02 = v0x * v2x + v0y * v2y;
  const dot11 = v1x * v1x + v1y * v1y, dot12 = v1x * v2x + v1y * v2y;
  const inv = 1 / (dot00 * dot11 - dot01 * dot01);
  const u = (dot11 * dot02 - dot01 * dot12) * inv;
  const v = (dot00 * dot12 - dot01 * dot02) * inv;
  if (u >= 0 && v >= 0 && u + v < 1) {
    const t = Math.max(0, Math.min(1, (x - ax) / 12));
    return mix(hi, lo, t);
  }
  return col;
}
function house(col, x, y, cx, cy, s, hi, lo) {
  const left = cx - s * 0.45, right = cx + s * 0.45, top = cy - s * 0.15, bot = cy + s * 0.45;
  if (x >= left && x <= right && y >= top && y <= bot) return mix(hi, lo, (x - left) / (right - left));
  return fillTri(col, x, y, cx, cy - s * 0.55, left - 1, top, right + 1, top, hi, lo);
}
function plusAt(col, x, y, cx, cy, s, hi, lo) {
  const t = s * 0.22, a = s * 0.48;
  if ((Math.abs(x - cx) <= t && Math.abs(y - cy) <= a) || (Math.abs(y - cy) <= t && Math.abs(x - cx) <= a)) {
    return mix(hi, lo, (x - cx + a) / (a * 2));
  }
  return col;
}
function shieldAt(col, x, y, cx, cy, s, hi, lo) {
  const dx = (x - cx) / s, dy = (y - cy) / s;
  if (dy < -0.5 || dy > 0.55) return col;
  const half = 0.42 * (1 - Math.max(0, (dy + 0.1) / 0.7));
  if (Math.abs(dx) <= half + 0.08) return mix(hi, lo, (dx + 0.5));
  return col;
}

function tankBody(col, x, y, cx, cy, dir, s, hi, lo) {
  // dir: 0 up, 1 right, 2 down, 3 left. Body rect + barrel triangle.
  const body = s * 0.28;
  if (dir === 0) {
    if (x >= cx - body && x <= cx + body && y >= cy - s * 0.05 && y <= cy + s * 0.45) col = mix(hi, lo, (x - cx + body) / (body * 2));
    col = fillTri(col, x, y, cx, cy - s, cx - s * 0.55, cy + s * 0.05, cx + s * 0.55, cy + s * 0.05, hi, lo);
  } else if (dir === 2) {
    if (x >= cx - body && x <= cx + body && y >= cy - s * 0.45 && y <= cy + s * 0.05) col = mix(hi, lo, (x - cx + body) / (body * 2));
    col = fillTri(col, x, y, cx, cy + s, cx - s * 0.55, cy - s * 0.05, cx + s * 0.55, cy - s * 0.05, hi, lo);
  } else if (dir === 1) {
    if (y >= cy - body && y <= cy + body && x >= cx - s * 0.45 && x <= cx + s * 0.05) col = mix(hi, lo, (y - cy + body) / (body * 2));
    col = fillTri(col, x, y, cx + s, cy, cx - s * 0.05, cy - s * 0.55, cx - s * 0.05, cy + s * 0.55, hi, lo);
  } else {
    if (y >= cy - body && y <= cy + body && x >= cx - s * 0.05 && x <= cx + s * 0.45) col = mix(hi, lo, (y - cy + body) / (body * 2));
    col = fillTri(col, x, y, cx - s, cy, cx + s * 0.05, cy - s * 0.55, cx + s * 0.05, cy + s * 0.55, hi, lo);
  }
  return col;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const m = 8, rad = 18;
  const COLS = 5, ROWS = 6;
  const bx = 18, by = 18, bw = OUT - 36, bh = OUT - 36;
  const cellW = bw / COLS, cellH = bh / ROWS;
  const t = f / (FRAMES - 1);
  // Red tank slides right, then faces down and a yellow beam erases the blue +.
  const fromC = 1, toC = 2, row = 2, shotR = 4, shotC = 2;
  const slide = Math.min(1, t / 0.5);
  const tankC = fromC + (toC - fromC) * slide;
  const facingDown = t > 0.5;
  const fade = t < 0.58 ? 1 : Math.max(0, 1 - (t - 0.58) / 0.42);
  const settled = [
    [0, 0, 'house', true],
    [5, 4, 'house', false],
    [0, 1, 'shield', true],
    [4, 4, 'shield', false],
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
        const inset = 0.6;
        if (x > gx + inset && x < gx + cellW - inset && y > gy + inset && y < gy + cellH - inset) {
          col = CELL.slice();
          if (r <= 1 && c <= 1) col = mix(CELL, HOME_R, 0.6);
          if (r >= 4 && c >= 3) col = mix(CELL, HOME_B, 0.6);
          if (facingDown && c === shotC && r > row && r < shotR) col = mix(col, HINT, 0.45);
          const cx = bx + (c + 0.5) * cellW, cy = by + (r + 0.5) * cellH;
          const s = Math.min(cellW, cellH) * 0.44;
          for (const piece of settled) {
            if (piece[0] === r && piece[1] === c) {
              const hi = piece[3] ? RED_H : BLUE_H, lo = piece[3] ? RED : BLUE;
              if (piece[2] === 'house') col = house(col, x, y, cx, cy, s * 1.2, BASE, lo);
              else if (piece[2] === 'shield') col = shieldAt(col, x, y, cx, cy, s, hi, lo);
            }
          }
          if (r === shotR && c === shotC && fade > 0.05) {
            const faded = mix(CELL, BLUE, fade);
            col = plusAt(col, x, y, cx, cy, s, mix(BLUE_H, faded, 1 - fade), mix(BLUE, faded, 1 - fade));
          }
        }
      }
    }
    const tankX = bx + (tankC + 0.5) * cellW;
    const tankY = by + (row + 0.5) * cellH;
    const ts = Math.min(cellW, cellH) * 0.42;
    col = tankBody(col, x, y, tankX, tankY, facingDown ? 2 : 1, ts, RED_H, RED);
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

export function thinktankIcon() {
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
  'G': [0b01110, 0b10001, 0b10000, 0b10111, 0b10001, 0b10001, 0b01111],
  'H': [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  'I': [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b11111],
  'K': [0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001],
  'L': [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10001, 0b11111],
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
  'X': [0b10001, 0b10001, 0b01010, 0b00100, 0b01010, 0b10001, 0b10001],
  'Y': [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
  '+': [0b00100, 0b00100, 0b11111, 0b00100, 0b00100, 0b00000, 0b00000],
  ' ': [0, 0, 0, 0, 0, 0, 0],
};
