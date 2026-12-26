// Spot the Change rules, tested under node: the ideas, the points, and whole games played by several
// simulated copies over a shared store (party-kit's simulator), with players who leave and who cheat.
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
const SC = globalThis.SpotChange, S = Party.secrets;
let pass = 0, fail = 0;
function ok(cond, what, detail) {
  if (cond) { pass++; console.log('PASS ' + what); } else { fail++; console.log('FAIL ' + what + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')); }
}
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- content and ideas ----
{
  ok(SC.ZONES.length === 5 && SC.ZONES.every((z) => /^zone-[a-z]+$/.test(z.id) && z.name), 'five zones, each known by a long token', SC.ZONES);
  ok(SC.IDEAS.length >= 60 && SC.IDEAS.every((x) => SC.isZone(x.zone) && x.t && x.id), 'every idea belongs to a zone', SC.IDEAS.length);
  ok(new Set(SC.IDEAS.map((x) => x.id)).size === SC.IDEAS.length, 'idea ids are unique');
  const r = rng(7); let bad = 0, used = [], repeats = 0, turns = 0;
  for (let i = 0; i < 400; i++) {
    const three = SC.pickIdeas(r, []);
    if (three.length !== 3 || new Set(three.map((x) => x.zone)).size !== 3 || three.filter((x) => x.prop).length > 1) bad++;
  }
  ok(bad === 0, 'three ideas: three different zones, at most one that needs a thing you may not have');
  while (SC.IDEAS.length - used.length >= 9) {
    const three = SC.pickIdeas(r, used); turns++;
    three.forEach((x) => { if (used.indexOf(x.id) >= 0) repeats++; used.push(x.id); });
  }
  ok(repeats === 0 && turns >= 15, 'no idea is shown twice in a night while enough are left (' + turns + ' turns)', [repeats, turns]);
  ok(SC.join(['zone-top', 'zone-hair']) === 'zone-hair+zone-top' && SC.split('zone-hair+zone-top').length === 2, 'two zones travel as one text, always in the same order');
  ok(['', 'zone-hair+zone-hair', 'zone-top+zone-hair', 'zone-hair+zone-top+zone-face', 'zone-hair+x', null].every((x) => SC.split(x).length === 0), 'any other text is no set of zones');
  ok(SC.pickIdeas(r, SC.IDEAS.map((x) => x.id)).length === 3, 'when every idea was shown, they start again');
}

// ---------------------------------------------------------------- the points ----
{
  // got / miss: per player; fin: who found everything, in order
  const t = (o) => Object.assign({ changer: 'a', ok: true, gone: '', n: 2, got: {}, miss: {}, fin: [], see: {}, cnt: ['b', 'c', 'd'] }, o);
  const P = (o) => SC.points(t(o)), is = (o, want) => JSON.stringify(P(o)) === JSON.stringify(want);
  ok(is({ got: { b: 2, c: 2, d: 1 }, fin: ['b', 'c'] }, { b: 3, c: 2, d: 1, a: 1 }), 'both found first 3, both later 2, one of two 1, the Changer 1 for each who did not find both');
  ok(is({ got: { b: 2, c: 2 }, miss: { b: 1 }, fin: ['b', 'c'] }, { b: 1, c: 3, a: 1 }), 'a wrong tap takes a point back and the first place with it: the first clean hunt is the first');
  ok(is({ got: { b: 1 }, miss: { b: 2, c: 3 } }, { a: 3 }), 'a turn is never worth less than 0');
  ok(is({ n: 1, got: { b: 1, c: 1 }, fin: ['b', 'c'] }, { b: 2, c: 1, a: 1 }), 'only one change: found first 2, later 1');
  ok(is({}, { a: 3 }), 'nobody found anything: the Changer 3 at a table of four');
  ok(P({ got: { b: 2, c: 2, d: 2 }, fin: ['b', 'c', 'd'] }).a === undefined, 'everybody found everything: nothing for the Changer');
  ok(P({ see: { b: 'cant', c: 'cant' } }).a === undefined && P({ see: { b: 'cant', c: 'fair' } }).a === 3, 'a majority of "No" leaves the Changer with nothing; a minority does not');
  ok(is({ got: { b: 1, c: 1 }, miss: { b: 1, c: 2 }, see: { b: 'cant', c: 'cant' } }, { b: 1, c: 1 }) && is({ got: { b: 1 }, miss: { b: 1 }, see: { b: 'cant' } }, { a: 3 }), 'and then wrong taps cost nothing; otherwise they do');
  ok(P({ cnt: ['b', 'c'], see: { b: 'cant' } }).a === 2, 'half is not a majority');
  ok(is({ got: { b: 2 }, fin: ['b'], see: { c: 'cant', d: 'cant' } }, { b: 3 }), 'the finder keeps the points even when the changes are voted unseen');
  ok(Object.keys(P({ ok: false, got: { b: 2 }, fin: ['b'] })).length === 0 && Object.keys(P({ gone: 'left', got: { b: 2 }, fin: ['b'] })).length === 0, 'unopened zones or a Changer who left: nobody scores');
  ok(P({ left: true }).a === undefined, 'a Changer who left after the zones were opened gets nothing');
  ok(SC.lapsFor({ laps: 0 }, 3) === 2 && SC.lapsFor({ laps: 0 }, 4) === 1 && SC.lapsFor({ laps: 1 }, 3) === 1 && SC.lapsFor({ laps: 2 }, 8) === 2, 'turns each: two for three players, one for more, or as chosen');
}

// ---------------------------------------------------------------- looking beats guessing ----
// The rules alone, driven through reduce(): three players, 20 turns, random zones. One taps the zones in a fixed order
// from the moment the hunt opens, as soon as each lock ends, and never looks. One looks and is right.
{
  const Z = SC.ZONES.map((z) => z.id);
  const play = (seed, sure, changes) => {
    const r = rng(seed), P3 = ['blind', 'sure', 'third'].map((id) => ({ id, name: id, here: true }));
    const ctx = { players: P3, here: () => true, seated: () => true, name: (x) => x, msLeft: 20000 };
    let b = SC.reduce(SC.init(), { t: 'start', from: 'third' }, ctx), turns = 0;
    const from = { blind: 0, sure: 0 };
    b.laps = 99;
    while (turns < 20) {
      b.turn.changer = 'third'; b.turn.guessers = ['blind', 'sure'];        // the two are compared on the same 20 turns
      b = SC.reduce(b, { t: '@time' }, ctx); b = SC.reduce(b, { t: '@time' }, ctx);
      const t = b.turn, pool = Z.slice(), pick = [];
      while (pick.length < changes) pick.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
      const zones = SC.join(pick), what = pick.map(() => 'own').join('+'), c = S.commitValue(SC.sealText(zones, what));
      b = SC.reduce(b, { t: 'commit', key: t.key, from: 'third', c: c.c, n: changes }, ctx);
      b = SC.reduce(b, { t: 'done', key: t.key, from: 'third' }, ctx);
      b = SC.reduce(b, { t: '@time' }, ctx);
      const v = (to, n, z, at) => { b = SC.reduce(b, { t: 'v', key: t.key, from: 'third', to, n, r: pick.includes(z) ? 'hit' : 'miss', at }, ctx); };
      let at = 25000, i = 0, looked = false;
      for (const z of Z) {
        if (at <= 0) break;
        if (at < 19000 && !looked) { looked = true; pick.slice(0, sure).forEach((x, k) => v('sure', k + 1, x, 19000)); }
        v('blind', ++i, z, at); at -= pick.includes(z) ? 300 : 5300;
      }
      if (!looked) pick.slice(0, sure).forEach((x, k) => v('sure', k + 1, x, 19000));
      if (b.phase === 'find') b = SC.reduce(b, { t: '@time' }, ctx);
      b = SC.reduce(b, { t: 'reveal', key: t.key, from: 'third', salt: c.salt, zone: zones, what }, ctx);
      b = SC.reduce(b, { t: '@time' }, ctx);
      for (const k in from) from[k] += b.turn.pts[k] | 0;
      turns++;
      b = SC.reduce(b, { t: '@time' }, ctx);
    }
    return from;
  };
  const sum = { blind: 0, one: 0, both: 0, single: 0, singleSure: 0 }; let crowned = 0, worst = 0; const games = 100;
  for (let g = 0; g < games; g++) {
    const x = play(1000 + g, 1, 2), y = play(5000 + g, 2, 2), z = play(9000 + g, 1, 1);
    sum.blind += x.blind; sum.one += x.sure; sum.both += y.sure; sum.single += z.blind; sum.singleSure += z.sure;
    if (x.blind >= x.sure || y.blind >= y.sure || z.blind >= z.sure) crowned++;
    worst = Math.max(worst, x.blind, y.blind, z.blind);
  }
  const per = (n) => +(n / games / 20).toFixed(2);
  const all = { blind: per(sum.blind), 'one sure tap': per(sum.one), 'both seen': per(sum.both), 'blind, one change': per(sum.single), 'sure, one change': per(sum.singleSure) };
  console.log('     points a turn over ' + games + ' games of 20 turns: ' + JSON.stringify(all) + ', best blind game ' + worst + ' points');
  ok(all.blind < 0.65 && all['blind, one change'] < 0.65, 'tapping in a fixed order without looking is worth well under 1 point a turn', all);
  ok(all.blind * 1.5 < all['one sure tap'] && all.blind * 4 < all['both seen'] && all['blind, one change'] * 1.5 < all['sure, one change'], 'one tap that is right is worth more than all the blind ones; seeing both is worth far more', all);
  ok(crowned <= 3, 'a blind tapper does not come out on top of a player who looks (' + crowned + ' of ' + games + ' tables)', [crowned, worst]);
}

// ---------------------------------------------------------------- whole games ----
function room(names, o) {
  const sim = Party.sim(SC.game, names, Object.assign({ side: ['taps'] }, o || {}));
  sim.botOf = {}; sim.heard = [];                 // heard: every warning any copy ever gave
  sim.bot = (id) => sim.botOf[id] || (sim.botOf[id] = new SC.Keeper(sim.p(id), { now: () => sim.t, rand: rng(id.charCodeAt(0)) }));
  // zones: which zones the Changer picks (default: the first two ideas'); done: does the Changer tap Done;
  // taps: { id: [{ at: ms left, z: 'right' (the next one not found yet) | 'wrong' | zone }] };
  // see: { id: 'fair' | 'cant' }
  sim.bots = { pick: true, zones: null, done: true, taps: {}, see: {}, reveal: true };
  sim.right = () => { const b = sim.board(Object.keys(sim.tables)[0]); const c = b && b.turn && sim.botOf[b.turn.changer]; return c ? c.picked() : []; };
  sim.step = (ms) => {
    for (let end = sim.t + ms; sim.t < end;) {
      sim.run(100, 50);
      for (const id in sim.tables) {
        if (sim.tables[id].frozen) continue;
        let a = sim.bot(id); const v = sim.p(id).view(), b = v.board;
        if (a.p !== sim.p(id)) { delete sim.botOf[id]; a = sim.bot(id); }
        a.step();
        if (a.warn && !sim.heard.some((h) => h[0] === id && h[1] === a.warn)) sim.heard.push([id, a.warn, b.gid + '.' + b.no, b.phase]);
        if (!b || !b.turn) continue;
        const t = b.turn;
        if (b.phase === 'away' && t.changer === id && sim.bots.pick && a.canChoose() && a.offers().length) {
          const want = sim.bots.zones || a.offers().slice(0, 2).map((x) => x.zone);
          if (a.picked().length < want.length) want.forEach((z, i) => { if (a.picked().indexOf(z) < 0) a.choose(z, sim.bots.zones || (sim.bots.own && i) ? {} : { idea: a.offers().find((x) => x.zone === z).id }); }); else if (sim.bots.done) a.finish();
        }
        if (b.phase === 'find' && t.changer !== id) {
          const plan = sim.bots.taps[id] || [], right = sim.right();
          for (const step of plan) {
            if (step.key === t.key || v.msLeft > step.at || a.cannotTap() || !right.length) continue;
            const z = step.z === 'right' ? right.find((x) => a.found().indexOf(x) < 0) : step.z === 'wrong' ? SC.ZONES.map((x) => x.id).find((x) => right.indexOf(x) < 0 && a.misses().indexOf(x) < 0) : step.z;
            if (a.tap(z)) step.key = t.key;
            break;
          }
        }
        if (b.phase === 'show' && t.ok && t.guessers.indexOf(id) >= 0 && sim.bots.see[id] && !t.see[id] && !a.said) { a.said = t.key; sim.p(id).send({ t: 'see', key: t.key, v: sim.bots.see[id] }); }
        if (a.said && a.said !== t.key) a.said = null;
      }
    }
  };
  sim.until = (fn, max) => { for (let i = 0; i < (max || 600) && !fn(); i++) sim.step(100); const r = fn(); sim.step(400); return r; };
  return sim;
}
const RR = (at) => [{ at, z: 'right' }, { at, z: 'right' }];      // finds both
const all = (sim, fn) => Object.keys(sim.tables).every((id) => fn(sim.board(id), id));
const tokens = (sim, from) => sim.wire.slice(from || 0).filter((w) => /zone-/.test(w.row.d)).map((w) => w.row.id);
const turnIs = (sim, id, no, phase) => { const b = sim.board(id); return !!(b && b.turn && b.turn.no === no && b.phase === phase); };

// ---- a whole game at a table of four ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  ok(all(sim, (b) => b && b.phase === 'lobby'), 'four copies sit down at one table');
  sim.p('b').send({ t: 'cfg', k: 'laps', v: 1 }); sim.step(600);
  sim.p('c').send({ t: 'start' });
  ok(sim.until(() => all(sim, (b) => b.phase === 'ready')), 'anyone can start; every copy gets ready for the same Changer');
  const t1 = sim.board('a').turn;
  ok(t1.changer === 'a' && t1.guessers.join('') === 'bcd' && sim.board('a').laps === 1, 'the first seat changes first; the other three look', t1);
  const w0 = sim.wire.length;
  ok(sim.p('d').view().msLeft > 7000 && sim.until(() => all(sim, (b) => b.phase === 'look')), 'time to make the video large comes before the 12 s of looking');
  // turn 1: b finds both at once, c is wrong and then finds both, d is wrong three times
  sim.bots.taps = { b: RR(24000), c: [{ at: 23000, z: 'wrong' }].concat(RR(23000)), d: [{ at: 20000, z: 'wrong' }, { at: 20000, z: 'wrong' }, { at: 20000, z: 'wrong' }] };
  sim.bots.see = { b: 'fair', c: 'fair', d: 'fair' };
  ok(sim.until(() => all(sim, (b) => b.phase === 'away')), 'after the look everyone else looks away');
  ok(sim.bot('a').offers().length === 3 && sim.bot('b').offers().length === 0, 'only the Changer is offered ideas');
  const away0 = sim.t;
  ok(sim.until(() => all(sim, (b) => b.phase === 'find')) && sim.t - away0 < 8000, 'two zones are committed; after Done the hunt opens in a moment, not at the end of the clock', sim.t - away0);
  const two = sim.bot('a').picked(), zone = SC.join(two);
  ok(two.length === 2 && sim.board('b').turn.c && sim.board('b').turn.n === 2 && sim.board('b').turn.zone === null, 'the board holds a commitment and how many, and no zone', sim.board('b').turn);
  ok(sim.until(() => sim.board('a').turn.fin.length === 1) && sim.board('a').turn.fin[0] === 'b', 'the first who finds both is listed');
  sim.until(() => sim.bot('c').misses().length === 1);
  const left0 = sim.p('c').view().msLeft;
  ok(sim.bot('c').cannotTap() === 'locked' && sim.bot('c').tap(two[0]) === false, 'a wrong tap locks that player: a second tap is refused');
  sim.until(() => (sim.board('a').turn.got.c | 0) === 1);
  const left1 = sim.p('c').view().msLeft;
  ok(left0 - left1 >= 4900, 'and the next tap goes out 5 s later', [left0, left1]);
  ok(tokens(sim, w0).length === 0, 'until the looking is over no shared row names a zone', tokens(sim, w0));
  ok(sim.until(() => all(sim, (b) => b.phase === 'show' && b.turn.ok)) && sim.board('a').turn.end === 'all', 'nobody has anything left to do: the Changer opens the commitment and every copy sees the zones');
  ok(SC.tapsLeft(sim.board('a').turn, 'd') === 0 && sim.board('a').turn.miss.d === 3 && sim.bot('d').tapsLeft() === 0, 'three taps for two changes: after three wrong ones there is none left');
  ok(all(sim, (b) => b.turn.zone === zone && SC.checkReveal(b.turn)) && all(sim, (b, id) => !sim.bot(id).warn), 'the opened zone fits the commitment on every copy', sim.board('a').turn);
  ok(sim.until(() => all(sim, (b) => b.phase === 'tally')), 'when everyone has said whether they saw it, the turn is added up');
  const s1 = sim.board('d').scores;
  ok(s1.b === 3 && s1.c === 1 && s1.d === 0 && s1.a === 1, 'both found first 3, both with a wrong tap 1, nothing 0, the Changer 1 for the one who missed', s1);
  ok(all(sim, (b) => JSON.stringify(b.scores) === JSON.stringify(s1)), 'the same scores on every copy');
  const t1b = sim.board('d').turn, off1 = SC.whats(t1b.zone, t1b.what);
  ok(off1.length === 2 && off1.every((w) => SC.idea(w)) && all(sim, (b) => b.turn.what === t1b.what), 'every copy knows WHAT was changed: the two ideas the Changer tapped', t1b.what);
  ok(SC.foundBy(t1b, 0).yes.join('') === 'bc' && SC.foundBy(t1b, 0).no.join('') === 'd', 'and who found each of them', [SC.foundBy(t1b, 0), t1b.who]);
  ok(sim.board('d').best.list.length === 2 && sim.board('d').best.m === 1, 'the changes that were missed most are kept for the final screen', sim.board('d').best);
  // turn 2 (b changes): a majority could not see it
  sim.bots.taps = { a: [{ at: 20000, z: 'wrong' }], c: [{ at: 20000, z: 'wrong' }], d: RR(24000) };
  sim.bots.see = { a: 'cant', c: 'cant', d: 'fair' };
  ok(sim.until(() => turnIs(sim, 'a', 2, 'tally')), 'turn 2 is played');
  const t2 = sim.board('a').turn;
  ok(t2.changer === 'b' && t2.pts.d === 3 && t2.pts.b === undefined && SC.unseen(t2), 'a majority taps "No": the Changer gets nothing, the finder keeps 3', t2);
  // turn 3 (c changes): everybody finds it, so the looking ends early
  sim.bots.taps = { a: RR(24000), b: RR(24000), d: RR(24000) };
  sim.bots.see = {};
  ok(sim.until(() => turnIs(sim, 'a', 3, 'show')), 'turn 3: everyone finds it');
  ok(sim.board('a').turn.end === 'all' && sim.p('a').view().msLeft > 0, 'the looking ends as soon as everybody has it');
  sim.until(() => turnIs(sim, 'a', 3, 'tally'), 300);
  ok(sim.board('a').turn.pts.c === undefined && Object.keys(sim.board('a').turn.pts).length === 3, 'and the Changer gets nothing', sim.board('a').turn.pts);
  // turn 4 (d): nobody finds it
  sim.bots.taps = {};
  ok(sim.until(() => turnIs(sim, 'a', 4, 'tally'), 900), 'turn 4: nobody taps');
  ok(sim.board('a').turn.pts.d === 3, 'nobody found it: 3 for the Changer', sim.board('a').turn.pts);
  ok(sim.until(() => all(sim, (b) => b.phase === 'over'), 300), 'after everyone has changed once the game is over on every copy');
  const fin = sim.board('c');
  ok(SC.sums(fin) && fin.log.length === 4 && all(sim, (b) => JSON.stringify(b.scores) === JSON.stringify(fin.scores)), 'the final scores are the sum of the four turns', fin.scores);
  const aw = SC.awards(fin);
  ok(aw.length === 2 && aw[0].k === 'eagle' && aw[1].k === 'disguise' && aw[1].ids.join('') === 'd', 'two awards: the sharpest eye and the best disguise', aw);
  ok(all(sim, (b, id) => !sim.bot(id).warn), 'no copy has anything to object to');
  ok(fin.used.length === 12, 'the ideas that were shown are remembered for the night', fin.used);
  sim.p('d').send({ t: 'start' });
  ok(sim.until(() => all(sim, (b) => b.phase === 'look' && b.gid === 2)), 'Play again starts a new game');
  sim.until(() => sim.board('a').phase === 'away' && sim.bot('a').offers().length === 3);
  ok(sim.bot(sim.board('a').turn.changer).offers().every((x) => fin.used.indexOf(x.id) < 0), 'with ideas nobody has seen yet');
}

// ---- a Changer whose device sleeps gets the turn back when it wakes, once ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000); sim.p('a').send({ t: 'cfg', k: 'laps', v: 1 }); sim.p('a').send({ t: 'start' });
  sim.until(() => sim.board('a').turn && sim.board('a').turn.no === 2 && sim.board('a').phase === 'ready', 1500);
  const who = sim.board('a').turn.changer; sim.freeze(who);
  const gone = sim.until(() => sim.board('a').turn && sim.board('a').turn.gone === 'left', 600);
  sim.until(() => sim.board('a').turn && sim.board('a').turn.no === 3, 200); sim.thaw(who);
  const seen = []; sim.until(() => { const t = sim.board('a').turn; if (t && seen[seen.length - 1] !== t.changer) seen.push(t.changer); return sim.board('a').phase === 'over'; }, 4000);
  ok(who === 'b' && gone && seen.indexOf('b') > 0 && sim.board('a').again.b === 2, 'the Changer who was away 15 s is the Changer again later', [gone, seen, sim.board('a').again]);
  ok(['a', 'c', 'd'].every((id) => !sim.bot(id).warn), 'and no copy raises a false alarm', ['a', 'c', 'd'].map((id) => sim.bot(id).warn));
}

