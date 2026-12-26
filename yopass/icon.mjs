// Sticker icon: a folded note slides into a padlock and the shackle clicks shut.
// Transparent background — GifOS icons float on the wallpaper, no tile.
import { deflateSync } from 'node:zlib';

const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 16;
const INK = [18, 26, 38], BLUE = [46, 125, 210], BLUE_D = [24, 78, 150];
const GOLD = [232, 196, 96], GOLD_D = [168, 132, 48];
const STEEL = [196, 208, 220], STEEL_D = [120, 136, 156];
const PAPER = [240, 236, 224], PAPER_D = [196, 180, 150], SEAL = [196, 72, 64];

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [INK, BLUE, BLUE_D, GOLD, GOLD_D, STEEL, STEEL_D, PAPER, PAPER_D, SEAL, [12, 18, 28]]) {
    for (let s = 0; s <= 3; s++) pal.push(mix(b, [255, 255, 255], s * 0.1).map(Math.round));
    pal.push(mix(b, [0, 0, 0], 0.4).map(Math.round));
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
function rr(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r), cy = Math.min(Math.max(y, y0 + r), y1 - r);
  if (x >= x0 + r && x <= x1 - r) return true;
  if (y >= y0 + r && y <= y1 - r) return true;
  return (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const t = f >= FRAMES - 3 ? 1 : f / (FRAMES - 4);
  // Paper sits under the lock, slides up into it; shackle drops; gold click.
  const paperT = Math.min(1, t / 0.5);
  const shut = Math.min(1, Math.max(0, (t - 0.2) / 0.55));
  const click = Math.min(1, Math.max(0, (t - 0.75) / 0.25));
  const shackleLift = 20 * (1 - shut);
  const paperY = 126 - paperT * 52;
  const body = mix(BLUE, GOLD, click);
  const bodyD = mix(BLUE_D, GOLD_D, click * 0.85);
  const cx = 64, bodyY0 = 54, bodyY1 = 104, bodyX0 = 28, bodyX1 = 100;

  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = (px + 0.5) / SS, y = (py + 0.5) / SS;
    let col = null, a = 0;

    // folded note (behind the body once it is in)
    const nX0 = 40, nX1 = 88, nY0 = paperY - 32, nY1 = paperY;
    if (paperT < 0.98 && rr(x, y, nX0, nY0, nX1, nY1, 4)) {
      a = 1;
      col = PAPER;
      if (x > (nX0 + nX1) / 2) col = mix(PAPER, PAPER_D, 0.45);
      if (Math.abs(x - (nX0 + nX1) / 2) < 1.2) col = PAPER_D;
      // red wax seal
      if ((x - 64) * (x - 64) + (y - (nY0 + 12)) * (y - (nY0 + 12)) <= 16) col = SEAL;
      // outline
      if (!rr(x, y, nX0 + 2, nY0 + 2, nX1 - 2, nY1 - 2, 3)) col = INK;
    }

    // shackle (steel arch)
    const scx = cx, scy = bodyY0 - shackleLift, ro = 28, ri = 17;
    const d = Math.hypot(x - scx, y - scy);
    if (y < scy + 5 && d <= ro && d >= ri) {
      a = 1;
      col = mix(STEEL, STEEL_D, (x - (scx - ro)) / (2 * ro));
      if (d > ro - 2.2 || d < ri + 2.2) col = INK;
    }

    // lock body
    if (rr(x, y, bodyX0, bodyY0, bodyX1, bodyY1, 12)) {
      a = 1;
      const gy = (y - bodyY0) / (bodyY1 - bodyY0);
      col = mix(body, bodyD, gy * 0.55);
      if (!rr(x, y, bodyX0 + 3, bodyY0 + 3, bodyX1 - 3, bodyY1 - 3, 10)) col = INK;
      // keyhole
      const hx = x - cx, hy = y - 74;
      if (hx * hx + hy * hy <= 36) col = INK;
      if (Math.abs(hx) < 3.2 && y > 74 && y < 90) col = INK;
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

export function yopassIcon() {
  const pal = buildPalette();
  const frames = [];
  for (let f = 0; f < FRAMES; f++) frames.push(frameIndices(pal, f));
  const CT = 64, flat = new Array(CT * 3).fill(0);
  for (let i = 0; i < pal.length && i < CT; i++) {
    flat[i * 3] = pal[i][0] | 0; flat[i * 3 + 1] = pal[i][1] | 0; flat[i * 3 + 2] = pal[i][2] | 0;
  }
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 6, frames, delayCs: 12, transparentIndex: 0 };
}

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
  'V': [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b00100],
  'W': [0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b11011, 0b10001],
  'Y': [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
  ' ': [0, 0, 0, 0, 0, 0, 0],
  '.': [0, 0, 0, 0, 0, 0b00100, 0b00100],
  '-': [0, 0, 0, 0b11111, 0, 0, 0],
  '/': [0b00001, 0b00010, 0b00100, 0b00100, 0b01000, 0b10000, 0b10000],
  '1': [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  '8': [0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110],
};
