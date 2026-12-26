// Procedural icon: a disc flipping on green felt. Cover: a mid-game
// sandwich with a long line turning over. Pure Node, super-sample → box-downsample.
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 16;

const CARD = [14, 22, 20];
const FRAME = [42, 69, 69];
const GREEN = [58, 134, 100];
const GREEN_D = [42, 110, 82];
const BLACK_H = [92, 92, 92];
const BLACK = [17, 17, 17];
const WHITE_H = [255, 255, 250];
const WHITE = [196, 196, 188];
const RIM = [214, 210, 198];
const GOLD = [232, 197, 71];

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD, FRAME, GREEN, GREEN_D, BLACK_H, BLACK, WHITE_H, WHITE, RIM, GOLD]) {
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

function discCol(x, y, cx, cy, rx, ry, hi, lo) {
  const nx = (x - cx) / rx, ny = (y - cy) / ry;
  if (nx * nx + ny * ny > 1) return null;
  const u = (x - (cx - rx * 0.55)) / (rx * 2.1);
  return mix(hi, lo, Math.max(0, Math.min(1, u)));
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const m = 8, rad = 18;
  const t = f / (FRAMES - 1);
  // Disc turns white → edge-on → black. ScaleX is 1 at the ends, ~0.08 in the middle.
  const squash = 0.08 + 0.92 * Math.abs(2 * t - 1);
  const blackSide = t >= 0.5;
  const hi = blackSide ? BLACK_H : WHITE_H;
  const lo = blackSide ? BLACK : WHITE;
  const cx = OUT / 2, cy = OUT / 2 + 2;
  const ry = 38, rx = ry * squash;

  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = px / SS, y = py / SS;
    let col = null, a = 0;
    if (inCard(x, y, m, rad)) {
      a = 1;
      col = CARD.slice();
      const bx = 14, by = 14, bw = OUT - 28, bh = OUT - 28;
      if (x >= bx && x <= bx + bw && y >= by && y <= by + bh) {
        col = FRAME.slice();
        const inset = 6;
        if (x > bx + inset && x < bx + bw - inset && y > by + inset && y < by + bh - inset) {
          col = mix(GREEN, GREEN_D, Math.max(0, Math.min(1, (x + y) / (OUT * 2))));
          // faint 3×3 grid so it still reads as a board at a glance
          const cell = (bw - inset * 2) / 3;
          const gx = ((x - (bx + inset)) / cell);
          const gy = ((y - (by + inset)) / cell);
          const fx = Math.abs(gx - Math.round(gx));
          const fy = Math.abs(gy - Math.round(gy));
          if ((fx < 0.025 && gx > 0.08 && gx < 2.92) || (fy < 0.025 && gy > 0.08 && gy < 2.92)) {
            col = mix(col, FRAME, 0.18);
          }
          const dcol = discCol(x, y, cx, cy, rx, ry, hi, lo);
          if (dcol) {
            col = dcol;
            if (squash < 0.28) col = mix(RIM, col, 0.35);
          }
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

export function reversiIcon() {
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
  'Y': [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
  ' ': [0, 0, 0, 0, 0, 0, 0],
};
