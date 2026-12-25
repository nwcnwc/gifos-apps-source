// Fib on Cue rules, tested under node: the card draw, and whole games played by several simulated copies
// over a shared store (party-kit's simulator), with players who leave, restart and cheat.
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
const FC = globalThis.FibOnCue, U = Party.util, S = Party.secrets;
let pass = 0, fail = 0;
function ok(cond, what, detail) {
  if (cond) { pass++; console.log('PASS ' + what); } else { fail++; console.log('FAIL ' + what + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')); }
}

// ---------------------------------------------------------------- the questions and the cards ----
{
  const ids = new Set(FC.Q.map((q) => q.id)), texts = new Set(FC.Q.map((q) => q.text));
  ok(FC.Q.length >= 200 && ids.size === FC.Q.length && texts.size === FC.Q.length, 'at least 200 questions, no id or text twice', FC.Q.length);
  ok(FC.Q.every((q) => /\?$/.test(q.text) && q.text.length <= 90 && !/^(Have|Do|Did|Is|Are|Can|Would) /.test(q.text)), 'every question is open and short');
  const N = 30000, seen = {}, right = {}, rules = { 'the first card again': (c) => [c[0], c[0]], 'the other one than the first': (c) => [1 - c[0], 1 - c[0]], 'the second card again': (c) => [null, c[1]], 'the other one than the second': (c) => [null, 1 - c[1]], 'the odd one out after two alike': (c) => [null, c[0] === c[1] ? 1 - c[0] : null], 'always a fib': () => [1, 1] };
  for (let k = 0; k < N; k++) {
    const pub = 'pub' + k, c = [0, 1, 2].map((i) => FC.card(i, 'nonce' + k + '.' + i, pub));
    seen[c.join('')] = (seen[c.join('')] | 0) + 1;
    for (const r in rules) rules[r](c).forEach((g, i) => { if (g === null) return; const x = right[r + ', card ' + (i + 2)] || (right[r + ', card ' + (i + 2)] = [0, 0]); x[1]++; if (g === c[i + 1]) x[0]++; });
  }
  const counts = Object.values(seen), rate = {}; for (const r in right) rate[r] = right[r][0] / right[r][1];
  ok(counts.length === 8 && Math.min(...counts) > N / 8 * 0.92 && Math.max(...counts) < N / 8 * 1.08, 'every card is a coin of its own: all eight orders of three come up equally often', seen);
  ok(Object.keys(rate).length === 9 && Object.values(rate).every((x) => x > 0.48 && x < 0.52), 'the cards already shown say nothing about the next one: no rule built on them is right more than 52 % of the time', rate);
  ok(FC.card(0, 'n', 'p') === FC.card(0, 'n', 'p') && [0, 1].includes(FC.card(1, 'n', 'p')), 'the same secret and public value give the same card on every device');
  const tie = FC.awards({ players: ['a', 'b', 'c', 'd'], stats: { a: { right: 4, fool: 1 }, b: { right: 4, fool: 2 }, c: { right: 3, fool: 2 }, d: { right: 4 } } });
  ok(JSON.stringify(tie) === JSON.stringify([{ k: 'fibber', ids: ['b', 'c'], n: 2 }, { k: 'detector', ids: ['a', 'b', 'd'], n: 4 }]), 'an award that several players tied for names them all; one that nobody earned is left out', tie);
}

// ---------------------------------------------------------------- the rules alone ----
// One board, every intent folded at once, a Keeper per player: whole games in a few milliseconds.
function pure(names, o) {
  o = o || {};
  const g = { b: FC.init(), seats: names.map((id) => ({ id, name: id.toUpperCase(), here: true })), keep: {}, q: [], rnd: o.rand || Math.random, asked: [], now: 1000, rows: {} };
  const ctx = () => ({ players: g.seats.map((s) => Object.assign({}, s)), here: (id) => g.seats.some((s) => s.id === id && s.here), seated: (id) => g.seats.some((s) => s.id === id), name: (id) => id, msLeft: g.left || 0, rand: g.rnd, scorekeeper: g.sk || 'a' });
  g.apply = (ev) => { g.b = FC.reduce(JSON.parse(JSON.stringify(g.b)), ev, ctx()); };
  g.keeper = (id) => g.keep[id] || (g.keep[id] = new FC.Keeper({ clk: () => g.now, recent: (who) => g.rows[who] || [], view: () => ({ board: g.b, me: id, scorekeeper: g.sk || 'a', players: g.seats, seated: g.seats.some((s) => s.id === id) }), send: (e) => g.ask(id, e) }));
  // what a player asks for stands in their own row for a while, as at a real table
  g.ask = (id, e) => { g.q.push(Object.assign({}, e, { from: id })); g.rows[id] = (g.rows[id] || []).concat([e]).slice(-8); };
  g.flush = () => { let n; do { n = 0; for (const s of g.seats) g.keeper(s.id).step(); while (g.q.length) { g.apply(g.q.shift()); n++; } } while (n); };
  g.send = (id, e) => { g.ask(id, e); g.flush(); };
  // the running clock goes by, second by second, then it is over
  g.time = () => { for (let ms = (g.b.clock || {}).ms || 0; ms > 0; ms -= 1000) { g.now += 1000; g.flush(); } g.apply({ t: '@time' }); g.flush(); };
  g.join = (id) => { g.seats.push({ id, name: id.toUpperCase(), here: true }); g.apply({ t: '@people' }); g.flush(); };
  g.leave = (id) => { g.seats = g.seats.filter((s) => s.id !== id); delete g.keep[id]; g.apply({ t: '@people' }); g.flush(); };
  // from an open seat or question to the shown card. votes(id, card) -> 0 | 1 | null
  g.toReveal = (votes) => {
    const t = g.b.turn;
    if (g.b.phase === 'seat') { g.flush(); g.send(t.hot, { t: 'ready', key: t.key }); }
    if (g.b.phase === 'think') { g.asked.push(g.b.turn.qi); g.time(); }
    if (g.b.phase === 'answer') g.send(g.b.turn.hot, { t: 'done', key: g.b.turn.key, q: g.b.turn.q });
    if (g.b.phase === 'vote') {
      const card = g.keeper(g.b.turn.hot).card();
      for (const id of g.b.turn.voters.slice()) { const v = votes ? votes(id, card) : card; if (v != null && g.b.phase === 'vote') g.keeper(id).vote(v); }
      g.flush();
      if (g.b.phase === 'vote') g.time();
    }
    return g.b.turn && g.b.turn.res;
  };
  g.next = () => { const t = g.b.turn; g.send(t.hot, { t: 'next', key: t.key, q: t.q }); };
  g.game = (votes) => { let n = 0; while (g.b.phase !== 'over' && n++ < 500) { g.toReveal(votes); if (g.b.phase === 'reveal') g.next(); } return g.b; };
  return g;
}
const sum = (o) => Object.values(o).reduce((a, x) => a + x, 0);
{
  const g = pure(['a', 'b', 'c']);
  g.send('a', { t: 'start' }); g.leave('c'); g.join('c');
  g.send('c', { t: 'cfg', laps: 2 }); g.send('c', { t: 'cfg', laps: 7 });
  const used = []; for (let i = 0; i < FC.Q.length - 4; i++) used.push(i);
  ok(g.b.phase !== 'lobby' && g.b.cfg.laps === 1, 'the number of seats each is fixed once a game runs');
  const g2 = pure(['a', 'b', 'c']);
  g2.send('c', { t: 'cfg', laps: 2 }); g2.send('c', { t: 'cfg', laps: 7 });
  g2.send('b', { t: 'used', ids: used.concat([-1, 9999, 'x']) });
  ok(g2.b.cfg.laps === 2 && g2.b.used.length === FC.Q.length - 40 && g2.b.used.every((i, n) => i === n), 'the lobby takes 1 or 2 seats each, and the questions asked earlier tonight; such a list always leaves 40 questions free', [g2.b.cfg, g2.b.used.length]);
  g2.b.used = used.slice();      // an evening later only four questions are left
  g2.send('zz', { t: 'start' });
  ok(g2.b.phase === 'lobby', 'someone who is not seated cannot start a game');
  g2.send('a', { t: 'start' });
  const hots = []; const seen = g2.b.turn.key;
  const end = g2.game((id, card) => (id === 'b' ? 1 - card : card));
  ok(end.seatNo === 6 && end.sn === 18 && Object.values(end.held).every((n) => n === 2) && end.note === null && seen === '1.1', 'three players, two seats each: six seats, eighteen cards', [end.seatNo, end.sn, end.held]);
  ok(g2.asked.slice(0, 4).every((q) => q >= FC.Q.length - 4) && new Set(g2.asked.slice(0, 4)).size === 4, 'questions asked earlier tonight are not asked again', g2.asked.slice(0, 6));
  let twice = 0; for (let i = 1; i < g2.asked.length; i++) if (g2.asked[i] === g2.asked[i - 1]) twice++;
  ok(twice === 0 && g2.asked.length === 18, 'when every question has been asked the pack starts again, never the same question twice running', g2.asked);
  ok(sum(end.scores) === 36 && end.scores.a === 18 && end.scores.b === 0 && end.scores.c === 18, 'one point for every verdict: to the voter if right, to the hot seat if wrong', end.scores);
  const aw = FC.awards(end), st = FC.standing(end);
  ok(st.length === 3 && st[0].rank === 1 && st[0].pts >= st[1].pts && aw.find((x) => x.k === 'detector') && aw.length <= 3 && aw.every((x) => x.n > 0), 'a ranking and awards for the final screen', [st, aw]);
  void hots;
  // eight players, everyone votes at random
  const g3 = pure(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
  g3.send('h', { t: 'start' });
  let last = null;
  const e3 = (() => { let n = 0; while (g3.b.phase !== 'over' && n++ < 200) { g3.toReveal(() => (Math.random() < 0.5 ? 0 : 1)); last = g3.b.turn.hot; g3.next(); } return g3.b; })();
  ok(e3.seatNo === 8 && e3.sn === 24 && sum(e3.scores) === 8 * 3 * 7, 'eight players: eight seats, 24 cards, 168 verdicts scored', [e3.seatNo, e3.sn, sum(e3.scores)]);
  ok(Object.values(e3.held).every((n) => n === 1) && last === 'h', 'the hot seat goes round in seat order, once each');
  // a late joiner gets a seat of their own; play again after too few
  const g4 = pure(['a', 'b', 'c']);
  g4.send('a', { t: 'start' }); g4.toReveal(); g4.join('d');
  ok(g4.b.players.length === 3 && g4.b.turn.voters.indexOf('d') < 0, 'someone who sits down mid-seat is not dealt into it');
  const e4 = g4.game();
  ok(e4.players.join('') === 'abcd' && e4.held.d === 1 && e4.seatNo === 4, 'they play from the next seat and get a hot seat of their own', [e4.players, e4.held]);
  g4.leave('a'); g4.leave('b'); g4.send('c', { t: 'start' });
  ok(g4.b.phase === 'over', 'two players cannot start a game: it needs three');
  g4.join('e'); g4.send('c', { t: 'start' });
  ok(g4.b.phase === 'seat' && g4.b.gid === 2 && sum(g4.b.scores) === 0 && g4.b.players.join('') === 'cde', 'with a third player they play again, from zero');
  g4.send('d', { t: 'end', gid: g4.b.gid });
  ok(g4.b.phase === 'over' && g4.b.note === 'ended', 'any player can end the game from the menu');
  g4.send('d', { t: 'lobby' });
  ok(g4.b.phase === 'lobby', 'and go back to the first screen');
}

// ---------------------------------------------------------------- whole games on a simulated table ----
function room(names, o) {
  const sim = Party.sim(FC.game, names, Object.assign({ side: [] }, o || {}));
  sim.botOf = {};
  sim.bot = (id) => sim.botOf[id] || (sim.botOf[id] = new FC.Keeper(sim.p(id)));
  // ready / done / next: does the hot seat tap them. vote: { id: 'right' | 'wrong' | 'none' | 0 | 1 } (default right)
  sim.bots = { ready: true, done: true, next: true, vote: {} };
  sim.sent = {};
  const once = (k, fn) => { if (!sim.sent[k]) { sim.sent[k] = 1; fn(); } };
  sim.anyBoard = () => { for (const id in sim.tables) if (!sim.tables[id].frozen && sim.board(id)) return sim.board(id); return null; };
  sim.truth = () => { const b = sim.anyBoard(), t = b && b.turn, h = t && sim.botOf[t.hot]; return h ? h.card() : null; };
  sim.step = (ms) => {
    for (let end = sim.t + ms; sim.t < end;) {
      sim.run(100, 50);
      for (const id in sim.tables) {
        if (sim.tables[id].frozen) continue;
        const a = sim.bot(id), p = sim.p(id), v = p.view(), b = v.board;
        if (a.p !== p) { delete sim.botOf[id]; continue; }
        a.step();
        const t = b && b.turn; if (!t) continue;
        const k = id + t.key + '.' + t.q;
        if (t.hot === id) {
          if (b.phase === 'seat' && sim.bots.ready && t.c) once('r' + id + t.key, () => p.send({ t: 'ready', key: t.key }));
          if (b.phase === 'answer' && sim.bots.done) once('d' + k + t.qi, () => p.send({ t: 'done', key: t.key, q: t.q }));
          if (b.phase === 'reveal' && sim.bots.next && !t.end) once('n' + k, () => p.send({ t: 'next', key: t.key, q: t.q }));
        } else if (b.phase === 'vote' && !a.cannotVote()) {
          const how = sim.bots.vote[id] == null ? 'right' : sim.bots.vote[id], card = sim.truth();
          if (how === 'none' || card == null) continue;
          a.vote(how === 'right' ? card : how === 'wrong' ? 1 - card : how);
        }
      }
    }
  };
  sim.until = (fn, max) => { for (let i = 0; i < (max || 600) && !fn(); i++) sim.step(100); const r = fn(); sim.step(300); return r; };
  // the phase every running copy shows, or null while they differ
  sim.phase = () => { let ph; for (const id in sim.tables) { if (sim.tables[id].frozen) continue; const b = sim.board(id); if (!b || (ph !== undefined && ph !== b.phase)) return null; ph = b.phase; } return ph; };
  sim.at = (phase, hot, q) => sim.until(() => { const b = sim.anyBoard(); return sim.phase() === phase && (hot == null || (b.turn && b.turn.hot === hot)) && (q == null || b.turn.q === q); }, 900);
  sim.wireText = (from) => sim.wire.slice(from || 0).map((w) => w.row.d).join('\n');
  return sim;
}
const all = (sim, fn) => Object.keys(sim.tables).every((id) => sim.tables[id].frozen || fn(sim.board(id), id));

// ---- a whole game with four players: the deal, the secret card, votes, the reveal, the final score ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3200);
  ok(all(sim, (b) => b && b.phase === 'lobby') && sim.p('a').view().amScorekeeper, 'four copies sit at one table; the first seat keeps score');
  sim.bots.ready = false; sim.bots.done = false; sim.bots.next = false;
  sim.p('b').send({ t: 'start' });
  ok(sim.until(() => { const t = sim.board('d').turn; return t && t.c && Object.keys(t.seeds).length === 3; }), 'the deal: the hot seat locks three commitments, then everyone else adds randomness');
  const t0 = sim.board('c').turn;
  ok(t0.hot === 'a' && t0.c.length === 3 && new Set(t0.c).size === 3 && Object.keys(t0.seeds).sort().join('') === 'bcd' && sim.board('c').phase === 'seat', 'the first seat is the first player; the game waits for Ready', [t0.hot, sim.board('c').phase]);
  const again = S.commit();
  sim.p('a').send({ t: 'commit', key: t0.key, c: [again.c, again.c, again.c] }); sim.step(600);
  ok(sim.board('b').turn.c[0] === t0.c[0], 'the hot seat cannot commit again once the others have added randomness');
  sim.bots.ready = true; sim.bots.vote = { b: 'right', c: 'wrong', d: 'right' };
  ok(sim.at('think', 'a', 0), 'Ready opens the first question');
  const t1 = sim.board('d').turn;
  ok(t1.pub === S.publicValue(t1.seeds) && t1.qi >= 0 && t1.qi < FC.Q.length && t1.voters.slice().sort().join('') === 'bcd', 'everyone sees the same question; the voters are the other three', t1);
  const cards = sim.bot('a').cards(), card = sim.bot('a').card();
  ok(cards && cards.length === 3 && cards.every((c) => c === 0 || c === 1), 'the hot seat knows its three cards', cards);
  ok(sim.bot('b').cards() === null && sim.bot('b').card() === null && sim.bot('b').mine() === null && sim.bot('a').mine().cards.length === 3, 'nobody else can work the cards out');
  // a modified client that reads every shared row still lacks the secret: no row holds it, and public values do not give the card
  const secret = sim.bot('a').sec[t1.key].s, hay = sim.wireText();
  const pubs = [...new Set(hay.match(/[A-Za-z0-9_-]{16,}/g) || [])];
  ok(secret.every((x) => hay.indexOf(x.nonce) < 0 && hay.indexOf(x.salt) < 0), 'no shared row holds the secret of a card before it is shown');
  // every public value and every pair of them, tried as the secret: each is an independent coin flip
  const tries = pubs.slice(); for (const x of pubs) for (const y of pubs) tries.push(x + y);
  const agree = tries.filter((x) => FC.card(0, x, t1.pub) === cards[0]).length / tries.length;
  ok(tries.length > 150 && agree > 0.35 && agree < 0.65, 'public values in place of the secret give a coin flip, not the card', [agree, tries.length]);
  ok(sim.at('answer', 'a', 0), 'after 4 s to think, the hot seat answers');
  const q1 = sim.board('a').turn.qi;
  sim.p('b').send({ t: 'skip', key: t1.key, q: 0 }); sim.step(500);
  ok(sim.board('a').turn.qi === q1, 'only the hot seat can skip a question');
  sim.p('a').send({ t: 'skip', key: t1.key, q: 0 }); sim.step(500);
  const q2 = sim.board('c').turn.qi;
  ok(q2 !== q1 && sim.board('c').phase === 'think' && sim.bot('a').card() === card, 'a skip gives another question and the same card; thinking starts again', [q1, q2]);
  sim.p('a').send({ t: 'skip', key: t1.key, q: 0 }); sim.step(500);
  ok(sim.board('c').turn.qi === q2, 'one skip a question');
  sim.at('answer', 'a', 0);
  const w0 = sim.wire.length;
  sim.bots.done = true;
  ok(sim.at('reveal', 'a', 0) && sim.t < 60000, 'Done opens the vote early; when all three have voted the card is turned over at once');
  const r1 = sim.board('b').turn, sc1 = sim.board('b').scores;
  ok(r1.res.ok && r1.res.o === card && r1.res.right.slice().sort().join('') === 'bd' && r1.res.wrong.join('') === 'c', 'the shown card is the one the hot seat held; two were right, one was fooled', r1.res);
  ok(sc1.b === 1 && sc1.d === 1 && sc1.c === 0 && sc1.a === 1, 'a watcher gets 1 for a right verdict; the hot seat gets 1 for each wrong one', sc1);
  ok(all(sim, (b, id) => FC.checkReveal(b.turn).ok && !sim.bot(id).warn), 'every copy checked the commitment, the card and every opened vote');
  const voteSalt = sim.bot('c').votes[r1.key + '.0'].salt, firstOpen = sim.wire.findIndex((w) => w.row.d.indexOf(voteSalt) >= 0), firstNonce = sim.wire.findIndex((w) => w.row.d.indexOf(secret[0].nonce) >= 0);
  const openAt = sim.wire.findIndex((w, i) => i >= w0 && w.row.id === 'board' && /"phase":"open"/.test(w.row.d));
  ok(firstOpen > openAt && firstNonce > openAt && openAt > 0 && r1.vo.c.s === voteSalt, 'votes and the card stay closed until voting is over, then all are opened for everyone to check', [openAt, firstOpen, firstNonce]);
  const m = sim.bot('a').mine();
  ok(m && m.cards.length === 2 && m.cards[0].slot === 1 && hay.indexOf(secret[1].nonce) < 0 && sim.wireText().indexOf(secret[1].nonce) < 0, 'the two cards still to come stay secret after the first is shown', m);
  sim.step(7200);
  ok(all(sim, (b) => b.turn.q === 1 && b.phase !== 'reveal'), 'the next question follows by itself after 7 s');
  sim.bots.next = true; sim.bots.vote = {};
  ok(sim.at('seat', 'b') && sim.board('a').scores.b === 3 && sim.board('a').scores.a === 1, 'after three questions the next player takes the hot seat; three right verdicts are 3 points', sim.board('a').scores);
  ok(sim.until(() => sim.phase() === 'over', 3000), 'everyone sits once, then the game is over');
  const end = sim.board('c');
  ok(end.seatNo === 4 && end.sn === 12 && new Set(end.used).size === 13 && end.note === null, 'four seats, twelve cards, thirteen different questions (one was skipped)', [end.seatNo, end.sn, end.used.length]);
  ok(all(sim, (b) => JSON.stringify(b.scores) === JSON.stringify(end.scores)) && sum(end.scores) === 36, 'every copy shows the same final score: one point for each of the 36 verdicts', end.scores);
  ok(all(sim, (b, id) => !sim.bot(id).warn && JSON.stringify(sim.bot(id).count.pts) === JSON.stringify(end.scores)), 'every copy counted the same points by itself');
  sim.p('d').send({ t: 'start' });
  ok(sim.until(() => all(sim, (b) => b.phase !== 'over' && b.gid === 2)) && sum(sim.board('a').scores) === 0 && sim.board('a').used.length >= 13, 'Play again starts a new game; the questions already asked stay used');
}

// ---- a late joiner, a voter who leaves, the hot seat leaving, the hot seat away ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3200);
  sim.bots.next = false; sim.bots.done = false;
  sim.p('a').send({ t: 'start' });
  sim.at('answer', 'a', 0);
  sim.join('e'); sim.step(3200);
  const be = sim.board('e');
  ok(be && be.turn && be.players.indexOf('e') < 0 && be.turn.voters.indexOf('e') < 0 && sim.bot('e').cannotVote() !== '', 'a late joiner sees the game at once and is not dealt into the seat that is running', be && be.players);
  sim.bots.vote = { b: 'none' }; sim.bots.done = true;
  sim.at('vote', 'a', 0);
  sim.p('e').send({ t: 'vote', key: be.turn.key, q: 0, c: S.commitValue(1).c }); sim.step(1200);
  ok(!sim.board('a').turn.vc.e && sim.board('a').phase === 'vote' && sim.board('a').turn.vc.c && sim.board('a').turn.vc.d, 'a vote from someone who is not dealt in is ignored; the vote waits for the one who has not voted', sim.board('a').turn.vc);
  // a voter leaves in the middle of a vote: nothing waits for them
  const tv = sim.t;
  sim.leave('b');
  ok(sim.at('reveal', 'a', 0) && sim.t - tv < 3000 && sim.board('a').turn.res.ok && sim.board('a').turn.res.right.slice().sort().join('') === 'cd', 'a voter who leaves mid-vote is skipped in the same pass', [sim.t - tv, sim.board('a').turn.res]);
  // the hot seat leaves: the seat ends, nobody scores the open question
  sim.bots.vote = {}; sim.bots.next = true; sim.bots.done = false;
  sim.at('answer', 'a', 1);
  const before = JSON.stringify(sim.board('c').scores), snBefore = sim.board('c').sn;
  sim.leave('a'); sim.step(1500);
  const gone = sim.board('d');
  ok(sim.p('c').view().amScorekeeper && gone.phase === 'reveal' && gone.turn.end && !gone.turn.res.ok && gone.turn.res.why === 'left' && JSON.stringify(gone.scores) === before && gone.sn === snBefore, 'the hot seat, who also kept score, leaves mid-answer: the next seat keeps score, the seat ends and nobody scores', gone.turn.res);
  ok(sim.at('seat', 'c') && sim.board('c').players.indexOf('e') === 4 && sim.board('c').scores.e === 0, 'then the next player is up, and the late joiner is dealt in', sim.board('c').players);
  sim.at('think', 'c', 0);
  ok(sim.board('c').turn.voters.slice().sort().join('') === 'de' && Object.keys(sim.board('c').turn.seeds).sort().join('') === 'de', 'the late joiner added to the deal and votes', sim.board('c').turn.voters);
  // the hot seat goes away (a phone in a pocket) for 15 s
  sim.freeze('c'); sim.step(15800);
  const away = sim.board('d');
  ok(away.turn.hot === 'c' && away.turn.end && away.turn.res.why === 'left' || away.turn.hot !== 'c', 'a hot seat that is away for 15 s is treated like one that left', [away.phase, away.turn.res]);
  ok(FC.holders({ phase: 'answer', turn: { hot: 'c', end: false } }).join('') === 'c' && FC.holders({ phase: 'reveal', turn: { hot: 'c' } }).length === 0, 'the hot seat holds a secret from the deal until the card is shown');
  sim.thaw('c'); sim.bots.done = true;
  ok(sim.at('seat', 'd'), 'and the game moves on to the next seat', sim.phase());
}

// ---- the scorekeeper leaves mid-vote; devices restart; the game falls to two ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3200);
  sim.bots.next = false;
  sim.p('a').send({ t: 'start' });
  sim.until(() => sim.board('b').turn && sim.board('b').turn.c);
  sim.p('a').send({ t: 'forfeit', key: sim.board('b').turn.key });
  sim.bots.vote = { d: 'none' };
  sim.at('vote', 'b', 0);
  sim.until(() => sim.board('d').turn.vc.c && sim.board('d').turn.vc.a, 100);
  const card = sim.bot('b').card(), sc = sim.board('c').scores.c;
  ok(sim.p('a').view().amScorekeeper && sim.board('c').turn.hot === 'b', 'the scorekeeper is only a voter in this seat');
  sim.leave('a'); sim.bots.vote = {};
  ok(sim.at('reveal', 'b', 0) && sim.p('b').view().amScorekeeper, 'the scorekeeper leaves mid-vote: the vote goes on under the next one', sim.phase());
  const r = sim.board('d').turn.res;
  ok(r.ok && r.o === card && r.right.slice().sort().join('') === 'cd' && r.none.join('') === 'a' && sim.board('d').scores.c === sc + 1, 'votes given before and after the change count once; the leaver\'s vote was never opened', r);
  ok(all(sim, (b, id) => !sim.bot(id).warn), 'and every copy still agrees with the board');
  // a voter's device restarts between voting and the reveal: that vote cannot be opened and counts as none
  sim.bots.vote = { d: 'none' }; sim.step(7200);
  sim.at('vote', 'b', 1);
  sim.until(() => sim.board('d').turn.vc.c, 100);
  sim.reload('c'); sim.bots.vote = {};
  sim.at('reveal', 'b', 1);
  const r2 = sim.board('d').turn.res;
  ok(r2.ok && r2.none.join('') === 'c' && r2.right.join('') === 'd', 'a voter whose device restarted has no vote on that question; the others score', r2);
  sim.step(3500);
  ok(sim.board('c') && sim.board('c').phase === sim.board('d').phase && !sim.bot('c').warn, 'the restarted device is back at the table');
  // the hot seat's device restarts: it no longer holds the cards, so it gives the seat up
  sim.bots.next = true; sim.bots.done = false;
  sim.at('answer', 'c', 0);
  const s1 = JSON.stringify(sim.board('d').scores);
  sim.reload('c');
  ok(sim.until(() => sim.board('d').turn.end && sim.board('d').turn.hot === 'c', 300) && sim.board('d').turn.res.why === 'restart' && JSON.stringify(sim.board('d').scores) === s1, 'the hot seat\'s device restarts: the seat ends and nobody scores the open question', sim.board('d').turn.res);
  // down to two
  sim.at('answer', 'd', 0);
  sim.leave('b'); sim.step(900); sim.bots.done = true;
  ok(sim.board('c').phase !== 'over' && sim.board('c').turn.hot === 'd' && sim.p('c').view().amScorekeeper, 'one more leaves and two are left: the seat goes on with one voter', sim.board('c').phase);
  ok(sim.until(() => sim.phase() === 'over', 900) && sim.board('d').note === 'few' && sim.board('d').turn === null, 'after that seat the game ends early and says why', [sim.board('c').phase, sim.board('c').note]);
  sim.p('c').send({ t: 'start' }); sim.step(800);
  ok(sim.phase() === 'over', 'two cannot play again until a third sits down');
  sim.leave('d'); sim.step(1500);
  ok(sim.board('c').phase === 'over', 'left alone, the last player keeps the final score on screen');
}

