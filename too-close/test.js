// Too Close rules, tested under node: the match, the crop, the points, and whole games played by several
// simulated copies over a shared store, with players who leave and who cheat.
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
require('./content.js'); require('./game.js'); require('./secret.js');
const TC = globalThis.TC, S = Party.secrets;
let pass = 0, fail = 0;
function ok(cond, what, detail) {
  if (cond) { pass++; console.log('PASS ' + what); } else { fail++; console.log('FAIL ' + what + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')); }
}

// ---------------------------------------------------------------- the match ----
{
  const M = (names, g) => TC.match(names, g);
  ok(M(['toothbrush'], 'Toothbrush') === 'hit' && M(['toothbrush'], '  TOOTHBRUSH ') === 'hit', 'case and spaces do not matter');
  ok(M(['toothbrush'], 'a toothbrush') === 'hit' && M(['toothbrush'], 'the toothbrush') === 'hit' && M(['key'], 'my key') === 'hit', 'articles are ignored');
  ok(M(['toothbrush'], 'toothbrushes') === 'hit' && M(['scissors'], 'scissor') === 'hit' && M(['cherry'], 'cherries') === 'hit' && M(['box'], 'boxes') === 'hit', 'plurals count');
  ok(M(['toothbrush'], 'toothbursh') === 'hit' && M(['toothbrush'], 'tothbrush') === 'hit' && M(['umbrella'], 'umbrela') === 'hit' && M(['candle'], 'candel') === 'hit', 'a typo is forgiven');
  ok(M(['key'], 'kay') === 'no' && M(['mug'], 'mud') === 'no' && M(['fork'], 'form') === 'hit', 'words of three letters must be exact; four letters allow one slip');
  ok(M(['toothbrush'], 'tooth brush') === 'hit' && M(['paper clip'], 'paperclip') === 'hit' && M(['light bulb'], 'light-bulb') === 'hit', 'spaces and hyphens inside a name do not matter');
  ok(M(['clothes peg', 'peg'], 'peg') === 'hit' && M(['mug', 'cup'], 'Cup') === 'hit' && M(['mug', 'cup'], 'glass') === 'no', 'the other accepted name counts');
  ok(M(['corn on the cob'], 'corn cob') === 'hit' && M(['corn on the cob'], 'cob of corn') === 'hit' && M(['watering can'], 'can watering') === 'hit', 'several words: right in any order, small words ignored');
  ok(M(['key'], 'door key') === 'hit' && M(['key'], 'key fork mug') !== 'hit' && M(['key'], 'big old key') !== 'hit', 'one extra word is fine, a list of words is not a right guess');
  ok(M(['watering can'], 'can') === 'near' && M(['toothbrush'], 'brush') === 'near' && M(['toothbrush'], 'hairbrush') === 'near' && M(['light bulb'], 'lamp') === 'no', 'a part of the name is a near miss, not right');
  ok(M(['toothbrush'], '') === 'no' && M(['toothbrush'], '   ') === 'no' && M([], 'x') === 'no', 'an empty guess is wrong');
  ok(M(['Zahnbürste'], 'zahnburste') === 'hit' && M(['cepillo'], 'el cepillo') === 'hit' && M(['牙刷'], '牙刷') === 'hit' && M(['牙刷'], '牙膏') === 'no', 'names in other languages: accents off, signs exact');
  ok(TC.slips('abcd', 'abdc') === 1 && TC.slips('abcd', 'abc') === 1 && TC.slips('abcd', 'xbcd') === 1 && TC.slips('abcd', 'abcd') === 0, 'slips: swap, drop, change');
  ok(JSON.stringify(TC.cleanNames([' Mug ', 'mug', 'the mug', 'Cup', '', 7, '<b>'])) === JSON.stringify(['Mug', 'Cup', 'b']) && TC.cleanNames(['', '  ']) === null && TC.cleanNames('mug') === null, 'names are tidied: no doubles, no markup, at least one');
  const C = globalThis.PARTY_CONTENT;
  ok(C.objects.length >= 20 && C.objects.every((o) => TC.cleanNames([o.name].concat(o.also))[0] === o.name && /^o-[a-z]+$/.test(o.id)) && new Set(C.objects.map((o) => o.id)).size === C.objects.length, 'every built-in picture has an id and a name');
  ok(C.objects.every((o) => [o.name].concat(o.also).every((n) => M([o.name].concat(o.also), n) === 'hit')), 'every name of a built-in picture matches itself');
}

// ---------------------------------------------------------------- the crop and the points ----
{
  const r1 = TC.cropRect(1, 0.5, 0.5), r5 = TC.cropRect(5, 0.2, 0.9), edge = TC.cropRect(2, 0.99, 0.01);
  ok(r1.w === TC.SCALES[0] && Math.abs(r1.x - 0.45) < 1e-9 && r5.x === 0 && r5.y === 0 && r5.w === 1, 'the crop starts at a tenth of the picture around the chosen spot and ends as the whole picture', [r1, r5]);
  ok(edge.x + edge.w <= 1 + 1e-9 && edge.y === 0 && TC.cropRect(3, 'x', null).x === 0.5 - TC.SCALES[2] / 2, 'a crop never leaves the picture; a bad spot means the middle', edge);
  let widen = true; for (let s = 2; s <= 5; s++) { const a = TC.cropRect(s - 1, 0.3, 0.7), b = TC.cropRect(s, 0.3, 0.7); if (!(b.w > a.w && b.x <= a.x + 1e-9 && b.y <= a.y + 1e-9 && b.x + b.w >= a.x + a.w - 1e-9 && b.y + b.h !== 0)) widen = false; }
  ok(widen && TC.SCALES.length === TC.STEPS && TC.STEPS * TC.STEP_MS === 45000, 'each step holds the one before; five steps make 45 s');
  const turn = (hits, more) => Object.assign({ owner: 'o', ok: true, hits }, more || {});
  ok(JSON.stringify(TC.score(turn([{ id: 'a', s: 1 }, { id: 'b', s: 2 }, { id: 'c', s: 3 }, { id: 'd', s: 4 }, { id: 'e', s: 5 }]))) === JSON.stringify({ a: 5, b: 4, c: 3, d: 2, e: 1, o: 6 }), 'guessers 5/4/3/2/1 by step; the owner 2 for each who needed step 3 or later');
  ok(TC.score(turn([{ id: 'a', s: 1 }, { id: 'b', s: 1 }])).o === 0 && TC.score(turn([])).o === 0 && TC.score(turn([{ id: 'a', s: 2 }])).o === 0, 'the owner gets nothing if everybody had it at once, or nobody did');
  ok(JSON.stringify([1, 2, 3, 4, 5].map((s) => TC.score(turn([{ id: 'a', s, acc: 1 }])).a)) === '[3,2,2,1,1]' && TC.score(turn([{ id: 'a', s: 4, acc: 1 }, { id: 'b', s: 4 }])).o === 2, 'a miss the owner counts is worth half its step, rounded up, and nothing to the owner');
  ok(Object.keys(TC.score(turn([{ id: 'a', s: 3 }], { ok: false }))).length === 0 && Object.keys(TC.score(turn([{ id: 'a', s: 3 }], { foul: 'commit' }))).length === 0 && TC.score(turn([{ id: 'a', s: 3 }], { protest: ['b'] })).o === 0, 'no checked reveal, no points; a refused right guess costs the owner the picture');
}

// ---------------------------------------------------------------- whole games ----
const NAMES = { a: ['teapot', 'tea pot'], b: ['toothbrush', 'brush'], c: ['bicycle', 'bike'], d: ['umbrella', 'brolly'], e: ['padlock', 'lock'], f: ['candle', 'wax candle'] };
function room(names, o) {
  const sim = Party.sim(TC.game, names, Object.assign({ side: ['live', 'crop'] }, o || {}));
  sim.botOf = {};
  sim.bot = (id) => sim.botOf[id] || (sim.botOf[id] = new TC.Keeper(sim.p(id), { now: () => Date.UTC(2026, 0, 1) + sim.t, auto: () => { if (sim.bots.auto[id]) sim.botOf[id].offer(NAMES[id], (s) => 'pic-' + id + '-' + s, [0.25, 0.75]); } }));
  // offer: who offers a picture in the setup; at: { id: step at which they guess right }; wrong: { id: [texts] }
  sim.bots = { offer: {}, at: {}, wrong: {}, auto: {} };
  sim.step = (ms) => {
    for (let end = sim.t + ms; sim.t < end;) {
      sim.run(100, 50);
      for (const id in sim.tables) {
        if (sim.tables[id].frozen) continue;
        let a = sim.bot(id); const v = sim.p(id).view(), b = v.board;
        if (a.p !== sim.p(id)) { delete sim.botOf[id]; a = sim.bot(id); }
        a.step();
        if (!b) continue;
        if (b.phase === 'setup' && sim.bots.offer[id] && !a.hasPhoto() && !b.ready[id] && !a.done['ff' + b.gid + b.ready[id]]) a.offer(NAMES[id], (s) => 'pic-' + id + '-' + s, [0.25, 0.75]);
        if (b.phase === 'look' && b.turn.owner !== id && !a.cannotGuess()) {
          const w = sim.bots.wrong[id] || [];
          if (a.guesses.length < w.length) a.guess(w[a.guesses.length]);
          const at = sim.bots.at[id];
          if (at != null && b.turn.step >= at && !a.guesses.some((g) => g.text === NAMES[b.turn.owner][1])) a.guess(NAMES[b.turn.owner][1]);
        }
      }
    }
  };
  sim.until = (fn, max) => { for (let i = 0; i < (max || 900) && !fn(); i++) sim.step(100); const r = fn(); sim.step(300); return r; };
  return sim;
}
const all = (sim, fn) => Object.keys(sim.tables).every((id) => fn(sim.board(id), id));
const fold = (s) => TC.fold(s);
// every name of a picture, searched in everything any client could read
function leaked(wire, names) {
  const hay = wire.map((w) => fold(w.row.d)).join('\n');
  // A short name ("bike") turns up by chance inside the random text of keys and signatures, so it counts only as
  // a word of its own; a name of eight letters or more counts anywhere.
  return names.filter((n) => fold(n).length >= 8 ? hay.indexOf(fold(n)) >= 0 : new RegExp('(^|[^a-z0-9])' + fold(n) + '($|[^a-z0-9])').test(hay));
}
const revealAt = (sim, id) => sim.wire.findIndex((w) => w.row.id === 'in:' + id && /"t":"reveal"/.test(w.row.d));

// ---- a whole game with four players ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  sim.p('a').send({ t: 'start' });
  ok(sim.until(() => all(sim, (b) => b.phase === 'setup')), 'Start opens the setup on every copy');
  sim.bots.offer = { a: 1, b: 1, c: 1 }; sim.step(1500);
  ok(all(sim, (b) => b.phase === 'setup' && Object.keys(b.ready).length === 3), 'the setup waits for everyone', sim.board('a').ready);
  sim.bots.offer.d = 1;
  sim.bots.at = { b: 1, c: 3, d: 5, a: 2 }; sim.bots.wrong = { d: ['spaceship', 'tea cup'] };
  ok(sim.until(() => all(sim, (b) => b.phase === 'look')), 'when everyone has a picture the first look opens');
  const t0 = sim.board('b').turn;
  ok(t0.owner === 'a' && t0.step === 1 && t0.c && t0.c.length >= 20 && !t0.rv, 'the first owner in seat order; the board holds a commitment, not the name', t0);
  sim.step(600);
  ok(all(sim, (b, id) => { const c = sim.bot(id).crop(); return c && c.s === 1 && c.img === 'pic-a-1'; }), 'every copy sees the crop of step 1');
  ok(sim.bot('b').mine().names[0] === 'toothbrush' && sim.bot('a').mine().names[0] === 'teapot', 'each copy holds only its own names');
  ok(sim.until(() => sim.board('a').turn.step === 3), 'the picture widens by itself');
  sim.step(600);
  const seen = sim.wire.filter((w) => w.col === 'crop').map((w) => JSON.parse(w.row.d || '{}').img).filter(Boolean);
  ok(seen.join() === 'pic-a-1,pic-a-2,pic-a-3', 'only the crop of the current step has left the owner\'s device', seen);
  ok(sim.until(() => all(sim, (b) => b.phase === 'result' && b.turn.done)), 'after step 5 the owner opens the commitment');
  const t1 = sim.board('c').turn;
  ok(t1.ok && t1.end === 'all' && t1.step === 5 && JSON.stringify(t1.hits) === JSON.stringify([{ id: 'b', s: 1 }, { id: 'c', s: 3 }, { id: 'd', s: 5 }]), 'three right guesses at steps 1, 3 and 5', t1.hits);
  ok(all(sim, (b) => b.scores.b === 5 && b.scores.c === 3 && b.scores.d === 1 && b.scores.a === 4), 'points: 5, 3, 1, and 2 + 2 for the owner', sim.board('a').scores);
  ok(t1.rv.names.join() === 'teapot' && all(sim, (b, id) => !sim.bot(id).warn), 'every copy checked the reveal and found it right', Object.keys(sim.tables).map((id) => sim.bot(id).warn));
  ok(t1.miss.length === 0 && sim.board('a').stats.d.miss === 2, 'a guesser who got it has no wrong guesses left on show', t1.miss);
  const at = revealAt(sim, 'a');
  ok(at > 0 && leaked(sim.wire.slice(0, at), NAMES.a).length === 0, 'before the reveal no shared row ever held a name of the picture', leaked(sim.wire.slice(0, at), NAMES.a));
  ok(leaked(sim.wire.slice(0, at), ['spaceship']).length === 1 && leaked(sim.wire.slice(0, at), NAMES.b.concat(NAMES.c, NAMES.d)).length === 0, 'a wrong guess is public; the pictures still to come are not');
  ok(sim.p('c').open('b', (sim.wire.filter((w) => w.row.id === 'g:b').map((w) => JSON.parse(w.row.d || '{}')).find((d) => d.list && d.list[0]) || { list: [{ b: { c: 'x', n: 'y' } }] }).list[0].b) === null, 'a guess sealed for the owner cannot be opened by another player');
  ok(all(sim, (b, id) => { const c = sim.bot(id).crop(); return c && c.s === 5; }), 'the result shows the whole picture');
  ok(sim.until(() => all(sim, (b) => b.phase === 'look' && b.turn.owner === 'b')), 'the next picture follows by itself');
  ok(sim.until(() => all(sim, (b) => b.phase === 'over'), 3000), 'the game runs to the final score');
  const fin = sim.board('d');
  ok(fin.no === 4 && all(sim, (b) => JSON.stringify(b.scores) === JSON.stringify(fin.scores)), 'four pictures, the same score on every copy', fin.scores);
  // the wall: every copy still holds every picture, and the board tells its story
  const pics = (id) => fin.log.map((e) => (sim.bot(id).pics[e.k] || { s: {} }).s);
  ok(fin.log.length === 4 && ['a', 'b', 'c', 'd'].every((id) => pics(id).every((s, i) => s[5] === 'pic-' + fin.log[i].o + '-5' && s[1] === 'pic-' + fin.log[i].o + '-1')), 'on the final screen every copy still holds every picture, whole and as the first close-up', pics('d'));
  ok(sim.wire.every((w) => !/"t":"want"/.test(w.row.d)) && sim.bot('c').pics[fin.log[0].k].at.join() === '0.25,0.75', 'and nobody had to ask for one; the spot where the close-up started is known too');
  ok(fin.log.map((e) => e.n).join() === 'teapot,toothbrush,bicycle,umbrella' && fin.log[0].f.join() === 'd,spaceship,1' && TC.first(fin.log[0]).join() === 'b,1', 'the board keeps the name, the best wrong guess and who had it first, for each picture', fin.log[0]);
  const aw = TC.awards(fin), rank = TC.standing(fin);
  ok(aw.length === 2 && aw[0].k === 'eagle' && rank[0].rank === 1 && rank.length === 4, 'the final screen has a standing and two awards', aw);
  { const L = (o, s) => ({ k: '1.' + o, o, v: 1, h: [[o === 'x' ? 'y' : 'x', s]] }), S = (f) => ({ fast: f, own: 0, miss: 0 }), A = (log, x, y) => TC.awards({ players: ['x', 'y'], stats: { x: S(x), y: S(y) }, log });
    ok(A([L('x', 4), L('y', 1)], 2, 2).map((a) => a.k + ':' + a.ids.join('') + ':' + a.n).join() === 'eagle:xy:2,disguise:x:4', 'as many early hits: both are named; the disguise goes to the picture that was recognized last');
    ok(!A([L('x', 1), L('y', 2)], 0, 0).length, 'and to nobody when every picture was recognized at once');
    ok(TC.sameNames('Red mug').includes('cup') && TC.sameNames('sofa').includes('couch') && !TC.sameNames('striped blanket').length && TC.match(['mug'].concat(TC.sameNames('mug')), 'Cup') === 'hit', 'a cup is right for a mug, without the owner thinking of it');
    const T = { hits: [], miss: [] }; ok(TC.countable(T, { s: 5 }) && TC.countable(T, { s: 1, near: 1 }) && !TC.countable(T, { s: 3 }) && !TC.countable({ hits: [{ id: 'x', s: 5, acc: 1 }] }, { s: 5, near: 1 }), 'an owner may count one guess: a near one, or one of the last two steps'); }
  sim.bots.offer = {}; sim.p('d').send({ t: 'start' }); sim.until(() => all(sim, (b) => b.phase === 'setup'));
  ok(sim.board('a').gid === 2 && sim.board('a').scores.a === 0 && !sim.bot('a').hasPhoto() && Object.keys(sim.board('a').ready).length === 0 && ['a', 'b', 'c', 'd'].every((id) => Object.keys(sim.bot(id).pics).length === 0), 'Play again starts a fresh game with new pictures, and clears the wall');
}

// ---- everyone has it at once; a near miss accepted; the setup clock ----
{
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  sim.p('b').send({ t: 'start' }); sim.until(() => sim.board('a').phase === 'setup');
  sim.bots.offer = { a: 1, b: 1 }; sim.bots.auto = { c: 1 };
  sim.bots.at = { b: 1, c: 1, a: 9 }; sim.bots.wrong = { a: ['comb', 'hairbrush'] };
  ok(sim.until(() => sim.board('a').phase === 'look', 1400) && sim.board('a').no === 1 && sim.bot('c').hasPhoto(), 'a player who did not choose in time is given a picture, and the game begins when the setup clock ends');
  ok(sim.until(() => sim.board('a').phase === 'result' && sim.board('a').turn.done) && sim.board('a').turn.end === 'all' && sim.board('a').turn.step === 1, 'the look ends early when everyone has it');
  ok(sim.board('c').scores.a === 0 && sim.board('c').scores.b === 5 && sim.board('c').scores.c === 5, 'everybody at step 1: 5 each, nothing for the owner', sim.board('c').scores);
  sim.bots.at = { c: 4 };
  sim.until(() => sim.board('a').phase === 'look' && sim.board('a').turn.owner === 'b');
  sim.until(() => sim.board('a').phase === 'result' && sim.board('a').turn.done);
  const t = sim.board('c').turn;
  ok(t.miss.length === 2 && t.miss.every((m) => m.id === 'a') && t.miss.some((m) => m.text === 'hairbrush' && m.near === 1), 'wrong guesses are on the board in words, near misses marked', t.miss);
  ok(sim.board('c').scores.a === 0 && sim.board('c').scores.b === 7 && sim.board('c').scores.c === 7, 'before the owner accepts: one late guesser, 2 for the owner', sim.board('c').scores);
  const left = sim.p('b').view().msLeft;
  ok(!sim.bot('a').accept('a', t.miss[0].n) && !sim.bot('c').accept('a', t.miss[0].n), 'only the owner can accept');
  sim.p('c').send({ t: 'accept', key: t.key, to: 'a', n: t.miss[0].n }); sim.step(500);
  ok(!sim.board('b').turn.hits.some((h) => h.id === 'a'), 'an accept sent by someone else is ignored');
  const nm = t.miss.find((m) => m.text === 'hairbrush');
  sim.bot('b').accept('a', nm.n); sim.step(500);
  const t2 = sim.board('c').turn, h = t2.hits.find((x) => x.id === 'a');
  ok(h && h.acc === 1 && h.s === nm.s && sim.board('c').scores.a === Math.ceil(TC.PTS[nm.s - 1] / 2) && t2.miss.length === 0, 'the owner accepts a near miss with one tap: half the points of the step it was made on', [h, sim.board('c').scores]);
  ok(sim.board('c').scores.b === 7 && all(sim, (b, id) => sim.bot(id).alarm === ''), 'the owner gains nothing by it, and the scores add up on every copy', sim.board('c').scores);
  ok(t2.fun && t2.fun.text === 'comb', 'a guess that was counted is not kept as the best wrong guess', t2.fun);
  ok(sim.p('b').view().msLeft < left && sim.board('a').clock.id === 'res' + t.key, 'accepting never holds up the clock');
  sim.until(() => sim.board('a').phase === 'over', 2000);
  ok(sim.board('a').phase === 'over' && sim.board('a').no === 3, 'three pictures played');
  ok(all(sim, (b, id) => sim.bot(id).alarm === '') && sim.board('a').log[1].h.some((x) => x[2] === 1) && TC.first(sim.board('a').log[1])[0] === 'c', 'a counted miss is marked in the log, and a real guess comes before it as "first"', sim.board('a').log[1]);
}

// ---- a late joiner, a leaver in the middle of a look, falling to two ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  sim.p('a').send({ t: 'start' }); sim.until(() => sim.board('a').phase === 'setup');
  sim.bots.offer = { a: 1, b: 1, c: 1, d: 1 }; sim.bots.at = { b: 2, c: 2, d: 2, a: 2, e: 1 };
  sim.until(() => sim.board('a').phase === 'look' && sim.board('a').turn.step === 1);
  sim.join('e'); sim.step(2500);
  ok(sim.board('e') && sim.board('e').phase === 'look' && sim.board('e').players.indexOf('e') < 0 && sim.bot('e').cannotGuess() === 'watch', 'a late joiner sees the look at once and cannot guess in it');
  ok(sim.bot('e').crop() && sim.bot('e').crop().img.indexOf('pic-a-') === 0, 'and sees the crop');
  ok(sim.bot('e').offer(NAMES.e, (s) => 'pic-e-' + s), 'a late joiner may add a picture while watching');
  sim.until(() => sim.board('a').phase === 'look' && sim.board('a').turn.owner === 'b');
  ok(sim.board('a').players.indexOf('e') === 4 && sim.board('a').order.join() === 'c,d,e' && sim.board('a').scores.e === 0, 'they are dealt in from the next picture, and theirs goes to the end of the line', [sim.board('a').players, sim.board('a').order]);
  sim.until(() => sim.board('a').turn.step === 2); sim.step(300);
  sim.leave('c');   // a guesser who has not answered yet leaves in the middle of the look
  ok(sim.until(() => sim.board('a').phase === 'result' && sim.board('a').turn.owner === 'b' && sim.board('a').turn.done, 300) && sim.board('a').turn.end === 'all', 'a guesser leaves: the look no longer waits for them');
  sim.bots.at = { b: 1 };
  ok(sim.until(() => sim.board('a').phase === 'look' && sim.board('a').turn.owner === 'd'), 'the leaver\'s picture is passed over', sim.board('a').turn);
  ok(sim.board('a').players.indexOf('c') >= 0, '(the leaver is still in the score)');
  sim.until(() => sim.board('a').turn.step === 2); sim.step(200);
  sim.bots.at = {};
  sim.leave('d');   // the owner leaves in the middle of their look
  ok(sim.until(() => sim.board('a').phase === 'result' && sim.board('a').turn.gone === 'left', 100), 'the owner leaves: the turn ends at once');
  const sc = JSON.stringify(sim.board('a').scores);
  sim.bots.at = { a: 2, b: 2 };
  sim.until(() => sim.board('a').phase === 'look' && sim.board('a').turn.owner === 'e');
  ok(JSON.stringify(sim.board('a').scores) === sc && !sim.board('a').scores.d !== undefined, 'and nobody scores for it');
  sim.leave('b');
  sim.step(1500);
  sim.bots.at = {};
  sim.until(() => sim.board('a').phase === 'result' && sim.board('a').turn.done);
  ok(TC.missed(sim.board('a').turn).join() === 'a' && sim.board('a').players.length === 5, 'only people who were still at the table are listed as having missed a picture', [sim.board('a').turn.in, sim.board('a').players]);
  ok(sim.board('a').phase === 'look' || sim.board('a').phase === 'result', 'falling to two players: the game goes on', sim.board('a').phase);
  ok(sim.until(() => sim.board('a').phase === 'over', 2000) && sim.board('a').note === null && sim.board('a').scores.a > 0, 'and reaches the final score', [sim.board('a').note, sim.board('a').scores]);
  const lg = sim.board('a').log, gone = lg.find((e) => e.o === 'd');
  ok(gone && gone.v === 0 && gone.g === 'left' && gone.n === '' && !(sim.bot('a').pics[gone.k] || { s: {} }).s[5], 'the skipped turn stays in the log as "left", with no name and no whole picture', gone);
  // e joined during picture 1, so it saw that one at its result; somebody who comes now has seen none
  sim.join('g'); sim.step(6000);
  const have = (sim.bot('g').pics[lg[lg.length - 1].k] || { s: {} }).s[5];
  ok(have === 'pic-e-5', 'somebody who comes to the final screen is sent the picture by its owner', sim.bot('g').pics);
  ok(sim.wire.filter((w) => /"t":"want"/.test(w.row.d)).length > 0 && !sim.bot('g').pics[gone.k], 'only on request, and nothing of a picture that never counted');
}
{
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  sim.p('a').send({ t: 'start' }); sim.until(() => sim.board('a').phase === 'setup');
  sim.bots.offer = { a: 1, b: 1, c: 1 }; sim.until(() => sim.board('a').phase === 'look');
  sim.leave('b'); sim.leave('c');
  ok(sim.until(() => sim.board('a').phase === 'over', 300) && sim.board('a').note === 'few', 'one player left: the game ends and says why', sim.board('a').note);
  sim.join('b'); sim.step(2000); sim.p('a').send({ t: 'start' }); sim.step(1000);
  ok(sim.board('a').phase === 'over', 'two people cannot start: it needs three');
}

