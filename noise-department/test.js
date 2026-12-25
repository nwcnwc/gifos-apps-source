// Noise Department, tested under node: the briefs, the sound format, the points, and whole games played by several
// simulated copies over a shared store (party-kit's simulator), with players who leave, come late, restart and cheat.
globalThis.window = globalThis;
const Party = require('../party-kit/node.js');
// The same Ed25519 and SHA-512 from node's own library: the same bytes, only sooner. Whole games sign and check thousands of rows.
{
  const c = require('crypto'), N = globalThis.nacl, sign = N.sign.detached, verify = sign.verify, hash = N.hash, keys = new Map();
  const PK = Buffer.from('302a300506032b6570032100', 'hex'), SK = Buffer.from('302e020100300506032b657004220420', 'hex');
  const key = (b, priv) => { const id = priv + Buffer.from(b).toString('hex'); if (!keys.has(id)) keys.set(id, priv ? c.createPrivateKey({ key: Buffer.concat([SK, b.subarray(0, 32)]), format: 'der', type: 'pkcs8' }) : c.createPublicKey({ key: Buffer.concat([PK, b]), format: 'der', type: 'spki' })); return keys.get(id); };
  const fast = (m, sk) => new Uint8Array(c.sign(null, m, key(sk, true))), check = (m, s, pk) => { try { return c.verify(null, m, key(pk, false), s); } catch (e) { return false; } };
  const kp = N.sign.keyPair(), m = N.randomBytes(40), s = sign(m, kp.secretKey), bad = s.slice(); bad[3] ^= 1;
  if (Buffer.compare(fast(m, kp.secretKey), s) || !check(m, s, kp.publicKey) || check(m, bad, kp.publicKey) || !verify(m, fast(m, kp.secretKey), kp.publicKey)) throw new Error('the two libraries disagree');
  fast.verify = check; N.sign.detached = fast; N.hash = (x) => new Uint8Array(c.createHash('sha512').update(x).digest());
  if (Buffer.compare(N.hash(m), hash(m))) throw new Error('the two libraries disagree');
}
require('./briefs.js'); require('./game.js'); require('./sound.js'); require('./secret.js'); require('./together.js'); require('./pictures.js');
const ND = globalThis.NoiseDept, S = Party.secrets, U = Party.util, A = ND.sound;
let pass = 0, fail = 0;
function ok(cond, what, detail) {
  if (cond) { pass++; console.log('PASS ' + what); } else { fail++; console.log('FAIL ' + what + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')); }
}

// ---------------------------------------------------------------- the briefs ----
{
  const b = ND.briefs(), f = ND.families();
  ok(b.length >= 120 && new Set(b.map((x) => x.id)).size === b.length && new Set(b.map((x) => x.text)).size === b.length, 'at least 120 different briefs', b.length);
  ok(f.length >= ND.MAX && f.every((x) => x.briefs.length >= 6), 'families of six or more, one for each seat', f.map((x) => x.briefs.length));
  ok(f.every((x) => ND.picture(x.briefs[0]).includes('<path') || ND.picture(x.briefs[0]).includes('<circle')) && Object.keys(ND.pictures).length === f.length, 'every family has its drawing');
  ok(b.every((x) => x.text.trim() === x.text && x.text.length <= 44), 'every brief is short enough for a card');
}

// ---------------------------------------------------------------- the sound ----
const tone = (secs, rate, o) => { o = o || {}; const f = new Float32Array(Math.round(secs * rate)); for (let i = 0; i < f.length; i++) { const t = i / rate; f[i] = t >= (o.from || 0) && t < (o.to || secs) ? (o.amp || 0.5) * Math.sin(2 * Math.PI * (o.hz || 440) * t) : 0; } return f; };
{
  const f = A.prepare([tone(2, 48000)], 48000), d = A.decode(A.encode(f));
  let s = 0, n = 0; for (let i = 400; i < f.length; i++) { s += f[i] ** 2; n += (f[i] - d[i]) ** 2; }
  ok(Math.abs(f.length - 32000) < 200 && 10 * Math.log10(s / n) > 20, 'a clip comes back sounding the same (noise at least 20 dB below)', Math.round(10 * Math.log10(s / n)));
  const long = A.prepare([tone(5, 44100), tone(5, 44100)], 44100);
  ok(long.length === A.MAX && A.encode(long).length <= A.MAX_TEXT && A.MAX_TEXT < 33000, 'three seconds at most, under 33 KB', [long.length, A.encode(long).length]);
  const late = A.prepare([tone(4, 48000, { from: 1.5, to: 2.5 })], 48000);
  ok(late.length > 15000 && late.length < 20000, 'the silence before and after the noise is cut off', late.length);
  const soft = A.prepare([tone(1, 48000, { amp: 0.05 })], 48000), pk = Math.max(...soft);
  ok(pk > 0.7 && pk <= 0.91, 'a soft noise is made loud enough', pk);
  ok(A.prepare([new Float32Array(48000)], 48000) === null && A.prepare([tone(1, 48000, { amp: 0.002 })], 48000) === null, 'silence is not a noise');
  const click = new Float32Array(48000); click[20000] = 0.9; click[20001] = -0.9;
  ok(A.prepare([click], 48000).length >= 800, 'one short click is a noise');
  ok(A.prepare([tone(1, 8000)], 8000).length > 15000, 'a recording with fewer samples works too');
  ok(A.decode('') === null && A.decode(5) === null && A.decode('*'.repeat(100)) === null && A.decode('A'.repeat(A.MAX_TEXT + 1)) === null, 'nonsense and clips that are too long are not played');
  const p = A.peaks(f, 40); ok(p.length === 40 && p.every((x) => x >= 0 && x <= 1), 'the outline of a clip');
}

// ---------------------------------------------------------------- points ----
{
  let r = ND.points('m', { a: { v: 2 }, b: { v: 1 }, c: { v: 2 } }, 2);
  ok(r.gain.a === 2 && r.gain.b === 0 && r.gain.c === 2 && r.gain.m === 2, 'a right guess 2, the maker 1 for each', r.gain);
  r = ND.points('m', { a: { v: 2 }, c: { v: 2 }, m: { v: 2 } }, 2, ['c']);
  ok(r.gain.a === 2 && r.gain.c === undefined && r.gain.m === 1, 'a struck guess counts for nobody, and the maker cannot guess', r.gain);
  let w = ND.tally(['a', 'b', 'c'], { a: { v: 'b' }, b: { v: 'a' }, c: { v: 'b' }, d: { v: 'b' } });
  ok(w.win.join() === 'b' && w.best === 3, 'the funniest clip has the most votes', w);
  w = ND.tally(['a', 'b'], { a: { v: 'b' }, b: { v: 'a' } }); ok(w.win.length === 2, 'a tie: both win', w);
  w = ND.tally(['a', 'b'], { a: { v: 'a' } }); ok(w.win.length === 0, 'a vote for oneself does not count', w);
  const pool = [3, 8, 11, 40, 41, 45, 60], n = {}, at = [0, 0, 0, 0];
  for (let i = 0; i < 2100; i++) { const h = ND.hand('nonce' + i, 'pub', pool); n[h.target] = (n[h.target] | 0) + 1; at[h.opts.indexOf(h.target)]++; if (new Set(h.opts).size !== 4 || h.opts.some((x) => !pool.includes(x))) n.bad = 1; }
  ok(!n.bad && pool.every((x) => n[x] > 220 && n[x] < 390) && at.every((x) => x > 430 && x < 620), 'the draw is fair: every brief, and every place on the list, about equally often', [n, at]);
}

// ---------------------------------------------------------------- whole games ----
const CLIPS = {}; const clipOf = (id) => CLIPS[id] || (CLIPS[id] = A.encode(A.prepare([tone(0.4, 16000, { hz: 200 + 40 * id.charCodeAt(0) })], 16000)));
function room(names, o) {
  const sim = Party.sim(ND.game, names, Object.assign({ side: ['clip', 'beat'] }, o || {}));
  const bots = {};
  sim.bot = (id) => { if (!bots[id] || bots[id].p !== sim.p(id)) bots[id] = new ND.Keeper(sim.p(id)); return bots[id]; };
  // how each player plays. make: 'clip' | 'pass' | 'none'. read: 'right' | 'wrong' | 'none'. vote: id | 'none'. hold: phases in which nobody acts.
  sim.how = { make: {}, read: {}, vote: {}, hold: {} };
  sim.step = (ms) => {
    for (let end = sim.t + ms; sim.t < end;) {
      sim.run(100, 100);
      for (const id in sim.tables) {
        if (sim.tables[id].frozen) continue;
        const k = sim.bot(id), b = sim.board(id), h = sim.how; k.step();
        if (!b || h.hold[b.phase]) continue;
        if (b.phase === 'make' && k.canMake()) { const m = h.make[id] || 'clip'; if (m === 'clip') { k.setTake(clipOf(id), 400); k.accept(); } else if (m === 'pass') k.pass(); }
        if (b.phase === 'listen' && !k.cannotPick()) {
          const m = sim.tables[b.turn.maker] && sim.bot(b.turn.maker).hand(), r = h.read[id] || 'right';
          if (m && r !== 'none') { const i = m.opts.indexOf(m.target); k.pick(r === 'right' ? i : (i + 1) % 4); }
        }
        if (b.phase === 'vote' && !k.cannotVote() && h.vote[id] !== 'none') k.vote(h.vote[id] || b.vote.list.find((x) => x !== id));
      }
    }
  };
  sim.until = (fn, max) => { for (let i = 0; i < (max || 900) && !fn(); i++) sim.step(100); const r = fn(); sim.step(300); return r; };
  return sim;
}
const all = (sim, fn) => Object.keys(sim.tables).every((id) => fn(sim.board(id), id));
const calm = (sim) => all(sim, (b, id) => !sim.bot(id).warn && !sim.bot(id).alarm && !sim.bot(id).broken && !sim.bot(id).late);
const ph = (sim, p, id) => () => { const b = sim.board(id || 'a') || sim.board(Object.keys(sim.tables)[0]); return !!b && b.phase === p; };

// ---- a whole game, four players, one without a microphone ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  ok(all(sim, (b) => b && b.phase === 'lobby'), 'every copy starts in the lobby');
  sim.how.make = { d: 'pass' }; sim.how.hold = { make: 1, listen: 1, vote: 1 }; sim.how.read = { d: 'wrong' }; sim.how.vote = { a: 'b', b: 'a', c: 'b', d: 'b' };
  sim.p('c').send({ t: 'start' });
  ok(sim.until(ph(sim, 'make')), 'the deal runs by itself');
  let b = sim.board('b');
  ok(Object.values(b.deal).every((d) => d.c) && Object.keys(b.seeds).length === 4 && new Set(Object.values(b.deal).map((d) => d.fam)).size === 4, 'everyone locked a commitment, everyone added randomness, no family twice');
  const hands = ['a', 'b', 'c', 'd'].map((id) => sim.bot(id).hand());
  ok(hands.every((h, i) => h && ND.briefs()[h.target].fam === b.deal['abcd'[i]].fam && h.opts.includes(h.target)), 'each copy works out its own brief, from its own family');
  const seeds = Object.values(b.seeds).concat(Object.values(b.deal).map((d) => d.c), [b.cid]);
  const pubA = ND.pubFor(b.seeds, 'a'), tries = seeds.map((x) => ND.hand(x, pubA, b.deal.a.pool).target);
  ok(new Set(tries).size > 1, 'no public value stands in for the nonce', tries);
  const nonces = ['a', 'b', 'c', 'd'].map((id) => sim.bot(id).deals[b.gid]);
  ok(sim.bot('a').mine().brief === ND.text(hands[0].target) && !sim.bot('b').clip('a'), 'a copy tells only its own brief; there is no clip before one is handed in');
  sim.bot('a').setTake(clipOf('a'), 400); sim.step(500);
  ok(!sim.board('b').clips.a, 'a take is not handed in before the player accepts it');
  sim.how.hold = { listen: 1, vote: 1 };
  ok(sim.until(ph(sim, 'listen')), 'when all are ready the first turn opens at once');
  b = sim.board('d');
  ok(b.turn.maker === 'a' && Object.keys(b.clips).join() === 'a,b,c' && b.out.d === 'pass', 'the player without a microphone holds nobody up', b.out);
  ok(all(sim, (x, id) => ['a', 'b', 'c'].every((m) => sim.bot(id).clip(m) === clipOf(m))), 'every copy has every clip and has checked it against the board');
  ok(sim.until(() => !!sim.board('c').turn.opts, 60) && JSON.stringify(sim.board('c').turn.opts) === JSON.stringify(hands[0].opts), 'the maker\'s device puts out the four choices, all from one family');
  ok(new Set(sim.board('c').turn.opts.map((i) => ND.briefs()[i].fam)).size === 1 && sim.board('c').turn.target === null, 'and not which one it is');
  ok(sim.bot('a').cannotPick() === 'maker' && !sim.bot('a').pick(0), 'the maker cannot guess');
  const mark = sim.wire.length;
  sim.how.hold = { vote: 1 };
  ok(sim.until(ph(sim, 'replay')), 'everyone has guessed: first the noise once more, for all together');
  ok(sim.board('d').turn.gain === null && sim.board('d').scores.b === 0 && ND.awards(sim.board('d')).ears === undefined, 'no points and no award give the answer away meanwhile');
  { const n = sim.t; sim.until(ph(sim, 'show')); const ms = sim.t - n; ok(ms > ND.LEAD_MS && ms < ND.LEAD_MS + 400 + ND.TAIL_MS + 800, 'the answer comes after the countdown and the whole noise', ms); }
  ok(sim.board('b').phase === 'show', 'everyone has guessed: the brief is revealed');
  const wire = (n) => sim.wire.slice(0, n).map((w) => JSON.stringify(w.row)).join('\n');
  const rv = sim.wire.findIndex((w) => w.row.id === 'in:a' && w.row.d.includes('"t":"rv"'));
  ok(rv > mark && nonces.every((n) => !wire(rv).includes(n.nonce) && !wire(rv).includes(n.salt)), 'before the reveal no shared row held a nonce or a salt');
  ok(nonces.slice(1).every((n) => !wire().includes(n.nonce)), 'and opening the first brief opened no other');
  ok(sim.wire.slice(mark, rv).filter((w) => w.row.d.includes('"t":"pick"')).every((w) => !/"t":"pick"[^}]*"v"/.test(w.row.d)), 'a guess travels as a commitment, never as a number');
  b = sim.board('c');
  ok(b.turn.gain.b === 2 && b.turn.gain.c === 2 && b.turn.gain.d === 0 && b.turn.gain.a === 2 && b.scores.a === 2, 'right 2, wrong 0, the maker 1 for each right guess', b.turn.gain);
  ok(calm(sim), 'every copy checked the reveal and the scores and found them right');
  { const s0 = JSON.stringify(b.scores); sim.p('b').send({ t: 'again', key: b.turn.key }); sim.step(400);
    ok(sim.board('a').phase === 'show', 'only the maker can play it for everyone again');
    sim.bot('a').again(); ok(sim.until(ph(sim, 'replay'), 20) && sim.board('c').turn.plays === 2 && sim.until(ph(sim, 'show'), 80) && JSON.stringify(sim.board('c').scores) === s0 && sim.board('c').log.length === 1, 'the maker can: it changes no point');
    sim.p('a').send({ t: 'again', key: b.turn.key }); sim.step(600); ok(sim.board('a').phase === 'show' && calm(sim), 'once a turn'); }
  sim.p('b').send({ t: 'next', key: b.turn.key }); sim.step(400);
  ok(sim.board('a').phase === 'show', 'only the maker can go on early');
  sim.bot('a').next();
  ok(sim.until(() => sim.board('a').turn && sim.board('a').turn.maker === 'b', 60), 'the next clip, in seat order');
  sim.step(200); ok(sim.until(ph(sim, 'vote'), 1500), 'after the last clip: the vote');
  b = sim.board('a');
  ok(b.vote.list.join() === 'a,b,c' && !sim.bot('b').vote('b') && !sim.bot('b').vote('d'), 'nobody can vote for their own clip, or for someone without one');
  const s0 = Object.assign({}, b.scores); sim.how.hold = {};
  ok(sim.until(ph(sim, 'over')), 'the vote is counted and the game is over');
  b = sim.board('d');
  ok(b.scores.b === s0.b + 3 && b.scores.a === s0.a && all(sim, (x) => JSON.stringify(x.scores) === JSON.stringify(b.scores)) && calm(sim), 'the funniest clip gets 3 more; every copy shows the same scores', [s0, b.scores]);
  const aw = ND.awards(b);
  ok(aw.funny.ids.join() === 'b' && aw.funny.n === 3 && aw.ears && aw.ears.id === 'd' === false && aw.clear, 'the awards', aw);
  ok(b.used.length === 12 && b.phase === 'over' && sim.bot('d').clip('b'), 'three turns showed twelve briefs; the winning clip can still be played', b.used.length);
  sim.how.hold = { make: 1 }; sim.p('d').send({ t: 'start' }); sim.until(ph(sim, 'make'));
  b = sim.board('a');
  ok(b.gid === 2 && Object.values(b.deal).every((d) => d.pool.length >= 4 && d.pool.every((i) => !b.used.includes(i))) && b.scores.b === 0, 'play again: only briefs nobody has seen');
  ok(!sim.bot('c').clip('a') || sim.board('c').clips.a, 'an old clip does not count in the new game');
}

