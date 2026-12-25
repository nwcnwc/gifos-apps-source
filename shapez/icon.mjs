// Procedural icon: a sticker of the factory — circles travel a belt,
// a cutter splits one, a painter turns a half red, it enters the hub.
// Cover: a mid-game factory around the hub, never an empty first boot.
// Pure Node — super-sample → box-downsample → small palette.
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 14;

const CARD_A = [18, 22, 34];
const CARD_B = [10, 12, 22];
const FLOOR = [213, 217, 226];
const FLOOR2 = [207, 212, 222];
const BELT = [142, 160, 184];
const BELT_D = [68, 83, 102];
const MINER = [230, 193, 74];
const CUT = [224, 138, 60];
const PAINT = [224, 106, 176];
const HUB_A = [47, 111, 147];
const HUB_B = [61, 139, 179];
const INK = [28, 36, 48];
const CIR = [170, 170, 170];
const RED = [255, 102, 106];
const BLU = [102, 167, 255];
const GRN = [120, 255, 102];
const WHITE = [255, 255, 255];

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD_A, CARD_B, FLOOR, FLOOR2, BELT, BELT_D, MINER, CUT, PAINT, HUB_A, HUB_B, INK, CIR, RED, BLU, GRN, WHITE]) {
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

function distSeg(px, py, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-8) return Math.hypot(px - x0, py - y0);
  let t = ((px - x0) * dx + (py - y0) * dy) / l2;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  return Math.hypot(px - (x0 + t * dx), py - (y0 + t * dy));
}
function distRect(px, py, x, y, w, h, r) {
  const cx = Math.min(Math.max(px, x + r), x + w - r);
  const cy = Math.min(Math.max(py, y + r), y + h - r);
  if (px >= x + r && px <= x + w - r && py >= y && py <= y + h) {
    return -Math.min(px - x, x + w - px, py - y, y + h - py);
  }
  if (py >= y + r && py <= y + h - r && px >= x && px <= x + w) {
    return -Math.min(px - x, x + w - px, py - y, y + h - py);
  }
  const dx = px - cx, dy = py - cy;
  return Math.hypot(dx, dy) - r;
}
function distCircle(px, py, x, y, r) {
  return Math.hypot(px - x, py - y) - r;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const t = f / FRAMES;
  // Mini factory on the card: miner left, belt across, cutter, painter, hub right.
  const miner = { x: 28, y: 64, s: 18 };
  const cutter = { x: 62, y: 64, s: 16 };
  const painter = { x: 86, y: 64, s: 16 };
  const hub = { x: 108, y: 64, s: 22 };
  const beltY = 64;
  const circleX = 28 + (t * 80);
  const split = t > 0.42;
  const painted = t > 0.7;
  const halfX = 62 + Math.max(0, t - 0.42) * 90;

  for (let py = 0; py < RW; py++) {
    for (let px = 0; px < RW; px++) {
      const x = px / SS, y = py / SS;
      if (!inCard(x, y, 6, 22)) continue;
      let col = mix(CARD_A, CARD_B, Math.max(0, Math.min(1, (y - 6) / (OUT - 12))));
      // floor window
      if (x > 14 && x < 114 && y > 28 && y < 100) {
        col = ((Math.floor(x / 10) + Math.floor(y / 10)) & 1) ? FLOOR : FLOOR2;
      }
      const dm = distRect(x, y, miner.x - miner.s / 2, miner.y - miner.s / 2, miner.s, miner.s, 3);
      const dc = distRect(x, y, cutter.x - cutter.s / 2, cutter.y - cutter.s / 2, cutter.s, cutter.s, 3);
      const dp = distRect(x, y, painter.x - painter.s / 2, painter.y - painter.s / 2, painter.s, painter.s, 3);
      const dh = distRect(x, y, hub.x - hub.s / 2, hub.y - hub.s / 2, hub.s, hub.s, 5);
      const dbelt = distRect(x, y, 22, beltY - 5, 80, 10, 4);
      if (dh < 0) col = mix(HUB_A, HUB_B, (x - 96) / 24);
      else if (dm < 0) col = MINER;
      else if (dc < 0) col = CUT;
      else if (dp < 0) col = PAINT;
      else if (dbelt < 0) col = BELT;
      if (dh < 1.2 && dh > -1) col = INK;
      if (dm < 1.1 && dm > -1) col = INK;
      if (dc < 1.1 && dc > -1) col = INK;
      if (dp < 1.1 && dp > -1) col = INK;

      // travelling circle (uncolored) before the cut
      if (!split) {
        const dsh = distCircle(x, y, circleX, beltY, 6.2);
        if (dsh < 0) col = CIR;
        if (dsh < 1.1 && dsh > -1.1) col = INK;
      } else {
        const left = distCircle(x, y, halfX, beltY - (painted ? 0 : 0), 5.4);
        // left half only: clip x < center
        const hx = painted ? 86 + (t - 0.7) * 70 : 62 + (t - 0.42) * 48;
        const hy = beltY;
        const inside = distCircle(x, y, hx, hy, 6.5);
        if (inside < 0 && x <= hx + 0.4) col = painted ? RED : CIR;
        if (Math.abs(inside) < 1.1 && x <= hx + 0.6) col = INK;
      }

      // cutter blade
      const blade = distSeg(x, y, cutter.x, cutter.y - 7, cutter.x, cutter.y + 7);
      if (blade < 0.9) col = WHITE;
      // paint drip
      const drip = distCircle(x, y, painter.x + 4, painter.y - 6, 2.2);
      if (drip < 0) col = RED;

      const o = (py * RW + px) * 4;
      rgba[o] = col[0]; rgba[o + 1] = col[1]; rgba[o + 2] = col[2]; rgba[o + 3] = 1;
    }
  }

  const idx = new Uint8Array(OUT * OUT);
  for (let y = 0; y < OUT; y++) {
    for (let x = 0; x < OUT; x++) {
      let r = 0, g = 0, b = 0, a = 0, n = SS * SS;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const o = (((y * SS + sy) * RW) + (x * SS + sx)) * 4;
          r += rgba[o]; g += rgba[o + 1]; b += rgba[o + 2]; a += rgba[o + 3];
        }
      }
      if (a / n < 0.5) { idx[y * OUT + x] = 0; continue; }
      idx[y * OUT + x] = nearest(pal, r / n, g / n, b / n);
    }
  }
  return idx;
}

export function shapezIcon() {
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
    minCodeSize: 6, frames, delayCs: 9, transparentIndex: 0
  };
}

import { deflateSync } from 'node:zlib';

const GLYPHS = {
  A: [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  B: [0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110],
  C: [0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110],
  D: [0b11110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b11110],
  E: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  G: [0b01110, 0b10001, 0b10000, 0b10111, 0b10001, 0b10001, 0b01110],
  H: [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  I: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b11111],
  L: [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  N: [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
  O: [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  R: [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  S: [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  U: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  V: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b00100],
  ' ': [0, 0, 0, 0, 0, 0, 0],
  '/': [0b00001, 0b00010, 0b00100, 0b00100, 0b01000, 0b01000, 0b10000],
  0: [0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110],
  1: [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  2: [0b01110, 0b10001, 0b00001, 0b00110, 0b01000, 0b10000, 0b11111],
  4: [0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010],
  7: [0b11111, 0b00001, 0b00010, 0b00100, 0b00100, 0b01000, 0b01000],
  8: [0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110],
};