// ---- the scorekeeper leaves in every phase; a frozen owner; the sharer reloads ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  sim.p('b').send({ t: 'start' }); sim.until(() => sim.board('b').phase === 'setup');
  sim.bots.offer = { b: 1, c: 1 }; sim.step(1000);
  ok(sim.p('b').view().scorekeeper === 'a', 'a keeps score');
  sim.leave('a');   // the scorekeeper leaves during the setup
  sim.bots.offer.d = 1;
  ok(sim.until(() => all(sim, (b) => b.phase === 'look' && b.turn.owner === 'b'), 400) && sim.p('c').view().scorekeeper === 'b', 'the scorekeeper leaves in the setup: the next seat carries on and the look opens');
  sim.bots.at = { c: 2, d: 4 };
  sim.until(() => sim.board('c').turn.step === 3 && sim.board('c').turn.hits.length === 1);
  sim.leave('b');   // now the owner AND scorekeeper leaves in the middle of the look
  ok(sim.until(() => all(sim, (b) => b.phase === 'result' && b.turn.gone === 'left'), 400) && sim.p('d').view().scorekeeper === 'c', 'owner and scorekeeper in one leaves mid-look: the next seat ends the turn, nobody scores', sim.board('c').turn);
  ok(sim.board('c').scores.c === 0, 'the hit on the lost picture is not scored', sim.board('c').scores);
  sim.bots.at = { d: 3 };
  ok(sim.until(() => all(sim, (b) => b.phase === 'look' && b.turn.owner === 'c')), 'two left: the game goes on');
  sim.until(() => sim.board('c').turn.step === 2);
  sim.leave('c');
  ok(sim.until(() => sim.board('d').phase === 'over', 400) && sim.board('d').note === 'few', 'the last scorekeeper leaves: the one who is left sees the game end');
}
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  sim.p('a').send({ t: 'start' }); sim.until(() => sim.board('a').phase === 'setup');
  sim.bots.offer = { a: 1, b: 1, c: 1, d: 1 }; sim.bots.at = { a: 3, c: 3, d: 3, b: 3 };
  sim.until(() => sim.board('a').phase === 'look' && sim.board('a').turn.step === 2);
  sim.leave('a');   // owner AND scorekeeper leaves
  sim.until(() => sim.board('b').phase === 'look' && sim.board('b').turn.owner === 'b');
  sim.until(() => sim.board('b').turn.step === 2);
  sim.freeze('b');  // the owner (and scorekeeper) is away: phone in a pocket
  ok(sim.until(() => sim.board('c').phase === 'result' && sim.board('c').turn.gone === 'left', 400), 'an owner who is away for 15 s ends the turn the same way as one who left', sim.board('c').turn);
  sim.thaw('b');
  ok(sim.until(() => all(sim, (b) => b.phase === 'look' && b.turn.owner === 'c')) && sim.board('b').term === sim.board('c').term, 'the one who was away comes back and plays on');
  // a device restarts in the middle of the game: it has lost its picture
  sim.reload('d');
  ok(sim.until(() => sim.board('c').order.indexOf('d') < 0 && !sim.board('c').ready.d, 200), 'a restarted device gives its picture up', [sim.board('c').order, sim.board('c').ready]);
  ok(sim.until(() => sim.board('c').phase === 'over', 2000) && sim.board('c').no === 3, 'and the game ends without that picture', sim.board('c').no);
  sim.p('c').send({ t: 'start' }); sim.until(() => sim.board('c').phase === 'setup');
  sim.bots.offer = { b: 1, c: 1, d: 1 };
  sim.until(() => sim.board('c').phase === 'look');
  sim.reload(sim.board('c').turn.owner === 'b' ? 'b' : 'c');   // the owner restarts in the middle of their own look
  ok(sim.until(() => sim.board('d').phase === 'result' && sim.board('d').turn.gone === 'forfeit', 300), 'an owner whose device restarts mid-look gives the turn up: nobody scores', sim.board('d').turn);
}

