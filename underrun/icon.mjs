// Procedural icon for Underrun: a dark rounded card, a receding corridor,
// a soldier firing, a spider with red eyes. Pure Node — super-sample →
// box-downsample → small palette. Deterministic so builds reproduce.
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;

const CARD_A = [18, 10, 6];
const CARD_B = [6, 4, 4];
const FLOOR = [42, 28, 16];
const FLOOR2 = [28, 18, 10];
const WALL = [22, 14, 10];
const WALL_L = [36, 22, 12];
const ORANGE = [204, 136, 0];
const ORANGE_H = [238, 153, 0];
const GLOW = [255, 112, 32];
const BLUE = [48, 72, 120];
const BLUE_L = [80, 120, 176];
const SPIDER = [16, 12, 10];
const EYE = [220, 40, 16];
const INK = [236, 220, 180];

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD_A, CARD_B, FLOOR, FLOOR2, WALL, WALL_L, ORANGE, ORANGE_H, GLOW, BLUE, BLUE_L, SPIDER, EYE, INK]) {
    for (let s = 0; s <= 3; s++) pal.push(mix(b, [255, 255, 255], s * 0.12).map(Math.round));
    pal.push(mix(b, [0, 0, 0], 0.45).map(Math.round));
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

function put(rgba, x, y, col, a) {
  const xi = x | 0, yi = y | 0;
  if (xi < 0 || yi < 0 || xi >= RW || yi >= RW) return;
  const o = (yi * RW + xi) * 4;
  if (a == null || a >= 1) {
    rgba[o] = col[0]; rgba[o + 1] = col[1]; rgba[o + 2] = col[2]; rgba[o + 3] = 1;
    return;
  }
  if (!rgba[o + 3]) return;
  rgba[o] = rgba[o] * (1 - a) + col[0] * a;
  rgba[o + 1] = rgba[o + 1] * (1 - a) + col[1] * a;
  rgba[o + 2] = rgba[o + 2] * (1 - a) + col[2] * a;
}

function fillRect(rgba, x, y, w, h, col) {
  for (let py = y * SS; py < (y + h) * SS; py++) {
    for (let px = x * SS; px < (x + w) * SS; px++) put(rgba, px, py, col);
  }
}

function soldier(rgba, x, y, sc, bob, stride, flash, colB, colH) {
  const s = sc;
  fillRect(rgba, x + 3 * s, y, 8 * s, 6 * s, colH);
  fillRect(rgba, x + 2 * s, y + 6 * s, 10 * s, 12 * s, colB);
  fillRect(rgba, x + 11 * s, y + 8 * s + bob * 0.2, 11 * s, 3 * s, colB);
  const l1 = stride > 0 ? 12 : 5;
  const l2 = stride > 0 ? 5 : 12;
  fillRect(rgba, x + 4 * s, y + 18 * s, 3 * s, l1 * s, colB);
  fillRect(rgba, x + 9 * s, y + 18 * s, 3 * s, l2 * s, colB);
  if (flash) {
    fillRect(rgba, x + 21 * s, y + 7 * s, 5 * s, 5 * s, GLOW);
    fillRect(rgba, x + 25 * s, y + 8 * s, 6 * s, 3 * s, ORANGE_H);
  }
}

function spiderAt(rgba, cx, cy, sc, legs) {
  const w = 10 * sc, h = 7 * sc;
  fillRect(rgba, cx, cy, w, h, SPIDER);
  fillRect(rgba, cx - 4 * sc, cy + (2 + legs) * sc, 4 * sc, 2 * sc, SPIDER);
  fillRect(rgba, cx + w, cy + (2 - legs) * sc, 4 * sc, 2 * sc, SPIDER);
  fillRect(rgba, cx - 3 * sc, cy + (5 - legs) * sc, 3 * sc, 2 * sc, SPIDER);
  fillRect(rgba, cx + w + sc, cy + (5 + legs) * sc, 3 * sc, 2 * sc, SPIDER);
  fillRect(rgba, cx + 1 * sc, cy + 2 * sc, 2 * sc, 2 * sc, EYE);
  fillRect(rgba, cx + 7 * sc, cy + 2 * sc, 2 * sc, 2 * sc, EYE);
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const t = f / FRAMES;
  const scroll = t * 8;
  const bob = Math.abs(Math.sin(t * Math.PI * 4)) * 3.6;
  const stride = Math.sin(t * Math.PI * 4);
  const flash = (f % 3) !== 1;
  const legs = (f % 2);

  for (let py = 0; py < RW; py++) {
    for (let px = 0; px < RW; px++) {
      const x = px / SS, y = py / SS;
      if (!inCard(x, y, 6, 20)) continue;
      let col = mix(CARD_A, CARD_B, Math.max(0, Math.min(1, (y - 6) / (OUT - 12))));
      const vpX = 64, vpY = 26;
      if (y > vpY) {
        const depth = (y - vpY) / (OUT - 12 - vpY);
        const half = 5 + depth * 50;
        const left = vpX - half, right = vpX + half;
        if (x > left && x < right) {
          const u = (x - left) / (right - left);
          const tile = ((Math.floor(u * 8 + scroll) + Math.floor(depth * 10 + scroll)) & 1);
          col = mix(tile ? FLOOR : FLOOR2, ORANGE, 0.06 + depth * 0.16);
        } else if (x > left - 10 && x < left) {
          col = mix(WALL, WALL_L, (x - (left - 10)) / 10);
        } else if (x < right + 10 && x > right) {
          col = mix(WALL_L, WALL, (x - right) / 10);
        }
      }
      const o = (py * RW + px) * 4;
      rgba[o] = col[0]; rgba[o + 1] = col[1]; rgba[o + 2] = col[2]; rgba[o + 3] = 1;
    }
  }

  // spider rushing the soldier — grows as it comes down the hall, pops, next
  const st = (t * 1.05) % 1;
  const sc = 0.45 + st * 1.15;
  const sy = 30 + st * 42;
  const sx = 58 + Math.sin(st * 9) * 3;
  if (st < 0.86) {
    spiderAt(rgba, sx, sy, sc, legs);
  } else {
    const burst = (st - 0.86) / 0.14;
    fillRect(rgba, sx + 2, sy, 8 + burst * 10, 6 + burst * 6, GLOW);
    fillRect(rgba, sx + 4, sy + 2, 4, 4, ORANGE_H);
  }

  // a second spider further up the hall
  const st2 = (st + 0.45) % 1;
  if (st2 < 0.75) {
    spiderAt(rgba, 70 - st2 * 4, 28 + st2 * 28, 0.4 + st2 * 0.7, 1 - legs);
  }

  // extra soldier — smaller, further up, running with you
  const p2y = 58 + bob * 0.4;
  soldier(rgba, 40, p2y, 0.55, bob, -stride, (f % 3) === 0, [40, 90, 50], [90, 140, 90]);

  // you — running, legs pumping, muzzle flashing
  soldier(rgba, 52, 78 + bob, 1.08, bob, stride, flash, BLUE, BLUE_L);

  // plasma bolt traveling up the corridor
  const bolt = (t * 3) % 1;
  fillRect(rgba, 78 + bolt * 2, 78 - bolt * 48, 3, 5, GLOW);
  fillRect(rgba, 79 + bolt * 2, 76 - bolt * 48, 2, 3, ORANGE_H);

  // health pips
  for (let i = 0; i < 5; i++) fillRect(rgba, 14 + i * 5, 14, 3, 3, ORANGE);

  const idx = new Uint8Array(OUT * OUT);
  for (let y = 0; y < OUT; y++) {
    for (let x = 0; x < OUT; x++) {
      let r = 0, g = 0, b = 0, a = 0, n = SS * SS;
      for (let sy2 = 0; sy2 < SS; sy2++) {
        for (let sx2 = 0; sx2 < SS; sx2++) {
          const o = (((y * SS + sy2) * RW) + (x * SS + sx2)) * 4;
          r += rgba[o]; g += rgba[o + 1]; b += rgba[o + 2]; a += rgba[o + 3];
        }
      }
      if (a / n < 0.5) { idx[y * OUT + x] = 0; continue; }
      idx[y * OUT + x] = nearest(pal, r / n, g / n, b / n);
    }
  }
  return idx;
}

export function underrunIcon() {
  const pal = buildPalette();
  const frames = [];
  for (let f = 0; f < FRAMES; f++) frames.push(frameIndices(pal, f));
  const CT = 64;
  const flat = new Array(CT * 3).fill(0);
  for (let i = 0; i < pal.length && i < CT; i++) {
    flat[i * 3] = pal[i][0] | 0;
    flat[i * 3 + 1] = pal[i][1] | 0;
    flat[i * 3 + 2] = pal[i][2] | 0;
  }
  return {
    width: OUT, height: OUT, palette: flat, numColors: CT,
    minCodeSize: 6, frames, delayCs: 10, transparentIndex: 0
  };
}

import { deflateSync } from 'node:zlib';

const GLYPHS = {
  A: [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  B: [0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110],
  C: [0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110],
  D: [0b11110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b11110],
  E: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  F: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000],
  I: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b11111],
  K: [0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001],
  L: [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  N: [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
  O: [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  R: [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  S: [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  T: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  U: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  W: [0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b10101, 0b01010],
  Y: [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
  0: [0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110],
  1: [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  2: [0b01110, 0b10001, 0b00001, 0b00110, 0b01000, 0b10000, 0b11111],
  3: [0b11110, 0b00001, 0b00001, 0b01110, 0b00001, 0b00001, 0b11110],
  4: [0b10001, 0b10001, 0b10001, 0b11111, 0b00001, 0b00001, 0b00001],
  ' ': [0, 0, 0, 0, 0, 0, 0],
};
