// Delta's pictures, drawn for this app. node draw.mjs <out dir> writes the SVG sheets; the PNGs beside this file are those at 4 times
// their size (ART in vendor.mjs), in 256 colours. Every place on a sheet is the one the game asks for (cfg.sprites in vendor/delta.js).
import { writeFileSync } from 'node:fs';
const out = process.argv[2], f = (n) => +n.toFixed(2);
let seed = 5; const R = (a = 1, b = 0) => { seed = (seed * 16807) % 2147483647; return b + (a - b) * (seed / 2147483647); };
const at = (x, y, w, h, body) => `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
const sheet = (name, w, h, body) => writeFileSync(out + '/' + name + '.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 4}" height="${h * 4}" viewBox="0 0 ${w} ${h}"><defs>
<linearGradient id="hull" x2="0" y2="1"><stop stop-color="#fff6e6"/><stop offset=".5" stop-color="#ffb45e"/><stop offset="1" stop-color="#d9542b"/></linearGradient>
<linearGradient id="wing" x2="1" y2="0"><stop stop-color="#7a2d4f"/><stop offset="1" stop-color="#ff7a4a"/></linearGradient>
<radialGradient id="glass" cx=".35" cy=".25"><stop stop-color="#e9fffb"/><stop offset=".6" stop-color="#2fc9b6"/><stop offset="1" stop-color="#0b6f73"/></radialGradient>
<linearGradient id="fire"><stop stop-color="#ff4fa0" stop-opacity="0"/><stop offset=".55" stop-color="#ff7ab8"/><stop offset="1" stop-color="#fff3d0"/></linearGradient>
<radialGradient id="pod" cx=".4" cy=".25"><stop stop-color="#ffe0f2"/><stop offset=".5" stop-color="#ff6fae"/><stop offset="1" stop-color="#8c1f62"/></radialGradient>
<radialGradient id="bug" cx=".4" cy=".3"><stop stop-color="#efffc0"/><stop offset=".5" stop-color="#8fd13f"/><stop offset="1" stop-color="#2c6a24"/></radialGradient>
</defs>${body}</svg>`);

// --- the ship, seen from the side, rolling a little: the near wing goes from low to high ---
const ship = (r) => { const k = [5.2, 3.4, 1.2, -1.8, -4.6][r];
  return `<path d="M5 ${f(8 - k * .55)} L1.5 ${f(8 - k * 1.05 - 1)} L10 ${f(7 - k * .2)} Z" fill="#7a2d4f"/><rect x=".6" y="6.4" width="4" height="3.6" rx="1" fill="#4b3350"/>
  <path d="M3 8.2 Q4 4.6 12 4.4 Q23 4 31.4 8.6 Q23 12.4 12 12 Q4 11.8 3 8.2 Z" fill="url(#hull)" stroke="#6b2438" stroke-width=".5"/><path d="M15.5 4.6 Q20 2.4 25 6.3 Q20 7.8 15.5 7.2 Z" fill="url(#glass)" stroke="#0b5257" stroke-width=".4"/>
  <path d="M6 9 L18 8.8 L9 ${f(8.8 + k)} L3.6 ${f(8.8 + k * 1.05)} Z" fill="url(#wing)" stroke="#5a1f3d" stroke-width=".45" stroke-linejoin="round"/><path d="M22 9.6 L29 8.9" stroke="#fff" stroke-width=".6" opacity=".7"/>`; };
const plume = (L, i) => `<path d="M32 11.5 Q25 ${9 + i % 2} ${f(32 - L)} 16 Q25 ${23 - i % 2} 32 20.5 Z" fill="url(#fire)"/><path d="M32 13.6 Q28 13 ${f(32 - L * .5)} 16 Q28 19 32 18.4 Z" fill="#fffbe8"/>`;
// --- an explosion: a star that opens, then a ring of embers ---
const star = (c, r1, r2, n, col, rot = 0) => `<polygon points="${Array.from({ length: n * 2 }, (_, i) => { const a = Math.PI * i / n + rot, r = i % 2 ? r2 : r1; return f(c + r * Math.cos(a)) + ',' + f(c + r * Math.sin(a)); }).join(' ')}" fill="${col}"/>`;
const boom = (i, s) => { const c = s / 2, t = i / 5; if (i < 3) return star(c, c * .98, c * .55, 9, '#ff5a3c', i) + star(c, c * .76, c * .42, 8, '#ffb52e', i * .7) + `<circle cx="${c}" cy="${c}" r="${f(c * (.42 - i * .06))}" fill="#fffbe0"/>`;
  let o = i < 5 ? `<circle cx="${c}" cy="${c}" r="${f(c * (.5 + t * .25))}" fill="none" stroke="#ff8a3c" stroke-width="${f(5 - i)}" opacity=".6"/>` : ''; for (let k = 0; k < 11; k++) { const a = k * .571 + i, d = c * (.35 + t * .52) * R(1.05, .75); o += `<circle cx="${f(c + d * Math.cos(a))}" cy="${f(c + d * Math.sin(a))}" r="${f(3.4 - i * .5 + R(.5))}" fill="${['#ffd35c', '#ff8a3c', '#c2486a'][k % 3]}" opacity="${f(1.25 - t * .6)}"/>`; } return o; };