// ---- a device that restarts plays on ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  sim.p('a').send({ t: 'start' }); sim.until(() => sim.board('a').phase === 'setup');
  sim.bots.offer = { b: 1 }; sim.until(() => sim.board('a').ready.b);
  sim.reload('b');   // had a picture in, restarts while the others still choose
  sim.bots.offer = {};
  ok(sim.until(() => all(sim, (b) => b.phase === 'setup' && !b.ready.b), 200), 'a restart in the setup takes that picture back on every copy', sim.board('a').ready);
  sim.bots.offer = { a: 1, b: 1, c: 1, d: 1 };
  ok(sim.until(() => sim.board('a').phase === 'look'), 'the restarted player picks again and the game begins');
  sim.bots.at = { a: 1, b: 1, c: 1, d: 1 };
  sim.until(() => sim.board('a').phase === 'look' && sim.board('a').turn.owner === 'b');
  const why = ['a', 'c', 'd'].map((id) => sim.bot(id).cannotGuess());
  sim.until(() => sim.board('a').phase === 'result' && sim.board('a').turn.done);
  ok(sim.board('a').turn.owner === 'b' && sim.board('a').turn.hits.length === 3 && sim.board('a').turn.ok, 'the others can guess the picture of a player whose device restarted', [why, sim.board('a').turn.hits]);

  // a guesser restarts after two wrong guesses: the next guess still counts
  sim.bots.at = {}; sim.bots.wrong = { d: ['spoon', 'ladder'] };
  sim.until(() => sim.board('a').phase === 'look' && sim.board('a').turn.owner === 'c' && sim.board('a').turn.miss.length === 2);
  sim.bots.wrong = {}; sim.reload('d'); sim.step(2500);
  ok(sim.board('d') && sim.board('d').turn && sim.board('d').turn.owner === 'c' && sim.bot('d').cannotGuess() === '', 'a guesser whose device restarted sees the same look and may guess', sim.bot('d').cannotGuess());
  sim.bot('d').guess('bike');
  ok(sim.until(() => sim.board('a').turn.hits.some((h) => h.id === 'd'), 30), 'the first guess after a restart counts', sim.board('a').turn);
}

