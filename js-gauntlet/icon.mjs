// Procedural Gauntlet icon: a red warrior fires across a dungeon at a
// generator. Pure Node, super-sample → downsample → palette.
import { deflateSync } from 'node:zlib';

const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;
const CARD_A = [22, 10, 10], CARD_B = [8, 4, 6];
const RED = [249, 5, 3], BLUE = [8, 180, 240], GOLD = [245, 252, 0];
const GREEN = [0, 255, 3], WALL = [70, 50, 40], FLOOR = [40, 28, 22];
const GHOST = [200, 200, 220], SPARK = [255, 220, 160];

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function inCard(x, y, m, r) {
  const lo = m, hi = OUT - m;
  if (x < lo || x > hi || y < lo || y > hi) return false;
  const cx = Math.min(Math.max(x, lo + r), hi - r);
  const cy = Math.min(Math.max(y, lo + r), hi - r);
  if (x >= lo + r && x <= hi - r) return true;
  if (y >= lo + r && y <= hi - r) return true;
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}
function inRect(x, y, x0, y0, w, h) {
  return x >= x0 && y >= y0 && x < x0 + w && y < y0 + h;
}
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD_A, CARD_B, RED, BLUE, GOLD, GREEN, WALL, FLOOR, GHOST, SPARK]) {
    for (let s = 0; s <= 4; s++) pal.push(mix(b, [255, 255, 255], s * 0.1).map(Math.round));
    pal.push(mix(b, [0, 0, 0], 0.4).map(Math.round));
  }
  return pal;
}
function nearest(pal, r, g, b) {
  let bi = 1, bd = 1e9;
  for (let i = 1; i < pal.length; i++) {
    const p = pal[i], dr = p[0] - r, dg = p[1] - g, db = p[2] - b;
    const d = dr * dr + dg * dg + db * db;
    if (d < bd) { bd = d; bi = i; }
  }
  return bi;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const t = f / FRAMES;
  const shotX = 38 + t * 64;
  const genPulse = 0.55 + Math.sin(t * Math.PI * 2) * 0.45;
  const SIZE = 14;
  for (let py = 0; py < RW; py++) {
    for (let px = 0; px < RW; px++) {
      const x = px / SS, y = py / SS;
      if (!inCard(x, y, 6, 20)) continue;
      let col = mix(FLOOR, CARD_B, (y - 6) / 116);
      if (x < 16 || x > 112 || y < 16 || y > 112) col = WALL;
      if (inRect(x, y, 16, 16, 12, 36) || inRect(x, y, 100, 72, 12, 36)) col = WALL;
      if (inRect(x, y, 48, 16, 32, 12)) col = WALL;
      // four classes, reading at Home Screen size
      if (inRect(x, y, 22, 78, SIZE, SIZE)) col = RED;
      if (inRect(x, y, 40, 92, SIZE, SIZE)) col = BLUE;
      if (inRect(x, y, 22, 50, SIZE - 2, SIZE - 2)) col = GOLD;
      if (inRect(x, y, 44, 62, SIZE - 2, SIZE - 2)) col = GREEN;
      if (inRect(x, y, 86, 30, 18, 18)) col = mix(RED, GOLD, genPulse);
      if (Math.hypot(x - shotX, y - 84) < 3.5) col = SPARK;
      if (f % 3 === 0 && inRect(x, y, 64, 48, 12, 12)) col = GHOST;
      const o = (py * RW + px) * 4;
      rgba[o] = col[0]; rgba[o + 1] = col[1]; rgba[o + 2] = col[2]; rgba[o + 3] = 1;
    }
  }
  const idx = new Uint8Array(OUT * OUT);
  for (let y = 0; y < OUT; y++) {
    for (let x = 0; x < OUT; x++) {
      let r = 0, g = 0, b = 0, a = 0, n = SS * SS;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const o = (((y * SS + sy) * RW) + (x * SS + sx)) * 4;
        r += rgba[o]; g += rgba[o + 1]; b += rgba[o + 2]; a += rgba[o + 3];
      }
      if (a / n < 0.5) { idx[y * OUT + x] = 0; continue; }
      idx[y * OUT + x] = nearest(pal, r / n, g / n, b / n);
    }
  }
  return idx;
}

export function gauntletIcon() {
  const pal = buildPalette();
  const frames = [];
  for (let f = 0; f < FRAMES; f++) frames.push(frameIndices(pal, f));
  const CT = 64, flat = new Array(CT * 3).fill(0);
  for (let i = 0; i < pal.length && i < CT; i++) {
    flat[i * 3] = pal[i][0] | 0;
    flat[i * 3 + 1] = pal[i][1] | 0;
    flat[i * 3 + 2] = pal[i][2] | 0;
  }
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 6, frames, delayCs: 10, transparentIndex: 0 };
}
