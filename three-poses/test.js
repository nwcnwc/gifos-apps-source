// Three Poses rules, tested under node: the content, the points, and whole games played by several simulated
// copies over a shared store (party-kit's simulator), with players who leave, come late, restart and cheat.
globalThis.window = globalThis;
const Party = require('../party-kit/node.js');
require('./words.js'); require('./game.js'); require('./secret.js');
const TP = globalThis.ThreePoses, S = Party.secrets, U = Party.util;
// Every simulated copy checks every signature. The answer depends on nothing but the row, so it is worked out once.
{
  const real = S.verifyRow, known = new Map();
  S.verifyRow = (app, col, row, pk) => {
    const k = JSON.stringify([app, col, row && row.id, row && row.p, row && row.n, row && row.d, row && row.s, pk]);
    if (!known.has(k)) known.set(k, real(app, col, row, pk));
    return known.get(k);
  };
}
let pass = 0, fail = 0;
function ok(cond, what, detail) {
  if (cond) { pass++; console.log('PASS ' + what); } else { fail++; console.log('FAIL ' + what + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')); }
}

// ---------------------------------------------------------------- the words ----
{
  const bs = TP.boards(), words = bs.flatMap((b) => b.words);
  ok(bs.length >= 20 && bs.every((b) => b.words.length === 12 && b.cat), 'at least 20 boards of 12 words, each with a category', bs.length);
  ok(words.length >= 240 && new Set(words.map((w) => w.id)).size === words.length, 'at least 240 words, each with its own id', words.length);
  ok(bs.every((b) => new Set(b.words.map((w) => w.t.toLowerCase())).size === 12), 'no word twice on one board');
  ok(words.every((w) => w.t.trim() === w.t && w.t.length >= 3 && w.t.length <= 24 && w.t.split(' ').every((x) => x.length <= 13)), 'every word fits its label', words.filter((w) => w.t.length > 24).map((w) => w.t));
}

// ---------------------------------------------------------------- points and the draw ----
{
  const o = (a, b, c) => { const r = {}; [a, b, c].forEach((v, i) => { if (v != null) r[i + 1] = { v }; }); return r; };
  const P = (x, target, obj) => TP.points('actor', x, target, obj);
  let r = P({ a: o(5), b: o(null, 5), c: o(null, null, 5), d: o(1) }, 5);
  ok(r.gain.a === 3 && r.gain.b === 2 && r.gain.c === 1 && r.gain.d === 0, 'right at pose 1, 2, 3 and kept: 3, 2, 1; wrong: 0', r.gain);
  ok(r.gain.actor === 5 && r.early, 'the actor: 1 for each of three right guessers, and 2 because somebody had it at pose 1', r.gain);
  r = P({ a: o(null, 5), b: o(2, null, 5) }, 5);
  ok(r.gain.actor === 2 && !r.early && r.gain.b === 1, 'nobody had it at pose 1: no bonus');
  r = P({ a: o(5, 3, 5) }, 5);
  ok(r.gain.a === 1, 'left the right word and came back at pose 3: 1 point, it was not kept', r.gain);
  r = P({ a: o(5, 3) }, 5);
  ok(r.gain.a === 0 && r.gain.actor === 2, 'dropped the right word: nothing for the guesser; the actor keeps the pose 1 bonus', r.gain);
  r = P({ a: o(5, 5, 5), b: o(5, null, 5) }, 5);
  ok(r.gain.a === 3 && r.gain.b === 3, 'tapping the same word again changes nothing');
  r = P({ actor: o(5), a: o(5) }, 5);
  ok(r.gain.actor === 3, 'the actor cannot score as a guesser', r.gain);
  r = P({ a: o(5), b: o(5) }, 5, ['a']);
  ok(r.gain.a === undefined && r.gain.actor === 3, 'struck taps count for nobody', r.gain);
  r = P({}, 5);
  ok(r.gain.actor === 0, 'nobody tapped: nobody scores');
  ok(TP.lapsFor(3, { laps: 0 }) === 2 && TP.lapsFor(4, { laps: 0 }) === 1 && TP.lapsFor(5, { laps: 0 }) === 1 && TP.lapsFor(8, { laps: 2 }) === 2 && TP.lapsFor(3, { laps: 1 }) === 1, 'three players pose twice, more pose once, unless the table chose');
  const n = new Array(12).fill(0); for (let i = 0; i < 3600; i++) n[TP.target('nonce' + i, 'pub', [])]++;
  ok(n.every((x) => x > 210 && x < 390), 'the draw takes each of the twelve words about equally often', n);
  ok([...Array(300).keys()].every((i) => [2, 7].indexOf(TP.target('n' + i, 'p', [2, 7])) < 0), 'a crossed-out word is never drawn');
  ok(TP.crossed(1, [3, 12, 14, 23, 24]).join() === '0,2,11' && TP.crossed(0, [0, 1, 2, 3, 4, 5]).length === 6 && TP.crossed(0, [0, 1, 2, 3, 4, 5, 6]).length === 0, 'played words are crossed out; a board with fewer than six left starts again, so crossing out never gives a word away');
  const shown = {}; for (let i = 0; i < 20; i++) { if (i !== 13) shown[i] = 1; }
  ok(TP.pickBoard('any', shown) === 13 && new Set([...Array(200).keys()].map((i) => TP.pickBoard('p' + i, {}))).size === 20, 'the board shown least comes next; which one follows from everybody\'s randomness');
}

// ---- tapping blindly does not pay: 20 turns at a time, against a player who has the word at pose 2 ----
{
  let seed = 7; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  const play = (tap) => { let sum = 0; for (let i = 0; i < 20; i++) { const target = rnd(12), o = {}; [1, 2, 3].forEach((k) => { const v = tap(i, k, target); if (v !== null) o[k] = { v }; }); sum += TP.points('actor', { x: o }, target).gain.x | 0; } return sum; };
  const avg = (tap) => { let s = 0; for (let g = 0; g < 200; g++) s += play(tap); return s / 200; };
  const once = avg((i, k) => (k === 1 ? rnd(12) : null)), change = avg(() => rnd(12)), fixed = avg((i) => i % 12), sweep = avg((i, k) => (i + k) % 12), careful = play((i, k, target) => (k === 1 ? (target + 1) % 12 : target));
  ok(careful === 40 && [once, change, fixed, sweep].every((x) => x < careful / 5), 'blind taps (at random, changing every pose, in a fixed order) score under a fifth of a careful player', { once, change, fixed, sweep, careful });
}

// ---------------------------------------------------------------- whole games ----
// plan[id] = [word at pose 1, at pose 2, at pose 3]: 'r' the right word, 'w' a wrong one, 'x' another wrong one, '' no tap.
function room(names, o) {
  const sim = Party.sim(TP.game, names, Object.assign({ side: [] }, o || {}));
  sim.botOf = {}; sim.go = true; sim.plan = {}; sim.tapped = {};
  sim.bot = (id) => { if (!sim.botOf[id] || sim.botOf[id].p !== sim.p(id)) sim.botOf[id] = new TP.Keeper(sim.p(id)); return sim.botOf[id]; };
  sim.step = (ms) => {
    for (let end = sim.t + ms; sim.t < end;) {
      sim.run(100, 100);
      for (const id in sim.tables) {
        if (sim.tables[id].frozen) continue;
        const a = sim.bot(id), b = sim.p(id).view().board; a.step();
        const t = b && b.turn; if (!t) continue;
        if (b.phase === 'ready' && t.actor === id && sim.go && TP.dealDone(t, b.players.filter((x) => x !== id && sim.seats.some((s) => s.id === x && s.here === 'here')))) a.go();
        if (b.phase === 'hold' && !a.cannotTap() && sim.p(id).view().msLeft < 5000) {
          const how = (sim.plan[id] || ['r'])[t.k - 1], key = id + t.key + '.' + t.k, w = sim.botOf[t.actor] && sim.botOf[t.actor].word();
          if (!how || !w || sim.tapped[key]) continue;
          sim.tapped[key] = 1;
          const wrong = [...Array(12).keys()].filter((i) => i !== w.i && t.out.indexOf(i) < 0);
          a.tap(how === 'r' ? w.i : wrong[how === 'w' ? 0 : 1]);
        }
      }
    }
  };
  sim.until = (fn, max) => { for (let i = 0; i < (max || 900) && !fn(); i++) sim.step(100); const r = fn(); sim.step(300); return r; };
  sim.phase = (id, ph, k) => { const b = sim.board(id); return b && b.phase === ph && (k == null || b.turn.k === k); };
  return sim;
}
const all = (sim, fn) => Object.keys(sim.tables).every((id) => fn(sim.board(id), id));
const wireText = (sim, to) => sim.wire.slice(0, to).map((w) => w.row.d).join('\n');

// ---- a whole game, four players ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  ok(all(sim, (b) => b && b.phase === 'lobby'), 'every copy starts at the table');
  sim.go = false; sim.p('b').send({ t: 'laps', v: 1 }); sim.p('c').send({ t: 'start' });
  ok(sim.until(() => sim.phase('a', 'ready') && Object.keys(sim.board('a').turn.seeds).length === 3), 'the deal: a commitment first, then every guesser adds randomness');
  const t0 = sim.board('b').turn;
  ok(t0.actor === 'a' && t0.commit && !t0.pub && t0.board === null && sim.board('b').laps === 1, 'the first seat poses first; no board and no public value exist yet', t0);
  sim.step(2000); ok(sim.phase('a', 'ready'), 'the turn waits for the actor to be in the picture');
  sim.plan = { b: ['r'], c: ['w', 'r'], d: ['r', 'w', 'x'] };
  sim.bot('a').go(); sim.go = true;
  ok(sim.until(() => sim.phase('d', 'look')), 'the actor is ready: twelve words are on every screen');
  const w = sim.bot('a').word();
  ok(w && TP.words(sim.board('d').turn.board)[w.i] === w.text && ['b', 'c', 'd'].every((id) => sim.bot(id).word() === null && sim.bot(id).mine() === null), 'only the actor\'s copy can work out the word', w);
  ok(!sim.bot('b').tap(0) && sim.bot('b').cannotTap() === 'phase', 'no taps while the actor is planning');
  sim.until(() => sim.phase('a', 'move', 1)); ok(!sim.bot('b').tap(0), 'and none before the first pose is held');
  ok(!sim.bot('a').tap(0) && sim.bot('b').heard() && sim.until(() => sim.phase('a', 'hold', 1)) && sim.bot('a').cannotTap() === 'actor', 'the actor cannot tap');
  ok(sim.until(() => sim.board('a').turn.picks.b), 'pose 1: a tap reaches the board');
  ok(/^[\w+/=-]{20,64}$/.test(sim.board('a').turn.picks.b[1]) && sim.bot('b').choice() === w.i && sim.bot('b').since() === 1, 'as a commitment only; the player\'s own copy knows the word tapped', sim.board('a').turn.picks);
  sim.until(() => sim.phase('a', 'move', 2));
  ok(TP.window(sim.board('a')) === 1, 'while the actor moves to pose 2, a tap still counts for pose 1');
  sim.until(() => sim.phase('a', 'last'));
  ok(sim.bot('b').since() === 1 && sim.bot('c').since() === 2 && sim.bot('d').since() === 3, 'each copy knows since when its word was kept');
  const revealed = sim.wire.length;
  ok(sim.until(() => sim.phase('a', 'show')), 'the taps close and the word is shown');
  const t1 = sim.board('c').turn;
  ok(t1.target === w.i && t1.gain.b === 3 && t1.gain.c === 2 && t1.gain.d === 0 && t1.gain.a === 4 && t1.early, 'kept from pose 1: 3, from pose 2: 2, dropped: 0; the actor 2 right + 2', t1.gain);
  sim.plan = { a: [], b: [], c: [], d: [] };
  ok(all(sim, (b) => b.scores.a === 4 && b.scores.b === 3 && b.scores.c === 2 && b.scores.d === 0), 'the points are the same on every copy');
  ok(all(sim, (b, id) => !sim.bot(id).warn && !sim.bot(id).scoreWarn), 'every copy checked the reveal and found it right');
  const rvAt = sim.wire.findIndex((x) => x.row.id === 'in:a' && /"t":"rv"/.test(x.row.d)), deal = sim.bot('a').deals[t0.key];
  ok(rvAt > 0 && [deal.nonce, deal.salt].every((x) => wireText(sim, rvAt).indexOf(x) < 0) && wireText(sim).indexOf(deal.nonce) >= 0, 'no shared row held the nonce or the salt before the reveal');
  ok(['b', 'c', 'd'].every((id) => sim.bot(id).taps[t0.key].every((x) => wireText(sim, Math.min(rvAt, revealed)).indexOf(x.s) < 0)), 'nor the salt of any tap');
  ok(sim.until(() => sim.phase('a', 'over'), 9000), 'the game runs to the final score');
  const fin = sim.board('b');
  ok(fin.no === 4 && Object.values(fin.held).every((n) => n === 1) && new Set(fin.used).size === 4 && Object.keys(fin.shown).length === 4, 'everyone posed once; four different boards, four different words', [fin.no, fin.used, fin.shown]);
  ok(all(sim, (b) => JSON.stringify(b.scores) === JSON.stringify(fin.scores)), 'every copy shows the same final scores', fin.scores);
  const aw = TP.awards(fin), keys = aw.map((x) => x.k);
  ok(aw.length === 2 && keys.join() === 'early,second' && aw[1].id === 'd', 'two awards, one for letting the right word go', aw);
  const mo = TP.moments(fin);
  ok(mo.best.a === 'a' && TP.wordAt(mo.best.w) === w.text && mo.best.r === 2 && mo.best.of === 3 && mo.miss.by === 'd' && TP.wordAt(mo.miss.m) === TP.words(t1.board)[TP.line(t1.opened.d).final], 'the final screen can name the best pose and the funniest miss of this very game', mo);
  ok(TP.moments({ log: [] }).best === null && TP.moments({}).miss === null, 'and says nothing when there is nothing to name');
  sim.p('d').send({ t: 'start' }); sim.until(() => sim.board('a').gid === 2 && sim.phase('a', 'look'));
  ok(sim.board('a').scores.a === 0 && Object.values(sim.board('a').shown).every((n) => n === 1) && Object.keys(sim.board('a').shown).length === 5, 'play again: a fresh score, and a board nobody has seen tonight');
}

// ---- everybody is sure: nobody waits for the poses that are left ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  sim.plan = { a: [], b: [], c: [], d: [] };
  sim.p('a').send({ t: 'start' }); sim.until(() => sim.phase('b', 'hold'), 400); sim.step(500);
  const t = sim.board('a').turn, w = sim.bot('a').word().i, wrong = [0, 1, 2].find((i) => i !== w && t.out.indexOf(i) < 0);
  ok(!sim.bot('b').sure(), 'nobody can be sure without a word');
  sim.p('b').send({ t: 'sure', key: t.key }); sim.step(400);
  ok(!sim.board('a').turn.sure.b, 'and a changed copy that says so is refused');
  sim.bot('b').tap(w); sim.bot('c').tap(wrong); sim.bot('d').tap(w); sim.step(500);
  sim.bot('b').sure(); sim.bot('c').sure(); sim.p('a').send({ t: 'sure', key: t.key }); sim.step(600);
  ok(sim.phase('d', 'hold') && Object.keys(sim.board('d').turn.sure).sort().join() === 'b,c', 'two of three are sure: the pose goes on for the third; the actor has no say');
  sim.bot('c').tap(w); sim.step(500);
  ok(!sim.board('d').turn.sure.c, 'another word takes it back');
  sim.bot('c').sure(); sim.bot('d').sure();
  ok(sim.until(() => sim.phase('d', 'show'), 30) && sim.board('b').turn.k === 1, 'all three are sure: the word comes out at once, after the first pose');
  const g = sim.board('c').turn.gain;
  ok(g.a === 5 && g.b === 3 && g.c === 3 && g.d === 3 && ['a', 'b', 'c', 'd'].every((id) => !sim.bot(id).warn && !sim.bot(id).scoreWarn), 'the points are those of pose 1, and no copy raises a false alarm', g);
  sim.until(() => sim.board('a').turn.no === 2 && sim.phase('a', 'hold'), 400); sim.step(300);
  const t2 = sim.board('a').turn, x = [0, 1].find((i) => t2.out.indexOf(i) < 0);
  sim.bot('a').tap(x); sim.bot('c').tap(x); sim.step(400); sim.bot('a').sure(); sim.bot('c').sure(); sim.step(400);
  const held = sim.phase('a', 'hold'); sim.leave('d');
  ok(held && sim.until(() => sim.phase('a', 'show'), 30), 'the one who was not sure leaves: the others do not wait any longer');
}