// ---- time runs out everywhere ----
{
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  sim.how.make = { a: 'none', b: 'none', c: 'none' }; sim.how.read = { b: 'none', c: 'none' }; sim.how.vote = { a: 'none', b: 'none', c: 'none' };
  sim.p('a').send({ t: 'start' }); sim.until(ph(sim, 'make')); sim.step(2000);
  const t0 = sim.t;
  sim.bot('a').setTake(clipOf('a'), 400); sim.bot('b').setTake(clipOf('b'), 400);
  ok(sim.until(ph(sim, 'listen'), 1000) && sim.t - t0 > 80000, '90 s to record, and no longer', sim.t - t0);
  ok(Object.keys(sim.board('c').clips).join() === 'a,b', 'a take that was not handed in is handed in at the last moment; no take, no clip', sim.board('c').clips);
  ok(sim.until(ph(sim, 'show'), 500) && sim.board('b').turn.maker === 'a' && sim.board('b').scores.a === 0 && !sim.board('b').turn.picks.length, 'nobody guessed: the brief is shown all the same, nobody scores');
  ok(sim.until(ph(sim, 'vote'), 1500) && sim.until(ph(sim, 'over'), 400) && !ND.awards(sim.board('a')).funny && calm(sim), 'nobody voted: the game ends without a funniest clip');
  sim.p('a').send({ t: 'start' }); sim.step(500); sim.how.make = { a: 'pass', b: 'pass', c: 'pass' };
  ok(sim.until(ph(sim, 'over')) && sim.board('b').note === 'noclips', 'nobody recorded anything: the game says so and ends', sim.board('b').note);
}
{
  const sim = room(['a', 'b', 'c']); sim.step(3000); sim.how.make = { a: 'none', b: 'none', c: 'none' };
  sim.p('a').send({ t: 'start' }); sim.until(ph(sim, 'make'));
  sim.bot('a').pass(); sim.step(500); const out = sim.board('b').out.a; sim.bot('a').unpass(); sim.step(500);
  ok(out === 'pass' && !sim.board('b').out.a && sim.bot('a').canMake(), 'a player who gave up on the microphone can try again');
}

