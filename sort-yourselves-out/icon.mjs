// The icon: a ladder on a green wall with a mouse, a cat and a whale on its rungs. They sit in the wrong order, then
// climb to the right one: the mouse at the bottom, the whale at the top. Drawn in code; the same every time.
import { deflateSync } from 'node:zlib';

const OUT = 128, SS = 3, FRAMES = 18;
const WALL = [15, 61, 58], WALL_D = [9, 42, 40], WOOD = [233, 189, 124], WOOD_D = [185, 133, 67], INK = [23, 48, 45];
const BODY = [[255, 243, 214], [255, 107, 61], [120, 196, 232]];      // mouse, cat, whale
const RUNG_Y = [112, 83, 46];                                         // bottom, middle, top: where the feet stand
const START = [2, 0, 1];                                              // where each one sits at first (rung number)

function ease(t) { return t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t); }
// their rungs at time t (0..1): hold, tag 0 comes down, tags 1 and 2 go up, hold
function footY(i, t) {
  const from = RUNG_Y[START[i]], to = RUNG_Y[i];
  const a = i === 0 ? 0.15 : i === 1 ? 0.35 : 0.3, b = a + 0.3;
  return from + (to - from) * ease((t - a) / (b - a));
}
function footX(i, t) {                                                 // they swing out a little while it moves
  const a = i === 0 ? 0.15 : i === 1 ? 0.35 : 0.3, u = (t - a) / 0.3;
  return u > 0 && u < 1 ? Math.sin(u * Math.PI) * (i === 0 ? -6 : 6) : 0;
}
function rrect(x, y, cx, cy, w, h, r) {
  const dx = Math.abs(x - cx) - (w / 2 - r), dy = Math.abs(y - cy) - (h / 2 - r);
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;      // < 0 inside
}
const ell = (x, y, cx, cy, rx, ry) => (Math.hypot((x - cx) / rx, (y - cy) / ry) - 1) * Math.min(rx, ry);
function seg(x, y, ax, ay, bx, by, r) {
  const u = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
  return Math.hypot(x - ax - u * (bx - ax), y - ay - u * (by - ay)) - r;
}
function tri(x, y, p) {                                               // three corners, clockwise on the screen
  let d = -1e9;
  for (let i = 0; i < 3; i++) { const [ax, ay] = p[i], [bx, by] = p[(i + 1) % 3], l = Math.hypot(bx - ax, by - ay); d = Math.max(d, ((x - ax) * (by - ay) - (y - ay) * (bx - ax)) / l); }
  return d;
}
// the three shapes; (0, 0) is the middle of the feet, y goes down. Below 0 is inside.
const SHAPE = [
  (x, y) => Math.min(ell(x, y, 0, -8, 12, 8), ell(x, y, 10, -8, 7, 5.5), ell(x, y, 5, -16, 5, 5), seg(x, y, -10, -5, -20, -3, 1.6), seg(x, y, -20, -3, -25, -9, 1.6)),
  (x, y) => Math.min(ell(x, y, -3, -10, 14, 10), ell(x, y, 12, -16, 8.5, 7.5), tri(x, y, [[5, -18], [6.5, -28], [12, -22]]), tri(x, y, [[12, -22], [18, -28], [20, -17]]), seg(x, y, -15, -8, -24, -16, 2.6), seg(x, y, -24, -16, -22, -24, 2.6)),
  (x, y) => Math.min(Math.max(ell(x, y, 8, -13, 31, 17), y), ell(x, y, 6, -12, 32, 13), seg(x, y, -20, -10, -33, -22, 4.5), ell(x, y, -39, -26, 8, 4.5), ell(x, y, -31, -31, 4.5, 8))
];
const EYE = [[12, -9.5, 1.7], [15, -17, 1.8], [25, -15, 2.6]];
function colorAt(x, y, t) {
  if (rrect(x, y, 64, 64, 120, 120, 24) > 0) return null;
  let col = ((Math.round(x) % 14 === 4) && (Math.round(y) % 14 === 4)) ? WALL_D : WALL;
  for (const ry of RUNG_Y) if (Math.abs(y - ry - 3) < 3.4 && x > 16 && x < 112) col = WOOD_D;
  for (const rx of [16, 112]) { const d = rrect(x, y, rx, 64, 10, 112, 5); if (d < 0) col = d > -1.6 ? WOOD_D : WOOD; }
  for (const i of [2, 1, 0]) {
    const cx = 64 + footX(i, t), cy = footY(i, t), d = SHAPE[i](x - cx, y - cy);
    if (d < 2) {
      col = d > 0 ? INK : BODY[i];
      const [ex, ey, er] = EYE[i]; if (d <= 0 && Math.hypot(x - cx - ex, y - cy - ey) < er) col = INK;
      if (i === 2 && d <= -1 && Math.abs(y - cy + 7 - (x - cx - 38) * -0.12) < 1 && x - cx > 14) col = INK;      // the whale's mouth
    }
    if (i === 2 && t >= 0.75) {                                       // it has arrived: a spout
      const k = Math.min(1, (t - 0.75) / 0.12), h = 5 * k;
      if (seg(x, y, cx + 8, cy - 34, cx + 8, cy - 34 - h, 1.4) < 0) col = [255, 255, 255];
    }
  }
  return col;
}
function palette() {
  const pal = [[0, 0, 0]], base = [WALL, WALL_D, WOOD, WOOD_D, INK].concat(BODY, [[255, 255, 255]]);
  for (const a of base) pal.push(a);
  for (let i = 0; i < base.length; i++) for (let j = i + 1; j < base.length; j++) {
    if (pal.length >= 64) break;
    pal.push(base[i].map((v, k) => Math.round((v + base[j][k]) / 2)));
  }
  while (pal.length < 64) pal.push([0, 0, 0]);
  return pal.slice(0, 64);
}
function nearest(pal, used, r, g, b) {
  let bi = 1, bd = 1e12;
  for (let i = 1; i < used; i++) { const p = pal[i], d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2; if (d < bd) { bd = d; bi = i; } }
  return bi;
}
function render(size, t) {                                            // RGBA floats, supersampled
  const px = new Float32Array(size * size * 4), k = OUT / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const c = colorAt((x + (sx + 0.5) / SS) * k, (y + (sy + 0.5) / SS) * k, t);
      if (c) { r += c[0]; g += c[1]; b += c[2]; a++; }
    }
    const o = (y * size + x) * 4, n = SS * SS;
    if (a) { px[o] = r / a; px[o + 1] = g / a; px[o + 2] = b / a; }
    px[o + 3] = a / n;
  }
  return px;
}
export function ladderIcon() {
  const pal = palette(), used = 46, frames = [];
  for (let f = 0; f < FRAMES; f++) {
    const px = render(OUT, f / (FRAMES - 1)), idx = new Uint8Array(OUT * OUT);
    for (let i = 0; i < OUT * OUT; i++) idx[i] = px[i * 4 + 3] < 0.5 ? 0 : nearest(pal, used, px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
    frames.push(idx);
  }
  const flat = [];
  for (const p of pal) flat.push(p[0], p[1], p[2]);
  return { width: OUT, height: OUT, palette: flat, numColors: 64, minCodeSize: 6, frames, delayCs: 14, transparentIndex: 0 };
}

// One frame as a PNG (for a look at the icon outside the app):  node -e "import('./icon.mjs').then(m => ...)"
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type), data]);
  let c = ~0; for (let i = 0; i < td.length; i++) { c ^= td[i]; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
  const crc = Buffer.alloc(4); crc.writeUInt32BE(~c >>> 0, 0);
  return Buffer.concat([len, td, crc]);
}
export function iconPng(size, t) {
  const px = render(size, t == null ? 1 : t), raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const o = (y * size + x) * 4, q = y * (size * 4 + 1) + 1 + x * 4;
    raw[q] = px[o]; raw[q + 1] = px[o + 1]; raw[q + 2] = px[o + 2]; raw[q + 3] = Math.round(px[o + 3] * 255);
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