// ---- the clock: seconds per phase, nobody taps, an actor who never says ready ----
{
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  sim.go = false; sim.plan = { a: [], b: [], c: [] };
  sim.p('a').send({ t: 'start' });
  ok(sim.until(() => sim.phase('a', 'void'), 400) && sim.board('b').turn.end === 'noshow' && sim.until(() => sim.board('b').turn && sim.board('b').turn.no === 2, 100) && sim.board('c').turn.actor === 'b', 'an actor who never says ready is skipped after 25 s: the next player poses', sim.board('b').turn);
  sim.go = true; sim.until(() => sim.phase('a', 'look'), 100);
  const seen = []; let last = '', since = sim.t;
  for (let i = 0; i < 700 && !sim.phase('a', 'show'); i++) { sim.step(100); const b = sim.board('a'), k = b.phase + (b.turn.k || ''); if (k !== last) { if (last) seen.push([last, Math.round((sim.t - since) / 1000)]); last = k; since = sim.t; } }
  const get = (k) => (seen.find((x) => x[0] === k) || [])[1];
  ok([1, 2, 3].every((k) => get('hold' + k) === 8 && get('move' + k) === 4), 'three poses, each held 8 s, with 4 s to move', seen);
  sim.step(300);
  const t = sim.board('b').turn;
  ok(t.target != null && t.gain.b === 0 && Object.keys(t.opened).length === 0, 'nobody tapped: the word is shown and nobody scores', t.gain);
  ok(sim.until(() => sim.board('a').turn && sim.board('a').turn.no === 3, 200) && sim.board('a').turn.actor === 'c', 'then the next player poses');
}

