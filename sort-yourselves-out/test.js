// Sort Yourselves Out, tested under node: the content rules, the pools, the points, and whole games played
// by several simulated copies over a shared store (party-kit's simulator), with players who join late,
// leave, restart and cheat.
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
const SYO = globalThis.SYO, C = SYO.content, S = Party.secrets;
const REAL = { FIRST_MS: SYO.FIRST_MS, STEP_MS: SYO.STEP_MS, SLOW_MS: SYO.SLOW_MS, END_MS: SYO.END_MS, SCORE_MS: SYO.SCORE_MS };
let pass = 0, fail = 0;
function ok(cond, what, detail) {
  if (cond) { pass++; console.log('PASS ' + what); } else { fail++; console.log('FAIL ' + what + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')); }
}
// a random source that gives the same numbers on every run
function seeded(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- content ----
{
  ok(C.items.length >= 120 && C.measures.length >= 4, 'at least 120 items over 4 or more measures', [C.items.length, C.measures.length]);
  ok(C.items.every((it) => /^https:\/\//.test(it.src) && SYO.measure(it.m) && it.name && it.shown), 'every item has a measure, a name, a number to show and a source');
  ok(C.items.every((it) => it.lo <= it.value && it.value <= it.hi), 'every true number lies inside its spread');
  const sources = require('./sources.json');
  ok(C.items.every((it) => sources[it.id] && sources[it.id].url === it.src), 'the sources file names the source of every item');
  ok(new Set(C.items.map((it) => it.id)).size === C.items.length, 'no item is listed twice');
  const cat = C.items.findIndex((x) => x.id === 'm-cat'), fox = C.items.findIndex((x) => x.id === 'm-fox'), whale = C.items.findIndex((x) => x.id === 'm-bluewhale');
  const mass = SYO.measure('mass');
  ok(!SYO.apart(mass, cat, fox) && SYO.apart(mass, cat, whale) && SYO.apart(mass, whale, cat), 'a cat and a fox are too close for one round, a cat and a blue whale are not');
  ok(SYO.cardsEach(3) === 2 && SYO.cardsEach(4) === 2 && SYO.cardsEach(5) === 1 && SYO.cardsEach(8) === 1 && SYO.cardsEach(2) === 3, 'one item each; two each with 3 or 4 players; three each when two are left');
}

// ---------------------------------------------------------------- pools ----
{
  const rand = seeded(7);
  let bad = [], sizes = [], lone = 0, total = 0;
  for (const m of C.measures) for (let n = 5; n <= 8; n++) for (let k = 0; k < 40; k++) {
    const pools = SYO.pools(m.id, n, [], rand);
    if (!pools || pools.length !== n) { bad.push([m.id, n, 'no pools']); continue; }
    const flat = [].concat(...pools);
    if (new Set(flat).size !== flat.length || pools.some((p) => !p.length)) bad.push([m.id, n, 'double or empty']);
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (const x of pools[a]) for (const y of pools[b]) if (!SYO.apart(m, x, y)) bad.push([m.id, n, C.items[x].id, C.items[y].id]);
    pools.forEach((p) => { sizes.push(p.length); total++; if (p.length === 1) lone++; });
  }
  ok(bad.length === 0, 'every measure fills 5 to 8 rungs, and any two items a round can deal are clearly apart', bad.slice(0, 5));
  const avg = sizes.reduce((a, b) => a + b, 0) / sizes.length;
  console.log('     pools: ' + avg.toFixed(2) + ' items on average, ' + (100 * lone / total).toFixed(0) + '% hold one item');
  ok(avg >= 1.5, 'a pool holds more than one item on average, so a slot does not name its item', avg);
  // a round of five or six rungs almost never names a player's thing by its pool
  let lone5 = 0, all5 = 0;
  for (const m of C.measures) for (let k = 0; k < 40; k++) for (const p of SYO.pools(m.id, 6, [], rand)) { all5++; if (p.length === 1) lone5++; }
  ok(lone5 / all5 < 0.02, 'with six rungs fewer than 1 pool in 50 holds a single item', lone5 / all5);
  // the list of things "seen tonight" comes from one player's device and may be made up: it must not single things out
  {
    const alone = (seen) => { let l = 0, a = 0; for (const m of C.measures) for (let k = 0; k < 12; k++) for (const p of SYO.pools(m.id, 8, [], rand, seen())) { a++; if (p.length === 1) l++; } return l / a; };
    const one = () => { const s = []; C.measures.forEach((m) => { const keep = SYO.pools(m.id, 8, [], rand).map((p) => p[0]); SYO.itemsOf(m.id).forEach((i) => { if (!keep.includes(i)) s.push(i); }); }); return s; };
    const some = () => { const s = []; C.measures.forEach((m) => { const x = SYO.itemsOf(m.id).sort(() => rand() - 0.5); s.push(...x.slice(16)); }); return s; };
    const h = alone(() => []), all = alone(() => C.items.map((x, i) => i)), c1 = alone(one), c2 = alone(some);
    ok(h < 0.25 && all < h + 0.08 && c1 < h + 0.08 && c2 < h + 0.12, 'a made-up "seen tonight" list does not leave more single-item pools than an honest start', [h, all, c1, c2].map((x) => x.toFixed(2)));
  }
  // fresh items first
  const used = SYO.itemsOf('year').slice(0, 20);
  let reused = 0;
  for (let k = 0; k < 50; k++) for (const p of SYO.pools('year', 8, used, rand)) for (const x of p) if (used.includes(x)) reused++;
  ok(reused === 0, 'items already shown are not dealt again while the measure has fresh ones');
  const most = SYO.itemsOf('width').slice(0, 12);
  ok(SYO.pools('width', 8, most, rand).length === 8, 'when a measure runs out of fresh items it starts over instead of stopping');
  const seenM = {};
  let usedM = [];
  for (let k = 0; k < 7; k++) { const p = SYO.pickMeasure(usedM, 6, [], rand); seenM[p.m] = 1; usedM.push(p.m); }
  ok(Object.keys(seenM).length === 7, 'seven rounds in a row get seven different measures');
}

// ---------------------------------------------------------------- points ----
{
  const sc = (v) => SYO.score(v);
  const off = (v) => JSON.stringify(sc(v).off);
  ok(sc([1, 2, 3, 4]).pts === 8 && sc([1, 2, 3, 4]).max === 8 && sc([1, 2, 3, 4]).perfect, 'a perfect ladder of four: two points a thing, 8 of 8');
  ok(sc([1, 3, 2, 4]).pts === 6 && !sc([1, 3, 2, 4]).perfect && off([1, 3, 2, 4]) === '[0,-1,1,0]', 'one swap of neighbours: two on their rung, two a rung away, 6 of 8');
  ok(sc([4, 3, 2, 1]).pts === 2 && sc([6, 5, 4, 3, 2, 1]).pts === 2 && sc([5]).pts === 0 && !sc([5]).perfect, 'upside down only the middle two score a point each; one rung is not a ladder');
  ok(off([4, 1, 2, 3]) === '[-3,1,1,1]' && sc([4, 1, 2, 3]).pts === 3, 'the heaviest thing at the bottom gets nothing; the three it pushed up get one each');
  // things far out of place never read as right: a ladder of inventions in no order at all, bottom rung first
  const mess = sc([1608, 1863, 1700, 1960, 1657, 1989, 1810, 1849]);
  ok(mess.pts === 4 && mess.max === 16 && mess.stars === 2 && SYO.rating(mess.pts, mess.max) === 0, 'eight inventions hung without order: 4 of 16, the lowest rating', mess);
  const oak = sc([1, 3, 12, 80, 190, 3266, 65]);
  ok(oak.off[6] === 3 && !oak.perfect, 'an elephant above a very old tree is three rungs too high, not right', oak.off);
  // hanging things blindly does not pay
  {
    const rand = seeded(99), share = (n) => { let p = 0, m = 0; for (let k = 0; k < 4000; k++) { const v = []; for (let i = 0; i < n; i++) v.push(rand()); const q = sc(v); p += q.pts; m += q.max; } return p / m; };
    const f = [5, 6, 7, 8].map(share);
    ok(f[0] < 0.38 && f[3] < 0.25, 'a ladder hung blindly wins 36% of the points with five rungs and 23% with eight', f.map((x) => x.toFixed(3)));
  }
  ok(SYO.rating(50, 50) === 4 && SYO.rating(35, 50) === 3 && SYO.rating(25, 50) === 2 && SYO.rating(18, 50) === 1 && SYO.rating(17, 50) === 0 && SYO.rating(0, 50) === 0, 'the team rating follows the share of the points');
  // the pace: quick at first, slow for the last two; eight rungs and the slide into the true order in under 18 s
  const waits = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => SYO.restMs(k, 8)), total = waits.reduce((a, b) => a + b, 0) + 2000;
  ok(total < 16000 && waits[7] > waits[6] && waits[6] > waits[5] && waits[5] === waits[1], 'eight rungs come up in ' + total / 1000 + ' s, sorting included; the last two are the slowest', waits);
  // best call and worst miss
  const idx = (n) => C.items.findIndex((x) => x.id === n), ids = ['m-bee', 'm-mouse', 'm-cat', 'm-bluewhale'];
  const rd = (o) => ({ m: 'mass', slots: ids.map((n, i) => ({ o: 'p' + i, it: idx(n) })), order: o });
  let c = SYO.calls(rd([0, 1, 2, 3]));
  ok(c.best && !c.worst, 'a perfect ladder has a best call and no miss');
  c = SYO.calls(rd([0, 3, 1, 2]));
  ok(c.best.o === 'p0' && c.best.hi === idx('m-mouse') && c.best.lo === undefined && c.worst.o === 'p3' && c.worst.off === -2, 'best call: on its rung; worst miss: the whale two rungs too low', c);
  ok(JSON.stringify(SYO.trueOrder(rd([0, 3, 1, 2]))) === '[0,1,2,3]', 'the true order names every rung');
}

// ---------------------------------------------------------------- whole games ----
// Every simulated copy runs the same secret steps as the app. A bot says its items at once, sorts its own
// items by the true number (or leaves them), and taps Ready.
const honest = [];      // every table on which nobody cheats: no copy may ever warn there
function table(names, o) {
  o = o || {};
  const sim = Party.sim(SYO.game, names, { side: [], rand: seeded(o.seed || 1), lag: o.lag });
  sim.botOf = {}; sim.warned = {}; if (!o.cheat) honest.push(sim);
  sim.bot = (id) => { const b = sim.botOf[id]; if (b && b.p === sim.p(id)) return b; return (sim.botOf[id] = new SYO.Keeper(sim.p(id))); };
  sim.play = { say: true, sort: true, ready: true, next: true };
  sim.cards = {};     // what each bot held, by round key and player
  sim.step = (ms) => {
    for (let end = sim.t + ms; sim.t < end;) {
      sim.run(100, 100);
      for (const id in sim.tables) {
        if (sim.tables[id].frozen) continue;
        const a = sim.bot(id), v = sim.p(id).view(), b = v.board;
        a.step();
        if (a.warn && !sim.warned[id]) sim.warned[id] = [a.warn, b && b.phase, b && b.round && b.round.key, sim.t];
        if (!b || !b.round) continue;
        const r = b.round, dealt = r.dealt.includes(id);
        const mine = a.cards();
        if (mine && !r.open[id]) sim.cards[r.key + '/' + id] = mine.map((c) => c.it);
        if (b.phase === 'say' && sim.play.say && r.speakers[r.say] === id && r.open[id] && !a['said' + r.key]) { a['said' + r.key] = 1; sim.p(id).send({ t: 'said', key: r.key, i: r.say }); }
        if (b.phase === 'talk' && dealt) {
          let moved = false;
          if (sim.play.sort && !a['wait' + r.key]) {
            // one step of a sort: move one of my items to where it belongs among the others
            const vals = r.order.map((s) => C.items[r.slots[s].it].value), want = r.order.slice().sort((x, y) => C.items[r.slots[x].it].value - C.items[r.slots[y].it].value);
            for (let i = 0; i < r.order.length && !moved; i++) {
              const s = r.order[i];
              if ((r.slots[s].o !== id && sim.tables[r.slots[s].o]) || want.indexOf(s) === i) continue;
              sim.p(id).send({ t: 'move', key: r.key, s, to: want.indexOf(s) }); moved = true; a['wait' + r.key] = sim.t;
            }
            void vals;
          }
          if (a['wait' + r.key] && sim.t - a['wait' + r.key] > 600) a['wait' + r.key] = 0;
          if (sim.play.ready && !moved && !a['wait' + r.key] && !r.ready[id] && (!sim.play.sort || r.order.every((x, i) => i === 0 || C.items[r.slots[r.order[i - 1]].it].value < C.items[r.slots[x].it].value)) && !(a['rdy' + r.key] > sim.t - 800)) { a['rdy' + r.key] = sim.t; sim.p(id).send({ t: 'ready', key: r.key }); }
        }
        if (b.phase === 'score' && sim.play.next && id === Object.keys(sim.tables)[0] && !a['next' + r.key]) { a['next' + r.key] = 1; sim.p(id).send({ t: 'next', key: r.key }); }
      }
    }
  };
  sim.until = (fn, max) => { for (let i = 0; i < (max || 600) && !fn(); i++) sim.step(100); const r = fn(); sim.step(300); return r; };
  sim.b = (id) => sim.board(id || Object.keys(sim.tables)[0]);
  sim.phase = (ph, max) => sim.until(() => { const b = sim.b(); return b && (Array.isArray(ph) ? ph.includes(b.phase) : b.phase === ph); }, max);
  sim.agree = () => { const ids = Object.keys(sim.tables).filter((id) => !sim.tables[id].frozen), j = JSON.stringify(sim.board(ids[0])); return ids.every((id) => JSON.stringify(sim.board(id)) === j); };
  sim.ready = () => sim.until(() => { const b = sim.b(); return b && Object.keys(sim.tables).every((id) => sim.board(id) && sim.board(id).commits[id]); }, 100);
  return sim;
}
// everything any client could read up to now
const wireText = (sim, from) => sim.wire.slice(from || 0).map((w) => w.row.d || '').join('\n');

// --- 4 players, sorted by the true numbers: 5 rounds, perfect every time
ok(SYO.SAY_MS === 8000 && SYO.TALK_MS === 45000 && SYO.ROUNDS === 5 && SYO.MIN === 3, 'the numbers of the game: 8 s to say an item, 45 s of talk, five rounds, three to start');
// the simulated reveals run faster than the real ones (the waits are the same code); the first game keeps the real pace for a round
{
  const sim = table(['a', 'b', 'c', 'd']);
  sim.step(3000);
  ok(sim.b() && sim.b().phase === 'lobby' && sim.agree(), 'four copies set one table');
  sim.ready();
  sim.play.say = false; sim.play.next = false;
  sim.p('a').send({ t: 'start' });
  ok(sim.phase('say', 80), 'Start opens round 1: the deal closes when everyone added a random value');
  let b = sim.b(), r = b.round;
  ok(r.slots.length === 8 && r.dealt.length === 4 && r.each === 2, 'four players get two items each: eight rungs', [r.slots.length, r.each]);
  ok(Object.keys(r.seeds).length === 4 && r.cs === SYO.commitsHash(r.commits), 'the random values name the commitments of this round');
  // privacy: before a player's turn their hidden number is nowhere, and no slot says which item it holds
  const hold = sim.bot('d').commits[r.commits.d];
  ok(hold && !wireText(sim).includes(hold.nonce) && !wireText(sim).includes(hold.salt), 'before their turn a player\'s hidden number is in no shared row');
  ok(r.slots.filter((s) => s.o === 'd').every((s) => s.it == null) && !r.open.d, 'the board does not say which items d holds');
  const dCards = sim.bot('d').cards().map((c) => c.it);
  ok(dCards.length === 2 && dCards.every((it, i) => r.slots.filter((s) => s.o === 'd')[i].pool.includes(it)), 'd\'s own copy knows its two items; each is one of its slot\'s pool');
  ok(sim.bot('c').mine() && sim.bot('c').mine().cards.length === 2, 'state().mine holds only this copy\'s own items');
  // the first speaker's items are on the ladder; the others are not
  sim.until(() => sim.b().round.open.a, 50);
  r = sim.b().round;
  ok(r.speakers[r.say] === 'a' && r.order.length === 2 && r.order.every((s) => r.slots[s].o === 'a'), 'the first speaker\'s items go on the ladder when their turn starts', r.order);
  ok(S.checkCommit(r.commits.a, r.open.a.salt, r.open.a.nonce) && JSON.stringify(SYO.cardsOf(r, 'a', r.open.a.nonce).map((c) => c.it)) === JSON.stringify(r.order.map((s) => r.slots[s].it)), 'anyone can check the shown items against the commitment');
  // out of turn, other people's items, a wrong round
  sim.p('c').send({ t: 'show', key: r.key, salt: sim.bot('c').commits[r.commits.c].salt, nonce: sim.bot('c').commits[r.commits.c].nonce });
  sim.p('b').send({ t: 'move', key: r.key, s: r.order[0], to: 1 });
  sim.step(600);
  r = sim.b().round;
  ok(!r.open.c && r.order.length === 2 && r.order[0] === sim.b('d').round.order[0], 'showing out of turn is ignored');
  const before = JSON.stringify(r.order);
  ok(JSON.stringify(sim.b().round.order) === before && r.slots[r.order[0]].o === 'a', 'nobody can move another player\'s item', r.order);
  const first = r.order[0];
  sim.p('a').send({ t: 'move', key: r.key, s: first, to: 1 }); sim.step(600);
  ok(sim.b('c').round.order[1] === first, 'a player moves their own item, already while the others are still speaking');
  sim.play.say = true;
  ok(sim.phase('talk', 100) && sim.b().round.order.length === 8, 'when all have spoken, eight items are on the ladder and the talk starts');
  ok(sim.b().clock && sim.b().clock.ms === SYO.TALK_MS, 'the talk lasts 45 s', sim.b().clock);
  ok(sim.phase('reveal', 300), 'when everyone taps Ready the reveal starts early');
  r = sim.b().round;
  const vals = r.order.map((s) => C.items[r.slots[s].it].value);
  ok(vals.every((v, i) => i === 0 || vals[i - 1] < v), 'the bots sorted the ladder by moving only their own items', vals);
  ok(sim.b().round.shown === 0, 'the reveal starts with nothing shown');
  sim.until(() => sim.b().round.shown >= 3, 100);
  ok(sim.b().phase === 'reveal' && sim.b().round.shown >= 3 && sim.b().round.shown < 8, 'the true numbers come rung by rung, from the bottom');
  ok(sim.phase('score', 300), 'after the top rung the points are counted');
  SYO.FIRST_MS = 300; SYO.STEP_MS = 300; SYO.SLOW_MS = [300, 300]; SYO.END_MS = 300; SYO.SCORE_MS = 3000;
  b = sim.b();
  ok(b.round.pts === 16 && b.round.perfect === 1 && b.team === 16 && b.max === 16, 'all eight on their rung: a perfect ladder, 16 points', [b.round.pts, b.team, b.max]);
  ok(['a', 'b', 'c', 'd'].every((id) => b.scores[id] === 16) && sim.agree(), 'every player has the team\'s points, on every copy', b.scores);
  ok(Object.keys(sim.botOf).every((id) => !sim.bot(id).warn), 'every copy counted the same points itself');
  const seen = new Set();
  let twice = 0;
  for (let n = 1; n <= 5; n++) {
    sim.until(() => sim.b().phase === 'score' && sim.b().round.no === n, 600);
    const rr = sim.b().round;
    rr.order.forEach((x) => { const it = rr.slots[x].it; if (seen.has(it)) twice++; seen.add(it); });
    if (n === 2) sim.play.sort = false;      // from here on the ladder stays as it fell
    sim.p('b').send({ t: 'next', key: rr.key }); sim.step(300);
  }
  ok(sim.phase('over', 100), 'the game ends after five rounds');
  b = sim.b();
  ok(b.hist.length === 5 && b.max === 80 && b.hist[0].perfect && b.hist[1].perfect && b.team === b.hist.reduce((x, h) => x + h.pts, 0) && b.team >= 32 && b.team <= 80 && b.hist.every((h) => h.pts <= h.of && h.of === 16 && h.n === 8), 'five rounds of eight rungs: 80 points to win; two perfect rounds and three as they fell', [b.hist.map((h) => h.pts), b.team, b.max]);
  ok(['a', 'b', 'c', 'd'].every((id) => b.scores[id] === b.team) && Object.keys(sim.botOf).every((id) => !sim.bot(id).warn), 'at the end every player has the team\'s points and every copy counted the same');
  ok(new Set(b.hist.map((h) => h.m)).size === 5, 'five rounds, five different measures', b.hist.map((h) => h.m));
  ok(twice === 0 && b.used.length === 40, 'no item came up twice in the game', [twice, b.used.length]);
  ok(sim.agree(), 'the final board is the same on every copy');
  // play again: the items of the first game stay out while there are fresh ones
  const usedBefore = b.used.slice();
  sim.ready(); sim.play.ready = false;
  sim.p('c').send({ t: 'start' });
  sim.phase('talk', 300);
  r = sim.b().round;
  const again = r.order.map((s) => r.slots[s].it).filter((it) => usedBefore.includes(it));
  ok(sim.b().gid === 2 && sim.b().team === 0 && again.length === 0, 'Play again starts a new game with fresh items', again);
}

// --- who may start; three players; a start carries the items a device has shown earlier tonight
{
  const sim = table(['a', 'b'], { seed: 3 });
  sim.step(3000); sim.ready();
  sim.p('a').send({ t: 'start' }); sim.step(600);
  ok(sim.b().phase === 'lobby', 'two people cannot start: the game needs three');
  sim.join('c'); sim.step(2500); sim.ready();
  const year = SYO.itemsOf('year'), seen = year.slice(0, 30).concat(SYO.itemsOf('mass').slice(0, 10));
  sim.p('b').send({ t: 'start', seen: seen.concat([-1, 99999, 'x', 1.5]) }); sim.step(400);
  sim.play.next = false;
  ok(sim.phase('score', 400), 'three players play a round');
  let b = sim.b(), r = b.round;
  ok(r.slots.length === 6 && r.each === 2, 'three players get two items each: six rungs');
  ok(b.used.length === 6 && b.seen.length === 40 && r.order.every((s) => !seen.includes(r.slots[s].it)), 'items a device has shown earlier tonight are not dealt again', [b.used.length, b.seen.length]);
}

// --- five players: one item each; the sixth joins late; a ninth and tenth only watch
{
  const sim = table(['a', 'b', 'c', 'd', 'e'], { seed: 5 });
  sim.step(3000); sim.ready();
  sim.play.ready = false; sim.play.next = false; sim.play.sort = false;
  sim.p('a').send({ t: 'start' });
  sim.phase('talk', 300);
  let r = sim.b().round;
  ok(r.slots.length === 5 && r.each === 1 && r.order.length === 5, 'five players get one item each: five rungs');
  sim.join('f'); sim.step(2500);
  let b = sim.b('f');
  ok(b && b.phase === 'talk' && !b.round.dealt.includes('f') && !b.players.includes('f'), 'a late joiner sees the round at once and is not dealt into it');
  ok(sim.bot('f').cards() === null && sim.bot('f').mine() === null, 'the late joiner holds nothing this round');
  sim.p('f').send({ t: 'move', key: r.key, s: r.order[0], to: 2 }); sim.p('f').send({ t: 'ready', key: r.key }); sim.step(600);
  ok(JSON.stringify(sim.b().round.order) === JSON.stringify(r.order) && !sim.b().round.ready.f, 'the late joiner cannot move or vote in the running round');
  sim.play.ready = true;
  sim.phase('score', 300);
  sim.p('a').send({ t: 'next', key: r.key });
  sim.until(() => sim.b().round && sim.b().round.no === 2 && sim.b().phase === 'talk', 600);
  r = sim.b().round;
  ok(r.dealt.includes('f') && r.slots.length === 6 && sim.b().players.includes('f') && sim.b().scores.f === 0, 'the late joiner is dealt in at the next round, starting from zero', r.dealt);
  sim.phase('score', 300);
  b = sim.b();
  ok(b.scores.f === b.round.pts && b.scores.a === b.hist[0].pts + b.round.pts, 'the late joiner scores from their first round on', b.scores);
  ok(Object.keys(sim.botOf).every((id) => !sim.bot(id).warn), 'a copy that joined in the middle agrees with the scores too');
}

// --- more people than a round deals in: the rest watch (the real limit is eight; four here, to keep this test short)
{
  ok(SYO.MAX === 8 && SYO.cardsEach(SYO.MAX) === 1, 'at most eight are dealt in: eight rungs');
  SYO.MAX = 4;
  const sim = table(['a', 'b', 'c', 'd', 'e'], { seed: 6 });
  sim.step(3000); sim.ready();
  sim.play.say = false; sim.play.sort = false;
  sim.p('e').send({ t: 'start' });
  sim.phase('say', 100);
  const r = sim.b().round;
  ok(r.dealt.length === 4 && !r.dealt.includes('e') && r.slots.length === 8, 'with more people than the limit the first ones play the round and the last one watches', r.dealt);
  ok(sim.bot('e').cards() === null && sim.agree(), 'a watcher holds no item');
  SYO.MAX = 8;
}

// --- leavers: before their turn, in the talk; the scorekeeper in every phase
{
  const sim = table(['a', 'b', 'c', 'd', 'e', 'f'], { seed: 11 });
  sim.step(3000); sim.ready();
  sim.play.say = false; sim.play.next = false; sim.play.ready = false; sim.play.sort = false;
  sim.p('b').send({ t: 'start' });
  sim.phase('say', 100);
  ok(SYO.holders(sim.b()).length >= 5 && SYO.holders(sim.b()).includes('f'), 'everyone who has not spoken yet holds something hidden', SYO.holders(sim.b()));
  // e leaves before saying their item: the hidden item is gone, the round goes on
  sim.leave('e'); sim.step(800);
  let r = sim.b().round;
  ok(r.out.e === 'left' && r.slots.filter((s) => s.o === 'e').every((s) => s.x && s.it == null), 'a player who leaves before their turn takes their hidden item along: that rung is removed');
  // the scorekeeper (a) leaves in the middle of the speaking
  const term = sim.p('b').view().term;
  sim.leave('a'); sim.step(600);
  sim.play.say = true;
  ok(sim.phase('talk', 400), 'the scorekeeper left while people were speaking: the next copy carries the round on');
  r = sim.b('b').round;
  ok(sim.p('b').view().scorekeeper === 'b' && sim.p('b').view().term > term && sim.agree(), 'the next seat keeps score in a higher term, and all copies agree');
  ok(r.order.length === 5 || r.order.length === 4, 'the ladder holds the items that were said', r.order.length);
  const aSlot = r.order.find((s) => r.slots[s].o === 'a');
  if (aSlot != null) {
    const at = r.order.indexOf(aSlot), to = at === 0 ? 1 : 0;
    sim.p('c').send({ t: 'move', key: r.key, s: aSlot, to }); sim.step(600);
    ok(sim.b('d').round.order[to] === aSlot, 'an item whose owner has left can be moved by anyone at the ladder');
  } else ok(r.out.a === 'left', 'the scorekeeper left before speaking: their item is gone too');
  // d leaves in the talk: nothing waits for them
  sim.leave('d'); sim.step(500);
  sim.play.ready = true;
  ok(sim.phase('reveal', 200), 'a player leaves during the talk: the reveal starts when everyone still here is ready');
  // the new scorekeeper leaves during the reveal
  sim.leave('b');
  ok(sim.until(() => sim.b('c').phase === 'score', 400), 'the scorekeeper left during the reveal: the last copies still count the points');
  ok(sim.b('c').round.pts >= 0 && sim.b('c').hist.length === 1 && sim.p('c').view().scorekeeper === 'c', 'the round is scored once', sim.b('c').hist);
  // two are left: the game goes on with three items each
  sim.p('f').send({ t: 'next', key: r.key });
  sim.until(() => sim.b('c').round && sim.b('c').round.no === 2 && sim.b('c').phase === 'talk', 600);
  r = sim.b('c').round;
  ok(r.dealt.length === 2 && r.each === 3 && r.slots.length === 6, 'two players left: the game goes on with three items each', [r.dealt, r.each]);
  // one is left: the game ends and says why
  sim.leave('f'); sim.step(1200);
  const last = Object.keys(sim.tables)[0];
  ok(sim.board(last).phase === 'over' && sim.board(last).note === 'few', 'one player left: the game ends with a note instead of hanging', [sim.board(last).phase, sim.board(last).note]);
}

// --- the player whose turn it is leaves, with their things already on the ladder: nobody listens to an empty chair
{
  const sim = table(['a', 'b', 'c', 'd'], { seed: 13 });
  sim.step(3000); sim.ready();
  sim.play.say = false; sim.play.ready = false; sim.play.sort = false; sim.play.next = false;
  sim.p('a').send({ t: 'start' });
  sim.until(() => sim.b().round && sim.b().round.open.a, 100);
  sim.p('a').send({ t: 'said', key: sim.b().round.key, i: 0 });
  sim.until(() => sim.b().round.open.b, 100);
  ok(sim.b().round.speakers[sim.b().round.say] === 'b' && sim.b().round.order.length === 4, 'b speaks, and b\'s two things are on the ladder');
  const t0 = sim.t;
  sim.leave('b');
  ok(sim.until(() => sim.b().round.speakers[sim.b().round.say] === 'c', 100) && sim.t - t0 < 2500, 'b leaves: c\'s turn starts at once, not when b\'s 16 s are over', sim.t - t0);
  ok(sim.b().round.order.filter((s) => sim.b().round.slots[s].o === 'b').length === 2 && !sim.b().round.out.b, 'what b had hung stays on the ladder');
}

// --- away, restart, running out of time, a card that does not check
{
  const sim = table(['a', 'b', 'c', 'd', 'e', 'f'], { seed: 21 });
  sim.step(3000); sim.ready();
  sim.play.say = false; sim.play.next = false;
  sim.p('a').send({ t: 'start' });
  sim.phase('say', 100);
  let r = sim.b().round;
  // f's device restarts before its turn: the new copy cannot know the hidden number and gives the item up
  sim.reload('f'); sim.step(4500);
  r = sim.b().round;
  ok(r.out.f === 'restart' && sim.b().phase === 'say', 'a device that restarts before its turn gives its hidden item up; the round goes on', r.out);
  // e is away (a locked phone): after 15 s the round stops waiting for its hidden item
  sim.freeze('e');
  // b's copy is modified: it shows a hidden number that does not open its commitment
  sim.until(() => sim.b().round.open.a, 100);
  sim.botOf.b.done['show' + r.key] = 1; sim.botOf.c.done['show' + r.key] = 1;
  sim.p('a').send({ t: 'said', key: r.key, i: 0 }); sim.step(500);
  ok(sim.b().round.speakers[sim.b().round.say] === 'b', 'the next speaker is b');
  const fake = S.commit();
  sim.p('b').send({ t: 'show', key: r.key, salt: fake.salt, nonce: fake.nonce }); sim.step(600);
  r = sim.b().round;
  ok(r.out.b === 'bad' && !r.open.b && r.slots.filter((s) => s.o === 'b').every((s) => s.x), 'a shown number that does not open the commitment puts no item on the ladder, and everyone is told who', r.out);
  // c says nothing and its copy shows nothing: the time runs out
  sim.until(() => sim.b().round.out.c || sim.b().phase !== 'say', 200);
  ok(sim.b().round.out.c === 'late', 'a player whose items never arrive is skipped when the 8 s are over', sim.b().round.out);
  sim.play.say = true; sim.play.ready = false;
  sim.phase('talk', 400);
  r = sim.b().round;
  ok(r.out.e === 'away' || r.out.e === 'left', 'a player who is away when their turn comes is skipped', r.out);
  ok(r.order.length === 2 && sim.b().phase === 'talk', 'the round is played with the items that did arrive', r.order.length);
  sim.thaw('e'); sim.step(2000);
  sim.play.ready = true;
  ok(sim.bot('e').cards() === null, 'the player who was away is back and watches the rest of the round');
  sim.phase('score', 400);
  ok(sim.b().round.pts >= 0 && sim.b().max === 4, 'two rungs: four points to win', [sim.b().round.pts, sim.b().max]);
  sim.p('a').send({ t: 'next', key: sim.b().round.key });
  sim.until(() => sim.b().round && sim.b().round.no === 2 && sim.b().phase === 'talk', 600);
  r = sim.b().round;
  ok(r.dealt.length === 6 && r.order.length === 6, 'in the next round everyone is dealt in again, the restarted device too', [r.dealt.length, r.order.length]);
}

// --- too few items for a ladder: the round is void, nobody scores, the game goes on
{
  const sim = table(['a', 'b', 'c', 'd', 'e'], { seed: 31 });
  sim.step(3000); sim.ready();
  sim.play.next = false; sim.play.say = false;
  sim.p('a').send({ t: 'start' });
  sim.phase('say', 100);
  const key = sim.b().round.key;
  ['b', 'c', 'd', 'e'].forEach((id) => { sim.botOf[id].done['show' + key] = 1; });
  sim.play.say = true;
  sim.until(() => sim.b().phase === 'score', 600);
  const b = sim.b();
  ok(b.round.void === 'few' && b.round.pts === 0 && b.team === 0 && b.max === 0 && b.hist[0].void === 1, 'one item is no ladder: the round is void and nobody scores', [b.round.void, b.team]);
  ok(Object.keys(sim.botOf).every((id) => !sim.bot(id).warn), 'a void round is no reason for a warning');
  sim.play.next = true;
  ok(sim.until(() => sim.b().round && sim.b().round.no === 2, 300), 'the next round opens');
}

// --- what a draw is made from stays as it was: a scorekeeper that swaps a commitment, a random value or a pool afterwards
{
  const sim = table(['a', 'b', 'c', 'd'], { seed: 43 });
  sim.step(3000); sim.ready();
  sim.play.say = false; sim.play.next = false; sim.play.sort = false;
  sim.p('a').send({ t: 'start' });
  for (let i = 0; i < 200 && !sim.b('b').round; i++) sim.step(100);
  const deal = sim.p('b').view(), clone = (x) => JSON.parse(JSON.stringify(x));
  sim.phase('say', 100); sim.until(() => sim.b().round.open.a, 100);
  const say = sim.p('b').view();
  // one honest copy that saw the first board, then the second
  const watch = (first, second, change) => {
    let v = clone(first); const k = new SYO.Keeper({ view: () => v, send: () => {} }); k.step();
    v = clone(second); if (change) change(v.board.round, v); k.step(); return k.warn;
  };
  ok(deal.board.phase === 'deal' && say.board.phase === 'say' && !watch(deal, say) && !watch(say, say), 'an honest round, seen from the deal or from the middle, raises no warning');
  const other = S.commit();
  const swap = (r) => { r.commits.a = other.c; r.cs = SYO.commitsHash(r.commits); r.open.a = { salt: other.salt, nonce: other.nonce }; SYO.cardsOf(r, 'a', other.nonce).forEach((c) => { r.slots[c.s].it = c.it; }); };
  const swapped = clone(say); swap(swapped.board.round);
  ok(S.checkCommit(swapped.board.round.commits.a, other.salt, other.nonce) && !watch(swapped, swapped), 'a swapped commitment fits its own opening: whoever joins later cannot see it');
  ok(watch(deal, say, swap) === 'card', 'a scorekeeper that swaps its own commitment after the others added their values is noticed by a copy that saw the deal');
  ok(watch(say, say, (r) => { r.commits.d = other.c; }) === 'card' && watch(say, say, (r) => { delete r.commits.d; }) === 'card' && watch(say, say, (r) => { r.commits.x = other.c; }) === 'card', 'a commitment that changes, disappears or appears later is noticed');
  ok(watch(say, say, (r) => { r.seeds.c = 'another value 123456'; }) === 'card' && watch(say, say, (r) => { delete r.seeds.c; }) === 'card' && watch(say, say, (r) => { r.seeds.x = 'one value too many 1'; }) === 'card', 'so is a random value that changes, disappears or comes too late');
  ok(watch(say, say, (r) => { r.slots[0].pool = r.slots[0].pool.concat(r.slots[1].pool); }) === 'card', 'so is a pool that changes');
  ok(!watch(say, deal, (r, v) => { delete r.seeds.c; v.scorekeeper = 'b'; }), 'a new scorekeeper may carry on from a copy that is a step behind');
  // the whole table: the scorekeeper's own copy rewrites its commitment, and every other copy says so
  const all = ['b', 'c', 'd'].map((id) => { let v = clone(deal); const k = new SYO.Keeper({ view: () => Object.assign(v, { me: id }), send: () => {} }); k.step(); v = clone(swapped); k.step(); return k.warn; });
  ok(all.every((w) => w === 'card'), 'every honest copy warns about the swap', all);
  // an honest game with a late joiner, a leaver and a scorekeeper who goes while people speak
  sim.join('e'); sim.step(2500); sim.leave('d'); sim.step(600); sim.leave('a'); sim.step(600);
  sim.play.say = true; sim.play.next = true;
  ok(sim.until(() => sim.b('b').round && sim.b('b').round.no === 3 && sim.b('b').phase === 'talk', 1500) && ['b', 'c', 'e'].every((id) => !sim.bot(id).warn), 'a late joiner, a leaver and a new scorekeeper in an honest game raise no warning', ['b', 'c', 'e'].map((id) => sim.bot(id).warn));
}

// --- a modified scorekeeper: wrong points and a wrong item are noticed by every other copy
{
  const sim = table(['a', 'b', 'c'], { seed: 41 });
  sim.step(3000); sim.ready();
  sim.play.next = false;
  sim.p('a').send({ t: 'start' });
  sim.phase('score', 500);
  const real = sim.p('b').view();
  const forged = (change) => { const v = JSON.parse(JSON.stringify(real)); change(v.board); return { view: () => v, send: () => {} }; };
  const fresh = () => { const k = new SYO.Keeper({ view: () => JSON.parse(JSON.stringify(Object.assign({}, real, { board: Object.assign({}, real.board, SYO.zero(), { phase: 'reveal' }) }))), send: () => {} }); k.commits = sim.bot('b').commits; k.step(); return k; };
  let k = fresh(); k.p = forged(() => {}); k.step();
  ok(!k.warn, 'an honest board raises no warning');
  k = fresh(); k.p = forged((b) => { b.scores.a += 500; }); k.step();
  ok(k.warn === 'score', 'a scorekeeper that adds points for itself is noticed by another copy\'s own count');
  k = fresh(); k.p = forged((b) => { b.round.pts += 2; b.scores.a += 2; b.scores.b += 2; b.scores.c += 2; }); k.step();
  ok(k.warn === 'score', 'a round scored higher than the ladder allows is noticed');
  k = new SYO.Keeper(forged((b) => { const s = b.round.slots.find((x) => x.o === 'a' && x.pool.length > 1) || b.round.slots.find((x) => x.o === 'a'); s.it = s.pool.find((i) => i !== s.it); }));
  k.step();
  ok(k.warn === 'card' || real.board.round.slots.filter((x) => x.o === 'a').every((x) => x.pool.length === 1), 'an item on the ladder that does not follow from its owner\'s commitment is noticed');
}

// --- a modified scorekeeper (a) at a whole table: what it writes is changed on the way out, everyone else is honest
{
  const attack = (name, want, o, change, during) => {
    const sim = table(['a', 'b', 'c'], { seed: 61, cheat: 1 });
    sim.step(3000); sim.ready();
    sim.play.sort = false; sim.play.next = !!o.whole; sim.play.say = o.say !== false; sim.play.ready = o.ready !== false;
    const tb = sim.p('a'), write = tb.write, st = {};
    tb.write = function (col, id, d, fast) { if (id === 'board') { const e = JSON.parse(d); change(e.g, sim, st); d = JSON.stringify(e); } return write.call(this, col, id, d, fast); };
    sim.p('b').send({ t: 'start' });
    if (o.whole) SYO.ROUNDS = 2;
    if (during) during(sim, st, tb);
    sim.until(() => ['b', 'c'].every((id) => sim.board(id).phase === (o.whole ? 'over' : 'score')), o.whole ? 3000 : 700); sim.step(1000);
    const w = ['b', 'c'].map((id) => sim.warned[id] ? sim.warned[id][0] : null);
    SYO.ROUNDS = 5;
    ok(want ? w.every((x) => want.includes(x)) : w.every((x) => !x), name, [w, sim.board('b').phase]);
  };
  const recount = (g) => { const r = g.round, c = SYO.count(r), d = c.pts - r.pts; r.pts = c.pts; r.off = c.off; if (c.perfect) r.perfect = 1; g.team += d; for (const id in g.scores) if (r.dealt.includes(id)) g.scores[id] += d; const tot = SYO.zero(); SYO.addRound(tot, r); g.hist[g.hist.length - 1] = tot.hist[0]; g.spot = tot.spot; g.hung = tot.hung; };
  attack('control: a scorekeeper that writes what the rules say raises no warning', null, {}, () => {});
  // the scorekeeper exchanges its own commitment once all values are in, and hides the exchange behind other boards
  const swap = (hide) => (g, sim, st) => {
    const r = g.round;
    if (!r || g.phase === 'deal' || (!st.on && g.phase !== 'say')) return;
    if (!st.on) st.on = sim.t;
    if (hide && sim.t - st.on < 500) { hide(g, r); return; }
    if (!st.alt) for (let i = 0; i < 3000 && !st.alt; i++) { const c = S.commit(); if (JSON.stringify(SYO.cardsOf(r, 'a', c.nonce)) !== JSON.stringify(SYO.cardsOf(r, 'a', sim.bot('a').commits[r.commits.a].nonce))) st.alt = c; }
    r.commits.a = st.alt.c; r.cs = SYO.commitsHash(r.commits);
    if (r.open.a) { r.open.a = { salt: st.alt.salt, nonce: st.alt.nonce }; SYO.cardsOf(r, 'a', st.alt.nonce).forEach((x) => { r.slots[x.s].it = x.it; }); }
    if (g.phase === 'score' && !r.void) recount(g);
  };
  const wait = (sim, st, tb) => { sim.until(() => st.on, 200); sim.step(600); tb.restate = true; sim.step(600); sim.play.say = sim.play.ready = true; };
  const o = { say: false, ready: false };
  attack('its own commitment exchanged after the values are in: every honest copy warns', ['card'], o, swap(null), wait);
  attack('the same, behind boards that show no round', ['board'], o, swap((g) => { g.round = null; g.phase = 'lobby'; }), wait);
  attack('the same, behind boards with another round key', ['board'], o, swap((g, r) => { r.key += 'x'; r.open = {}; r.order = []; r.slots.forEach((s) => { delete s.it; }); }), wait);
  attack('the same, behind boards of a later round', ['board', 'score', 'card'], o, swap((g, r) => { r.no++; g.no++; r.key = g.gid + '.' + r.no; }), wait);
  attack('the same, behind boards of another game', ['board', 'score', 'card'], o, swap((g, r) => { g.gid++; r.key = g.gid + '.' + r.no; }), wait);
  // the ladder and the things on it, rewritten when nobody can move them any more
  const v = (r) => (s) => C.items[r.slots[s].it].value;
  attack('the ladder put in the true order as the reveal starts: every honest copy warns', ['board'], {}, (g) => { const r = g.round; if (!r || (g.phase !== 'reveal' && g.phase !== 'score')) return; r.order.sort((x, y) => v(r)(x) - v(r)(y)); if (g.phase === 'score') recount(g); });
  attack('the same in the middle of the reveal', ['board'], {}, (g) => { const r = g.round; if (!r || !(g.phase === 'reveal' && r.shown > 2 || g.phase === 'score')) return; r.order.sort((x, y) => v(r)(x) - v(r)(y)); if (g.phase === 'score') recount(g); });
  attack('other people\'s things moved during the talk, with nobody asking', ['board'], {}, (g) => { const r = g.round; if (!r || r.order.length < 6) return; r.order.sort((x, y) => v(r)(x) - v(r)(y)); if (g.phase === 'score') recount(g); });
  attack('the things themselves exchanged after they were checked', ['card'], {}, (g) => { const r = g.round; if (!r || (g.phase !== 'reveal' && g.phase !== 'score')) return; const its = r.order.map((s) => r.slots[s].it).sort((x, y) => C.items[x].value - C.items[y].value); r.order.forEach((s, i) => { r.slots[s].it = its[i]; }); if (g.phase === 'score') recount(g); });
  // the points
  attack('the team total and the list of rounds written as full marks, to the end of a game', ['score'], { whole: 1 }, (g) => { if (g.hist.length) { g.team = g.max; g.hist.forEach((h) => { h.pts = h.of; h.perfect = 1; h.stars = h.n; }); } });
  attack('only the highest possible total made smaller', ['score'], {}, (g) => { if (g.hist.length) g.max = g.team; });
  attack('points added under a first counted board that says "reveal"', ['score', 'board'], {}, (g, sim, st) => { if (!g.hist.length) return; for (const id in g.scores) g.scores[id] += 50; g.team += 50; if (!st.n) { st.n = 1; g.phase = 'reveal'; } });
  attack('a finished ladder called void', ['score'], {}, (g) => { const r = g.round; if (g.phase === 'score') { r.void = 'few'; r.pts = 0; r.off = []; g.team = g.max = 0; for (const id in g.scores) g.scores[id] = 0; g.hist = [{ m: r.m, pts: 0, of: 0, void: 1 }]; } });
}

// --- a modified scorekeeper (a) that keeps a false draw on its own live board: what my copy sent must be what the board shows
{
  // wrap(b, ev, ctx, reduce, st, sim): the scorekeeper's reduce. Everyone else plays by the rules.
  const attack = (name, o, wrap, check) => {
    const sim = table(['a', 'b', 'c', 'd'], { seed: o.seed || 81, cheat: 1 }), st = {}, red = SYO.game.reduce;
    sim.p('a').game = Object.assign({}, SYO.game, { reduce: (b, ev, ctx) => wrap(b, ev, ctx, (x, e, c) => { st.was = [x.round && x.round.key, x.phase]; return red(x, e, c); }, st, sim) });
    sim.step(3000);
    if (o.before) o.before(sim, st); else sim.ready();
    sim.play.sort = false; sim.play.next = !!o.rounds;
    sim.p('c').send({ t: 'start' });
    sim.until(() => { const b = sim.board('b'); return b.phase === 'over' || (b.phase === 'score' && b.round.no >= (o.rounds || 1)); }, 900); sim.step(500);
    const w = {}; ['b', 'c', 'd'].forEach((id) => { w[id] = sim.warned[id] ? sim.warned[id][0] : null; });
    const sent = (id, t) => sim.wire.some((x) => x.by === id && x.row.id === 'in:' + id && JSON.parse(x.row.d).list.some((i) => i.e.t === t && i.e.key === (st.key || sim.board('b').round.key)));
    const res = check(sim, w, st, sent);
    ok(res, name, [w, sim.board('b').phase, st.note]);
  };
  const opened = (st, g) => g.round && st.was[0] !== g.round.key;      // this very step opened a round
  const shows = (g, id, c, ctx, red) => (g.phase === 'say' && g.round.speakers[g.round.say] === id && !g.round.open[id] ? red(g, { t: 'show', from: id, key: g.round.key, salt: c.salt, nonce: c.nonce }, ctx) : g);
  attack('another player\'s commitment exchanged when the round opens, their protest ignored: that player\'s copy warns and sends nothing more for this draw', {}, (b, ev, ctx, red, st) => {
    if (ev.from === 'b' && (ev.t === 'forfeit' || ev.t === 'seed')) return b;
    const g = red(b, ev, ctx), r = g.round;
    if (opened(st, g)) { st.c = S.commit(); r.commits.b = st.c.c; r.cs = SYO.commitsHash(r.commits); r.seeds.b = 'made up by the scorekeeper'; }
    return r ? shows(g, 'b', st.c, ctx, red) : g;
  }, (sim, w, st, sent) => w.b === 'card' && !sent('b', 'seed') && !sent('b', 'show') && sim.bot('b').cards() === null);
  attack('the same, prepared on the first screen: the player\'s commitments never reach the board', { before: (sim) => sim.step(2000) }, (b, ev, ctx, red, st) => {
    if (ev.from === 'b' && ev.t !== 'said') { if (ev.t === 'commit' && !b.round) { st.c = st.c || S.commit(); b.commits.b = st.c.c; } return b; }
    const g = red(b, ev, ctx);
    if (g.round && g.phase === 'deal') g.round.seeds.b = 'made up by the scorekeeper';
    return g.round ? shows(g, 'b', st.c, ctx, red) : g;
  }, (sim, w) => w.b === 'card');
  attack('another player\'s random value replaced: that player\'s copy warns and does not open its things', {}, (b, ev, ctx, red) => {
    const g = red(b, ev, ctx);
    if (ev.t === 'seed' && ev.from === 'c' && g.round && g.round.seeds.c) g.round.seeds.c = 'chosen by the scorekeeper';
    return g;
  }, (sim, w, st, sent) => w.c === 'card' && !sent('c', 'show'));
  attack('a random value under a name that was not dealt in: every honest copy warns and none opens its things', {}, (b, ev, ctx, red, st) => {
    const g = red(b, ev, ctx);
    if (st.was[1] === 'deal' && g.phase === 'say') g.round.seeds.nobody = 'chosen by the scorekeeper';
    return g;
  }, (sim, w, st, sent) => ['b', 'c', 'd'].every((id) => w[id] === 'card' && !sent(id, 'show')));
  attack('a value under such a name already while the values come in', { seed: 82 }, (b, ev, ctx, red, st) => {
    const g = red(b, ev, ctx);
    if (opened(st, g)) g.round.seeds.nobody = 'chosen by the scorekeeper';
    return g;
  }, (sim, w, st, sent) => ['b', 'c', 'd'].every((id) => w[id] === 'card' && !sent(id, 'seed') && !sent(id, 'show')));
  attack('a player\'s old commitment, opened a round ago, put back in the next round: that player\'s copy warns', { rounds: 2 }, (b, ev, ctx, red, st) => {
    const g = red(b, ev, ctx), r = g.round;
    if (opened(st, g)) { if (r.no === 1) st.c = r.commits.b; else { r.commits.b = st.c; r.cs = SYO.commitsHash(r.commits); } }
    return g;
  }, (sim, w) => w.b === 'card');
  attack('a player\'s device restarts and the scorekeeper plays on with a commitment of its own under that name: the device warns', {
    before: (sim, st) => { sim.ready(); sim.reload('b'); st.on = 1; sim.step(14000); }
  }, (b, ev, ctx, red, st) => {
    if (st.on && ev.from === 'b' && ev.t !== 'said') { if (ev.t === 'commit' && !b.round) { st.c = st.c || S.commit(); b.commits.b = st.c.c; } return b; }
    const g = red(b, ev, ctx);
    return g.round && st.c ? shows(g, 'b', st.c, ctx, red) : g;
  }, (sim, w) => w.b === 'card');
}

// --- an ordinary player cannot make everyone's screen accuse the scorekeeper by sending a commitment again
{
  const sim = table(['a', 'b', 'c', 'd'], { seed: 84 });
  sim.step(3000); sim.ready();
  sim.play.sort = false; sim.play.next = false;
  sim.p('b').send({ t: 'start' });
  sim.phase('talk', 300);
  const old = sim.b().round.commits, ds = sim.b().commits.d;
  sim.p('d').send({ t: 'commit', c: old.d }); sim.p('d').send({ t: 'commit', c: old.b }); sim.step(300);
  sim.p('d').send({ t: 'commit', c: sim.b().commits.b }); sim.step(300);
  ok(sim.b().commits.d === ds && ds, 'a commitment that was used before, or that another player holds, is not taken; the player keeps the one they had');
  sim.phase('score', 700); sim.p('b').send({ t: 'next', key: sim.b().round.key });
  ok(sim.until(() => sim.b().round.no === 2 && sim.b().phase === 'score', 900) && sim.b().round.dealt.includes('d') && !Object.keys(sim.warned).length, 'the next round is dealt and played, and no copy warns', sim.warned);
}

// --- honest restarts at awkward moments: right before Start, in the deal, with things on the ladder
{
  let bad = [], n = 0;
  for (const wait of [100, 400, 900, 2000]) for (const when of ['lobby', 'deal', 'talk']) {
    const sim = table(['a', 'b', 'c', 'd'], { seed: 90 + n++ });
    sim.step(3000); sim.ready();
    sim.play.sort = false; sim.play.next = false;
    if (when === 'lobby') { sim.reload('c'); sim.step(wait); }
    sim.p('b').send({ t: 'start' });
    if (when === 'deal') { sim.step(wait); sim.reload('c'); }
    if (when === 'talk') { sim.phase('talk', 300); sim.reload('c'); sim.step(wait); }
    sim.until(() => sim.b().phase === 'score', 900);
    sim.play.next = true;
    if (!sim.until(() => sim.b().round && sim.b().round.no === 3 && sim.b().phase === 'talk', 1500) || !sim.b().round.open.c || Object.keys(sim.warned).length) bad.push([when, wait, sim.warned, sim.b().phase, sim.b().no, sim.b().note, sim.b().round && sim.b().round.out]);
  }
  ok(!bad.length, 'a device that restarts before Start, in the deal or in the talk: no copy warns, and it plays on soon', bad);
}

// --- the room loses a player's seat for a moment: the buttons stay, and what they tap counts when the seat is back
{
  const sim = table(['a', 'b', 'c', 'd'], { seed: 86 });
  sim.step(3000); sim.ready();
  sim.play.sort = false; sim.play.ready = false; sim.play.next = false;
  sim.p('b').send({ t: 'start' });
  sim.phase('talk', 300);
  const sits = (id) => sim.bot(id).sits(sim.p(id).view());
  const drop = (id) => { sim.seats = sim.seats.filter((s) => s.id !== id); sim.pushRoom(); }, back = (id) => { sim.seats.push({ id, here: 'here' }); sim.pushRoom(); };
  sim.step(300); drop('c'); sim.step(1000);
  ok(!sim.p('c').view().seated && sits('c'), 'a player whose seat is gone for a second keeps the buttons');
  sim.p('c').send({ t: 'ready', key: sim.b().round.key }); sim.step(2000);
  ok(!sim.b().round.ready.c && sits('c'), 'a tap in that gap waits');
  back('c'); sim.step(1000);
  ok(sim.b().round.ready.c && sim.agree(), 'it counts when the seat is back');
  drop('c'); sim.step(7000);
  ok(!sits('c'), 'after about 6 s without a seat the buttons go');
  sim.watch('d'); sim.step(300);
  ok(!sits('d'), 'after "Watch instead" they go at once');
}

// --- a slow store, and a scorekeeper whose phone sleeps for 20 s in the middle of a round
{
  const sim = table(['a', 'b', 'c', 'd'], { seed: 51, lag: 400 });
  sim.step(4000); sim.ready();
  sim.play.sort = false; sim.play.ready = false; sim.play.next = false;
  sim.p('d').send({ t: 'start' });
  sim.until(() => sim.b('b').phase === 'talk', 300);
  sim.freeze('a'); sim.step(20000);
  ok(sim.p('b').view().scorekeeper === 'b' && sim.b('b').phase === 'talk', 'the scorekeeper\'s phone sleeps: after 8 s the next seat keeps score, and the talk clock keeps running');
  sim.thaw('a'); sim.step(3000);
  ok(sim.p('a').view().scorekeeper === 'b' && sim.b('a').phase === 'talk', 'the sleeper wakes up, sees the higher term and just plays on');
  sim.play.ready = true;
  sim.until(() => sim.b('b').phase === 'score', 600); sim.step(1200);
  ok(sim.b('b').phase === 'score' && sim.agree(), 'the round runs to its points, the same on every copy', ['a', 'b', 'c', 'd'].map((id) => sim.b(id).phase));
  sim.p('a').send({ t: 'next', key: sim.b('b').round.key });
  ok(sim.until(() => sim.b('c').round && sim.b('c').round.no === 2 && sim.b('c').phase === 'talk', 300), 'and the next round is dealt, the former scorekeeper included');
  sim.p('a').send({ t: 'end' }); sim.step(1500);
  ok(sim.b('c').phase === 'over' && sim.b('c').note === 'ended', 'any player can end the game early: the final score comes up');
  ok(sim.b('c').by === 'a', 'the board says who ended it');
  sim.p('a').send({ t: 'lobby' }); sim.step(1500);
  ok(sim.b('c').phase === 'lobby', 'from the final score anyone can go back to the first screen');
}

// --- many moves at once over a slow store, a scorekeeper who leaves in the talk: every change on the ladder is explained
{
  const sim = table(['a', 'b', 'c', 'd'], { seed: 71, lag: 700 }), rand = seeded(72);
  sim.step(6000); sim.ready();
  sim.play.sort = false; sim.play.ready = false; sim.play.next = false;
  sim.p('c').send({ t: 'start' });
  for (let k = 0; k < 50; k++) {
    sim.step(300);
    const b = sim.b('b'), r = b.round;
    if (!r || (b.phase !== 'say' && b.phase !== 'talk')) continue;
    for (const id of ['b', 'c', 'd']) { const own = r.order.filter((s) => r.slots[s].o === id || !sim.tables[r.slots[s].o]); if (own.length && rand() < 0.5) sim.p(id).send({ t: 'move', key: r.key, s: own[Math.floor(rand() * own.length)], to: Math.floor(rand() * r.order.length) }); }
    if (k === 32) sim.leave('a');
  }
  sim.play.ready = true;
  ok(sim.until(() => sim.b('b').phase === 'score', 900) && Object.keys(sim.b('b').moves).length >= 3 && !Object.keys(sim.warned).length, 'players who move things all the time over a slow store, and a scorekeeper who leaves: no copy warns', [sim.b('b').moves, sim.warned]);
}
ok(honest.every((s) => !Object.keys(s.warned).length), 'on none of the ' + honest.length + ' tables where nobody cheats did any copy ever warn', honest.map((s) => s.warned).filter((w) => Object.keys(w).length));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
