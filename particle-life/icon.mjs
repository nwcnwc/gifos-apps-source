// Procedural Particle Life icon: colourful specks that scatter, then cluster.
// Cover paints a real jar (atoms from the engine) — never an empty black field.
// Pure Node, super-sample → box-downsample → small palette; deterministic.
import { deflateSync } from 'node:zlib';

const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;
const WORLD_W = 800, WORLD_H = 800;

const CARD = [8, 10, 16];
const CARD_D = [4, 5, 10];
const INK = [232, 238, 244];
const CYAN = [46, 224, 234];
const GREEN = [58, 224, 106];
const RED = [255, 68, 85];
const ORANGE = [255, 176, 58];
const MAGENTA = [255, 90, 200];
const LAVENDER = [200, 168, 255];
const COLS = [GREEN, RED, ORANGE, CYAN, MAGENTA];

const CSS_RGB = {
  '#3ae06a': GREEN, '#ff4455': RED, '#ffb03a': ORANGE, '#2ee0ea': CYAN,
  '#ff5ac8': MAGENTA, '#c8a8ff': LAVENDER, '#3ad4b8': [58, 212, 184],
  green: GREEN, red: RED, orange: ORANGE, cyan: CYAN, magenta: MAGENTA,
  lavender: LAVENDER, teal: [58, 212, 184]
};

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
  for (const b of [CARD, CARD_D, INK, CYAN, ...COLS, LAVENDER]) {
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

function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// Four clumps + a small mixed cell. Each speck is born scattered and falls in.
const CLUMPS = [
  { x: 42, y: 46, c: 0, n: 20, spread: 11, worm: 18 },
  { x: 88, y: 40, c: 1, n: 18, spread: 10, worm: 16 },
  { x: 48, y: 88, c: 2, n: 16, spread: 9, worm: 14 },
  { x: 92, y: 86, c: 3, n: 18, spread: 10, worm: 16 },
  { x: 66, y: 64, c: 4, n: 12, spread: 7, worm: 8 },
];

function specks(f) {
  const rnd = mulberry(0x91a7e);
  const t = f / (FRAMES - 1);
  const collapse = t < 0.7 ? (t / 0.7) * (t / 0.7) : 1; // ease-in cluster
  const out = [];
  for (const cl of CLUMPS) {
    for (let i = 0; i < cl.n; i++) {
      const bornAng = rnd() * Math.PI * 2;
      const bornRad = 28 + rnd() * 36;
      const sx = 64 + Math.cos(bornAng) * bornRad;
      const sy = 64 + Math.sin(bornAng) * bornRad * 0.9;
      const worm = (i / cl.n - 0.5) * cl.worm;
      const orbit = t * (0.7 + rnd() * 0.6);
      const ang = rnd() * Math.PI * 2 + orbit;
      const rad = (rnd() ** 0.55) * cl.spread * (1.15 - 0.35 * collapse);
      const ex = cl.x + Math.cos(ang) * rad + Math.cos(ang * 0.4) * worm * 0.35;
      const ey = cl.y + Math.sin(ang) * rad * 0.82 + Math.sin(t * Math.PI * 2 + i) * 1.1;
      out.push({
        x: sx + (ex - sx) * collapse,
        y: sy + (ey - sy) * collapse,
        c: cl.c,
        r: 1.45 + rnd() * 1.15
      });
    }
  }
  return out;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const dots = specks(f);
  const m = 8, rad = 22;
  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = px / SS, y = py / SS;
    if (!inCard(x, y, m, rad)) continue;
    let col = mix(CARD, CARD_D, Math.max(0, Math.min(1, (y - m) / (OUT - 2 * m))));
    for (const d of dots) {
      const dx = x - d.x, dy = y - d.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < d.r) col = COLS[d.c];
      else if (dist < d.r + 1.4) col = mix(col, COLS[d.c], 1 - (dist - d.r) / 1.4);
    }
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

export function particleLifeIcon() {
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
  'A': [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  'E': [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  'H': [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  'I': [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b11111],
  'J': [0b00111, 0b00010, 0b00010, 0b00010, 0b00010, 0b10010, 0b01100],
  'K': [0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001],
  'L': [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  'N': [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
  'O': [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  'R': [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  'S': [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  'T': [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  'U': [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  'V': [0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b01010, 0b00100],
  'W': [0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b11011, 0b10001],
  'Y': [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
  ' ': [0, 0, 0, 0, 0, 0, 0],
  '.': [0, 0, 0, 0, 0, 0b00100, 0b00100],
  '·': [0, 0, 0, 0b00100, 0, 0, 0],
};