// ---- cheats ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  sim.plan = { a: ['r'], b: ['r'], c: ['w', 'r'], d: ['r'] };
  sim.p('a').send({ t: 'start' }); sim.until(() => sim.phase('a', 'hold', 1));
  const key = sim.board('a').turn.key, commit = sim.board('a').turn.commit;
  for (const e of [{ t: 'go', key }, { t: 'forfeit', key }, { t: 'next', key }, { t: 'commit', key, c: 'x'.repeat(30) }, { t: 'rv', key, salt: 'x', nonce: 'y' }]) sim.p('b').send(e);
  sim.p('a').send({ t: 'pick', key, k: 1, c: S.commitValue(1).c }); sim.step(800);
  const t = sim.board('c').turn;
  ok(sim.phase('c', 'hold', 1) && t.commit === commit && !t.picks.a, 'a guesser cannot act for the actor, and the actor cannot tap');
  // d copies b's commitment, and later b's opening
  sim.until(() => sim.board('a').turn.picks.b); sim.plan.d = [];
  const stolen = sim.board('a').turn.picks.b[1];
  sim.p('d').send({ t: 'pick', key, k: 1, c: stolen, fresh: 1 });
  // c opens only the tap that turned out right
  const sendC = sim.p('c').send.bind(sim.p('c'));
  sim.p('c').send = (e) => { if (e.t === 'open') { e = U.clone(e); delete e.o[1]; } return sendC(e); };
  sim.until(() => sim.phase('a', 'open') && sim.board('a').turn.opened.b, 900);
  sim.p('d').send({ t: 'open', key, o: U.clone(sim.board('a').turn.opened.b) });
  sim.until(() => sim.phase('a', 'show'), 200);
  sim.p('c').send = sendC;
  const t2 = sim.board('b').turn;
  ok(!t2.opened.d && t2.gain.d === undefined, 'a copied commitment cannot be opened: it names the player who made it', t2.opened);
  ok(!t2.opened.c && t2.gain.c === undefined && t2.gain.b === 3 && t2.gain.a === 3, 'showing only some of my taps is refused: all or none', t2.gain);
  // the actor opens another nonce
  sim.plan.d = ['r'];
  sim.until(() => sim.board('a').turn.actor === 'b' && sim.phase('a', 'hold', 1), 900);
  const s1 = JSON.stringify(sim.board('a').scores);
  sim.bot('b').deals[sim.board('a').turn.key].nonce = U.randId(16);
  sim.until(() => sim.phase('a', 'void'), 900);
  ok(sim.board('c').turn.end === 'badreveal' && JSON.stringify(sim.board('c').scores) === s1, 'a word that does not fit the commitment: the turn scores nothing');
  // the next actor never shows the word
  sim.until(() => sim.board('a').turn.actor === 'c' && sim.phase('a', 'hold', 1), 900);
  sim.bot('c').done['rv' + sim.board('a').turn.key] = true;
  sim.until(() => sim.phase('a', 'void'), 900);
  ok(sim.board('d').turn.end === 'noreveal' && JSON.stringify(sim.board('d').scores) === s1, 'refusing to show the word: nobody scores, the game goes on');
  // taps under c's name that c's copy did not make
  sim.until(() => sim.board('a').turn.actor === 'd' && sim.phase('a', 'hold', 1), 900);
  sim.plan.c = [];
  const k4 = sim.board('a').turn.key, w = sim.bot('d').word(), forged = S.commitValue(TP.pickValue(k4, 'c', w.i));
  const s2 = U.clone(sim.board('a').scores);
  sendC({ t: 'pick', key: k4, k: 1, c: forged.c });
  sim.until(() => sim.phase('a', 'open'), 900);
  sendC({ t: 'open', key: k4, o: { 1: { v: w.i, s: forged.salt } } });
  sim.until(() => sim.phase('a', 'show') && sim.board('a').turn.objected.length, 300);
  const b4 = sim.board('b'), t4 = b4.turn;
  ok(t4.objected.join() === 'c' && t4.gain.c === undefined && b4.scores.c === s2.c && sim.bot('c').warn === 'mine', 'taps I did not make: my copy objects, everyone sees it, they are struck', t4.gain);
  ok(b4.scores.d - s2.d === t4.gain.d && t4.gain.d === 4 && TP.check(t4).ok && !sim.bot('a').warn, 'the actor loses what those taps brought, and every copy still finds the points right', [t4.gain, b4.scores]);
  const bad = U.clone(t4); bad.gain.d = 9;
  const bad2 = U.clone(t4); bad2.target = (t4.target + 1) % 12;
  ok(TP.check(bad).why === 'points' && TP.check(bad2).why === 'card', 'every copy notices points or a word that do not follow from the reveal');
}