// ---- a guess typed during the rest after the last one waits its turn ----
{
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  sim.p('a').send({ t: 'start' }); sim.until(() => sim.board('a').phase === 'setup');
  sim.bots.offer = { a: 1, b: 1, c: 1 }; sim.until(() => sim.board('a').phase === 'look');
  const b = sim.bot('b'), sent = () => b.guesses.map((g) => g.text).join();
  ok(b.say('fence') && b.say('prison bars') && b.say('comb') && sent() === 'fence' && b.queue.length === 2, 'three guesses typed at once: one goes out, two wait, none is refused', [sent(), b.queue]);
  sim.step(2700);
  ok(sent() === 'fence,prison bars', 'the second goes out by itself when the rest is over', sent());
  sim.until(() => sim.board('a').turn.miss.length === 3, 60);
  ok(sim.board('a').turn.miss.map((m) => m.text).join() === 'fence,prison bars,comb', 'all three reach the board in order', sim.board('a').turn.miss);
  sim.step(1500);
  // typed at the end of a step, sent at the start of the next: it keeps the step it was typed on
  sim.until(() => sim.p('a').view().msLeft < 700 && sim.board('a').turn.step === 1); 
  sim.until(() => sim.board('a').turn.step === 2, 60); sim.until(() => sim.p('b').view().msLeft < 800, 200);
  b.say('ladder'); b.say('teapot');
  const stepWas = sim.board('b').turn.step;
  sim.until(() => sim.board('a').turn.hits.length === 1, 60);
  ok(stepWas === 2 && sim.board('a').turn.step === 3 && sim.board('a').turn.hits[0].s === 2, 'a guess that had to wait keeps the step it was typed on', sim.board('a').turn.hits);
  ok(!b.say('kettle') && b.queue.length === 0, 'after a right guess nothing more is taken');
}

