// Procedural Smartcrop icon: a photo with a person on the left and a
// landscape on the right. A gold crop box starts centred (the naive cut)
// and slides onto the face; the rest dims. Super-sample → box-downsample.
import { deflateSync } from 'node:zlib';

const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;

const CARD = [18, 14, 16];
const SKY = [78, 132, 186];
const SKY2 = [242, 186, 110];
const SUN = [242, 196, 90];
const HILL = [46, 108, 58];
const HILL2 = [62, 122, 68];
const HOUSE = [196, 92, 58];
const SKIN = [232, 184, 150];
const HAIR = [58, 36, 24];
const SHIRT = [196, 138, 98];
const GOLD = [232, 184, 72];
const INK = [244, 239, 230];
const FACE = [126, 200, 232];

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
function scene(x, y) {
  const t = y / OUT;
  let col = t < 0.55 ? mix(SKY, SKY2, t / 0.55) : mix(HILL, HILL2, (t - 0.55) / 0.45);
  const dx = x - 96, dy = y - 36;
  if (dx * dx + dy * dy < 14 * 14) col = SUN;
  if (y > 72 && y > 118 - (x - 48) * 0.35 && x > 58) col = HILL;
  if (x > 86 && x < 108 && y > 78 && y < 112) col = HOUSE;
  if (x > 94 && x < 100 && y > 94 && y < 112) col = [80, 40, 28];
  const fx = 40, fy = 50;
  if (y > 64 && y < 110 && Math.abs(x - fx) < 16) col = SHIRT;
  const fd = (x - fx) * (x - fx) + (y - fy) * (y - fy) * 1.15;
  if (fd < 17 * 17) col = SKIN;
  if ((x - fx) * (x - fx) * 0.85 + (y - (fy - 10)) * (y - (fy - 10)) < 17 * 9 && y < fy - 2) col = HAIR;
  const ed1 = (x - (fx - 5.5)) * (x - (fx - 5.5)) + (y - (fy + 0.5)) * (y - (fy + 0.5));
  const ed2 = (x - (fx + 5.5)) * (x - (fx + 5.5)) + (y - (fy + 0.5)) * (y - (fy + 0.5));
  if (ed1 < 2.4 * 2.4 || ed2 < 2.4 * 2.4) col = HAIR;
  if (Math.abs(x - fx) < 5 && Math.abs(y - (fy + 8)) < 1.2 && y > fy + 6) col = [160, 90, 80];
  return col;
}
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD, SKY, SKY2, SUN, HILL, HILL2, HOUSE, SKIN, HAIR, SHIRT, GOLD, INK, FACE, [0, 0, 0]]) {
    for (let s = 0; s <= 2; s++) pal.push(mix(b, [255, 255, 255], s * 0.12).map(Math.round));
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
function ease(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}
function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const t = ease(f / (FRAMES - 1));
  const box = 52;
  const startX = 38, startY = 38;
  const endX = 12, endY = 24;
  const bx = startX + (endX - startX) * t;
  const by = startY + (endY - startY) * t;
  const m = 8, rad = 20;
  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = (px + 0.5) / SS, y = (py + 0.5) / SS;
    if (!inCard(x, y, m, rad)) continue;
    let col = scene(x, y);
    const inside = x >= bx && x <= bx + box && y >= by && y <= by + box;
    if (!inside) col = mix(col, CARD, 0.55 + t * 0.2);
    const onEdge =
      (Math.abs(x - bx) < 1.6 && y >= by && y <= by + box) ||
      (Math.abs(x - (bx + box)) < 1.6 && y >= by && y <= by + box) ||
      (Math.abs(y - by) < 1.6 && x >= bx && x <= bx + box) ||
      (Math.abs(y - (by + box)) < 1.6 && x >= bx && x <= bx + box);
    if (onEdge) col = GOLD;
    const fx = 40, fy = 50;
    const onFace =
      t > 0.28 &&
      ((Math.abs(x - (fx - 18)) < 1.3 && y > fy - 16 && y < fy + 16) ||
       (Math.abs(x - (fx + 18)) < 1.3 && y > fy - 16 && y < fy + 16) ||
       (Math.abs(y - (fy - 16)) < 1.3 && x > fx - 18 && x < fx + 18) ||
       (Math.abs(y - (fy + 16)) < 1.3 && x > fx - 18 && x < fx + 18));
    if (onFace) col = FACE;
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

export function smartcropIcon() {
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

const GLYPHS = {
  A: [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  B: [0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110],
  C: [0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110],
  D: [0b11110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b11110],
  E: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  F: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000],
  G: [0b01110, 0b10001, 0b10000, 0b10111, 0b10001, 0b10001, 0b01110],
  H: [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  I: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b11111],
  J: [0b00111, 0b00010, 0b00010, 0b00010, 0b00010, 0b10010, 0b01100],
  K: [0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001],
  L: [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  M: [0b10001, 0b11011, 0b10101, 0b10001, 0b10001, 0b10001, 0b10001],
  N: [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
  O: [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  P: [0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000],
  R: [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  S: [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  T: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  U: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  V: [0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b01010, 0b00100],
  W: [0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b10101, 0b01010],
  X: [0b10001, 0b10001, 0b01010, 0b00100, 0b01010, 0b10001, 0b10001],
  Y: [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
  Z: [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b10000, 0b11111],
  ' ': [0, 0, 0, 0, 0, 0, 0],
  '.': [0, 0, 0, 0, 0, 0b00100, 0b00100],
  ':': [0, 0b00100, 0b00100, 0, 0b00100, 0b00100, 0],
  '-': [0, 0, 0, 0b11111, 0, 0, 0],
  '×': [0b10001, 0b01010, 0b00100, 0, 0b00100, 0b01010, 0b10001],
  '1': [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  '2': [0b01110, 0b10001, 0b00001, 0b00110, 0b01000, 0b10000, 0b11111],
  '3': [0b11110, 0b00001, 0b00001, 0b01110, 0b00001, 0b00001, 0b11110],
  '4': [0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010],
  '5': [0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110],
  '6': [0b01110, 0b10000, 0b10000, 0b11110, 0b10001, 0b10001, 0b01110],
  '8': [0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110],
  '9': [0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00001, 0b01110],
  '0': [0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110],
};
