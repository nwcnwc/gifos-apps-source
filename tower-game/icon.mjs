// Procedural icon for Tower Game: a cyan card, a red-brick windowed stack,
// a crane swinging a floor that drops onto it. Super-sample → box-downsample
// → small palette; deterministic so GIF builds reproduce.
// screenshotPng() is the 1200×720 store cover: a TALL mid-game tower plus
// the race, not empty ground and not a missing letter.
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;

const SKY_TOP = [126, 214, 232];
const SKY_MID = [176, 228, 214];
const SKY_BOT = [210, 236, 200];
const CITY = [90, 186, 220];
const CITY_D = [70, 160, 205];
const BRICK = [214, 78, 64];
const BRICK_D = [168, 48, 42];
const BRICK_L = [236, 118, 96];
const MORTAR = [140, 42, 38];
const WINDOW = [92, 186, 230];
const WINDOW_D = [56, 130, 186];
const GOLD = [244, 186, 72];
const GOLD_D = [210, 140, 40];
const GOLD_L = [255, 228, 150];
const HOOK = [54, 44, 40];
const STRIPE_Y = [244, 196, 64];
const STRIPE_K = [48, 40, 36];
const ROPE = [120, 88, 64];
const HEART = [236, 64, 80];
const WHITE = [255, 252, 246];
const INK = [72, 36, 28];
const GROUND = [92, 102, 118];
const TREE = [92, 168, 86];

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function buildPalette() {
  const pal = [[0, 0, 0]];
  const bases = [SKY_TOP, SKY_MID, SKY_BOT, CITY, CITY_D, BRICK, BRICK_D, BRICK_L,
    MORTAR, WINDOW, WINDOW_D, GOLD, GOLD_D, GOLD_L, HOOK, STRIPE_Y, STRIPE_K,
    ROPE, HEART, WHITE, INK, GROUND, TREE];
  for (const b of bases) {
    pal.push(b.map(Math.round));
    pal.push(mix(b, [255, 255, 255], 0.18).map(Math.round));
    pal.push(mix(b, [0, 0, 0], 0.22).map(Math.round));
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
function inRR(x, y, x0, y0, x1, y1, rad) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + rad), x1 - rad);
  const cy = Math.min(Math.max(y, y0 + rad), y1 - rad);
  if (x >= x0 + rad && x <= x1 - rad) return true;
  if (y >= y0 + rad && y <= y1 - rad) return true;
  const dx = x - cx, dy = y - cy;
  return dx * dx + dy * dy <= rad * rad;
}

function skyAt(y, top, bot) {
  const t = (y - top) / Math.max(1, bot - top);
  if (t < 0.45) return mix(SKY_TOP, SKY_MID, t / 0.45);
  return mix(SKY_MID, SKY_BOT, (t - 0.45) / 0.55);
}

function brickCol(x, y, b, gold) {
  const u = (x - b.x) / b.w;
  const v = (y - b.y) / b.h;
  let col = gold
    ? mix(GOLD_D, GOLD, 0.35 + 0.45 * u)
    : mix(BRICK_D, BRICK, 0.25 + 0.55 * u);
  if (u < 0.08) col = gold ? GOLD_L : BRICK_L;
  const mortarY = ((y - b.y) / 4) % 1;
  const mortarX = ((x - b.x + ((Math.floor((y - b.y) / 4) % 2) * (b.w / 6))) / (b.w / 3)) % 1;
  if (mortarY < 0.12 || mortarX < 0.08) col = gold ? GOLD_D : MORTAR;
  // two windows
  const wy = b.y + b.h * 0.28;
  const wh = b.h * 0.52;
  const ww = b.w * 0.22;
  const wx1 = b.x + b.w * 0.18;
  const wx2 = b.x + b.w * 0.58;
  const inWin = (wx, wy0) => x >= wx && x <= wx + ww && y >= wy0 && y <= wy0 + wh
    && !(y < wy0 + ww * 0.45 && ((x - (wx + ww / 2)) ** 2 + (y - (wy0 + ww * 0.45)) ** 2 > (ww * 0.5) ** 2));
  if (inWin(wx1, wy) || inWin(wx2, wy)) {
    col = mix(WINDOW_D, WINDOW, u);
    if (v < 0.45) col = mix(col, WHITE, 0.18);
  }
  if (y <= b.y + 1.4) col = mix(col, gold ? GOLD_L : BRICK_L, 0.4);
  return col;
}

function stackIcon() {
  // Bottom-up. y is top of the block. A short growing tower so the drop reads.
  return [
    { x: 32, y: 94, w: 64, h: 16 },
    { x: 36, y: 80, w: 56, h: 14 },
    { x: 34, y: 66, w: 60, h: 14 },
  ];
}