// ---- late joiner; a guesser, the actor, the scorekeeper leaving; falling to two ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  sim.p('a').send({ t: 'laps', v: 1 }); sim.p('a').send({ t: 'start' });
  sim.until(() => sim.phase('a', 'hold', 1));
  sim.join('e'); sim.step(2500);
  ok(sim.board('e') && sim.board('e').turn && sim.board('e').players.indexOf('e') < 0 && sim.bot('e').cannotTap() === 'watch', 'a late joiner watches the turn that is on');
  sim.until(() => sim.board('a').turn.picks.d, 100);
  sim.leave('d'); sim.step(600);
  ok(sim.board('a').phase !== 'void', 'a guesser leaves in mid-turn: the turn goes on');
  sim.until(() => sim.phase('a', 'open'), 900); const at = sim.t;
  sim.until(() => sim.phase('a', 'show'), 300);
  ok(sim.t - at < 2500 && sim.board('a').turn.gain.d === undefined && sim.board('a').turn.gain.b === 3, 'and nobody waits for the taps they can no longer open', [sim.t - at, sim.board('a').turn.gain]);
  sim.until(() => sim.board('a').turn.no === 2 && sim.phase('a', 'hold', 2), 900);
  ok(sim.board('a').players.indexOf('e') >= 0 && sim.board('a').turn.seeds.e && sim.board('a').held.e === 0 && sim.board('a').turn.actor === 'b', 'the late joiner plays from the next turn, level with the others');
  const sb = JSON.stringify(sim.board('a').scores);
  sim.leave('b'); sim.until(() => sim.phase('a', 'void'), 100);
  ok(sim.board('a').turn.end === 'left' && JSON.stringify(sim.board('a').scores) === sb, 'the actor leaves in the middle of a pose: the turn ends and scores nothing');
  sim.until(() => sim.board('c').turn.no === 3 && sim.phase('c', 'hold', 2) && sim.board('c').turn.picks.e, 900);
  ok(sim.board('c').turn.actor === 'c', 'the next player poses');
  sim.leave('a');
  ok(sim.until(() => sim.phase('c', 'show'), 900) && sim.p('c').view().scorekeeper === 'c' && sim.board('e').turn.gain.e === 3 && sim.board('e').turn.gain.c === 3, 'the scorekeeper leaves in the middle of a pose: the next seat carries on, no tap is lost', sim.board('e').turn.gain);
  ok(sim.until(() => sim.phase('c', 'over'), 600) && sim.board('c').note === 'few', 'down to two: the turn is finished, then the game ends with the scores so far');
  sim.p('c').send({ t: 'start' }); sim.step(800); ok(sim.phase('c', 'over'), 'two people cannot start again');
  sim.join('f'); sim.step(2500); sim.p('f').send({ t: 'start' });
  ok(sim.until(() => sim.phase('c', 'ready'), 100), 'with a third person the table can play again');
}

// ---- devices that restart, an actor who is away, "Watch instead", everybody else leaving ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  sim.p('a').send({ t: 'laps', v: 1 }); sim.p('a').send({ t: 'start' });
  sim.until(() => sim.phase('b', 'hold', 1)); sim.reload('a');
  ok(sim.until(() => sim.phase('b', 'void'), 300) && sim.board('b').turn.end === 'forfeit', 'the actor\'s device restarts and has lost the word: it gives the turn up');
  sim.go = false; sim.until(() => sim.board('c').turn.actor === 'b' && sim.phase('c', 'ready') && sim.board('c').turn.commit, 900);
  sim.freeze('b');
  ok(sim.until(() => sim.phase('c', 'void'), 280) && sim.board('c').turn.end === 'left', 'an actor away for 15 s ends the turn like one who left');
  sim.thaw('b'); sim.go = true;
  sim.until(() => sim.board('c').turn.actor === 'c' && sim.phase('c', 'hold', 1) && sim.board('c').turn.picks.d, 900);
  sim.watch('d'); sim.step(600);
  ok(sim.bot('d').cannotTap() === 'watch' && sim.board('a').phase !== 'void', '"Watch instead" in the middle of a turn: that player is not waited for');
  sim.until(() => sim.phase('a', 'show'), 900); sim.sit('d');
  ok(sim.until(() => sim.board('a').turn.actor === 'd' && sim.phase('a', 'hold', 1), 1500), 'sitting down again: that player still gets a turn to pose');
  sim.leave('a'); sim.leave('b'); sim.leave('c');
  ok(sim.until(() => sim.phase('d', 'over'), 600) && sim.board('d').note === 'few', 'everyone else leaves: the game ends, nothing hangs');
}
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  sim.plan = { b: ['r'], c: ['r'], d: ['r'] };
  sim.p('a').send({ t: 'start' });
  sim.until(() => sim.phase('a', 'hold', 1) && sim.board('a').turn.picks.b && sim.board('a').turn.picks.c);
  sim.reload('b'); sim.reload('c');
  sim.until(() => sim.board('b') && sim.board('c') && sim.phase('a', 'hold', 3), 900);
  ok(sim.bot('b').lostTaps() && sim.bot('b').heard() && sim.bot('b').choice() === null, 'a guesser\'s page reloads after a tap: the new page knows the tap can no longer be shown');
  ok(sim.bot('b').tap(sim.bot('a').word().i) && !sim.bot('b').heard(), 'and the player can tap again; the page knows that this tap has not arrived yet');
  sim.step(600); ok(sim.bot('b').heard(), 'and when it has');
  sim.until(() => sim.phase('a', 'show'), 900);
  const g = sim.board('a').turn.gain;
  ok(g.b === 1 && g.c === undefined && g.d === 3, 'tapped again at pose 3: 1 point. Never tapped again: no answer, and nobody waits past the limit', g);
  sim.reload('b'); sim.step(3500);
  ok(sim.board('a').turn.objected.length === 0 && all(sim, (b, id) => !sim.bot(id).warn && !sim.bot(id).scoreWarn), 'a page that reloads while the word is on show does not object to its own taps; no false alarm anywhere');
}

// ---- an opening that is held up on its way: it arrives after the word is shown, but before the next turn ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  sim.plan = { b: ['r'], c: ['r'], d: ['w'] };
  sim.p('a').send({ t: 'laps', v: 2 }); sim.p('a').send({ t: 'start' }); sim.until(() => sim.phase('a', 'hold', 3));
  const send = sim.p('b').send.bind(sim.p('b')); let held = null;
  sim.p('b').send = (e) => { if (e.t === 'open') { held = e; return; } return send(e); };
  sim.until(() => sim.phase('a', 'show'), 900);
  const g0 = U.clone(sim.board('a').turn.gain), s0 = U.clone(sim.board('a').scores);
  ok(held && g0.b === undefined && g0.a === 3 && sim.board('a').stats.a.of === 2, 'an opening is held up: after 5 s the word is shown without it', g0);
  const wrong = U.clone(held); wrong.o[1].v = (wrong.o[1].v + 1) % 12; send(wrong); sim.step(500);
  ok(sim.board('a').turn.gain.b === undefined, 'after the word is out nobody can open another word than the one they tapped');
  send(held); sim.step(600);
  const b1 = sim.board('c'), st = b1.stats;
  ok(b1.phase === 'show' && b1.turn.gain.b === 3 && b1.turn.gain.a === 4 && b1.scores.b === s0.b + 3 && b1.scores.a === s0.a + 1, 'it arrives while the word is on show: it counts, for the guesser and for the actor', b1.turn.gain);
  ok(st.b.right === 1 && st.b.early === 1 && st.a.got === 2 && st.a.of === 3 && b1.log.length === 1 && b1.log[0].r === 2 && TP.check(b1.turn).ok, 'the awards and the moments count it once', [st, b1.log]);
  send(held); sim.step(500);
  ok(sim.board('c').scores.b === s0.b + 3 && all(sim, (b, id) => !sim.bot(id).warn && !sim.bot(id).scoreWarn), 'sent twice it counts once, and no device raises an alarm');
}