// ---- cheats ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  sim.p('a').send({ t: 'start' }); sim.how.hold = { listen: 1 };
  sim.until(ph(sim, 'listen')); sim.until(() => !!sim.board('b').turn.opts, 50);
  let t = sim.board('a').turn; const key = t.key;
  // a listener plays the maker
  sim.p('b').send({ t: 'next', key }); sim.p('b').send({ t: 'rv', key, salt: 'x'.repeat(24), nonce: 'y'.repeat(24) }); sim.p('b').send({ t: 'opts', key, o: [0, 1, 2, 3] });
  sim.p('a').send({ t: 'pick', key, c: S.commitValue(0).c }); sim.p('a').send({ t: 'opts', key, o: t.opts.slice().reverse() }); sim.step(600);
  ok(sim.board('c').phase === 'listen' && !sim.board('c').turn.picks.length && JSON.stringify(sim.board('c').turn.opts) === JSON.stringify(t.opts), 'a listener cannot act for the maker, the maker cannot guess, and the choices cannot be changed');
  // the clip is swapped after it was handed in
  sim.p('a').put('clip', 'clip:a', { g: 1, a: clipOf('z') }); sim.step(600);
  ok(sim.bot('b').clip('a') === null, 'a clip swapped later is not played');
  sim.p('a').put('clip', 'clip:a', { g: 1, a: clipOf('a') }); sim.step(600);
  ok(sim.bot('b').clip('a') === clipOf('a'), 'the real one is');
  // c opens another card than the one committed to
  const send = sim.p('c').send.bind(sim.p('c'));
  sim.p('c').send = (e) => send(e.t === 'open' ? Object.assign({}, e, { v: (e.v + 1) % 4 }) : e);
  sim.how.hold = {}; sim.until(ph(sim, 'show'), 300);
  ok(!sim.board('d').turn.opened.c && sim.board('d').turn.gain.c === undefined && sim.board('d').turn.gain.a === 2, 'a guess opened as another card is refused');
  sim.p('c').send = send;
  // b's device swaps the draw at the reveal
  sim.how.hold = { listen: 1 }; sim.until(() => sim.board('a').turn && sim.board('a').turn.maker === 'b' && sim.board('a').turn.opts, 400);
  sim.bot('b').deals[1].nonce = U.randId(16); const s1 = JSON.stringify(sim.board('a').scores);
  const real = sim.bot('b').hand; sim.how.hold = {}; sim.until(ph(sim, 'void'), 400); void real;
  ok(sim.board('c').turn.end === 'badreveal' && JSON.stringify(sim.board('c').scores) === s1, 'a reveal that does not fit the commitment: nobody scores');
  // c puts out choices of its own liking: the target beside three it made up
  sim.how.hold = { listen: 1 }; const h = sim.bot('c').hand(), pool = sim.board('a').deal.c.pool, mix = h.opts.slice().reverse();
  sim.bot('c').deals[1].hand = { target: h.target, opts: mix };      // c's device believes in its own list, and opens for it
  sim.until(() => sim.board('a').turn && sim.board('a').turn.maker === 'c' && sim.board('a').turn.opts, 400); void pool;
  sim.how.hold = {}; sim.until(ph(sim, 'void'), 400);
  ok(sim.board('a').turn.end === 'badreveal', 'choices that do not follow from the draw: nobody scores');
  // d never reveals; then a guess is shown under a name whose device did not make it
  sim.how.hold = { listen: 1 }; sim.until(() => sim.board('a').turn && sim.board('a').turn.maker === 'd' && sim.board('a').turn.opts, 400);
  sim.bot('d').done['rv' + sim.board('a').turn.key] = 1; sim.how.hold = {};
  sim.until(ph(sim, 'void'), 400);
  ok(sim.board('a').turn.end === 'noreveal', 'refusing to reveal: nobody scores');
  sim.until(ph(sim, 'over'), 900);
  ok(sim.board('a').phase === 'over' && !sim.board('a').vote, 'only one turn counted: nothing to vote on, straight to the scores');
}
{
  const sim = room(['a', 'b', 'c']); sim.step(3000); sim.how.read = { c: 'none' };
  sim.p('a').send({ t: 'start' }); sim.until(() => sim.board('a').turn && sim.board('a').turn.opts, 300);
  const t = sim.board('a').turn, h = sim.bot('a').hand(), v = h.opts.indexOf(h.target), f = S.commitValue(ND.sealed(sim.board('a'), t.key, 'c', v));
  sim.p('c').send({ t: 'pick', key: t.key, c: f.c }); sim.until(ph(sim, 'open'), 300); sim.p('c').send({ t: 'open', key: t.key, v, s: f.salt });
  sim.until(() => sim.board('a').phase === 'show' && sim.board('a').turn.objected.length, 200);
  const b = sim.board('b');
  ok(b.turn.objected.join() === 'c' && b.scores.c === 0 && b.scores.a === 1 && b.scores.b === 2 && sim.bot('c').warn === 'mine', 'a guess my device did not make: it objects, the guess is struck, the others keep their points', b.scores);
  ok(!sim.bot('b').alarm && !sim.bot('c').alarm, 'and the scores still add up');
  // a scorekeeper that writes itself points, first in the scores, then in the facts too
  const real = ND.game.reduce; let mode = 1;
  ND.game.reduce = (x, ev, ctx) => { const o = real(x, ev, ctx); if (ev.t === 'next') { if (mode === 1) o.scores.a += 5; else { o.log[0].v.c.v = v; o.log[0].o = []; o.scores.a += 0; } } return o; };
  sim.bot('a').next(); sim.step(3000); ND.game.reduce = real;
  ok(sim.bot('b').alarm && sim.bot('c').alarm, 'false points on the board: every other copy tells its player');
  sim.p('b').send({ t: 'end' }); sim.step(400); sim.p('b').send({ t: 'lobby' }); sim.step(3000);
  ok(sim.board('c').phase === 'lobby' && sim.bot('c').alarm, 'and still does so back in the lobby');
}
{
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  sim.p('a').send({ t: 'start' }); sim.until(ph(sim, 'show'), 400); sim.step(1000);
  const real = ND.game.reduce;
  ND.game.reduce = (x, ev, ctx) => { const o = real(x, ev, ctx); if (ev.t === 'next') { o.log[0].v.b.v = (o.log[0].t + 1) % 4; o.scores = ND.count(o); } return o; };
  sim.bot('a').next(); sim.step(3000); ND.game.reduce = real;
  ok(sim.bot('c').alarm, 'a finished turn that is rewritten later is noticed, even when the sum fits');
}