// ---- cheats ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3200);
  sim.bots.next = false;
  sim.p('a').send({ t: 'start' });
  // a voter opens another value than the one committed; a voter votes twice
  sim.bots.vote = { b: 'none', c: 'none', d: 'right' };
  sim.at('vote', 'a', 0);
  const t = sim.board('a').turn, card = sim.bot('a').card();
  const lie = S.commitValue(FC.sealed(t, 'b', 1 - card)), twice = S.commitValue(FC.sealed(t, 'c', card));
  // (each modified copy knows what it sent)
  sim.bot('b').votes[t.key + '.0'] = { v: 1 - card, c: lie.c, salt: lie.salt, opened: true };
  sim.bot('c').votes[t.key + '.0'] = { v: card, c: twice.c, salt: twice.salt, opened: true };
  sim.p('b').send({ t: 'vote', key: t.key, q: 0, c: lie.c });
  sim.p('c').send({ t: 'vote', key: t.key, q: 0, c: twice.c });
  sim.p('c').send({ t: 'vote', key: t.key, q: 0, c: S.commitValue(1 - card).c });
  sim.until(() => sim.phase() === 'open' || sim.phase() === 'reveal', 100);
  sim.p('b').send({ t: 'open', key: t.key, q: 0, v: card, s: lie.salt });      // claims the right answer after the fact
  sim.p('c').send({ t: 'open', key: t.key, q: 0, v: card, s: twice.salt });
  sim.at('reveal', 'a', 0);
  const r = sim.board('d').turn;
  ok(r.res.ok && r.vo.b.v === -1 && r.res.none.join('') === 'b' && sim.board('d').scores.b === 0, 'a vote opened as something else than was committed counts as no vote', r.res);
  ok(r.res.right.slice().sort().join('') === 'cd' && sim.board('d').scores.c === 1, 'a second vote is ignored: the first one stands');
  ok(all(sim, (b, id) => id === 'b' || !sim.bot(id).warn) && sim.bot('b').warn.k === 'vote', 'the other copies agree with the board after that; the one that lied is told its vote did not count');
  // a modified scorekeeper writes extra points for itself, properly signed
  const sk = sim.p('a'), w = sk.write;
  sk.write = function (col, id, d, fast) {
    if (id === 'board') { const o = JSON.parse(d); o.g.scores.a = (o.g.scores.a | 0) + 500; d = JSON.stringify(o); }
    return w.call(this, col, id, d, fast);
  };
  sim.bots.done = false;
  sim.step(7400); sim.step(600);
  sk.write = w;
  const told = ['b', 'c', 'd'].filter((id) => sim.bot(id).warn && sim.bot(id).warn.k === 'scores');
  ok(sim.board('b').scores.a >= 500 && told.length === 3 && sim.bot('b').warn.list[0].id === 'a' && sim.bot('b').warn.list[0].mine < 500, 'a scorekeeper that writes points the votes do not give is noticed by every other copy', [told, sim.bot('b').warn]);
  // the hot seat opens another secret than it committed to
  sim.bots.vote = {};
  sim.at('answer', 'a', 1);
  sim.bot('a').sec[t.key].s[1] = sim.bot('a').sec[t.key].s[2];
  const sBefore = JSON.stringify(sim.board('a').scores);
  sim.bots.done = true;
  sim.until(() => sim.board('b').turn.end, 300);
  sim.bots.done = false;
  const bad = sim.board('b').turn;
  ok(bad.hot === 'a' && bad.q === 1 && bad.res.why === 'check' && JSON.stringify(sim.board('b').scores) === sBefore, 'a hot seat that opens another secret than it committed to: nobody scores and the seat ends', bad.res);
  // the hot seat never shows the card
  sim.at('answer', 'b', 0);
  sim.bot('b').done['rv' + sim.board('a').turn.key + '.0'] = 1;
  sim.bots.done = true;
  sim.until(() => sim.board('a').turn.end, 300);
  ok(sim.board('c').turn.hot === 'b' && sim.board('c').turn.res.why === 'noreveal' && JSON.stringify(sim.board('c').scores) === sBefore, 'a hot seat that never shows the card: nobody scores and the seat ends', sim.board('c').turn.res);
  // randomness sent after the deal
  sim.at('think', 'c', 0);
  const tb = sim.board('b').turn;
  sim.p('d').send({ t: 'seed', key: tb.key, c: tb.c[0], r: U.randId(16) }); sim.step(500);
  ok(sim.board('b').turn.pub === tb.pub && Object.keys(sim.board('b').turn.seeds).length === 3, 'randomness sent after the deal changes nothing');
  // a copy that joins in the middle, and one that sleeps through a card, count from the board
  sim.join('e'); sim.step(3200);
  sim.freeze('d');
  sim.at('reveal', 'c', 1);
  sim.thaw('d'); sim.step(1500);
  ok(!sim.bot('e').warn && sim.bot('e').count.n === sim.board('e').sn && (!sim.bot('d').warn || sim.bot('d').warn.k === 'scores'), 'a late copy and a copy that slept start their own count from the board: no false alarm', [sim.bot('e').count, sim.bot('d').warn]);
}

