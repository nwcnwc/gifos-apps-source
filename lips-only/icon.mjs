// The icon: lips on a black title card, mouthing four shapes without a sound (closed, open, round, wide).
// Pure Node: shapes are filled from sampled curves at three times the size, then averaged down.
const OUT = 128, SS = 3, RW = OUT * SS;
const NIGHT = [20, 16, 14], CARD = [31, 24, 21], CREAM = [244, 234, 213], LIP = [232, 69, 95], LIP_D = [150, 26, 52], HOLE = [26, 12, 14], TOOTH = [255, 247, 234];

function cubic(p0, p1, p2, p3, n) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
  }
  return out;
}
// A closed outline from a list of cubic segments [[p0, c1, c2, p3], ...].
function outline(segs) { return segs.flatMap((s) => cubic(s[0], s[1], s[2], s[3], 14)); }
function inside(poly, x, y) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
// Lips around (0, 0): w half width, up the height of the bow, down the depth of the lower lip, open the gap.
function lips(w, up, down, open, round) {
  const bow = up * 0.72;
  const outer = outline([
    [[-w, 0], [-w * 0.72, -up * 0.7], [-w * 0.36, -up], [-w * 0.14, -bow]],
    [[-w * 0.14, -bow], [-w * 0.06, -bow * 0.82], [w * 0.06, -bow * 0.82], [w * 0.14, -bow]],
    [[w * 0.14, -bow], [w * 0.36, -up], [w * 0.72, -up * 0.7], [w, 0]],
    [[w, 0], [w * 0.68, down], [-w * 0.68, down], [-w, 0]],
  ]);
  const iw = round ? w * 0.42 : w * 0.76;
  const hole = open > 0 ? outline([
    [[-iw, 0], [-iw * 0.5, -open * (round ? 1.25 : 0.62)], [iw * 0.5, -open * (round ? 1.25 : 0.62)], [iw, 0]],
    [[iw, 0], [iw * 0.5, open * (round ? 1.25 : 1)], [-iw * 0.5, open * (round ? 1.25 : 1)], [-iw, 0]],
  ]) : null;
  return { outer, hole, iw, open, round };
}
const SHAPES = [lips(40, 15, 14, 0, false), lips(37, 20, 23, 12, false), lips(25, 24, 25, 10, true), lips(42, 15, 17, 7, false)];

function inCard(x, y, m, r) {
  const lo = m, hi = OUT - m;
  if (x < lo || x > hi || y < lo || y > hi) return false;
  const cx = Math.min(Math.max(x, lo + r), hi - r), cy = Math.min(Math.max(y, lo + r), hi - r);
  return (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r;
}
function pixel(shape, x, y) {
  if (!inCard(x, y, 5, 20)) return null;
  if (!inCard(x, y, 8, 17)) return CREAM;                       // the card's rule
  const lx = x - 64, ly = y - 66;
  if (inside(shape.outer, lx, ly)) {
    if (shape.hole && inside(shape.hole, lx, ly)) {
      if (!shape.round && ly < -shape.open * 0.08 && Math.abs(lx) < shape.iw * 0.8) return TOOTH;
      return HOLE;
    }
    if (!shape.hole && Math.abs(ly - 1.5 + (lx * lx) / 900) < 1.1 && Math.abs(lx) < 34) return LIP_D;   // the line of closed lips
    return ly > 2 && ly < 8 && Math.abs(lx) < 16 && !shape.hole ? [244, 110, 130] : LIP;
  }
  const d = Math.hypot(lx, ly);
  return d < 52 ? CARD : NIGHT;                                 // a soft spotlight behind the lips
}
function buildPalette() {
  const base = [NIGHT, CARD, CREAM, LIP, LIP_D, HOLE, TOOTH, [244, 110, 130]], pal = [[0, 0, 0]];
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  for (const c of base) pal.push(c);
  for (const [a, b] of [[NIGHT, CREAM], [CARD, CREAM], [CARD, LIP], [NIGHT, LIP], [LIP, HOLE], [HOLE, TOOTH], [LIP, TOOTH], [NIGHT, CARD], [LIP, LIP_D]]) for (const t of [0.2, 0.4, 0.6, 0.8]) pal.push(mix(a, b, t));
  return pal;
}
function nearest(pal, r, g, b) {
  let bi = 1, bd = 1e9;
  for (let i = 1; i < pal.length; i++) { const p = pal[i], d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2; if (d < bd) { bd = d; bi = i; } }
  return bi;
}
function frame(pal, shape) {
  const idx = new Uint8Array(OUT * OUT);
  for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const c = pixel(shape, x + (sx + 0.5) / SS, y + (sy + 0.5) / SS);
      if (c) { r += c[0]; g += c[1]; b += c[2]; a++; }
    }
    idx[y * OUT + x] = a < (SS * SS) / 2 ? 0 : nearest(pal, r / a, g / a, b / a);
  }
  return idx;
}
export function lipsIcon() {
  const pal = buildPalette(), CT = 64;
  const frames = SHAPES.map((s) => frame(pal, s));
  const flat = new Array(CT * 3).fill(0);
  for (let i = 0; i < pal.length && i < CT; i++) { flat[i * 3] = pal[i][0]; flat[i * 3 + 1] = pal[i][1]; flat[i * 3 + 2] = pal[i][2]; }
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 6, frames: [frames[0], frames[1], frames[0], frames[2], frames[3], frames[0]], delayCs: 38, transparentIndex: 0 };
}