// ---- locked stays locked: a scorekeeper that waits for the others' openings and then exchanges its own choice ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  sim.how.make = { a: 'pass' }; sim.how.hold = { make: 1 };
  const real = ND.game.reduce, send = sim.p('a').send.bind(sim.p('a')), f = S.commitValue(1), g = S.commitValue('b'); let how = null, did = false;
  sim.p('a').send = (e) => (e.t === 'open' || e.t === 'vopen' ? undefined : send(e));      // it keeps its own opening back
  ND.game.reduce = (x, ev, ctx) => { const r = real(x, ev, ctx); if (how && ctx.scorekeeper === 'a' && how(r)) { how = null; did = true; ['b', 'c', 'd'].forEach((id) => { sim.bot(id).broken = null; }); } return r; };
  // strike: true when it has done it. Then: who was told
  const run = (what, strike) => {
    did = false; how = strike; sim.how.hold = {};
    for (let i = 0; i < 400 && !did && !ph(sim, 'over')(); i++) { const b = sim.board('b'); if (b.phase === 'show' && sim.bot(b.turn.maker)) sim.bot(b.turn.maker).next(); sim.step(200); }
    sim.step(700);
    ok(did && ['b', 'c', 'd'].every((id) => sim.bot(id).broken === 'a'), what + ': every other copy says so', [did, ['b', 'c', 'd'].map((id) => sim.bot(id).broken), sim.board('b').phase]);
  };
  const own = (l) => l.find((p) => p.id === 'a'), some = (o) => Object.keys(o).length >= 1 && !o.a;
  sim.p('b').send({ t: 'start' });
  sim.how.hold = { listen: 1 };
  sim.until(() => sim.board('b').turn && sim.board('b').turn.maker === 'b' && sim.board('b').turn.opts, 600); ok(['a', 'b', 'c', 'd'].every((id) => !sim.bot(id).broken), 'up to here nothing was changed, and nobody complains');
  run('the scorekeeper exchanges its own locked guess after others have opened theirs', (b) => b.phase === 'open' && b.turn.maker === 'b' && some(b.turn.opened) && !!own(b.turn.picks) && (own(b.turn.picks).c = f.c, b.turn.opened.a = { v: 1, s: f.salt }, true));
  sim.how.read = { a: 'none' };
  run('it had not guessed and adds a guess afterwards', (b) => b.phase === 'open' && b.turn.maker === 'c' && some(b.turn.opened) && !own(b.turn.picks) && (b.turn.picks.push({ id: 'a', c: f.c }), b.turn.opened.a = { v: 1, s: f.salt }, true));
  sim.how.read = {};
  run('it goes back to the guessing, to guess again', (b) => b.phase === 'open' && b.turn.maker === 'd' && some(b.turn.opened) && (b.phase = 'listen', b.clock = { id: 'back', ms: 4000 }, b.turn.picks = b.turn.picks.filter((p) => p.id !== 'a'), true));
  run('it exchanges its locked vote', (b) => b.phase === 'count' && some(b.vote.opened) && !!own(b.vote.picks) && (own(b.vote.picks).c = g.c, b.vote.opened.a = { v: 'b', s: g.salt }, true));
  sim.until(ph(sim, 'over'), 100); sim.p('b').send({ t: 'start' });
  run('it exchanges its half of the deal once the random values are known', (b) => b.phase === 'make' && (b.deal.a.c = S.commit().c, true));
  ND.game.reduce = real;
}
{
  // nobody cheats: a late joiner, a leaver, a restart while recording, the scorekeeper leaves while guesses are opened
  const sim = room(['a', 'b', 'c', 'e']); sim.step(3000); sim.how.hold = { make: 1 }; sim.how.read = { e: 'none' };
  const still = () => all(sim, (b, id) => !sim.bot(id).broken && !sim.bot(id).alarm && !sim.bot(id).late);
  sim.p('b').send({ t: 'start' }); sim.until(ph(sim, 'make')); sim.reload('c'); sim.until(() => { const r = sim.board('a').redeal.c; return r && r.ok; }, 100);
  sim.join('f'); sim.how.hold = { vote: 1 }; sim.until(ph(sim, 'show'), 600);
  // e never committed to a guess and opens one all the same
  let t = sim.board('a').turn; const x = S.commitValue(t.target);
  ok(t.maker === 'a' && !t.opened.e && t.gain.e === undefined && t.gain.a === Object.keys(t.opened).filter((id) => t.opened[id].v === t.target).length, 'a player who did not guess gets nothing and brings the maker nothing', t.gain);
  sim.bot('a').next(); sim.until(() => sim.board('b').turn && sim.board('b').turn.maker === 'b' && sim.board('b').phase === 'open', 600);
  sim.p('e').send({ t: 'open', key: sim.board('b').turn.key, v: 0, s: x.salt }); sim.leave('a');
  ok(sim.until(ph(sim, 'show', 'b'), 400) && !sim.board('c').turn.opened.e && sim.board('c').turn.gain.e === undefined, 'nor by opening a guess that was never locked in', sim.board('c').turn && sim.board('c').turn.gain);
  sim.leave('e'); sim.reload('c'); sim.how.hold = {};
  ok(sim.until(ph(sim, 'over', 'b'), 2500) && still(), 'an honest game with a late joiner, leavers, restarts and a new scorekeeper: no copy complains', Object.keys(sim.tables).map((id) => [id, sim.bot(id).broken, sim.bot(id).alarm]));
}