// ---- small rules ----
{
  const two = room(['a', 'b']); two.step(3000); two.p('a').send({ t: 'laps', v: 2 }); two.p('a').send({ t: 'start' }); two.step(800);
  ok(two.phase('a', 'lobby'), 'two people cannot start: the game needs three');
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  sim.bot('b').saved = { w: [0, 1, 2, 239], b: Array.from({ length: 20 }, (_, i) => (i === 0 ? 0 : 1)) }; sim.step(1200);
  ok(sim.board('a').used.join() === '0,1,2,239' && sim.board('a').shown[5] === 1, 'a device tells the table what it has played tonight', sim.board('a').used);
  sim.p('b').send({ t: 'seen', w: [-1, 1e9, 'x', 2.5, 240, 7], b: ['x', -4, 1e9] }); sim.step(600);
  ok(sim.board('a').used.join() === '0,1,2,239,7' && !sim.board('a').shown[0], 'nonsense in that list is ignored');
  sim.p('a').send({ t: 'start' }); sim.until(() => sim.phase('a', 'hold', 1));
  const t = sim.board('a').turn, w = sim.bot('a').word();
  ok(t.board === 0 && t.out.join() === '0,1,2,7' && t.out.indexOf(w.i) < 0 && !sim.bot('b').tap(0), 'the one board nobody has seen is dealt; its played words are crossed out for everyone and cannot be tapped', t.out);
  // a tap sent in the last instant of a pose
  const mk = (k, ms) => { const b = U.clone(sim.board('a')); b.phase = 'hold'; b.turn.k = k; b.turn.picks = {}; return TP.reduce(b, { t: 'pick', from: 'b', key: t.key, k: k - 1, c: 'c'.repeat(32) }, { players: [], seated: () => true, here: () => true, msLeft: ms }).turn.picks.b; };
  ok(mk(2, 7500)[1] && !mk(2, 7500)[2] && mk(2, 5000)[2] && !mk(2, 5000)[1], 'a tap made for pose 1 that arrives within a second of pose 2 counts for pose 1, a later one for pose 2');
  sim.p('b').send({ t: 'end' });
  ok(sim.until(() => sim.phase('c', 'over'), 50) && sim.board('c').note === 'ended', 'a player can end the game early');
  sim.p('c').send({ t: 'lobby' }); sim.step(600); ok(sim.phase('a', 'lobby'), 'and go back to the table');
  const b0 = TP.init(), ctx = { players: [], seated: () => true, here: () => true, rand: Math.random };
  ok(['pick', '@time', '@people', 'rv', 'object'].every((k) => JSON.stringify(TP.reduce(U.clone(b0), { t: k, from: 'x', key: '1.1' }, ctx)) === JSON.stringify(b0)), 'events for a turn do nothing at the table');
}

// ---- a scorekeeper that writes false points ----
{
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  sim.p('a').send({ t: 'start' });
  sim.until(() => sim.board('a').turn && sim.board('a').turn.no === 2 && sim.phase('a', 'look'), 900);
  ok(all(sim, (b, id) => !sim.bot(id).scoreWarn) && sim.board('b').scores.a === 4, 'an honest game: every copy\'s own count agrees with the board', sim.board('b').scores);
  const real = TP.game.reduce;
  TP.game.reduce = (b, ev, ctx) => { const out = real(b, ev, ctx); if (ev.t === '@time' && out.phase === 'move' && out.turn.k === 1) out.scores.a += 5; return out; };
  sim.until(() => sim.phase('a', 'hold', 1)); sim.step(2000);
  TP.game.reduce = real;
  ok(sim.board('b').scores.a === 9 && sim.bot('b').scoreWarn && sim.bot('c').scoreWarn, 'false points on the board: the other copies notice and tell their players', sim.board('b').scores);
  sim.join('d'); sim.step(2500);
  ok(!sim.bot('d').scoreWarn, 'a late joiner starts counting from the board it finds');
}

