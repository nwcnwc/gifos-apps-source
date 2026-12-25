// The icon: one speech bubble that keeps changing its manner. A calm cream bubble, a loud orange burst,
// a sung green cloud, each tipping sideways on a small night stage. Drawn in code: every pixel is asked
// "which shape am I in?" at three times the size, then averaged down. Deterministic, no files read.
const OUT = 128, SS = 3, FRAMES = 12;

const BG = [43, 28, 102], SPOT = [79, 51, 171], CREAM = [255, 244, 220], INK = [26, 18, 56];
const HOT = [255, 122, 60], MINT = [83, 224, 180], GOLD = [255, 212, 81];
const BASES = [BG, SPOT, CREAM, INK, HOT, MINT, GOLD];

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function buildPalette() {
  const pal = [[0, 0, 0]];                                    // 0 is see-through
  for (const b of BASES) pal.push(b);
  // the blends an edge needs: every shape against the ink line, and the line against the stage
  for (const [a, b] of [[CREAM, INK], [HOT, INK], [MINT, INK], [GOLD, INK], [INK, BG], [INK, SPOT], [BG, SPOT], [GOLD, BG], [GOLD, SPOT]]) {
    for (const t of [0.2, 0.4, 0.6, 0.8]) pal.push(mix(a, b, t));
  }
  return pal.map((c) => c.map(Math.round));
}
function nearest(pal, r, g, b) {
  let bi = 1, bd = 1e9;
  for (let i = 1; i < pal.length; i++) {
    const p = pal[i], dr = p[0] - r, dg = p[1] - g, db = p[2] - b, d = dr * dr + dg * dg + db * db;
    if (d < bd) { bd = d; bi = i; }
  }
  return bi;
}
function inCard(x, y) {
  const m = 4, r = 28, lo = m, hi = OUT - m;
  if (x < lo || x > hi || y < lo || y > hi) return false;
  const cx = Math.min(Math.max(x, lo + r), hi - r), cy = Math.min(Math.max(y, lo + r), hi - r);
  return (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r;
}
function seg(x, y, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
  let t = l2 < 1e-6 ? 0 : ((x - x1) * dx + (y - y1) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
}
function inTri(x, y, a, b, c) {
  const s = (p, q) => (x - q[0]) * (p[1] - q[1]) - (p[0] - q[0]) * (y - q[1]);
  const d1 = s(a, b), d2 = s(b, c), d3 = s(c, a);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}
// Signed "how far inside" for the three bubbles, in the bubble's own upright frame (centre 0,0). > 0 is inside.
const SHAPES = [
  // calm: a rounded box with a tail
  (x, y) => {
    const w = 40, h = 27, r = 15, qx = Math.abs(x) - (w - r), qy = Math.abs(y) - (h - r);
    const box = r - (Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0));
    return inTri(x, y, [-26, 20], [-8, 22], [-30, 42]) ? Math.max(box, 2) : box;
  },
  // loud: a burst with ten points
  (x, y) => {
    const a = Math.atan2(y, x), d = Math.hypot(x, y), k = Math.abs(((a / (Math.PI / 5)) % 2 + 2) % 2 - 1);
    return (30 + 14 * k) - d;
  },
  // sung: a cloud of bumps with a tail
  (x, y) => {
    let best = -99;
    for (const [cx, cy, r] of [[-24, -6, 18], [-4, -14, 20], [18, -8, 19], [28, 8, 15], [6, 12, 20], [-18, 10, 17]]) best = Math.max(best, r - Math.hypot(x - cx, y - cy));
    return inTri(x, y, [-22, 18], [-6, 22], [-28, 40]) ? Math.max(best, 2) : best;
  }
];
const FILL = [CREAM, HOT, MINT];
// What is written in each bubble: three plain lines, a "!", a note.
function mark(kind, x, y) {
  if (kind === 0) return Math.min(seg(x, y, -24, -10, 24, -10), seg(x, y, -24, 1, 24, 1), seg(x, y, -24, 12, 6, 12)) <= 3.2;
  if (kind === 1) return seg(x, y, 0, -20, 0, 4) <= 5.2 || Math.hypot(x, y - 16) <= 5.6;
  return Math.hypot(x + 9, y - 9) <= 7.5 || seg(x, y, -3, 9, -3, -18) <= 2.6 || seg(x, y, -3, -18, 14, -13) <= 3.4 || seg(x, y, 14, -13, 14, -6) <= 2.6;
}
function colorAt(x, y, f) {
  if (!inCard(x, y)) return null;
  const kind = Math.floor(f / 4), step = f % 4;
  const tilt = ([-14, -5, 6, 13][step] + (kind === 1 ? 4 : 0)) * Math.PI / 180;       // tipping over, a little further each frame
  const grow = kind === 1 ? [0.92, 1.04, 1.08, 1.0][step] : 1;
  const cx = 64, cy = 60 + (kind === 2 ? [-2, 0, 2, 0][step] : 0);
  const dx = (x - cx) / grow, dy = (y - cy) / grow, c = Math.cos(-tilt), s = Math.sin(-tilt);
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const d = SHAPES[kind](lx, ly);
  if (d > 3) return mark(kind, lx, ly) ? INK : FILL[kind];
  if (d > 0) return INK;                                                             // the outline
  // the stage: a spotlight from above, three small lights below for the three manners
  const dots = [[40, 108], [64, 112], [88, 108]];
  for (let i = 0; i < 3; i++) if (Math.hypot(x - dots[i][0], y - dots[i][1]) <= (i === kind ? 6 : 3.5)) return i === kind ? GOLD : SPOT;
  return (x - 64) * (x - 64) / (62 * 62) + (y - 30) * (y - 30) / (52 * 52) <= 1 ? SPOT : BG;
}
function frameIndices(pal, f) {
  const idx = new Uint8Array(OUT * OUT), n = SS * SS;
  for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const c = colorAt(x + (sx + 0.5) / SS, y + (sy + 0.5) / SS, f);
      if (c) { r += c[0]; g += c[1]; b += c[2]; a++; }
    }
    idx[y * OUT + x] = a * 2 < n ? 0 : nearest(pal, r / a, g / a, b / a);
  }
  return idx;
}
export function icon() {
  const pal = buildPalette(), frames = [], CT = 64;
  for (let f = 0; f < FRAMES; f++) frames.push(frameIndices(pal, f));
  const flat = new Array(CT * 3).fill(0);
  for (let i = 0; i < pal.length && i < CT; i++) { flat[i * 3] = pal[i][0]; flat[i * 3 + 1] = pal[i][1]; flat[i * 3 + 2] = pal[i][2]; }
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 6, frames, delayCs: 16, transparentIndex: 0 };
}
