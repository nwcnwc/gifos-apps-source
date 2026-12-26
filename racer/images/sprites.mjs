// The roadside and the cars, drawn here for this app. Prints images/sprites.svg.
//   node racer/images/sprites.mjs > racer/images/sprites.svg
// images/sprites.png is that file drawn at twice its size with 256 colours (SPRITES.DENSITY in vendor/common.js); every place in it is in SPRITES there.
let seed = 7;
const rnd = (a = 0, b = 1) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return a + (b - a) * (seed / 0x7fffffff); };
const n = (v) => +v.toFixed(1);
const at = (x, y, w, h, body) => `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>\n`;
const el = (cx, cy, rx, ry, f, more = '') => `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}" fill="${f}" ${more}/>`;
const rect = (x, y, w, h, f, r = 0, more = '') => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${r}" fill="${f}" ${more}/>`;
const path = (d, f, more = '') => `<path d="${d}" fill="${f}" ${more}/>`;
const line = (d, c, w, more = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${n(w)}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const poly = (pts, f) => `<polygon points="${pts.map(([x, y]) => n(x) + ',' + n(y)).join(' ')}" fill="${f}"/>`;
const shade = (cx, cy, rx, ry) => el(cx, cy, rx, ry, '#10250c', 'opacity=".32"');
const text = (x, y, s, size, f, more = '') => `<text x="${x}" y="${y}" font-family="DejaVu Sans" font-weight="bold" font-size="${size}" fill="${f}" text-anchor="middle" ${more}>${s}</text>`;

// ---- plants and stones
function frond(x, y, ang, len, drop, c1, c2, wide = 0.2) {
  const ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len + drop, mx = x + Math.cos(ang) * len * 0.55, my = y + Math.sin(ang) * len * 0.75 - len * 0.12;
  const P = (t) => [(1 - t) ** 2 * x + 2 * t * (1 - t) * mx + t * t * ex, (1 - t) ** 2 * y + 2 * t * (1 - t) * my + t * t * ey];
  let s = '';
  for (let t = 0.1; t < 1; t += 0.055) {
    const [px, py] = P(t), [qx, qy] = P(Math.min(1, t + 0.05)), a = Math.atan2(qy - py, qx - px), L = len * wide * Math.sin(Math.PI * (0.15 + t * 0.8));
    for (const k of [-1, 1]) s += line(`M${n(px)} ${n(py)}L${n(px + Math.cos(a + k * 0.95) * L)} ${n(py + Math.sin(a + k * 0.95) * L + L * 0.25)}`, k < 0 ? c1 : c2, len * 0.035);
  }
  return s + line(`M${n(x)} ${n(y)}Q${n(mx)} ${n(my)} ${n(ex)} ${n(ey)}`, c2, len * 0.03);
}
function palm(w, h) {
  let s = shade(w * 0.78, h - 9, 38, 8), cx = w * 0.5, cy = 118;
  s += path(`M${cx - 8} ${cy}Q${w * 0.72} ${h * 0.5} ${w * 0.68} ${h - 8}L${w * 0.87} ${h - 8}Q${w * 0.86} ${h * 0.5} ${cx + 10} ${cy}Z`, '#9a7146');
  s += path(`M${cx + 2} ${cy}Q${w * 0.8} ${h * 0.5} ${w * 0.79} ${h - 8}L${w * 0.87} ${h - 8}Q${w * 0.86} ${h * 0.5} ${cx + 10} ${cy}Z`, '#7a5533');
  for (let t = 0.06; t < 1; t += 0.05) { const y = cy + (h - 8 - cy) * t, x = (1 - t) ** 2 * cx + 2 * t * (1 - t) * w * 0.79 + t * t * w * 0.775; s += line(`M${n(x - 7 - 11 * t)} ${n(y)}q${n(8 + 10 * t)} 7 ${n(15 + 20 * t)} 1`, '#5f4126', 2.4); }
  [[-2.75, 96, 46], [-0.35, 96, 46], [-2.2, 92, 8], [-0.9, 92, 8], [-1.57, 86, 6], [2.75, 92, 62], [0.4, 92, 62], [-3.0, 104, 84], [-0.12, 104, 84]].forEach(([a, l, d], i) => { s += frond(cx, cy - 6, a, l, d, i % 2 ? '#3fae3d' : '#56c24a', i % 2 ? '#1f7a2c' : '#2b8f35', 0.24); });
  return s + el(cx - 9, cy + 2, 9, 10, '#5a3a1e') + el(cx + 9, cy + 4, 9, 10, '#6b4727') + el(cx + 6, cy + 1, 3, 3, '#a87a4c');
}
function crown(cx, cy, rx, ry, count, tones, spots) {
  let s = '';
  tones.forEach((c, k) => { for (let i = 0; i < count; i++) { const a = rnd(0, 6.283), r = Math.sqrt(rnd()) * (1 - k * 0.17); s += el(cx - k * rx * 0.1 + Math.cos(a) * rx * r, cy - k * ry * 0.16 + Math.sin(a) * ry * r, rx * rnd(0.13, 0.24) * (1 - k * 0.16), ry * rnd(0.13, 0.24) * (1 - k * 0.16), c); } });
  if (spots) for (let i = 0; i < spots[1]; i++) { const a = rnd(0, 6.283), r = Math.sqrt(rnd()); s += el(cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r, spots[2], spots[2], spots[0]); }
  return s;
}
function broad(w, h) {
  const b = h - 10; let s = shade(w * 0.58, b, 78, 9);
  s += path(`M${w * 0.5} ${b}Q${w * 0.55} ${h * 0.72} ${w * 0.42} ${h * 0.5}L${w * 0.5} ${h * 0.48}L${w * 0.57} ${h * 0.62}L${w * 0.7} ${h * 0.46}L${w * 0.77} ${h * 0.49}Q${w * 0.62} ${h * 0.72} ${w * 0.68} ${b}Z`, '#6a4526');
  s += path(`M${w * 0.6} ${b}Q${w * 0.59} ${h * 0.75} ${w * 0.72} ${h * 0.48}L${w * 0.77} ${h * 0.49}Q${w * 0.62} ${h * 0.72} ${w * 0.68} ${b}Z`, '#4d3019');
  return s + crown(w * 0.5, h * 0.32, w * 0.37, h * 0.23, 60, ['#1d5b25', '#2f7f32', '#4fa443', '#7cc45c']);
}
function blossom(w, h) {
  const b = h - 10; let s = shade(w * 0.5, b, 74, 8);
  s += twig(w * 0.5, b, -1.57, 74, 22, 5, '#5b3b2c', 0.62);
  return s + crown(w * 0.5, h * 0.33, w * 0.38, h * 0.24, 46, ['#9a4a78', '#c96a9c', '#e795bd', '#fbc6dc'], ['#fff0f6', 60, 2.4]);
}
function twig(x, y, a, len, wd, depth, c, spread) {
  if (!depth) return '';
  const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
  let s = line(`M${n(x)} ${n(y)}Q${n((x + ex) / 2 + rnd(-6, 6))} ${n((y + ey) / 2)} ${n(ex)} ${n(ey)}`, c, wd);
  for (const k of [-1, 1]) s += twig(ex, ey, a + k * spread * rnd(0.6, 1.15), len * rnd(0.62, 0.82), wd * 0.6, depth - 1, c, spread);
  return s;
}
const bare1 = (w, h) => { let s = shade(w * 0.5, h - 8, 50, 7) + line(`M${w / 2} ${h - 8}L${w / 2} 14`, '#6e4a2d', 10) + line(`M${w / 2 + 2} ${h - 8}L${w / 2 + 1} 40`, '#543519', 4); for (let y = 40; y < h - 70; y += 17) { const L = (y / h) * 42 + 8; for (const k of [-1, 1]) s += twig(w / 2, y + (k > 0 ? 8 : 0), -1.57 + k * 1.05, L * 0.62, 4.2, 3, '#6e4a2d', 0.45); } return s; };
const bare2 = (w, h) => shade(w * 0.45, h - 8, 58, 7) + twig(w * 0.42, h - 8, -1.45, 64, 19, 6, '#7d5a3a', 0.55);
const fern = (w, h) => { let s = shade(w / 2, h - 9, 96, 8); [[-2.95, 104, 34], [-0.2, 104, 34], [-2.6, 104, 10], [-0.55, 104, 10], [-2.2, 104, 0], [-0.95, 104, 0], [-1.75, 104, 0], [-1.38, 104, 0], [-1.57, 100, 0]].forEach(([a, l, d], i) => s += frond(w / 2, h - 22, a, l, d, i % 2 ? '#49b545' : '#36973a', i % 2 ? '#23762c' : '#1a6126', 0.26)); return s; };
const flowers = (w, h) => shade(w / 2, h - 9, 84, 8) + line(`M${w / 2} ${h - 10}l0 -40M${w / 2 - 6} ${h - 10}l-26 -44M${w / 2 + 6} ${h - 10}l28 -44`, '#54351d', 8) + crown(w / 2, h * 0.42, w * 0.36, h * 0.28, 48, ['#1f5f2a', '#318238', '#50a34a'], ['#ffd34d', 64, 3.6]) + crown(w / 2, h * 0.42, w * 0.34, h * 0.26, 0, [], ['#fff3c4', 40, 2.2]);
function cactus(w, h) {
  let s = shade(w / 2, h - 7, 104, 6);
  const pad = (x, y, r, tilt, c) => { let p = `<g transform="translate(${x} ${y}) rotate(${tilt})">` + el(0, -r, r * 0.68, r, c) + el(-r * 0.18, -r * 1.12, r * 0.36, r * 0.66, '#ffffff', 'opacity=".13"'); for (let i = 0; i < 9; i++) p += el(((i % 3) - 1) * r * 0.32, -r * (0.5 + 0.5 * Math.floor(i / 3)), 1.3, 1.3, '#e9efc0'); return p + '</g>'; };
  for (const [x, k] of [[46, 0.8], [118, 1], [190, 0.85]]) { const b = h - 8; s += pad(x - 14 * k, b - 26 * k, 17 * k, -34, '#3a7d45') + pad(x + 15 * k, b - 28 * k, 18 * k, 32, '#2f6e3b') + pad(x, b, 24 * k, 0, '#4b9455') + pad(x - 2, b - 44 * k, 17 * k, -8, '#57a660') + el(x - 2, b - 80 * k, 4.4 * k, 4.4 * k, '#e8577a'); }
  return s;
}
const stump = (w, h) => shade(w / 2, h - 9, 88, 8) + path(`M12 ${h - 8}Q46 ${h - 20} 54 44L142 44Q150 ${h - 22} ${w - 10} ${h - 8}Q${w * 0.74} ${h - 20} ${w * 0.62} ${h - 6}Q${w / 2} ${h - 18} ${w * 0.4} ${h - 6}Q${w * 0.26} ${h - 18} 12 ${h - 8}Z`, '#7b5533') + path(`M112 44L142 44Q150 ${h - 22} ${w - 10} ${h - 8}Q${w * 0.74} ${h - 20} ${w * 0.64} ${h - 8}Q116 88 112 44Z`, '#5b3c21') + line('M70 62L66 112M88 66L86 118M106 64L108 114', '#5b3c21', 3) + el(98, 44, 44, 15, '#d9b27c') + [33, 22, 11].map((r) => `<ellipse cx="98" cy="44" rx="${r}" ry="${n(r * 0.34)}" fill="none" stroke="#a97c48" stroke-width="2.4"/>`).join('');
function boulder(w, h, tops, c) {
  const b = h - 10; let s = shade(w / 2, b, w * 0.46, 9);
  const P = tops.map(([x, y]) => [x * w, y * b]), last = P.length - 1;
  s += poly([...P, [P[last][0], b], [P[0][0], b]], c[1]);
  for (let i = 0; i < last; i++) { const [x1, y1] = P[i], [x2, y2] = P[i + 1], mx = (x1 + x2) / 2 + rnd(-12, 12), my = Math.max(y1, y2) + (b - Math.max(y1, y2)) * rnd(0.3, 0.6); s += poly([[x1, y1], [x2, y2], [mx, my]], i < last / 2 ? c[0] : c[1]); s += poly([[x2, y2], [mx, my], [mx + rnd(-10, 20), b], [Math.min(x2 + 6, w - 4), b]], i < last / 2 - 1 ? c[1] : c[2]); }
  for (let i = 0; i < 7; i++) s += line(`M${n(rnd(0.2, 0.75) * w)} ${n(rnd(0.55, 0.85) * b)}l${n(rnd(6, 18))} ${n(rnd(4, 12))}`, c[2], 2.4);
  return s;
}
const stoneA = ['#b9a48c', '#93806c', '#6b5b4d'], stoneB = ['#a99fae', '#81788a', '#5b5464'], stoneC = ['#d8a878', '#b58353', '#865c37'];
function column(w, h) {
  const b = h - 8, m = w / 2; let s = shade(m, b, 92, 8);
  s += rect(18, b - 26, w - 36, 26, '#b8ad98', 3) + rect(30, b - 46, w - 60, 21, '#d5cbb6', 3) + rect(44, 52, w - 88, b - 97, '#e6ddc9');
  for (let i = 0; i < 6; i++) s += rect(50 + i * 18, 54, 7, b - 101, i > 3 ? '#b3a78f' : '#cbbfa8', 3);
  s += rect(w - 66, 52, 22, b - 97, '#8f8571', 0, 'opacity=".35"') + rect(34, 36, w - 68, 18, '#d5cbb6', 6) + rect(22, 12, w - 44, 25, '#efe7d5', 3) + rect(22, 30, w - 44, 7, '#b8ad98', 2);
  return s + line(`M60 ${b - 60}q18 -14 10 -40q-10 -26 8 -48`, '#4c9a4a', 5) + [[62, 64], [72, 84], [64, 108], [72, 130], [80, 146]].map(([x, y]) => el(x, b - y, 7, 5, '#5fb35a')).join('');
}

// ---- signs: made up, no maker or place in the world
function sign(w, h, face, wood) {
  const fh = h - 38; let s = shade(w / 2, h - 6, w * 0.42, 5);
  for (const x of wood ? [w * 0.2, w * 0.8] : [w * 0.14, w * 0.5, w * 0.86]) s += rect(x - 5, fh - 6, 10, h - fh, wood ? '#7a5230' : '#6d7480') + rect(x + 1, fh - 6, 4, h - fh, '#000', 0, 'opacity=".2"');
  s += rect(3, 5, w - 6, fh, wood ? '#8a5f38' : '#49505c', 6);
  return s + `<svg x="11" y="13" width="${w - 22}" height="${fh - 16}" viewBox="0 0 ${w - 22} ${fh - 16}">${face(w - 22, fh - 16)}</svg>` + (wood ? '' : [w * 0.25, w * 0.75].map((x) => line(`M${n(x)} 6q0 -5 9 -4`, '#49505c', 3)).join(''));
}
const sun = (x, y, r, c) => el(x, y, r, r, c);
const F = {
  beach: (w, h) => rect(0, 0, w, h, '#7fd4f0') + sun(w * 0.8, h * 0.28, 17, '#ffe066') + path(`M0 ${h * 0.6}q20 -14 40 0t40 0t40 0t40 0t40 0t40 0t40 0V${h}H0Z`, '#2a8fc4') + path(`M0 ${h * 0.82}q60 -16 ${w} 0V${h}H0Z`, '#f4d9a0') + text(w * 0.4, h * 0.48, 'BEACH', 40, '#0d3f66'),
  ices: (w, h) => rect(0, 0, w, h, '#fff1f6') + rect(w / 2 - 25, 16, 50, 82, '#ff6f91', 24) + rect(w / 2 - 25, 46, 50, 26, '#ffd166') + rect(w / 2 - 25, 72, 50, 26, '#59c3c3') + rect(w / 2 - 6, 98, 12, 26, '#d9a76a', 5) + rect(w / 2 - 17, 26, 7, 52, '#fff', 3, 'opacity=".5"') + text(w / 2, h - 11, 'ICES', 32, '#c2305a'),
  surf: (w, h) => rect(0, 0, w, h, '#a7743f') + [0.25, 0.5, 0.75].map((y) => line(`M0 ${h * y}H${w}`, '#7a5230', 3)).join('') + `<g transform="rotate(-24 ${w / 2} ${h * 0.42})">` + el(w / 2, h * 0.42, 86, 20, '#f7f3e3') + line(`M${w / 2 - 84} ${h * 0.42}h168`, '#e4572e', 6) + '</g>' + text(w / 2, h - 12, 'SURF', 38, '#fff6d8'),
  motel: (w, h) => rect(0, 0, w, h, '#1d2b53') + [[18, 18], [60, 30], [200, 16], [228, 40], [150, 14]].map(([x, y]) => sun(x, y, 2.2, '#fff')).join('') + text(w / 2 - 14, h * 0.62, 'MOTEL', 44, '#ff9ecb') + path(`M${w - 46} ${h * 0.34}h18v-13l22 23l-22 23v-13h-18z`, '#ffe066') + line(`M14 ${h - 14}H${w - 14}`, '#59c3ff', 5),
  bye: (w, h) => rect(0, 0, w, h, '#ffd166') + text(w * 0.6, h * 0.42, 'DRIVE', 38, '#3b2c5a') + text(w * 0.6, h * 0.78, 'GENTLY', 38, '#3b2c5a') + el(43, h * 0.62, 24, 17, '#6ba368') + el(66, h * 0.52, 10, 9, '#8cc084') + sun(69, h * 0.5, 2, '#222') + rect(25, h * 0.7, 9, 14, '#8cc084', 3) + rect(50, h * 0.7, 9, 14, '#8cc084', 3) + line(`M30 ${h * 0.56}q12 -10 26 0M38 ${h * 0.7}q6 -8 14 -2`, '#467a45', 3),
  oranges: (w, h) => rect(0, 0, w, h, '#fff8e7') + [[42, 0.64, 25], [86, 0.68, 23], [64, 0.38, 24]].map(([x, y, r]) => sun(x, h * y, r, '#f58a1f') + sun(x - 7, h * y - 8, 6, '#ffb765') + path(`M${x} ${h * y - r}q10 -13 21 -6q-6 11 -21 6z`, '#3e8e41')).join('') + text(w * 0.69, h * 0.45, 'FRESH', 34, '#2f6b32') + text(w * 0.69, h * 0.76, 'FRUIT', 34, '#d9690a'),
  sunset: (w, h) => rect(0, 0, w, h, '#4b2a6b') + rect(0, h * 0.28, w, h * 0.24, '#b0417a') + rect(0, h * 0.5, w, h * 0.2, '#f0725c') + `<clipPath id="s"><rect width="${w}" height="${h * 0.7}"/></clipPath><g clip-path="url(#s)">${sun(w / 2, h * 0.6, 46, '#ffd45e')}</g>` + rect(0, h * 0.7, w, h * 0.3, '#2b1a47') + poly([[w / 2 - 5, h * 0.7], [w / 2 + 5, h * 0.7], [w / 2 + 60, h], [w / 2 - 60, h]], '#6d6480') + line(`M${w / 2} ${h * 0.74}V${h}`, '#fff', 3, 'stroke-dasharray="7 8"'),
  lemonade: (w, h) => rect(0, 0, w, h, '#d6f2e4') + path(`M40 60h92l-12 124h-68z`, '#fdfdf5') + path('M45 92h82l-9 88h-64z', '#ffe45c') + el(86, 60, 46, 8, '#eef7f2') + line('M100 62L124 18', '#e4572e', 7) + sun(136, 74, 27, '#ffd92e') + sun(136, 74, 21, '#fff6b8') + [0, 1, 2, 3, 4, 5].map((i) => line(`M136 74l${n(Math.cos(i * 1.047) * 19)} ${n(Math.sin(i * 1.047) * 19)}`, '#ffd92e', 3)).join('') + text(w * 0.7, h * 0.52, 'ICE COLD', 35, '#1f7a5c') + text(w * 0.7, h * 0.76, 'LEMONS', 38, '#d9a400'),
  view: (w, h) => rect(0, 0, w, h, '#cfe8f7') + sun(w * 0.2, h * 0.22, 20, '#ffd45e') + poly([[0, h * 0.74], [w * 0.3, h * 0.26], [w * 0.58, h * 0.74]], '#6d8fb3') + poly([[w * 0.3, h * 0.26], [w * 0.37, h * 0.38], [w * 0.3, h * 0.36], [w * 0.23, h * 0.38]], '#fff') + poly([[w * 0.34, h * 0.74], [w * 0.68, h * 0.18], [w, h * 0.74]], '#4d7098') + poly([[w * 0.68, h * 0.18], [w * 0.76, h * 0.33], [w * 0.68, h * 0.3], [w * 0.61, h * 0.31]], '#fff') + rect(0, h * 0.72, w, h * 0.28, '#3b7d44') + text(w / 2, h * 0.92, 'VIEWPOINT', 36, '#fff'),
};

// ---- cars, seen from behind. turn -1 left, 1 right; up: going uphill, more of the deck shows
const wheel = (x, y, w, h) => rect(x, y, w, h, '#17181c', 2.5) + rect(x + w * 0.2, y + h * 0.18, w * 0.25, h * 0.6, '#3a3d45', 1);
function roadster(w, h, turn, up) {
  const m = w / 2, y = h - 23, sx = turn * 4; let s = shade(m, h - 3, m - 2, 3);
  s += wheel(6, h - 15, 14, 13) + wheel(w - 20, h - 15, 14, 13);
  const top = up ? y - 12 : y - 8;
  if (turn) s += poly([[turn < 0 ? w - 7 : 7, h - 20], [turn < 0 ? w - 2 : 2, h - 17], [turn < 0 ? w - 3 : 3, h - 9], [turn < 0 ? w - 8 : 8, h - 6]], '#8f1420');
  s += path(`M${m - 22 + sx * 1.6} ${top}L${m - 19 + sx * 2} ${top - 5}H${m + 19 + sx * 2}L${m + 22 + sx * 1.6} ${top}Z`, '#bfe3f2', 'opacity=".85"') + line(`M${m - 19 + sx * 2} ${top - 5}H${m + 19 + sx * 2}`, '#2a2d35', 1.6);
  for (const [k, c, c2] of [[-1, '#f4f4f0', '#2f6fd0'], [1, '#ffc93c', '#ffffff']]) { const x = m + k * 9.5 + sx * 1.2; s += rect(x - 5, top - 1, 10, 9, '#33405c', 3) + el(x, top - 4.5, 4.4, 4.8, c) + rect(x - 4.4, top - 6, 8.8, 2, c2); }
  s += path(`M9 ${y + 6}Q12 ${y - 3} ${m - 20 + sx} ${y - (up ? 5 : 3)}H${m + 20 + sx}Q${w - 12} ${y - 3} ${w - 9} ${y + 6}Z`, '#ef4550');
  s += path(`M5 ${y + 8}Q6 ${y + 3} 12 ${y + 2}H${w - 12}Q${w - 6} ${y + 3} ${w - 5} ${y + 8}V${h - 9}Q${w - 5} ${h - 6} ${w - 9} ${h - 6}H9Q5 ${h - 6} 5 ${h - 9}Z`, '#d1202f');
  s += rect(9, y + 2, w - 18, 2, '#ff8a8f', 1, 'opacity=".8"') + rect(24, y + 5, w - 48, 6, '#6d0d17', 2) + rect(m - 8, y + 5.5, 16, 5, '#f3ecd2', 1);
  for (const k of [-1, 1]) s += el(m + k * 27, y + 8, 3.8, 3.8, '#7d0f1a') + el(m + k * 27, y + 8, 2.6, 2.6, '#ffb03a') + el(m + k * 19, y + 8, 2.2, 2.2, '#ffe9c2');
  return s + rect(7, h - 11, w - 14, 4, '#22242b', 1.5) + el(m - 14, h - 6.5, 2.4, 1.8, '#9aa1ad') + el(m + 14, h - 6.5, 2.4, 1.8, '#9aa1ad');
}
function closed(w, h, c, dark, light, kind) {
  const m = w / 2, y = h * 0.52; let s = shade(m, h - 3, m - 3, 3) + wheel(7, h - 16, 14, 14) + wheel(w - 21, h - 16, 14, 14);
  const roof = kind === 'van' ? 3 : 6, rw = kind === 'bubble' ? 17 : kind === 'van' ? 29 : 21;
  s += path(`M${m - rw - 7} ${y + 2}Q${m - rw - 2} ${roof + 2} ${m - rw + 6} ${roof}H${m + rw - 6}Q${m + rw + 2} ${roof + 2} ${m + rw + 7} ${y + 2}Z`, c) + path(`M${m - rw} ${y - 1}Q${m - rw + 3} ${roof + 5} ${m - rw + 8} ${roof + 4}H${m + rw - 8}Q${m + rw - 3} ${roof + 5} ${m + rw} ${y - 1}Z`, '#2b3a4c') + poly([[m - rw + 7, y - 2], [m - rw + 13, roof + 5], [m - rw + 20, roof + 5], [m - rw + 14, y - 2]], '#6f8ba4');
  s += path(`M6 ${y + 8}Q7 ${y} 15 ${y - 1}H${w - 15}Q${w - 7} ${y} ${w - 6} ${y + 8}V${h - 10}Q${w - 6} ${h - 7} ${w - 10} ${h - 7}H10Q6 ${h - 7} 6 ${h - 10}Z`, c) + rect(12, y - 0.5, w - 24, 2, light, 1);
  s += rect(6, h - 14, w - 12, 4, dark, 1) + rect(m - 8, y + 7, 16, 6, '#f3ecd2', 1);
  if (kind === 'bubble') s += el(16, y + 9, 4.5, 5, '#c81e2c') + el(w - 16, y + 9, 4.5, 5, '#c81e2c') + line(`M${m - 14} ${y + 3}Q${m} ${y - 3} ${m + 14} ${y + 3}`, dark, 1.6);
  else if (kind === 'bar') s += rect(11, y + 5, w - 22, 4, '#c81e2c', 1.5) + rect(m - 9, y + 5, 18, 4, dark, 1);
  else s += rect(10, y + 4, 8, 11, '#c81e2c', 2) + rect(w - 18, y + 4, 8, 11, '#c81e2c', 2) + rect(11, y + 12, 6, 3, '#ffb03a');
  return s;
}
function lorry(w, h) {
  let s = shade(w / 2, h - 4, w / 2 - 3, 4) + wheel(10, h - 26, 22, 23) + wheel(w - 32, h - 26, 22, 23) + rect(6, 4, w - 12, h - 34, '#e8ecef', 3) + rect(6, 4, w - 12, 7, '#f9fbfc', 3);
  s += rect(12, 15, w / 2 - 15, h - 54, '#cfd6db', 2) + rect(w / 2 + 3, 15, w / 2 - 15, h - 54, '#cfd6db', 2) + rect(w / 2 - 6, 40, 3, 40, '#7e8890', 1) + rect(w / 2 + 3, 40, 3, 40, '#7e8890', 1);
  for (let i = 0; i < 6; i++) s += poly([[6 + i * 19, h - 37], [16 + i * 19, h - 37], [6 + i * 19 + 19 > w - 6 ? w - 6 : 22 + i * 19, h - 30], [Math.min(12 + i * 19, w - 6), h - 30]], i % 2 ? '#fff' : '#e4572e');
  return s + rect(6, h - 30, w - 12, 6, '#3a4048', 1) + rect(11, h - 24, 9, 5, '#c81e2c', 1) + rect(w - 20, h - 24, 9, 5, '#c81e2c', 1) + rect(w / 2 - 10, h - 23, 20, 7, '#f3ecd2', 1);
}
function pickup(w, h) {
  const m = w / 2; let s = shade(m, h - 3, m - 3, 4) + wheel(6, h - 27, 18, 24) + wheel(w - 24, h - 27, 18, 24);
  s += path(`M${m - 32} 34L${m - 26} 6H${m + 26}L${m + 32} 34Z`, '#e9a13b') + path(`M${m - 25} 30L${m - 21} 11H${m + 21}L${m + 25} 30Z`, '#2b3a4c') + [[-22, 12, '#7cb35a'], [-6, 15, '#98cf72'], [12, 13, '#6aa24c'], [25, 9, '#8fc569']].map(([x, r, c]) => el(m + x, 33, r, r * 0.8, c)).join('');
  return s + rect(9, 33, w - 18, 27, '#d98a22', 3) + rect(9, 33, w - 18, 4, '#f6bf66', 2) + rect(20, 41, w - 40, 14, '#b56d12', 2) + rect(11, 41, 7, 13, '#c81e2c', 1) + rect(w - 18, 41, 7, 13, '#c81e2c', 1) + rect(9, 60, w - 18, 5, '#c9ced4', 2) + rect(m - 9, 58, 18, 7, '#f3ecd2', 1);
}

let out = '';
out += at(5, 5, 215, 540, palm(215, 540)) + at(625, 5, 360, 360, broad(360, 360)) + at(1205, 5, 282, 295, blossom(282, 295)) + at(5, 555, 135, 332, bare1(135, 332)) + at(1205, 490, 150, 260, bare2(150, 260));
out += at(5, 1097, 240, 155, fern(240, 155)) + at(255, 1097, 232, 152, flowers(232, 152)) + at(929, 897, 235, 118, cactus(235, 118)) + at(995, 330, 195, 140, stump(195, 140)) + at(995, 5, 200, 315, column(200, 315));
out += at(1205, 760, 168, 248, boulder(168, 248, [[0.06, 0.8], [0.14, 0.45], [0.34, 0.16], [0.52, 0.04], [0.7, 0.14], [0.88, 0.5], [0.95, 0.84]], stoneB));
out += at(621, 897, 298, 140, boulder(298, 140, [[0.03, 0.72], [0.14, 0.32], [0.34, 0.08], [0.56, 0.2], [0.72, 0.12], [0.9, 0.42], [0.97, 0.78]], stoneA));
out += at(230, 280, 320, 220, boulder(320, 220, [[0.03, 0.62], [0.12, 0.22], [0.27, 0.1], [0.44, 0.24], [0.6, 0.06], [0.78, 0.2], [0.92, 0.36], [0.97, 0.75]], stoneC));
out += at(625, 375, 300, 170, sign(300, 170, F.beach)) + at(245, 1262, 215, 220, sign(215, 220, F.ices)) + at(5, 1262, 230, 220, sign(230, 220, F.surf, true)) + at(1205, 310, 268, 170, sign(268, 170, F.motel)) + at(5, 897, 298, 190, sign(298, 190, F.bye)) + at(488, 555, 298, 190, sign(298, 190, F.oranges)) + at(313, 897, 298, 190, sign(298, 190, F.sunset)) + at(230, 5, 385, 265, sign(385, 265, F.lemonade)) + at(150, 555, 328, 282, sign(328, 282, F.view));
out += at(1365, 490, 122, 144, lorry(122, 144)) + at(1365, 644, 100, 78, pickup(100, 78));
out += at(1383, 760, 88, 55, closed(88, 55, '#5fb7b0', '#2f6f6a', '#a9e0da', 'van')) + at(1383, 825, 80, 59, closed(80, 59, '#f2c230', '#8a6a10', '#ffe58a', 'bubble')) + at(1383, 894, 80, 57, closed(80, 57, '#7a5cc4', '#3d2b70', '#b7a2ee', 'bar')) + at(1205, 1018, 80, 56, closed(80, 56, '#2f7fd6', '#163f70', '#8fc2f7', 'bar'));
out += at(995, 480, 80, 41, roadster(80, 41, -1)) + at(1085, 480, 80, 41, roadster(80, 41, 0)) + at(995, 531, 80, 41, roadster(80, 41, 1)) + at(1383, 961, 80, 45, roadster(80, 45, -1, true)) + at(1295, 1018, 80, 45, roadster(80, 45, 0, true)) + at(1385, 1018, 80, 45, roadster(80, 45, 1, true));
console.log(`<svg xmlns="http://www.w3.org/2000/svg" width="1500" height="1500" viewBox="0 0 1500 1500">\n${out}</svg>`);