// ---- late joiner, leavers, the Changer leaving, the scorekeeper leaving mid-round, down to two ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  sim.p('a').send({ t: 'cfg', k: 'laps', v: 1 }); sim.p('a').send({ t: 'start' });
  sim.until(() => sim.board('a').phase === 'find');
  sim.join('e'); sim.step(2500);
  ok(sim.board('e') && sim.board('e').phase === 'find' && sim.board('e').players.indexOf('e') < 0 && sim.bot('e').cannotTap() === 'watch', 'a late joiner watches the turn that is on');
  sim.bots.taps = { b: RR(20000), d: RR(20000), c: RR(5000) };
  sim.leave('c'); sim.step(600);
  ok(sim.board('a').phase === 'find', 'a guesser leaves mid-round: the turn goes on');
  ok(sim.until(() => sim.board('a').phase === 'show'), 'and it ends when everyone still here has found it');
  ok(sim.board('a').turn.end === 'all' && sim.board('a').turn.fin.length === 2, 'the one who left is not waited for', sim.board('a').turn);
  sim.until(() => turnIs(sim, 'a', 2, 'find'), 900);
  const t2 = sim.board('a').turn;
  ok(t2.changer === 'b' && t2.guessers.indexOf('e') >= 0 && sim.board('a').players.indexOf('e') >= 0, 'the late joiner is dealt in at the next turn', t2);
  // the Changer leaves mid-round
  const pre2 = JSON.stringify(sim.board('a').scores);
  sim.bots.taps = { a: RR(24000) };
  sim.until(() => sim.board('a').turn.fin.length === 1);
  sim.leave('b'); sim.step(800);
  ok(sim.board('a').phase === 'tally' && sim.board('a').turn.gone === 'left' && JSON.stringify(sim.board('a').scores) === pre2, 'the Changer leaves: the turn ends and nobody scores, not even the one who had found it', sim.board('a').turn);
  // the scorekeeper (a) leaves mid-round, with a tap in flight
  sim.until(() => sim.board('d').turn.changer === 'd' && sim.board('d').phase === 'find', 900);
  sim.bots.taps = { e: RR(24000) };
  sim.step(300);
  sim.leave('a');
  sim.until(() => sim.board('d').phase === 'tally' && sim.board('d').turn.done, 500);
  ok(sim.p('d').view().scorekeeper === 'd' && sim.board('e').turn.ok && sim.board('e').turn.pts.e === 3, 'the scorekeeper leaves mid-round: the next one carries the turn to its reveal and its points', [sim.p('d').view().scorekeeper, sim.board('d').turn]);
  // two players are left (d and e): the game goes on
  ok(Object.keys(sim.tables).length === 2, 'two players are left');
  sim.bots.taps = { d: RR(24000) };
  ok(sim.until(() => sim.board('d').turn && sim.board('d').turn.changer === 'e' && sim.board('d').phase === 'tally', 900), 'with two players the game goes on: one changes, one looks');
  ok(sim.board('d').turn.pts.d === 3, 'and the one who looks can still score', sim.board('d').turn.pts);
  ok(sim.until(() => all(sim, (b) => b.phase === 'over'), 300) && SC.sums(sim.board('e')), 'the game ends; the late joiner changed too', sim.board('e').log);
  ok(all(sim, (b, id) => !sim.bot(id).warn), 'no copy objects after all that', Object.keys(sim.tables).map((id) => sim.bot(id).warn));

  // down to one player
  const s2 = room(['a', 'b', 'c']); s2.step(3000); s2.p('a').send({ t: 'start' });
  s2.until(() => s2.board('a').phase === 'find'); s2.leave('b'); s2.leave('c'); s2.step(7000);
  ok(s2.board('a').phase === 'over' && s2.board('a').note === 'few', 'left alone: the game says so and stops', [s2.board('a').phase, s2.board('a').note]);
  // the Changer is away 15 s
  const s3 = room(['a', 'b', 'c']); s3.step(3000); s3.p('b').send({ t: 'start' });
  s3.until(() => s3.board('b').phase === 'find'); s3.freeze('a'); s3.step(17000);
  ok(s3.board('b').turn.gone === 'left' || s3.board('b').turn.changer !== 'a', 'a Changer away for 15 s ends the turn like one who left', s3.board('b').turn);
  // nobody picks a zone
  const s4 = room(['a', 'b', 'c']); s4.bots.pick = false; s4.step(3000); s4.p('b').send({ t: 'start' });
  ok(s4.until(() => s4.board('b').phase === 'tally') && s4.board('b').turn.gone === 'none' && s4.board('b').turn.no === 1 && s4.board('b').turn.last, 'no zone picked, not in the last chance either: the turn is void, nobody may tap', s4.board('b').turn);
  // the last chance, one change only, and a pick taken back
  const s8 = room(['a', 'b', 'c']); s8.bots.pick = false; s8.step(3000); s8.p('b').send({ t: 'start' });
  s8.until(() => s8.board('b').phase === 'away'); const k8 = s8.bot('a'), zz = SC.ZONES.map((z) => z.id);
  k8.choose(zz[0]); s8.step(500); k8.choose(zz[0]); s8.step(500);
  ok(s8.board('b').turn.c === null && s8.board('b').turn.n === 0 && k8.finish() === false, 'a second tap on a zone takes it back; Done needs a zone', s8.board('b').turn);
  s8.until(() => s8.board('b').turn.last);
  ok(s8.board('b').phase === 'away' && !s8.board('b').turn.gone, 'the time is up and no zone is picked: one more short chance');
  k8.choose(zz[1]);
  ok(s8.until(() => s8.board('b').phase === 'find', 120) && s8.board('b').turn.n === 1 && SC.taps(s8.board('b').turn) === 2, 'one change is a turn too: everyone is told it is one, and has two taps', s8.board('b').turn);
  s8.bots.taps = { b: RR(24000), c: [{ at: 20000, z: 'wrong' }, { at: 20000, z: 'wrong' }] };
  ok(s8.until(() => s8.board('b').phase === 'tally', 400) && JSON.stringify(s8.board('b').turn.pts) === JSON.stringify({ b: 2, a: 1 }), 'found first 2, two wrong taps 0, the Changer 1', s8.board('b').turn);
  // three zones tapped: the last two count; Done ends the picking
  const s9 = room(['a', 'b', 'c']); s9.bots.pick = false; s9.step(3000); s9.p('b').send({ t: 'start' });
  s9.until(() => s9.board('b').phase === 'away'); const k9 = s9.bot('a');
  k9.choose(zz[0]); k9.choose(zz[1]); k9.choose(zz[4]);
  ok(k9.picked().join() === [zz[1], zz[4]].join() && k9.finish() && k9.choose(zz[2]) === false, 'a third zone replaces the first; after Done nothing changes any more', k9.picked());
  s9.until(() => s9.board('b').phase === 'find', 100);
  ok(s9.board('b').turn.n === 2 && s9.bot('a').picked().length === 2 && s9.board('b').phase === 'find', 'the hunt opens with the two that were set', s9.board('b').turn);
  // a guesser's device restarts after a find: its find stays, and nothing is objected to
  s9.bots.taps = { c: [{ at: 24000, z: 'right' }] }; s9.until(() => (s9.board('b').turn.got.c | 0) === 1);
  s9.reload('c'); s9.until(() => s9.board('b').phase === 'tally', 600);
  ok((s9.board('b').turn.got.c | 0) === 1 && !s9.board('b').turn.ghost.c, 'a device that restarts after a find keeps the find', s9.board('b').turn);
  // watch instead in the middle of a turn, and back
  const s5 = room(['a', 'b', 'c', 'd']); s5.step(3000); s5.p('a').send({ t: 'cfg', k: 'laps', v: 1 }); s5.p('a').send({ t: 'start' });
  s5.until(() => s5.board('b').phase === 'find'); s5.watch('c'); s5.step(800);
  ok(s5.bot('c').cannotTap() === 'watch' && s5.board('a').phase === 'find', '"Watch instead" in mid-turn: that player cannot tap, the turn goes on');
  s5.sit('c'); s5.until(() => turnIs(s5, 'a', 2, 'find'), 900);
  ok(s5.board('a').turn.guessers.indexOf('c') >= 0 || s5.board('a').turn.changer === 'c', 'sitting down again: back in from the next turn', s5.board('a').turn);
  // the Changer's device restarts in the middle of its turn
  const s6 = room(['a', 'b', 'c']); s6.step(3000); s6.p('b').send({ t: 'start' });
  s6.until(() => s6.board('b').phase === 'find'); s6.reload('a'); s6.until(() => s6.board('b').turn.gone || s6.board('b').turn.no > 1, 300);
  ok(s6.board('b').turn.no > 1 || s6.board('b').turn.gone === 'restart' || s6.board('b').turn.gone === 'left', 'the Changer\'s device restarts: it no longer holds the zone, the turn is given up', s6.board('b').turn);
  s6.until(() => s6.board('b').turn && s6.board('b').turn.changer === 'b' && s6.board('b').phase === 'find', 900);
  s6.bots.taps = { a: RR(24000), c: RR(24000) };
  ok(s6.until(() => s6.board('b').turn.fin.length === 2, 300), 'the restarted device still looks and taps in the other turns', s6.board('b').turn);
  // a guesser's device restarts in lobby: reads the same table
  const s7 = room(['a', 'b', 'c']); s7.step(3000); s7.reload('a'); s7.step(6000);
  ok(s7.board('a') && s7.board('a').phase === 'lobby' && s7.p('a').view().term === s7.p('b').view().term, 'a reloaded copy reads the same table again');
}