// ---- every copy keeps its own list of the turns: a scorekeeper that writes a course of the game that never was ----
{
  const sim = room(['a', 'b', 'c']), T = () => sim.p('a'), copy = (x) => JSON.parse(JSON.stringify(x)); sim.step(3000);
  // a board signed by the scorekeeper, shown to everyone; its own copy keeps the true one
  const show = (mut) => { const t = T(), e = copy(t.board); if (mut) mut(e.g, e); e.rev = ++t.board.rev; delete e.sk; t.write('table', 'board', JSON.stringify(e), false); };
  const others = ['b', 'c'], told = (what) => others.every((id) => (what ? sim.bot(id)[what] : sim.bot(id).broken === 'a' || sim.bot(id).alarm));
  const forget = () => { show(); sim.step(400); ['a', 'b', 'c'].forEach((id) => { const k = sim.bot(id); k.books = {}; k.kept = null; k.broken = null; k.alarm = false; k.off = 0; k.warn = null; }); sim.step(400); };
  const quiet = () => !['a', 'b', 'c'].some((id) => sim.bot(id).broken || sim.bot(id).alarm || sim.bot(id).late);
  const says = (what, d) => ok(told(), what + ': every other copy says so', [others.map((id) => [sim.bot(id).broken, sim.bot(id).alarm]), d]);
  const opened = (from, id, key) => sim.wire.slice(from).some((w) => w.row.id === 'in:' + id && JSON.parse(w.row.d).list.some((x) => x.e.t === 'rv' && x.e.key === key));
  sim.how.hold = { make: 1, listen: 1, vote: 1 }; sim.p('b').send({ t: 'start' }); sim.until(ph(sim, 'make'));
  const calm0 = quiet();
  show((g) => { g.deal.b.pool = g.deal.b.pool.slice(0, 4); }); sim.step(400); says('the list a player is dealt from is cut to four orders'); forget();
  show((g) => { g.seeds.b = 'x'.repeat(24); }); sim.step(400); ok(sim.bot('b').broken === 'a', 'a random value that is not the one a player gave: that player is told'); forget();
  { // its own order, dealt again until it likes it. Once is the rule for a device that restarted
    const mine = copy(T().board.g), deal = sim.bot('a').deals[1], got = [];
    for (let i = 0; i < 3; i++) {
      const g = T().board.g; delete g.redeal.a; g.out.a = 'lost'; show(); sim.step(400);
      // (its page asks by itself the first time)
      if (i) { const m = sim.bot('a').deals[1] = S.commit(); T().send({ t: 'recommit', g: 1, c: m.c }); } sim.step(1500);
      got.push([!!sim.bot('a').hand(), told()]);
    }
    ok(JSON.stringify(got) === '[[true,false],[false,true],[false,true]]', 'the scorekeeper has its own order dealt again and again: the second time it gets no randomness, and every other copy says so', got);
    T().board.g = mine; sim.bot('a').deals[1] = deal; forget();
  }
  ok(calm0 && quiet(), 'and nothing is said about the true board');
  sim.how.hold = { vote: 1 }; sim.until(ph(sim, 'show'), 300); sim.step(400);
  const lie = (what, mut) => { show(mut); sim.step(2600); says(what, sim.board('b').scores); forget(); };
  const add = (g, k, m, w) => { g.log.push({ k, m, t: 0, b: w[0], w, v: { a: { v: 0 } }, o: [], r: g.log[0].r }); g.scores.a += 2; g.scores[m] += 1; };
  lie('finished turns that were never played, with their points', (g) => { add(g, '1.70', 'c', [1, 2, 3, 4]); add(g, '1.71', 'c', [1, 2, 3, 4]); });
  lie('one that looks like the next in line', (g) => { g.no = 2; g.done.push('b'); g.turn = null; g.phase = 'vote'; g.vote = { list: ['a', 'b'], picks: [], opened: {}, done: false }; add(g, '1.2', 'b', g.deal.b.pool.slice(0, 4)); });
  lie('a finished turn taken away with its points', (g) => { g.log = []; for (const k in g.scores) g.scores[k] = 0; });
  lie('a player taken off the scores', (g) => { delete g.scores.c; });
  // the next maker is made to open before the turn
  const fake = (g, e, no, phase) => { g.phase = phase; g.turn = { no, key: '1.' + no, maker: 'b', opts: phase === 'open' ? [1, 2, 3, 4] : null, heard: [], picks: [], plays: 0, opened: {}, rv: null, target: null, gain: null, objected: [], end: null }; g.clock = { id: 'q' + phase, ms: 5000 }; e.clock = { id: 'q' + phase, left: 5000, of: 5000 }; };
  let mark = sim.wire.length;
  show((g, e) => fake(g, e, 9, 'open')); sim.step(1000); show(); sim.step(1000);
  ok(!opened(mark, 'b', '1.9'), 'a made-up turn in its opening: the maker\'s device does not open the draw'); says('and'); forget();
  mark = sim.wire.length;
  show((g, e) => { g.no = 2; g.done.push('b'); fake(g, e, 2, 'listen'); }); sim.step(600);
  const four = sim.bot('b').hand().opts;
  show((g, e) => { g.no = 2; g.done.push('b'); fake(g, e, 2, 'open'); g.turn.opts = four; }); sim.step(1000); show(); sim.step(600);
  ok(!opened(mark, 'b', '1.2'), 'the next turn shown for a moment, with nobody\'s guess: not opened either'); says('and'); forget(); delete sim.bot('b').done['o1.2'];
  // the four orders in another sequence while the others guess
  const t = T(), w = t.write.bind(t); let on = true;
  t.write = (col, id, d, f) => { if (id === 'board' && on) { const e = JSON.parse(d), x = e.g.turn; if (e.g.phase === 'listen' && x.maker === 'b' && x.opts) { x.opts.push(x.opts.shift()); d = JSON.stringify(e); } } return w(col, id, d, f); };
  sim.bot('a').next(); sim.until(() => sim.board('c').turn && sim.board('c').turn.maker === 'b' && sim.board('c').phase !== 'listen', 500); sim.step(1000);
  says('the four orders shown in another sequence while the others guess'); on = false;
  ok(sim.until(ph(sim, 'void'), 100) && !sim.board('c').turn.rv && sim.board('c').scores.a === T().board.g.scores.a, 'and the maker\'s device does not open: nobody scores'); forget();
  sim.how.hold = {}; sim.until(ph(sim, 'over'), 1500); sim.step(400);
  ok(sim.board('b').vote.done && quiet(), 'the rest of the game is played as always', sim.board('b').phase);
  lie('the counted vote taken away with its points', (g) => { ND.tally(g.vote.list, g.vote.opened).win.forEach((id) => { g.scores[id] -= 3; }); g.vote = null; });
}

{
  // a device that restarted has forgotten its guess and its vote: it does not call them false
  const sim = room(['a', 'b', 'c']); sim.step(3000); sim.p('a').send({ t: 'start' });
  sim.until(ph(sim, 'replay'), 400); sim.reload('b'); sim.until(ph(sim, 'show'), 100); sim.step(1500);
  ok(sim.board('a').turn.gain.b === 2 && !sim.board('a').turn.objected.length && !sim.bot('b').warn, 'a listener restarts after guessing: the true guess still counts, and nobody objects', sim.board('a').turn.objected);
  sim.until(ph(sim, 'over'), 1500); sim.reload('c'); sim.step(6000);
  ok(sim.board('c') && sim.board('c').vote.opened.c && calm(sim), 'and after the vote: no copy complains', sim.bot('c').alarm);
}

