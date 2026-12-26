// Procedural icon: a hex grid, a knight leaping the 2+1 hex jump.
// Pure Node, super-sample → box-downsample. Deterministic.
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;

const CARD = [16, 16, 22];
const HEX1 = [201, 160, 106];
const HEX2 = [138, 90, 50];
const HEX3 = [90, 56, 32];
const W_HI = [250, 244, 230];
const W_LO = [210, 198, 170];
const B_HI = [70, 70, 82];
const B_LO = [18, 18, 24];
const GOLD = [232, 197, 71];

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD, HEX1, HEX2, HEX3, W_HI, W_LO, B_HI, B_LO, GOLD]) {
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
function inFlatHex(px, py, cx, cy, R) {
  const x = Math.abs(px - cx), y = Math.abs(py - cy);
  if (x > R) return false;
  const ymax = x <= R * 0.5 ? (R * Math.sqrt(3) / 2) : (Math.sqrt(3) * (R - x));
  return y <= ymax + 0.35;
}
function hexColor(q, r) { return ((q - r) % 3 + 3) % 3; }
function hexPixel(q, r, size) {
  return { x: size * 1.5 * q, y: size * Math.sqrt(3) * (r + q / 2) };
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const m = 8, rad = 18;
  const size = 15.4;
  const ox = OUT / 2, oy = OUT / 2 + 4;
  const t = f / (FRAMES - 1);
  // Real knight leap: 2 hexes north, then one at 60° (cube delta 1,2,3).
  const from = { q: -1, r: -1 }, to = { q: 0, r: 1 };
  const a = hexPixel(from.q, from.r, size), b = hexPixel(to.q, to.r, size);
  const jumpT = Math.min(1, t * 1.08);
  const jx = ox + a.x + (b.x - a.x) * jumpT;
  const jy = oy - (a.y + (b.y - a.y) * jumpT) - Math.sin(jumpT * Math.PI) * size * 0.95;
  const settled = [
    [1, -1, false], [-1, 1, true], [1, 0, true]
  ];
  function knightBlob(x, y, cx, cy, pr) {
    const dx = x - cx, dy = y - cy;
    if (dx * dx + dy * dy <= pr * pr) return true;
    const ear = (x - (cx + pr * 0.42)) * (x - (cx + pr * 0.42)) + (y - (cy - pr * 0.62)) * (y - (cy - pr * 0.62));
    if (ear <= (pr * 0.34) * (pr * 0.34)) return true;
    const snout = (x - (cx + pr * 0.7)) * (x - (cx + pr * 0.7)) + (y - (cy - pr * 0.15)) * (y - (cy - pr * 0.15));
    return snout <= (pr * 0.28) * (pr * 0.28);
  }
  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = px / SS, y = py / SS;
    let col = null, a1 = 0;
    if (inCard(x, y, m, rad)) {
      a1 = 1;
      col = CARD.slice();
      for (let q = -2; q <= 2; q++) {
        const rMin = Math.max(-2, -2 - q), rMax = Math.min(2, 2 - q);
        for (let r = rMin; r <= rMax; r++) {
          const p = hexPixel(q, r, size);
          const hx = ox + p.x, hy = oy - p.y;
          if (inFlatHex(x, y, hx, hy, size * 0.98)) {
            const c = hexColor(q, r);
            col = (c === 0 ? HEX1 : c === 1 ? HEX2 : HEX3).slice();
            if (q === from.q && r === from.r) {
              const glow = 1 - Math.min(1, Math.hypot(x - hx, y - hy) / (size * 0.9));
              col = mix(col, GOLD, 0.18 + 0.35 * (1 - jumpT) * glow);
            }
            for (const s of settled) {
              if (s[0] === q && s[1] === r) {
                const d = (x - hx) * (x - hx) + (y - hy) * (y - hy);
                const pr = size * 0.26;
                if (d <= pr * pr) {
                  const u = (x - (hx - 2)) / (pr * 2);
                  col = s[2] ? mix(B_HI, B_LO, Math.max(0, Math.min(1, u)))
                             : mix(W_HI, W_LO, Math.max(0, Math.min(1, u)));
                }
              }
            }
          }
        }
      }
    }
    const pr = size * 0.52;
    if (knightBlob(x, y, jx, jy, pr)) {
      a1 = 1;
      const u = (x - (jx - 2)) / (pr * 2);
      col = mix(W_HI, W_LO, Math.max(0, Math.min(1, u)));
      const ear = (x - (jx + pr * 0.42)) * (x - (jx + pr * 0.42)) + (y - (jy - pr * 0.62)) * (y - (jy - pr * 0.62));
      if (ear <= (pr * 0.34) * (pr * 0.34)) col = mix(W_HI, GOLD, 0.3);
    }
    const o = (py * RW + px) * 4;
    if (a1) { rgba[o] = col[0]; rgba[o + 1] = col[1]; rgba[o + 2] = col[2]; rgba[o + 3] = 1; }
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

export function hexChessIcon() {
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
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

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
  'V': [0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b01010, 0b00100],
  'X': [0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b01010, 0b10001],
  ' ': [0, 0, 0, 0, 0, 0, 0],
};
const FILES = 'abcdefghikl';