// ---------------------------------------------------------------- what was changed ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.bots.own = true; sim.step(3000); sim.p('a').send({ t: 'start' });
  sim.until(() => sim.board('b').phase === 'find');
  const two = sim.bot('a').picked(), ids = sim.bot('a').offers().map((x) => x.id);
  sim.bot('b').tap(two[1]); sim.step(1500);
  ok(sim.wire.every((w) => !/zone-/.test(w.row.d) && ids.every((id) => w.row.d.indexOf(id) < 0)), 'before the zones are opened no shared row names an idea or a zone');
  sim.until(() => sim.board('c').phase === 'show' && sim.board('c').turn.ok, 400);
  const t = sim.board('c').turn, ws = SC.whats(t.zone, t.what), at = SC.split(t.zone).indexOf(two[1]);
  ok(ws.length === 2 && ws[at] === 'own' && !!SC.idea(ws[1 - at]), 'one offered idea and one of their own are told apart', t.what);
  ok(SC.foundBy(t, at).yes.join('') === 'b' && SC.foundBy(t, 1 - at).no.indexOf('b') >= 0, 'who found one of the two is listed at the right one', t.who);
  ok(!SC.checkReveal(Object.assign({}, t, { what: 'own+own' })) && SC.checkReveal(t), 'what was changed is part of what was locked in');
  ok(SC.whats(t.zone, 'own').length === 0 && SC.whats('zone-hair', SC.IDEAS.find((x) => x.zone === 'zone-face').id).length === 0, 'an idea of another place, or one text for two places, is no answer');
  // picking: another idea of the same place replaces the first, an own idea does too, the same again takes it back
  const s2 = room(['a', 'b', 'c']); s2.bots.pick = false; s2.step(3000); s2.p('b').send({ t: 'start' });
  s2.until(() => s2.board('b').phase === 'away'); const k = s2.bot('a'), x = k.offers()[0];
  k.choose(x.zone, { idea: x.id }); s2.step(300); const c1 = s2.board('b').turn.c;
  k.choose(x.zone, { idea: '' }); s2.step(300);
  ok(k.what(x.zone) === '' && s2.board('b').turn.c !== c1 && s2.board('b').turn.n === 1, 'changing the idea of a picked place locks in anew');
  k.choose(x.zone, {}); s2.step(300);
  ok(k.what(x.zone) === null && s2.board('b').turn.c === null, 'and a tap on a picked place takes it back');
  // ties
  const B = { players: ['a', 'b', 'c'], stats: { first: { a: 1, b: 1 }, fooled: { a: 2, b: 2, c: 2 }, wild: { c: 1 } } }, aw = SC.awards(B);
  ok(aw.length === 2 && aw[0].ids.join('') === 'ab' && aw[1].k === 'wild' && aw[1].ids.join('') === 'c', 'an award names everyone who is level, and is left out when that is everybody', aw);
}

