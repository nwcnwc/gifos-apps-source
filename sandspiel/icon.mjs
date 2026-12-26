// Procedural Sandspiel icon: hourglass of sand / water / fire / plant.
// 128 animated GIF frames + 1200×720 cover. Deterministic.
import { deflateSync } from 'node:zlib';

const OUT = 128, SS = 2, RW = OUT * SS, FRAMES = 16;
const CARD = [26, 20, 16];
const TABLE = [56, 42, 32];
const GLASS = [74, 64, 56];
const SAND = [230, 196, 110];
const WATER = [74, 144, 217];
const FIRE = [255, 106, 42];
const PLANT = [76, 175, 80];
const WOOD = [138, 90, 50];
const LAVA = [224, 64, 32];
const ICE = [184, 228, 240];
const INK = [240, 230, 212];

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
  const dx = x - cx, dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}
function inGlass(x, y) {
  const cx = 64, top = 22, bot = 106, neckY = 64, neckW = 5;
  if (y < top || y > bot) return false;
  const t = (y - top) / (neckY - top);
  const u = (y - neckY) / (bot - neckY);
  let half;
  if (y < neckY) half = 28 * (1 - t) + neckW * t;
  else half = neckW * (1 - u) + 28 * u;
  return Math.abs(x - cx) <= half;
}
function inUpperBulb(x, y) {
  return inGlass(x, y) && y < 64;
}
function inLowerBulb(x, y) {
  return inGlass(x, y) && y >= 64;
}
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD, GLASS, SAND, WATER, FIRE, PLANT, WOOD, LAVA, ICE, INK]) {
    for (let s = 0; s <= 3; s++) pal.push(mix(b, [255, 255, 255], s * 0.12).map(Math.round));
    pal.push(mix(b, [0, 0, 0], 0.35).map(Math.round));
  }
  return pal.slice(0, 64);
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

function hash(i) {
  let x = (i * 1103515245 + 12345) >>> 0;
  x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
  return (x >>> 0) / 4294967296;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const m = 8, rad = 20;
  const drain = f / FRAMES;
  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = (px + 0.5) / SS, y = (py + 0.5) / SS;
    if (!inCard(x, y, m, rad)) continue;
    let col = mix(CARD, [18, 14, 12], (y - m) / (OUT - 2 * m));
    if (inGlass(x, y)) {
      col = mix(GLASS, CARD, 0.35);
      const topFill = 22 + (64 - 22) * (1 - drain * 0.85);
      const botFill = 106 - (106 - 64) * (drain * 0.85);
      if (inUpperBulb(x, y) && y > topFill) {
        const n = hash((x | 0) * 17 + (y | 0) * 31 + f);
        col = n > 0.86 ? WATER : n > 0.72 ? mix(SAND, FIRE, 0.25) : SAND;
      } else if (inLowerBulb(x, y) && y > botFill) {
        const n = hash((x | 0) * 13 + (y | 0) * 29 + (f >> 2));
        if (y > 92 && Math.abs(x - 64) < 18) col = n > 0.55 ? WATER : mix(WATER, ICE, 0.3);
        else if (n > 0.82) col = PLANT;
        else col = SAND;
      }
      if (Math.abs(x - 64) < 2.4 && y > 50 && y < 78) {
        const stream = (f + (y | 0) * 3) % 7;
        col = stream < 3 ? SAND : stream < 5 ? WATER : FIRE;
      }
    } else {
      const spark = hash((x | 0) + (y | 0) * 128 + f * 3);
      if (spark > 0.992 && y < 50) col = FIRE;
      if (spark > 0.985 && y > 90 && x > 88) col = PLANT;
    }
    const o = (py * RW + px) * 4;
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

export function sandspielIcon() {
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

const GLYPHS = {
  C: [0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110],
  A: [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  B: [0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110],
  D: [0b11110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b11110],
  E: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  F: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000],
  H: [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  I: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b11111],
  L: [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  N: [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
  O: [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  P: [0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000],
  R: [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  S: [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  T: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  U: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  W: [0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b11011, 0b10001],
  ' ': [0, 0, 0, 0, 0, 0, 0],
  '.': [0, 0, 0, 0, 0, 0b00100, 0b00100],
};