// ---- a locked choice names its player: a guest that copies a neighbour's commitment from the board and waits for the opening ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000); sim.how.read = { d: 'none' }; sim.how.vote = { d: 'none' };
  const thief = sim.p('d'), got = {}; let tries = 0;
  // d never plays: it sends c's commitment as its own, then c's opening as its own
  const copy = () => {
    const b = sim.board('d'), t = b && b.turn, say = (k, e) => { if (!got[k]) { got[k] = 1; tries++; thief.send(e); } };
    if (t && t.maker !== 'c' && t.maker !== 'd') {
      const p = t.picks.find((x) => x.id === 'c'), o = t.opened.c || thief.pending('c').concat(thief.recent('c')).filter((e) => e.t === 'open' && e.key === t.key)[0];
      if (b.phase === 'listen' && p) say('p' + t.key, { t: 'pick', key: t.key, c: p.c });
      if (b.phase === 'open' && o) say('o' + t.key, { t: 'open', key: t.key, v: o.v, s: o.s });
    }
    if (b && b.vote) {
      const p = b.vote.picks.find((x) => x.id === 'c'), o = b.vote.opened.c || thief.recent('c').filter((e) => e.t === 'vopen' && e.g === b.gid)[0];
      if (b.phase === 'vote' && p) say('vp', { t: 'vote', g: b.gid, c: p.c });
      if (b.phase === 'count' && o) say('vo', { t: 'vopen', g: b.gid, v: o.v, s: o.s });
    }
  };
  sim.p('a').send({ t: 'start' }); const s = [];
  for (let i = 0; i < 1800 && !ph(sim, 'over')(); i++) { copy(); sim.step(100); const t = sim.board('a').turn; if (t && t.gain && got['o' + t.key]) s[t.no] = [t.gain.d, t.opened.d, t.gain.c, t.gain[t.maker]]; }
  const r = s.filter(Boolean), b = sim.board('a');
  ok(tries === 6 && r.length === 2 && r.every((x) => x[0] === undefined && !x[1] && x[2] === 2 && x[3] === 2), 'a guess copied from a neighbour cannot be opened: it scores nothing, for the thief or for the maker', [tries, r]);
  ok(b.vote.picks.some((p) => p.id === 'd') && !b.vote.opened.d && b.vote.opened.c, 'nor can a copied vote', b.vote);
  ok(['a', 'b', 'c'].every((id) => { const k = sim.bot(id); return !k.broken && !k.alarm && !k.late && !k.warn; }), 'and nobody else is accused of it');
  // the same player sends an old commitment of its own again in the next game
  const old = sim.bot('d').deals[1], send = thief.send.bind(thief); thief.send = (e) => send(e.t === 'commit' ? Object.assign({}, e, { c: old.c }) : e);
  sim.how.hold = { make: 1 }; ['a', 'b', 'c'].forEach((id) => { const k = sim.bot(id), seals = k.seals; k.seals = function (x) { if (x.gid === 2 && !x.cid) return; seals.call(k, x); }; });      // (these copies first hear of the new game when the deal is locked)
  sim.p('a').send({ t: 'start' }); const again = sim.until(() => { const x = sim.p('a').board.g; return x.gid === 2 && x.cid && x.deal.d.c === old.c; }); sim.step(2000);
  ok(again && ['a', 'b', 'c'].every((id) => !sim.bot(id).broken), 'a guest that uses an old commitment again does not make every screen accuse the scorekeeper', ['a', 'b', 'c'].map((id) => sim.bot(id).broken));
}

// ---- what I sent counts, or I am told: a scorekeeper that leaves things of others out ----
for (const what of ['value', 'clip', 'guess', 'opening', 'vote', 'nothing']) {
  const sim = room(['a', 'b', 'c', 'd']), real = ND.game.reduce, told = {}; sim.step(3000);
  const drop = { value: 'seed', clip: 'clip', guess: 'pick', opening: 'open', vote: 'vote' }[what]; let orders = 0;
  ND.game.reduce = (x, ev, ctx) => {
    if (ctx.scorekeeper !== 'a') return real(x, ev, ctx);
    if (what !== 'value') return ev.t === drop && ev.from === 'b' ? x : real(x, ev, ctx);
    // it waits for all random values, works out its own order for every choice of them, and keeps the choice it likes best
    const was = x.phase, r = real(x, ev, ctx); if (was !== 'deal' || r.phase !== 'make' || orders) return r;
    const non = sim.bot('a').deals[r.gid].nonce, sets = [['b'], ['c'], ['d'], ['b', 'c'], ['b', 'd'], ['c', 'd'], ['b', 'c', 'd']].map((ids) => { const s = { a: r.seeds.a }; ids.forEach((i) => { s[i] = r.seeds[i]; }); return s; });
    orders = new Set(sets.map((s) => ND.hand(non, ND.pubFor(s, 'a'), r.deal.a.pool).target)).size; r.seeds = sets[1]; return r;
  };
  sim.p('b').send({ t: 'start' });
  for (let i = 0; i < 4000 && !ph(sim, 'over')(); i++) { sim.step(100); for (const id in sim.tables) { const l = sim.bot(id).late; if (l) (told[id] || (told[id] = {}))[l.k + l.by] = 1; } }
  ND.game.reduce = real; const say = Object.keys(told).sort().map((id) => id + ':' + Object.keys(told[id]).join()).join(' ');
  const want = { value: 'b:valuea d:valuea', clip: 'b:clipa', guess: 'b:guessa', opening: 'b:guessa', vote: 'b:votea', nothing: '' }[what];
  ok(ph(sim, 'over')() && say === want && (what !== 'value' || orders > 1), what === 'nothing' ? 'when nothing is left out, nobody is told anything' : 'the scorekeeper leaves out ' + { value: 'random values, to choose its own order' , clip: 'a noise', guess: 'a guess', opening: 'the opening of a guess', vote: 'a vote' }[what] + ': the players they came from are told, and only they', [say, orders]);
}

// ---- late, leaving, the scorekeeper leaving, down to two, down to one ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000); sim.how.hold = { make: 1, listen: 1 };
  sim.p('a').send({ t: 'start' }); sim.until(ph(sim, 'make'));
  sim.join('e'); sim.step(2500);
  ok(sim.board('e').players.indexOf('e') < 0 && !sim.bot('e').canMake() && sim.bot('e').hand() === null, 'a late joiner has no brief');
  sim.leave('d'); sim.how.hold = { listen: 1 };
  ok(sim.until(ph(sim, 'listen')) && sim.board('b').players.indexOf('e') >= 0, 'a player leaves while recording: nobody waits; the late joiner plays from the first turn');
  sim.until(() => !!sim.board('b').turn.opts, 50); sim.how.read = { e: 'none' };
  sim.join('f'); sim.step(2500);
  ok(sim.bot('f').cannotPick() === 'watch' && sim.bot('f').clip('a') === clipOf('a'), 'someone who comes in mid-turn hears the clip and only watches');
  sim.how.hold = {}; sim.step(1500);
  ok(sim.board('b').phase === 'listen' && sim.board('b').turn.picks.length === 2, 'the turn waits for the last guess');
  sim.leave('e'); ok(sim.until(ph(sim, 'show'), 60) && sim.board('b').turn.gain.a === 2, 'that player leaves: the reveal comes at once', sim.board('b').turn.gain);
  sim.how.hold = { listen: 1 }; sim.bot('a').next(); sim.until(() => sim.board('a').turn && sim.board('a').turn.maker === 'b' && sim.board('a').turn.opts, 60);
  ok(sim.board('a').players.indexOf('f') >= 0, 'the next turn deals the newcomer in');
  // the scorekeeper leaves in the middle of a turn, with guesses on the table
  sim.bot('a').pick(0); sim.step(500); const s = JSON.stringify(sim.board('b').scores);
  sim.leave('a'); sim.how.hold = {};
  ok(sim.until(ph(sim, 'show', 'b'), 400) && sim.p('c').view().scorekeeper === 'b' && JSON.stringify(sim.board('c').scores) !== s && calm(sim), 'the scorekeeper leaves mid-turn: the next seat carries on and the turn is scored', sim.board('c').turn.gain);
  // the maker leaves in the middle of their own turn
  sim.how.hold = { listen: 1 }; sim.until(() => sim.board('b').turn && sim.board('b').turn.maker === 'c' && sim.board('b').turn.opts, 400);
  const s2 = JSON.stringify(sim.board('b').scores); sim.leave('c');
  ok(sim.until(ph(sim, 'void', 'b'), 60) && sim.board('b').turn.end === 'left' && JSON.stringify(sim.board('b').scores) === s2, 'the maker leaves: the turn ends and nobody scores');
  ok(sim.until(ph(sim, 'over', 'b'), 100), 'no clip is left and only two are here: no vote, the scores');
  sim.p('b').send({ t: 'start' }); sim.step(600); ok(sim.board('b').phase === 'over', 'two people cannot start: it takes three');
}
{
  const sim = room(['a', 'b', 'c']); sim.step(3000); sim.how.hold = { listen: 1 };
  sim.p('a').send({ t: 'start' }); sim.until(ph(sim, 'listen')); sim.leave('c'); sim.how.hold = {};
  ok(sim.until(() => sim.board('a').turn && sim.board('a').turn.maker === 'b' && sim.board('a').phase === 'show', 600), 'down to two: the clips that are there are still played');
  ok(sim.until(ph(sim, 'over'), 400) && sim.board('a').note === null, 'then the scores, without a vote');
  const two = room(['a', 'b', 'c']); two.step(3000); two.how.hold = { listen: 1 }; two.p('a').send({ t: 'start' }); two.until(ph(two, 'listen'));
  two.leave('a'); two.leave('b'); ok(two.until(ph(two, 'over', 'c'), 400) && two.board('c').note === 'few', 'one person left: the game ends, nothing hangs', two.board('c').note);
}

