// Procedural Thumb Sprint icon: a sticker sprints across a dark track and
// breaks the finish tape. Demonstrates the game, not a wiggle.
// Super-sample → box-downsample. Deterministic.
import { deflateSync } from 'node:zlib';

const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 14;

const CARD = [10, 10, 15];
const CARD_D = [16, 16, 24];
const TRACK = [20, 20, 30];
const LINE = [42, 42, 56];
const INK = [40, 12, 10];
const RED = [255, 92, 74];
const RED_H = [255, 176, 164];
const MINT = [74, 222, 128];
const BLUE = [96, 165, 250];
const TAPE = [255, 224, 102];
const WHITE = [244, 241, 234];
const POST = [58, 50, 40];

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function inCard(x, y, m, r) {
  const lo = m, hi = OUT - m;
  if (x < lo || x > hi || y < lo || y > hi) return false;
  const cx = Math.min(Math.max(x, lo + r), hi - r), cy = Math.min(Math.max(y, lo + r), hi - r);
  if (x >= lo + r && x <= hi - r) return true;
  if (y >= lo + r && y <= hi - r) return true;
  const dx = x - cx, dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}
function inRoundRect(x, y, x0, y0, w, h, r) {
  if (x < x0 || y < y0 || x > x0 + w || y > y0 + h) return false;
  const cx = Math.min(Math.max(x, x0 + r), x0 + w - r);
  const cy = Math.min(Math.max(y, y0 + r), y0 + h - r);
  if (x >= x0 + r && x <= x0 + w - r) return true;
  if (y >= y0 + r && y <= y0 + h - r) return true;
  const dx = x - cx, dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}
function distSeg(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (!l2) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD, CARD_D, TRACK, LINE, INK, RED, RED_H, MINT, BLUE, TAPE, WHITE, POST]) {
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

function stickerAt(x, y, cx, cy, size, phase, body, hi) {
  const run = Math.sin(phase * Math.PI * 2);
  const leg = run * size * 0.22;
  const hx = cx, hy = cy - size * 0.42;
  const dHead = Math.hypot(x - hx, y - hy);
  if (dHead <= size * 0.32) {
    if (dHead > size * 0.26) return INK;
    const u = (x - (hx - size * 0.2)) / (size * 0.5);
    const c = mix(hi, body, Math.max(0, Math.min(1, u)));
    const e1 = Math.hypot(x - (hx - size * 0.1), y - (hy - size * 0.04));
    const e2 = Math.hypot(x - (hx + size * 0.1), y - (hy - size * 0.04));
    if (e1 < size * 0.055 || e2 < size * 0.055) return INK;
    if (e1 < size * 0.09 || e2 < size * 0.09) return WHITE;
    return c;
  }
  if (inRoundRect(x, y, cx - size * 0.28, cy - size * 0.18, size * 0.56, size * 0.48, size * 0.2)) {
    if (inRoundRect(x, y, cx - size * 0.22, cy - size * 0.12, size * 0.44, size * 0.36, size * 0.16)) {
      const u = (x - (cx - size * 0.22)) / (size * 0.5);
      return mix(hi, body, Math.max(0, Math.min(1, u)));
    }
    return INK;
  }
  const l1 = distSeg(x, y, cx - size * 0.1, cy + size * 0.22, cx - size * 0.18 - leg, cy + size * 0.52);
  const l2 = distSeg(x, y, cx + size * 0.1, cy + size * 0.22, cx + size * 0.18 + leg, cy + size * 0.52);
  if (l1 < size * 0.07 || l2 < size * 0.07) return INK;
  return null;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const m = 7, rad = 20;
  const t = f / (FRAMES - 1);
  const runX = 22 + t * 82;
  const chaseX = 18 + t * 70;
  const phase = t * 6.5;
  const tapeX = 104;
  const broken = t > 0.78;
  const trackTop = 30, trackBot = 114;

  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = px / SS, y = py / SS;
    let col = null, a = 0;
    if (inCard(x, y, m, rad)) {
      a = 1;
      col = mix(CARD, CARD_D, Math.max(0, Math.min(1, (y - m) / (OUT - 2 * m))));
      if (y > trackTop && y < trackBot && x > 14 && x < 114) {
        col = (y > 72) ? mix(TRACK, [24, 24, 36], 0.4) : TRACK.slice();
        if (Math.abs(y - 73) < 1.0) col = LINE;
        if (x < 20) col = mix(TRACK, WHITE, 0.14);
      }
      if (x > tapeX - 3.4 && x < tapeX + 3.4 && ((y > trackTop + 2 && y < trackTop + 12) || (y > trackBot - 12 && y < trackBot - 2))) col = POST;
      if (!broken && Math.abs(x - tapeX) < 1.8 && y > trackTop + 12 && y < trackBot - 12 && ((y | 0) % 7 < 4)) col = TAPE;
      if (broken && Math.abs(x - tapeX) < 8 && y > trackTop + 12 && y < trackBot - 12) {
        const flutter = Math.sin(y * 0.35 + f) * 4;
        if (Math.abs(x - (tapeX + flutter)) < 1.3 && (y | 0) % 6 < 3) col = mix(TAPE, WHITE, 0.35);
      }
      const back = stickerAt(x, y, chaseX, 96, 17, phase + 0.35, MINT, [180, 250, 200]);
      if (back) col = back;
      const st = stickerAt(x, y, runX, 50, 28, phase, RED, RED_H);
      if (st) col = st;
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

export function thumbSprintIcon() {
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
  A: [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  B: [0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110],
  C: [0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110],
  D: [0b11110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b11110],
  E: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  F: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000],
  G: [0b01110, 0b10001, 0b10000, 0b10111, 0b10001, 0b10001, 0b01110],
  H: [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  I: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b11111],
  L: [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  M: [0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001],
  N: [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
  O: [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  P: [0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000],
  R: [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  S: [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  T: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  U: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  Y: [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
  ' ': [0, 0, 0, 0, 0, 0, 0],
};
