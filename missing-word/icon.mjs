// The icon: a speech bubble on yellow. Lines of talk, one of them a black bar, and a red cross that lands on it.
// Pure Node: shapes are sampled at three times the size, then averaged down.
const OUT = 128, SS = 3;
const SUN = [255, 217, 26], INK = [17, 17, 17], PAPER = [255, 255, 255], RED = [226, 35, 26];

function inRound(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r), cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}
function inPoly(p, x, y) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
  return c;
}
function toLine(x, y, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
}
const OUTER = [[14, 18], [114, 18], [114, 92], [58, 92], [30, 117], [34, 92], [14, 92]];
const INNER = [[21, 25], [107, 25], [107, 85], [55, 85], [40, 98], [42, 85], [21, 85]];
// f: { bar: how much of the bar is drawn (0..1), cross: size of the cross (0 none) }
function pixel(f, x, y) {
  if (!inRound(x, y, 2, 2, 126, 126, 24)) return null;
  if (f.cross) {
    const s = 25 * f.cross, d = Math.min(toLine(x, y, [92 - s, 88 - s], [92 + s, 88 + s]), toLine(x, y, [92 + s, 88 - s], [92 - s, 88 + s]));
    if (d < 7.5) return RED;
    if (d < 12) return INK;
  }
  if (inPoly(INNER, x, y)) {
    if (x > 27 && x < 27 + 74 * f.bar && y > 44 + (64 - x) * 0.05 && y < 65 + (64 - x) * 0.05) return INK;
    if (toLine(x, y, [32, 35], [62, 35]) < 3.6 || toLine(x, y, [75, 35], [96, 35]) < 3.6 || toLine(x, y, [32, 75], [52, 75]) < 3.6 || toLine(x, y, [65, 75], [96, 75]) < 3.6) return INK;
    if (f.bar < 1 && toLine(x, y, [32, 55], [96, 55]) < 3.6) return INK;
    return PAPER;
  }
  return inPoly(OUTER, x, y) ? INK : SUN;
}
function palette() {
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t)), pal = [[0, 0, 0], SUN, INK, PAPER, RED];
  for (const [a, b] of [[SUN, INK], [PAPER, INK], [RED, INK], [RED, PAPER], [SUN, RED]]) for (const t of [0.2, 0.4, 0.6, 0.8]) pal.push(mix(a, b, t));
  return pal;
}
function frame(pal, f) {
  const idx = new Uint8Array(OUT * OUT);
  for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
    let r = 0, g = 0, b = 0, a = 0, best = 1, bd = 1e9;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) { const c = pixel(f, x + (sx + 0.5) / SS, y + (sy + 0.5) / SS); if (c) { r += c[0]; g += c[1]; b += c[2]; a++; } }
    if (a < (SS * SS) / 2) continue;
    for (let i = 1; i < pal.length; i++) { const p = pal[i], d = (p[0] - r / a) ** 2 + (p[1] - g / a) ** 2 + (p[2] - b / a) ** 2; if (d < bd) { bd = d; best = i; } }
    idx[y * OUT + x] = best;
  }
  return idx;
}
export function wordIcon() {
  const pal = palette(), CT = 32, flat = new Array(CT * 3).fill(0);
  pal.forEach((c, i) => c.forEach((v, k) => { flat[i * 3 + k] = v; }));
  const F = [{ bar: 1, cross: 1 }, { bar: 0, cross: 0 }, { bar: 0.35, cross: 0 }, { bar: 0.7, cross: 0 }, { bar: 1, cross: 0 }, { bar: 1, cross: 1.35 }, { bar: 1, cross: 1 }, { bar: 1, cross: 1 }].map((f) => frame(pal, f));
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 5, frames: F, delayCs: 24, transparentIndex: 0 };
}