// ---- a scorekeeper that changes what was sealed ----
// The scorekeeper's copy (a) is modified; everybody else's is as published. One game, another trick in each turn.
{
  const real = TP.game.reduce, sim = room(['a', 'b', 'c', 'd']), did = {}, got = {};
  const tap = (t, v) => { const c = S.commitValue(TP.pickValue(t.key, 'a', v)); return { c: c.c, o: { v, s: c.salt } }; };
  TP.game.reduce = (b, ev, ctx) => {
    if (ctx.scorekeeper !== 'a' || !b.turn) return real(b, ev, ctx);
    const no = b.turn.no, once = () => !did[no] && (did[no] = true);
    // 1: it poses itself, and exchanges its sealed deal once everybody's randomness is on the board
    if (no === 1 && b.phase === 'ready' && ev.t === 'go' && once()) { const d = S.commit(); b.turn.commit = d.c; sim.bot('a').deals[b.turn.key] = d; }
    // 2: it keeps its own opening back until the word is out, then seals that word instead. 3: it had no tap at all and adds one
    if (no === 2 && b.phase === 'open' && ev.t === 'open' && ev.from === 'a') return b;
    if ((no === 2 || no === 3) && b.phase === 'open' && ev.t === 'rv' && once()) {
      const x = tap(b.turn, TP.target(ev.nonce, b.turn.pub, b.turn.out)); b.turn.picks.a = { 1: x.c }; b.turn.opened.a = { 1: x.o };
      sim.bot('a').taps[b.turn.key] = [{ v: x.o.v, s: x.o.s, c: x.c }];      // its own copy does not object
    }
    b = real(b, ev, ctx);
    const t = b.turn; if (!t || t.no !== no) return b;
    // 4: it takes another player's sealed tap off the board
    if (no === 4 && b.phase === 'open' && once()) delete t.picks.c;
    // 5: it lets the reveal pass and writes other points a moment later
    if (no === 5 && ev.t === 'nudge' && b.phase === 'show' && once()) { t.gain.a += 5; b.scores.a += 5; }
    // 6: while pose 3 is held it writes a tap for pose 1
    if (no === 6 && b.phase === 'hold' && t.k === 3 && once()) {
      const w = sim.bot('b').word().i, x = tap(t, w); t.picks.a = { 1: x.c }; sim.bot('a').taps[t.key] = [{ v: w, s: x.o.s, c: x.c }];
    }
    return b;
  };
  sim.step(3000); sim.plan = { a: ['w'], b: ['r'], c: ['r'], d: ['w'] }; sim.p('b').send({ t: 'laps', v: 2 }); sim.p('b').send({ t: 'start' });
  const warns = () => ['b', 'c', 'd'].map((id) => sim.bot(id).warn);
  for (let n = 1; n <= 6; n++) {
    sim.until(() => sim.board('b').turn && sim.board('b').turn.no === n && sim.phase('b', 'ready'), 900);
    got[n] = { clean: n === 1 || warns().every((x) => x === null) };
    if (n === 3) sim.plan.a = []; if (n === 4) sim.plan.a = ['w']; if (n === 6) sim.plan.a = [];
    sim.until(() => sim.phase('b', 'show'), 900);
    got[n].warn = warns().join(); got[n].gain = U.clone(sim.board('b').turn.gain); got[n].ok = TP.check(sim.board('b').turn).ok;
    if (n === 5) { sim.p('a').send({ t: 'nudge' }); sim.step(800); got[n].late = warns().join(); }
  }
  TP.game.reduce = real;
  const all3 = (x) => x === 'swap,swap,swap';
  ok(did[1] && got[1].ok && all3(got[1].warn), 'an actor who keeps score exchanges the sealed deal: every other copy warns its player', got[1]);
  ok(did[2] && got[2].gain.a === 3 && got[2].ok && all3(got[2].warn), 'a scorekeeper reads the word and then changes its own sealed tap: every other copy warns', got[2]);
  ok(did[3] && got[3].gain.a === 3 && all3(got[3].warn), 'a tap that appears after the taps are closed: every other copy warns', got[3]);
  ok(did[4] && got[4].gain.c === undefined && all3(got[4].warn), 'a sealed tap that disappears: every other copy warns', got[4]);
  ok(did[5] && got[5].warn === ',,' && got[5].late === 'check,check,check', 'points that change after the first look at the reveal: every other copy warns', got[5]);
  ok(did[6] && got[6].gain.a === 3 && all3(got[6].warn), 'a tap dated back to an earlier pose: every other copy warns', got[6]);
  ok([1, 2, 3, 4, 5, 6].every((n) => got[n].clean), 'and each warning belongs to its own turn', got);
}
// ---- a scorekeeper that paints another name over the table, or writes the draw and the scores by its own rules ----
{
  // One modified scorekeeper (a), three published copies. cheat(b, ev, was): changes the board after the rules ran.
  const table = (cheat, prep) => {
    const real = TP.game.reduce, sim = room(['a', 'b', 'c', 'd']); sim.step(3000); if (prep) prep(sim);
    TP.game.reduce = (b, ev, ctx) => { const was = b.phase; b = real(b, ev, ctx); if (ctx.scorekeeper === 'a') cheat(b, ev, was, sim); return b; };
    sim.end = () => { TP.game.reduce = real; }; sim.others = ['b', 'c', 'd'];
    sim.warns = () => sim.others.map((id) => sim.bot(id).warn).join(); sim.told = () => sim.others.every((id) => sim.bot(id).scoreWarn);
    sim.p('b').send({ t: 'laps', v: 1 }); sim.step(300); sim.p('b').send({ t: 'start' }); return sim;
  };
  const rename = (sim, name) => { const A = sim.p('a'); A.board.from = 1000; A.fold(true); sim.step(400); A.board.from = 999; A.board.tb = name; A.tbBorn = A.clk(); A.keyAt = 0; A.myKeyRow(); };
  const swapOwnTap = (sim) => {
    const A = sim.p('a'), t = A.board.g.turn, c = S.commitValue(TP.pickValue(t.key, 'a', t.target));
    t.picks.a = { 1: c.c }; sim.bot('a').taps[t.key] = [{ v: t.target, s: c.salt, c: c.c }]; A.fold(true);
    sim.p('a').send({ t: 'open', key: t.key, o: { 1: { v: t.target, s: c.salt } } });
  };
  let hold = false;
  const real0 = TP.game.reduce;
  {
    const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
    TP.game.reduce = (b, ev, ctx) => (hold && ev.t === 'open' && ev.from === 'a' && b.turn && b.turn.no === 2 && ev.o[1].v !== b.turn.target ? b : real0(b, ev, ctx));
    sim.plan = { a: ['w'], b: ['r'], c: ['w'], d: ['r'] }; hold = true;
    sim.p('b').send({ t: 'laps', v: 2 }); sim.p('b').send({ t: 'start' });
    sim.until(() => sim.board('b').turn && sim.board('b').turn.no === 2 && sim.phase('b', 'open') && sim.p('a').board.g.turn.rv, 1500);
    const old = sim.board('b').scores.a | 0;
    rename(sim, 'zzzzzz'); swapOwnTap(sim); sim.step(1500); TP.game.reduce = real0;
    const w = ['b', 'c', 'd'].map((id) => sim.bot(id).warn).join();
    ok(sim.p('b').board.tb === 'zzzzzz' && sim.board('b').turn.gain.a === 3 && sim.board('b').scores.a === old + 3 && w === 'swap,swap,swap', 'a new name for the table hides nothing: the tap changed after the word was out is still noticed by every other copy', [sim.p('b').board.tb, sim.board('b').turn.gain, w]);
  }
  {
    const sim = table((b, ev) => { if (ev.t === 'start' && b.turn) b.scores.a = 5; }); sim.step(3000);
    ok(sim.board('c').scores.a === 5 && sim.told(), 'points written together with the start: a game starts at 0 for everyone, so every other copy warns', sim.board('c').scores); sim.end();
  }
  {
    const sim = table(() => {}); sim.until(() => sim.phase('b', 'hold', 1), 400);
    const g = sim.p('a').board.g; g.gid = 7; g.scores.a += 6; sim.p('a').fold(true); sim.step(2500);
    const zero = sim.told(); sim.end();
    const sim2 = table(() => {}); sim2.until(() => sim2.phase('b', 'hold', 1), 400);
    sim2.p('a').board.g.gid = 7; sim2.p('a').fold(true); sim2.step(2500);
    ok(zero && sim2.told(), 'a new game number in the middle of a turn: every other copy warns, with and without extra points', [zero, sim2.told()]); sim2.end();
  }
  {
    const sim = table(() => {}); sim.until(() => sim.phase('b', 'hold', 1), 400);
    const A = sim.p('a'), keep = U.clone(A.board.g); A.board.g = TP.init(); A.fold(true); sim.step(500);
    A.board.g = keep; keep.scores.a = 4; A.fold(true); sim.step(2500);
    ok(sim.told(), 'an empty table shown for a moment does not make the other copies forget the count', sim.board('b').scores); sim.end();
  }
  // the actor keeps score and wants one word: a board of its choice; words crossed out until the draw gives it; one word left
  const deals = {
    'another board than the draw gave': (b) => { b.turn.board = (b.turn.board + 1) % 20; },
    'words crossed out that nobody played': (b, sim) => { const d = sim.bot('a').deals[b.turn.key]; for (let m = 1; m < 64; m++) { const o = [...Array(12).keys()].filter((i) => (m >> i) & 1); if (TP.target(d.nonce, b.turn.pub, o) === 9) { b.turn.out = o; return; } } b.turn.out = [0]; },
    'eleven of the twelve words crossed out': (b) => { b.turn.out = [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11]; },
    'the list of played words changed after the values were in': (b) => { b.used = [0, 1, 2].map((i) => b.turn.board * 12 + i); b.turn.out = TP.crossed(b.turn.board, b.used); }
  };
  for (const how in deals) {
    const sim = table((b, ev, was, s) => { if (was === 'ready' && b.phase === 'look') deals[how](b, s); }); sim.until(() => sim.phase('b', 'look'), 400); sim.step(500);
    ok(sim.warns() === 'deal,deal,deal', how + ': every other copy works the deal out again and warns', [sim.warns(), sim.board('b').turn.out]); sim.end();
  }
  {
    // it tries values of its own in another player's name until the draw gives word 9 (first c's, then a stranger's)
    for (const who of ['c', 'nobody']) {
      const sim = table((b, ev, was, s) => {
        if (was !== 'ready' || b.phase !== 'look') return;
        const t = b.turn, d = s.bot('a').deals[t.key];
        for (let i = 0; i < 400; i++) { t.seeds[who] = U.randId(16); t.pub = S.publicValue(t.seeds); if (TP.target(d.nonce, t.pub, []) === 9) break; }
        t.board = TP.pickBoard(t.pub, {}); t.out = [];
      });
      sim.until(() => sim.phase('b', 'hold', 1), 400); const w = sim.warns();
      ok(sim.bot('a').word().i === 9 && w === 'forged,forged,forged', 'the draw steered with a value in the name of ' + (who === 'c' ? 'another player' : 'somebody who is not here') + ': every other copy asks that player\'s own row, and warns', w); sim.end();
    }
  }
  {
    // d never taps; the actor, who keeps score, taps the right word in d's name to earn points. Later it objects in b's name.
    const sim = table((b, ev, was, s) => {
      const t = b.turn; if (!t || t.no !== 1) return;
      if (was === 'move' && b.phase === 'hold' && t.k === 1) { s.fake = S.commitValue(TP.pickValue(t.key, 'd', s.bot('a').word().i)); t.picks.d = { 1: s.fake.c }; }
      if (was === 'last' && b.phase === 'open') t.opened.d = { 1: { v: s.bot('a').word().i, s: s.fake.salt } };
    });
    sim.plan = { b: ['r'], c: ['r'], d: [] };
    sim.until(() => sim.phase('b', 'move', 3), 900); const early = sim.warns();
    sim.until(() => sim.phase('b', 'show') && sim.board('b').turn.objected.length, 900);
    ok(early === 'forged,forged,' && sim.warns() === 'forged,forged,mine' && sim.board('b').turn.objected.join() === 'd' && sim.board('b').turn.gain.a === 4, 'a tap in the name of a player who never tapped: the other copies warn while the poses go on, that player\'s own copy has it struck', [early, sim.warns(), sim.board('b').turn.gain]); sim.end();
    const s2 = table(() => {}); s2.plan = { b: ['r'], c: ['r'], d: ['r'] }; s2.until(() => s2.phase('b', 'show'), 900);
    const A = s2.p('a'); A.board.g = TP.reduce(U.clone(A.board.g), { t: 'object', from: 'b', key: A.board.g.turn.key }, A.ctx()); A.fold(true); s2.step(700);
    const first = s2.bot('b').warn; s2.step(7000);
    ok(first === 'forged' && s2.warns() === 'forged,forged,forged', 'an objection in the name of a player who did not object: that player reads it at once, the others a few seconds later', [first, s2.warns()]); s2.end();
  }
  // turns that nobody played, and a turn whose deal is skipped. The first board of each is already past "ready".
  const invent = (sim, how) => {
    const who = how.who || 'd', A = sim.p('a'), g = U.clone(A.board.g), no = g.no + 1, key = g.gid + '.' + no, d = S.commit(), seeds = how.none ? {} : { a: U.randId(16) }, pub = S.publicValue(seeds), board = TP.pickBoard(pub, g.shown), out = TP.crossed(board, g.used);
    const target = TP.target(d.nonce, pub, out), c = S.commitValue(TP.pickValue(key, 'a', target)), opened = { a: { 1: { v: target, s: c.salt } } }, p = TP.points(who, opened, target, []);
    g.no = no; g.turn = { no, key, actor: who, commit: d.c, seeds, pub, board, out, k: 3, picks: { a: { 1: c.c } }, opened, rv: { salt: d.salt, nonce: d.nonce }, target, gain: p.gain, early: p.early, objected: [], end: null };
    for (const id in p.gain) g.scores[id] += p.gain[id];
    if (how.who) { g.players.push(who); sim.watching = [who]; sim.pushRoom(); }
    g.log.push(TP.entry(g.turn)); g.phase = 'show'; g.clock = { id: 'show' + key, ms: 9000 };
    // its own row agrees with all it wrote in its own name
    const K = sim.bot('a'); K.taps[key] = [{ v: target, s: c.salt, c: c.c }]; K.said = { key, c: d.c, r: seeds.a || null, p: [c.c], o: 0 }; K.done['sd' + key + d.c] = 1; K.tell();
    if (how.ready) { const r = U.clone(g); r.phase = 'ready'; r.turn.k = 0; r.turn.pub = r.turn.board = r.turn.rv = r.turn.gain = null; r.turn.opened = r.turn.picks = {}; r.scores = U.clone(A.board.g.scores); r.log.pop(); A.board.g = r; A.gclock(A.board); A.fold(true); sim.step(400); }
    A.board.g = g; A.gclock(A.board); A.fold(true);
  };
  const cases = [['one invented reveal', 1, 9000, {}], ['three invented reveals 0.4 s apart', 3, 400, {}], ['an invented turn that begins like a real one', 1, 9000, { ready: 1 }], ['an invented reveal without any value', 1, 9000, { none: 1 }], ['an invented turn in the name of somebody in the meeting who does not have the game open', 1, 9000, { ready: 1, who: 'w' }]];
  for (const [what, n, wait, how] of cases) {
    const sim = table(() => {}); sim.until(() => sim.phase('b', 'show'), 900); sim.step(1000);
    const was = sim.board('b').scores.a, clean = sim.warns() === ',,' && !sim.others.some((id) => sim.bot(id).scoreWarn);
    for (let i = 0; i < n; i++) { invent(sim, how); sim.step(wait); }
    sim.step(8000);
    const heard = sim.others.map((id) => sim.bot(id).alarm.kind).join();
    ok(clean && sim.board('b').scores.a === was + 3 * n && heard === 'forged,forged,forged' && (how.ready || sim.told()), what + ': the player it names never dealt it, so every other copy warns' + (how.ready ? '' : ' and does not count the points'), [clean, sim.board('b').scores, heard, sim.told()]); sim.end();
  }
  for (const late of [0, 1]) {
    // a poses and keeps score: its first board of the turn is dealt, with values it made up for the others until word 4 came out
    let done = false; const sim = table((b, ev, was, s) => {
      const t = b.turn; if (done || !t || t.actor !== 'a' || b.phase !== 'ready' || t.commit || (late && (b.gid < 2))) return;
      done = true; const d = S.commit(); s.bot('a').deals[t.key] = d; t.commit = d.c;
      do { t.seeds = { b: U.randId(16), c: U.randId(16), d: U.randId(16) }; t.pub = S.publicValue(t.seeds); t.board = TP.pickBoard(t.pub, b.shown); t.out = TP.crossed(t.board, b.used); } while (TP.target(d.nonce, t.pub, t.out) !== 4);
      b.shown[t.board] = 1; b.phase = 'look'; b.clock = { id: 'look' + t.key, ms: TP.LOOK_MS };
    }, (s) => s.step(3000));
    if (late) { sim.until(() => sim.phase('b', 'hold', 1), 400); sim.p('b').send({ t: 'end' }); sim.step(1000); sim.p('b').send({ t: 'start' }); }
    sim.until(() => done && sim.phase('b', 'hold', 1), 400); const w = sim.warns(), got = sim.bot('a').word().i;
    sim.until(() => sim.phase('b', 'show'), 600); sim.step(2000);
    ok(got === 4 && w === 'forged,forged,forged' && sim.told(), 'the deal of a turn skipped, its values made up' + (late ? ', in a second game' : '') + ': every other copy warns while the poses are on and does not count the points', [got, w, sim.told()]); sim.end();
  }
}
{
  // honest: b's page reloads after it added its value, before the actor is ready, and e arrives after that
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000); sim.go = false; sim.p('c').send({ t: 'laps', v: 2 }); sim.p('c').send({ t: 'start' });
  sim.until(() => sim.board('a').turn && Object.keys(sim.board('a').turn.seeds).length === 3, 60); sim.step(1000); sim.reload('b'); sim.step(3000); sim.join('e'); sim.step(9000);
  const kinds = Object.keys(sim.tables).map((id) => sim.bot(id).alarm.kind).join();
  ok(sim.phase('e', 'ready') && kinds === ',,,,', 'a page that reloads after it added its value, and a player who arrives after that: no copy warns', kinds);
}
{
  // An honest game: c's line is down for a few seconds, its page goes on. The others deal the next turn without it, then f
  // reloads and e leaves. c finds a turn it did not see dealt, and what it needs to check it is there: nobody is accused.
  const odd = []; let missed = 0;
  for (const [from, to] of [['show', 'look'], ['show', 'hold'], ['void', 'look']]) {
    const sim = room(['a', 'b', 'c', 'd', 'e', 'f']), line = {}; sim.step(12000); sim.plan = { a: ['w', 'r'], b: ['r'], c: ['r'], d: ['w'], e: ['', 'r'], f: ['r'] };
    sim.p('b').send({ t: 'laps', v: 2 }); sim.p('b').send({ t: 'start' }); sim.until(() => sim.phase('a', from === 'void' ? 'hold' : 'show'), 900); if (from === 'void') sim.leave('a');
    sim.until(() => sim.phase('b', from) && sim.p('b').msLeft() < 1500, 900);
    const T = sim.p('c'), seat = sim.seats.find((s) => s.id === 'c'), n = sim.board('b').turn.no;
    line.onRows = T.onRows; line.onRoom = T.onRoom; line.put = T.io.put; T.onRows = T.onRoom = T.io.put = () => {}; seat.here = 'away'; sim.pushRoom();
    sim.until(() => sim.board('b').turn.no === n + 1 && sim.phase('b', to), 900); sim.reload('f'); sim.leave('e');
    if (sim.board('c').turn.no === n) missed++;
    T.onRows = line.onRows; T.onRoom = line.onRoom; T.io.put = line.put; T.seenV = {}; seat.here = 'here'; sim.pushRoom();
    for (let i = 0; i < 300; i++) { sim.step(100); for (const id in sim.tables) { const k = sim.bot(id); if (k.alarm.n || k.scoreWarn) { odd.push([from, to, id, k.alarm.kind, k.scoreWarn, sim.board(id).phase]); i = 999; } } }
    if (sim.board('c').no < n + 1) odd.push(['c did not come back', from, to]);
  }
  ok(missed === 3, 'c did not see those turns begin', missed);
  ok(!odd.length, 'an honest player whose line was down comes back in the middle of a turn: no copy warns', odd.slice(0, 6));
}
{
  // A copy goes over to an older table of the room, kept by somebody else, where a game is on. It accuses nobody.
  const mk = (tb, sk, no, scores) => ({ tb, sk, g: Object.assign(TP.init(), { phase: 'hold', gid: 1, players: ['a', 'b', 'c'], scores, held: {}, stats: {}, log: [], turn: { no, key: '1.' + no, actor: 'a', commit: S.commit().c, seeds: {}, pub: 'p' + tb, board: 3, out: [], k: 1, picks: {}, opened: {}, rv: null, target: null, gain: null, objected: [] } }) });
  const run = (one, two) => {
    let now = 1000, cur = one; const p = { main: 'table', clk: () => now, get: () => null, recent: () => [], hasKey: () => true, keyEpoch: () => 0, put() {}, send() {}, get board() { return cur; }, view: () => ({ me: 'c', seated: true, board: cur.g, players: ['a', 'b', 'c'].map((id) => ({ id, here: true })), watchers: [] }) };
    const k = new TP.Keeper(p); for (let i = 0; i < 40; i++) { if (i === 20) cur = two; now += 200; k.step(); } return [k.warn, k.scoreWarn];
  };
  const honest = run(mk('t1', 'a', 2, { a: 0, b: 0, c: 0 }), mk('t2', 'b', 2, { a: 4, b: 3, c: 1 })), same = run(mk('t1', 'a', 2, { a: 0, b: 0, c: 0 }), mk('t2', 'a', 2, { a: 4, b: 3, c: 1 }));
  ok(honest.join() === ',false', 'a copy that goes over to an older table in play takes its game and accuses nobody', honest);
  ok(same.join() === 'swap,true', 'the same scorekeeper with a "new" table in the middle of a turn: a warning', same);
}