// ---- cheats ----
{
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  sim.p('a').send({ t: 'start' }); sim.until(() => sim.board('a').phase === 'setup');
  sim.bots.offer = { a: 1, b: 1, c: 1 }; sim.bots.at = { b: 3, c: 3, a: 3 };
  sim.until(() => sim.board('a').phase === 'look');
  // 1. the owner changes the answer after seeing the guesses
  sim.bot('a').photo.names = ['spaceship'];
  sim.until(() => sim.board('b').phase === 'result' && sim.board('b').turn.done);
  ok(sim.board('b').turn.foul === 'commit' && !sim.board('b').turn.ok && sim.board('b').scores.a === 0 && sim.board('b').scores.b === 0, 'an owner who changes the name after the setup is caught: the reveal fails and nobody scores', sim.board('b').turn);
  // 2. the owner refuses to reveal
  sim.until(() => sim.board('a').phase === 'look' && sim.board('a').turn.owner === 'b');
  sim.bot('b').done['rv' + sim.board('b').turn.key] = 1;
  sim.until(() => sim.board('a').turn && sim.board('a').turn.foul, 400);
  ok(sim.board('a').turn.foul === 'noreveal' && sim.board('a').scores.a === 0 && sim.board('a').scores.c === 0, 'refusing to reveal: nobody scores', sim.board('a').scores);
  // 3. the owner's device refuses a right guess
  sim.until(() => sim.board('a').phase === 'look' && sim.board('a').turn.owner === 'c');
  const realSend = sim.p('c').send.bind(sim.p('c'));
  sim.p('c').send = (e) => realSend(e.t === 'v' && e.r === 'hit' && e.to === 'a' ? { t: 'v', key: e.key, to: e.to, n: e.n, s: e.s, r: 'no', text: 'nope' } : e);
  sim.until(() => sim.board('a').phase === 'result' && sim.board('a').turn.done);
  sim.step(1500);
  const t = sim.board('b').turn;
  ok(t.protest && t.protest.join() === 'a' && sim.bot('a').warn === 'denied' && sim.board('b').scores.c === 0 && sim.board('b').scores.b === 3, 'a right guess that was refused: the guesser\'s own copy objects, everyone sees it, the owner gets nothing', [t.protest, sim.board('b').scores]);
  ok(sim.board('b').scores.a === 3 && !t.hits.some((h) => h.acc), 'and the refused guess is counted after all, at the step it was made on', t.hits);
}
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  sim.p('a').send({ t: 'start' }); sim.until(() => sim.board('a').phase === 'setup');
  sim.bots.offer = { a: 1, b: 1, c: 1, d: 1 }; sim.bots.at = { c: 4, d: 4 };
  sim.until(() => sim.board('a').phase === 'look');
  const key = sim.board('a').turn.key;
  // 4. a guesser writes verdicts for themselves, as if they were the owner
  sim.p('b').send({ t: 'v', key, to: 'b', n: 1, s: 1, r: 'hit' });
  // 5. a guesser tries to reveal, to accept, and to end the look for the owner
  sim.p('b').send({ t: 'reveal', key, salt: 'x'.repeat(22), names: ['teapot'] });
  sim.p('b').send({ t: 'accept', key, to: 'b', n: 1 });
  sim.p('b').send({ t: 'forfeit', key });
  sim.step(1500);
  ok(sim.board('c').phase === 'look' && sim.board('c').turn.hits.length === 0 && !sim.board('c').turn.done && sim.board('c').order.indexOf('b') < 0, 'a verdict, a reveal or an accept from someone who is not the owner is ignored (giving up one\'s own picture is allowed)', sim.board('c').turn);
  // 6. the owner's device lists somebody as having it, and shows words for somebody, without a guess of theirs
  sim.p('a').send({ t: 'v', key, to: 'b', n: 1, r: 'hit' });
  sim.p('a').send({ t: 'v', key, to: 'c', n: 1, r: 'no', text: 'words c never typed' });
  sim.step(1500);
  ok(sim.board('c').turn.hits.length === 0 && sim.board('c').turn.miss.length === 0 && sim.board('c').phase === 'look', 'a hit or a wrong guess that nobody made is not taken: the board knows no such guess', sim.board('c').turn);
  // 6b. a guesser who had it right pretends they did not, to spoil the picture for its owner
  sim.until(() => sim.board('c').turn.hits.length === 2);
  sim.until(() => sim.board('c').phase === 'result' && sim.board('c').turn.done);
  { const g = sim.bot('c').guesses[0]; sim.p('c').send({ t: 'open', key, n: g.n, salt: g.salt, text: 'spaceship' }); sim.p('c').send({ t: 'open', key, n: g.n, salt: g.salt, text: g.text }); sim.p('c').send({ t: 'open', key, n: 12345, salt: g.salt, text: 'teapot' }); }
  sim.step(800);
  ok(sim.board('b').turn.ok && !sim.board('b').turn.ghost && !sim.board('b').turn.protest && !sim.board('b').turn.words && sim.board('b').scores.d === 2 && sim.board('b').scores.c === 2 && sim.board('b').scores.a === 4, 'a false objection changes nothing: other words do not fit the commitment, and the true ones agree with the list', sim.board('b').scores);
  // 7. a guess stamped with an earlier step than the one on show
  sim.until(() => sim.board('a').phase === 'look' && sim.board('a').turn.owner === 'c');
  sim.until(() => sim.board('a').turn.step === 4); sim.step(2500);
  const SALT = Party.util.randId(16), k2 = sim.board('a').turn.key, c = sim.p('c');
  sim.p('d').put('live', 'g:d', { key: k2, list: [{ n: 99, b: sim.p('d').seal('c', { g: 'bike', k: SALT }, 192) }] }, { fast: true });
  sim.p('d').send({ t: 'g', key: k2, n: 99, s: 1, c: TC.lock(k2, 'd', SALT, 'bike') });
  sim.until(() => sim.board('a').turn.hits.some((h) => h.id === 'd'), 100);
  ok(sim.board('a').turn.hits.find((h) => h.id === 'd').s === 4, 'a guess that claims an earlier step is scored for the step on show', sim.board('a').turn.hits);
  void c;
  // 8. forged rows: a crop under the owner's name, written by someone else
  const before = sim.bot('a').crop();
  sim.raw('crop', { id: 'crop:c', d: JSON.stringify({ key: k2, s: 5, img: 'FORGED' }) });
  sim.step(600);
  ok(sim.bot('a').crop() && sim.bot('a').crop().img !== 'FORGED' && before.img === sim.bot('a').crop().img || sim.bot('a').crop().img.indexOf('pic-c-') === 0, 'a crop written by someone else under the owner\'s name is not shown', sim.bot('a').crop());
}

