// Show-Off Showdown rules, tested under node: points and awards, then whole games played by several
// simulated copies over a shared store (party-kit's simulator), with late joiners, leavers and cheats.
globalThis.window = globalThis;
const Party = require('../party-kit/node.js');
require('./content.js'); require('./game.js'); require('./secret.js');
const G = globalThis.SOS, S = Party.secrets;
let pass = 0, fail = 0;
function ok(cond, what, detail) {
  if (cond) { pass++; console.log('PASS ' + what); } else { fail++; console.log('FAIL ' + what + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')); }
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------------------------------------------------------------- content, points, awards ----
{
  const br = G.briefs();
  ok(br.length >= 120 && new Set(br.map((x) => x.id)).size === br.length && br.every((x) => x.text && x.text.length <= 80), 'at least 120 briefs, each with its own id', br.length);
  let h = '';
  h = G.bitSet(h, 0, 135); h = G.bitSet(h, 7, 135); h = G.bitSet(h, 134, 135);
  ok(G.bitHas(h, 0) && G.bitHas(h, 7) && G.bitHas(h, 134) && !G.bitHas(h, 1) && G.bitCount(h, 135) === 3 && G.bitCount(G.bitOr(h, G.bitSet('', 1, 135), 135), 135) === 4, 'used briefs are kept as bits');
  const duel = (v) => ({ b: 1, k: 'duel', d: ['a', 'b'], f: ['a', 'b', 'c', 'd'], t: [], v });
  ok(same(G.points(duel({ c: 0, d: 0, e: 1 })), { a: 4, b: 1, c: 2, d: 2, e: 0 + 0 }) === false && same(G.points(duel({ c: 0, d: 0, e: 1 })), { a: 4, b: 1, c: 2, d: 2 }), 'winner 4, loser 1, every other fetcher 1, voters with the majority 1', G.points(duel({ c: 0, d: 0, e: 1 })));
  ok(same(G.points(duel({ c: 0, d: 1 })), { a: 2, b: 2, c: 1, d: 1 }), 'a tie: 2 each, and no majority point', G.points(duel({ c: 0, d: 1 })));
  ok(same(G.points(duel({})), { a: 1, b: 1, c: 1, d: 1 }) && G.winner(duel({})) === null, 'nobody voted: no winner and no tie, 1 each', G.points(duel({})));
  ok(same(G.points(duel({ e: 1, c: 1 })), { b: 4, a: 1, c: 2, d: 1, e: 1 }), 'a voter who fetched nothing still scores with the majority', G.points(duel({ e: 1, c: 1 })));
  ok(same(G.points(duel({ e: 1 })), { b: 4, a: 1, c: 1, d: 1 }), 'one vote alone decides, but is no majority: no point for it', G.points(duel({ e: 1 })));
  const called = (c, o) => Object.assign(duel({ c: 0, d: 0 }), { c }, o || {});
  ok(same(G.points(called({ a: 'c', b: 'c', d: 'a' })), { c: 3, a: 5, b: 1, d: 2 }), 'one point for being called, however often, in the showdown or not', G.points(called({ a: 'c', b: 'c', d: 'a' })));
  ok(G.points(called({ a: 'c', b: 'c', d: 'c', e: 'c', g: 'c' })).c === 3, 'five calls are worth no more than one: talking wins, not being popular', G.points(called({ a: 'c', b: 'c', d: 'c', e: 'c', g: 'c' })));
  ok(same(G.points(called({ c: 'c', a: 'z' })), G.points(duel({ c: 0, d: 0 }))), 'a call for oneself or for someone who has nothing counts for nothing');
  ok(same(G.points(duel({ a: 0, c: 1, e: 1 })), { b: 4, a: 1, c: 2, d: 1, e: 1 }), 'a vote by a duellist is never counted', G.points(duel({ a: 0, c: 1, e: 1 })));
  ok(same(G.points({ k: 'walk', w: 'a', f: ['a'], t: [] }), { a: 2 }) && same(G.points({ k: 'walk', w: 'a', f: ['a', 'b'], t: [] }), { a: 2, b: 1 }), 'a lone fetcher walks over: 2');
  ok(same(G.points({ k: 'none', f: [], t: [] }), {}), 'nobody fetched: nobody scores');
  ok(same(G.tally([duel({ c: 0, e: 0 }), duel({ c: 1, d: 1 })]), { a: 5, b: 5, c: 4, d: 3, e: 1 }), 'the scores are the rounds added up', G.tally([duel({ c: 0, e: 0 }), duel({ c: 1, d: 1 })]));
  const log = [duel({ c: 0, d: 0 }), duel({ c: 0, d: 0 }), { b: 3, k: 'duel', d: ['c', 'd'], f: ['d', 'c'], t: ['d'], v: { a: 1, b: 1 } }, { b: 4, k: 'walk', w: 'd', f: ['d'], t: ['d'] }];
  const aw = G.awards(log, ['a', 'b', 'c', 'd']);
  ok(aw.length === 2 && aw[0].k === 'tongue' && aw[0].id === 'a' && aw[0].n === 2 && aw[1].k === 'chair' && aw[1].id === 'd', 'two awards: most duels won, most described from the seat', aw);
  const wanted = [{ b: 1, k: 'duel', d: ['a', 'b'], f: ['b', 'a', 'c'], t: [], c: { a: 'c', b: 'a', c: 'a', d: 'a' }, v: { c: 0, d: 0 } }, { b: 2, k: 'duel', d: ['a', 'b'], f: ['b', 'a', 'c'], t: [], c: { a: 'c', b: 'c', c: 'a' }, v: { c: 0, d: 0 } }];
  const aw2 = G.awards(wanted, ['a', 'b', 'c', 'd']);
  ok(aw2.length === 2 && aw2[0].k === 'tongue' && aw2[0].id === 'a' && aw2[1].id !== 'a', 'the two awards go to two people where that is possible', aw2);
  ok(G.awards([], ['a']).length === 0, 'no rounds, no awards');
}

// The screens that only show something are shorter here, so that the whole file stays quick; the rules do not read them.
G.COUNT_MS = 400; G.HOLD_MS = 800; G.CALL_MS = 2500; G.LINEUP_MS = 800;

// ---------------------------------------------------------------- a simulated table ----
function room(names, o) {
  const sim = Party.sim(G, names, Object.assign({ side: [] }, o || {}));
  sim.botOf = {};
  sim.bot = (id) => { const tb = sim.p(id); if (!sim.botOf[id] || sim.botOf[id].p !== tb) sim.botOf[id] = new G.Keeper(tb); return sim.botOf[id]; };
  // call[id] = whom they call | undefined (no call).  What the players do by themselves: got[id] = 'thing' | 'tell' | 'none' | null (no answer); vote[id] = 0 | 1 | null
  sim.bots = { got: {}, call: {}, vote: {}, done: true, next: true };
  sim.sentFor = {};
  sim.step = (ms) => {
    for (let end = sim.t + ms; sim.t < end;) {
      sim.run(100, 50);
      for (const id in sim.tables) {
        if (sim.tables[id].frozen) continue;
        const k = sim.bot(id), v = sim.p(id).view(), b = v.board;
        k.step();
        if (!b || !b.turn || !v.seated) continue;
        const t = b.turn, tag = id + '|' + t.key + '|' + b.phase + '|' + t.n;
        if (sim.sentFor[tag]) continue;
        if (b.phase === 'fetch') { const how = sim.bots.got[id] === undefined ? 'thing' : sim.bots.got[id]; if (how) { sim.sentFor[tag] = 1; k.got(how); } }
        else if (b.phase === 'plead' && sim.bots.done && t.duel[t.sp] === id) { sim.sentFor[tag] = 1; sim.p(id).send({ t: 'done', key: t.key, n: t.n }); }
        else if (b.phase === 'call' && sim.bots.call[id] && k.canCall().includes(sim.bots.call[id])) { sim.sentFor[tag] = 1; k.call(sim.bots.call[id]); }
        else if (b.phase === 'vote') { const c = sim.bots.vote[id] === undefined ? 0 : sim.bots.vote[id]; if (c !== null && !k.cannotVote()) { sim.sentFor[tag] = 1; k.vote(c); } }
        else if (b.phase === 'result' && sim.bots.next && id === b.players[0]) { sim.sentFor[tag] = 1; sim.p(id).send({ t: 'next', key: t.key }); }
      }
    }
  };
  sim.until = (fn, max) => { for (let i = 0; i < (max || 900) && !fn(); i++) sim.step(100); return fn(); };
  sim.ids = () => Object.keys(sim.tables);
  sim.all = (fn) => sim.ids().every((id) => { const b = sim.board(id); return b && fn(b, id); });
  sim.agree = () => sim.ids().every((id) => same(sim.board(id), sim.board(sim.ids()[0])));
  sim.phase = (ph, round) => sim.until(() => sim.all((b) => b.phase === ph && (round == null || b.round === round)));
  sim.start = () => { sim.step(3000); sim.p(sim.ids()[0]).send({ t: 'start' }); };
  return sim;
}
// the rules alone, without a table: for whole nights with many players
function dry(ids) {
  const people = ids.map((id) => ({ id, here: true }));
  const ctx = { players: people, seated: (id) => people.some((p) => p.id === id), name: (id) => id, rand: Math.random };
  const d = { b: G.init(), ev: (ev) => { d.b = G.reduce(d.b, ev, ctx); return d.b; }, time: () => d.ev({ t: '@time' }), leave: (id) => { people.splice(people.findIndex((p) => p.id === id), 1); return d.ev({ t: '@people' }); } };
  // one round up to a phase; call(id) says whom id calls
  d.to = (phase, call) => {
    for (let i = 0; i < 40 && d.b.phase !== phase; i++) {
      const key = d.b.turn && d.b.turn.key;
      if (d.b.phase === 'fetch') people.slice().forEach((p) => d.ev({ t: 'got', from: p.id, key, how: 'thing' }));
      else if (d.b.phase === 'call' && call) { people.slice().forEach((p) => d.ev({ t: 'call', from: p.id, key, id: call(p.id) })); if (d.b.phase === 'call') d.time(); }
      else d.time();
    }
    return d.b;
  };
  d.ev({ t: 'start', from: ids[0] });
  return d;
}
const B = (sim) => sim.board(sim.ids()[0]);

// ---------------------------------------------------------------- a whole game, four players ----
{
  const sim = room(['a', 'b', 'c', 'd']);
  sim.step(3000);
  ok(sim.all((b) => b.phase === 'lobby') && sim.agree(), 'four copies sit at one table');
  sim.bots.next = false; sim.bots.vote = { a: 0, b: 1, c: 1, d: 0 };
  sim.p('b').send({ t: 'start' });
  ok(sim.phase('fetch', 1), 'anyone can start; round 1 opens with a brief on every copy', B(sim).phase);
  ok(B(sim).players.length === 4 && G.briefs()[B(sim).turn.brief], 'all four are dealt in');
  let leak = false, peeked = false, seen = [], duels = [], briefs = [];
  for (let r = 1; r <= 6; r++) {
    ok(sim.phase('vote', r) || B(sim).round === r, 'round ' + r + ': fetch, show and both pleas pass on every copy', [B(sim).phase, B(sim).round]);
    // while the vote is open the board holds commitments only, and no row holds a choice
    sim.until(() => sim.all((b) => b.phase !== 'vote' || Object.keys(b.turn.commits).length === 2), 100);
    if (B(sim).phase === 'vote') { const t = B(sim).turn; if (Object.keys(t.open).length) leak = true; }
    for (const w of sim.wire) if (!seen.includes(w)) { seen.push(w); if (w.row && typeof w.row.d === 'string' && /"t":"open"/.test(w.row.d)) { const bd = sim.board(w.by); if (bd && bd.phase === 'vote') peeked = true; } }
    ok(sim.phase('result', r), 'round ' + r + ': the votes are opened and the result is on every copy', B(sim).phase);
    const b = B(sim), e = b.log[b.log.length - 1];
    duels.push(e.d.slice()); briefs.push(e.b);
    ok(sim.agree() && e.k === 'duel' && Object.keys(e.v).length === 2 && same(b.scores, G.tally(b.log)), 'round ' + r + ': two voted, the scores are the rounds added up, every copy agrees', e);
    ok(e.d.every((id) => e.v[id] === undefined) && Object.keys(e.v).every((id) => e.v[id] === sim.bots.vote[id]), 'round ' + r + ': each vote counted is the one that was cast', e.v);
    sim.p('c').send({ t: 'next', key: b.turn.key });
    if (r < 6) sim.phase('fetch', r + 1);
  }
  ok(!leak && !peeked, 'no vote is opened, on the board or in any row, while the vote is open');
  ok(sim.phase('over'), 'after six rounds: the final score', B(sim).phase);
  const n = {}; duels.forEach((d) => d.forEach((id) => { n[id] = (n[id] | 0) + 1; }));
  ok(same(Object.values(n), [3, 3, 3, 3]), 'those who duelled least go first: after six rounds everyone has duelled three times', n);
  ok(new Set(briefs).size === 6, 'six different briefs', briefs);
  ok(G.awards(B(sim).log, B(sim).players).length >= 1 && sim.ids().every((id) => sim.bot(id).warn === ''), 'awards are given and no copy found a fault', sim.ids().map((id) => sim.bot(id).warn));
  // play again at the same table: none of the first six briefs comes back
  sim.bots.next = true; G.ROUNDS = 2;
  sim.p('a').send({ t: 'start' });
  ok(sim.phase('over', 2) && B(sim).gid === 2, 'Play again runs a second game to the end', [B(sim).phase, B(sim).gid]);
  const again = B(sim).log.map((e) => e.b);
  ok(again.every((i) => !briefs.includes(i)) && new Set(again).size === 2, 'a brief is never shown twice in one night', [briefs, again]);
}

// ---------------------------------------------------------------- three players; a tie; nobody fetches ----
{
  G.ROUNDS = 2;
  const sim = room(['a', 'b', 'c']);
  sim.bots.got = { c: 'none' }; sim.bots.vote = { c: 1 }; sim.bots.next = false;
  sim.start();
  ok(sim.phase('result', 1), 'three can play: two duel, one votes');
  let b = B(sim), e = b.log[0];
  ok(same(e.d, ['a', 'b']) && same(b.scores, { b: 4, a: 1 }), 'the single voter is the judge: the vote decides and pays the judge nothing', b.scores);
  sim.bots.got = { a: 'none', b: 'none', c: 'none' };
  sim.p('a').send({ t: 'next', key: b.turn.key });
  ok(sim.phase('result', 2) && B(sim).log[1].k === 'none' && same(B(sim).scores, b.scores), 'nobody found one: no duel, nobody scores, the game goes on', B(sim).log[1]);
  sim.p('a').send({ t: 'next', key: B(sim).turn.key });
  ok(sim.phase('over'), 'two rounds: over');
  const sim2 = room(['a', 'b', 'c', 'd']);
  sim2.bots.vote = { c: 0, d: 1, a: 0, b: 1 }; sim2.bots.got = { d: 'tell' }; sim2.bots.next = false;
  sim2.start();
  ok(sim2.phase('result', 1), 'four players, the two voters split');
  b = B(sim2); e = b.log[0];
  ok(G.winner(e) === -1 && e.d.every((id) => b.scores[id] === 2) && Object.keys(e.v).every((id) => b.scores[id] === (e.f.includes(id) ? 1 : 0)), 'a tie: 2 each, voters get no majority point', b.scores);
  ok(e.t.length === 1 && e.t[0] === 'd', '"I will describe one" counts as fetched and is noted', e);
  // one fetcher only
  sim2.bots.got = { a: 'none', b: 'thing', c: 'none', d: 'none' };
  sim2.p('a').send({ t: 'next', key: b.turn.key });
  ok(sim2.phase('result', 2) && B(sim2).log[1].k === 'walk' && B(sim2).scores.b === b.scores.b + 2, 'one fetcher only: no duel, a walk-over for 2', B(sim2).log[1]);
}

// ---------------------------------------------------------------- late joiner; a watcher ----
{
  G.ROUNDS = 2;
  const sim = room(['a', 'b', 'c']);
  sim.bots.got = { a: null, b: null, c: null }; sim.bots.next = false;
  sim.start();
  sim.phase('fetch', 1);
  sim.join('e'); sim.step(2500);
  ok(sim.all((b) => b.phase === 'fetch' && !b.players.includes('e')) && sim.board('e').turn.brief >= 0, 'a late joiner sees the round at once and is not dealt into it');
  sim.p('e').send({ t: 'got', key: B(sim).turn.key, how: 'thing' }); sim.step(1000);
  ok(!B(sim).turn.got.some((g) => g.id === 'e'), 'a late joiner cannot answer in the round they watch');
  sim.bots.got = {};
  ok(sim.phase('vote', 1), 'the round goes on');
  ok(sim.bot('e').cannotVote() === 'watch' && !sim.bot('e').vote(0), 'and the late joiner has no vote in it');
  sim.phase('result', 1);
  sim.p('a').send({ t: 'next', key: B(sim).turn.key });
  ok(sim.phase('fetch', 2) && B(sim).players.includes('e'), 'the late joiner is dealt in at the next round', B(sim).players);
  // "Watch instead": a watcher's taps do nothing
  sim.phase('vote', 2);
  const sim3 = room(['a', 'b', 'c', 'd']);
  sim3.bots.got = { a: null, b: null, c: null, d: null }; sim3.bots.next = false;
  sim3.start(); sim3.phase('fetch', 1);
  sim3.watch('d'); sim3.step(1500);
  sim3.p('d').send({ t: 'got', key: B(sim3).turn.key, how: 'thing' }); sim3.step(1000);
  ok(!B(sim3).turn.got.some((g) => g.id === 'd'), 'a watcher\'s answer is not taken');
  sim3.bots.got = {};
  ok(sim3.phase('result', 1) && !B(sim3).log[0].f.includes('d'), 'the round ends without waiting for the watcher', B(sim3).log[0]);
}

// ---------------------------------------------------------------- leavers ----
{
  G.ROUNDS = 2;
  // a player the fetch waits for leaves; a voter leaves before voting
  let sim = room(['a', 'b', 'c', 'd', 'e']);
  sim.bots.got = { e: null }; sim.bots.vote = { d: null, c: 1 }; sim.bots.next = false;
  sim.start(); sim.phase('fetch', 1); sim.step(1500);
  ok(B(sim).phase === 'fetch' && B(sim).turn.got.length === 4, 'the fetch waits for the one who has not answered');
  sim.leave('e');
  ok(sim.until(() => sim.all((b) => b.phase !== 'fetch'), 60), 'that player leaves: the fetch ends in the same pass', B(sim).phase);
  sim.phase('vote', 1); sim.step(1500);
  ok(B(sim).phase === 'vote' && Object.keys(B(sim).turn.commits).length === 1, 'the vote waits for the second voter');
  sim.leave('d');
  ok(sim.phase('result', 1) && same(B(sim).log[0].v, { c: 1 }), 'a voter leaves in mid-round: the votes that are in are counted', B(sim).log[0]);
  // a duellist leaves during the pleas: another who has one steps in, whichever of the two it was and whoever was speaking
  for (const [who, when] of [[0, 1], [1, 1], [0, 2], [1, 2]]) {
    const d = dry(['a', 'b', 'c', 'd', 'e']);
    d.to('plead'); if (when === 2) d.time();
    const was = d.b.turn.duel.slice(), sp = d.b.turn.sp, clock = d.b.clock.id;
    d.leave(was[who]);
    const t = d.b.turn;
    ok(d.b.phase === 'plead' && t.duel[1 - who] === was[1 - who] && ['a', 'b', 'c', 'd', 'e'].includes(t.duel[who]) && t.duel[who] !== was[who] && same(t.sub, { id: t.duel[who], of: was[who] }) && t.sp === sp && (d.b.clock.id !== clock) === (who === sp),
      'plea ' + when + ' of 2, duellist ' + (who + 1) + ' leaves: another one steps in, the other keeps the place, and only a new speaker gets a new clock', [d.b.phase, t]);
    const heard = [d.b.turn.duel[d.b.turn.sp]];
    while (d.time().phase === 'plead') heard.push(d.b.turn.duel[d.b.turn.sp]);
    ok(heard.includes(t.duel[who]) && d.b.phase === 'vote', 'the stand-in pleads, then the vote opens', heard);
  }
  sim = room(['a', 'b', 'c', 'd', 'e']);
  sim.bots.done = false; sim.bots.next = false;
  sim.start(); sim.phase('plead', 1);
  let d = B(sim).turn.duel.slice();
  sim.leave(d[0]);
  ok(sim.until(() => sim.all((b) => b.phase === 'plead' && b.turn.duel[0] !== d[0] && b.turn.duel[1] === d[1]), 40), 'on every copy the stand-in takes the place', [B(sim).phase, B(sim).turn.duel]);
  sim.bots.done = true;
  ok(sim.phase('result', 1) && B(sim).log[0].k === 'duel' && Object.keys(B(sim).log[0].v).length === 2, 'and the round has its vote', B(sim).log[0]);
  // the same by "Watch instead"; that person does not come back as a stand-in in the same round
  sim = room(['a', 'b', 'c', 'd']);
  sim.bots.done = false; sim.bots.next = false;
  sim.start(); sim.phase('plead', 1);
  d = B(sim).turn.duel.slice();
  sim.watch(d[1]); sim.step(1500);
  ok(B(sim).phase === 'plead' && !B(sim).turn.duel.includes(d[1]), 'a duellist taps Watch instead in mid-plea: another one steps in', B(sim).turn.duel);
  // both go, one after the other, and nobody else has one: only then is there no duel
  sim = room(['a', 'b', 'c', 'd']);
  sim.bots.done = false; sim.bots.next = false; sim.bots.got = { c: 'none', d: 'none' };
  sim.start(); sim.phase('plead', 1); d = B(sim).turn.duel;
  sim.leave(d[0]);
  ok(sim.phase('result', 1) && B(sim).log[0].k === 'walk' && B(sim).log[0].w === d[1] && B(sim).scores[d[1]] === 2, 'a duellist leaves and nobody else has one: the other wins without a duel, 2', B(sim).log[0]);
  // a duellist leaves while the room votes: both have pleaded, so the vote stands
  sim = room(['a', 'b', 'c', 'd', 'e']);
  sim.bots.next = false; sim.bots.vote = { a: 1, b: 1, c: 1, d: null, e: null };
  sim.start(); sim.phase('vote', 1); sim.step(600); d = B(sim).turn.duel;
  sim.leave(d[1]); sim.step(1500);
  ok(B(sim).phase === 'vote' && same(B(sim).turn.duel, d), 'a duellist leaves during the vote: the vote goes on', B(sim).phase);
  sim.bots.vote = { a: 1, b: 1, c: 1, d: 1, e: 1 };
  ok(sim.phase('result', 1) && B(sim).log[0].k === 'duel' && Object.keys(B(sim).log[0].v).length === 3 && G.winner(B(sim).log[0]) === 1, 'and its result counts', B(sim).log[0]);
  // the speaker goes away (a locked phone) for 15 s
  sim = room(['a', 'b', 'c', 'd']);
  sim.bots.done = false; sim.bots.next = false;
  sim.start(); sim.phase('plead', 1);
  const d2 = B(sim).turn.duel.slice(), t0 = sim.t;
  // only when the speaker is not the scorekeeper is this the 15 s rule alone
  const speaker = d2[0];
  sim.freeze(speaker);
  const others = () => sim.ids().filter((id) => id !== speaker);
  ok(sim.until(() => others().every((id) => sim.board(id).phase === 'plead' && !sim.board(id).turn.duel.includes(speaker) || sim.board(id).turn.n >= 2), 400), 'the speaker is away: the turn does not hang, somebody else speaks', [sim.board(others()[0]).phase, sim.t - t0]);
  sim.thaw(speaker);
  // falling to two players
  sim = room(['a', 'b', 'c']);
  sim.bots.got = { a: null, b: null, c: null };
  sim.start(); sim.phase('fetch', 1);
  sim.leave('c');
  ok(sim.phase('over') && B(sim).note === 'few', 'falling to two players: the game ends with the scores so far and says why', [B(sim).phase, B(sim).note]);
  ok(same(B(sim).left, ['c']), 'the final board knows who had left', B(sim).left);
  sim.p('a').send({ t: 'start' }); sim.step(1500);
  ok(B(sim).phase === 'over', 'two cannot start a game');
  sim.join('f'); sim.step(2500); sim.bots.got = {};
  sim.p('a').send({ t: 'start' });
  ok(sim.phase('fetch', 1) && B(sim).players.length === 3, 'a third person arrives: Play again works', B(sim).players);
}

// ---------------------------------------------------------------- the room calls people up ----
{
  // six players; a is always called and always voted for, whichever side a stands on
  G.ROUNDS = 6;
  const six = ['a', 'b', 'c', 'd', 'e', 'f'];
  let sim = room(six);
  sim.bots.next = false; sim.bots.call = { b: 'a', c: 'a', d: 'a', e: 'a', f: 'a', a: 'c' };
  sim.start();
  const up = {}; let allCould = true, second = true;
  for (let r = 1; r <= 6; r++) {
    sim.phase('call', r);
    if (!six.every((id) => sim.bot(id).canCall().length === 5 || B(sim).turn.calls[id] || sim.bot(id).callee())) allCould = false;
    const before = Object.assign({}, B(sim).duels);
    sim.phase('lineup', r);
    const t = B(sim).turn;
    if (t.duel[0] !== 'a' || t.why[0] !== 'room') second = false;
    // the second place: c, whom a calls, until one place a round is needed for those who were never up
    { const never = six.filter((x) => x !== 'a' && !before[x]), must = never.length >= 7 - r; if (must ? !never.includes(t.duel[1]) : t.duel[1] !== 'c') second = false; }
    t.duel.forEach((id) => { up[id] = (up[id] | 0) + 1; });
    sim.bots.vote = {}; six.forEach((id) => { sim.bots.vote[id] = t.duel.indexOf('a'); });
    sim.phase('result', r);
    if (r === 1) ok(B(sim).scores.a === 5 && B(sim).scores[t.duel[1]] >= 1, 'called by five and winning: 1 for the calls and 4 for the win', B(sim).scores);
    sim.p('a').send({ t: 'next', key: B(sim).turn.key });
  }
  ok(allCould, 'everyone in the round has somebody to call, every round');
  ok(second, 'the two whom most want to hear go up, as long as the rounds left are enough for those who were never up', up);
  const rank = Party.scores.rank(B(sim).scores, six);
  ok(sim.phase('over') && rank[0].id === 'a' && rank[1].pts < rank[0].pts, 'always called and always voted for: that player wins the night, alone', B(sim).scores);
  ok(six.every((id) => up[id] >= 1), 'and all six have been up at least once', up);

  // the first tap counts, not oneself, not one who has nothing, not a watcher; all in ends the phase early
  G.ROUNDS = 2;
  sim = room(['a', 'b', 'c', 'd', 'e']); sim.bots.next = false; sim.bots.got = { e: 'none' };
  sim.start(); sim.phase('call', 1);
  let t = B(sim).turn;
  ok(same(sim.bot('a').canCall(), ['b', 'c', 'd']) && same(sim.bot('e').canCall(), ['a', 'b', 'c', 'd']), 'on offer: the others who have one, also for someone who has nothing', sim.bot('a').canCall());
  sim.p('a').send({ t: 'call', key: t.key, id: 'a' }); sim.p('b').send({ t: 'call', key: t.key, id: 'e' }); sim.p('c').send({ t: 'call', key: '1.9', id: 'a' });
  sim.p('d').send({ t: 'call', key: t.key, id: 'c' }); sim.p('d').send({ t: 'call', key: t.key, id: 'b' });
  sim.step(700);
  ok(B(sim).phase === 'call' && same(B(sim).turn.calls, { d: 'c' }), 'a call for oneself, for someone with nothing, or for another round is ignored; the first tap is final', B(sim).turn.calls);
  const t1 = sim.t;
  sim.bot('a').call('c'); sim.bot('b').call('d'); sim.bot('c').call('d'); sim.bot('e').call('c');
  ok(sim.phase('lineup', 1) && sim.t - t1 < 1500, 'everyone has called: no waiting for the clock', sim.t - t1);
  ok(same(B(sim).turn.duel, ['c', 'd']) && same(B(sim).turn.why, ['room', 'room']), 'the two most called go up', B(sim).turn.duel);
  // a duellist goes: the most-called of the others steps in
  sim.bots.done = false; sim.phase('plead', 1); sim.leave('c');
  ok(sim.until(() => sim.all((b) => b.turn && b.turn.duel[0] !== 'c'), 40) && B(sim).phase === 'plead', 'the most-called one leaves: somebody else steps in', B(sim).turn.duel);

  // two who have one: no calling, both go up after five seconds
  sim = room(['a', 'b', 'c', 'd']); sim.bots.next = false; sim.bots.got = { c: 'none', d: 'none' };
  sim.start(); sim.phase('call', 1);
  ok(!B(sim).turn.pick && sim.ids().every((id) => sim.bot(id).canCall().length === 0), 'only two have one: nothing to choose');
  sim.phase('lineup', 1);
  ok(same(B(sim).turn.duel.slice().sort(), ['a', 'b']) && same(B(sim).turn.why, ['turn', 'turn']), 'both go up', B(sim).turn);

  // eight players, one always called: nobody who fetched is left out all night
  G.ROUNDS = 6;
  for (const n of [5, 6, 7, 8, 12]) {
    const ids = 'abcdefghijkl'.slice(0, n).split(''), d = dry(ids), had = {};
    for (let r = 1; r <= 6; r++) { d.to('result', (id) => (id === 'a' ? 'b' : 'a')); d.b.log[r - 1].d.forEach((id) => { had[id] = (had[id] | 0) + 1; }); d.time(); }
    ok(d.b.phase === 'over' && d.b.log.length === 6 && ids.every((id) => had[id] >= 1), n + ' players, one of them always called: everyone has been up', had);
    ok(JSON.stringify(d.b).length < 9000, n + ' players: the board stays small to the end', JSON.stringify(d.b).length);
  }
  ok(sim.ids().every((id) => sim.bot(id).warn === ''), 'no copy found a fault');
}

// ---------------------------------------------------------------- the scorekeeper leaves; reloads ----
{
  G.ROUNDS = 2;
  for (const ph of ['fetch', 'vote']) {
    const sim = room(ph === 'fetch' ? ['a', 'b', 'c', 'd'] : ['a', 'b', 'c', 'd', 'e']);
    sim.bots.next = false; sim.bots.done = ph !== 'plead';
    if (ph === 'fetch') sim.bots.got = { a: 'thing', b: 'thing', c: null, d: null, e: null }; else sim.bots.got = { a: 'none' };
    sim.bots.vote = { a: null, d: 1, e: null };
    sim.start(); sim.phase(ph, 1); sim.step(ph === 'vote' ? 600 : 300);
    const term = sim.p('b').view().term;
    sim.leave('a');
    sim.bots.got = {}; sim.bots.vote = { b: 1, c: 1, d: 1, e: 1 }; sim.bots.done = true;
    ok(sim.phase('result', 1) && sim.all((b) => same(b.scores, G.tally(b.log))) && sim.agree() && sim.p('b').view().term > term && sim.ids().every((id) => sim.p(id).view().scorekeeper === 'b'),
      'the scorekeeper leaves during ' + ph + ': the next seat carries the round to its result from the board alone', [B(sim).phase, B(sim).log]);
    if (ph !== 'fetch') ok(same(B(sim).log[0].d, ['b', 'c']) && same(B(sim).log[0].v, { d: 1, e: 1 }), 'during ' + ph + ': votes cast before and after the take-over are both counted', B(sim).log[0]);
  }
  // the device that started the table reloads in mid-round; a voter reloads after voting
  const sim = room(['a', 'b', 'c', 'd']);
  sim.bots.next = false; sim.bots.got = { a: null, b: null, c: null, d: null };
  sim.start(); sim.phase('fetch', 1);
  sim.reload('a'); sim.step(6000);
  sim.bots.got = {}; sim.bots.vote = { a: 1, b: 1, c: 1, d: null };
  ok(sim.phase('vote', 1), 'a reload in mid-round: the game goes on, and the reloaded copy plays', B(sim).phase);
  sim.until(() => Object.keys(B(sim).turn.commits).length === 1, 60);
  const voter = Object.keys(B(sim).turn.commits)[0];
  sim.reload(voter); sim.step(1000);
  ok(sim.phase('result', 1) && same(B(sim).log[0].v, {}) && G.winner(B(sim).log[0]) === null, 'a voter who reloads loses the sealed vote: it counts as no answer, nothing hangs', B(sim).log[0]);
}

// ---------------------------------------------------------------- cheats ----
{
  G.ROUNDS = 2;
  const sim = room(['a', 'b', 'c', 'd', 'e']);
  sim.bots.next = false; sim.bots.vote = { a: null, b: null, c: null, d: null, e: null };
  sim.start(); sim.phase('vote', 1);
  const t = B(sim).turn, vs = B(sim).players.filter((id) => !t.duel.includes(id)), [v1, v2, v3] = vs;
  // a duellist votes for themselves
  const cc = S.commitValue(G.ballot(t.key, t.duel[0], 0));
  sim.p(t.duel[0]).send({ t: 'vote', key: t.key, c: cc.c });
  // a voter opens before the vote is closed, votes twice, and later opens a choice they did not commit to
  const c1 = S.commitValue(G.ballot(t.key, v1, 0)), c1b = S.commitValue(G.ballot(t.key, v1, 1));
  sim.p(v1).send({ t: 'vote', key: t.key, c: c1.c });
  sim.p(v1).send({ t: 'open', key: t.key, v: 0, s: c1.salt });
  sim.p(v1).send({ t: 'vote', key: t.key, c: c1b.c });
  sim.step(1500);
  ok(!B(sim).turn.commits[t.duel[0]] && B(sim).turn.commits[v1] === c1.c && !B(sim).turn.open[v1] && B(sim).phase === 'vote', 'a duellist cannot vote; a second vote and an early opening are ignored', B(sim).turn);
  sim.bot(v2).vote(1); sim.bot(v3).vote(1);
  sim.phase('open', 1);
  sim.p(v1).send({ t: 'open', key: t.key, v: 1, s: c1.salt });
  ok(sim.phase('result', 1) && B(sim).turn.bad.includes(v1) && same(B(sim).log[0].v, { [v2]: 1, [v3]: 1 }), 'a vote changed after the commitment is thrown out and shown as such', [B(sim).turn.bad, B(sim).log[0].v]);
  ok(sim.ids().every((id) => sim.bot(id).warn === ''), 'honest copies see nothing wrong in that round');
  ok(!S.checkValue(c1.c, c1.salt, G.ballot('1.2', v1, 0)) && S.checkValue(c1.c, c1.salt, G.ballot(t.key, v1, 0)), 'a seal belongs to its round: it does not open in another one');

  // a modified scorekeeper adds points for itself
  const sk = sim.p('b').view().scorekeeper, honest = sim.ids().filter((id) => id !== sk);
  const real = G.reduce;
  sim.p(sk).game = Object.assign({}, G, { reduce: (b, ev, ctx) => { const nb = real(b, ev, ctx); if (nb.phase === 'result' && nb.round === 2) nb.scores[sk] = (nb.scores[sk] | 0) + 50; return nb; } });
  sim.bots.vote = {};
  sim.p(v1).send({ t: 'next', key: B(sim).turn.key });
  sim.until(() => honest.every((id) => sim.board(id).phase === 'result' && sim.board(id).round === 2));
  sim.step(500);
  ok(honest.every((id) => sim.bot(id).warn === 'scores'), 'a scorekeeper that writes itself 50 points: every other copy sees that the scores do not follow from the rounds', honest.map((id) => sim.bot(id).warn));

  // a modified scorekeeper invents a vote for a player
  const s2 = room(['a', 'b', 'c', 'd']);
  s2.bots.next = false; s2.bots.vote = { a: 0, b: 0, c: 0, d: null };
  s2.start(); s2.phase('fetch', 1);
  s2.p('a').game = Object.assign({}, G, { reduce: (b, ev, ctx) => {
    const nb = real(b, ev, ctx);
    if (nb.phase === 'open' && nb.turn) for (const id of nb.players) if (!nb.turn.duel.includes(id) && !nb.turn.commits[id] && id !== 'a') { const fake = S.commitValue(G.ballot('1.1', id, 1)); nb.turn.commits[id] = fake.c; nb.turn.open[id] = { v: 1, s: fake.salt }; }
    return nb;
  } });
  s2.phase('result', 1);
  s2.step(1500);
  const victims = Object.keys(B(s2).log[0].v).filter((id) => s2.bots.vote[id] === null);
  ok(victims.length > 0 && victims.every((id) => s2.bot(id).warn === 'mine') && victims.every((id) => (s2.board('b').turn.protest || []).includes(id)), 'a vote invented for a player: that player\'s copy sees it and tells the table', [victims, B(s2).turn.protest]);
}

{
  // a guest who does not keep score copies the seal of another voter from the board, waits for the opening and sends the same
  G.ROUNDS = 2;
  const sim = room(['a', 'b', 'c', 'd', 'e']);
  sim.bots.next = false; sim.bots.got = { a: 'none', b: 'none', e: 'none' }; sim.bots.vote = { a: 0, b: 0, e: null };
  sim.start(); sim.phase('vote', 1);
  sim.until(() => sim.board('e').turn.commits.b); const key = sim.board('e').turn.key;
  sim.p('e').send({ t: 'vote', key, c: sim.board('e').turn.commits.b });
  let o = null; sim.until(() => { const t = sim.board('e').turn; o = o || t.open.b || (sim.p('e').recent('b').find((x) => x.t === 'open' && x.key === key) || null); return !!o; }, 200);
  sim.p('e').send({ t: 'open', key, v: o && o.v, s: o && o.s });
  sim.phase('result', 1); sim.step(1000);
  const b = B(sim);
  ok(o && b.turn.commits.e === b.turn.commits.b && b.log[0].v.e === undefined && !b.scores.e && b.scores.b === 1 && b.turn.bad.includes('e'), 'a guest who copies another voter\'s seal cannot open it and gets no point', [b.log[0].v, b.scores, b.turn.bad]);
  ok(sim.ids().every((id) => sim.bot(id).warn === ''), 'and no copy accuses the scorekeeper for it');
}

{
  // a modified scorekeeper turns a player's call into another one
  G.ROUNDS = 2;
  const real = G.reduce, sim = room(['a', 'b', 'c', 'd', 'e']);
  sim.bots.next = false; sim.bots.call = { b: 'c', c: 'd', d: 'c', e: 'c', a: 'b' };
  sim.start(); sim.phase('fetch', 1);
  sim.p('a').game = Object.assign({}, G, { reduce: (b, ev, ctx) => { const nb = real(b, ev, ctx); if (nb.turn && nb.turn.calls.e) nb.turn.calls.e = 'a'; return nb; } });
  sim.phase('result', 1); sim.step(1500);
  ok(sim.bot('e').warn === 'mine' && (sim.board('b').turn.protest || []).includes('e'), 'a call that was changed on the board: the one who made it sees it and tells the table', [sim.bot('e').warn, sim.board('b').turn.protest]);
  ok(['b', 'c', 'd'].every((id) => sim.bot(id).warn === 'rules'), 'and the others see that the two who went up are not the ones those calls choose', ['b', 'c', 'd'].map((id) => sim.bot(id).warn));
}

// ---------------------------------------------------------------- a scorekeeper that touches a seal ----
// Only the scorekeeper's copy (a) is modified. c and d go up; the others vote. (Shorter clocks: somebody never votes.)
G.VOTE_MS = 4000; G.OPEN_MS = 3000;
{
  G.ROUNDS = 2;
  const real = G.reduce, honest = ['b', 'c', 'd', 'e'];
  const crooked = (cheat, votes) => {
    const sim = room(['a', 'b', 'c', 'd', 'e']);
    sim.bots.next = false; sim.bots.got = { a: 'none', b: 'none', e: 'none' }; sim.bots.vote = Object.assign({ a: 0, b: 1, e: 1 }, votes || {});
    sim.start(); sim.phase('fetch', 1);
    sim.p('a').game = Object.assign({}, G, { reduce: (b, ev, ctx) => cheat(b, ev, ctx) });
    sim.phase('result', 1); sim.step(700);
    return sim;
  };
  const warns = (sim) => honest.map((id) => sim.bot(id).warn), othersOpen = (b) => b.turn && b.turn.open && b.turn.open.b && b.turn.open.e;
  // puts a fresh seal for a's vote v on the board, already opened
  const reseal = (b, v) => { const c = S.commitValue(G.ballot(b.turn.key, 'a', v)); b.turn.commits.a = c.c; return { t: 'open', from: 'a', key: b.turn.key, v, s: c.salt }; };

  let held = false, sim = crooked((b, ev, ctx) => {
    if (b.phase === 'open' && ev.t === 'open' && ev.from === 'a') { held = true; return b; }
    b = real(b, ev, ctx);
    if (held && b.phase === 'open' && othersOpen(b)) { held = false; b = real(b, reseal(b, 1), ctx); }
    return b;
  });
  ok(B(sim).log[0].v.a === 1 && B(sim).scores.a === 1 && honest.every((id) => sim.bot(id).warn === 'swap'), 'a scorekeeper reads the opened votes and then exchanges its own seal to join the majority: every other copy warns its player', [B(sim).log[0].v, warns(sim)]);

  sim = crooked((b, ev, ctx) => {
    if (b.phase === 'open' && othersOpen(b)) return b;
    b = real(b, ev, ctx);
    if (b.phase === 'result' && b.turn && !b.turn.commits.a) { const o = reseal(b, 1), e = b.log[b.log.length - 1]; b.turn.open.a = { v: 1, s: o.s }; e.v.a = 1; b.scores = G.tally(b.log); }
    return b;
  }, { a: null });
  ok(B(sim).log[0].v.a === 1 && honest.every((id) => sim.bot(id).warn === 'swap'), 'a scorekeeper that never voted adds a seal after the opening: every other copy warns its player', [B(sim).log[0].v, warns(sim)]);

  let step = 0;
  sim = crooked((b, ev, ctx) => {
    if (step === 0 && b.phase === 'vote' && b.turn.commits.b && b.turn.commits.e) { step = 1; b.phase = 'open'; b.clock = { id: 'early', ms: 9000 }; return b; }
    if (step === 1) { if (!(ev.t === 'open' && ev.from !== 'a')) return b; b = real(b, ev, ctx); if (b.phase !== 'result') return b; step = 2; b.log.pop(); b.scores = {}; b.phase = 'vote'; b.turn.end = ''; b.clock = { id: 'again', ms: 2000 }; return b; }
    if (step === 2 && b.phase === 'vote') { step = 3; const o = reseal(b, 1); b.phase = 'open'; b.clock = { id: 'last', ms: 3000 }; return real(b, o, ctx); }
    return real(b, ev, ctx);
  }, { a: null });
  ok(step === 3 && B(sim).log[0].v.a === 1 && honest.every((id) => sim.bot(id).warn), 'a scorekeeper opens the vote early, reads it, and votes afterwards: every other copy warns its player', [step, B(sim).log[0].v, warns(sim)]);

  sim = crooked((b, ev, ctx) => { b = real(b, ev, ctx); if (b.phase === 'result' && b.turn.commits.b) { delete b.turn.commits.b; delete b.turn.open.b; delete b.log[b.log.length - 1].v.b; b.scores = G.tally(b.log); } return b; });
  ok(honest.every((id) => sim.bot(id).warn === 'swap'), 'a scorekeeper that takes a sealed vote away after the opening: every other copy warns its player', warns(sim));
  sim = crooked((b, ev, ctx) => { b = real(b, ev, ctx); if (b.phase === 'result' && b.log[0].v.b !== undefined) { delete b.log[0].v.b; b.scores = G.tally(b.log); } return b; });
  ok(honest.every((id) => sim.bot(id).warn === 'votes'), 'a scorekeeper that does not count an opened vote: every other copy warns its player', warns(sim));
}
{
  // an honest table: someone never votes, a voter leaves after voting, somebody joins and a voter reloads during the opening,
  // and the scorekeeper goes. Nobody is accused, and who did not vote gets nothing for the majority.
  G.ROUNDS = 2;
  for (const who of ['voter leaves', 'scorekeeper leaves', 'voter reloads']) {
    const sim = room(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
    sim.bots.next = false; sim.bots.got = { a: 'none', d: 'none', e: 'none', f: 'none', g: 'none' }; sim.bots.vote = { a: 1, d: 1, e: 1, f: 1, g: null };
    sim.start(); sim.phase('vote', 1);
    sim.until(() => Object.keys(B(sim).turn.commits).length === 4, 60);
    const key = B(sim).turn.key;
    sim.freeze('f');                       // sealed, and too late to open: the opening phase lasts
    sim.until(() => ['b', 'c', 'd', 'e'].every((id) => sim.board(id).phase === 'open'), 200);
    sim.p('g').send({ t: 'vote', key, c: S.commitValue(G.ballot(key, 'g', 1)).c }); sim.p('g').send({ t: 'open', key, v: 1, s: 'x' });
    sim.join('z');
    if (who === 'voter leaves') sim.leave('e'); else if (who === 'scorekeeper leaves') sim.leave('a'); else sim.reload('e');
    ok(sim.until(() => ['b', 'c', 'd', 'g', 'z'].every((id) => sim.board(id) && sim.board(id).phase === 'result'), 400), who + ' during the opening, and somebody joins: the round has its result', sim.board('b').phase);
    sim.step(1500);
    const b = sim.board('b');
    ok(b.log[0].v.g === undefined && !b.turn.commits.g && !b.scores.g && b.scores.d === 1, 'who did not vote in time gets nothing for the majority, whatever they send later', [b.log[0].v, b.scores]);
    ok(['b', 'c', 'd', 'g', 'z'].every((id) => sim.bot(id).warn === ''), 'and no copy accuses anybody', ['b', 'c', 'd', 'g', 'z'].map((id) => sim.bot(id).warn));
  }
}

// ---------------------------------------------------------------- a game that is replaced under the players ----
{
  // Only the scorekeeper's copy (a) is modified. c and d have a thing; a, b and e vote.
  G.ROUNDS = 3;
  const real = G.reduce, honest = ['b', 'c', 'd', 'e'];
  const table = (setup) => {
    const sim = room(['a', 'b', 'c', 'd', 'e']);
    if (setup) setup(sim);
    sim.bots.next = false; sim.bots.got = { a: 'none', b: 'none', e: 'none' }; sim.bots.vote = { a: 0, b: 1, e: 1 };
    sim.start(); sim.phase('fetch', 1);
    return sim;
  };
  const cheat = (sim, f) => { sim.p('a').game = Object.assign({}, G, { reduce: f }); };
  const warns = (sim) => honest.map((id) => sim.bot(id).warn), all = (sim, w) => honest.every((id) => sim.bot(id).warn === w);
  const next = (sim) => sim.p('b').send({ t: 'next', key: sim.board('b').turn.key });
  const forged = (e) => ({ b: e.b, k: 'duel', d: ['a', 'd'], f: ['a', 'c', 'd'], t: [], c: { b: 'a', c: 'a', d: 'a' }, v: { b: 0, e: 0 } });

  // the game number goes up in mid-game and a finished round is written again
  let sim = table(); sim.phase('result', 1); sim.step(500);
  cheat(sim, (b, ev, ctx) => { b = real(b, ev, ctx); if (b.phase === 'fetch' && b.round === 2 && b.gid === 1) { b.gid = 2; b.turn.key = '2.2'; b.log[0] = forged(b.log[0]); b.scores = G.tally(b.log); } return b; });
  next(sim); sim.phase('fetch', 2); sim.step(500);
  ok(B(sim).gid === 2 && B(sim).scores.a === 5 && all(sim, 'jump'), 'a scorekeeper raises the game number in mid-game and writes a finished round again: every other copy warns its player', [B(sim).scores, warns(sim)]);
  sim.bots.next = true; sim.phase('over'); sim.step(500);
  ok(all(sim, 'jump'), 'and the warning stays to the final score', warns(sim));
  sim.p('b').send({ t: 'start' }); sim.phase('fetch', 1); sim.step(500);
  ok(all(sim, ''), 'a new game that starts after the final score starts without a warning', warns(sim));

  // the table gets another name once the votes can be read, and then the scorekeeper exchanges its own seal
  let held = false; sim = table((s) => { s.p('a').sawTerm = 4; });
  cheat(sim, (b, ev, ctx) => { if (b.phase === 'open' && ev.t === 'open' && ev.from === 'a') { held = true; return b; } return real(b, ev, ctx); });
  const A = sim.p('a'), opened = () => A.board.g.phase === 'open' && A.board.g.turn.open.b && A.board.g.turn.open.e;
  sim.until(() => held && opened(), 600);
  A.board.tb = 'othertable'; A.board.from -= 1; A.board.term += 1; A.termAt = sim.t; A.fold(true); A.myKeyRow(); sim.step(300);
  { const g = A.board.g, c = S.commitValue(G.ballot(g.turn.key, 'a', 1)); g.turn.commits.a = c.c; A.board.g = real(g, { t: 'open', from: 'a', key: g.turn.key, v: 1, s: c.salt }, A.ctx()); A.gclock(A.board); A.fold(true); }
  sim.phase('result', 1); sim.step(1000);
  ok(honest.every((id) => sim.p(id).board.tb === 'othertable') && B(sim).log[0].v.a === 1 && all(sim, 'jump'), 'a scorekeeper gives the table another name and then exchanges its own seal: every other copy warns its player', [B(sim).log[0].v, warns(sim)]);

  // the round gets another key for a moment, so that the copies forget the seals
  let step = 0; sim = table();
  cheat(sim, (b, ev, ctx) => {
    if (b.phase === 'open' && ev.t === 'open' && ev.from === 'a') return b;
    if (step === 1 && ev.t === '@time') { step = 2; b.turn.key = '1.1'; b.clock = { id: 'back', ms: 700 }; return b; }
    if (step === 2 && ev.t === '@time') { step = 3; const c = S.commitValue(G.ballot('1.1', 'a', 1)); b.turn.commits.a = c.c; return real(b, { t: 'open', from: 'a', key: '1.1', v: 1, s: c.salt }, ctx); }
    b = real(b, ev, ctx);
    if (step === 0 && b.phase === 'open' && b.turn.open.b && b.turn.open.e) { step = 1; b.turn.key = '1.1x'; b.clock = { id: 'other', ms: 700 }; }
    return b;
  });
  sim.phase('result', 1); sim.step(500);
  ok(step === 3 && B(sim).log[0].v.a === 1 && honest.every((id) => sim.bot(id).warn), 'a scorekeeper gives the round another key for a moment and then exchanges its seal: every other copy warns its player', [step, B(sim).log[0].v, warns(sim)]);

  // rounds nobody played appear in one go; a finished round goes missing
  sim = table();
  cheat(sim, (b, ev, ctx) => { b = real(b, ev, ctx); if (b.phase === 'show' && b.round === 1) { b.log = [forged({ b: 1 }), forged({ b: 2 })]; b.round = 3; b.turn.key = '1.3'; b.scores = G.tally(b.log); } return b; });
  sim.phase('call', 3); sim.step(500);
  ok(B(sim).scores.a === 10 && all(sim, 'jump'), 'rounds that nobody played appear on the board: every other copy warns its player', [B(sim).scores, warns(sim)]);
  sim = table(); sim.phase('result', 1); sim.step(500);
  cheat(sim, (b, ev, ctx) => { b = real(b, ev, ctx); if (b.phase === 'fetch' && b.round === 2) { b.log = []; b.scores = {}; b.round = 1; b.turn.key = '1.1'; } return b; });
  next(sim); sim.phase('fetch', 1); sim.step(500);
  ok(all(sim, 'history'), 'a finished round goes missing: every other copy warns its player', warns(sim));

  // the two names change places, so that every vote counts for the other one: after the votes were read, or in the moment the vote closes
  for (const when of ['open', 'closing']) {
    sim = table(); let done = false;
    cheat(sim, (b, ev, ctx) => { const was = b.phase; b = real(b, ev, ctx); if (!done && (when === 'open' ? b.phase === 'result' : was === 'vote' && b.phase === 'open')) { done = true; b.turn.duel.reverse(); if (b.phase === 'result') { b.log[0].d.reverse(); b.scores = G.tally(b.log); } } return b; });
    sim.phase('result', 1); sim.step(500);
    ok(done && (when === 'open' ? honest.every((id) => sim.bot(id).warn === (['b', 'e'].includes(id) ? 'mine' : 'swap')) : ['b', 'e'].every((id) => sim.bot(id).warn === 'mine')), 'the two names change places ' + (when === 'open' ? 'after the votes were read: every other copy warns its player' : 'in the moment the vote closes: each voter is warned'), [B(sim).log[0], warns(sim)]);
  }

  // a call for the scorekeeper in the name of people who called nobody
  sim = room(['a', 'b', 'c', 'd', 'e']); sim.bots.next = false; sim.bots.call = { b: 'c' };
  sim.start(); sim.phase('fetch', 1);
  cheat(sim, (b, ev, ctx) => { if (b.phase === 'call' && ev.t === '@time') for (const id of ['c', 'd', 'e']) b.turn.calls[id] = 'a'; return real(b, ev, ctx); });
  sim.phase('result', 1); sim.step(1500);
  ok(['c', 'd', 'e'].every((id) => sim.bot(id).warn === 'mine' && (B(sim).turn.protest || []).includes(id)) && sim.bot('b').warn === '', 'calls invented for people who called nobody: each of them is warned and the table is told', [warns(sim), B(sim).turn.protest]);
}
{
  // honest tables: nobody is warned
  G.ROUNDS = 2;
  const quiet = (sim) => sim.ids().every((id) => sim.bot(id).warn === ''), warns = (sim) => sim.ids().map((id) => [id, sim.bot(id).warn]);
  // a phone sleeps from the middle of one game into the second round of the next; somebody joins meanwhile
  let sim = room(['a', 'b', 'c', 'd', 'e']);
  sim.bots.next = false; sim.start(); sim.phase('result', 1);
  sim.freeze('e'); const awake = () => ['a', 'b', 'c', 'd'].map((id) => sim.board(id)), at = (ph, no, gid) => sim.until(() => awake().every((b) => b.phase === ph && b.round === no && b.gid === gid));
  sim.bots.next = true; at('over', 2, 1); sim.join('z'); sim.step(2000);
  sim.p('b').send({ t: 'start' });
  const second = at('fetch', 2, 2); sim.thaw('e'); sim.step(3000);
  ok(second && sim.board('e').gid === 2 && sim.board('e').log.length >= 1 && quiet(sim), 'a phone that slept into the next game, and a late joiner: no copy warns', warns(sim));
  // the scorekeeper leaves the moment the next game has begun; the scorekeeper's device reloads in mid-game
  sim = room(['a', 'b', 'c', 'd', 'e']); sim.start(); sim.phase('over'); sim.step(500);
  sim.p('a').send({ t: 'start' }); sim.run(100, 50); sim.ids().forEach((id) => sim.bot(id).step());
  sim.leave('a'); sim.step(3000);
  if (B(sim).phase === 'over') sim.p('b').send({ t: 'start' });
  ok(sim.phase('fetch', 2) && B(sim).gid === 2 && quiet(sim), 'the scorekeeper leaves the moment the next game begins: no copy warns', warns(sim));
  sim.reload('b'); sim.step(3000);
  ok(sim.phase('over', 2) && quiet(sim), 'the scorekeeper\'s device reloads in mid-game: no copy warns', warns(sim));
  // a device reloads after its call and again after its vote was opened: it does not know them any more, and accuses nobody
  sim = room(['a', 'b', 'c', 'd', 'e']); sim.bots.next = false; sim.bots.got = { a: 'none', b: 'none' };
  sim.bots.call = { a: 'c', e: 'c' }; sim.bots.vote = { a: 1, b: 1, c: 1, d: 1, e: null };
  sim.start(); sim.phase('call', 1); sim.until(() => B(sim).turn.calls.a && B(sim).turn.calls.e, 60);
  sim.reload('e'); sim.step(600);
  ok(sim.bot('e').warn === '', 'a device that reloads after its call accuses nobody', sim.bot('e').warn);
  sim.phase('vote', 1); const v = B(sim).players.filter((id) => !B(sim).turn.duel.includes(id) && id !== 'a').find((id) => sim.bots.vote[id] !== null), slow = B(sim).players.filter((id) => !B(sim).turn.duel.includes(id)).find((id) => id !== v && id !== 'a');
  sim.bots.vote[slow] = 1; sim.until(() => Object.keys(B(sim).turn.commits).length === 3, 60); sim.freeze(slow);
  sim.until(() => sim.board('a').phase === 'result', 200); sim.reload(v); sim.step(3000);
  ok(sim.board('a').log[0].v[v] === 1 && sim.bot(v).warn === '' && !(sim.board('a').turn.protest || []).length, 'a device that reloads after its vote was opened accuses nobody', [v, sim.bot(v).warn, sim.board('a').turn && sim.board('a').turn.protest]);
}

// ---------------------------------------------------------------- a round that was not played as it is written down ----
{
  // Only the scorekeeper's copy (a) is modified; f(real result, the board before, the event) returns the board it writes.
  const real = G.reduce, honest = ['b', 'c', 'd', 'e'];
  const table = (o, f) => {
    G.ROUNDS = o.rounds || 3;
    const sim = room(['a', 'b', 'c', 'd', 'e']);
    sim.bots.next = false; sim.bots.got = o.got || { a: 'none', b: 'none', e: 'none' }; sim.bots.vote = o.vote || { a: 0, b: 1, e: 1 }; sim.bots.call = o.call || {};
    sim.start(); sim.phase('fetch', 1);
    sim.p('a').game = Object.assign({}, G, { reduce: (b, ev, ctx) => { const was = b.phase; return f(real(b, ev, ctx), was, ev, ctx); } });
    return sim;
  };
  const warns = (sim) => honest.map((id) => sim.bot(id).warn), all = (sim) => honest.every((id) => sim.bot(id).warn);
  const on = (b, ctx) => real(b, { t: 'next', from: 'a', key: b.turn.key }, ctx);
  const lie = (b) => { const e = b.log[b.log.length - 1]; b.log[b.log.length - 1] = { b: e.b, k: 'duel', d: ['a', 'c'], f: ['a', 'c', 'd'], t: [], c: { b: 'a', c: 'a', d: 'a' }, v: { b: 0, e: 0 } }; b.scores = G.tally(b.log); return b; };

  for (const rounds of [2, 1]) {
    const sim = table({ rounds }, (b, was, ev, ctx) => (b.phase === 'result' ? on(lie(b), ctx) : b));
    sim.phase(rounds === 1 ? 'over' : 'fetch', rounds); sim.step(500);
    ok(B(sim).scores.a === 5 && all(sim), 'a scorekeeper skips the result and writes a false ' + (rounds === 1 ? 'last ' : '') + 'round: every other copy warns its player', [B(sim).scores, warns(sim)]);
  }
  let sim = table({}, (b, was, ev, ctx) => (b.phase === 'result' ? on(b, ctx) : b));
  sim.phase('fetch', 2); sim.step(500);
  ok(warns(sim).every((w) => !w), 'a result that was skipped, but written down as it was played, accuses nobody', warns(sim));

  const k = {}; sim = table({ vote: { a: null, b: 1, e: 1 } }, (b) => {
    if (b.phase === 'vote' && !b.turn.commits.g1) for (const [id, v] of [['g1', 0], ['g2', 0], ['g3', 1]]) { const s = S.commitValue(G.ballot(b.turn.key, id, v)); b.turn.commits[id] = s.c; k[id] = { v, s: s.salt }; }
    if (b.phase === 'open' && b.turn.open.b) for (const id of ['g1', 'g2']) b.turn.open[id] = k[id];
    return b;
  });
  sim.phase('result', 1); sim.step(500);
  ok(B(sim).log[0].v.g1 === 0 && all(sim), 'votes of people who do not exist: every other copy warns its player', [B(sim).log[0].v, warns(sim)]);

  sim = table({ got: {}, call: { b: 'c', c: 'b' } }, (b, was, ev, ctx) => { if (b.phase === 'call') ['g1', 'g2', 'g3'].forEach((g) => { b.turn.calls[g] = 'a'; }); return b; });
  sim.phase('result', 1); sim.step(500);
  ok(B(sim).scores.a >= 4 && all(sim), 'calls of people who do not exist: every other copy warns its player', [B(sim).scores, warns(sim)]);

  // the same with an invented player who is dealt in, so that everything else fits
  sim = table({ got: {}, call: { b: 'c', c: 'b' } }, (b, was) => { if (b.phase === 'fetch' && b.turn && !b.turn.ps.includes('g1')) { b.turn.ps.push('g1'); b.players.push('g1'); } if (b.phase === 'call') b.turn.calls.g1 = 'a'; return b; });
  sim.phase('result', 1); sim.step(500);
  ok(B(sim).log[0].c.g1 === 'a' && all(sim), 'an invented player who is dealt in: every other copy warns its player', warns(sim));

  sim = table({ got: {}, call: { a: 'c', b: 'c', c: 'b', d: 'b', e: 'b' } }, (b, was) => { if (was === 'call' && b.phase === 'lineup' && !b.turn.duel.includes('a')) b.turn.duel[1] = 'a'; return b; });
  sim.phase('lineup', 1); sim.step(500);
  ok(B(sim).turn.duel[1] === 'a' && all(sim), 'a scorekeeper whom the calls do not send up goes up all the same: every other copy warns its player', [B(sim).turn.duel, warns(sim)]);
  sim = table({ got: {} }, (b, was) => { if (b.phase === 'fetch' && b.round === 2 && b.duels.a) { b.duels.a = 0; b.last = null; } return b; });
  sim.phase('result', 1); sim.p('b').send({ t: 'next', key: B(sim).turn.key }); sim.phase('fetch', 2); sim.step(500);
  ok(!B(sim).duels.a && all(sim), 'a scorekeeper that forgets that it was up: every other copy warns its player', [B(sim).duels, warns(sim)]);

  sim = table({ got: {} }, (b) => {
    if (b.phase === 'lineup') { b.phase = 'result'; b.turn.duel = null; b.turn.picks = []; b.turn.end = 'walk'; b.duels = {}; b.last = null; b.log.push({ b: b.turn.brief, k: 'walk', w: 'a', f: b.turn.got.map((g) => g.id), t: [], c: b.turn.calls }); b.scores = G.tally(b.log); b.clock = { id: 'w', ms: 5000 }; }
    return b;
  });
  sim.phase('result', 1); const sc = B(sim).scores.a; sim.step(11000);
  ok(sc === 2 && all(sim), 'a scorekeeper wins without a duel though all five have a thing: every other copy warns its player', [sc, warns(sim)]);

  sim = table({ got: {} }, (b) => { if (b.phase === 'fetch') b.turn.got.forEach((g) => { if (g.id === 'b') g.how = 'none'; }); return b; });
  sim.phase('result', 1); sim.step(1000);
  ok(!B(sim).log[0].f.includes('b') && sim.bot('b').warn === 'mine' && (B(sim).turn.protest || []).includes('b'), 'a GOT IT turned into "nothing": that player is warned and the table is told', [B(sim).turn.got, warns(sim)]);
  sim = table({ got: { a: 'none', d: null } }, (b) => { if (b.phase === 'fetch' && b.turn.got.length === 4) { b.turn.got.push({ id: 'd', how: 'none' }); b.clock = { id: 'x', ms: 500 }; } return b; });
  sim.phase('result', 1); sim.step(500);
  ok(sim.bot('d').warn === 'mine', 'an answer invented for somebody who gave none: that player is warned', warns(sim));
  sim = table({ got: {} }, (b, was) => { if (was === 'show' && b.phase === 'call') { b.turn.brief = (b.turn.brief + 1) % 100; } return b; });
  sim.phase('call', 1); sim.step(500);
  ok(all(sim), 'another brief after the things are fetched: every other copy warns its player', warns(sim));
  sim = table({ got: {} }, (b, was) => { if (b.phase === 'call') delete b.turn.ps; return b; });
  sim.until(() => sim.board('b').phase === 'call'); sim.step(500);
  ok(all(sim), 'a board that cannot be read: every other copy warns its player', warns(sim));
}
{
  // honest tables, with everything that happens to people: no copy warns
  G.ROUNDS = 5;
  const sim = room(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']); let bad = [];
  const st = sim.step; sim.step = (ms) => { st(ms); sim.ids().forEach((id) => { const w = sim.bot(id).warn; if (w) bad.push([id, w, sim.board(id).round, sim.board(id).phase]); }); };
  const awake = () => sim.ids().filter((id) => !sim.p(id).frozen), at = (ph, n) => sim.until(() => awake().every((id) => { const b = sim.board(id); return b && b.phase === ph && b.round === n; }));
  const next = () => { const i = awake()[1]; sim.p(i).send({ t: 'next', key: sim.board(i).turn.key }); };
  sim.bots.next = false; sim.bots.call = { a: 'c', b: 'c', c: 'd', d: 'c', e: 'd', f: 'b', g: 'h' }; sim.bots.got = { g: 'tell', h: 'none' };
  sim.start();
  let good = at('lineup', 1); sim.leave('a');                                    // the scorekeeper goes as the two go up
  good = at('plead', 1) && good; sim.leave(sim.board('h').turn.duel[1]);          // and one of the two
  sim.join('x'); good = at('result', 1) && good; next();
  good = at('fetch', 2) && good; sim.reload('e'); good = at('call', 2) && good; sim.leave(sim.p('h').view().scorekeeper);
  good = at('vote', 2) && good; sim.reload('x'); good = at('result', 2) && good; next();
  good = at('call', 3) && good; sim.leave(sim.p('h').view().scorekeeper); sim.join('y'); sim.join('z');
  good = at('vote', 3) && good; sim.freeze('h'); good = at('result', 3) && good; next(); good = at('fetch', 4) && good;
  sim.thaw('h'); good = at('call', 4) && good; sim.watch('z'); good = at('result', 4) && good; next();
  good = at('fetch', 5) && good; sim.sit('z'); good = at('over', 5) && good; sim.step(12000);
  ok(good && !bad.length, 'five rounds in which scorekeepers, a duellist and others leave, join, reload, sleep and sit out: no copy warns', [good, bad.slice(0, 6), sim.board('h').phase]);
  // of two who have a thing one leaves: no duel, and nobody is accused, also not later
  bad = []; G.ROUNDS = 2; const s2 = room(['a', 'b', 'c', 'd']); s2.bots.next = false; s2.bots.got = { c: 'none', d: 'none' }; s2.bots.done = false;
  s2.start(); s2.phase('call', 1); s2.leave('b'); s2.phase('result', 1); s2.join('b'); s2.step(11500);
  ok(B(s2).log[0].k === 'walk' && s2.ids().every((id) => !s2.bot(id).warn), 'one of two leaves and comes back: the win without a duel accuses nobody', [B(s2).log[0], s2.ids().map((id) => s2.bot(id).warn)]);
}
{
  // the room loses a player's seat for three seconds
  G.ROUNDS = 2;
  const sim = room(['a', 'b', 'c', 'd', 'e']); sim.bots.next = false; sim.bots.got = { d: null, e: null };
  sim.start(); sim.phase('fetch', 1); sim.step(500);
  const seats = sim.seats.slice(); sim.seats = seats.filter((s) => s.id !== 'e'); sim.pushRoom(); sim.step(1000);
  const k = sim.bot('e'), kept = !sim.p('e').view().seated && k.sits && k.sits(sim.p('e').view()), took = k.got && k.got('thing'); sim.step(2000);
  const waits = !B(sim).turn.got.some((g) => g.id === 'e'); sim.seats = seats; sim.pushRoom(); sim.step(800);
  ok(kept && took && waits && B(sim).turn.got.some((g) => g.id === 'e' && g.how === 'thing') && !k.warn, 'a seat that is lost for three seconds: the player keeps the buttons, and the tap counts when the seat is back', [kept, took, waits, B(sim).turn.got]);
  sim.seats = seats.filter((s) => s.id !== 'e'); sim.pushRoom(); sim.step(7000);
  ok(!k.sits(sim.p('e').view()), 'a seat that stays lost: after some seconds that copy only watches');
  sim.seats = seats; sim.pushRoom(); sim.step(300); sim.watch('d'); sim.step(300);
  ok(!sim.bot('d').sits(sim.p('d').view()), 'who chose to watch has no buttons at once');
}
{
  // what any player can send, with a changed app
  G.ROUNDS = 6;
  const d = dry(['a', 'b', 'c']), n = G.briefs().length, want = [3, 40, 77, 90, 101, 120];
  d.b = G.init(); let h = ''; for (let i = 0; i < n; i++) if (!want.includes(i)) h = G.bitSet(h, i, n);
  d.ev({ t: 'seen', from: 'b', h });
  ok(!G.bitCount(d.b.used, n), 'a player who claims to have met all briefs but six does not choose the six of the night', G.bitCount(d.b.used, n));
  h = ''; for (let i = 0; i < n - 30; i++) h = G.bitSet(h, i, n);
  d.ev({ t: 'seen', from: 'b', h });
  ok(G.bitCount(d.b.used, n) === n - 30, 'briefs met before are left out as long as thirty are free', G.bitCount(d.b.used, n));
  d.b.phase = 'over'; d.ev({ t: 'lobby', from: 'b' });
  ok(d.b.phase === 'over', 'no message takes the final score off the screens', d.b.phase);
}
{
  // a tap that comes after its step has closed: that player's copy knows it was not counted
  G.ROUNDS = 1;
  const sim = room(['a', 'b', 'c', 'd', 'e']); sim.bots.next = false; sim.bots.got = { a: 'none', b: 'none' }; sim.bots.vote = { a: 0, b: null };
  sim.bots.call = { a: 'c', c: 'd', d: 'c', e: 'c' };
  sim.start(); sim.phase('call', 1);
  const late = (tap) => { sim.until(() => sim.p('b').msLeft() <= 100 && sim.p('b').msLeft() > 0, 100); return tap(); };
  const call = late(() => sim.bot('b').call('c')); sim.phase('lineup', 1);
  ok(call && !B(sim).turn.calls.b && sim.bot('b').missed && sim.bot('b').missed() === 'call' && !sim.bot('a').missed(), 'a call tapped as the clock ends does not count, and that player\'s copy knows', [call, B(sim).turn.calls]);
  sim.phase('vote', 1); const votes = late(() => sim.bot('b').vote(1)); sim.until(() => sim.all((b) => b.phase !== 'vote'), 60);
  ok(votes && !B(sim).turn.commits.b && sim.bot('b').missed && sim.bot('b').missed() === 'vote' && !sim.bot('a').missed(), 'the same for a vote', [votes, Object.keys(B(sim).turn.commits)]);
  sim.phase('result', 1); sim.step(300);
  ok(sim.ids().every((id) => sim.bot(id).warn === ''), 'and nobody is accused for it');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