// ---------------------------------------------------------------- what is locked in stays locked in ----
{
  // the scorekeeper is the Changer. It looks at the hunt, then swaps its own commitment on the board and opens the new one.
  const swap = (when) => {
    const sim = room(['a', 'b', 'c', 'd']); sim.step(3000); sim.p('a').send({ t: 'start' });
    sim.until(() => sim.board('b').phase === 'find');
    sim.join('e'); sim.step(1500);
    sim.until(() => sim.board('b').phase === when);
    const k = sim.bot('a'), old = sim.board('a').turn.c, z = SC.join(SC.ZONES.map((q) => q.id).filter((q) => k.picked().indexOf(q) < 0).slice(0, 2)), c = S.commitValue(SC.sealText(z, 'own+own'));
    k.picks[c.c] = { zone: z, what: 'own+own', salt: c.salt };
    const sk = sim.p('a'), w = sk.write;
    sk.write = function (col, id, d, fast) { if (id === 'board') { const o = JSON.parse(d); if (o.g.turn && o.g.turn.c === old) { o.g.turn.c = c.c; if (o.g.turn.ok) { o.g.turn.zone = z; o.g.turn.what = 'own+own'; o.g.turn.salt = c.salt; } } d = JSON.stringify(o); } return w.call(this, col, id, d, fast); };
    sim.p('b').send({ t: 'protest', key: sim.board('b').turn.key, ghost: false });
    sim.until(() => sim.bot('b').warn === 'swap' && sim.bot('c').warn === 'swap' && sim.bot('d').warn === 'swap', 400);
    return sim;
  };
  for (const when of ['find', 'show']) {
    const sim = swap(when);
    ok(['b', 'c', 'd'].every((id) => sim.bot(id).warn === 'swap'), 'a scorekeeper that swaps its own locked-in answer (' + when + '): every honest copy says so', ['b', 'c', 'd'].map((id) => sim.bot(id).warn));
    ok(sim.bot('e').warn === 'swap', 'also one that came in during the hunt, before the swap', sim.bot('e').warn);
    if (when === 'show') { sim.join('f'); sim.step(3000); ok(sim.board('f') && sim.bot('f').warn !== 'swap', 'a copy that came in after it cannot know and says nothing about it', sim.bot('f').warn); }
  }
  // an honest scorekeeper takes no commitment once the hunt is on, and an honest game with people coming and going is quiet
  const s2 = room(['a', 'b', 'c', 'd']); s2.step(3000); s2.p('b').send({ t: 'start' });
  s2.until(() => s2.board('c').phase === 'away'); s2.join('e'); s2.until(() => s2.board('c').phase === 'find');
  const c0 = s2.board('c').turn.c;
  s2.p('a').send({ t: 'commit', key: s2.board('a').turn.key, c: 'x'.repeat(32), n: 2 }); s2.step(800);
  ok(s2.board('c').turn.c === c0, 'a new commitment after the picking is refused');
  s2.leave('c'); s2.until(() => turnIs(s2, 'd', 2, 'away'), 900); s2.step(500);
  s2.leave('a'); s2.until(() => turnIs(s2, 'd', 3, 'find'), 1200); s2.reload('d'); s2.until(() => turnIs(s2, 'b', 3, 'tally'), 900);
  ok(Object.keys(s2.tables).every((id) => !s2.bot(id).warn), 'a late joiner, a leaver, a new scorekeeper and a restart in an honest game: no copy warns', Object.keys(s2.tables).map((id) => [id, s2.bot(id).warn]));
}

