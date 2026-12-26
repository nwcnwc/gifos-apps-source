// Star Battle icon + cover.
// Icon: a yellow chick-saucer firing a blue shot that hits a red one — the
// loop is the shot, not a wiggle. Cover composites the real vendor sprites
// mid-wave with extra ships, so the card looks like the game.
// Pure Node — deterministic so builds reproduce.
import { deflateSync, inflateSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;
const here = dirname(fileURLToPath(import.meta.url));

const CARD_A = [14, 16, 24];
const CARD_B = [6, 8, 14];
const YEL = [242, 196, 58];
const YEL_D = [196, 140, 28];
const RED = [196, 64, 48];
const RED_D = [140, 36, 28];
const DOME = [210, 226, 236];
const GOLD = [255, 220, 90];
const WHITE = [246, 248, 252];
const INK = [28, 22, 18];
const ORANGE = [236, 140, 48];
const BLUE = [80, 150, 255];
const BLUE_L = [180, 214, 255];
const CYAN = [72, 196, 210];
const GREEN = [72, 176, 96];
const ROCK = [168, 112, 64];
const FLASH = [255, 240, 180];

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD_A, CARD_B, YEL, YEL_D, RED, RED_D, DOME, GOLD, WHITE, INK, ORANGE, BLUE, BLUE_L, CYAN, GREEN, ROCK, FLASH]) {
    for (let s = 0; s <= 3; s++) pal.push(mix(b, [255, 255, 255], s * 0.12).map(Math.round));
    pal.push(mix(b, [0, 0, 0], 0.4).map(Math.round));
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

function blitChick(col, x, y, cx, cy, body, dark, scale, hit) {
  const dx = x - cx, dy = y - cy;
  const rx = 18 * scale, ry = 8 * scale;
  const hull = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
  let drew = false;
  if (hull < 1 && dy > -ry * 0.35) {
    col = mix(dark, body, 0.4 + (dx + rx) / (rx * 3));
    const footL = Math.hypot(dx + rx * 0.55, dy - ry * 0.45);
    const footR = Math.hypot(dx - rx * 0.55, dy - ry * 0.45);
    if (footL < 2.4 * scale || footR < 2.4 * scale) col = ORANGE;
    drew = true;
  }
  const drx = 8.5 * scale, dry = 7 * scale;
  const dome = (dx * dx) / (drx * drx) + ((dy + 3.2 * scale) * (dy + 3.2 * scale)) / (dry * dry);
  if (dome < 1 && dy < 2.5 * scale) { col = mix(col, DOME, 0.92); drew = true; }
  const hx = cx, hy = cy - 1.2 * scale;
  const hd = Math.hypot(x - hx, y - hy);
  if (hd < 6.2 * scale) {
    col = mix(dark, body, 0.55 + (x - (hx - 6 * scale)) / (18 * scale));
    drew = true;
  }
  const eyeL = Math.hypot(x - (hx - 2.1 * scale), y - (hy - 0.6 * scale));
  const eyeR = Math.hypot(x - (hx + 2.1 * scale), y - (hy - 0.6 * scale));
  if (eyeL < 1.15 * scale || eyeR < 1.15 * scale) col = INK;
  if (hit && drew) col = mix(col, FLASH, 0.65);
  return col;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const t = f / FRAMES;
  const bob = Math.sin(t * Math.PI * 2) * 2.0;
  const shotT = (f % FRAMES) / (FRAMES - 1);
  const shotX = 48 + shotT * 46;
  const hit = f >= 9;

  const stars = [];
  for (let i = 0; i < 28; i++) {
    const sx = 12 + ((i * 47) % 104);
    const sy = 14 + ((i * 73) % 100);
    stars.push({ x: sx, y: sy, r: 0.6 + (i % 3) * 0.35 });
  }

  const meX = 36, meY = 74 + bob;
  const palX = 30, palY = 40 + bob * 0.5;
  const foeX = 96, foeY = 50 - bob * 0.7;

  for (let py = 0; py < RW; py++) {
    for (let px = 0; px < RW; px++) {
      const x = px / SS, y = py / SS;
      if (!inCard(x, y, 6, 20)) continue;
      let col = mix(CARD_A, CARD_B, Math.max(0, Math.min(1, (y - 6) / (OUT - 12))));
      for (const s of stars) {
        const dd = Math.hypot(x - s.x, y - s.y);
        if (dd < s.r + 0.4) col = mix(col, WHITE, Math.max(0, 1 - dd / (s.r + 0.4)) * 0.8);
      }
      col = blitChick(col, x, y, palX, palY, CYAN, mix(CYAN, [0, 0, 0], 0.3), 0.72, false);
      col = blitChick(col, x, y, foeX, foeY, RED, RED_D, 0.95, hit);
      col = blitChick(col, x, y, meX, meY, YEL, YEL_D, 1.05, false);

      // muzzle flash on the first frames
      if (f <= 2) {
        const mx = meX + 19, my = meY - 0.5;
        const md = Math.hypot(x - mx, y - my);
        if (md < 4.2 - f * 0.6) col = mix(col, BLUE_L, 0.95);
      }
      // blue plasma shot traveling toward the red ship — must read at 64px
      if (!hit) {
        const sdx = x - shotX, sdy = y - (meY - 1);
        const shot = (sdx * sdx) / (9 * 9) + (sdy * sdy) / (3.2 * 3.2);
        if (shot < 1 && sdx > -3) col = mix(BLUE, BLUE_L, 0.35 + (sdx + 9) / 18);
      } else {
        const boom = Math.hypot(x - foeX, y - foeY);
        const r0 = 5 + (f - 9) * 2.2, r1 = r0 + 3.5;
        if (boom < r1 && boom > r0) col = mix(col, FLASH, 0.8);
      }

      const o = (py * RW + px) * 4;
      rgba[o] = col[0]; rgba[o + 1] = col[1]; rgba[o + 2] = col[2]; rgba[o + 3] = 1;
    }
  }

  const idx = new Uint8Array(OUT * OUT);
  for (let y = 0; y < OUT; y++) {
    for (let x = 0; x < OUT; x++) {
      let r = 0, g = 0, b = 0, a = 0, n = SS * SS;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx2 = 0; sx2 < SS; sx2++) {
          const o = (((y * SS + sy) * RW) + (x * SS + sx2)) * 4;
          r += rgba[o]; g += rgba[o + 1]; b += rgba[o + 2]; a += rgba[o + 3];
        }
      }
      if (a / n < 0.5) { idx[y * OUT + x] = 0; continue; }
      idx[y * OUT + x] = nearest(pal, r / n, g / n, b / n);
    }
  }
  return idx;
}

export function starBattleIcon() {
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
    minCodeSize: 6, frames, delayCs: 8, transparentIndex: 0
  };
}

const GLYPHS = {
  A: [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  E: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  H: [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  I: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b11111],
  L: [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  P: [0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000],
  S: [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  U: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  Y: [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
  '0': [0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110],
  '1': [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  '2': [0b01110, 0b10001, 0b00001, 0b00110, 0b01000, 0b10000, 0b11111],
  '3': [0b11110, 0b00001, 0b00001, 0b01110, 0b00001, 0b00001, 0b11110],
  '4': [0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010],
  '5': [0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110],
  '6': [0b01110, 0b10000, 0b11110, 0b10001, 0b10001, 0b10001, 0b01110],
  '7': [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000],
  '8': [0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110],
  '9': [0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00001, 0b01110],
  ' ': [0, 0, 0, 0, 0, 0, 0],
};