// ---- an owner, or a guesser, whose device does not follow the steps ----
// Four players, the first look open. Each block is one attack, played by one modified copy among honest ones.
function look1(ids) {
  const sim = room(ids || ['a', 'b', 'c', 'd']); sim.step(3000);
  sim.p('a').send({ t: 'start' }); sim.until(() => sim.board('a').phase === 'setup');
  sim.bots.offer = { a: 1, b: 1, c: 1, d: 1, e: 1 }; sim.until(() => sim.board('b').phase === 'look');
  sim.orig = sim.p('a').send.bind(sim.p('a'));
  sim.key = sim.board('b').turn.key;
  sim.finish = () => { sim.until(() => sim.board('b').phase === 'result' && sim.board('b').turn.done); sim.step(1500); return sim.board('b'); };
  sim.warns = () => Object.keys(sim.tables).map((id) => sim.bot(id).warn || '-').join();
  return sim;
}
{ // right answers held back until step 3
  const sim = look1(), held = [];
  sim.p('a').send = (e) => { if (e.t === 'v' && sim.board('a').turn.step < 3) held.push(e); else sim.orig(e); };
  ['b', 'c', 'd'].forEach((i) => sim.bot(i).say('teapot'));
  sim.until(() => sim.board('a').turn.step === 3); held.forEach((e) => sim.orig(e));
  const b = sim.finish();
  ok(held.length >= 3 && b.scores.a === 0 && ['b', 'c', 'd'].every((i) => b.scores[i] === 5), 'an owner that answers right guesses only at step 3 gains nothing: they count for step 1, where they were typed', [held.length, b.turn.hits, b.scores]);
}
{ // right answers never given
  const sim = look1();
  sim.p('a').send = (e) => { if (e.t !== 'v') sim.orig(e); };
  sim.bot('b').say('teapot'); sim.bot('c').say('zebra'); sim.until(() => sim.board('b').turn.step === 4); sim.bot('d').say('teapot');
  const b = sim.finish();
  ok(b.scores.b === 5 && b.scores.d === 2 && b.scores.c === 0 && b.scores.a === 2 && !b.turn.protest, 'a right guess the owner never answered is counted at the reveal, at its own step', [b.turn.hits, b.scores]);
  ok(all(sim, (x, id) => sim.bot(id).alarm === ''), 'and the scores still add up on every copy');
}
{ // wrong guesses listed as right
  const sim = look1();
  sim.p('a').send = (e) => { if (e.t !== 'v') sim.orig(e); };
  ['b', 'c', 'd'].forEach((i) => sim.bot(i).say('zebra'));
  sim.until(() => sim.board('a').turn.step === 3);
  ['b', 'c', 'd'].forEach((i) => sim.orig({ t: 'v', key: sim.key, to: i, n: sim.bot(i).guesses[0].n, r: 'hit' }));
  const b = sim.finish();
  ok(b.turn.ghost && b.turn.ghost.slice().sort().join() === 'b,c,d' && b.turn.hits.length === 0 && Object.values(b.scores).every((x) => x === 0) && sim.warns() === '-,ghost,ghost,ghost', 'an owner that lists wrong guesses as right: each guesser\'s copy opens its guess, the hits go, the owner gets nothing', [b.turn.ghost, b.scores, sim.warns()]);
}
{ // other words under a guesser's name
  const sim = look1();
  sim.p('a').send = (e) => sim.orig(e.t === 'v' && e.to === 'b' ? Object.assign({}, e, { text: 'words b never typed' }) : e);
  sim.bot('b').say('zebra'); sim.bots.at = { c: 3 };
  const b = sim.finish();
  ok(b.turn.words && b.turn.words.join() === 'b' && b.turn.miss.filter((m) => m.id === 'b').map((m) => m.text).join() === 'zebra' && b.turn.fun.text === 'zebra' && b.scores.a === 0 && b.scores.c === 3, 'an owner that shows other words for a guess: the true ones are put back and the owner gets nothing', [b.turn.words, b.turn.miss, b.scores]);
}
{ // a guesser floods the owner with guesses
  let lostN = 0, most = 0;
  for (let round = 0; round < 2; round++) {
    const sim = look1(['a', 'b', 'c', 'd', 'e']), d = sim.p('e'); let n = 1;
    const flood = () => { const list = []; for (let i = 0; i < 40; i++) { const k = Party.util.randId(16), g = 'junk ' + n; list.push({ n, b: d.seal('a', { g, k }, 192) }); d.send({ t: 'g', key: sim.key, n, s: 1, c: TC.lock(sim.key, 'e', k, g) }); n++; } d.put('live', 'g:e', { key: sim.key, list }, { fast: true }); };
    for (let i = 0; i < 5; i++) { flood(); sim.step(300); if (i === 1 + round) ['b', 'c', 'd'].forEach((x) => sim.bot(x).say('teapot')); }
    sim.until(() => sim.board('b').turn.hits.length === 3, 30);
    lostN += 3 - sim.board('b').turn.hits.filter((h) => h.s === 1).length;
    most = Math.max(most, (sim.board('b').turn.g.e || []).length);
  }
  ok(lostN === 0, 'a guesser that floods the owner does not push out anybody else\'s right guess (2 games, 6 right guesses)', lostN);
  ok(most > 0 && most <= 10, 'and gets no more guesses on the board than the pace of the game allows', most);
}
{ // a program types the whole list of built-in names at once
  const sim = look1(), b = sim.p('b'), names = globalThis.PARTY_CONTENT.objects.map((o) => o.name).filter((x) => x !== 'teapot').concat('teapot'), list = [];
  names.forEach((g, i) => { const k = Party.util.randId(16); list.push({ n: i + 1, b: b.seal('a', { g, k }, 192) }); b.send({ t: 'g', key: sim.key, n: i + 1, s: 1, c: TC.lock(sim.key, 'b', k, g) }); });
  b.put('live', 'g:b', { key: sim.key, list }, { fast: true }); sim.step(2500);
  ok(names.length >= 26 && sim.board('c').turn.g.b.length <= 5 && sim.board('c').turn.hits.length === 0, 'the whole list of built-in names in one go: only the first few are taken', [names.length, sim.board('c').turn.g.b.length]);
}
ok(TC.pace(1, TC.STEP_MS) === 3 && TC.pace(1, 0) === 6 && TC.pace(5, 0) === 21, 'how many guesses one player can make: 3 at once, 6 in the first step, 21 in the whole look');
{ // the words sent to the owner are not the ones on the board
  const sim = look1(), b = sim.p('b'), k = Party.util.randId(16);
  b.put('live', 'g:b', { key: sim.key, list: [{ n: 5, b: b.seal('a', { g: 'teapot', k }, 192) }] }, { fast: true });
  b.send({ t: 'g', key: sim.key, n: 5, s: 1, c: TC.lock(sim.key, 'b', k, 'zebra') });
  // and c copies the commitment of d
  sim.bot('d').say('teapot'); sim.until(() => sim.board('b').turn.hits.length === 1, 40);
  const g = sim.bot('d').guesses[0]; sim.p('c').send({ t: 'g', key: sim.key, n: 7, s: 1, c: sim.board('b').turn.g.d[0][2] });
  sim.finish(); b.send({ t: 'open', key: sim.key, n: 5, salt: k, text: 'zebra' }); sim.p('c').send({ t: 'open', key: sim.key, n: 7, salt: g.salt, text: 'teapot' }); sim.step(800);
  const x = sim.board('a');
  ok(x.turn.g.b[0][3] === 0 && !x.turn.ghost && x.turn.hits.map((h) => h.id).join() === 'd', 'a guess whose words differ from its commitment gets no answer and cannot blame the owner; a copied commitment opens for nobody else', [x.turn.g, x.turn.hits]);
}
{ // the scorekeeper is also the owner and swaps the locked name after the guesses came in
  const sim = look1(), real = TC.reduce, other = S.commitValue(TC.bound(sim.key, 'a', ['zebra']));
  sim.bot('a').done['rv' + sim.key] = 1;
  ['b', 'c', 'd'].forEach((i) => sim.bot(i).say('teapot'));
  sim.step(100);
  TC.game.reduce = (b, ev, ctx) => { if (b.turn && b.turn.owner === 'a') b.turn.c = other.c; return real(b, ev, ctx); };
  sim.until(() => sim.board('b').phase === 'result'); sim.p('a').send({ t: 'reveal', key: sim.key, salt: other.salt, names: ['zebra'] });
  sim.finish();
  ok(sim.board('b').turn.ok && ['b', 'c', 'd'].every((id) => sim.bot(id).alarm === 'name'), 'an owner that keeps score and swaps the locked name: every other copy remembers the first one and says so', Object.keys(sim.tables).map((id) => sim.bot(id).alarm));
  TC.game.reduce = real;
}

// ---- a scorekeeper that takes back what the others have seen ----
// Only a's copy cheats: it keeps score, and `lie` changes the board after an honest step.
function lying(when, lie) {
  const sim = room(['a', 'b', 'c', 'd']), real = TC.reduce; let told = false; sim.step(3000);
  sim.p('a').send({ t: 'start' }); sim.until(() => sim.board('a').phase === 'setup');
  sim.bots.offer = { a: 1, b: 1, c: 1, d: 1 }; sim.bots.at = { a: 1, b: 1, c: 1, d: 1 };
  sim.until(() => sim.board('b').turn && sim.board('b').turn.no === 2);
  const before = ['b', 'c', 'd'].map((id) => sim.bot(id).alarm).join('');
  TC.game.reduce = (b, ev, ctx) => { const o = real(b, ev, ctx); if (!told && when(o)) { told = true; lie(o); } return o; };
  sim.until(() => told, 400); sim.step(1500);
  // whatever else happens to the turn, the change itself must be noticed
  sim.until(() => ['b', 'c', 'd'].some((id) => sim.bot(id).alarm), 300);
  TC.game.reduce = real;
  return { told, before, alarms: ['b', 'c', 'd'].map((id) => sim.bot(id).alarm) };
}
{
  const shown = (o) => o.phase === 'result' && o.turn.ok, every = (r) => r.told && r.before === '' && r.alarms.every(Boolean);
  let r = lying((o) => o.phase === 'look' && o.turn.no === 3, (o) => { o.turn.owner = 'b'; });
  ok(every(r), 'a second turn for the same player: every other copy says so', r);
  let old = null;
  r = lying((o) => { if (shown(o)) old = JSON.stringify(o); return o.phase === 'look' && o.turn.no === 3 && old; }, (o) => {
    const was = JSON.parse(old), u = was.turn;
    was.phase = 'look'; u.done = u.ok = false; delete u.rv; for (const k in u.pts) was.scores[k] -= u.pts[k]; u.pts = {};
    for (const k in o) if (k !== 'clock') delete o[k];
    delete was.clock; Object.assign(o, was);
  });
  ok(every(r), 'a turn that goes back to the look after its name was shown: every other copy says so', r);
  r = lying(shown, (o) => { o.gid += 1; o.log = []; for (const k in o.scores) o.scores[k] = 0; o.turn.pts = {}; o.turn.hits = []; });
  ok(every(r), 'a new game number in the middle of a game: every other copy says so', r);
  r = lying((o) => o.phase === 'look' && o.turn.no === 3, (o) => { const h = o.log[0].h.find((x) => x[0] === 'b'); o.scores.b -= TC.PTS[h[1] - 1] - TC.PTS[1]; h[1] = 2; });
  ok(every(r), 'a finished turn that changes in the log, with scores to match: every other copy says so', r);
  r = lying((o) => o.phase === 'look' && o.turn.no === 3, (o) => { const e = o.log[1], i = e.h.findIndex((x) => x[0] === 'c'); o.scores.c -= TC.PTS[e.h[i][1] - 1]; e.h.splice(i, 1); });
  ok(r.told && r.before === '' && r.alarms[1] === 'scores', 'a right guess left out of the log, with scores to match: the player it belongs to is told', r);
}