// ---------------------------------------------------------------- cheats ----
{
  // a guesser who taps again while locked gets no answer
  const sim = room(['a', 'b', 'c']); sim.step(3000); sim.p('a').send({ t: 'cfg', k: 'laps', v: 1 }); sim.p('a').send({ t: 'start' });
  sim.until(() => sim.board('a').phase === 'find');
  const right = sim.right(), wrongs = SC.ZONES.map((z) => z.id).filter((z) => right.indexOf(z) < 0);
  const kb = sim.bot('b'); kb.tap(wrongs[0]); sim.until(() => kb.misses().length === 1);
  kb.lockUntil = 0;                                   // a modified copy ignores its own lock
  ok(kb.tap(right[0]) === true, 'a modified copy sends a second tap inside the lock');
  sim.step(2500);
  ok(!sim.board('a').turn.got.b && (sim.board('a').turn.tries.b | 0) === 1, 'the Changer does not answer a tap sent inside the lock', sim.board('a').turn);
  // someone who is not the Changer sends answers, a commitment and a reveal
  const t = sim.board('a').turn;
  sim.p('c').send({ t: 'v', key: t.key, to: 'c', n: 9, r: 'hit', at: 1000 });
  sim.p('c').send({ t: 'commit', key: t.key, c: 'x'.repeat(32), n: 1 });
  sim.p('c').send({ t: 'reveal', key: t.key, salt: 'y'.repeat(22), zone: SC.join(right) });
  sim.step(1500);
  ok(!sim.board('a').turn.got.c && sim.board('a').turn.c === t.c && !sim.board('a').turn.zone, 'answers, a commitment and a reveal from anyone but the Changer are ignored');
  // the scorekeeper checks the lock too: a modified Changer answers a tap sent inside it
  sim.p('a').send({ t: 'v', key: t.key, to: 'b', n: 2, r: 'hit', at: (sim.board('a').turn.lock.b | 0) - 1000 });
  sim.step(1200);
  ok(!sim.board('c').turn.got.b, 'and the scorekeeper ignores an answer to a tap made inside the lock', sim.board('c').turn);
  // a modified copy sends more taps than it has, and one right zone twice
  sim.until(() => sim.p('c').view().msLeft < 17000);
  const kc = sim.bot('c'); kc.tapsLeft = () => 9;
  kc.tap(right[0]); sim.until(() => kc.found().length === 1);
  kc.taps.push({ n: ++kc.tn, z: right[0], r: null }); sim.p('c').put('taps', 'g:c', { key: t.key, list: [{ n: kc.tn, b: sim.p('c').seal('a', { z: right[0] }, 64) }] });
  sim.step(1500);
  ok(sim.board('a').turn.got.c === 1 && !sim.board('a').turn.fin.length, 'the same right zone tapped twice counts once', sim.board('a').turn);
  kc.taps.pop();
  for (const w of wrongs.slice(0, 2)) { kc.lockUntil = 0; kc.tap(w); sim.step(5600); }
  kc.lockUntil = 0; kc.tap(right[1]); sim.step(1500);
  ok(sim.board('b').turn.got.c === 1 && sim.board('b').turn.miss.c === 2, 'a fourth tap is not answered', sim.board('b').turn);

  // a Changer who never opens the commitment
  const s2 = room(['a', 'b', 'c']); s2.step(3000); s2.p('a').send({ t: 'start' });
  s2.bots.taps = { b: RR(24000) };
  s2.until(() => s2.board('b').phase === 'find');
  s2.bot('a').done['rv' + s2.board('a').turn.key] = 1;
  ok(s2.until(() => s2.board('b').phase === 'tally', 600) && s2.board('b').turn.gone === 'noreveal' && Object.keys(s2.board('b').scores).every((k) => s2.board('b').scores[k] === 0), 'a Changer who never opens the zone: the turn scores nothing', s2.board('b').turn);

  // a Changer who opens another zone than the committed one
  const zz1 = SC.ZONES[0].id, cz = S.commitValue(SC.sealText(zz1, 'own'));
  const s3 = room(['a', 'b', 'c']); s3.step(3000); s3.p('a').send({ t: 'start' });
  s3.until(() => s3.board('b').phase === 'find');
  const k3 = s3.bot('a'), real = k3.picked(), other = SC.join([real[0], SC.ZONES.map((z) => z.id).find((z) => real.indexOf(z) < 0)]);
  k3.done['rv' + s3.board('a').turn.key] = 1;
  s3.until(() => s3.board('b').phase === 'show');
  s3.p('a').send({ t: 'reveal', key: s3.board('a').turn.key, salt: k3.picks[s3.board('a').turn.c].salt, zone: other, what: k3.picks[s3.board('a').turn.c].what });
  ok(s3.until(() => s3.board('b').phase === 'tally', 100) && s3.board('b').turn.gone === 'bad' && !s3.board('b').turn.ok, 'a Changer who opens a different zone is caught by the commitment: the turn scores nothing', s3.board('b').turn);
  ok(!SC.checkReveal(Object.assign({}, { n: 2, zone: zz1, what: 'own', salt: cz.salt, c: cz.c })) && SC.checkReveal({ n: 1, zone: zz1, what: 'own', salt: cz.salt, c: cz.c }), 'a Changer who said two and locked in one is caught as well');

  // a Changer who answers a right tap with "not there"
  const s4 = room(['a', 'b', 'c']); s4.step(3000); s4.p('a').send({ t: 'start' });
  s4.until(() => s4.board('b').phase === 'find');
  const k4 = s4.bot('a'), c4 = s4.board('a').turn.c, z4 = SC.join(k4.picked()), one4 = k4.picked()[0], lie = SC.join(SC.ZONES.map((z) => z.id).filter((z) => k4.picked().indexOf(z) < 0).slice(0, 2));
  k4.picks[c4].zone = lie;                            // judges as if another zone were right ...
  s4.bot('b').tap(one4); s4.until(() => s4.bot('b').misses().length === 1);
  k4.picks[c4].zone = z4;                             // ... and opens the true one
  s4.until(() => s4.board('b').phase === 'tally', 600);
  ok(s4.bot('b').warn === 'denied' && s4.board('c').turn.denied.b === 1, 'a right tap answered "not there": that player\'s copy says so, and every copy shows it', [s4.bot('b').warn, s4.board('c').turn]);

  // a Changer who lists a find for a friend who never tapped
  const s5 = room(['a', 'b', 'c']); s5.step(3000); s5.p('a').send({ t: 'start' });
  s5.until(() => s5.board('b').phase === 'find');
  s5.p('a').send({ t: 'v', key: s5.board('a').turn.key, to: 'c', n: 1, r: 'hit', at: 20000 });
  s5.until(() => s5.board('b').turn.ghost.c === 1, 100);
  ok(!s5.board('b').turn.got.c && s5.bot('c').warn === 'ghost', 'a find listed for a player who never tapped: that player\'s copy objects and the find is struck', s5.board('b').turn);

  // a scorekeeper who writes itself extra points
  const s6 = room(['a', 'b', 'c']); s6.step(3000); s6.p('a').send({ t: 'cfg', k: 'laps', v: 1 }); s6.p('a').send({ t: 'start' });
  s6.bots.taps = { b: RR(24000), c: RR(24000), a: RR(24000) };
  s6.until(() => turnIs(s6, 'b', 1, 'tally'));
  const sk = s6.p('a'), w = sk.write;
  sk.write = function (col, id, d, fast) { if (id === 'board') { const o = JSON.parse(d); o.g.scores.a = (o.g.scores.a | 0) + 50; d = JSON.stringify(o); } return w.call(this, col, id, d, fast); };
  s6.until(() => s6.board('b').scores.a >= 50, 600);
  s6.step(500);
  ok(s6.bot('b').warn === 'scores' && s6.bot('c').warn === 'scores', 'a scorekeeper that adds points to its own score: the other copies add up the turns and say so', [s6.board('b').scores, s6.bot('b').warn]);
  // ... and one that also forges the log of a turn the others watched
  sk.write = function (col, id, d, fast) { if (id === 'board') { const o = JSON.parse(d); o.g.scores.a = (o.g.scores.a | 0) + 50; if (o.g.log[0]) o.g.log[0].pts.a = (o.g.log[0].pts.a | 0) + 50; d = JSON.stringify(o); } return w.call(this, col, id, d, fast); };
  s6.bot('b').warn = null; s6.bot('c').warn = null;
  s6.until(() => turnIs(s6, 'b', 2, 'find'), 600);
  ok(SC.sums(s6.board('b')) && s6.bot('b').warn === 'scores', 'forging the turn log as well does not help: the others watched that turn', [s6.board('b').log, s6.bot('b').warn]);
}

