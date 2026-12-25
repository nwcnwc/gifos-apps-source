// The icon, drawn in code: a chalkboard with one person who raises a hand, and a big tally beside them that is
// chalked mark by mark. Two shapes only, so it reads at 64 px. Drawn large and scaled down, so it stays smooth;
// the same picture every time.
const OUT = 128, SS = 3, FRAMES = 12;
const WOOD = [185, 131, 69], WOOD_D = [128, 86, 40], BOARD = [23, 57, 47], BOARD_L = [34, 78, 64];
const CHALK = [244, 239, 226], YES = [255, 216, 102], NO = [255, 159, 178];
const BASES = [WOOD, WOOD_D, BOARD, BOARD_L, CHALK, YES, NO];

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function palette() {
  const pal = [[0, 0, 0]];                       // 0 is see-through
  for (const c of BASES) for (const t of [0, 0.25, 0.5, 0.75]) pal.push(mix(c, BOARD, t).map(Math.round));
  for (const c of [WOOD, YES, CHALK]) pal.push(mix(c, [255, 255, 255], 0.3).map(Math.round));
  return pal;
}
function nearest(pal, c) {
  let best = 1, bd = 1e9;
  for (let i = 1; i < pal.length; i++) { const p = pal[i], d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2; if (d < bd) { bd = d; best = i; } }
  return best;
}
function inRound(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r), cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}
function seg(x, y, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy || 1e-6;
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / l2));
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
}
// One person at (cx, top), scale k: a round face over round shoulders. up: 0..1, how far the hand is raised.
function person(x, y, cx, top, k, col, up) {
  const u = (x - cx) / k, v = (y - top) / k;
  if (Math.hypot(u, v - 12) <= 11) return col;
  if (v >= 26 && v <= 48 && (u / 18) ** 2 + ((v - 48) / 22) ** 2 <= 1) return col;
  if (up > 0) {
    const hx = 21, hy = 34 - 36 * up;
    if (seg(u, v, 13, 38, hx, hy) <= 3.8) return col;
    if (Math.hypot(u - hx, v - hy) <= 6.4) return col;
  }
  return null;
}
// How the scene looks at frame f: the hand goes up, and the marks are chalked one by one, the last one across.
function scene(f) {
  return { up: Math.max(0, Math.min(1, (f - 1) / 2)), marks: Math.max(0, Math.min(5, f - 3)) };
}
function pixel(x, y, s) {
  if (!inRound(x, y, 6, 6, 122, 122, 18)) return null;
  if (!inRound(x, y, 13, 13, 115, 115, 12)) return mix(WOOD, WOOD_D, (x + y) / 256);
  let c = mix(BOARD_L, BOARD, Math.min(1, Math.hypot(x - 40, y - 34) / 90));
  c = person(x, y, 35, 42, 1.22, s.up > 0 ? YES : CHALK, s.up) || c;
  // the tally: four strokes, and one across
  for (let k = 0; k < Math.min(4, s.marks); k++) if (seg(x, y, 79 + k * 8.6, 44 + (k % 2) * 2, 78 + k * 8.9, 96 - (k % 3)) <= 2.7) c = CHALK;
  if (s.marks === 5 && seg(x, y, 72, 86, 111, 54) <= 3) c = YES;
  return c;
}
function frame(pal, f) {
  const s = scene(f), idx = new Uint8Array(OUT * OUT);
  for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const c = pixel(x + (sx + 0.5) / SS, y + (sy + 0.5) / SS, s);
      if (c) { r += c[0]; g += c[1]; b += c[2]; a++; }
    }
    idx[y * OUT + x] = a < SS * SS / 2 ? 0 : nearest(pal, [r / a, g / a, b / a]);
  }
  return idx;
}
export function headCountIcon() {
  const pal = palette(), frames = [];
  for (let f = 0; f < FRAMES; f++) frames.push(frame(pal, f));
  const flat = new Array(64 * 3).fill(0);
  pal.forEach((p, i) => { flat[i * 3] = p[0]; flat[i * 3 + 1] = p[1]; flat[i * 3 + 2] = p[2]; });
  return { width: OUT, height: OUT, palette: flat, numColors: 64, minCodeSize: 6, frames, delayCs: 30, transparentIndex: 0 };
}
