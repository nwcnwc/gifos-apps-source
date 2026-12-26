// Procedural icon for Tower Defense: a blue rounded card holding a tiny
// grid, a green cannon, red blobs walking the path, a shot across the frames.
// Super-sample → box-downsample → small palette; deterministic so GIF builds
// reproduce.
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;

const CARD_A = [232, 244, 252];
const CARD_B = [196, 224, 240];
const INK = [11, 42, 68];
const GRID = [180, 210, 226];
const PATH = [255, 255, 255];
const BLOCK = [255, 204, 204];
const GREEN = [51, 153, 51];
const GREEN_D = [0, 102, 0];
const BLUE = [26, 116, 186];
const BLUE_L = [51, 102, 255];
const RED = [196, 48, 48];
const GOLD = [187, 141, 32];
const WALL = [120, 120, 120];

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD_A, CARD_B, INK, GRID, PATH, BLOCK, GREEN, GREEN_D, BLUE, BLUE_L, RED, GOLD, WALL]) {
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
function inCard(x, y, m, r) {
  const lo = m, hi = OUT - m;
  if (x < lo || x > hi || y < lo || y > hi) return false;
  const cx = Math.min(Math.max(x, lo + r), hi - r), cy = Math.min(Math.max(y, lo + r), hi - r);
  if (x >= lo + r && x <= hi - r) return true;
  if (y >= lo + r && y <= hi - r) return true;
  const dx = x - cx, dy = y - cy; return dx * dx + dy * dy <= r * r;
}
function inCircle(x, y, cx, cy, r) {
  const dx = x - cx, dy = y - cy; return dx * dx + dy * dy <= r * r;
}

// Path cells on an 8×8 of the inner grid (icon space).
const PATH_CELLS = [
  [0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [2, 3], [3, 3], [4, 3],
  [4, 4], [4, 5], [5, 5], [6, 5], [6, 6], [6, 7], [7, 7],
];
const TOWERS = [
  { c: 1, r: 2, kind: 'cannon' },
  { c: 3, r: 4, kind: 'lmg' },
  { c: 5, r: 3, kind: 'cannon' },
  { c: 3, r: 1, kind: 'wall' },
];

function cellBox(c, r, ox, oy, gs) {
  return { x: ox + c * gs, y: oy + r * gs, gs };
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const t = f / (FRAMES - 1);
  const m = 6, rad = 18;
  const ox = 22, oy = 22, gs = 10.5, n = 8;

  const pathSet = new Set(PATH_CELLS.map(([c, r]) => c + ',' + r));
  const along = PATH_CELLS.length - 1;
  const monsters = [
    { u: (t * 0.85) % 1 },
    { u: (t * 0.85 + 0.33) % 1 },
    { u: (t * 0.85 + 0.66) % 1 },
  ];

  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = px / SS, y = py / SS;
    let col = null, a = 0;
    if (inCard(x, y, m, rad)) {
      a = 1;
      col = mix(CARD_A, CARD_B, Math.max(0, Math.min(1, (y - 8) / 90)));
      const cx = Math.floor((x - ox) / gs), cy = Math.floor((y - oy) / gs);
      if (cx >= 0 && cy >= 0 && cx < n && cy < n) {
        const onPath = pathSet.has(cx + ',' + cy);
        col = onPath ? PATH : GRID;
        const lx = x - ox - cx * gs, ly = y - oy - cy * gs;
        if (lx < 0.6 || ly < 0.6) col = mix(col, INK, 0.08);
      }
      for (const T of TOWERS) {
        const b = cellBox(T.c, T.r, ox, oy, gs);
        const tx = b.x + gs / 2, ty = b.y + gs / 2;
        if (T.kind === 'wall') {
          if (x >= b.x + 1.5 && x <= b.x + gs - 1.5 && y >= b.y + 1.5 && y <= b.y + gs - 1.5) col = WALL;
        } else if (T.kind === 'cannon') {
          if (inCircle(x, y, tx, ty, gs * 0.38)) col = GREEN;
          if (inCircle(x, y, tx, ty, gs * 0.18)) col = GREEN_D;
        } else if (T.kind === 'lmg') {
          if (inCircle(x, y, tx, ty, gs * 0.28)) col = BLUE_L;
        }
      }
      for (const mo of monsters) {
        const idx = mo.u * along;
        const i0 = Math.floor(idx), i1 = Math.min(along, i0 + 1), u = idx - i0;
        const a0 = PATH_CELLS[i0], a1 = PATH_CELLS[i1];
        const mx = ox + (a0[0] + (a1[0] - a0[0]) * u + 0.5) * gs;
        const my = oy + (a0[1] + (a1[1] - a0[1]) * u + 0.5) * gs;
        if (inCircle(x, y, mx, my, 2.4)) col = RED;
      }
      // shot from first cannon toward the lead monster
      const lead = monsters[0];
      const idx = lead.u * along;
      const i0 = Math.floor(idx), i1 = Math.min(along, i0 + 1), u = idx - i0;
      const a0 = PATH_CELLS[i0], a1 = PATH_CELLS[i1];
      const mx = ox + (a0[0] + (a1[0] - a0[0]) * u + 0.5) * gs;
      const my = oy + (a0[1] + (a1[1] - a0[1]) * u + 0.5) * gs;
      const c0 = TOWERS[0];
      const sx0 = ox + (c0.c + 0.5) * gs, sy0 = oy + (c0.r + 0.5) * gs;
      const shotU = (t * 2) % 1;
      const qx = sx0 + (mx - sx0) * shotU, qy = sy0 + (my - sy0) * shotU;
      if (inCircle(x, y, qx, qy, 1.3)) col = GOLD;
    }
    const o = (py * RW + px) * 4;
    if (a) { rgba[o] = col[0]; rgba[o + 1] = col[1]; rgba[o + 2] = col[2]; rgba[o + 3] = 1; }
  }

  const idx = new Uint8Array(OUT * OUT);
  for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
    let r = 0, g = 0, b = 0, aa = 0, n2 = SS * SS;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const o = (((y * SS + sy) * RW) + (x * SS + sx)) * 4;
      r += rgba[o]; g += rgba[o + 1]; b += rgba[o + 2]; aa += rgba[o + 3];
    }
    if (aa / n2 < 0.5) { idx[y * OUT + x] = 0; continue; }
    idx[y * OUT + x] = nearest(pal, r / n2, g / n2, b / n2);
  }
  return idx;
}

export function towerDefenseIcon() {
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

import { deflateSync } from 'node:zlib';

const GLYPHS = {
  'A': [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  'C': [0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110],
  'G': [0b01110, 0b10001, 0b10000, 0b10111, 0b10001, 0b10001, 0b01110],
  'K': [0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001],
  'Q': [0b01110, 0b10001, 0b10001, 0b10001, 0b10101, 0b10010, 0b01101],
  'V': [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b00100],
  'D': [0b11110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b11110],
  'E': [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  'F': [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000],
  'H': [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  'I': [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b11111],
  'L': [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  'M': [0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001],
  'N': [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
  'O': [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  'P': [0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000],
  'R': [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  'S': [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  'T': [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  'U': [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  'W': [0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b10101, 0b01010],
  'Y': [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
  ' ': [0, 0, 0, 0, 0, 0, 0],
};
