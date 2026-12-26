// Floppy Bird icon + cover. Icon is a yellow bird tapping through a pipe
// (the loop has to read at 64px). Cover composites the real vendor sprites
// mid-flight, with a race score, so the card looks like the game.
import { deflateSync, inflateSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 8;
const here = dirname(fileURLToPath(import.meta.url));

const SKY_A = [110, 206, 214];
const SKY_B = [78, 192, 202];
const SKY_FILL = [78, 192, 202];
const LAND = [222, 216, 149];
const LAND_D = [180, 168, 96];
const GRASS = [116, 191, 46];
const PIPE = [115, 191, 46];
const PIPE_D = [73, 128, 22];
const PIPE_L = [174, 224, 90];
const BIRD = [250, 224, 72];
const BIRD_D = [220, 168, 32];
const BEAK = [232, 124, 36];
const WHITE = [250, 250, 246];
const INK = [36, 28, 20];
const RED = [228, 64, 48];
const CLOUD = [248, 252, 240];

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
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [SKY_A, SKY_B, SKY_FILL, LAND, LAND_D, GRASS, PIPE, PIPE_D, PIPE_L, BIRD, BIRD_D, BEAK, WHITE, INK, RED, CLOUD]) {
    for (let s = 0; s <= 3; s++) pal.push(mix(b, [255, 255, 255], s * 0.1).map(Math.round));
    pal.push(mix(b, [0, 0, 0], 0.28).map(Math.round));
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

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const t = f / FRAMES;
  const flap = (f % 2) === 0;
  const bob = Math.sin(t * Math.PI * 2) * 4;
  // Bird stays IN the gap, tapping, drifting a little through the pipe.
  const bx = 58 + Math.sin(t * Math.PI * 2) * 6;
  const by = 60 + bob;
  const m = 7, rad = 20;
  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = px / SS, y = py / SS;
    let col = null, a = 0;
    if (inCard(x, y, m, rad)) {
      a = 1;
      col = mix(SKY_A, SKY_B, Math.max(0, Math.min(1, (y - m) / (OUT - 2 * m))));
      // clouds
      const c1 = (x - 28) * (x - 28) / 140 + (y - 28) * (y - 28) / 40;
      const c2 = (x - 86) * (x - 86) / 90 + (y - 24) * (y - 24) / 28;
      if (c1 < 1 || c2 < 1) col = mix(col, CLOUD, 0.85);
      // hills
      if (y > 86 && y <= 100) {
        const hill = 92 + 4 * Math.sin(x * 0.35);
        if (y > hill) col = mix(GRASS, PIPE_D, (y - 86) / 20);
      }
      if (y > 100) col = mix(LAND, LAND_D, (y - 100) / 20);
      if (y > 100 && y < 104) col = GRASS;
      // ONE pipe, gap large enough that a 64px icon still reads the tap
      const px0 = 46, px1 = 92, gap0 = 42, gap1 = 80;
      if (x >= px0 && x <= px1 && (y < gap0 || y > gap1) && y < 102) {
        col = mix(PIPE_D, PIPE, (x - px0) / (px1 - px0));
        if (x > px0 + 4 && x < px0 + 12) col = PIPE_L;
      }
      if ((y > gap0 - 5 && y < gap0 + 1) || (y > gap1 - 1 && y < gap1 + 5)) {
        if (x > px0 - 6 && x < px1 + 6 && y < 102) col = mix(PIPE_D, PIPE, 0.45);
      }
      // bird body — large, in the gap
      const dx = x - bx, dy = y - by;
      const rx = 16, ry = 12;
      if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1) {
        col = mix(BIRD_D, BIRD, 0.45 + 0.4 * ((x - (bx - rx)) / (2 * rx)));
      }
      const wy = by + (flap ? -7 : 4);
      const wdx = x - (bx - 3), wdy = y - wy;
      const wrx = 11, wry = flap ? 5 : 7.5;
      if ((wdx * wdx) / (wrx * wrx) + (wdy * wdy) / (wry * wry) <= 1 && x < bx + 5) {
        col = mix(BIRD, WHITE, flap ? 0.18 : 0.05);
      }
      if (x > bx + 10 && x < bx + 22 && y > by - 4 && y < by + 6) {
        const kx = x - (bx + 10), ky = y - by;
        if (ky > -3 + kx * 0.15 && ky < 3.2 - kx * 0.12) col = BEAK;
      }
      const ex = bx + 6, ey = by - 2.5;
      if ((x - ex) * (x - ex) + (y - ey) * (y - ey) <= 4.2 * 4.2) col = WHITE;
      if ((x - (ex + 1.4)) * (x - (ex + 1.4)) + (y - ey) * (y - ey) <= 1.7 * 1.7) col = INK;
      if ((x - (bx - 8)) * (x - (bx - 8)) + (y - (by - 10)) * (y - (by - 10)) <= 3.6 * 3.6) col = RED;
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

export function floppyBirdIcon() {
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
  'A': [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  'E': [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  'M': [0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001],
  'O': [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  'S': [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  'U': [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  'Y': [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
  ' ': [0, 0, 0, 0, 0, 0, 0],
};
