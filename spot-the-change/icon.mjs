// The icon, drawn in code: a person in a video tile; the eyes of the watcher close; a hat has appeared and a
// lens finds it. Pure Node, drawn three times too large and averaged down. The same picture every run.
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 14;
const NIGHT = [23, 18, 58], WALL = [44, 37, 112], CREAM = [255, 246, 224], SKIN = [255, 217, 168], MINT = [88, 224, 180],
  GOLD = [255, 184, 31], CORAL = [255, 107, 94], HAIR = [23, 18, 58];
const BASE = [NIGHT, WALL, CREAM, SKIN, MINT, GOLD, CORAL];

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function buildPalette() {
  const pal = [[0, 0, 0]];
  for (const c of BASE) pal.push(c);
  for (let i = 0; i < BASE.length; i++) for (let j = i + 1; j < BASE.length; j++) for (const t of [0.33, 0.66]) pal.push(mix(BASE[i], BASE[j], t).map(Math.round));
  return pal.slice(0, 64);
}
function nearest(pal, r, g, b) {
  let bi = 1, bd = 1e9;
  for (let i = 1; i < pal.length; i++) { const p = pal[i], d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2; if (d < bd) { bd = d; bi = i; } }
  return bi;
}
function inRound(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r), cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}
// what colour is the picture at (x, y) in a 128 box, for frame f; null outside the card
function at(x, y, f) {
  if (!inRound(x, y, 6, 6, 122, 122, 22)) return null;
  const hat = f >= 7, closed = f === 5 || f === 6;
  let c = y > 96 ? mix(WALL, NIGHT, 0.5) : WALL;
  // shoulders and top
  const dx = x - 64;
  if (y > 78 && (dx * dx) / (40 * 40) + ((y - 122) ** 2) / (44 * 44) <= 1) c = MINT;
  if (y > 78 && y < 92 && Math.abs(dx) < (92 - y) * 0.8) c = CREAM;
  // neck and head
  if (Math.abs(dx) < 8 && y > 66 && y < 82) c = SKIN;
  const head = dx * dx + (y - 52) ** 2;
  if (head <= 22 * 22) c = SKIN;
  // hair
  if (head <= 24.5 * 24.5 && y < 52 - 6 - Math.abs(dx) * 0.12 && !(head <= 17 * 17 && y > 40)) c = HAIR;
  // face: eyes open or closed, a smile
  if (closed) { if (Math.abs(y - 53 - Math.abs(Math.abs(dx) - 9) * 0.25) < 1.4 && Math.abs(Math.abs(dx) - 9) < 5) c = HAIR; }
  else if ((Math.abs(dx) - 9) ** 2 + (y - 52) ** 2 <= 3.2 * 3.2) c = HAIR;
  if (Math.abs(Math.hypot(dx, y - 56) - 9) < 1.3 && y > 61 && Math.abs(dx) < 8) c = HAIR;
  // the change: a hat
  if (hat) {
    if (y < 36 && y > 14 && dx * dx / (22 * 22) + (y - 36) ** 2 / (22 * 22) <= 1) c = GOLD;
    if (inRound(x, y, 34, 33, 94, 41, 4)) c = CORAL;
  }
  // look away: the tile dims
  if (closed) c = mix(c, NIGHT, 0.45);
  // the lens that finds it
  if (f >= 8) {
    const r = 23 + Math.sin((f - 8) / 6 * Math.PI * 2) * 2, d = Math.hypot(x - 64, y - 33);
    if (Math.abs(d - r) < 3.2) c = CREAM;
    const hx = x - (64 + r * 0.72), hy = y - (33 + r * 0.72), along = (hx + hy) / 1.414, across = Math.abs(hx - hy) / 1.414;
    if (along > 0 && along < 20 && across < 3.4) c = CREAM;
  }
  // the viewfinder corners
  const m = 14, L = 16, w = 3.4;
  for (const [cx, cy, sx, sy] of [[m, m, 1, 1], [128 - m, m, -1, 1], [m, 128 - m, 1, -1], [128 - m, 128 - m, -1, -1]]) {
    const ux = (x - cx) * sx, uy = (y - cy) * sy;
    if ((ux >= 0 && ux <= L && uy >= 0 && uy <= w) || (uy >= 0 && uy <= L && ux >= 0 && ux <= w)) c = GOLD;
  }
  return c;
}
function frameIndices(pal, f) {
  const idx = new Uint8Array(OUT * OUT);
  for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const c = at(x + (sx + 0.5) / SS, y + (sy + 0.5) / SS, f);
      if (c) { r += c[0]; g += c[1]; b += c[2]; a++; }
    }
    idx[y * OUT + x] = a < (SS * SS) / 2 ? 0 : nearest(pal, r / a, g / a, b / a);
  }
  return idx;
}
export function spotIcon() {
  const pal = buildPalette(), frames = [];
  // the picture that stands still (a list, a first paint) is the first one: start where the lens has found the hat
  for (let f = 0; f < FRAMES; f++) frames.push(frameIndices(pal, (f + 9) % FRAMES));
  const CT = 64, flat = new Array(CT * 3).fill(0);
  for (let i = 0; i < pal.length && i < CT; i++) { flat[i * 3] = pal[i][0] | 0; flat[i * 3 + 1] = pal[i][1] | 0; flat[i * 3 + 2] = pal[i][2] | 0; }
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 6, frames, delayCs: 28, transparentIndex: 0 };
}
// frame f as RGB rows, for a look at the icon without a GIF viewer
export function iconRgb(f) {
  const pal = buildPalette(), idx = frameIndices(pal, f), out = Buffer.alloc(OUT * OUT * 3);
  for (let i = 0; i < idx.length; i++) { const p = pal[idx[i]]; out[i * 3] = p[0]; out[i * 3 + 1] = p[1]; out[i * 3 + 2] = p[2]; }
  return out;
}
