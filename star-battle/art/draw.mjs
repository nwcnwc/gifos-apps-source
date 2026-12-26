// The pictures of Star Battle, drawn for this app. node draw.mjs <out dir> writes one SVG for each picture; the PNGs in ../vendor/img are those
// in 256 colours. Sheets keep the cell order the game reads (four frames in a row, the blast four by four); planets keep their size, for it sets
// their speed. letters.json holds the outlines of the few Fredoka letters in the logo (Fredoka is under the OFL).
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
const out = process.argv[2], f = (n) => +n.toFixed(2), INK = '#1d2140', O = `stroke="${INK}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"`;
mkdirSync(out, { recursive: true });
const save = (name, w, h, vw, vh, body) => writeFileSync(out + '/' + name + '.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${vw} ${vh}">${body}</svg>`);
const rnd = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const P = (d, c, o = O) => `<path d="${d}" fill="${c}" ${o}/>`, C = (x, y, r, c, o = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${c}" ${o}/>`;

// ---- ships: 80 x 80 a frame, nose to the right; the flame flickers over the four frames
const flame = (k, y = 44, x = 14, s = 1) => { const l = [13, 9, 14, 7][k] * s, w = [7, 6, 6.4, 5.4][k] * s; return P(`M${x} ${y - w} Q${f(x - l)} ${y - w * .5} ${f(x - l - 1)} ${y} Q${f(x - l)} ${y + w * .5} ${x} ${y + w} Z`, '#ff8a2b', '') + P(`M${x} ${f(y - w * .55)} Q${f(x - l * .55)} ${y} ${x} ${f(y + w * .55)} Z`, '#fff0a6', ''); };
const robot = (x, y, look, c) => `<g transform="translate(${x} ${y})">` + P('M0 -9 V-13', 'none') + C(0, -13.4, 1.9, '#ff5d6c') + `<rect x="-8.4" y="-9" width="16.8" height="14" rx="5.4" fill="${c}" ${O}/><rect x="-5.8" y="-6" width="11.6" height="7" rx="3.4" fill="${INK}"/>` + C(-2.4 + look, -2.5, 1.6, '#7df3ff') + C(2.8 + look, -2.5, 1.6, '#7df3ff') + '</g>';
const yellow = (k, friend) => { const b = [0, 1, 1.6, .8][k]; return flame(k) + `<g transform="translate(0 ${b * .5})">`
  + P('M22 34 L12 20 Q22 18 34 30 Z', friend ? '#3f86e8' : '#ff7a3c') + P('M22 55 L11 66 Q24 69 38 57 Z', friend ? '#2f6cc4' : '#e0602a')
  + P('M31 31 Q32 13 46 13 Q60 13 61 32 Z', '#bfeaff') + robot(46, 28, 1.6, '#e8edf6') + P('M36.4 27 Q37.6 18.6 43 17.4', 'none', 'stroke="#fff" stroke-width="2.6" stroke-linecap="round"')
  + P('M15 36 Q32 28 54 30 Q70 33 76 44 Q68 57 46 59 Q26 60 15 53 Q11 44 15 36 Z', '#ffc93c') + P('M13.6 47 Q40 54 75 44.6 Q68 57 46 59 Q26 60 15 53 Q13.6 50 13.6 47 Z', '#f0a41f', '') + P('M20 37.4 Q34 32.4 50 33.6', 'none', 'stroke="#ffeaa3" stroke-width="3" stroke-linecap="round"')
  + (friend ? P('M43 53.6 C34 47.4 36.4 40.6 40.2 40.6 Q42.4 40.8 43 43 Q43.6 40.8 45.8 40.6 C49.6 40.6 52 47.4 43 53.6 Z', '#fff', `stroke="${INK}" stroke-width="1.8"`) : P('M30 40 H46 M30 46.4 H40', 'none', 'stroke="#1d2140" stroke-width="2.6" stroke-linecap="round"'))
  + P('M15 36 Q32 28 54 30 Q70 33 76 44 Q68 57 46 59 Q26 60 15 53 Q11 44 15 36 Z', 'none') + '</g>'; };
const red = (k) => { const b = [0, 1, 1.6, .8][k], open = [0, 1.4, 2.4, 1.2][k]; return flame(k, 42, 15, .8) + `<g transform="translate(0 ${b * .5})">`
  + P('M30 32 L20 9 Q40 14 50 30 Z', '#b3213c') + P(`M30 54 L20 ${75} Q40 71 50 55 Z`, '#8d1832')
  + P('M14 32 Q34 20 54 30 L77 37 L62 43 L77 50 L54 56 Q34 65 14 53 Q9 42 14 32 Z', '#e23b4b') + P('M11.6 44 Q34 54 60 47 L77 50 L54 56 Q34 65 14 53 Q12 48 11.6 44 Z', '#b9263d', '')
  + P(`M60 43 L77 ${f(37 - open)} M60 43 L77 ${f(50 + open)}`, 'none') + P('M18 33 Q32 25.6 46 29.6', 'none', 'stroke="#ff8d90" stroke-width="3" stroke-linecap="round"')
  + `<ellipse cx="42" cy="41.6" rx="10.4" ry="9" fill="#fff4d6" ${O}/>` + C(45.4, 42.4, 4.4, INK) + C(47, 40.8, 1.4, '#fff') + P('M30 32 L53 37.6', 'none', `stroke="${INK}" stroke-width="4.4" stroke-linecap="round"`)
  + P('M14 32 Q34 20 54 30 L77 37 L62 43 L77 50 L54 56 Q34 65 14 53 Q9 42 14 32 Z', 'none') + '</g>'; };
const strip = (name, draw, flip) => save(name, 640, 160, 320, 80, [0, 1, 2, 3].map((k) => `<svg x="${k * 80}" width="80" height="80" viewBox="0 0 80 80"><g${flip ? ' transform="translate(80 0) scale(-1 1)"' : ''}>${draw(k)}</g></svg>`).join(''));
strip('player', (k) => yellow(k, false)); strip('friend', (k) => yellow(k, true), true); strip('enemy', red, true);

// ---- rocks, shown turning
const blob = (r, n, R, wob) => { const p = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, q = R * (1 - wob * r()); p.push([40 + q * Math.cos(a), 40 + q * Math.sin(a)]); } let d = ''; for (let i = 0; i < n; i++) { const [x, y] = p[i], [u, v] = p[(i + 1) % n]; d += (i ? ' Q' : `M${f((p[n - 1][0] + x) / 2)} ${f((p[n - 1][1] + y) / 2)} Q`) + `${f(x)} ${f(y)} ${f((x + u) / 2)} ${f((y + v) / 2)}`; } return d + ' Z'; };
[['#a8765a', '#855641', '#c99a78'], ['#8b93ad', '#69708c', '#b1b8ce'], ['#7d6bab', '#5e4e8a', '#a493d0'], ['#6aa3a0', '#4a7f7e', '#94c7c3']].forEach(([c, d, l], i) => { const r = rnd(41 + i * 7), sh = blob(r, 8, 38, .2); let b = `<clipPath id="k"><path d="${sh}"/></clipPath><g clip-path="url(#k)"><rect width="80" height="80" fill="${c}"/>` + C(56, 58, 34, d, 'opacity=".55"') + P('M12 34 Q18 16 38 12', 'none', `stroke="${l}" stroke-width="5" stroke-linecap="round"`);
  for (const [x, y, q] of [[[30, 36, 8], [52, 50, 6], [50, 24, 4], [27, 56, 4]], [[48, 34, 9], [27, 44, 5], [40, 59, 5]], [[34, 32, 6], [54, 38, 5], [38, 54, 8]], [[50, 44, 9], [29, 30, 6], [30, 55, 5]]][i]) b += C(x, y, q, d) + C(x + q * .18, y + q * .22, q * .72, c, 'opacity=".5"'); save('meteorites_' + (i + 1), 170, 170, 80, 80, b + '</g>' + P(sh, 'none')); });

// ---- shots, fuel
const shot = (name, a, b, flip) => save(name, 160, 80, 80, 40, `<g${flip ? ' transform="translate(80 0) scale(-1 1)"' : ''}>` + P('M4 20 L46 8 Q76 8 76 20 Q76 32 46 32 Z', a, '') + P('M20 20 L50 13 Q69 13 69 20 Q69 27 50 27 Z', b, '') + P('M42 20 Q50 17 62 18.4', 'none', 'stroke="#fff" stroke-width="4" stroke-linecap="round"') + '</g>');
shot('playerBullet', '#2b8cff', '#8fe4ff'); shot('enemyBullet', '#ff3d6e', '#ffc2a8', true);
save('fuel2', 128, 128, 64, 64, P('M23 14 V7.6 H38 V14', '#5a6582') + `<rect x="11" y="13" width="42" height="46" rx="9" fill="#33b679" ${O}/>` + P('M12.4 44 H51.6 V50 Q51.6 57.6 44 57.6 H20 Q12.4 57.6 12.4 50 Z', '#25935f', '') + P('M18 20 V38', 'none', 'stroke="#8ce8bb" stroke-width="4" stroke-linecap="round"') + P('M32 23 Q42 35 42 42 A10 10 0 0 1 22 42 Q22 35 32 23 Z', '#fff3c4') + P('M27.6 42 A4.6 4.6 0 0 0 32 46.6', 'none', 'stroke="#f0a41f" stroke-width="3" stroke-linecap="round"') + `<rect x="11" y="13" width="42" height="46" rx="9" fill="none" ${O}/>`);

// ---- the blast: a flash, a ball of fire that breaks into puffs, sparks, smoke
{ const r = rnd(9), puffs = Array.from({ length: 11 }, (_, i) => ({ a: i / 11 * 6.283 + r() * .5, d: .55 + r() * .45, s: .6 + r() * .5 })), sparks = Array.from({ length: 12 }, (_, i) => ({ a: i / 12 * 6.283 + r() * .4, v: .75 + r() * .35 })); let b = '';
  for (let k = 0; k < 16; k++) { const t = k / 15, grow = 1 - Math.pow(1 - Math.min(1, t * 1.6), 2), fade = Math.max(0, 1 - Math.max(0, t - .28) / .72); let g = '';
    const layer = (col, m, dx, cut) => { if (fade * m < cut) return; for (const p of puffs) { const R = (9 + 1.5 * grow) * p.s * m * Math.sqrt(fade); if (R > .5) g += C(32 + Math.cos(p.a) * p.d * 19 * grow + dx, 32 + Math.sin(p.a) * p.d * 19 * grow + dx, R, col); } if (t < .5) g += C(32, 32, (8 + 14 * grow) * m * (1 - t * 1.4), col); };
    layer('#5b2a4a', 1.18, 0, 0); if (t < .8) layer(t < .5 ? '#ff6a2b' : '#c23b3b', 1 - t * .35, -.4, 0); if (t < .6) layer('#ffb52e', .74 - t * .5, -.8, 0); if (t < .36) layer('#fff3b8', .5 - t, -1, 0); if (k < 2) g += C(32, 32, 15 - k * 4, '#ffffff');
    if (t < .8) for (const s of sparks) { const q = 8 + 24 * s.v * grow, e = q + 4 * (1 - t); g += P(`M${f(32 + Math.cos(s.a) * q)} ${f(32 + Math.sin(s.a) * q)} L${f(32 + Math.cos(s.a) * Math.min(30.5, e))} ${f(32 + Math.sin(s.a) * Math.min(30.5, e))}`, 'none', `stroke="${t < .4 ? '#ffe27a' : '#ff8a4a'}" stroke-width="${f(2 * (1 - t))}" stroke-linecap="round"`); }
    b += `<svg x="${k % 4 * 64}" y="${(k >> 2) * 64}" width="64" height="64" viewBox="0 0 64 64">${g}</svg>`; }
  save('boom', 512, 512, 256, 256, b); }

// ---- planets, far behind the ships: 100 x 100 inside, the size of the file is the old one
const ball = (R, c, sh, inside, cx = 50, cy = 50) => `<clipPath id="b"><circle cx="${cx}" cy="${cy}" r="${R}"/></clipPath><g clip-path="url(#b)"><rect width="100" height="100" fill="${c}"/>${inside}<path d="M${cx - R * .2} ${cy - R * 1.1} A${R * 1.06} ${R * 1.06} 0 0 1 ${cx - R * .9} ${cy + R * .9} L${cx + R * 1.2} ${cy + R * 1.2} V${cy - R * 1.2} Z" fill="${sh}" opacity=".0"/><path d="M${cx + R * .35} ${cy - R} A${R * 1.05} ${R * 1.05} 0 0 1 ${cx - R * .75} ${cy + R * .72} A${R * 1.02} ${R * 1.02} 0 0 0 ${cx + R * .35} ${cy - R} Z" fill="${sh}" opacity=".38"/></g>`;
const bands = (list) => list.map(([y, h, c, w = 4]) => P(`M-5 ${y} Q25 ${y + w} 50 ${y} T105 ${y} V${y + h} Q75 ${y + h + w} 50 ${y + h} T-5 ${y + h} Z`, c, '')).join('');
const spots = (seed, n, c, lo, hi) => { const r = rnd(seed); return Array.from({ length: n }, () => C(8 + r() * 84, 8 + r() * 84, lo + r() * (hi - lo), c)).join(''); };
const isles = (seed, n, c, R) => { const r = rnd(seed); return Array.from({ length: n }, () => `<g transform="translate(${f(r() * 100 - 40)} ${f(r() * 100 - 40)}) rotate(${f(r() * 90)} 40 40) scale(1 ${f(.5 + r() * .4)})">${P(blob(r, 7, R, .55), c, '')}</g>`).join(''); };
const ring = (c1, c2, front, rx = 48, ry = 13, a = -18) => { const arc = front ? 1 : 0; return `<g transform="rotate(${a} 50 50)" fill="none" stroke-linecap="butt"><path d="M${50 - rx + 3} 50 A${rx - 3} ${ry} 0 0 ${front ? 0 : 1} ${50 + rx - 3} 50" stroke="${c1}" stroke-width="5"/><path d="M${50 - rx + 9} 50 A${rx - 9} ${ry - 3.6} 0 0 ${front ? 0 : 1} ${50 + rx - 9} 50" stroke="${c2}" stroke-width="2.6"/></g>`; };
const PLANETS = [
  [512, 512, ball(48, '#2f6f8f', '#0d2436', isles(3, 7, '#58b58a', 20) + P('M-5 0 H105 V9 Q50 17 -5 9 Z', '#dff3f7', ''))],
  [384, 385, ball(48, '#c9793f', '#4a1f1f', bands([[8, 9, '#e3a45f'], [24, 6, '#a85a34'], [36, 13, '#efc083'], [56, 7, '#a85a34'], [69, 9, '#e3a45f'], [86, 14, '#93482f']]) + `<ellipse cx="66" cy="60" rx="10" ry="5" fill="#f6dcb0"/>`)],
  [47, 49, ball(46, '#8a7fd0', '#2a2360', spots(5, 6, '#6c60b5', 5, 11))],
  [403, 322, ring('#7fb4e8', '#5488c9', false, 50, 14) + ball(31, '#3f62c9', '#101c55', bands([[26, 7, '#5f86e6'], [44, 5, '#3151aa'], [58, 9, '#5f86e6']])) + ring('#a9d0f5', '#6f9fdc', true, 50, 14)],
  [403, 232, ring('#b98d6a', '#8a6248', false, 58, 9, -8) + ball(33, '#e2b04a', '#5a3214', bands([[24, 6, '#f0cb77'], [38, 5, '#c98f35'], [52, 9, '#f0cb77'], [69, 6, '#c98f35']])) + ring('#dcb48e', '#a87c5c', true, 58, 9, -8)],
  [380, 380, ball(48, '#7d9c4c', '#23371d', spots(11, 9, '#668239', 4, 12) + spots(23, 5, '#a4be6c', 3, 7))],
  [44, 46, ball(46, '#4ab0b8', '#0f3c4a', bands([[20, 10, '#7fd3d3'], [50, 9, '#7fd3d3'], [74, 8, '#338f99']]))],
  [384, 385, ball(48, '#b7414e', '#3c0f27', spots(31, 10, '#94303f', 4, 11) + P('M8 62 Q34 50 52 60 T98 54', 'none', 'stroke="#7d2436" stroke-width="3" stroke-linecap="round"') + P('M-5 95 Q50 84 105 95 V105 H-5 Z', '#f0d9d2', ''))],
  [47, 48, ball(46, '#d8c39a', '#5c4630', spots(8, 6, '#bba275', 5, 11))],
  [47, 48, ball(46, '#e88f6a', '#6b2a33', bands([[22, 9, '#f6bd8f'], [48, 11, '#c96a52'], [74, 8, '#f6bd8f']]))],
  [45, 45, ball(46, '#d7dde8', '#4c5875', spots(14, 7, '#b3bccd', 5, 11))],
  [368, 368, ball(48, '#8d86a8', '#2b2740', spots(47, 12, '#746d90', 3, 11) + spots(52, 5, '#a8a2c1', 2, 5))],
];
PLANETS.forEach(([w, h, b], i) => { const k = Math.max(w, h), vw = 100 * (i === 3 ? 1.06 : i === 4 ? 1.2 : 1), vh = vw * h / w; save('star_' + (i + 1), w, h, f(vw), f(vh), `<g transform="translate(${f(vw / 2 - 50)} ${f(vh / 2 - 50)})">${b}</g>`); });

// ---- the bar: round buttons and small signs
const button = (name, body) => save(name, 128, 128, 64, 64, C(32, 32, 28.6, '#3f4fd0', O) + P('M8.4 38 A24.6 24.6 0 0 0 55.6 38 A26 26 0 0 1 8.4 38 Z', '#2b379c', '') + body);
const W = 'stroke="#fff" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"', horn = P('M16 27 H22.6 L32 19 V45 L22.6 37 H16 Z', '#fff', 'stroke="#fff" stroke-width="3" stroke-linejoin="round"');
button('speaker', horn + P('M38.6 26.4 Q42 32 38.6 37.6 M44.6 21.6 Q51 32 44.6 42.4', 'none', W)); button('mute', horn + P('M40 26.6 L50 37.4 M50 26.6 L40 37.4', 'none', W));
button('pause', P('M25 21.6 V42.4 M39 21.6 V42.4', 'none', 'stroke="#fff" stroke-width="7" stroke-linecap="round"')); button('play', P('M25.6 20.6 L45 32 L25.6 43.4 Z', '#fff', 'stroke="#fff" stroke-width="4" stroke-linejoin="round"'));
const A = P('M14.6 43.6 L25 19.6 L35.4 43.6 M18.6 35.6 H31.4', 'none', W); button('a+', A + P('M39.4 30 H51 M45.2 24.2 V35.8', 'none', W)); button('a-', A + P('M39.4 30 H51', 'none', W));
save('score', 194, 186, 97, 93, P('M48.5 7 Q51 7 52.6 10.6 L61.6 31 L84 33.4 Q91 34.6 86 39.8 L69.6 54.4 L74.4 76.4 Q75 83.4 68.4 80.4 L48.5 69 L28.6 80.4 Q22 83.4 22.6 76.4 L27.4 54.4 L11 39.8 Q6 34.6 13 33.4 L35.4 31 L44.4 10.6 Q46 7 48.5 7 Z', '#ffc93c', `stroke="${INK}" stroke-width="4.4" stroke-linejoin="round"`) + P('M40 32 Q44 20 48.5 15', 'none', 'stroke="#fff1b8" stroke-width="4.4" stroke-linecap="round"'));
save('time3', 120, 129, 40, 43, `<rect x="16" y="2.4" width="8" height="5" rx="1.6" fill="#7b88a8" stroke="${INK}" stroke-width="1.8"/>` + P('M31 10.6 L34 7.6', 'none', `stroke="${INK}" stroke-width="3" stroke-linecap="round"`) + C(20, 24, 16, '#4bb8c9', `stroke="${INK}" stroke-width="2"`) + C(20, 24, 11.6, '#fff') + P('M20 24 L20 12.6 A11.4 11.4 0 0 1 29.9 29.7 Z', '#ffd98a', '') + P('M20 16 V24 L25 27', 'none', `stroke="${INK}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"`));

// ---- the logo: the name before a ringed planet
{ const L = JSON.parse(readFileSync(new URL('./letters.json', import.meta.url), 'utf8')); const word = (t, x, y, s, gap = 14) => { let w = 0; for (const c of t) w += L[c][0] + gap; w -= gap; let cx = x - w * s / 2, o = ''; for (const c of t) { o += `<path transform="translate(${f(cx)} ${y}) scale(${s} ${-s})" d="${L[c][1]}"/>`; cx += (L[c][0] + gap) * s; } return o; };
  const T = word('STAR', 109.5, 70, .066) + word('BATTLE', 109.5, 122, .053); save('logo-01', 657, 459, 219, 153, `<g transform="translate(34.5 1.5) scale(1.5)">` + ring('#6fd0e8', '#3d8fc0', false, 60, 15, -14) + ball(42, '#4a55c8', '#161a55', bands([[14, 9, '#6f7bea'], [34, 7, '#3641a8'], [58, 11, '#6f7bea'], [80, 10, '#3641a8']])) + ring('#a6ecf7', '#5cb7dd', true, 60, 15, -14) + '</g>'
    + `<g fill="${INK}" stroke="${INK}" stroke-width="150" stroke-linejoin="round">${T}</g><g fill="#e8842a" transform="translate(0 3)">${T}</g><g fill="#ffd34d">${T}</g>`); }

// ---- the moving icon: twelve frames, the yellow ship hits a red one
if (process.argv[3] === 'icon') { const r = rnd(77), dots = Array.from({ length: 26 }, () => [r() * 128, r() * 128, .5 + r() * 1.1]); const boom = (k) => { const g = k / 5, q = 1 - (1 - g) * (1 - g); let b = ''; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, d = 5 + 19 * q, R = 9 * (1 - g * .8); b += C(Math.cos(a) * d, Math.sin(a) * d, R, i % 2 ? '#ff6a2b' : '#ffb52e'); } return b + (k < 3 ? C(0, 0, 14 - k * 4, '#fff3b8') : ''); };
  for (let k = 0; k < 12; k++) { const hit = k >= 7, sx = 62 + k * 5.6; save('ic' + k, 384, 384, 128, 128, `<clipPath id="r"><rect x="7" y="7" width="114" height="114" rx="20"/></clipPath><g clip-path="url(#r)"><rect width="128" height="128" fill="#1b1f4b"/>` + dots.map(([x, y, q]) => C(((x - k * q * 10.67 * (q > 1 ? 2 : 1)) % 128 + 128) % 128, y, q, '#c9d4ff')).join('') + `<g transform="translate(72 84) scale(.62)">` + ring('#6fd0e8', '#3d8fc0', false, 60, 15, -14) + ball(40, '#4a55c8', '#161a55', bands([[14, 9, '#6f7bea'], [34, 7, '#3641a8'], [58, 11, '#6f7bea']])) + ring('#a6ecf7', '#5cb7dd', true, 60, 15, -14) + '</g>'
    + (hit ? `<g transform="translate(97 56)">${boom(k - 7)}</g>` : `<g transform="translate(${f(134 - k * .7)} ${f(23 + Math.sin(k) * 1)}) scale(-.8 .8)">${red(k % 4)}</g><svg x="${f(sx - 16)}" y="51" width="24" height="12" viewBox="0 0 80 40">` + P('M4 20 L46 8 Q76 8 76 20 Q76 32 46 32 Z', '#2b8cff', '') + P('M20 20 L50 13 Q69 13 69 20 Q69 27 50 27 Z', '#c9f3ff', '') + '</svg>')
    + `<g transform="translate(5 ${f(25 + Math.sin(k / 12 * 6.283) * 2)}) scale(.72)">${yellow(k % 4, false)}</g></g>`); } }
