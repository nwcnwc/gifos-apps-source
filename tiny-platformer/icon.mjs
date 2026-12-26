// Procedural Tiny Platformer icon: a yellow square hops a brick, stomps a
// grey patrol, gold pulses. Pure Node, super-sample → downsample → palette.
import { deflateSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;

const CARD_A = [18, 12, 16];
const CARD_B = [10, 8, 12];
const YELLOW = [236, 208, 120];
const BRICK = [217, 91, 67];
const PINK = [192, 41, 66];
const PURPLE = [84, 36, 55];
const GREY = [83, 119, 122];
const GOLD = [255, 215, 0];
const INK = [236, 228, 200];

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
function inRect(x, y, x0, y0, w, h) {
  return x >= x0 && y >= y0 && x < x0 + w && y < y0 + h;
}
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD_A, CARD_B, YELLOW, BRICK, PINK, PURPLE, GREY, GOLD, INK]) {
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
  // Hop, stomp, hold. Reads as a jump at 64px Home Screen size.
  const hop = Math.sin(Math.min(1, t * 1.55) * Math.PI);
  const px = 24 + t * 62;
  const py = 82 - hop * 44;
  const mx = 88 + Math.sin(t * Math.PI) * 4;
  const my = 82;
  const dead = t > 0.58;
  const goldPulse = 0.75 + Math.sin(t * Math.PI * 2) * 0.25;
  const gx = 58, gy = 64;
  const SIZE = 20;

  for (let pyi = 0; pyi < RW; pyi++) {
    for (let pxi = 0; pxi < RW; pxi++) {
      const x = pxi / SS, y = pyi / SS;
      if (!inCard(x, y, 6, 20)) continue;
      let col = mix(CARD_A, CARD_B, Math.max(0, Math.min(1, (y - 6) / (OUT - 12))));
      if (y > 100 && y < 120) {
        const bx = Math.floor((x - 8) / 16);
        col = (bx + Math.floor(y / 10)) % 2 ? BRICK : mix(BRICK, PINK, 0.4);
      }
      if (inRect(x, y, 16, 92, 40, 10)) col = PURPLE;
      if (inRect(x, y, 68, 92, 44, 10)) col = PURPLE;
      const gs = 7 * goldPulse;
      if (!dead && inRect(x, y, gx - gs, gy - gs * 0.6, gs * 2, gs * 1.2)) col = GOLD;
      if (!dead && inRect(x, y, mx - SIZE / 2, my - SIZE / 2, SIZE, SIZE)) col = GREY;
      if (dead && inRect(x, y, mx - 12, my + 6, 24, 8)) col = mix(GREY, CARD_A, 0.35);
      if (inRect(x, y, px - SIZE / 2, py - SIZE / 2, SIZE, SIZE)) col = YELLOW;
      const o = (pyi * RW + pxi) * 4;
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

export function tinyPlatformerIcon() {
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