sheet('sprites', 268, 328, [0, 1, 2, 3, 4].map((r) => at(101 + r * 33, 1, 32, 16, ship(r))).join('') + [11, 17, 23, 30].map((L, i) => at(134 + i * 33, 18, 32, 32, plume(L, i))).join('')
  + [[247, 302, 18], [217, 296, 28], [182, 294, 32], [146, 294, 32], [109, 294, 32], [72, 294, 32]].map(([x, y, s], i) => at(x, y, s, s, boom(i, s))).join(''));
sheet('life', 32, 16, ship(0));

// --- 1: a crystal that spins; four edges, a quarter turn in 12 frames ---
const crystal = (i) => { const a0 = Math.PI / 2 * i / 12, P = [0, 1, 2, 3].map((k) => a0 + k * Math.PI / 2).map((a) => ({ x: 8 + 6.6 * Math.sin(a), z: Math.cos(a), a })); let o = '';
  for (let k = 0; k < 4; k++) { const p = P[k], q = P[(k + 1) % 4], face = Math.cos((p.a + (k === 3 ? P[0].a + 2 * Math.PI : q.a)) / 2); if (face <= .02) continue; const l = Math.round(34 + 40 * face), side = Math.sin((p.a + (k === 3 ? P[0].a + 2 * Math.PI : q.a)) / 2) > 0 ? -8 : 6;
    o += `<path d="M8 .6 L${f(p.x)} 7.2 L${f(q.x)} 7.2 Z" fill="hsl(265 85% ${l + side + 8}%)"/><path d="M8 15.4 L${f(p.x)} 7.2 L${f(q.x)} 7.2 Z" fill="hsl(275 75% ${l + side - 10}%)"/>`; }
  return o + `<ellipse cx="8" cy="7.2" rx="2" ry="1.5" fill="#ffe9a8" opacity=".9"/>`; };
// --- 2: a bug that beats its wings ---
const bug = (i) => { const w = [1, .72, .38, .72][i], wing = (s) => `<g transform="translate(16 15) scale(${s} 1)"><path d="M2 -1 Q${f(8 + 7 * w)} ${f(-15 * w)} ${f(9 + 6 * w)} ${f(-3 * w)} Q${f(12 * w + 2)} 5 2 2 Z" fill="#bff3ff" opacity=".85" stroke="#3b93b5" stroke-width=".7"/><path d="M2 2 Q${f(10 * w + 3)} 5 ${f(8 * w + 3)} 11 Q5 11 2 5 Z" fill="#7fd6ee" opacity=".85" stroke="#3b93b5" stroke-width=".7"/></g>`;
  return wing(1) + wing(-1) + `<path d="M12.5 5 Q10 1.5 7.5 2 M19.5 5 Q22 1.5 24.5 2" stroke="#2c6a24" stroke-width="1" fill="none" stroke-linecap="round"/><ellipse cx="16" cy="19" rx="4.6" ry="9" fill="url(#bug)" stroke="#1d4a1a" stroke-width=".7"/><path d="M11.9 17 h8.2 M11.6 21 h8.8 M12.6 24.7 h6.8" stroke="#1d4a1a" stroke-width="1.2" opacity=".55"/><circle cx="16" cy="8.4" r="5" fill="url(#bug)" stroke="#1d4a1a" stroke-width=".7"/><circle cx="13.6" cy="8" r="1.8" fill="#ff5a4a"/><circle cx="18.4" cy="8" r="1.8" fill="#ff5a4a"/><circle cx="13.1" cy="7.4" r=".6" fill="#fff"/><circle cx="17.9" cy="7.4" r=".6" fill="#fff"/>`; };
// --- 3: a floating pod, its arms in a wave ---
const pod = (i) => { let o = ''; for (let k = 0; k < 5; k++) { const x = 7 + k * 4.5, s = 3 * Math.sin(Math.PI / 2 * i + k * 1.1); o += `<path d="M${f(x)} 17 q${f(s)} 4 0 7 q${f(-s)} 3 ${f(s * .4)} 6.4" stroke="${k % 2 ? '#ff9ccb' : '#c93f8a'}" stroke-width="2.1" fill="none" stroke-linecap="round"/>`; }
  return o + `<path d="M3 17.5 Q3 2 16 2 Q29 2 29 17.5 Q26 20.5 22.5 18.4 Q19 21 16 18.6 Q13 21 9.5 18.4 Q6 20.5 3 17.5 Z" fill="url(#pod)" stroke="#5e1244" stroke-width=".8"/><ellipse cx="16" cy="11" rx="5" ry="4.4" fill="#fff6d8"/><circle cx="${f(15 + 1.2 * Math.sin(i * Math.PI / 2))}" cy="11.2" r="2.3" fill="#3a1550"/><circle cx="14.4" cy="10.2" r=".8" fill="#fff"/><ellipse cx="8.6" cy="8" rx="1.5" ry="2.6" fill="#fff" opacity=".45" transform="rotate(28 8.6 8)"/>`; };