// ---- what was sealed stays sealed ----
{
  // the scorekeeper's device rewrites the board on its way out: change(game state) edits it
  const tamper = (sim, id, change) => {
    const tb = sim.p(id), w = tb.write;
    tb.write = function (col, rid, d, fast) {
      if (rid === 'board') { const o = JSON.parse(d); change(o.g); d = JSON.stringify(o); }
      return w.call(this, col, rid, d, fast);
    };
  };
  const swapSeen = (sim, ids) => ids.filter((id) => sim.bot(id).warn && sim.bot(id).warn.k === 'swap');
  const start = (vote) => {
    const sim = room(['a', 'b', 'c', 'd']); sim.step(3200);
    sim.bots.next = false; sim.bots.vote = vote || {};
    sim.p('a').send({ t: 'start' });
    return sim;
  };
  // b sits, so that the scorekeeper a votes
  const voting = (vote) => {
    const sim = start(); sim.until(() => sim.board('b').turn && sim.board('b').turn.c);
    sim.p('a').send({ t: 'forfeit', key: sim.board('b').turn.key });
    // nobody votes until the test has read the card and changed the scorekeeper's device
    sim.bots.vote = { a: 'none', c: 'none', d: 'none' }; sim.at('vote', 'b', 0);
    sim.card = sim.truth(); sim.go = () => { sim.bots.vote = vote || {}; };
    return sim;
  };
  // whoever votes wrong and keeps score exchanges the vote once the card is open, everywhere on the board
  const exchange = (g, id, val) => {
    const t = g.turn; if (!t || !t.rv || !t.rv.ok || t.q !== 0 || !t.vc[id]) return;
    const was = t.vo[id] && t.vo[id].v, c = exchange.c || (exchange.c = S.commitValue(FC.sealed(t, id, val)));
    t.vc[id] = c.c; t.vo[id] = { v: val, s: c.salt };
    if (t.res && t.res.ok && was !== val) { t.res.wrong = t.res.wrong.filter((x) => x !== id); t.res.right.push(id); g.scores[id] = (g.scores[id] | 0) + 1; g.scores[t.hot] -= 1; }
  };
  let sim = voting({ a: 'wrong' }), card = sim.card;
  tamper(sim, 'a', (g) => exchange(g, 'a', card));
  sim.go(); sim.at('reveal', 'b', 0);
  let t = sim.board('d').turn;
  ok(t.res.right.includes('a') && FC.checkReveal(t).ok && sim.board('d').scores.a === 1, 'an exchanged vote passes every check of the opened votes and scores', t.res);
  ok(swapSeen(sim, ['b', 'c', 'd']).length === 3, 'a scorekeeper that exchanges its own vote after the openings is noticed by every other copy', ['b', 'c', 'd'].map((id) => sim.bot(id).warn));
  // a vote that was never given appears after the openings
  sim = voting({ a: 'none' }); card = sim.card;
  tamper(sim, 'a', (g) => { const u = g.turn; if (u && u.rv && u.q === 0) { const c = sim.fake || (sim.fake = S.commitValue(FC.sealed(u, 'a', card))); u.vc.a = c.c; u.vo.a = { v: card, s: c.salt }; } });
  sim.go(); sim.at('reveal', 'b', 0);
  ok(sim.board('c').turn.vc.a && swapSeen(sim, ['b', 'c', 'd']).length === 3, 'a vote that appears after voting closed is noticed by every other copy', ['b', 'c', 'd'].map((id) => sim.bot(id).warn));
  // a voter is struck from the list, or the card's commitment or an earlier card is exchanged
  sim = voting();
  tamper(sim, 'a', (g) => { const u = g.turn; if (u && u.rv && u.q === 0) u.voters = u.voters.filter((x) => x !== 'd'); });
  sim.go(); sim.at('reveal', 'b', 0);
  ok(swapSeen(sim, ['b', 'c', 'd']).length === 3, 'a voter struck from the list after the openings is noticed by every other copy', ['b', 'c', 'd'].map((id) => sim.bot(id).warn));
  sim = start(); sim.at('think', 'a', 0); sim.step(300);
  const other = S.commit();
  tamper(sim, 'a', (g) => { if (g.turn && g.turn.c && g.turn.hot === 'a') g.turn.c[0] = other.c; });
  sim.at('answer'); sim.step(300);
  ok(swapSeen(sim, ['b', 'c', 'd']).length === 3, 'a hot seat that keeps score and exchanges the commitment of its card is noticed by every other copy', ['b', 'c', 'd'].map((id) => sim.bot(id).warn));
  sim = start(); sim.at('reveal', 'a', 0); sim.bots.next = true;
  tamper(sim, 'a', (g) => { if (g.turn && g.turn.hot === 'a' && g.turn.q === 1 && g.turn.bits.length === 1) g.turn.bits[0] = 1 - card01; });
  const card01 = sim.board('b').turn.bits[0];
  sim.at('answer', 'a', 1);
  ok(swapSeen(sim, ['b', 'c', 'd']).length === 3, 'a card already shown that changes on the board is noticed by every other copy', ['b', 'c', 'd'].map((id) => sim.bot(id).warn));
  // a vote in somebody's name that they never gave
  sim = voting({ d: 'none' });
  tamper(sim, 'a', (g) => { const u = g.turn; if (u && g.phase !== 'think' && u.q === 0) u.vc.d = other.c; });
  sim.go(); sim.until(() => sim.phase() === 'reveal', 300);
  ok(swapSeen(sim, ['d']).length === 1, 'a vote put on the board in the name of someone who gave none is noticed by that person', sim.bot('d').warn);
  // a copy that arrives after the exchange has nothing to compare and says nothing; a new game starts clean
  sim = voting({ a: 'wrong' }); card = sim.card; exchange.c = null;
  const w0 = sim.p('a').write;
  tamper(sim, 'a', (g) => exchange(g, 'a', card));
  sim.go(); sim.at('reveal', 'b', 0);
  sim.join('e'); sim.step(2500);
  ok(!sim.bot('e').warn && sim.bot('c').warn.k === 'swap', 'a copy that joined after the exchange says nothing', sim.bot('e').warn);
  sim.p('a').write = w0;
  sim.p('c').send({ t: 'end', gid: sim.board('c').gid }); sim.until(() => sim.phase() === 'over', 100);
  sim.p('c').send({ t: 'start' }); sim.until(() => sim.board('c').gid === 2, 100); sim.step(500);
  ok(!sim.bot('c').warn && !sim.bot('d').warn, 'the warning does not follow into the next game', [sim.bot('c').warn, sim.bot('d').warn]);

  // someone who gave no vote gives and gets no point
  sim = voting({ c: 'none', d: 'wrong' });
  sim.go(); sim.at('reveal', 'b', 0);
  t = sim.board('d').turn;
  ok(t.res.ok && t.res.none.join('') === 'c' && sim.board('d').scores.c === 0 && sim.board('d').scores.b === 1, 'a voter who never voted scores nothing, and gives the hot seat nothing', [t.res, sim.board('d').scores]);
}
// ---- a scorekeeper that changes names, steps, counters or the deal: only device a cheats, every other copy tells ----
{
  const cheat = (sim, id, make) => { const tb = sim.p(id); tb.game = Object.assign({}, FC.game, { reduce: make(FC.reduce) }); };
  const told = (sim, kinds) => Object.keys(sim.tables).filter((id) => id !== 'a' && sim.bot(id).warn && kinds.includes(sim.bot(id).warn.k)).join('');
  const kindsOf = (sim) => Object.keys(sim.tables).map((id) => [id, sim.bot(id).warn]);
  const open4 = (vote) => {      // b sits, a keeps score and votes
    const sim = room(['a', 'b', 'c', 'd']); sim.step(3200); sim.bots.next = false;
    sim.p('a').send({ t: 'start' }); sim.until(() => sim.board('b').turn && sim.board('b').turn.c);
    sim.p('a').send({ t: 'forfeit', key: sim.board('b').turn.key }); sim.bots.ready = false; sim.at('seat', 'b'); sim.bots.vote = vote || {};
    sim.go = () => { sim.bots.ready = true; };      // nobody taps Ready until device a is changed
    return sim;
  };
  // the own opening held back until all others opened, the own vote then exchanged, and the seat or the game renamed
  const names = { 'a space added to the seat': (g) => { g.turn.key += ' '; }, 'the next seat number': (g) => { g.seatNo += 1; g.turn.key = g.gid + '.' + g.seatNo; }, 'the next game number': (g) => { g.gid += 1; g.turn.key = g.gid + '.' + g.seatNo; } };
  for (const nm in names) {
    const sim = open4({ a: 'wrong' }); let held = null, did = 0;
    cheat(sim, 'a', (reduce) => (b, ev, ctx) => {
      if (did) return b;
      if (ev.t === 'open' && ev.from === 'a') { held = ev; return b; }
      let n = reduce(b, ev, ctx); const t = n.turn;
      if (n.phase === 'open' && held && t.rv && t.rv.ok && t.voters.every((id) => id === 'a' || t.vo[id])) {
        const card = FC.card(t.q, t.rv.nonce, t.pub), c = S.commitValue(FC.sealed(t, 'a', card)); t.vc.a = c.c;
        n = reduce(n, { t: 'open', key: t.key, q: t.q, v: card, s: c.salt, from: 'a' }, ctx); names[nm](n); did = 1;
      }
      return n;
    });
    sim.go(); sim.until(() => did, 600); sim.step(1200);
    ok(did && sim.board('d').turn.res.right.includes('a') && told(sim, ['swap', 'order']) === 'bcd', 'an exchanged vote under another name (' + nm + ') is noticed by every other copy', kindsOf(sim));
  }
  // "open" shown before anybody could vote, to read the card, then back: held for a moment, and for all of its 5 s
  for (const hold of [300, 4900]) {
    const sim = open4({ a: 'none', c: 'none', d: 'none' }); let save = null, read = 0, since = 0;
    cheat(sim, 'a', (reduce) => (b, ev, ctx) => {
      if (ev.t === 'reveal') { read++; return b; }
      if (save) return b;
      const n = reduce(b, ev, ctx);
      if (n.phase === 'think' && !since) { save = JSON.parse(JSON.stringify(n)); since = sim.t; n.phase = 'open'; n.clock = { id: 'peek', ms: 60000 }; }
      return n;
    });
    sim.go(); sim.until(() => since, 600); const secret = sim.bot('b').sec[sim.board('b').turn.key].s[0].nonce;
    sim.step(hold);
    const back = save; back.cn += 9; back.clock = { id: 'think:back', ms: 4000 }; save = null;
    const tb = sim.p('a'); tb.board.g = back; tb.fold(true); sim.step(1500);
    ok(sim.board('d').phase === 'think' && !read && sim.wireText().indexOf(secret) < 0, 'a board that says "open" for ' + hold + ' ms before the vote does not make the hot seat show its card', [sim.board('d').phase, read]);
    ok(told(sim, ['order']) === 'bcd', 'and every other copy notices that the game went back', kindsOf(sim));
  }
  // five points for itself, with the number of cards raised as well
  {
    const sim = open4(); sim.go(); sim.at('reveal', 'b', 0); let did = 0;
    cheat(sim, 'a', (reduce) => (b, ev, ctx) => { const n = reduce(b, ev, ctx); if (n.phase === 'reveal' && n.turn.q === 1 && !did) { did = 1; n.sn += 1; n.scores.a += 5; } return n; });
    sim.bots.next = true; sim.at('reveal', 'b', 1); sim.step(500);
    const w = sim.bot('c').warn;
    ok(did && told(sim, ['scores']) === 'bcd' && w.list.length === 1 && w.list[0].board - w.list[0].mine === 5, 'points nobody earned are noticed also when the number of cards is raised with them', kindsOf(sim));
  }
  // the hot seat keeps score and tries to choose its cards through the random values of the others
  const values = {
    'replaces the values of the others': (t, i) => { for (const id in t.seeds) t.seeds[id] = 'forged-value-' + i + '-xxxx'; },
    'replaces one value': (t, i) => { t.seeds.c = 'forged-value-' + i + '-xxxx'; },
    'adds a value for nobody': (t, i) => { t.seeds.zz = 'forged-value-' + i + '-xxxx'; },
    'adds a value of its own': (t, i) => { t.seeds.a = 'forged-value-' + i + '-xxxx'; }
  };
  for (const nm in values) {
    const sim = room(['a', 'b', 'c', 'd']); sim.step(3200); sim.bots.next = false; let got = '';
    cheat(sim, 'a', (reduce) => (b, ev, ctx) => {
      const n = reduce(b, ev, ctx), t = n.turn;
      if (n.phase === 'think' && t.hot === 'a' && t.q === 0 && !got) for (let i = 0; i < 4000 && got !== '110'; i++) { values[nm](t, i); t.pub = S.publicValue(t.seeds); got = sim.bot('a').sec[t.key].s.map((x, j) => FC.card(j, x.nonce, t.pub)).join(''); }
      return n;
    });
    sim.p('a').send({ t: 'start' }); sim.at('answer', 'a', 0); sim.step(1000);
    const all3 = told(sim, ['deal']);
    ok(got === '110' && (nm === 'replaces one value' ? all3.includes('c') : all3 === 'bcd'), 'a hot seat that keeps score and ' + nm + ' to get the cards it wants is noticed' + (nm === 'replaces one value' ? ' at least by the player whose value it was' : ' by every other copy'), [got, kindsOf(sim)]);
  }
  // an ordinary guest puts a neighbour's commitment on the board as its own, waits for the opening and says the same
  {
    const sim = open4({ c: 'none' }); sim.go(); sim.at('vote', 'b', 0); sim.until(() => sim.board('c').turn.vc.d, 100);
    const t = sim.board('c').turn, card = sim.bot('b').card(); let sent = 0;
    sim.bot('c').votes[t.key + '.0'] = { v: card, c: t.vc.d, salt: '', opened: true };
    sim.p('c').send({ t: 'vote', key: t.key, q: 0, c: t.vc.d });
    for (let i = 0; i < 80 && sim.board('c').phase !== 'reveal'; i++) { sim.step(50); const o = sim.p('a').recent('d').find((e) => e.t === 'open'); if (o && !sent) { sent = 1; sim.p('c').send({ t: 'open', key: t.key, q: 0, v: o.v, s: o.s }); } }
    sim.at('reveal', 'b', 0); const x = sim.board('a').turn;
    ok(sent && x.vc.c === x.vc.d && x.res.right.includes('d') && x.res.none.join('') === 'c' && sim.board('a').scores.c === 0, 'a guest that copies a neighbour\'s sealed vote cannot open it and scores nothing', [sent, x.res]);
    ok(['a', 'b', 'd'].every((id) => !sim.bot(id).warn), 'and makes no other device warn about the scorekeeper', kindsOf(sim));
  }
  // the room drops a voter's seat for 3 s in the middle of a vote and gives it back
  {
    const sim = open4({ a: 'none', c: 'none', d: 'none' }); sim.go(); sim.at('vote', 'b', 0);
    const k = sim.bot('c'), view = sim.p('c').view, card = sim.bot('b').card(), seats = sim.seats.slice();
    sim.p('c').view = function () { const v = view.call(this); v.seating = !v.seated; return v; };
    sim.seats = seats.filter((s) => s.id !== 'c'); sim.pushRoom(); sim.step(500);
    const could = k.cannotVote() === '' && k.vote(card); sim.step(1500);
    const mid = !!sim.board('a').turn.vc.c; sim.seats = seats; sim.pushRoom(); sim.at('reveal', 'b', 0);
    ok(could && !mid && sim.board('d').turn.res.right.join('') === 'c' && !k.warn, 'a voter whose seat the room drops for a moment can still vote, and the vote counts when the seat is back', [could, mid, sim.board('d').turn.res, k.warn]);
  }
  // a vote put on the board for somebody who left without voting
  {
    const sim = room(['a', 'b', 'c', 'd']); sim.step(3200); sim.bots.next = false; sim.bots.vote = { d: 'none' };
    sim.bots.done = false; sim.p('a').send({ t: 'start' }); sim.at('answer', 'a', 0); let c = null;
    cheat(sim, 'a', (reduce) => (b, ev, ctx) => {
      const t0 = b.turn;
      if (b.phase === 'vote' && !c && !ctx.seated('d')) { const x = 1 - sim.bot('a').card(); c = S.commitValue(FC.sealed(t0, 'd', x)); c.v = x; t0.vc.d = c.c; }
      if (b.phase === 'open' && c && !t0.vo.d) t0.vo.d = { v: c.v, s: c.salt };
      return reduce(b, ev, ctx);
    });
    sim.leave('d'); sim.step(500); sim.bots.done = true; sim.at('reveal', 'a', 0); sim.step(2500);
    ok(sim.board('b').scores.a === 1 && told(sim, ['swap']) === 'bc', 'a vote written for somebody who left without voting is noticed by every other copy', [sim.board('b').scores, kindsOf(sim)]);
  }
  // the table renamed by the same device, or another device's table: what was sealed is remembered in the first case only
  for (const same of [true, false]) {
    const g = pure(['a', 'b', 'c']), tb = { sk: 'a', tb: 'one' };
    let shown = null;
    const k = new FC.Keeper({ table: { board: tb, clk: () => g.now, recent: (id) => g.rows[id] || [], keyEpoch: () => 0 }, view: () => ({ board: shown, me: 'x', scorekeeper: 'a', players: g.seats, seated: false }), send: () => {} });
    const see = () => { shown = JSON.parse(JSON.stringify(g.b)); k.step(); };
    see(); g.send('a', { t: 'start' }); see(); g.send('a', { t: 'ready', key: '1.1' }); see();
    tb.tb = 'two'; if (!same) tb.sk = 'b';
    g.b.turn.c[1] = S.commit().c; see();
    ok(same ? k.warn && k.warn.k === 'swap' : !k.warn, same ? 'a table that gets another name from the same device keeps its memory: a changed card is noticed' : 'another device\'s table is another table: no false alarm', k.warn);
  }
  // Cut off: a page that goes on while its network is gone (18 s, on its own it may even take over the score), then hears the others again.
  for (const [who, when] of [['a', 'think'], ['c', 'think'], ['a', 'seat'], ['c', 'seat']]) {
    const sim = open4(); if (when === 'think') { sim.go(); sim.at('think', 'b', 0); }
    const tb = sim.p(who), rows = tb.onRows, put = tb.io.put; tb.onRows = () => {}; tb.io.put = () => {};      // nothing in, nothing out
    sim.seats.find((s) => s.id === who).here = 'away'; for (const id in sim.tables) sim.tables[id].onRoom({ me: { id, name: id, role: 'player' }, seats: sim.seats.map((s) => ({ id: s.id, name: s.id, here: id === who ? (s.id === who ? 'here' : 'away') : s.here })), people: [] });
    sim.bots.next = true; sim.go(); const run = Object.keys(sim.tables).find((id) => id !== who);
    for (let i = 0; i < 180; i++) sim.step(100);
    tb.onRows = rows; tb.io.put = put; tb.seenV = {}; sim.seats.find((s) => s.id === who).here = 'here'; sim.pushRoom(); for (const id in sim.tables) sim.tables[id].onRoom({ me: { id, name: id, role: 'player' }, seats: sim.seats.map((s) => ({ id: s.id, name: s.id, here: 'here' })), people: [] });
    sim.step(12000);
    const moved = sim.board(run).sn;
    ok(moved >= 1 && all(sim, (b) => b.turn && b.sn === sim.board(run).sn) && Object.keys(sim.tables).every((id) => !sim.bot(id).warn || sim.bot(id).warn.k === 'vote'), 'a player ' + (who === 'a' ? 'who keeps score ' : '') + 'cut off for 18 s from the ' + (when === 'seat' ? 'deal' : 'question') + ' on, whose page went on alone, comes back without a false alarm on any copy', [moved, Object.keys(sim.tables).map((id) => [id, sim.board(id).phase, sim.board(id).sn, sim.bot(id).warn])]);
  }
  // My value left out of the deal: said when the one scorekeeper did it; not when a device that slept takes over with a deal of its own.
  for (const other of [false, true]) {
    const g = pure(['a', 'b', 'c']), copy = (o) => JSON.parse(JSON.stringify(o)); let shown = null, writer = 'a';
    const k = new FC.Keeper({ clk: () => g.now, recent: () => [], view: () => ({ board: shown, me: 'c', scorekeeper: writer, players: g.seats, seated: true }), send: () => {} });
    const see = (b, ms) => { shown = copy(b); for (let i = 0; i < ms; i += 500) { g.now += 500; k.step(); } };
    see(g.b, 500); g.send('a', { t: 'start' }); const seat = copy(g.b); seat.turn.seeds = {}; see(seat, 7000);
    const mine = k.seeded['1.1' + g.b.turn.c[0]].r, dealt = (seeds) => { const b = copy(g.b); b.turn.seeds = seeds; b.turn.pub = S.publicValue(seeds); b.phase = 'think'; b.turn.voters = ['b', 'c']; b.turn.qi = 1; return b; };
    if (other) { see(dealt({ c: mine }), 1000); writer = 'b'; }
    see(dealt({ b: 'value-of-b-0123456789' }), 1000);
    ok(other ? !k.warn : k.warn && k.warn.k === 'left', other ? 'a device that wakes up, takes over and deals again without my value is no reason for a warning' : 'a deal without the value I sent in time is said to me', k.warn);
  }
  // a new game out of the middle of a running one does not wipe a warning
  {
    const g = pure(['a', 'b', 'c']); g.send('a', { t: 'start' }); g.toReveal();
    g.b.turn.bits[0] = 1 - g.b.turn.bits[0]; g.flush();
    const w1 = g.keeper('b').warn; g.b.gid = 2; g.b.seatNo = 1; g.b.turn = Object.assign(g.b.turn, { key: '2.1', c: null, seeds: {}, pub: null, q: 0, bits: [], res: null, rv: null }); g.b.phase = 'seat'; g.keeper('b').step();
    ok(w1 && w1.k === 'swap' && g.keeper('b').warn === w1, 'a new game that begins before the old one ended does not clear a warning', [w1, g.keeper('b').warn]);
  }
}
{
  // honest games with a late joiner, leavers, restarts and changes of scorekeeper at any moment: no copy raises a swap
  const bad = []; let games = 0, changes = 0;
  const N = +process.env.GAMES || 20;
  for (let n = 0; n < N; n++) {
    let r = 7919 * (n + 1); const rnd = () => ((r = (r * 48271) % 2147483647) / 2147483647);
    const sim = room(['a', 'b', 'c', 'd', 'e'], { rand: rnd, lag: [100, 300, 900][n % 3] }); sim.step(3200);
    sim.bots.vote = { b: 'wrong', c: rnd() < 0.5 ? 'none' : 'right' };
    sim.p('b').send({ t: 'start' });
    const seen = () => { for (const id in sim.tables) { const w = sim.botOf[id] && sim.botOf[id].warn; if (w && w.k !== 'vote') bad.push([n, id, w]); } };
    for (let k = 0; k < 4; k++) {
      sim.until(() => sim.phase() === ['seat', 'answer', 'vote', 'open'][Math.floor(rnd() * 4)], 60); sim.step(100 + Math.floor(rnd() * 900)); seen();
      const ids = Object.keys(sim.tables), sk = ids.find((id) => sim.p(id).view().amScorekeeper), who = k % 2 ? ids[Math.floor(rnd() * ids.length)] : sk || ids[0];
      if (who === sk) changes++;
      if (k === 1) sim.join('f'); else if (k === 2) { sim.freeze(who); sim.step(6000 + Math.floor(rnd() * 16000)); sim.thaw(who); } else if (rnd() < 0.5 && ids.length > 3) sim.leave(who); else sim.reload(who);
      sim.step(1500 + Math.floor(rnd() * 3000)); seen();
    }
    sim.step(6000); seen(); games++;
  }
  // A phone that was locked while the cards were dealt wakes up, takes over the score on its old board and finishes the
  // deal with its own random value; then it follows the table the others played on. The board changes, nobody cheated.
  const g = pure(['a', 'b', 'c']), copy = (o) => JSON.parse(JSON.stringify(o)); let now = 1000, shown = null;
  const k = new FC.Keeper({ clk: () => now, view: () => ({ board: shown, me: 'c', scorekeeper: 'a', players: [], seated: true }), send: () => {} });
  const see = (b, ms) => { shown = copy(b); for (let i = 0; i < ms; i += 200) { now += 200; k.step(); } };
  g.send('a', { t: 'start' }); see(g.b, 1000);
  const fork = copy(g.b), old = copy(g.b); delete old.turn.seeds.c;
  now += 21000;
  fork.turn.seeds.c = U.randId(16); fork.turn.pub = S.publicValue(fork.turn.seeds); fork.phase = 'think'; fork.turn.qi = 1; fork.turn.voters = ['b', 'c'];
  see(old, 200); see(fork, 3000); see(Object.assign(copy(fork), { phase: 'vote' }), 2000); see(Object.assign(copy(fork), { phase: 'open' }), 1000);
  g.toReveal();
  ok(g.b.turn.res.ok && g.b.turn.pub !== fork.turn.pub, 'two devices finished one deal with other random values');
  see(g.b, 2000);
  ok(!k.warn, 'a phone that wakes up on its own old board and then follows the table raises no alarm', k.warn);
  // the same without sleep, before voting closed: the table settles on one of the two deals
  let writer = 'c';
  const k2 = new FC.Keeper({ clk: () => now, view: () => ({ board: shown, me: 'b', scorekeeper: writer, players: [], seated: true }), send: () => {} });
  shown = fork; k2.step(); writer = 'a'; shown = Object.assign(copy(g.b), { phase: 'think' }); shown.turn.bits = []; shown.turn.vc = {}; now += 200; k2.step();
  ok(!k2.warn, 'nor does a copy that sees both deals before voting closed', k2.warn);
  ok(!bad.length && games === N && changes >= N, 'honest games with late joiners, leavers, restarts, locked phones and new scorekeepers raise no false alarm', [bad, changes]);
}

