// The icon, drawn in code: a cue card under a spotlight that turns from TRUTH (teal, a straight arrow)
// to FIB (coral, a wavy arrow) and back. Pure Node: drawn large, then averaged down. Deterministic.
const OUT = 128, SS = 3, W = OUT * SS, FRAMES = 12;

const PLUM = [27, 13, 36], PLUM2 = [52, 26, 68], GOLD = [255, 209, 102], CREAM = [255, 244, 220];
const TEAL = [11, 110, 105], CORAL = [194, 55, 27], RED = [122, 23, 48];

const FONT = {
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110']
};
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function palette() {
  const pal = [[0, 0, 0]], bases = [PLUM, PLUM2, GOLD, CREAM, TEAL, CORAL, RED];
  for (const b of bases) pal.push(b);
  const pairs = [[PLUM, PLUM2], [PLUM2, GOLD], [PLUM, GOLD], [CREAM, PLUM], [CREAM, TEAL], [CREAM, CORAL], [CREAM, GOLD], [PLUM2, CREAM], [RED, PLUM], [RED, PLUM2]];
  for (const [a, b] of pairs) for (const t of [0.2, 0.4, 0.6, 0.8]) pal.push(mix(a, b, t));
  return pal.map((c) => c.map(Math.round));
}
function nearest(pal, r, g, b) {
  let bi = 1, bd = 1e9;
  for (let i = 1; i < pal.length; i++) { const p = pal[i], d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2; if (d < bd) { bd = d; bi = i; } }
  return bi;
}

// One frame, large: an RGB buffer and a mask for the rounded square.
function drawFrame(f) {
  const px = new Float32Array(W * W * 3), mask = new Uint8Array(W * W);
  const set = (x, y, c, a) => {
    x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= W) return;
    const o = (y * W + x) * 3, t = a == null ? 1 : a;
    px[o] += (c[0] - px[o]) * t; px[o + 1] += (c[1] - px[o + 1]) * t; px[o + 2] += (c[2] - px[o + 2]) * t;
  };
  const S = W / 128;                      // one icon pixel
  // the rounded square: plum, lighter at the top, with a gold beam from above
  const R = 26 * S;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const cx = Math.min(Math.max(x, R), W - R), cy = Math.min(Math.max(y, R), W - R);
    if ((x - cx) ** 2 + (y - cy) ** 2 > R * R) continue;
    mask[y * W + x] = 1;
    set(x, y, mix(PLUM2, PLUM, y / W));
    const half = (10 + (y / W) * 46) * S;                       // the beam widens downward
    if (Math.abs(x - W / 2) < half) set(x, y, GOLD, 0.2);
    if (x < 9 * S || x > W - 9 * S) set(x, y, RED, ((x / (3 * S)) | 0) % 2 ? 1 : 0.7);     // curtain edges
  }
  // the card: it turns round its upright axis between frames 5 and 6, and again at 11 and 0
  const phase = f < 6 ? f : f - 6, fib = f >= 6;
  const turn = phase === 5 ? 0.18 : phase === 0 ? 0.62 : 1;      // how wide the card shows
  const cw = 92 * S * turn, ch = 70 * S, cx0 = W / 2, cy0 = 68 * S, tilt = (fib ? 1 : -1) * 0.07;
  const ink = fib ? CORAL : TEAL;
  const inCard = (x, y) => {
    const dx = x - cx0, dy = y - cy0, rx = dx * Math.cos(tilt) + dy * Math.sin(tilt), ry = -dx * Math.sin(tilt) + dy * Math.cos(tilt);
    return [rx, ry];
  };
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    if (!mask[y * W + x]) continue;
    const [sx, sy] = inCard(x - 4 * S, y - 5 * S);
    if (Math.abs(sx) < cw / 2 && Math.abs(sy) < ch / 2) set(x, y, PLUM, 0.55);          // shadow
  }
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    if (!mask[y * W + x]) continue;
    const [rx, ry] = inCard(x, y);
    if (Math.abs(rx) > cw / 2 || Math.abs(ry) > ch / 2) continue;
    const edge = Math.min(cw / 2 - Math.abs(rx), ch / 2 - Math.abs(ry));
    // FIB has a dashed edge, TRUTH a solid one
    const dash = fib ? (((Math.abs(rx) + Math.abs(ry)) / (7 * S)) | 0) % 2 === 0 : true;
    set(x, y, edge < 3.2 * S && dash ? PLUM : CREAM);
  }
  if (turn > 0.5) {
    const k = turn;                                                            // squeeze what is on the card with it
    const at = (rx, ry) => [cx0 + rx * k * Math.cos(tilt) - ry * Math.sin(tilt), cy0 + rx * k * Math.sin(tilt) + ry * Math.cos(tilt)];
    const blob = (rx, ry, r, c) => { const [x0, y0] = at(rx, ry); for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r && mask[((y0 + y) | 0) * W + ((x0 + x) | 0)]) set(x0 + x, y0 + y, c); };
    // the word
    const txt = fib ? 'FIB' : 'TRUTH', u = (fib ? 4.4 : 3) * S, gap = u, tw = txt.length * 5 * u + (txt.length - 1) * gap;
    for (let i = 0; i < txt.length; i++) {
      const g = FONT[txt[i]];
      for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) {
        if (g[r][c] !== '1') continue;
        for (let yy = 0; yy < u; yy++) for (let xx = 0; xx < u; xx++) {
          const [x0, y0] = at(-tw / 2 + i * (5 * u + gap) + c * u + xx + (fib ? (3 - r) * 0.5 * S : 0), -27 * S + r * u + yy);
          if (mask[(y0 | 0) * W + (x0 | 0)]) set(x0, y0, ink);
        }
      }
    }
    // the arrow under it: straight for the truth, wavy for a fib
    const y1 = 21 * S, len = 62 * S;
    for (let i = 0; i <= 260; i++) {
      const t = i / 260, rx = -len / 2 + t * len, ry = y1 + (fib ? Math.sin(t * Math.PI * 4) * 6 * S : 0);
      blob(rx, ry, 2.6 * S, ink);
    }
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      blob(len / 2 - t * 11 * S, y1 - t * 9 * S, 2.6 * S, ink); blob(len / 2 - t * 11 * S, y1 + t * 9 * S, 2.6 * S, ink);
    }
  }
  return { px, mask };
}

function frameIndices(pal, f) {
  const { px, mask } = drawFrame(f), idx = new Uint8Array(OUT * OUT), n = SS * SS;
  for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let yy = 0; yy < SS; yy++) for (let xx = 0; xx < SS; xx++) {
      const o = (y * SS + yy) * W + x * SS + xx;
      if (!mask[o]) continue;
      a++; r += px[o * 3]; g += px[o * 3 + 1]; b += px[o * 3 + 2];
    }
    idx[y * OUT + x] = a / n < 0.5 ? 0 : nearest(pal, r / a, g / a, b / a);
  }
  return idx;
}

// The animation for the App GIF: { width, height, palette, numColors, minCodeSize, frames, delayCs, transparentIndex }.
export function fibOnCueIcon() {
  const pal = palette(), frames = [];
  for (let f = 0; f < FRAMES; f++) frames.push(frameIndices(pal, f));
  const CT = 64, flat = new Array(CT * 3).fill(0);
  for (let i = 0; i < pal.length && i < CT; i++) { flat[i * 3] = pal[i][0]; flat[i * 3 + 1] = pal[i][1]; flat[i * 3 + 2] = pal[i][2]; }
  return { width: OUT, height: OUT, palette: flat, numColors: CT, minCodeSize: 6, frames, delayCs: 22, transparentIndex: 0 };
}
