// Procedural Air Hockey icon: a dark wood card holding a white ice table,
// red rails, two paddles and a puck that slides end to end. Pure Node,
// super-sample → box-downsample → small palette; deterministic so builds
// reproduce.
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;

const CARD = [42, 28, 18];
const CARD_D = [28, 18, 12];
const WOOD = [96, 58, 32];
const WOOD_D = [62, 36, 18];
const ICE = [236, 244, 248];
const ICE_D = [210, 224, 232];
const RED = [196, 36, 36];
const RED_D = [140, 22, 22];
const CYAN = [32, 168, 196];
const PUCK = [24, 24, 28];
const WHITE = [252, 252, 252];

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD, CARD_D, WOOD, WOOD_D, ICE, ICE_D, RED, RED_D, CYAN, PUCK, WHITE]) {
    for (let s = 0; s <= 3; s++) pal.push(mix(b, [255, 255, 255], s * 0.1).map(Math.round));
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
  const dx = x - cx, dy = y - cy; return dx * dx + dy * dy <= r * r;
}
function inRoundRect(x, y, x0, y0, w, h, r) {
  if (x < x0 || y < y0 || x > x0 + w || y > y0 + h) return false;
  const cx = Math.min(Math.max(x, x0 + r), x0 + w - r);
  const cy = Math.min(Math.max(y, y0 + r), y0 + h - r);
  if (x >= x0 + r && x <= x0 + w - r) return true;
  if (y >= y0 + r && y <= y0 + h - r) return true;
  const dx = x - cx, dy = y - cy; return dx * dx + dy * dy <= r * r;
}
function inCircle(x, y, cx, cy, r) {
  const dx = x - cx, dy = y - cy; return dx * dx + dy * dy <= r * r;
}
function inRing(x, y, cx, cy, r0, r1) {
  const d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
  return d >= r0 * r0 && d <= r1 * r1;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const t = f / FRAMES;
  const table = { x: 28, y: 16, w: 72, h: 96 };
  const goingUp = t < 0.5;
  const u = goingUp ? t * 2 : (1 - (t - 0.5) * 2);
  const puckY = table.y + 22 + u * (table.h - 44);
  const puckX = table.x + table.w / 2 + Math.sin(t * Math.PI * 2) * 10;
  const padAy = table.y + table.h - 18;
  const padBy = table.y + 18;
  const padAx = table.x + table.w / 2 + Math.sin(t * Math.PI * 2) * 8;
  const padBx = table.x + table.w / 2 - Math.sin(t * Math.PI * 2) * 8;
  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = (px + 0.5) / SS, y = (py + 0.5) / SS;
    const o = (py * RW + px) * 4;
    if (!inCard(x, y, 6, 18)) continue;
    let col = mix(CARD, CARD_D, y / OUT);
    if (inRoundRect(x, y, table.x - 6, table.y - 6, table.w + 12, table.h + 12, 8)) col = mix(WOOD, WOOD_D, (y - table.y) / table.h);
    if (inRoundRect(x, y, table.x, table.y, table.w, table.h, 5)) {
      col = mix(ICE, ICE_D, (y - table.y) / table.h);
      const cx = table.x + table.w / 2, cy = table.y + table.h / 2;
      if (Math.abs(y - cy) < 1.1) col = CYAN;
      if (inRing(x, y, cx, cy, 8, 10)) col = RED;
      if (inCircle(x, y, cx, cy, 1.4)) col = RED_D;
      if (y < table.y + 3 || y > table.y + table.h - 3) col = RED;
      if ((x < table.x + 3 || x > table.x + table.w - 3) &&
          !(Math.abs(y - table.y) < 14 || Math.abs(y - (table.y + table.h)) < 14)) col = RED;
      const goalW = 22;
      if ((y < table.y + 5 || y > table.y + table.h - 5) && Math.abs(x - cx) < goalW / 2) col = ICE;
    }
    if (inCircle(x, y, padAx, padAy, 7.5)) col = RED_D;
    if (inCircle(x, y, padAx, padAy, 5.2)) col = RED;
    if (inCircle(x, y, padAx, padAy, 2.2)) col = WHITE;
    if (inCircle(x, y, padBx, padBy, 7.5)) col = RED_D;
    if (inCircle(x, y, padBx, padBy, 5.2)) col = RED;
    if (inCircle(x, y, padBx, padBy, 2.2)) col = WHITE;
    if (inCircle(x, y, puckX, puckY, 4.2)) col = PUCK;
    if (inCircle(x, y, puckX, puckY, 1.6)) col = mix(PUCK, WHITE, 0.25);
    rgba[o] = col[0]; rgba[o + 1] = col[1]; rgba[o + 2] = col[2]; rgba[o + 3] = 1;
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

export function airHockeyIcon() {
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
