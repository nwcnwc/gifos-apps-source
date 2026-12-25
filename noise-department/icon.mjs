// The icon: a brass horn on a manila card, blaring red noise in three beats. Pure Node: shapes are tested point by
// point at three times the size, then averaged down.
const OUT = 128, SS = 3;
const INK = [29, 39, 64], CARD = [240, 220, 170], EDGE = [255, 249, 232], BRASS = [227, 164, 48], BRASS_D = [176, 112, 24], MOUTH = [91, 51, 32], RED = [200, 50, 31], DESK = [197, 214, 202];

function inCard(x, y, m, r) {
  const lo = m, hi = OUT - m;
  if (x < lo || x > hi || y < lo || y > hi) return false;
  const cx = Math.min(Math.max(x, lo + r), hi - r), cy = Math.min(Math.max(y, lo + r), hi - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}
// The horn lies along the x axis from its mouthpiece at 0 to its bell at 58; half width grows towards the bell.
function horn(u, v, grow) {
  if (u < -9 - grow || u > 58 + grow) return null;
  if (u < 0) return Math.hypot(u + 4, v) <= 8 + grow ? 'cap' : null;
  const w = 6 + 24 * Math.pow(Math.min(1, u / 58), 2.1);
  return Math.abs(v) <= w + grow ? (v > w * 0.35 ? 'low' : 'body') : null;
}
function pixel(beat, x, y) {
  if (!inCard(x, y, 4, 22)) return null;
  if (!inCard(x, y, 8, 18)) return INK;
  if (!inCard(x, y, 11, 15)) return EDGE;
  if (Math.hypot(x - 44, y - 22) < 5 || Math.hypot(x - 84, y - 22) < 5) return DESK;
  if (Math.hypot(x - 44, y - 22) < 7 || Math.hypot(x - 84, y - 22) < 7) return INK;
  const a = -0.32, k = beat ? 1 + 0.03 * beat : 1, dx = (x - 25) / k, dy = (y - 86) / k, u = dx * Math.cos(a) + dy * Math.sin(a), v = -dx * Math.sin(a) + dy * Math.cos(a);
  const bell = ((u - 58) / 8) ** 2 + (v / 31) ** 2;
  if (bell <= 0.62) return MOUTH;
  if (bell <= 1) return BRASS;
  if (bell <= 1.28) return INK;
  const p = horn(u, v, 0); if (p) return p === 'cap' ? INK : p === 'low' ? BRASS_D : BRASS;
  if (horn(u, v, 3)) return INK;
  // the noise: jagged arcs in front of the bell, one more with each beat
  const r = Math.hypot(u - 50, v), th = Math.atan2(v, u - 50);
  for (let i = 0; i < beat; i++) {
    const R = 24 + i * 11 + 3 * (Math.abs(((th * 7) / Math.PI + 20) % 1 - 0.5) * 2 - 0.5) * 2;
    if (Math.abs(th) < 0.95 && Math.abs(r - R) < 2.9) return RED;
  }
  return CARD;
}
function palette() {
  const base = [INK, CARD, EDGE, BRASS, BRASS_D, MOUTH, RED, DESK], pal = [[0, 0, 0], ...base], mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  for (const [a, b] of [[INK, CARD], [INK, EDGE], [INK, BRASS], [RED, CARD], [EDGE, CARD], [BRASS, MOUTH], [BRASS, BRASS_D], [INK, DESK], [INK, BRASS_D], [INK, RED]]) for (const t of [0.2, 0.4, 0.6, 0.8]) pal.push(mix(a, b, t));
  return pal;
}
export function hornIcon() {
  const pal = palette(), CT = 64, flat = new Array(CT * 3).fill(0);
  pal.forEach((c, i) => { if (i < CT) c.forEach((v, j) => { flat[i * 3 + j] = v; }); });
  const near = (c) => { let b = 1, d = 1e9; for (let i = 1; i < pal.length; i++) { const e = pal[i].reduce((s, v, j) => s + (v - c[j]) ** 2, 0); if (e < d) { d = e; b = i; } } return b; };
  const frames = [0, 1, 2, 3].map((beat) => {
    const idx = new Uint8Array(OUT * OUT);
    for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
      const s = [0, 0, 0]; let n = 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) { const c = pixel(beat, x + (sx + 0.5) / SS, y + (sy + 0.5) / SS); if (c) { n++; c.forEach((v, i) => { s[i] += v; }); } }
      idx[y * OUT + x] = n < (SS * SS) / 2 ? 0 : near(s.map((v) => v / n));
    }
    return idx;
  });
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 6, frames: [frames[0], frames[1], frames[2], frames[3], frames[3], frames[0]], delayCs: 26, transparentIndex: 0 };
}