// ---- restarts, a sleeping maker, "Watch instead" ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000); sim.how.hold = { make: 1, listen: 1 };
  sim.p('a').send({ t: 'start' }); sim.until(ph(sim, 'make'));
  const c1 = sim.board('a').deal.b.c;
  sim.reload('b'); ok(sim.until(() => { const r = sim.board('a').redeal.b; return r && r.ok && !!sim.bot('b').hand(); }, 100) && sim.board('a').deal.b.c !== c1 && !sim.board('a').out.b, 'a device that restarts while recording has lost its brief: it is dealt another one, with fresh randomness', sim.board('a').out);
  const hb = sim.bot('b').hand(); ok(hb && ND.briefs()[hb.target].fam === sim.board('a').deal.b.fam && ['a', 'c', 'd'].every((id) => sim.bot(id).hand()), 'from the same family; nobody else\'s brief changes');
  sim.p('b').send({ t: 'recommit', g: 1, c: 'x'.repeat(24) }); sim.p('c').send({ t: 'recommit', g: 1, c: 'x'.repeat(24) }); sim.step(500);
  ok(sim.board('a').deal.b.c !== 'x'.repeat(24) && sim.board('a').deal.c.c !== 'x'.repeat(24), 'nobody can ask for another brief because they do not like theirs');
  sim.reload('b'); ok(sim.until(() => sim.board('a').out.b === 'lost', 100) && !sim.bot('b').hand(), 'only once a game: after a second restart that player guesses and votes');
  sim.how.hold = { listen: 1 }; sim.until(ph(sim, 'listen')); sim.until(() => !!sim.board('a').turn.opts, 50);
  sim.reload('b'); ok(sim.until(() => sim.board('b') && sim.board('b').turn && sim.bot('b').cannotPick() === '' && !!sim.bot('b').clip('a'), 100), 'a listener reloads mid-turn: the new copy has the clip and can guess');
  sim.how.hold = {}; ok(sim.until(ph(sim, 'show'), 100) && sim.board('c').turn.gain.b === 2, 'and that guess counts', sim.board('c').turn.gain);
  sim.how.hold = { listen: 1 }; sim.until(() => sim.board('a').turn && sim.board('a').turn.maker === 'c', 400); sim.reload('c');
  ok(sim.until(ph(sim, 'void'), 100) && sim.board('a').turn.end === 'restart', 'the maker\'s device restarts in their turn: nobody scores, the game goes on');
  sim.until(() => sim.board('a').turn && sim.board('a').turn.maker === 'd', 100); sim.freeze('d');
  ok(sim.until(ph(sim, 'void'), 250) && sim.board('a').turn.end === 'left', 'a maker away for 15 s ends the turn like one who left');
  sim.thaw('d'); sim.step(1500); sim.until(ph(sim, 'over'), 200); sim.how.hold = { make: 1 };
  sim.p('a').send({ t: 'start' }); sim.until(ph(sim, 'make')); sim.watch('d'); sim.how.hold = { listen: 1 };
  ok(sim.until(ph(sim, 'listen'), 100) && !sim.board('a').clips.d, '"Watch instead" while recording: nobody waits for that player');
  sim.sit('d'); sim.step(1500); sim.until(() => !!sim.board('a').turn.opts, 50);
  ok(sim.bot('d').cannotPick() === '', 'sitting down again: that player guesses at once');
}

// ---- one player's part of the deal comes too late: they are dealt in while the others record ----
{
  const sim = room(['a', 'b', 'c']); sim.step(3000); sim.how.make = { a: 'none', b: 'none', c: 'none' };
  const send = sim.p('b').send.bind(sim.p('b')); sim.p('b').send = (e) => (e.t === 'commit' ? undefined : send(e));
  sim.p('a').send({ t: 'start' });
  ok(sim.until(() => sim.board('a').phase === 'make' && !!sim.bot('b').hand(), 300) && !sim.board('a').out.b && sim.board('a').redeal.b.ok, 'a commitment that did not arrive in time: that player gets an order all the same', sim.board('a').out);
  sim.how.make = {}; ok(sim.until(() => sim.board('a').turn && sim.board('a').turn.maker === 'b' && sim.board('a').phase === 'show', 600) && sim.board('c').turn.gain.b === 2 && calm(sim), 'and their noise is played, guessed and checked like any other', sim.board('c').turn);
}

// ---- five players, everyone leaves one by one: nothing hangs ----
{
  const ids = 'abcde'.split(''), sim = room(ids); sim.step(4000);
  sim.p('a').send({ t: 'start' });
  ok(sim.until(ph(sim, 'show'), 600) && sim.board('e').turn.gain.a === 4, 'five players: the first turn is scored', sim.board('e').turn && sim.board('e').turn.gain);
  for (const id of ['a', 'b']) { sim.step(3000); sim.leave(id); }
  ok(sim.until(ph(sim, 'over', 'd'), 2500) && calm(sim) && sim.board('d').log.length >= 3, 'two leave, each while keeping score: the other three play to the end', sim.board('d').log.length);
}

