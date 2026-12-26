// Procedural icon for Radius Raid: a dark rounded card, a white three-blade
// ship at the centre, Geometry Wars-style coloured dots orbiting it. Pure Node,
// super-sample → box-downsample → small palette. Deterministic.
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;

const CARD_A = [10, 12, 22];
const CARD_B = [4, 6, 12];
const WHITE = [240, 248, 255];
const CYAN = [0, 220, 255];
const MAG = [255, 70, 180];
const YEL = [255, 210, 60];
const LIME = [80, 255, 140];
const ORNG = [255, 130, 50];
const DOTS = [CYAN, MAG, YEL, LIME, ORNG, [120, 160, 255], [255, 90, 90]];

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD_A, CARD_B, WHITE, ...DOTS]) {
    for (let s = 0; s <= 3; s++) pal.push(mix(b, [255, 255, 255], s * 0.12).map(Math.round));
    pal.push(mix(b, [0, 0, 0], 0.4).map(Math.round));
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
  const cx = Math.min(Math.max(x, lo + r), hi - r);
  const cy = Math.min(Math.max(y, lo + r), hi - r);
  if (x >= lo + r && x <= hi - r) return true;
  if (y >= lo + r && y <= hi - r) return true;
  const dx = x - cx, dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const t = f / FRAMES;
  const spin = t * Math.PI * 2;
  const dots = [];
  for (let i = 0; i < 14; i++) {
    const ring = 1 + (i % 3);
    const ang = spin * (0.6 + ring * 0.25) + i * 0.9;
    const rad = 18 + ring * 12 + Math.sin(spin * 2 + i) * 3;
    dots.push({
      x: 64 + Math.cos(ang) * rad,
      y: 64 + Math.sin(ang) * rad,
      r: 2.2 + (i % 4) * 0.7,
      c: DOTS[i % DOTS.length],
    });
  }
  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = px / SS, y = py / SS;
    let col = null, a = 0;
    if (inCard(x, y, 6, 20)) {
      a = 1;
      col = mix(CARD_A, CARD_B, Math.max(0, Math.min(1, (y - 6) / 116)));
      const dx = x - 64, dy = y - 64, d = Math.sqrt(dx * dx + dy * dy);
      if (d < 54) col = mix(col, [20, 40, 60], (1 - d / 54) * 0.35);
      for (const p of dots) {
        const dd = Math.hypot(x - p.x, y - p.y);
        if (dd < p.r + 2.5) {
          const k = Math.max(0, 1 - dd / (p.r + 2.5));
          col = mix(col, p.c, k * k);
        }
      }
      // three-blade ship, rotating slowly
      const ang = spin * 0.4;
      for (let b = 0; b < 3; b++) {
        const ba = ang - Math.PI / 4 + b * (Math.PI * 2 / 3);
        const bx = 64 + Math.cos(ba) * 6, by = 64 + Math.sin(ba) * 6;
        const along = (x - 64) * Math.cos(ba) + (y - 64) * Math.sin(ba);
        const perp = -(x - 64) * Math.sin(ba) + (y - 64) * Math.cos(ba);
        if (along > 0 && along < 14 && Math.abs(perp) < 2.1) col = mix(col, WHITE, 0.9);
      }
      if (d < 4.2) col = WHITE;
      // a muzzle spark once per loop
      const flash = Math.max(0, 1 - Math.abs(t - 0.18) / 0.08);
      if (flash > 0) {
        const gx = x - (64 + Math.cos(ang) * 18), gy = y - (64 + Math.sin(ang) * 18);
        const g = Math.max(0, 1 - Math.hypot(gx, gy) / 16);
        if (g > 0) col = mix(col, CYAN, g * g * flash);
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

export function radiusRaidIcon() {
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
  'D': [0b11110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b11110],
  'E': [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  'H': [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  'I': [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b11111],
  'L': [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  'O': [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  'R': [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  'S': [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  'T': [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  'U': [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  'C': [0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110],
  ' ': [0, 0, 0, 0, 0, 0, 0],
};