{ // "End the game" that arrives just after the seat changed still ends the game; one from the game before does not
  const g = pure(['a', 'b', 'c']);
  g.send('a', { t: 'start' });
  const tap = { t: 'end', gid: g.b.gid, key: g.b.turn.key }, seat = g.b.turn.key;
  while (g.b.turn.key === seat) { g.toReveal(); g.next(); }
  g.send('b', tap);
  ok(g.b.phase === 'over' && g.b.note === 'ended', '"End the game" tapped as the hot seat changes still ends the game', [g.b.phase, g.b.note]);
  g.send('a', { t: 'start' }); g.send('b', tap);
  ok(g.b.phase === 'seat' && g.b.gid === 2, 'an old "End the game" does not touch the next game', [g.b.phase, g.b.gid]);
}

{ // three players, one phone locked for a while: the game goes on, and ends only when that person's seat is given up
  const g = pure(['a', 'b', 'c']), away = (id, on) => { g.seats.find((s) => s.id === id).here = !on; };
  g.send('a', { t: 'start' }); g.toReveal();
  const hot = g.b.turn.hot;
  away(hot, true); g.apply({ t: '@away', id: hot }); g.flush(); g.time();
  ok(g.b.phase === 'seat' && g.b.turn.hot !== hot, 'three players, the hot seat is away: that seat ends and the next one opens', [g.b.phase, g.b.note]);
  g.toReveal();
  ok(g.b.phase === 'reveal' && g.b.turn.res.ok && g.b.turn.voters.length === 1, 'and is played with one voter meanwhile', g.b.turn && g.b.turn.voters);
  away(hot, false); g.apply({ t: '@people' }); g.flush(); g.next(); g.toReveal();
  ok(g.b.turn.voters.includes(hot), 'back again, they vote from the next question', g.b.turn.voters);
  g.leave(hot); g.next(); while (g.b.phase !== 'over' && g.b.seatNo < 3) { g.toReveal(); if (g.b.phase === 'reveal') g.next(); }
  ok(g.b.phase === 'over' && g.b.note === 'few', 'once their seat is given up, two players are left and the game ends', [g.b.phase, g.b.note]);
}