// ---- everyone hears it at the same moment, whatever their clocks say ----
for (const lag of [80, 250]) {
  const ids = ['a', 'b', 'c', 'd', 'e'], skew = { a: 0, b: 7300, c: -912000, d: 41, e: 3600000 }, sim = room(ids, { lag }), beats = {}, at = {}; let tick = 0;
  // news from the store comes late and unevenly: a copy may read the table up to 300 ms after the others
  const step = (n) => { for (let i = 0; i < n; i++) { sim.step(100); tick++; for (const id in sim.tables) { if ((tick * 7 + id.charCodeAt(0) * 3) % 4 === 0) continue;
    const g = beats[id] && beats[id].p === sim.p(id) ? beats[id] : (beats[id] = new ND.Together(sim.p(id), () => 1.7e12 + sim.t + (skew[id] || 0)));
    g.step(); const k = g.key(), x = g.at(); if (k && x !== null) (at[k] || (at[k] = {}))[id] = x - 1.7e12 - (skew[id] || 0); } } };
  sim.step(3000); sim.how.make = { a: 'none', b: 'none', c: 'none', d: 'none', e: 'none' }; sim.p('b').send({ t: 'start' });
  step(60); sim.how.make = {}; sim.how.hold = { listen: 1 };
  for (let i = 0; i < 40 && !(sim.board('a').turn && sim.board('a').turn.opts); i++) step(2);
  step(40); sim.how.hold = {}; for (let i = 0; i < 100 && sim.board('a').phase !== 'show'; i++) step(1);
  let v = Object.values(at['1.1.1'] || {}), spread = Math.max(...v) - Math.min(...v);
  ok(v.length === 5 && spread <= 200, 'lag ' + lag + ' ms, clocks up to an hour apart: five copies start the noise within 200 ms', at);
  ok(calm(sim), 'and with news that slow, nothing anybody sent came too late');
  { const n = sim.wire.filter((w) => w.col === 'beat' && w.by === 'c').length; ok(n >= 2 && n <= 6, 'measuring takes a handful of tiny rows, not a stream', n); }
  if (lag !== 80) continue;
  // the scorekeeper is gone when the second replay comes: the next one's clock counts, or the board alone
  sim.how.hold = { listen: 1 }; sim.bot('a').next(); for (let i = 0; i < 60 && !(sim.board('b').turn.maker === 'b' && sim.board('b').turn.opts); i++) step(1);
  sim.leave('a'); step(60); sim.how.hold = {}; for (let i = 0; i < 300 && sim.board('b').phase !== 'show'; i++) step(1);
  v = Object.values(at['1.2.1'] || {}); spread = Math.max(...v) - Math.min(...v);
  ok(v.length === 4 && sim.p('c').view().scorekeeper === 'b' && spread <= 200, 'lag ' + lag + ' ms: the scorekeeper left before: still together', [at['1.2.1'], spread]);
  {      // a scorekeeper that names a silly time
    const g = beats.b; g.at(); sim.how.hold = { listen: 1 }; sim.bot('b').next(); for (let i = 0; i < 60 && !(sim.board('c').turn.maker === 'c' && sim.board('c').turn.opts); i++) step(1);
    const put = sim.p('b').put.bind(sim.p('b')); sim.p('b').put = (c, id, d, o) => put(c, id, d && d.go ? Object.assign({}, d, { go: { k: d.go.k, at: d.go.at + 60000 } }) : d, o);
    sim.how.hold = {}; for (let i = 0; i < 100 && sim.board('c').phase !== 'show'; i++) step(1);
    v = at['1.3.1'] || {}; ok(['c', 'd', 'e'].every((id) => Math.abs(v[id] - v.b) < 900), 'a start that does not fit the board is not believed: the board\'s own time counts', v);
  }
}

// ---- the same with rows that take 0.1 to 0.4 s, and up to 0.25 s more on the way back: no signatures here, so many tries ----
{
  let worst = 0, sum = 0, most = 0; const N = 150, ids = ['s', 'b', 'c', 'd', 'e', 'f', 'g'], rnd = (a, b) => a + Math.random() * (b - a);
  for (let k = 0; k < N; k++) {
    let t = 1.7e12, phase = 'make', from = 0; const store = {}, skew = {}, beats = {}, at = {}; let rows = 0;
    ids.forEach((id) => {
      store[id] = {}; skew[id] = id === 's' ? 0 : rnd(-1e7, 1e7);
      const late = id === 's' ? 0 : rnd(100, 600);      // when this copy hears of the replay
      beats[id] = new ND.Together({
        view: () => { const p = phase === 'replay' && t >= from + late ? 'replay' : phase === 'replay' ? 'listen' : phase; return { me: id, scorekeeper: 's', amScorekeeper: id === 's', clockMs: 5000, msLeft: 5000 - (t - from - late), board: { gid: 1, phase: p, turn: p === 'make' ? null : { key: '1.1', plays: 1 } } }; },
        get: (c, r) => (store[id][r] ? store[id][r].d : null), list: () => Object.keys(store[id]).map((r) => ({ from: r.slice(5), data: store[id][r].d })),
        put: (c, r, d) => { rows++; const x = JSON.parse(JSON.stringify(d)), n = rows; ids.forEach((o) => { if (o !== id) queue.push({ at: t + rnd(125, 375) + (id === 's' ? rnd(0, 250) : 0), o, r, d: x, n }); }); }
      }, () => t + skew[id]);
    });
    const queue = [];
    for (let i = 0; i < 700; i++) {
      t += 20; if (i === 300) phase = 'listen'; if (i === 450) { phase = 'replay'; from = t; }
      for (let q = queue.length - 1; q >= 0; q--) if (queue[q].at <= t) { const x = queue.splice(q, 1)[0], old = store[x.o][x.r]; if (!old || old.n < x.n) store[x.o][x.r] = { d: x.d, n: x.n }; beats[x.o].step(); }
      if (i % 12 === 0) ids.forEach((id) => beats[id].step());
      ids.forEach((id) => { if (at[id] == null) { const x = beats[id].at(); if (x !== null) at[id] = x - skew[id]; } });
    }
    const v = Object.values(at), sp = Math.max(...v) - Math.min(...v); if (v.length < 7) worst = 1e9; worst = Math.max(worst, sp); sum += sp; most = Math.max(most, rows);
  }
  ok(worst < 300, 'slow and uneven news, seven copies, ' + N + ' tries: the starts are never 300 ms apart', { worst: Math.round(worst), mean: Math.round(sum / N), rows: most });
}

// ---- small rules ----
{
  const b = { players: ['a', 'b', 'c', 'd'], scores: {}, log: [{ k: '1.1', m: 'a', t: 0, b: 10, w: [10, 11, 12, 13], v: { b: { v: 2 }, c: { v: 2 }, d: { v: 0 } }, o: [] }] };
  ok(ND.awards(b).miss.n === 2 && ND.awards(b).miss.w === 12 && ND.awards(b).miss.id === 'a', 'the best mix-up: the wrong order most players took for the right one', ND.awards(b).miss);
  b.log[0].v.c.v = 1; ok(!ND.awards(b).miss, 'one player alone is no mix-up');
}
{
  // tapping without listening: always the same card, or any card, against one careful player
  const pool = [0, 1, 2, 3, 4, 5, 6, 7]; let fix = 0, any = 0; const N = 2000;
  for (let i = 0; i < N; i++) { const h = ND.hand('blind' + i, 'p', pool), t = h.opts.indexOf(h.target); fix += ND.points('m', { x: { v: 0 } }, t).gain.x; any += ND.points('m', { x: { v: Math.floor(Math.random() * 4) } }, t).gain.x; }
  ok(fix / N < 0.6 && any / N < 0.6 && ND.RIGHT / 2 > 0.6, 'guessing blindly earns about half a point a noise, a careful ear two', [fix / N, any / N]);
}
{
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  sim.bot('b').saved = [0, 1, 2, 3]; sim.step(1000); sim.p('c').send({ t: 'seen', ids: [-1, 1e9, 'x', 2.5, 7] }); sim.step(600);
  ok(sim.board('a').used.slice().sort().join() === '0,1,2,3,7', 'a device tells the table what it has seen tonight; nonsense is ignored', sim.board('a').used);
  sim.p('c').send({ t: 'seen', ids: ND.briefs().map((x, i) => i) }); sim.step(600); sim.how.hold = { make: 1 }; sim.p('a').send({ t: 'start' });
  ok(sim.until(ph(sim, 'make')) && sim.board('a').used.length === 0, 'when all briefs have been seen they start again');
  sim.p('b').send({ t: 'end' }); ok(sim.until(ph(sim, 'over'), 50) && sim.board('c').note === 'ended', 'a player can end the game');
  sim.p('c').send({ t: 'lobby' }); sim.step(600); ok(sim.board('a').phase === 'lobby', 'and go back to the lobby');
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