{
  // an honest game with everything that may look odd: a late joiner, a reload, leavers, a scorekeeper change in mid-pose
  const sim = room(['a', 'b', 'c', 'd', 'e']); sim.step(3000); let odd = [];
  const look = (id) => { const k = sim.bot(id); if (k.warn || k.scoreWarn) odd.push([id, k.warn, k.scoreWarn, sim.board(id).phase]); };
  const go = (fn, max) => sim.until(() => { Object.keys(sim.tables).forEach(look); return fn(); }, max || 1500);
  sim.plan = { a: ['r', 'w', 'r'], b: ['w', 'r'], c: ['r'], d: ['w', 'x', 'r'], e: ['', 'r'] };
  sim.p('a').send({ t: 'start' });
  go(() => sim.phase('b', 'hold', 2)); sim.reload('c'); sim.join('f');
  go(() => sim.phase('b', 'open')); sim.leave('d');
  go(() => sim.board('b').turn.no === 2 && sim.phase('b', 'hold', 2) && sim.board('b').turn.picks.a);
  sim.leave('a');
  go(() => sim.phase('b', 'show')); const by = sim.p('b').view().scorekeeper;
  go(() => sim.board('b').turn && sim.board('b').turn.no === 4 && sim.phase('b', 'show'), 3000);
  ok(by === 'b' && sim.phase('b', 'show') && !odd.length, 'an honest game with a late joiner, a reload, two leavers and a new scorekeeper: no copy warns', [by, odd.slice(0, 4)]);
}
{
  // a player who never tapped sends an opening
  const sim = room(['a', 'b', 'c']); sim.step(3000); sim.plan = { b: ['r'], c: [] };
  sim.p('a').send({ t: 'start' }); sim.until(() => sim.phase('a', 'open'), 900);
  const k = sim.board('a').turn.key, w = sim.bot('a').word(), c = S.commitValue(TP.pickValue(k, 'c', w.i));
  sim.p('c').send({ t: 'open', key: k, o: { 1: { v: w.i, s: c.salt } } }); sim.until(() => sim.phase('a', 'show'), 200); sim.step(500);
  sim.p('c').send({ t: 'open', key: k, o: {} }); sim.step(500);
  ok(sim.phase('a', 'show') && sim.board('a').turn.gain.c === undefined && sim.board('a').scores.c === 0 && !sim.board('a').turn.opened.c, 'who never tapped cannot open anything and scores nothing', sim.board('a').turn.gain);
}
{
  // a device that was asleep while a word was shown
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000); sim.p('a').send({ t: 'laps', v: 2 }); sim.p('a').send({ t: 'start' });
  sim.until(() => sim.phase('a', 'hold', 3)); sim.freeze('c');
  sim.until(() => sim.board('a').turn.no === 2 && sim.phase('a', 'look'), 900); sim.thaw('c'); sim.step(4000);
  ok(sim.board('c').scores.b === 3 && !sim.bot('c').scoreWarn && !sim.bot('c').warn, 'a device that slept through a reveal goes on from the board and accuses nobody', [sim.board('c').scores, sim.bot('c').scoreWarn]);
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