// ---- an owner that shows the name in the last moment ----
for (const how of ['hit', 'no']) {
  const sim = look1(), held = [], word = how === 'hit' ? 'zebra' : 'teapot';
  sim.p('a').send = (e) => { if (e.t === 'reveal') held.push(e); else if (e.t !== 'v') sim.orig(e); };
  ['b', 'c', 'd'].forEach((i) => sim.bot(i).say(word)); sim.step(1500);
  ['b', 'c', 'd'].forEach((i) => sim.orig({ t: 'v', key: sim.key, to: i, n: sim.bot(i).guesses[0].n, r: how, text: word }));
  sim.until(() => sim.board('a').phase === 'result'); if (how === 'hit') sim.until(() => held.length, 400);
  sim.lag = 400;      // rows cross about as slowly as in a real meeting
  for (let i = 0; i < 200 && sim.p('a').view().msLeft > 250; i++) sim.step(50);
  if (held.length) sim.orig(held[0]); else sim.orig({ t: 'reveal', key: sim.key, salt: sim.bot('a').photo.salt, names: sim.bot('a').photo.names });
  sim.until(() => sim.board('b').log.some((e) => e.k === sim.key), 300); sim.step(500);
  const b = sim.board('b'), e = b.log[0], want = how === 'hit' ? 0 : 5;
  ok(e && e.v === 1 && e.p === 1 && ['b', 'c', 'd'].every((i) => b.scores[i] === want) && b.scores.a === 0, 'an owner that ' + (how === 'hit' ? 'lists wrong guesses as right' : 'calls right guesses wrong') + ' and shows the name in the last moment: there is still time to put the list right', [e, b.scores]);
  ok(['b', 'c', 'd'].every((i) => sim.bot(i).alarm === ''), 'and nobody blames the scores for it');
}

// ---- one modified scorekeeper among honest copies ----
// Only a's copy has changed rules. do(fn) changes the board that a publishes.
function crooked(owner, ids) {
  const sim = room(ids || ['a', 'b', 'c', 'd']); let job = null; sim.step(3000);
  sim.p('a').send({ t: 'start' }); sim.until(() => sim.board('a').phase === 'setup');
  sim.bots.offer = { a: 1, b: 1, c: 1, d: 1 }; sim.until(() => sim.board('b').turn && sim.board('b').turn.owner === owner && sim.board('b').phase === 'look'); sim.step(300);
  sim.key = sim.board('b').turn.key; sim.rules = TC.reduce;
  sim.p('a').game = Object.assign({}, TC.game, { reduce: (b, ev, ctx) => { if (ev.t === 'do' && ev.from === 'a') { const o = job(b); return o || b; } return sim.rules(b, ev, ctx); } });
  sim.do = (fn, ms) => { job = fn; sim.p('a').send({ t: 'do' }); sim.step(ms || 600); };
  sim.alarms = (l) => (l || ['b', 'c', 'd']).map((id) => sim.bot(id).alarm || '-').join();
  sim.clean = sim.alarms() === '-,-,-';
  sim.sentBy = (id, re) => sim.wire.filter((w) => w.by === id && re.test(w.row.d));
  return sim;
}
for (const how of ['time', 'all']) {
  // the scorekeeper ends the look on its own board to be told the name, then opens the look again
  const sim = crooked('b'); let was = null;
  sim.do((b) => {
    was = JSON.parse(JSON.stringify(b));
    if (how === 'all') ['a', 'c', 'd'].forEach((id) => { b.turn.g[id] = [[1, 1, 'x'.repeat(20), 2]]; b.turn.hits.push({ id, s: 1 }); });
    b.phase = 'result'; b.turn.end = how; b.turn.in = ['a', 'c', 'd']; b.clock = { id: 'res' + sim.key, ms: TC.RESULT_MS };
  }, 5000);
  ok(sim.clean && sim.board('b').phase === 'result' && !sim.sentBy('b', /"t":"reveal"/).length && !sim.sentBy('b', new RegExp('"key":"' + sim.key + '","s":[2-5]')).length, 'a scorekeeper that ends the look early (' + how + '): the owner\'s device sends neither the names nor a wider picture');
  sim.do(() => { was.clock = { id: 'look' + sim.key + '.1b', ms: 4000 }; return was; });
  ok(['b', 'c', 'd'].every((id) => sim.bot(id).alarm === 'scores'), 'and when it opens the look again, every other copy says so', sim.alarms());
  sim.until(() => sim.board('c').turn.done, 700);
  ok(sim.board('c').turn.ok && sim.board('c').turn.step === 5, 'the owner still shows the name when the time is really over', sim.board('c').turn);
}
{ // a false final screen, with my picture in the log, to be sent the whole picture
  const sim = crooked('b');
  sim.do((b) => { b.log.push({ k: sim.key, o: 'b', v: 1, h: [], p: 0, n: '?', g: '', f: null }); b.phase = 'over'; b.turn = null; delete b.clock; }, 300);
  sim.p('a').send({ t: 'want', k: [sim.key] }); sim.step(4000);
  ok(sim.board('b').phase === 'over' && !sim.sentBy('b', new RegExp('"key":"' + sim.key + '","s":5')).length, 'a false final screen does not make a device send its whole picture');
}
{ // the scorekeeper steps the picture wider than the time allows
  const sim = crooked('b'); sim.do((b) => { b.turn.step = 5; b.clock = { id: 'x', ms: 9000 }; }, 1500);
  ok(!sim.sentBy('b', new RegExp('"key":"' + sim.key + '","s":[3-5]')).length, 'a board that runs ahead of the time does not make the owner\'s device send the wide crops');
}
{ // a guess of the scorekeeper's own, put in when the name is known
  const sim = crooked('b'), S1 = Party.util.randId(16);
  sim.until(() => sim.board('c').turn.done, 700);
  sim.do((b) => { b.turn.g.a = [[1, 1, TC.lock(sim.key, 'a', S1, 'toothbrush'), 0]]; }, 300);
  sim.p('a').send({ t: 'open', key: sim.key, n: 1, salt: S1, text: 'toothbrush' }); sim.step(600);
  ok(sim.clean && sim.board('c').turn.hits.length === 1 && sim.alarms() === 'scores,scores,scores', 'a guess put on the board after the look: every other copy says so', [sim.board('c').turn.hits, sim.alarms()]);
}
{ // a guess of the scorekeeper's own, written down for a step long gone
  const sim = crooked('b'); sim.until(() => sim.board('c').turn.step === 4, 400);
  sim.do((b) => { b.turn.g.a = [[1, 1, 'x'.repeat(20), 0]]; });
  ok(sim.clean && sim.alarms() === 'scores,scores,scores', 'a guess written down for an earlier step: every other copy says so', sim.alarms());
}
{ // the scorekeeper lists its own wrong guess as right: the owner knows what it answered
  const sim = crooked('b'); sim.bot('a').say('zebra'); sim.step(1500);
  sim.do((b) => { b.turn.g.a[0][3] = 2; b.turn.miss = []; b.turn.fun = null; b.turn.hits.push({ id: 'a', s: 1 }); });
  ok(sim.clean && sim.bot('b').alarm === 'scores', 'a verdict the owner never gave: the owner\'s copy says so', sim.alarms());
}
{ // the same, but only after the name was shown
  const sim = crooked('b'); sim.bot('a').say('zebra'); sim.step(1500); const send = sim.p('a').send.bind(sim.p('a'));
  sim.p('a').send = (e) => { if (e.t !== 'open') send(e); };      // its own copy keeps quiet about it
  sim.until(() => sim.board('c').turn.done, 700);
  sim.do((b) => { const t = b.turn; t.g.a[0][3] = 2; t.miss = []; t.hits.push({ id: 'a', s: 1 }); t.pts = TC.score(t); b.scores.a += 5; });
  sim.until(() => sim.board('b').log.some((e) => e.k === sim.key), 300); sim.step(300);
  ok(sim.clean && sim.bot('b').alarm === 'scores', 'or after the name was shown', sim.alarms());
}
{ // the scorekeeper drops a guess, or changes it
  const sim = crooked('b'); sim.rules = (b, ev, ctx) => (ev.t === 'g' && ev.from === 'c' ? b : TC.reduce(b, ev, ctx));
  sim.bot('c').say('toothbrush'); sim.bot('d').say('zebra'); sim.step(1500);
  ok(sim.clean && sim.alarms() === '-,scores,-', 'a guess the scorekeeper took and did not list: the player it belongs to is told', sim.alarms());
  sim.do((b) => { b.turn.g.d[0][2] = 'x'.repeat(20); });
  ok(sim.alarms() === 'scores,scores,scores', 'a guess that changes on the board: every other copy says so', sim.alarms());
}
{ // a player taken out of the game; a turn nobody saw
  let sim = crooked('b'); sim.do((b) => { b.players = b.players.filter((x) => x !== 'd'); });
  ok(sim.clean && sim.alarms() === 'scores,scores,scores', 'a player taken off the list: every other copy says so', sim.alarms());
  sim = crooked('b'); sim.do((b) => { b.log.push({ k: b.gid + '.3', o: 'c', v: 1, h: [['a', 1]], p: 0, n: 'x', g: '', f: null }); b.scores.a += 5; b.no += 2; b.turn.no = b.no; b.turn.key = b.gid + '.' + b.no; });
  ok(sim.clean && sim.alarms() === 'scores,scores,scores', 'a finished turn that nobody saw: every other copy says so', sim.alarms());
}

