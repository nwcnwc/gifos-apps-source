// The icon, drawn in code: two things held up on two podiums (a diamond side and a disc side) under
// marquee bulbs, taking turns to jump, with a gold burst between them. 128 px, 12 frames; the shapes are
// large enough to read at 64 px. Pure Node: draw at three times the size, then average down.
const OUT = 128, SS = 3, W = OUT * SS, FRAMES = 12;
const PLUM = [27, 15, 43], PLUM2 = [42, 22, 64], GOLD = [255, 201, 60], GOLD2 = [200, 144, 26], CREAM = [255, 244, 214];
const PINK = [255, 79, 123], PINK2 = [192, 42, 85], TEAL = [25, 194, 181], TEAL2 = [13, 130, 120], INK = [27, 15, 43];
const BASES = [PLUM, PLUM2, GOLD, GOLD2, CREAM, PINK, PINK2, TEAL, TEAL2];

function palette() {
  const pal = [[0, 0, 0]];
  for (const c of BASES) pal.push(c);
  for (let i = 0; i < BASES.length && pal.length < 64; i++) for (let j = i + 1; j < BASES.length && pal.length < 64; j++) {
    pal.push(BASES[i].map((v, k) => Math.round((v + BASES[j][k]) / 2)));
  }
  while (pal.length < 64) pal.push(PLUM);
  return pal;
}
function nearest(pal, r, g, b) {
  let best = 1, bd = 1e9;
  for (let i = 1; i < pal.length; i++) { const p = pal[i], d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2; if (d < bd) { bd = d; best = i; } }
  return best;
}
function canvas() {
  const px = new Uint8Array(W * W * 3);
  const set = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= W) return; const o = (y * W + x) * 3; px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; };
  const each = (x0, y0, x1, y1, inside, c) => {
    for (let y = Math.max(0, Math.floor(y0 * SS)); y < Math.min(W, Math.ceil(y1 * SS)); y++) for (let x = Math.max(0, Math.floor(x0 * SS)); x < Math.min(W, Math.ceil(x1 * SS)); x++) {
      if (inside((x + 0.5) / SS, (y + 0.5) / SS)) set(x, y, c);
    }
  };
  return {
    px,
    rect(x, y, w, h, r, c) {
      each(x, y, x + w, y + h, (px_, py) => {
        const dx = Math.max(x + r - px_, 0, px_ - (x + w - r)), dy = Math.max(y + r - py, 0, py - (y + h - r));
        return dx * dx + dy * dy <= r * r;
      }, c);
    },
    disc(cx, cy, rx, ry, c) { each(cx - rx, cy - ry, cx + rx, cy + ry, (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, c); },
    poly(pts, c) {
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      each(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), (x, y) => {
        let in_ = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i], [xj, yj] = pts[j];
          if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) in_ = !in_;
        }
        return in_;
      }, c);
    }
  };
}
function star(cx, cy, r1, r2, n, turn) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) { const a = turn + (i * Math.PI) / n, r = i % 2 ? r2 : r1; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  return pts;
}
function drawFrame(f) {
  const g = canvas(), t = f / FRAMES;
  // the stage, inside a round-cornered tile
  g.rect(0, 0, OUT, OUT, 26, PLUM2);
  g.rect(6, 6, OUT - 12, OUT - 12, 21, PLUM);
  // marquee bulbs along the top, taking turns to glow
  for (let i = 0; i < 7; i++) g.disc(19 + i * 15, 15, 4.2, 4.2, (i + f) % 2 ? GOLD : CREAM);
  // who is jumping: the left thing in the first half, the right thing in the second
  const hop = (phase) => { const p = (t - phase + 1) % 1; return p < 0.5 ? Math.sin(p * 2 * Math.PI) * 13 : 0; };
  const upL = hop(0), upR = hop(0.5);
  // podiums
  g.rect(12, 92, 44, 26, 5, PINK2); g.rect(9, 86, 50, 11, 5, PINK);
  g.rect(72, 92, 44, 26, 5, TEAL2); g.rect(69, 86, 50, 11, 5, TEAL);
  // the diamond side holds a teapot
  const ly = 73 - upL;
  g.disc(17, ly - 1, 9, 10, CREAM); g.disc(17, ly - 1, 5, 6, PLUM);                             // handle
  g.poly([[42, ly - 3], [50, ly - 14], [57, ly - 14], [48, ly + 8], [42, ly + 8]], CREAM);       // spout
  g.disc(33, ly, 16, 13, CREAM);
  g.rect(22, ly - 14, 22, 5, 2, PINK); g.disc(33, ly - 18, 4.5, 4.5, GOLD);                       // lid and knob
  g.poly([[34, 99], [41, 106], [34, 113], [27, 106]], CREAM);
  // the disc side holds a boot
  const ry = 84 - upR;
  g.poly([[80, ry - 34], [98, ry - 34], [98, ry - 14], [114, ry - 9], [114, ry + 3], [80, ry + 3]], INK);
  g.poly([[83, ry - 31], [95, ry - 31], [95, ry - 12], [111, ry - 7], [111, ry], [83, ry]], GOLD);
  g.rect(82, ry - 2, 31, 4, 1, GOLD2); g.rect(82, ry - 33, 15, 5, 2, CREAM);                     // sole and cuff
  g.disc(94, 106, 7, 7, CREAM);
  // the burst between them, beating
  const beat = 1 + 0.12 * Math.sin(t * 4 * Math.PI);
  g.poly(star(64, 42, 21 * beat, 11 * beat, 8, t * 0.5), INK);
  g.poly(star(64, 42, 17 * beat, 9 * beat, 8, t * 0.5), GOLD);
  g.disc(64, 42, 5, 5, PINK);
  return g.px;
}
function indices(pal, px) {
  const out = new Array(OUT * OUT), cache = new Map();
  for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
    let r = 0, gg = 0, b = 0, n = 0;
    for (let dy = 0; dy < SS; dy++) for (let dx = 0; dx < SS; dx++) { const o = ((y * SS + dy) * W + x * SS + dx) * 3; r += px[o]; gg += px[o + 1]; b += px[o + 2]; n++; }
    r = Math.round(r / n); gg = Math.round(gg / n); b = Math.round(b / n);
    // outside the tile's round corners: transparent
    const cx = Math.max(26 - x - 0.5, 0, x + 0.5 - (OUT - 26)), cy = Math.max(26 - y - 0.5, 0, y + 0.5 - (OUT - 26));
    if (cx * cx + cy * cy > 26 * 26) { out[y * OUT + x] = 0; continue; }
    const key = (r << 16) | (gg << 8) | b;
    let i = cache.get(key); if (i === undefined) { i = nearest(pal, r, gg, b); cache.set(key, i); }
    out[y * OUT + x] = i;
  }
  return out;
}
export function showOffIcon() {
  const pal = palette(), frames = [];
  for (let f = 0; f < FRAMES; f++) frames.push(indices(pal, drawFrame(f)));
  const flat = new Array(64 * 3).fill(0);
  pal.forEach((p, i) => { flat[i * 3] = p[0]; flat[i * 3 + 1] = p[1]; flat[i * 3 + 2] = p[2]; });
  return { width: OUT, height: OUT, palette: flat, numColors: 64, minCodeSize: 6, frames, delayCs: 10, transparentIndex: 0 };
}
