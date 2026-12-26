// Procedural icon: a tank, turret sweeping, a shell leaving. No letters.
import { deflateSync } from 'node:zlib';

const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;
const DIRT = [42, 38, 24], SAND = [90, 78, 48], HULL = [200, 140, 40];
const DARK = [90, 60, 20], SHELL = [255, 220, 120], RED = [196, 48, 40];
const BLUE = [46, 125, 180], BRICK = [106, 86, 64];

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [DIRT, SAND, HULL, DARK, SHELL, RED, BLUE, BRICK, [30, 26, 16], [240, 200, 80], [255, 255, 255]]) {
    pal.push(b);
    pal.push(mix(b, [255, 255, 255], 0.18).map(Math.round));
    pal.push(mix(b, [0, 0, 0], 0.35).map(Math.round));
  }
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
function inCard(x, y, m, r) {
  const lo = m, hi = OUT - m;
  if (x < lo || x > hi || y < lo || y > hi) return false;
  const cx = Math.min(Math.max(x, lo + r), hi - r), cy = Math.min(Math.max(y, lo + r), hi - r);
  if (x >= lo + r && x <= hi - r) return true;
  if (y >= lo + r && y <= hi - r) return true;
  return (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r;
}
function rr(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r), cy = Math.min(Math.max(y, y0 + r), y1 - r);
  if (x >= x0 + r && x <= x1 - r) return true;
  if (y >= y0 + r && y <= y1 - r) return true;
  return (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const t = f / (FRAMES - 1);
  const ang = -0.45 + t * 1.15;
  const bx = 64 + Math.cos(ang) * (26 + t * 42);
  const by = 64 + Math.sin(ang) * (26 + t * 42);
  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = px / SS, y = py / SS;
    let col = null, a = 0;
    if (inCard(x, y, 6, 16)) {
      a = 1;
      col = mix(DIRT, SAND, ((Math.floor(x / 8) + Math.floor(y / 8)) % 2) ? 0.35 : 0.55);
      if (x > 92 && y > 28 && y < 100 && x < 104) col = BRICK;
      if (rr(x, y, 36, 50, 92, 86, 5)) col = HULL;
      if (rr(x, y, 32, 46, 44, 54, 1) || rr(x, y, 32, 82, 44, 90, 1) ||
          rr(x, y, 84, 46, 96, 54, 1) || rr(x, y, 84, 82, 96, 90, 1)) col = DARK;
      const dx = x - 64, dy = y - 64;
      const rx = dx * Math.cos(-ang) - dy * Math.sin(-ang);
      const ry = dx * Math.sin(-ang) + dy * Math.cos(-ang);
      if (rx > 0 && rx < 36 && Math.abs(ry) < 3.2) col = mix(HULL, SHELL, 0.35);
      if (Math.hypot(x - 64, y - 64) < 9) col = mix(HULL, SHELL, 0.15);
      if (Math.hypot(x - 64, y - 64) < 4) col = DARK;
      if (Math.hypot(x - bx, y - by) < 4 && t > 0.18) col = SHELL;
      if (t > 0.75 && Math.hypot(x - bx, y - by) < 10) col = mix(SHELL, RED, 0.4);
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

export function tanksIcon() {
  const pal = buildPalette();
  const frames = [];
  for (let f = 0; f < FRAMES; f++) frames.push(frameIndices(pal, f));
  const CT = 64, flat = new Array(CT * 3).fill(0);
  for (let i = 0; i < pal.length && i < CT; i++) {
    flat[i * 3] = pal[i][0] | 0; flat[i * 3 + 1] = pal[i][1] | 0; flat[i * 3 + 2] = pal[i][2] | 0;
  }
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 6, frames, delayCs: 8, transparentIndex: 0 };
}
