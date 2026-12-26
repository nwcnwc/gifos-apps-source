// Procedural Pong icon: a dark rounded card holding a CRT-green court, two
// paddles and a ball that rallies across the frames. Pure Node, super-sample
// → box-downsample → small palette; deterministic so builds reproduce.
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 16;

const CARD = [10, 16, 12];
const CARD_D = [6, 10, 8];
const PHOS = [90, 220, 110];
const PHOS_D = [36, 110, 52];
const WHITE = [236, 255, 236];

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function clamp(n, a, b) { return n < a ? a : n > b ? b : n; }
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const b of [CARD, CARD_D, PHOS, PHOS_D, WHITE]) {
    for (let s = 0; s <= 4; s++) pal.push(mix(b, [255, 255, 255], s * 0.1).map(Math.round));
    pal.push(mix(b, [0, 0, 0], 0.4).map(Math.round));
  }
  return pal;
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
function inRoundRect(x, y, x0, y0, w, h, r) {
  if (x < x0 || y < y0 || x > x0 + w || y > y0 + h) return false;
  const cx = Math.min(Math.max(x, x0 + r), x0 + w - r);
  const cy = Math.min(Math.max(y, y0 + r), y0 + h - r);
  if (x >= x0 + r && x <= x0 + w - r) return true;
  if (y >= y0 + r && y <= y0 + h - r) return true;
  const dx = x - cx, dy = y - cy; return dx * dx + dy * dy <= r * r;
}

function frameIndices(pal, f) {
  const rgba = new Float32Array(RW * RW * 4);
  const t = f / FRAMES;
  const court = { x: 16, y: 20, w: 96, h: 88 };
  // Half the loop is a rally to the right paddle, half back. The last frame
  // of each half is the bounce: ball overlapping the paddle plus a bloom.
  const goingRight = t < 0.5;
  const u = goingRight ? t * 2 : (1 - (t - 0.5) * 2);
  const padW = 8, padH = 30, ballR = 5.2;
  const leftX = court.x + 5;
  const rightX = court.x + court.w - 5 - padW;
  const x0 = leftX + padW + ballR;
  const x1 = rightX - ballR;
  const bx = x0 + u * (x1 - x0);
  const by = court.y + 30 + Math.sin(t * Math.PI * 2) * 22;
  const impact = (f === 0 || f === FRAMES / 2 || f === FRAMES / 2 - 1 || f === FRAMES - 1);
  const ly = clamp(by - padH / 2, court.y + 6, court.y + court.h - 6 - padH);
  const ry = clamp((court.y + court.h - 6 - padH) - (ly - (court.y + 6)), court.y + 6, court.y + court.h - 6 - padH);
  const bloom = impact ? 4.5 : 0;
  for (let py = 0; py < RW; py++) for (let px = 0; px < RW; px++) {
    const x = (px + 0.5) / SS, y = (py + 0.5) / SS;
    const o = (py * RW + px) * 4;
    if (!inCard(x, y, 6, 18)) continue;
    let col = mix(CARD, CARD_D, y / OUT);
    if (inRoundRect(x, y, court.x, court.y, court.w, court.h, 3)) {
      col = mix(CARD, PHOS_D, 0.18);
      if (y < court.y + 5 || y > court.y + court.h - 5) col = PHOS;
      const cx = court.x + court.w / 2;
      if (Math.abs(x - cx) < 1.4) {
        const dash = Math.floor((y - court.y) / 6);
        if (dash % 2 === 0) col = PHOS_D;
      }
      if (x >= leftX && x < leftX + padW && y >= ly && y < ly + padH) col = WHITE;
      if (x >= rightX && x < rightX + padW && y >= ry && y < ry + padH) col = WHITE;
      const dx = x - bx, dy = y - by;
      if (dx * dx + dy * dy <= (ballR + bloom) * (ballR + bloom)) {
        col = bloom && (dx * dx + dy * dy > ballR * ballR) ? mix(WHITE, PHOS, 0.35) : WHITE;
      }
    }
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

export function pongIcon() {
  const pal = buildPalette();
  const frames = [];
  for (let f = 0; f < FRAMES; f++) frames.push(frameIndices(pal, f));
  const CT = 64;
  const flat = new Array(CT * 3).fill(0);
  for (let i = 0; i < pal.length && i < CT; i++) {
    flat[i * 3] = pal[i][0] | 0; flat[i * 3 + 1] = pal[i][1] | 0; flat[i * 3 + 2] = pal[i][2] | 0;
  }
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 6, frames, delayCs: 7, transparentIndex: 0 };
}

// Store cover: a 1200×720 court, scores, two paddles and a ball. No canvas,
// no sharp — zlib is built into Node. Deterministic, so builds reproduce.
import { deflateSync } from 'node:zlib';

const DIGITS = [
  [1, 1, 1, 0, 1, 1, 1],
  [0, 0, 1, 0, 0, 1, 0],
  [1, 0, 1, 1, 1, 0, 1],
  [1, 0, 1, 1, 0, 1, 1],
  [0, 1, 1, 1, 0, 1, 0],
  [1, 1, 0, 1, 0, 1, 1],
  [1, 1, 0, 1, 1, 1, 1],
  [1, 0, 1, 0, 0, 1, 0],
  [1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 0, 1, 0],
];