sheet('aliens', 272, 98, Array.from({ length: 12 }, (_, i) => at(i * 17 + 1, 1, 16, 16, crystal(i))).join('') + [0, 1, 2, 3].map((i) => at(i * 34 + 1, 33, 32, 32, bug(i)) + at(i * 34 + 1, 65, 32, 32, pod(i))).join(''));

// --- shots: mine are green darts of light, theirs are glowing rings ---
const S = [.55, .75, .9, 1, .9, .75];
sheet('bullets', 84, 28, S.map((s, i) => at(i * 14, 1, 14, 12, `<ellipse cx="7" cy="6" rx="${f(6.6 * s)}" ry="${f(3.6 * s)}" fill="#1fd68a" opacity=".5"/><ellipse cx="7.6" cy="6" rx="${f(5 * s)}" ry="${f(2.3 * s)}" fill="#8dffcf"/><ellipse cx="8.4" cy="6" rx="${f(2.8 * s)}" ry="${f(1.2 * s)}" fill="#fff"/>`)
  + at(i * 14, 15, 14, 12, `<circle cx="7" cy="6" r="${f(5.6 * s)}" fill="#ff3d7f" opacity=".45"/><circle cx="7" cy="6" r="${f(4 * s)}" fill="none" stroke="#ffc2d9" stroke-width="1.5"/><circle cx="7" cy="6" r="${f(1.6 * s)}" fill="#fff"/>`)).join(''));

// --- the walls: ice shards, hanging and standing; H is how far they reach (the game's hit boxes) ---
const shards = (n) => { seed = 91 + n * 37; const H = [24, 23, 16, 12][n], N = 13; let L = []; for (let k = 0; k < N; k++) { const u = (k + .5) / N, h = H * (.55 + .5 * Math.sin(Math.PI * u) * R(1, .75)), w = R(5.4, 3.6), x = 2.6 + u * 58.8, lean = R(2.4, -2.4); L.push({ x, w, h: Math.min(H, h), lean, c: R() }); }
  L.sort((a, b) => b.h - a.h); return L.map(({ x, w, h, lean, c }) => { const top = 32 - h, hue = 188 + c * 34, sh = 4 + h * .16; return `<path d="M${f(x - w)} 32 L${f(x - w * .8 + lean * .6)} ${f(top + sh)} L${f(x + lean)} ${f(top)} L${f(x + lean * .5 + w * .15)} 32 Z" fill="hsl(${f(hue)} 72% 70%)"/><path d="M${f(x + lean)} ${f(top)} L${f(x + w * .8 + lean * .6)} ${f(top + sh * 1.25)} L${f(x + w)} 32 L${f(x + lean * .5 + w * .15)} 32 Z" fill="hsl(${f(hue + 12)} 62% 42%)"/><path d="M${f(x - w * .8 + lean * .6)} ${f(top + sh)} L${f(x + lean)} ${f(top)} L${f(x + lean * .8 + w * .1)} ${f(top + sh * 1.5)} Z" fill="#eafcff" opacity=".8"/>`; }).join('') + '<rect x="1" y="30.4" width="62" height="1.6" fill="#1d3f66"/>'; };
sheet('rocks', 260, 64, [0, 1, 2, 3].map((n) => at(n * 65, 32, 64, 32, shards(n)) + at(n * 65, 0, 64, 32, `<g transform="translate(64 32) rotate(180)">${shards(n)}</g>`)).join(''));

// --- sound on and off, and the waiting ring ---
const speaker = '<path d="M4 9.5 h4 l5 -4.5 v14 l-5 -4.5 h-4 Z" fill="#e8ecff"/>';
writeFileSync(out + '/mute.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="24" viewBox="0 0 48 24">${speaker}<path d="M15.5 8.5 q3 3.5 0 7 M18 6 q5 6 0 12" stroke="#7fe3d4" stroke-width="1.8" fill="none" stroke-linecap="round"/><g transform="translate(24 0)" opacity=".75">${speaker}<path d="M15.5 9 l5 6 M20.5 9 l-5 6" stroke="#ff7a7a" stroke-width="1.8" stroke-linecap="round"/></g></svg>`);
writeFileSync(out + '/booting.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="24" fill="none" stroke="#3a4266" stroke-width="7"/><path d="M32 8 a24 24 0 0 1 24 24" fill="none" stroke="#ffb45e" stroke-width="7" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" from="0 32 32" to="360 32 32" dur="0.9s" repeatCount="indefinite"/></path></svg>');
