// Procedural Tiny Yurts icon: a green valley sticker, a yurt, a path that
// draws itself to a farm. Super-sample → box-downsample.
import { deflateSync } from 'node:zlib';

const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 10;
const GRASS_A = [138, 170, 85], GRASS_B = [90, 140, 70];
const PATH = [221, 204, 170], YURT = [245, 240, 230], ROOF = [176, 70, 52];
const FARM = [232, 196, 64], INK = [40, 40, 30], OX = [90, 70, 50];
const OUTLINE = [40, 50, 30];

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function inCard(x, y, m, r) {
  const lo = m, hi = OUT - m;
  if (x < lo || x > hi || y < lo || y > hi) return false;
  const cx = Math.min(Math.max(x, lo + r), hi - r), cy = Math.min(Math.max(y, lo + r), hi - r);
  if (x >= lo + r && x <= hi - r) return true;
  if (y >= lo + r && y <= hi - r) return true;
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [GRASS_A, GRASS_B, PATH, YURT, ROOF, FARM, INK, OX, OUTLINE, [255, 255, 255]]) {
    for (let s = 0; s <= 3; s++) pal.push(mix(b, [255, 255, 255], s * 0.1).map(Math.round));
    pal.push(mix(b, [0, 0, 0], 0.25).map(Math.round));
  }
  return pal.slice(0, 64);
}
function nearest(pal, r, g, b) {
  let bi = 1, bd = 1e9;
  for (let i = 1; i < pal.length; i++) {
    const p = pal[i], d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2;
    if (d < bd) { bd = d; bi = i; }
  }
  return bi;
}
function distSeg(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy || 1;
  let t = ((px - x1) * dx + (py - y1) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const t = f / (FRAMES - 1);
  const endx = 38 + t * 54, endy = 84 - t * 32;
  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = px / SS, y = py / SS;
    let col = null, a = 0;
    if (inCard(x, y, 4, 26)) {
      a = 1;
      col = mix(GRASS_A, GRASS_B, (y - 4) / 120);
      // faint grid
      if (Math.abs((x % 10) - 0.4) < 0.35 || Math.abs((y % 10) - 0.4) < 0.35) {
        col = mix(col, OUTLINE, 0.08);
      }
      if (distSeg(x, y, 38, 84, endx, endy) < 4.2) col = PATH;
      if (distSeg(x, y, 38, 84, endx, endy) < 5.4 && distSeg(x, y, 38, 84, endx, endy) >= 4.2) {
        col = mix(PATH, OUTLINE, 0.35);
      }
      // yurt body
      if ((x - 38) ** 2 + (y - 86) ** 2 < 16 * 16 && y > 78) col = YURT;
      if ((x - 38) ** 2 + (y - 86) ** 2 < 17.4 * 17.4 && (x - 38) ** 2 + (y - 86) ** 2 >= 16 * 16 && y > 78) col = OUTLINE;
      // roof
      if ((x - 38) ** 2 / (16 * 16) + (y - 76) ** 2 / (12 * 12) < 1 && y < 82) col = ROOF;
      // farm
      const fx = 96, fy = 48;
      if (Math.abs(x - fx) < 13 && Math.abs(y - fy) < 9) col = FARM;
      if (Math.abs(x - fx) < 6 && y > fy - 14 && y < fy - 6) col = [80, 140, 55];
      if (t > 0.7 && (x - (fx - 10)) ** 2 / 25 + (y - (fy + 14)) ** 2 / 12 < 1) col = OX;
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
    idx[y * OUT + x] = a / n < 0.5 ? 0 : nearest(pal, r / n, g / n, b / n);
  }
  return idx;
}

export function yurtsIcon() {
  const pal = buildPalette();
  const frames = [];
  for (let f = 0; f < FRAMES; f++) frames.push(frameIndices(pal, f));
  const CT = 64, flat = new Array(CT * 3).fill(0);
  for (let i = 0; i < pal.length && i < CT; i++) {
    flat[i * 3] = pal[i][0] | 0; flat[i * 3 + 1] = pal[i][1] | 0; flat[i * 3 + 2] = pal[i][2] | 0;
  }
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 6, frames, delayCs: 12, transparentIndex: 0 };
}