// ---------------------------------------------------------------- a scorekeeper that rewrites the game ----
{
  // a keeps score with a modified device: it writes what it likes on the board, then plays on by the rules
  const force = (sim, fn) => { const tb = sim.p('a'); fn(tb.board.g); tb.fold(true); };
  // ends the phase that is on, so that a test need not sit through all of it
  const cut = (sim, id) => { const tb = sim.p(id || 'a'); tb.board.g.clock = { id: 'cut' + sim.t, ms: 1 }; tb.gclock(tb.board); };
  // on to a phase of a turn, past the waiting before the hunt
  const to = (sim, no, phase, sk) => { for (let i = 0; i < 900 && !turnIs(sim, 'b', no, phase); i++) { const b = sim.board(sk || 'a'); if (b.turn && (b.phase === 'ready' || b.phase === 'look') && !(b.turn.no === no && b.phase === phase)) cut(sim, sk); sim.step(100); } sim.step(400); return turnIs(sim, 'b', no, phase); };
  const others = (sim) => Object.keys(sim.tables).filter((id) => id !== 'a');
  const warns = (sim) => Object.fromEntries(others(sim).map((id) => [id, sim.bot(id).warn]));
  const says = (sim, w) => ['b', 'c', 'd'].every((id) => (w ? sim.bot(id).warn === w : !!sim.bot(id).warn));
  const quiet = (sim) => others(sim).every((id) => !sim.bot(id).warn);
  const game = (laps) => { const sim = room(['a', 'b', 'c', 'd']); sim.step(3000); sim.p('a').send({ t: 'cfg', k: 'laps', v: laps || 1 }); sim.p('a').send({ t: 'start' }); sim.bots.see = { a: 'fair', b: 'fair', c: 'fair', d: 'fair' }; return sim; };

  // the locked-in answer is changed together with the turn's key, the turn's number or the game's number
  const swaps = {
    'a new turn key': (g) => { g.turn.key += '0'; },
    'a new turn key and number': (g) => { g.no = g.turn.no = 10; g.turn.key = g.gid + '.10'; },
    'the next turn number': (g) => { g.no = g.turn.no += 1; g.turn.key = g.gid + '.' + g.turn.no; },
    'a new game number': (g) => { g.gid += 1; g.turn.key = g.gid + '.' + g.turn.no; },
    'a trip to the first screen and back': (g, sim) => { const t = g.turn; g.phase = 'lobby'; g.turn = null; sim.p('a').fold(true); sim.step(400); g = sim.p('a').board.g; g.phase = 'find'; g.turn = t; }
  };
  for (const how in swaps) {
    const sim = game(); to(sim, 1, 'find');
    const k = sim.bot('a'), t0 = sim.board('a').turn, real = k.picked(), z = SC.join(SC.ZONES.map((q) => q.id).filter((q) => real.indexOf(q) < 0).slice(0, 2)), c = S.commitValue(SC.sealText(z, 'own+own'));
    k.picks[t0.c].zone = z;                                         // judges as if two other zones were right
    ['b', 'c', 'd'].forEach((id) => sim.bot(id).tap(real[0])); sim.step(1500);
    const told = ['b', 'c', 'd'].every((id) => sim.bot(id).misses().length === 1), calm = quiet(sim);
    k.changerStep = () => {};
    const g0 = sim.p('a').board.g; swaps[how](g0, sim); force(sim, (g) => { g.turn.c = c.c; });
    sim.step(500); cut(sim); sim.until(() => sim.board('a').phase === 'show', 400);
    sim.p('a').send({ t: 'reveal', key: sim.board('a').turn.key, salt: c.salt, zone: z, what: 'own+own', who: {}, ideas: [] });
    sim.until(() => sim.board('b').phase === 'tally', 400);
    ok(told && calm && sim.board('b').turn.pts.a === 3 && says(sim), 'the locked-in answer is swapped under ' + how + ': every honest copy warns', [told, calm, sim.board('b').turn.pts, warns(sim)]);
    cut(sim); sim.until(() => sim.board('b').turn.no > sim.board('b').log[0].no, 100);
    ok(says(sim), 'and the warning is still there in the next turn (' + how + ')', warns(sim));
  }

  // the picking is never shown: the board goes from the look straight to a hunt that is locked in already, and the lock is changed later
  {
    const sim = game(); sim.bots.pick = false; to(sim, 1, 'look'); const z = SC.join(SC.ZONES.map((q) => q.id).slice(0, 2)), c = [S.commitValue(SC.sealText(z, 'own+own')), S.commitValue(SC.sealText(z, 'own+own'))];
    sim.bot('a').changerStep = () => {};
    force(sim, (g) => { g.phase = 'find'; g.turn.c = c[0].c; g.turn.n = 2; g.clock = { id: 'x', ms: 25000 }; }); sim.step(1500);
    const before = warns(sim); force(sim, (g) => { g.turn.c = c[1].c; }); sim.step(1000);
    ok(says(sim, 'swap'), 'a hunt that opens without the picking being shown: a later change is noticed all the same', [before, warns(sim)]);
  }

  // the log and the scores
  const books = {
    'points from a turn that never was': (g) => { g.scores.a += 5; g.log.push({ no: 99, pts: { a: 5 } }); },
    'points from a turn with no number': (g) => { g.scores.a += 5; g.log.push({ pts: { a: 5 } }); },
    'points for the turn that is still on': (g) => { g.scores.a += 5; g.log.push({ no: g.turn.no, pts: { a: 5 } }); },
    'a watched turn counted twice': (g) => { const e = JSON.parse(JSON.stringify(g.log[0])); g.log.push(e); for (const id in e.pts) g.scores[id] += e.pts[id]; },
    'a watched turn taken out': (g) => { const e = g.log.shift(); for (const id in e.pts) g.scores[id] -= e.pts[id]; },
    'a watched turn rewritten': (g) => { g.scores.a += 1; g.log[0].pts.a = (g.log[0].pts.a | 0) + 1; },
    'everything rewritten under a new game number': (g) => { g.gid += 1; g.turn.key = g.gid + '.' + g.turn.no; g.log = [{ no: 1, pts: { a: 9 } }]; g.scores = { a: 9, b: 0, c: 0, d: 0 }; }
  };
  for (const how in books) {
    const sim = game(); sim.bots.taps = { b: RR(24000), c: [{ at: 24000, z: 'right' }], d: [{ at: 24000, z: 'wrong' }, { at: 24000, z: 'wrong' }, { at: 24000, z: 'wrong' }] };
    to(sim, 2, 'look');
    const calm = quiet(sim);
    force(sim, books[how]); sim.step(1500);
    ok(calm && SC.sums(sim.board('b')) && says(sim), how + ': every honest copy warns, though the scores fit the log', [calm, sim.board('b').log, warns(sim)]);
  }
  // a turn that nobody scored gets points afterwards
  {
    const sim = game(); sim.bots.pick = false; to(sim, 2, 'look');
    const calm = quiet(sim); force(sim, (g) => { g.log.unshift({ no: 1, pts: { a: 3 } }); g.scores.a += 3; }); sim.step(1500);
    ok(calm && says(sim), 'points for a turn that was void: every honest copy warns', [calm, warns(sim)]);
  }
  // the points of a turn are changed while they are on the screen
  {
    const sim = game(); sim.bots.taps = { b: RR(24000) }; to(sim, 1, 'tally');
    const calm = quiet(sim); force(sim, (g) => { g.turn.got.b = 0; g.turn.fin = []; g.scores.b -= g.turn.pts.b; delete g.turn.pts.b; g.scores.a += 1; g.turn.pts.a += 1; g.log[0].pts = g.turn.pts; }); sim.step(1000);
    ok(calm && says(sim), 'a turn is rewritten while its points are shown: every honest copy warns', [calm, sim.board('b').turn.pts, warns(sim)]);
  }
  // finds struck out, wrong taps invented
  for (const how of ['struck', 'invented']) {
    const sim = game(); to(sim, 2, 'find');
    const r = sim.right(), calm = quiet(sim); sim.bot('c').tap(r[0]); sim.step(1200); sim.bot('c').tap(r[1]); sim.step(1200);
    const told = sim.bot('c').found().length === 2 && sim.board('d').turn.got.c === 2;
    force(sim, (g) => { if (how === 'struck') { g.turn.got = {}; g.turn.fin = []; } else g.turn.miss.c = 2; });
    cut(sim);
    sim.until(() => turnIs(sim, 'b', 2, 'tally'), 900);
    ok(calm && told && sim.bot('c').warn === 'struck' && ['b', 'd'].every((id) => sim.bot(id).warn === 'told'), how === 'struck' ? 'a player\'s finds are struck out: that player\'s copy says so, and every other honest copy too' : 'wrong taps are added for a player: that player\'s copy says so, and every other honest copy too', [calm, told, sim.board('c').turn.got, sim.board('c').turn.miss, warns(sim)]);
  }
  // b is the Changer of turn 2 and honest; the scorekeeper's own device writes what it likes about that turn
  const turn2 = {
    'gives itself two finds it never made': { write: (g) => { g.turn.got.a = 2; g.turn.fin.unshift('a'); g.turn.tries.a = 2; } },
    'wipes its own wrong tap': { taps: { a: [{ at: 24000, z: 'wrong' }].concat(RR(24000)) }, ready: (b) => (b.turn.got.a | 0) === 2, write: (g) => { g.turn.miss = {}; } },
    'puts itself first': { taps: { c: RR(24000), a: RR(15000) }, ready: (b) => b.turn.fin.length === 2, write: (g) => { g.turn.fin = ['a', 'c']; } },
    'gives a friend a find': { write: (g) => { g.turn.got.d = 1; g.turn.tries.d = 1; } }
  };
  for (const how in turn2) {
    const x = turn2[how], sim = game(); to(sim, 2, 'ready'); sim.bots.taps = x.taps || {}; to(sim, 2, 'find');
    if (x.ready) sim.until(() => x.ready(sim.board('a')), 300);
    const calm = !sim.heard.length; sim.bot('a').guesserStep = () => {}; if (how === 'gives a friend a find') sim.bot('d').guesserStep = () => {};
    force(sim, x.write); sim.until(() => turnIs(sim, 'c', 2, 'tally'), 900);
    ok(calm && says(sim, 'told'), 'a scorekeeper that ' + how + ': every other copy compares with what the Changer\'s device said, and warns', [calm, sim.board('c').turn.pts, warns(sim)]);
    cut(sim); to(sim, 3, 'look');
    ok(says(sim, 'told'), 'and the warning stays (' + how + ')', warns(sim));
  }
  // the answer of an honest Changer is replaced on the board before the hunt opens, and the scorekeeper opens its own
  {
    const sim = game(); to(sim, 2, 'away'); const z = SC.join(SC.ZONES.map((q) => q.id).slice(0, 2)), c = S.commitValue(SC.sealText(z, 'own+own'));
    sim.until(() => sim.board('a').turn.set, 100); const calm = !sim.heard.length;
    force(sim, (g) => { g.turn.c = c.c; g.turn.n = 2; g.phase = 'find'; g.clock = { id: 'x', ms: 3000 }; });
    const tb = sim.p('a'), red = tb.game.reduce; tb.game = Object.assign({}, tb.game, { reduce: (b, ev, ctx) => (ev.t === 'forfeit' ? b : red(b, ev, ctx)) });
    sim.bot('a').guesserStep = () => {}; sim.until(() => sim.board('a').phase === 'show', 100);
    force(sim, (g) => { Object.assign(g.turn, { zone: z, what: 'own+own', salt: c.salt, ok: true, who: {}, got: { a: 2 }, fin: ['a'] }); });
    sim.until(() => turnIs(sim, 'c', 2, 'tally'), 400);
    ok(calm && sim.board('c').turn.pts.a === 3 && sim.bot('b').warn === 'swap' && says(sim), 'the scorekeeper puts its own answer in place of the Changer\'s: the Changer\'s copy and every other one warn', [calm, sim.board('c').turn.pts, warns(sim)]);
  }
  // the hunt is opened a second time when the zones are known
  {
    const sim = game(); to(sim, 2, 'find'); sim.bots.see = {}; cut(sim); sim.until(() => sim.board('a').turn.ok, 200);
    const calm = !sim.heard.length, zs = SC.split(sim.board('a').turn.zone);
    force(sim, (g) => { g.phase = 'find'; Object.assign(g.turn, { ok: false, zone: null, salt: null, what: null, end: '' }); g.clock = { id: 'again', ms: 25000 }; });
    sim.step(600); sim.bot('a').tap(zs[0]); sim.step(1500);
    ok(calm && says(sim, 'jump') && !sim.board('b').turn.got.a, 'the hunt is opened again after the zones were shown: every honest copy warns, and the Changer\'s device answers no tap', [calm, sim.board('b').turn.got, warns(sim)]);
  }
  // whose turn it is
  const deals = {
    'makes itself the Changer again while people get ready': (sim) => { to(sim, 2, 'ready'); force(sim, (g) => { g.turn.changer = 'a'; g.turn.guessers = ['b', 'c', 'd']; g.held = { a: 1, b: 0, c: 0, d: 0 }; g.last = 'a'; }); },
    'deals itself the next turn': (sim) => { to(sim, 1, 'tally'); force(sim, (g) => { g.held.a = -1; g.last = null; }); to(sim, 2, 'ready'); },
    'gives everybody one turn more': (sim) => { to(sim, 1, 'tally'); force(sim, (g) => { g.laps = 2; }); to(sim, 2, 'ready'); },
    'takes a player out of a hunt that is on': (sim) => { to(sim, 2, 'find'); force(sim, (g) => { g.turn.guessers = ['a', 'd']; }); }
  };
  for (const how in deals) {
    const sim = game(); deals[how](sim); sim.step(1500);
    ok(says(sim, 'deal'), 'a scorekeeper that ' + how + ': every honest copy warns', [sim.board('c').turn.changer, warns(sim)]);
  }
  // what only the player concerned can know: that player's copy says so, the others stay quiet
  const own = {
    'leaves a player out of the next turn': ['c', 'deal', (sim) => { to(sim, 1, 'tally'); const tb = sim.p('a'), red = tb.game.reduce; tb.game = Object.assign({}, tb.game, { reduce: (b, ev, ctx) => red(b, ev, Object.assign({}, ctx, { players: ctx.players.map((p) => (p.id === 'c' ? Object.assign({}, p, { here: false }) : p)) })) }); to(sim, 2, 'look'); }],
    'turns a vote round': ['c', 'counted', (sim) => { to(sim, 2, 'find'); sim.bots.see = { c: 'fair' }; cut(sim); sim.until(() => sim.board('a').turn.see.c, 200); force(sim, (g) => { g.turn.see = { c: 'cant', a: 'cant' }; }); cut(sim); sim.until(() => turnIs(sim, 'c', 2, 'tally'), 200); }],
    'votes for a player who did not': ['c', 'counted', (sim) => { to(sim, 2, 'find'); sim.bots.see = {}; cut(sim); sim.until(() => sim.board('a').turn.ok, 200); force(sim, (g) => { g.turn.see.c = 'cant'; }); cut(sim); sim.until(() => turnIs(sim, 'c', 2, 'tally'), 200); }],
    'does not count a player who is here': ['c', 'counted', (sim) => { to(sim, 2, 'find'); cut(sim); const tb = sim.p('a'), here = tb.isHere; tb.isHere = function (id) { return id !== 'c' && here.call(this, id); }; sim.until(() => turnIs(sim, 'c', 2, 'tally'), 400); }],
    'says that the opened answer was wrong': ['b', 'early', (sim) => { to(sim, 2, 'find'); const tb = sim.p('a'), red = tb.game.reduce; tb.game = Object.assign({}, tb.game, { reduce: (b, ev, ctx) => red(b, ev.t === 'reveal' ? Object.assign({}, ev, { salt: 'x' }) : ev, ctx) }); cut(sim); sim.until(() => turnIs(sim, 'b', 2, 'tally'), 200); }],
    'says that the Changer\'s device restarted': ['b', 'early', (sim) => { to(sim, 2, 'find'); force(sim, (g) => { Object.assign(g.turn, { gone: 'restart', done: true, pts: {}, cnt: [] }); g.phase = 'tally'; g.clock = { id: 'v', ms: 5000 }; }); sim.step(1000); }]
  };
  for (const how in own) {
    const [who, w, run] = own[how], sim = game();
    run(sim);
    ok(sim.bot(who).warn === w && others(sim).every((id) => id === who || !sim.bot(id).warn), 'a scorekeeper that ' + how + ': that player\'s copy says so', [sim.board('b').turn && sim.board('b').turn.gone, warns(sim)]);
  }
  // a player counted twice, for one more point for the Changer; the end of the game while turns are left
  {
    const sim = game(); to(sim, 1, 'find'); sim.p('a').game = Object.assign({}, sim.p('a').game, { reduce: (b, ev, ctx) => { const was = b.phase, g = SC.game.reduce(b, ev, ctx); if (was === 'show' && g.phase === 'tally' && !g.turn.gone) { g.turn.cnt = g.turn.cnt.concat(['b', 'b']); g.turn.pts.a += 2; g.scores.a += 2; } return g; } });
    cut(sim); sim.until(() => turnIs(sim, 'b', 1, 'tally'), 300);
    ok(sim.board('b').turn.pts.a === 5 && says(sim, 'scores'), 'a missed change counted three times for one player: every honest copy warns', [sim.board('b').turn.pts, warns(sim)]);
    for (const note of ['', 'few']) {
      const s2 = game(); to(s2, 1, 'tally'); const calm = !s2.heard.length; force(s2, (g) => { g.phase = 'over'; g.turn = null; g.note = note; delete g.clock; }); s2.step(1500);
      ok(calm && says(s2, 'early'), 'the game is ended while others have their turn to come (' + (note || 'no reason given') + '): each of them is told', [calm, warns(s2)]);
    }
  }
  // a modified Changer whose closing message does not fit its own answers: the text blames nobody, and no points move
  {
    const sim = game(); to(sim, 2, 'find'); sim.bot('c').tap(sim.right()[0]); sim.step(1200); const send = sim.p('b').send;
    sim.p('b').send = function (e) { return send.call(this, e.t === 'reveal' ? Object.assign({}, e, { miss: 'x', fin: 7, who: null }) : e); };
    cut(sim); sim.until(() => turnIs(sim, 'c', 2, 'tally'), 400);
    ok(sim.board('c').turn.pts.c === 1 && sim.bot('c').warn === 'told', 'a Changer whose device closes the hunt with nonsense: the finds stay, and the copies say that the two do not agree', [sim.board('c').turn.pts, warns(sim)]);
  }
  // the scorekeeper's board calls a right tap wrong before the Changer's answer is read: the Changer's own answer counts
  {
    const sim = game(); to(sim, 2, 'find');
    const r = sim.right(), kc = sim.bot('c'); kc.tap(r[0]); kc.answer(kc.taps[0], 'miss'); sim.step(1200);
    ok(kc.found().length === 1 && kc.misses().length === 0, 'an answer guessed from the board is put right by the Changer\'s own answer', [kc.found(), kc.misses()]);
  }
  // an answer that reaches the scorekeeper just after the time was up still counts: the Changer gave it before opening
  {
    const sim = game(); to(sim, 2, 'find');
    const r = sim.right(), ch = sim.bot('b'), real = ch.changerStep; ch.changerStep = () => {};
    sim.bot('c').tap(r[0]); sim.step(600); ch.gave.c = { hit: [r[0]], miss: 0 }; ch.judged.c = 1;
    cut(sim); sim.run(100, 50);
    const shut = sim.board('a').phase === 'show';                    // the scorekeeper's clock has run out ...
    sim.p('b').send({ t: 'v', key: sim.board('b').turn.key, to: 'c', n: 1, r: 'hit', at: 100 });   // ... when the answer comes
    sim.step(300); ch.changerStep = real;
    sim.until(() => sim.board('b').turn.ok, 100);
    sim.p('b').send({ t: 'v', key: sim.board('b').turn.key, to: 'd', n: 1, r: 'hit', at: 100 });
    sim.until(() => turnIs(sim, 'c', 2, 'tally'), 400);
    ok(shut && sim.board('c').turn.got.c === 1 && sim.board('c').turn.pts.c === 1 && sim.board('c').turn.who.c.length === 1 && quiet(sim), 'a find answered at the last moment counts, and no copy warns', [shut, sim.board('c').turn, warns(sim)]);
    ok(!sim.board('c').turn.got.d, 'an answer sent after the opening does not');
  }
  // an honest game stays quiet: the scorekeeper leaves while the points are shown, someone sleeps through the end of a turn, someone comes late, a second game
  {
    const sim = room(['a', 'b', 'c', 'd']); sim.step(3000); sim.p('b').send({ t: 'cfg', k: 'laps', v: 1 }); sim.p('b').send({ t: 'start' });
    sim.bots.taps = { b: RR(20000), c: [{ at: 15000, z: 'wrong' }, { at: 15000, z: 'right' }], d: RR(3000) }; sim.bots.see = { b: 'fair', c: 'cant', d: 'fair' };
    to(sim, 2, 'tally'); sim.leave('a'); sim.step(1500);
    sim.join('e'); to(sim, 3, 'find', sim.p('b').view().scorekeeper); sim.freeze('d'); sim.step(9000); cut(sim, sim.p('b').view().scorekeeper); sim.until(() => turnIs(sim, 'b', 4, 'ready') || sim.board('b').phase === 'over', 400); sim.thaw('d');
    sim.until(() => all(sim, (b) => b.phase === 'over'), 3000);
    const w1 = Object.keys(sim.tables).map((id) => sim.bot(id).warn), n1 = sim.board('b').log.length;
    sim.p('c').send({ t: 'start' }); to(sim, 2, 'find', sim.p('b').view().scorekeeper);
    ok(n1 >= 3 && sim.board('b').gid === 2 && all(sim, (b, id) => !sim.bot(id).warn) && w1.every((w) => !w), 'an honest game with a new scorekeeper, a late joiner, a phone asleep at the end of a turn and a second game: no copy warns', [n1, w1, warns(sim)]);
  }
}

