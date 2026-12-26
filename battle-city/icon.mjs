// Procedural icon with our own tank, as game.js draws it + 1200×720 cover. Pure Node, deterministic.
import { deflateSync } from 'node:zlib';
import './game.js';

const ART = globalThis.BattleCity.art, rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 8;
const YA = rgb(ART.ink.a), YB = rgb(ART.ink.b), YC = rgb(ART.ink.c);
const GUN = rgb('#F2F4F7'), GLASS = rgb('#7FD6FF'), TR = [rgb('#2F343C'), rgb('#6B727D')];
const CARD = [16, 16, 16], BRICK = [156, 74, 0], BRICKD = [107, 8, 0], STEEL = [173, 173, 173];
const EAGLE = [99, 99, 99], GRASS = [140, 214, 0], WATER = [66, 66, 255];

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function inCard(x, y, m, r) {
  const lo = m, hi = OUT - m;
  if (x < lo || x > hi || y < lo || y > hi) return false;
  const cx = Math.min(Math.max(x, lo + r), hi - r), cy = Math.min(Math.max(y, lo + r), hi - r);
  if (x >= lo + r && x <= hi - r) return true;
  if (y >= lo + r && y <= hi - r) return true;
  const dx = x - cx, dy = y - cy; return dx * dx + dy * dy <= r * r;
}
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD, YA, YB, YC, BRICK, BRICKD, STEEL, EAGLE, GRASS, WATER, GUN, GLASS, ...TR, [255, 255, 255]]) {
    pal.push(b);
    pal.push(mix(b, [255, 255, 255], 0.2).map(Math.round));
    pal.push(mix(b, [0, 0, 0], 0.35).map(Math.round));
  }
  return pal;
}
function nearest(pal, r, g, b) {
  let bi = 1, bd = 1e9;
  for (let i = 1; i < pal.length; i++) {
    const p = pal[i], d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2;
    if (d < bd) { bd = d; bi = i; }
  }
  return bi;
}

function paintTank(put, cx, cy, s, tread) {
  // s = pixel size. Tank faces up, 16×16 at scale s, centred on (cx,cy).
  const x0 = Math.round(cx - 8 * s), y0 = Math.round(cy - 8 * s);
  const ink = { a: YA, b: YB, c: YC, g: GUN, o: GLASS, t: TR[tread], T: TR[1 - tread] };
  ART.own.forEach((row, y) => [...row].forEach((k, x) => { if (ink[k]) for (const c of [x, 15 - x]) for (let yy = 0; yy < s; yy++) for (let xx = 0; xx < s; xx++) put(x0 + c * s + xx, y0 + y * s + yy, ...ink[k]); }));
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const put = (x, y, r, g, b) => {
    if (x < 0 || y < 0 || x >= OUT || y >= OUT) return;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const o = (((y * SS + sy) * RW) + (x * SS + sx)) * 4;
      rgba[o] = r; rgba[o + 1] = g; rgba[o + 2] = b; rgba[o + 3] = 1;
    }
  };
  for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
    if (!inCard(x, y, 6, 18)) continue;
    put(x, y, CARD[0], CARD[1], CARD[2]);
    // brick floor
    if (y > 88 && ((x >> 3) + (y >> 3)) % 2 === 0) put(x, y, BRICKD[0], BRICKD[1], BRICKD[2]);
    else if (y > 88) put(x, y, BRICK[0], BRICK[1], BRICK[2]);
  }
  paintTank((x, y, r, g, b) => put(x, y, r, g, b), 64, 58, 4, f % 2);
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

export function battleCityIcon() {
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
  'B': [0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110],
  'C': [0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110],
  'E': [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  'I': [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b11111],
  'L': [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  'T': [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  'Y': [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
  ' ': [0, 0, 0, 0, 0, 0, 0],
};