function swinging(f) {
  const t = f / (FRAMES - 1);
  const dropStart = 0.42;
  const hx = 64, hy = 12;
  if (t < dropStart) {
    const ang = Math.sin((t / dropStart) * Math.PI) * 0.62;
    const len = 26;
    return {
      x: hx + Math.sin(ang) * len - 20,
      y: hy + 8 + Math.cos(ang) * len,
      w: 40, h: 13,
      hx, hy, swinging: true, landed: false, flash: 0,
    };
  }
  const u = (t - dropStart) / (1 - dropStart);
  const ease = u * u;
  const y = 22 + ease * 31;
  const landed = u > 0.82;
  return {
    x: 38, y: landed ? 53 : y, w: 40, h: 13,
    hx, hy, swinging: false, landed,
    flash: landed ? Math.max(0, 1 - (u - 0.82) / 0.18) : 0,
  };
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const m = 7, rad = 20;
  const floors = stackIcon();
  const drop = swinging(f);
  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = px / SS, y = py / SS;
    let col = null, a = 0;
    if (inCard(x, y, m, rad)) {
      a = 1;
      col = skyAt(y, m, OUT - m);
      // city lumps
      if (y > 88 && y < 100) {
        const k = Math.floor((x - 14) / 10);
        const h = 6 + ((k * 5 + 3) % 9);
        if (x > 14 && x < 114 && y > 100 - h) col = (k % 2) ? CITY : CITY_D;
      }
      if (y >= 100) col = mix(GROUND, CITY_D, 0.25);
      // crane mast
      if (x > drop.hx - 1.6 && x < drop.hx + 1.6 && y > drop.hy && y < drop.hy + 10) col = HOOK;
      // striped hook block
      if (inRR(x, y, drop.hx - 6, drop.hy, drop.hx + 6, drop.hy + 8, 1)) {
        col = ((Math.floor(x + y) % 6) < 3) ? STRIPE_Y : STRIPE_K;
      }
      if (drop.swinging) {
        const dx = (drop.x + drop.w / 2) - drop.hx;
        const dy = drop.y - (drop.hy + 8);
        const steps = 18;
        for (let i = 0; i <= steps; i++) {
          const px2 = drop.hx + dx * (i / steps);
          const py2 = drop.hy + 8 + dy * (i / steps);
          if ((x - px2) * (x - px2) + (y - py2) * (y - py2) < 1.2 * 1.2) col = ROPE;
        }
      } else if (!drop.landed) {
        if (x > drop.hx - 0.8 && x < drop.hx + 0.8 && y > drop.hy + 8 && y < drop.y) col = ROPE;
      }
      for (let i = 0; i < floors.length; i++) {
        const b = floors[i];
        if (inRR(x, y, b.x, b.y, b.x + b.w, b.y + b.h, 1.5)) col = brickCol(x, y, b, false);
      }
      if (inRR(x, y, drop.x, drop.y, drop.x + drop.w, drop.y + drop.h, 1.5)) {
        col = brickCol(x, y, drop, drop.flash > 0.2);
        if (drop.flash > 0.55) col = mix(col, GOLD_L, drop.flash);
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

export function towerGameIcon() {
  const pal = buildPalette();
  const frames = [];
  for (let f = 0; f < FRAMES; f++) frames.push(frameIndices(pal, f));
  const CT = 64;
  const flat = new Array(CT * 3).fill(0);
  for (let i = 0; i < pal.length && i < CT; i++) {
    flat[i * 3] = pal[i][0] | 0; flat[i * 3 + 1] = pal[i][1] | 0; flat[i * 3 + 2] = pal[i][2] | 0;
  }
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 6, frames, delayCs: 9, transparentIndex: 0 };
}

import { deflateSync } from 'node:zlib';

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
  '·': [0, 0, 0, 0b00100, 0, 0, 0],
  '-': [0, 0, 0, 0b11111, 0, 0, 0],
  '0': [0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110],
  '1': [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  '2': [0b01110, 0b10001, 0b00001, 0b00110, 0b01000, 0b10000, 0b11111],
  '3': [0b01110, 0b10001, 0b00001, 0b00110, 0b00001, 0b10001, 0b01110],
  '4': [0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010],
  '5': [0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110],
  '6': [0b01110, 0b10000, 0b11110, 0b10001, 0b10001, 0b10001, 0b01110],
  '7': [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000],
  '8': [0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110],
  '9': [0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00001, 0b01110],
};