// ---------------------------------------------------------------- honest games never warn ----
{
  const on = (sim, fn, max) => sim.until(fn, max || 1500), sk = (sim) => Object.values(sim.tables)[0].view().scorekeeper;
  const any = (sim) => sim.board(sk(sim)), at = (sim, no, phase) => on(sim, () => { const b = any(sim); return b && b.turn && b.turn.no === no && b.phase === phase; });
  const mixed = { a: RR(18000), b: [{ at: 20000, z: 'wrong' }, { at: 20000, z: 'right' }], c: RR(9000), d: [{ at: 15000, z: 'wrong' }, { at: 15000, z: 'wrong' }, { at: 15000, z: 'right' }], e: RR(3000) };
  const start = (names, laps) => { const sim = room(names); sim.step(3000); sim.p(names[0]).send({ t: 'cfg', k: 'laps', v: laps }); sim.p(names[1]).send({ t: 'start' }); sim.bots.taps = mixed; sim.bots.see = { a: 'fair', b: 'cant', c: 'fair', d: 'fair', e: 'fair' }; return sim; };
  const quietAll = (sim, what) => ok(any(sim).phase === 'over' && any(sim).log.length > 0 && SC.sums(any(sim)) && !sim.heard.length, 'an honest game, ' + what + ': no copy ever warned', [any(sim).phase, any(sim).log.length, sim.heard]);
  { // someone late, a guesser gone in mid-hunt, a guesser who gives up the seat and sits down again, a reload just after voting
    const s = start(['a', 'b', 'c', 'd'], 1); at(s, 1, 'find'); s.join('e'); at(s, 1, 'show'); on(s, () => any(s).turn.see.d || any(s).phase !== 'show', 200); s.reload('d');
    at(s, 2, 'find'); s.watch('c'); s.step(2500); s.sit('c'); at(s, 3, 'find'); s.leave('a'); on(s, () => any(s).phase === 'over', 3000); quietAll(s, 'with a late joiner, a leaver, a reload after the vote and somebody who sat out for a moment');
  }
  { // the scorekeeper leaves while people get ready, in the hunt, while it is shown
    for (const phase of ['ready', 'find', 'show']) { const s = start(['a', 'b', 'c', 'd', 'e'], 1); at(s, 2, phase); s.leave(sk(s)); on(s, () => any(s).phase === 'over', 3000); quietAll(s, 'the scorekeeper leaves in the step "' + phase + '"'); }
  }
  { // the scorekeeper's device reloads in mid-hunt; the Changer's does too; the scorekeeper gives up the seat; two turns each
    const s = start(['a', 'b', 'c'], 2); at(s, 2, 'find'); s.reload(sk(s)); at(s, 3, 'find'); s.reload(any(s).turn.changer); at(s, 4, 'away'); s.watch(sk(s)); s.step(3000); on(s, () => any(s).phase === 'over', 4000); quietAll(s, 'with reloads of the scorekeeper and the Changer and a scorekeeper who watches instead');
  }
  { // the Changer leaves after the zones were opened; the last taps come at the last moment; then another game
    const s = start(['a', 'b', 'c', 'd'], 1); s.bots.taps = { a: RR(700), c: RR(500), d: [{ at: 300, z: 'right' }] }; s.bots.see = { a: 'fair' }; at(s, 2, 'show'); on(s, () => any(s).turn.ok, 100); s.leave('b'); on(s, () => any(s).phase === 'over', 3000);
    s.p('c').send({ t: 'start' }); on(s, () => any(s).gid === 2 && any(s).phase === 'over', 4000); quietAll(s, 'the Changer leaves after the reveal, taps at the last moment, and a second game');
  }
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