// ---- a guest that offers a copy of a neighbour's commitment ----
{
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  sim.p('a').send({ t: 'start' }); sim.until(() => sim.board('a').phase === 'setup');
  sim.bots.offer = { a: 1 }; sim.until(() => sim.board('b').ready.a);
  sim.bot('b').done['auto1'] = 1; sim.p('b').send({ t: 'ready', g: 1, c: sim.board('b').ready.a }); sim.bots.offer = { a: 1, c: 1 };
  sim.bot('b').photo = { g: 1, c: sim.board('b').ready.a, names: NAMES.a, crop: () => 'copy', at: [0.5, 0.5] };
  sim.until(() => sim.board('c').turn && sim.board('c').turn.owner === 'a' && sim.board('c').turn.done, 900);
  const rv = sim.board('c').turn.rv; sim.bot('b').photo.salt = rv.salt; sim.bots.at = { a: 1, c: 4 };
  sim.until(() => sim.board('c').turn && sim.board('c').turn.owner === 'b' && sim.board('c').turn.done, 900); sim.step(500);
  ok(sim.board('c').turn.foul === 'commit' && Object.values(sim.board('c').scores).every((x) => x === 0), 'a copied commitment cannot be opened by anybody but its owner', [sim.board('c').turn, sim.board('c').scores]);
  ok(['a', 'c'].every((id) => sim.bot(id).alarm === ''), 'and it raises no warning against the scorekeeper');
}

// ---- a late joiner whose device restarts ----
{
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  sim.p('a').send({ t: 'start' }); sim.until(() => sim.board('a').phase === 'setup');
  sim.bots.offer = { a: 1, b: 1, c: 1 }; sim.until(() => sim.board('a').phase === 'look');
  sim.join('e'); sim.step(3000); sim.bot('e').offer(NAMES.e, (s) => 'pic-e-' + s); sim.step(1000);
  const was = sim.board('a').order.join();
  sim.reload('e'); sim.step(8000); const gone = sim.board('a').order.join();
  sim.bot('e').offer(NAMES.e, (s) => 'pic-e2-' + s); sim.step(1000);
  ok(was === 'b,c,e' && gone === 'b,c' && sim.board('a').order.join() === 'b,c,e', 'a late joiner whose device restarts can add a picture again', [was, gone, sim.board('a').order]);
  sim.bots.at = { a: 2, b: 2, c: 2 };
  sim.until(() => sim.board('a').turn && sim.board('a').turn.owner === 'e' && sim.board('a').turn.done, 3000);
  const last = sim.board('a').turn || {};
  ok(last.ok && last.hits.length === 3, 'and it is played like any other', last);
  sim.bot('e').photo = null; sim.p('e').send({ t: 'ready', g: 1, c: 'x'.repeat(30) }); sim.step(500);
  ok(sim.board('a').order.length === 0 && all(sim, (b, id) => sim.bot(id).alarm === ''), 'but nobody gets a second turn');
}

// ---- honest games on slow connections: no copy ever warns ----
{
  let said = [], ended = 0, turns = 0, seed = 1; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const lags = [50, 300, 900, 1800, 100, 600, 100, 300];
  lags.forEach((lag, G) => {
    seed = (G + 1) * 7919;
    const sim = room(['a', 'b', 'c', 'd', 'f'], { lag }), did = {}; sim.step(6000); sim.p('a').send({ t: 'start' });
    sim.bots.offer = { a: 1, b: 1, c: 1, d: 1, f: 1 };
    for (let i = 0; i < 5000; i++) {
      sim.step(100);
      const ids = Object.keys(sim.tables).filter((id) => !sim.tables[id].frozen), b = sim.board(ids[0]);
      ids.forEach((id) => {
        const k = sim.bot(id), x = sim.board(id);
        if (k.alarm || k.warn) said.push([G, lag, id, k.alarm, k.warn, JSON.stringify(k.bad), x && x.no, x && x.phase]);
        if (x && x.phase === 'look' && rnd() < 0.03 && !k.cannotGuess()) k.say(rnd() < 0.3 ? NAMES[x.turn.owner][0] : ['zebra', 'tea cup', 'hairbrush', 'spoon'][Math.floor(rnd() * 4)]);
        if (x && x.phase === 'result' && x.turn.owner === id && x.turn.ok && x.turn.miss.length && rnd() < 0.03) k.accept(x.turn.miss[0].id, x.turn.miss[0].n);
      });
      if (said.length > 3) return;
      if (!b || !b.turn) { if (b && b.phase === 'over') { ended++; turns += b.no; return; } continue; }
      const sk = sim.p(ids[0]).view().scorekeeper, once = (k, at) => !did[k] && b.no >= at && b.phase === (G % 2 ? 'look' : 'result') && rnd() < 0.05 && (did[k] = 1);
      if (once('join', 1)) sim.join('e');
      if (did.join && !did.add && sim.board('e') && sim.board('e').turn && sim.bot('e').offer(NAMES.e, (s) => 'pic-e-' + s)) did.add = 1;
      if (G % 4 === 0 && once('sk', 2)) sim.leave(sk);
      if (G % 4 === 1 && once('re', 2)) sim.reload(ids[Math.floor(rnd() * ids.length)]);
      if (G % 4 === 2 && once('sleep', 2)) { did.who = sk; did.until = sim.t + 20000; sim.freeze(sk); }
      if (did.who && sim.t > did.until) { sim.thaw(did.who); did.who = null; }
      if (G % 4 === 3 && once('watch', 2)) sim.watch(sk);
    }
  });
  ok(said.length === 0 && ended === lags.length && turns >= 30, lags.length + ' honest games with late joiners, leavers, restarts, sleepers and new scorekeepers (' + turns + ' pictures): no copy warns', [said, ended]);
}

// ---- a scorekeeper that writes false scores ----
{
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  sim.p('a').send({ t: 'start' }); sim.until(() => sim.board('a').phase === 'setup');
  sim.bots.offer = { a: 1, b: 1, c: 1 }; sim.bots.at = { b: 3, c: 1, a: 2 };
  sim.until(() => sim.board('a').phase === 'look' && sim.board('a').turn.owner === 'b');
  ok(all(sim, (b, id) => sim.bot(id).alarm === '' && TC.audit(b) === ''), 'honest scores add up on every copy, turn after turn');
  const real = TC.reduce;
  TC.game.reduce = (b, ev, ctx) => { const out = real(b, ev, ctx); if (out.scores && out.phase !== 'lobby') out.scores.a = (out.scores.a | 0) + 50; return out; };
  sim.until(() => sim.board('b').phase === 'result' && sim.board('b').turn.done);
  ok(sim.board('b').scores.a >= 50 && sim.bot('b').alarm === 'scores' && sim.bot('c').alarm === 'scores', 'a scorekeeper that adds points for itself: every other copy sees that the scores do not add up', [sim.board('b').scores, sim.bot('b').alarm]);
  TC.game.reduce = real;
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