{ // the scorekeeper leaves mid-vote and the next one takes over with the clock already at zero: a vote still on its way counts
  const g = pure(['a', 'b', 'c', 'd']);
  g.send('d', { t: 'start' }); g.leave('a');           // the hot seat is gone: the next seat is b, c and d vote
  g.time(); g.toReveal(); g.next();
  const t = () => g.b.turn, hot = t().hot, vs = t().voters.slice();
  g.sk = hot; g.time(); g.send(hot, { t: 'done', key: t().key, q: t().q });
  g.keeper(vs[0]).vote(0); g.flush();
  const id = g.b.clock.id;
  g.sk = vs[0]; g.apply({ t: '@people' });
  ok(g.b.phase === 'vote' && g.b.clock.id !== id && g.b.clock.ms === FC.MS.grace, 'a new scorekeeper with no time left keeps the vote open a moment', [g.b.phase, g.b.clock]);
  const id2 = g.b.clock.id; g.apply({ t: '@people' });
  ok(g.b.clock.id === id2, 'once, not again and again', g.b.clock);
  g.keeper(vs[1]).vote(1); g.flush();
  ok(g.b.phase === 'reveal' && t().res.none.length === 0, 'so the vote that was on its way is counted', t().res);
  // a vote that never arrives: its voter is told
  g.next(); g.time(); g.send(hot, { t: 'done', key: t().key, q: t().q });
  g.keeper(vs[0]).vote(0); g.flush(); g.keeper(vs[1]).vote(1); g.q.length = 0; g.time();
  ok(t().res.none.includes(vs[1]) && g.keeper(vs[1]).warn && g.keeper(vs[1]).warn.k === 'vote' && !g.keeper(vs[0]).warn, 'a voter whose vote never reached the board is told so', [t().res, g.keeper(vs[1]).warn]);
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
