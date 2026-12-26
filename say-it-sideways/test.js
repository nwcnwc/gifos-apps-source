// Say It Sideways rules, tested under node: the content, the boards, and whole games played by several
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
const G = globalThis.SIS, S = Party.secrets;
let pass = 0, fail = 0;
function ok(cond, what, detail) {
  if (cond) { pass++; console.log('PASS ' + what); } else { fail++; console.log('FAIL ' + what + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')); }
}
const fam = (i) => G.manners[i].f;
// the pauses that only give people time to read are cut short here; no rule depends on them
G.MS.show = 1500; G.MS.void = 1000;

// ---------------------------------------------------------------- content and boards ----
{
  ok(G.lines.length >= 60 && G.manners.length >= 120, 'at least 60 lines and 120 manners', [G.lines.length, G.manners.length]);
  ok(new Set(G.lines.map((l) => l.id)).size === G.lines.length && new Set(G.manners.map((m) => m.id)).size === G.manners.length, 'every line and manner has its own id');
  ok(G.lines.every((l) => l.t && l.t.length <= 48) && G.manners.every((m) => m.t && m.t.length <= 48 && m.f), 'lines and manners are short enough for a phone card');
  ok(G.FAMILIES.length >= G.HEAT + G.EXTRA, 'there are more families of manners than the largest board', G.FAMILIES.length);
  ok(JSON.stringify([3, 4, 5, 6, 7, 8].map(G.split)) === '[[3],[4],[4],[3,3],[4,3],[4,4]]', 'heats: never more than four speakers; two heats from six players', [3, 4, 5, 6, 7, 8].map(G.split));

  // many games on one board, driven straight through reduce: boards and lines
  let seed = 7; const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  const ctx = (n) => ({ players: ids.slice(0, n).map((id) => ({ id, name: id, here: true })), here: (id) => ids.indexOf(id) >= 0 && ids.indexOf(id) < n, seated: (id) => ids.indexOf(id) >= 0 && ids.indexOf(id) < n, name: (id) => id, rand, msLeft: 0 });
  let b = G.init(), twins = 0, sizes = 0, heats = 0, lines = [], bad5 = 0, repeatM = 0; const seenM = new Set();
  for (const n of [3, 4, 5, 6, 7]) {
    b = G.reduce(b, { t: 'lobby', from: 'a' }, ctx(n));
    b = G.reduce(b, { t: 'cfg', k: 'rounds', v: 2, from: 'a' }, ctx(n));
    b = G.reduce(b, { t: 'start', from: 'a' }, ctx(n));
    let guard = 0, key = '';
    while (b.phase !== 'over' && guard++ < 400) {
      const hk = b.gid + '.' + b.round + '.' + b.heat;
      if (hk !== key) {
        key = hk; heats++; lines.push(b.line);
        if (new Set(b.board.map(fam)).size !== b.board.length) twins++;
        if (b.board.length !== b.heats[b.heat].length + 2) sizes++;
        if (n === 5 && b.heats[b.heat].length !== 4) bad5++;
        b.board.forEach((m) => { if (seenM.has(m)) repeatM++; seenM.add(m); });
      }
      b = G.reduce(b, { t: '@time' }, ctx(n));
    }
    ok(b.phase === 'over' && b.round === 2, n + ' players: a game of two rounds runs to the end on the clock alone', [b.phase, b.round]);
  }
  ok(twins === 0, 'a board never holds two manners of one family (' + heats + ' boards)', twins);
  ok(sizes === 0 && bad5 === 0, 'a board always has two more manners than speakers; with five, four speak', [sizes, bad5]);
  ok(new Set(lines).size === lines.length, 'no line comes twice in one night (' + lines.length + ' heats)', lines);
  ok(repeatM === 0, 'no manner comes twice while a fresh one is left in its family (' + seenM.size + ' dealt)', repeatM);
  // the starter's own list of what this device has seen tonight is honoured
  let c = G.init();
  const all = G.lines.map((_, i) => i).filter((i) => i !== 5);
  c = G.reduce(c, { t: 'start', from: 'a', seenL: all, seenM: [0, 1, 2, 'x', -1, 1e9] }, ctx(3));
  ok(c.line === 5 && c.usedM.indexOf(0) >= 0 && c.usedM.length === 3 + 5, 'lines and manners a device saw earlier tonight are left out', [c.line, c.usedM.length]);
  ok(G.reduce(G.init(), { t: 'start', from: 'a' }, ctx(2)).phase === 'lobby', 'two people cannot start: the game needs three');
  // five players: the listening turn goes round
  let f = G.init(); f = G.reduce(f, { t: 'start', from: 'a' }, ctx(5));
  const sat = [];
  for (let g = 0; f.phase !== 'over' && g < 400; g++) { if (f.turn && f.at === 0 && f.phase === 'deal') sat.push(ids.slice(0, 5).find((id) => f.heats[0].indexOf(id) < 0)); f = G.reduce(f, { t: '@time' }, ctx(5)); }
  ok(sat.length === 4 && new Set(sat).size === 4, 'five players, four rounds: a different player listens each round', sat);
}

// ---------------------------------------------------------------- whole games ----
function room(names, o) {
  const sim = Party.sim(G, names, Object.assign({ side: [] }, o || {}));
  sim.botOf = {};
  sim.bot = (id) => { const a = sim.botOf[id]; return a && a.p === sim.p(id) ? a : (sim.botOf[id] = new G.Keeper(sim.p(id))); };
  // go / said: the speaker ends "ready" and "speak" early. vote: (id, turn, the speaker's manner) -> manner or null
  sim.auto = { go: true, said: true, vote: (id, t, m) => m, reveal: true, best: (id, e) => e.cards.map((c) => c[0]).find((x) => x !== id), encore: true };
  sim.step = (ms) => {
    for (let end = sim.t + ms; sim.t < end;) {
      sim.run(100, 50);
      for (const id in sim.tables) {
        if (sim.tables[id].frozen) continue;
        const a = sim.bot(id), b = sim.p(id).view().board;
        if (!sim.auto.reveal && b && b.turn && b.turn.sp === id) a.did['rv' + b.turn.key] = 1;
        a.step();
        if (b && b.best && b.phase === 'best' && !a.cannotBest()) { const w = sim.auto.best(id, b.best); if (w) a.voteBest(w); }
        if (b && b.phase === 'encore' && sim.auto.encore && a.canSay()) a.said();
        if (!b || !b.turn || b.turn.done) continue;
        if (b.turn.sp === id) { if (b.phase === 'ready' && sim.auto.go && a.once('go' + b.turn.key)) a.go(); if (b.phase === 'speak' && sim.auto.said && a.canSay()) a.said(); }
        else if (b.phase === 'vote' && !a.cannotVote()) {
          const sp = sim.botOf[b.turn.sp], m = sim.auto.vote(id, b.turn, sp ? sp.manner() : -1);
          if (m != null && m >= 0) a.vote(m);
        }
      }
    }
  };
  sim.until = (fn, secs) => { for (let i = 0; i < (secs || 40) * 5; i++) { if (fn()) return true; sim.step(200); } return !!fn(); };
  sim.same = () => { const ids = Object.keys(sim.tables).filter((id) => !sim.tables[id].frozen); const j = JSON.stringify(sim.board(ids[0])); return ids.every((id) => JSON.stringify(sim.board(id)) === j); };
  sim.start = (rounds, by) => { by = by || names[0]; sim.step(4000); sim.p(by).send({ t: 'cfg', k: 'rounds', v: rounds || 2 }); sim.p(by).send({ t: 'start' }); sim.until(() => sim.board(by).phase !== 'lobby'); };
  sim.phase = (ph, id) => sim.until(() => { const b = sim.board(id || Object.keys(sim.tables)[0]); return b.phase === ph; });
  sim.warns = () => Object.keys(sim.botOf).filter((id) => sim.tables[id]).map((id) => sim.botOf[id].warn).filter(Boolean);
  return sim;
}
// what any device could read, as text: every row written so far
const wireText = (sim, from) => sim.wire.slice(from || 0).map((w) => JSON.stringify(w.row)).join('\n');

// ---- three players, two rounds, to the final score; what a curious device could read ----
{
  const sim = room(['a', 'b', 'c']);
  let hold = true;
  sim.auto.vote = (id, t, m) => (hold && id === t.ls[t.ls.length - 1] ? null : id === 'b' ? t.live.find((x) => x !== m) : m);     // b is always wrong
  sim.auto.go = false; sim.auto.said = false;
  sim.start(2);
  let leaks = 0, early = 0, turns = 0, sizes = [], secrets = 0;
  while (sim.board('a').phase !== 'over' && turns < 20) {
    sim.until(() => sim.board('a').phase === 'ready' && sim.same(), 20);
    const b = sim.board('a'), t = b.turn, sp = sim.bot(t.sp), m = sp.manner(), secret = sp.commits[t.commit];
    turns++; sizes.push(t.live.length);
    if (m >= 0 && ['a', 'b', 'c'].filter((id) => id !== t.sp).every((id) => sim.bot(id).manner() === -1)) secrets++;
    hold = true; sim.auto.go = true; sim.auto.said = true;
    sim.until(() => sim.board('a').phase === 'vote' && Object.keys(sim.board('a').turn.votes).length === 1, 10);
    // before the reveal no row holds the speaker's nonce or salt, and no row says which manner it is
    const text = wireText(sim);
    if (text.includes(secret.nonce) || text.includes(secret.salt)) leaks++;
    const voteRows = sim.wire.filter((w) => /^in:/.test(w.row.id) && w.row.d.includes('"t":"vote"') && w.row.d.includes(t.key));
    if (!voteRows.length || voteRows.some((w) => /"m":/.test(JSON.parse(w.row.d).list.filter((x) => x.e.t === 'vote').map((x) => JSON.stringify(x.e)).join('')))) early++;
    hold = false;
    sim.until(() => sim.board('a').turn && sim.board('a').turn.key === t.key && sim.board('a').turn.done, 20);
    sim.auto.go = false; sim.auto.said = false;
    const d = sim.board('a').turn;
    if (d.end !== 'ok' || d.m !== m || d.right.indexOf('b') >= 0 || d.right.length !== ['a', 'c'].filter((id) => id !== d.sp).length) leaks += 100;
    sim.until(() => sim.board('a').phase === 'over' || (sim.board('a').turn && sim.board('a').turn.key !== t.key), 20);
  }
  sim.step(600);
  const fin = sim.board('c');
  ok(fin.phase === 'over' && turns === 6 && sim.same(), 'three players, two rounds: six turns to the final score, the same board on every copy', [fin.phase, turns]);
  ok(secrets === 6, 'only the speaker\'s copy can work out the manner before the reveal', secrets);
  ok(leaks === 0, 'before the reveal no shared row holds the speaker\'s nonce or salt; the reveal gives the manner the speaker saw', leaks);
  ok(early === 0, 'a vote travels as a salted commitment: no row says which manner was picked before the votes are opened', early);
  ok(JSON.stringify(sizes) === '[5,5,5,5,5,5]', 'a manner that was shown leaves the board and a new one takes its place: every speaker is dealt from five', sizes);
  const want = G.tally(fin.log, [], fin.bests), turnsOnly = G.tally(fin.log, ['a', 'b', 'c']);
  ok(JSON.stringify(Object.keys(fin.scores).sort().map((k) => fin.scores[k])) === JSON.stringify(Object.keys(fin.scores).sort().map((k) => want[k] || 0)) && turnsOnly.b === 4 && turnsOnly.a + turnsOnly.c === 12 + 6, 'listener 1 if right, 1 more for the first; speaker 1 per listener who got it (b is never right: 2 x 2 as a speaker; the others 4 each as listeners + 2 x 1, and one of them was first in each of six turns)', turnsOnly);
  ok(fin.bests.length === 2 && fin.bests.reduce((n, x) => n + (x[2].length === 3 ? 0 : 2 * x[2].length), 0) === Object.values(fin.scores).reduce((x, y) => x + y, 0) - 22, 'each heat has one vote for the best performance, and its winners get 2 each', [fin.bests, fin.scores]);
  const aw = G.awards(fin);
  ok(aw.ear === null || aw.ear.ids.indexOf('b') < 0, 'awards come from the log', aw);
  ok(sim.warns().length === 0, 'no copy warns in an honest game', sim.warns());
  const awd = (list) => G.awards({ log: list.map((e, i) => ['1.' + i, e[0], ['x', 'y', 'z'].slice(0, e[1]), 3]), bests: [] });
  ok(awd([['a', 3], ['b', 2]]).mystery === null && awd([['a', 3], ['b', 2]]).book.ids[0] === 'a' && awd([['a', 3], ['b', 0]]).mystery.got === 0, 'nobody is a mystery voice when most picks were right');
  // play again from the final screen
  sim.auto.go = true; sim.auto.said = true;
  sim.p('c').send({ t: 'start' }); sim.until(() => sim.board('a').phase !== 'over');
  ok(sim.board('a').gid === 2 && sim.board('a').round === 1 && Object.values(sim.board('a').scores).every((x) => x === 0) && fin.usedL.indexOf(sim.board('a').line) < 0, 'Play again: a new game from zero with a line not used tonight');
}

// ---- the draw is fair and cannot be steered ----
{
  const count = {}; const live = [3, 9, 27, 81, 100];
  for (let i = 0; i < 3000; i++) { const c = S.commit(); const t = { pub: S.publicValue({ x: 'r' + i }), live }; const m = G.card(t, c.nonce); count[m] = (count[m] || 0) + 1; }
  ok(live.every((m) => count[m] > 480 && count[m] < 720), 'every manner on the board is as likely as any other', count);
  const sim = room(['a', 'b', 'c']);
  sim.auto.go = false; sim.start(2); sim.phase('ready', 'a');
  const t = sim.board('a').turn, sp = t.sp, lis = t.ls[0];
  sim.p(sp).send({ t: 'commit', c: S.commit().c }); sim.step(600);
  ok(sim.board('a').turn.commit === t.commit && sim.board('a').turn.pub === t.pub, 'the speaker cannot swap the commitment once the listeners have named it');
  sim.p(lis).send({ t: 'seed', key: t.key, c: t.commit, r: 'another-random-value-000' }); sim.step(600);
  ok(sim.board('a').turn.seeds[lis] === t.seeds[lis], 'a listener cannot change their random value afterwards');
}

// ---- six players: two heats; a late joiner listens from the next turn ----
{
  const sim = room(['a', 'b', 'c', 'd', 'e', 'f']);
  sim.start(2);
  let b = sim.board('a');
  ok(b.heats.length === 2 && b.heats[0].length === 3 && b.heats[1].length === 3 && b.board.length === 5 && new Set(b.heats[0].concat(b.heats[1])).size === 6, 'six players: two heats of three, a board of five', b.heats);
  sim.join('h'); sim.step(1500);
  b = sim.board('h');
  ok(!!b && b.players.indexOf('h') < 0 && b.turn.ls.indexOf('h') < 0 && sim.bot('h').cannotVote() !== '', 'a late joiner sees the running turn and is not in it');
  const k0 = b.turn.key;
  sim.auto.vote = (id, t, m) => (id === 'a' ? null : m);
  sim.until(() => sim.board('a').turn && sim.board('a').turn.key !== k0 && sim.board('a').phase === 'vote');
  b = sim.board('a');
  ok(b.players.indexOf('h') >= 0 && b.turn.ls.indexOf('h') >= 0 && b.heats[0].concat(b.heats[1]).indexOf('h') < 0, 'from the next turn the late joiner listens and votes; they do not speak this round');
  sim.auto.vote = (id, t, m) => m;
  sim.until(() => sim.board('a').turn.done);
  b = sim.board('a');
  ok(b.scores.h > 0, 'the late joiner scored as a listener', b.scores);
  ok(sim.warns().length === 0, 'no copy warns', sim.warns());
}
{
  // the same on the rules alone: a seventh sits down in round one and speaks in round two; a ninth only watches
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']; let n = 6;
  const ctx = () => ({ players: ids.slice(0, n).map((id) => ({ id, name: id, here: true })), here: (id) => ids.indexOf(id) >= 0 && ids.indexOf(id) < n, seated: (id) => ids.indexOf(id) >= 0 && ids.indexOf(id) < n, name: (id) => id, rand: Math.random, msLeft: 0 });
  let b = G.reduce(G.init(), { t: 'start', from: 'a' }, ctx());
  const l0 = b.line, b0 = b.board.join();
  while (b.heat === 0) b = G.reduce(b, { t: '@time' }, ctx());
  ok(b.round === 1 && b.line !== l0 && b.board.join() !== b0 && b.board.length === 5 && b.turn.live.length === 5, 'the second heat has its own line and its own board', [b.line, b.board]);
  n = 7;
  while (b.round === 1) b = G.reduce(b, { t: '@time' }, ctx());
  ok(b.heats[0].length === 4 && b.heats[1].length === 3 && b.heats[0].concat(b.heats[1]).indexOf('g') >= 0 && b.board.length === 6, 'round two: seven players, heats of four and three, the late joiner speaks', b.heats);
  n = 9;
  while (b.round === 2) b = G.reduce(b, { t: '@time' }, ctx());
  ok(b.players.length === 8 && b.players.indexOf('i') < 0 && b.heats[0].length === 4 && b.heats[1].length === 4, 'nine in the room: eight play in two heats of four, the ninth watches', b.players);
  const v = G.reduce(JSON.parse(JSON.stringify(b)), { t: 'vote', key: b.turn.key, c: 'x'.repeat(32), from: 'i' }, ctx());
  ok(!v.turn.votes.i, 'someone who is not dealt in cannot vote');
}

// ---- leavers ----
{
  // a listener leaves in the middle of the vote: the turn ends when everyone still here has voted
  const sim = room(['a', 'b', 'c', 'd']);
  sim.auto.vote = (id, t, m) => (id === t.ls[t.ls.length - 1] ? null : m);      // the last listener of the turn waits
  sim.start(2); sim.phase('vote', 'a'); sim.step(600);
  let t = sim.board('a').turn;
  const quit = t.ls[t.ls.length - 1];
  ok(sim.board('a').phase === 'vote' && !t.votes[quit] && Object.keys(t.votes).length === t.ls.length - 1, 'the vote waits for the last listener');
  sim.leave(quit);
  sim.until(() => sim.board(t.sp).turn.done, 6);
  t = sim.board(t.sp).turn;
  ok(t.end === 'ok' && t.right.length === t.ls.length - 1, 'a listener left mid-vote: the turn ended at once and scored for the others', [t.end, t.right]);
  sim.auto.vote = (id, x, m) => m;

  // the speaker leaves in the middle of a turn: the turn ends, nobody scores, the game goes on
  sim.auto.said = false;
  sim.until(() => sim.board(t.sp).phase === 'speak' && sim.board(t.sp).turn.key !== t.key);
  const who = Object.keys(sim.tables)[0];
  t = sim.board(who).turn; const before = JSON.stringify(sim.board(who).log);
  const stay = Object.keys(sim.tables).find((id) => id !== t.sp);
  sim.leave(t.sp);
  sim.until(() => sim.board(stay).turn && sim.board(stay).turn.done, 6);
  ok(sim.board(stay).turn.end === 'left' && JSON.stringify(sim.board(stay).log) === before, 'the speaker left mid-turn: the turn ends and nobody scores', sim.board(stay).turn.end);
  sim.auto.said = true;
  // two are left: the game says so, waits, and goes on when a third sits down
  sim.until(() => sim.board(stay).phase === 'few', 12);
  ok(sim.board(stay).phase === 'few' && !sim.board(stay).turn, 'down to two players: the game stops and says it needs three', sim.board(stay).phase);
  const rd = sim.board(stay).round;
  sim.join('z'); sim.until(() => sim.board(stay).phase !== 'few', 12);
  ok(sim.board(stay).phase !== 'few' && sim.board(stay).players.indexOf('z') >= 0 && sim.board(stay).round === rd, 'a third player sits down: the round is dealt again and the game goes on', [sim.board(stay).phase, sim.board(stay).round]);
  sim.leave('z'); sim.until(() => sim.board(stay).phase === 'few', 30);
  sim.p(stay).send({ t: 'end' }); sim.until(() => sim.board(stay).phase === 'over', 6);
  ok(sim.board(stay).phase === 'over', 'or the two who are left finish with the scores as they are');
}
{
  // the scorekeeper leaves in the middle of a turn, with votes in flight: the next copy carries the turn on
  const sim = room(['a', 'b', 'c', 'd']);
  sim.auto.said = false;
  sim.start(2);
  sim.until(() => sim.board('b').phase === 'speak' && sim.board('b').turn.sp !== 'a', 60);
  let t = sim.board('b').turn; const term = sim.p('b').view().term;
  ok(sim.p('b').view().scorekeeper === 'a' && t.sp !== 'a', 'a keeps score and someone else speaks');
  sim.leave('a'); sim.auto.said = true;
  sim.until(() => sim.board('b').turn.key === t.key && sim.board('b').turn.done, 30);
  sim.step(600);
  const d = sim.board('b').turn;
  ok(sim.p('b').view().scorekeeper === 'b' && sim.p('c').view().term > term && d.end === 'ok' && d.right.length === 2 && sim.same(), 'the scorekeeper left mid-turn: the next seat keeps score and the turn is scored from the board alone', [d.end, d.right, sim.p('c').view().scorekeeper]);
  ok(sim.warns().length === 0, 'no copy warns after the take-over', sim.warns());

  // the speaker goes away (a locked phone) and does not come back: after 15 s the turn ends like a leaver's
  sim.auto.go = false;
  sim.until(() => sim.board('b').phase === 'ready' && sim.board('b').turn.key !== t.key, 30);
  t = sim.board('b').turn; const stay = ['b', 'c', 'd'].find((id) => id !== t.sp);
  sim.freeze(t.sp); sim.auto.go = true;
  sim.until(() => sim.board(stay).turn.key === t.key && sim.board(stay).turn.done, 30);
  ok(['left', 'noreveal'].indexOf(sim.board(stay).turn.end) >= 0 && sim.board(stay).log.every((e) => e[0] !== t.key), 'the speaker went away mid-turn: the turn ends and nobody scores', sim.board(stay).turn.end);
  sim.thaw(t.sp);
  sim.until(() => sim.board(stay).turn && sim.board(stay).turn.key !== t.key && sim.same(), 30);
  ok(sim.same(), 'back again, that copy reads the same board as everyone');
}
{
  // "Watch instead" by the speaker; a restarted speaker gives the turn up
  const sim = room(['a', 'b', 'c', 'd']);
  sim.auto.said = false; sim.start(2); sim.phase('speak', 'a');
  let t = sim.board('a').turn; const sp = t.sp, other = ['a', 'b', 'c', 'd'].find((id) => id !== sp);
  sim.watch(sp);
  sim.until(() => sim.board(other).turn.done, 8);
  ok(sim.board(other).turn.end === 'left', 'the speaker taps Watch instead mid-turn: that is a leaver', sim.board(other).turn.end);
  sim.sit(sp); sim.auto.said = true; sim.auto.go = false;
  // (somebody who does not keep score: the scorekeeper's own copy ends its turn in the same moment)
  sim.until(() => { const b = sim.board(other), sk = sim.p(other).view().scorekeeper; sim.auto.go = b.turn && b.turn.sp === sk; return b.phase === 'ready' && b.turn.key !== t.key && b.turn.sp !== sk; }, 40);
  t = sim.board(other).turn;
  const held = !sim.bot(t.sp).lost(); let told = false;
  sim.reload(t.sp); sim.auto.go = true;
  const stay = ['a', 'b', 'c', 'd'].find((id) => id !== t.sp);
  sim.until(() => { const b = sim.board(t.sp), k = sim.bot(t.sp); if (b && b.turn && b.turn.key === t.key && !b.turn.done && k.lost() && k.manner() === -1 && !k.canSay()) told = true; return sim.board(stay).turn.key === t.key && sim.board(stay).turn.done; }, 30);
  ok(held && told, 'and that copy knows it: it can say so, and it offers no "Done"', [held, told]);
  ok(sim.board(stay).turn.end === 'forfeit' && sim.board(stay).log.every((e) => e[0] !== t.key), 'the speaker\'s device restarted and lost the secret: the turn is given up and nobody scores', sim.board(stay).turn.end);
  // a listener's device restarts after voting: that vote cannot be opened and counts as no answer
  sim.auto.said = false;
  sim.until(() => sim.board(stay).phase === 'speak' && sim.board(stay).turn.key !== t.key, 30);
  t = sim.board(stay).turn; const lis = t.ls.find((id) => id !== stay);
  let released = false;
  sim.auto.vote = (id, x, m) => (id === lis || released ? m : null);
  sim.auto.said = true;
  sim.until(() => !!sim.board(stay).turn.votes[lis], 10);
  sim.reload(lis); sim.step(400); released = true;
  sim.until(() => sim.board(stay).turn.key === t.key && sim.board(stay).turn.done, 30);
  const d = sim.board(stay).turn; sim.step(600);
  ok(sim.bot(lis).lostPick() && sim.warns().length === 0, 'that listener is told that the pick is lost, and gets no false warning about it', [sim.bot(lis).lostPick(), sim.warns()]);
  ok(d.end === 'ok' && d.right.indexOf(lis) < 0 && !d.open[lis], 'a listener\'s device restarted after voting: the vote is never opened and counts as no answer', [d.end, d.right, Object.keys(d.open)]);
}

// ---- a pick in the last moment, on a slow connection ----
{
  // every row takes 0.6 s: a listener's screen runs behind the scorekeeper's. A pick the screen takes must count.
  const sim = room(['a', 'b', 'c', 'd']);
  sim.auto.vote = () => null;
  sim.start(2); sim.phase('vote', 'a'); sim.lag = 600;
  sim.until(() => sim.board('a').turn.done, 40);                                    // this turn ran out with no picks
  const key = sim.board('a').turn.key;
  sim.until(() => { const b = sim.board('b'); return b.phase === 'vote' && b.turn.key !== key && b.turn.sp !== 'b' && b.turn.ls.indexOf('b') >= 0; }, 120);
  const t = sim.board('b').turn, spM = sim.bot(t.sp).manner(), kb = sim.bot('b');
  for (let i = 0; i < 600 && kb.voteLeft() > 150; i++) sim.run(50, 50);
  const took = kb.vote(spM);
  sim.until(() => sim.board('b').turn.key === t.key && sim.board('b').turn.done, 20);
  const d = sim.board('b').turn;
  ok(took && d.end === 'ok' && d.right.indexOf('b') >= 0, 'a pick in the last moment on a slow connection counts', [took, d.end, d.right, Object.keys(d.votes)]);
  sim.until(() => { const b = sim.board('b'); return b.phase === 'vote' && b.turn.key !== t.key && b.turn.sp !== 'b'; }, 120);
  const t2 = sim.board('b').turn;
  for (let i = 0; i < 600 && kb.voteLeft() > 0; i++) sim.run(50, 50);
  ok(sim.board('b').turn.key === t2.key && !kb.vote(t2.live[0]) && kb.myVote() === -1, 'once the time shown is over the screen takes no pick, so nothing is marked that will not count');
}

// ---- cheats ----
{
  const sim = room(['a', 'b', 'c']);
  // whoever speaks first, the last listener of that turn is the cheat
  const lastOf = (t) => t.ls[t.ls.length - 1];
  sim.auto.vote = (id, t, m) => (id === lastOf(t) ? null : m);
  sim.start(2); sim.phase('vote', 'a'); sim.step(400);
  let t = sim.board('a').turn;
  const cheat = lastOf(t);
  {
    // the cheat waits for the others' votes: they are commitments, so there is nothing to copy; then votes one thing and opens another
    const text = wireText(sim), others = t.ls.filter((id) => id !== cheat);
    ok(others.length > 0 && others.every((id) => typeof t.votes[id] === 'string') && !/"t":"vote"[^}]*"m"/.test(text), 'a listener who waits sees only the others\' commitments, not their picks');
    const kc = sim.bot(cheat), spM = sim.bot(t.sp).manner(), wrong = t.live.find((m) => m !== spM);
    kc.vote(wrong); kc.did['op' + t.key] = 1;
    sim.until(() => sim.board('a').phase === 'open' || sim.board('a').turn.done, 6);
    sim.p(cheat).send({ t: 'open', key: t.key, m: spM, s: kc.votes[t.key].s }); sim.step(300);
    sim.until(() => sim.board('a').turn.done, 10);
    const d = sim.board('a').turn;
    ok(d.end === 'ok' && d.right.indexOf(cheat) < 0 && !d.open[cheat], 'a vote opened as another manner than the one committed is refused', [d.right, d.open[cheat]]);
  }
  sim.auto.vote = (id, x, m) => m;

  // a speaker who opens with a made-up nonce (to claim another manner): the turn is void for everyone
  sim.auto.go = false;
  sim.until(() => sim.board('a').phase === 'ready' && sim.board('a').turn.key !== t.key, 30);
  t = sim.board('a').turn;
  const liar = sim.bot(t.sp); liar.did['rv' + t.key] = 1;
  const logN = sim.board('a').log.length;
  sim.auto.go = true;
  sim.until(() => sim.board('a').phase === 'open', 20);
  const fake = S.commit();
  sim.p(t.sp).send({ t: 'reveal', key: t.key, salt: fake.salt, nonce: fake.nonce });
  sim.until(() => sim.board('a').turn.done, 10);
  ok(sim.board('a').turn.end === 'foul' && sim.board('a').log.length === logN, 'a reveal that does not open the commitment: everyone is told and nobody scores', sim.board('a').turn.end);

  // a speaker who never opens
  sim.auto.reveal = false;
  sim.until(() => sim.board('a').turn.key !== t.key && sim.board('a').phase === 'open', 30);
  t = sim.board('a').turn;
  sim.until(() => sim.board('a').turn.done, 12);
  ok(sim.board('a').turn.end === 'noreveal' && sim.board('a').log.every((e) => e[0] !== t.key), 'a speaker who refuses to reveal: the turn scores nothing', sim.board('a').turn.end);
  sim.auto.reveal = true;

  // another player's intent, written by a modified client under their name, is not taken
  sim.until(() => sim.board('a').turn.key !== t.key && sim.board('a').phase === 'vote', 30);
  t = sim.board('a').turn;
  const victim = t.ls[0], row = JSON.parse(JSON.stringify(sim.cols.table['in:' + victim]));
  row.d = JSON.stringify({ list: [{ n: 9999, e: { t: 'end' } }] });
  sim.raw('table', row); sim.step(800);
  ok(sim.board('a').phase !== 'over', 'a row rewritten under another player\'s name is ignored (the signature no longer fits)');
  sim.until(() => sim.board('a').turn.done, 20);

  // a modified scorekeeper writes itself extra points, properly signed: every other copy tells its player
  const sk = sim.p('b').view().scorekeeper, tb = sim.p(sk);
  ok(sim.warns().filter((w) => w === 'score' || w === 'log').length === 0, 'before the false score no copy warns', sim.warns());
  tb.board.g.scores[sk] = (tb.board.g.scores[sk] || 0) + 5; tb.fold(true);
  sim.step(800);
  const told = ['a', 'b', 'c'].filter((id) => id !== sk && sim.bot(id).warn === 'score');
  ok(told.length === 2, 'a scorekeeper that writes itself +5: the other copies see that the score does not follow from the turns', told);
  tb.board.g.scores[sk] -= 5; tb.fold(true); sim.step(800);
  ok(['a', 'b', 'c'].every((id) => sim.bot(id).warn === ''), 'the warning goes when the score is right again', sim.warns());
  // ... or changes a turn everyone saw: listed as right when they were not
  const e = tb.board.g.log[0], extra = ['a', 'b', 'c'].find((id) => id !== e[1] && e[2].indexOf(id) < 0);
  if (extra) { e[2].push(extra); tb.board.g.scores = G.tally(tb.board.g.log, tb.board.g.players, tb.board.g.bests); tb.fold(true); sim.step(800); }
  ok(!!extra && ['a', 'b', 'c'].filter((id) => id !== sk && sim.bot(id).warn === 'log').length === 2, 'a scorekeeper that rewrites a past turn: the copies that saw that turn say so', sim.warns());
}

// ---- "Done" stands where "I am ready" stood: a double tap must not end the turn ----
{
  const sim = room(['a', 'b', 'c']);
  sim.auto.go = false; sim.auto.said = false; sim.start(2); sim.phase('ready', 'a'); sim.step(300);
  const t = sim.board('a').turn, k = sim.bot(t.sp);
  k.go(); sim.until(() => sim.board(t.sp).phase === 'speak', 5);
  const early = k.said(); sim.step(600);
  ok(!early && sim.board('a').phase === 'speak', 'the second tap of a double tap on "I am ready" does not end the time to speak', [early, sim.board('a').phase]);
  sim.step(1200);
  const later = k.said(); sim.step(600);
  ok(later && sim.board('a').phase !== 'speak', 'a moment later "Done" works', [later, sim.board('a').phase]);
}

// ---- who said it best? ----
{
  // five players: four speak, one listens; everybody votes
  const sim = room(['a', 'b', 'c', 'd', 'e']);
  let hold = '', fav = '';
  sim.auto.best = (id, e) => (id === hold ? null : id !== fav ? fav : e.cards.map((c) => c[0]).find((x) => x !== id));
  sim.auto.encore = false;
  sim.start(2);
  sim.until(() => { fav = (sim.board('a').heats[0] || [])[1]; hold = ['a', 'b', 'c', 'd', 'e'].find((id) => (sim.board('a').heats[0] || []).indexOf(id) < 0); return sim.board('a').phase === 'best'; }, 200);
  sim.step(1500);
  let b = sim.board('a'), e = b.best;
  ok(b.phase === 'best' && e.cards.length === 4 && JSON.stringify(e.cards) === JSON.stringify(b.told) && e.ls.length === 5, 'after the last speaker of a heat: one card for each, and all five may vote', [b.phase, e.cards, e.ls]);
  ok(Object.keys(e.votes).length === 4 && !e.votes[hold] && Object.values(e.votes).every((x) => typeof x === 'string') && !Object.keys(e.open).length && !e.win.length, 'the votes wait, sealed, for the last voter', e);
  ok(!/"t":"bvote"[^}]*"w"/.test(wireText(sim)) && !/"t":"bopen"/.test(wireText(sim)), 'no shared row says who got a vote before all are in');
  ok(sim.bot(fav).voteBest(fav) === false, 'a vote for yourself is refused on your own screen');
  const before = Object.assign({}, b.scores), t0 = sim.t;
  sim.leave(hold);
  sim.until(() => sim.board(fav).phase === 'encore', 6);
  const see = ['a', 'b', 'c', 'd', 'e'].filter((id) => id !== hold);
  b = sim.board(fav); e = b.best;
  ok(b.phase === 'encore' && sim.t - t0 < 6000, 'a voter who leaves does not hold it up', sim.t - t0);
  sim.step(800);
  ok(see.every((id) => JSON.stringify(sim.board(id).best.win) === JSON.stringify([fav])) && e.n === 3 && e.of === 4, 'the encore names the same winner on every copy', [fav, e.win, e.n, e.of]);
  ok(b.scores[fav] === before[fav] + 2 && see.filter((id) => id !== fav).every((id) => b.scores[id] === before[id]), 'the winner gets 2, nobody else anything', [before, b.scores]);
  const last = b.bests[0], cardOf = b.told.find((x) => x[0] === fav);
  ok(last[1] === b.line && JSON.stringify(last[2]) === JSON.stringify([cardOf]), 'the board remembers the line and the manner', last);
  const lineWas = b.line; sim.bot(fav).said(); sim.step(400);
  sim.until(() => sim.bot(fav).canSay(), 6); sim.bot(fav).said(); sim.step(800);
  ok(['deal', 'ready', 'speak'].indexOf(sim.board(fav).phase) >= 0 && sim.board(fav).round === 2, '"Done" ends the encore and the next round begins', sim.board(fav).phase);
  ok(sim.board(fav).line !== lineWas && sim.board(fav).best === null, 'with a new line');
  sim.p(fav).send({ t: 'end' }); sim.until(() => sim.board(fav).phase === 'over', 20);
  const aw = G.awards(sim.board(fav));
  ok(aw.best.length === 1 && aw.best[0].line === lineWas && JSON.stringify(aw.best[0].cards) === JSON.stringify([cardOf]) && aw.best[0].n === 3, 'the final screen can name the best performance with its line and manner', aw.best);
  ok(sim.warns().length === 0, 'no copy warns', sim.warns());
}
{
  // the board in a heat of four: always six cards, all of different sound, and no card twice in the heat
  const ids = ['a', 'b', 'c', 'd'], ctx = { players: ids.map((id) => ({ id, name: id, here: true })), here: () => true, seated: () => true, name: (id) => id, rand: Math.random, msLeft: 0 };
  let bad = 0, n = 0;
  for (let g = 0; g < 200; g++) {
    let b = G.reduce(G.init(), { t: 'start', from: 'a' }, ctx); const seen = [];
    for (let k = 0; k < 4; k++) {
      n++; if (b.board.length !== 6 || new Set(b.board.map((m) => G.manners[m].f)).size !== 6 || b.board.some((m) => seen.includes(m)) || !G.dealt(b)) bad++;
      const m = b.board[g % 6]; seen.push(m); b.gone.push(m); b.told.push([b.turn.sp, m]); b.turn.done = true; b.phase = 'show'; b = G.reduce(b, { t: '@time' }, ctx);
    }
  }
  ok(n === 800 && bad === 0, 'every speaker of a heat has six cards of six different sounds, and none that was shown before', bad);
  // the first who was right gets one more, whatever the order at the table
  const c = S.commit(), vote = (key, id, m) => S.commitValue(G.voteValue(key, id, m)), b = G.reduce(G.init(), { t: 'start', from: 'a' }, ctx), t = b.turn;
  t.commit = c.c; t.seeds = { x: 'r'.repeat(22) }; t.pub = S.publicValue(t.seeds); t.rv = { salt: c.salt, nonce: c.nonce };
  const m = G.card(t, c.nonce), ls = t.ls.slice().reverse(); ls.forEach((id) => { const v = vote(t.key, id, m); t.votes[id] = v.c; t.open[id] = { m, s: v.salt }; t.vo.push(id); });
  const j = G.judge(t); ok(j.right.join() === ls.join() && G.tally([j.entry], ids)[ls[0]] === 2 && G.tally([j.entry], ids)[ls[1]] === 1 && G.tally([j.entry], ids)[t.sp] === 3, 'the first right pick counts one more; the order is the one in which the picks came in', j.entry);
}
{
  // on the rules alone: a tie, a modified voter, a vote for a stranger, nobody votes, too few cards
  const ids = ['a', 'b', 'c', 'd'], gone = new Set();
  const ctx = { players: ids.map((id) => ({ id, name: id, here: true })), here: (id) => !gone.has(id), seated: (id) => ids.indexOf(id) >= 0 && !gone.has(id), name: (id) => id, rand: Math.random, msLeft: 0 };
  // a heat whose last card has just been shown; all four spoke, n of them could be scored
  const heat = (n) => { gone.clear(); let b = G.reduce(G.init(), { t: 'start', from: 'a' }, ctx); b.at = 3; b.phase = 'show'; b.turn.done = true; b.told = b.heats[0].slice(0, n).map((id, i) => [id, b.board[i]]); return G.reduce(b, { t: '@time' }, ctx); };
  const vote = (b, from, w) => { const v = S.commitValue(G.bestValue(b.best.key, from, w)); b = G.reduce(b, { t: 'bvote', key: b.best.key, c: v.c, from }, ctx); return [b, { t: 'bopen', key: b.best.key, w, s: v.salt, from }]; };
  const ballot = (b, map) => { const opens = []; for (const from in map) { const r = vote(b, from, map[from]); b = r[0]; opens.push(r[1]); } if (b.phase === 'best') b = G.reduce(b, { t: '@time' }, ctx); for (const o of opens) b = G.reduce(b, o, ctx); if (b.phase === 'bopen') b = G.reduce(b, { t: '@time' }, ctx); return b; };
  let b = ballot(heat(4), { a: 'b', b: 'a', c: 'c', d: 'stranger' });
  ok(b.phase === 'encore' && !b.best.open.c && !b.best.open.d, 'a modified client cannot vote for itself, nor for someone who has no card', b.best.open);
  const self = S.commitValue(G.bestValue(b.best.key, 'c', 'c')), forged = JSON.parse(JSON.stringify(b.best)); forged.votes.c = self.c; forged.open.c = { w: 'c', s: self.salt };
  ok(G.judgeBest(forged).by.c.length === 0, 'and every copy would leave such a vote out, even if the scorekeeper took it');
  ok(b.best.win.slice().sort().join() === 'a,b' && b.best.n === 1 && b.scores.a === 2 && b.scores.b === 2 && !b.scores.c, 'a tie: both are named and both get 2', [b.best.win, b.scores]);
  ok(b.clock.ms === G.MS.encore, 'there is an encore, with its own time');
  { const e = ballot(heat(4), { a: 'b', b: 'c', c: 'd', d: 'a' });
    ok(e.phase === 'encore' && e.best.win.length === 4 && e.best.on && Object.values(e.scores).every((n) => n === 0) && G.audit(e, {}) === '', 'one vote for everybody: no points for anybody, and one encore all together', [e.best.win, e.scores]); }
  b = G.reduce(b, { t: 'bsaid', key: b.best.key, from: 'c' }, ctx); b = G.reduce(b, { t: 'bsaid', key: b.best.key, from: 'a' }, ctx);
  ok(b.phase === 'encore', 'the encore of two waits for the second; nobody else can end it');
  const alone = JSON.parse(JSON.stringify(b));
  b = G.reduce(b, { t: 'bsaid', key: b.best.key, from: 'b' }, ctx);
  ok(b.phase === 'deal' && b.round === 2 && b.best === null, 'both are done: the next round begins', [b.phase, b.round]);
  gone.add('b'); let g = G.reduce(alone, { t: '@people' }, ctx);
  ok(g.phase === 'deal', 'the second has gone: nobody waits', g.phase);
  b = ballot(heat(4), {});
  ok(b.phase === 'encore' && !b.best.win.length && !b.best.on && !b.bests.length && Object.values(b.scores).every((x) => x === 0) && b.clock.ms === G.MS.void, 'nobody voted: nobody wins, nothing is added to the score, no encore');
  ok(G.reduce(b, { t: '@time' }, ctx).phase === 'deal', 'and the game goes on');
  ok(heat(1).phase === 'deal' && heat(0).phase === 'deal', 'with fewer than two cards there is nothing to vote on: the next round begins at once');
  b = heat(3); gone.add('c'); gone.add('d'); b = G.reduce(b, { t: '@people' }, ctx); const x = vote(b, 'a', b.best.cards.map((c) => c[0]).find((id) => id !== 'a'))[0];
  ok(x.phase === 'best' && ballot(x, { b: 'a' }).phase !== 'best', 'only the voters who are here are waited for');
}
{
  const sim = room(['a', 'b', 'c', 'd']);
  sim.auto.encore = false; let hold = true, fav = '';
  sim.start(2); fav = sim.board('a').heats[0].find((id) => id !== 'a');
  sim.auto.best = (id, e) => (hold && id === 'd' ? null : id === fav ? e.cards.map((c) => c[0]).find((x) => x !== fav) : fav);
  sim.phase('best', 'b'); sim.step(1200);
  sim.leave('a'); hold = false;
  sim.until(() => sim.board('b').phase === 'encore', 30); sim.step(500);
  const b = sim.board('b');
  ok(b.best.win.length === 1 && b.best.win[0] === fav && sim.p('c').view().scorekeeper !== 'a', 'the copy that keeps score leaves in the middle of the vote: the next one carries it on', [fav, b.best.win, b.best.of]);
  sim.leave(fav); sim.step(1000);
  const stay = Object.keys(sim.tables)[0];
  ok(sim.board(stay).phase !== 'encore' || !sim.board(stay).best.on, 'the winner leaves: nobody waits for an encore', sim.board(stay).phase);
  sim.until(() => ['few', 'over'].indexOf(sim.board(stay).phase) >= 0, 20);
  ok(sim.board(stay).phase === 'few', 'and with two left the game waits for a third', sim.board(stay).phase);
}

// ---- a sealed pick stays the one that was sealed ----
// a keeps score with a modified copy: cheat(board, event, ctx, the real rules) decides what it writes
function crooked(cheat, play) {
  const real = G.reduce, sim = room(['a', 'b', 'c', 'd']);
  G.reduce = (b, ev, ctx) => (ctx.scorekeeper === 'a' ? cheat(b, ev, ctx, real, sim) : real(b, ev, ctx));
  try { play(sim); } finally { G.reduce = real; }
  return sim;
}
const HONEST = ['b', 'c', 'd'], warned = (sim) => HONEST.map((id) => sim.bot(id).warn);
{
  // 'swap': it picks wrong, reads the reveal, and puts a new commitment in the place of its own. 'late': it never picked at all.
  for (const how of ['swap', 'late']) {
    let key = '', before = [];
    const sim = crooked((b, ev, ctx, real, sim) => {
      if (!key && ev.t === 'open' && ev.from === 'a') return b;                // its own opening is kept back
      const n = real(JSON.parse(JSON.stringify(b)), ev, ctx), t = b.turn;
      if (key || !t || t.done || b.phase !== 'open' || !(ev.t === 'open' || ev.t === 'reveal') || (how === 'late') !== !t.votes.a || t.sp === 'a') return n;
      const rv = ev.t === 'reveal' ? { salt: ev.salt, nonce: ev.nonce } : t.rv;
      if (!rv || Object.keys(t.open).length + (ev.t === 'open' ? 1 : 0) < 2) return n;
      const m = G.card(t, rv.nonce), v = S.commitValue(G.voteValue(t.key, 'a', m));
      key = t.key; before = warned(sim);
      b.turn.votes.a = v.c; b.turn.open.a = { m, s: v.salt };
      return real(b, ev, ctx);
    }, (s) => {
      s.auto.vote = (id, t, m) => (id !== 'a' ? m : how === 'late' ? null : t.live.find((x) => x !== m));
      s.start(2); s.until(() => key && s.board('b').turn && s.board('b').turn.done, 120); s.step(600);
    });
    const d = sim.board('b').turn;
    ok(key && d.key === key && d.right.indexOf('a') >= 0 && before.join('') === '' && warned(sim).join() === 'swap,swap,swap',
      how === 'swap' ? 'a scorekeeper reads the reveal and then changes its own pick: every other copy warns its player' : 'a scorekeeper that never picked adds a right pick after the reveal: every other copy warns its player', [key, d.right, before, warned(sim)]);
  }
}
{
  // the same with the vote for the best performance: it waits for the others' votes, then moves its own
  let key = '', before = [];
  const sim = crooked((b, ev, ctx, real, sim) => {
    if (!key && ev.t === 'bopen' && ev.from === 'a') return b;
    b = real(b, ev, ctx);
    if (!key && b.phase === 'bopen' && HONEST.every((id) => b.best.open[id])) {
      const w = b.best.open.b.w === 'a' ? b.best.open.c.w : b.best.open.b.w, to = w === 'a' ? 'b' : w, v = S.commitValue(G.bestValue(b.best.key, 'a', to));
      key = b.best.key; before = warned(sim);
      b.best.votes.a = v.c;
      b = real(b, { t: 'bopen', key, w: to, s: v.salt, from: 'a' }, ctx);
    }
    return b;
  }, (s) => { s.auto.encore = false; s.start(2); s.until(() => key && s.board('b').phase === 'encore', 200); s.step(600); });
  ok(key && sim.board('b').phase === 'encore' && !!sim.board('b').best.open.a && before.join('') === '' && warned(sim).join() === 'swap,swap,swap', 'a scorekeeper moves its vote for the best performance after reading the others: every other copy warns its player', [key, before, warned(sim)]);
}
// ---- the board is written by the scorekeeper: a turn stays the turn it was, and the log holds only turns that were played ----
// in the phase `hold` a keeps back its own opening (and the clock); when `ready` says so it writes the board as `write` says
function forge(pick, ready, write, o) {
  let key = '', before = [], sim = null;
  const out = {}, step = (g) => { sim.p('a').fold(true); sim.step(g || 400); };
  sim = crooked((b, ev, ctx, real) => (!out.done && b.phase === (o && o.hold || 'open') && ((ev.from === 'a' && (ev.t === 'open' || ev.t === 'bopen')) || ev.t === '@time') ? b : real(b, ev, ctx)), (s) => {
    sim = s; s.auto.encore = false; if (pick) s.auto.vote = pick; if (o && o.best) s.auto.best = o.best;
    s.start(2); out.at = s.until(() => ready(s.board('a')), 200); s.step(300); before = warned(s);
    const g = () => s.p('a').board.g;
    write(g, step, s, out); out.done = true; step(600); if (o && o.finish) s.until(() => (s.board('b').best || s.board('b').turn).done, 8); out.warned = warned(s); out.board = JSON.parse(JSON.stringify(s.board('b')));
  });
  out.clean = before.join('') === ''; out.sim = sim; out.key = key;
  return out;
}
{
  const wrong = (id, t, m) => (id === 'a' ? t.live.find((x) => x !== m) : m);
  const allOpen = (b) => b.phase === 'open' && b.turn.sp !== 'a' && b.turn.rv && b.turn.votes.a && b.turn.ls.every((id) => id === 'a' || b.turn.open[id]);
  const pickNow = (t, m) => { const v = S.commitValue(G.voteValue(t.key, 'a', m)); t.votes.a = v.c; t.open.a = { m, s: v.salt }; };
  const every = (r, w) => r.at && r.clean && r.warned.join() === [w, w, w].join();
  const show = (r) => [r.at, r.clean, r.warned, r.board.turn && r.board.turn.right];

  let r = forge(wrong, allOpen, (g, step) => { const k = g().turn.key; g().turn.key = k + 'x'; step(); g().turn.key = k; pickNow(g().turn, G.card(g().turn, g().turn.rv.nonce)); }, { finish: true });
  ok(every(r, 'swap') && r.board.turn.right.includes('a'), 'the exchange with another turn shown in between: every other copy still warns its player', show(r));

  r = forge(wrong, allOpen, (g) => { const t = g().turn, m = G.card(t, t.rv.nonce), mine = t.live.find((x) => x !== m), i = t.live.indexOf(m), j = t.live.indexOf(mine); t.live[i] = mine; t.live[j] = m; });
  ok(every(r, 'redo'), 'the board of manners is put in another order after the reveal, so that another pick is right: every other copy warns', show(r));

  r = forge(wrong, allOpen, (g) => { const t = g().turn; t.seeds.a = 'another-random-value-000'; t.pub = S.publicValue(t.seeds); });
  ok(every(r, 'redo'), 'the scorekeeper exchanges its own random value after the reveal: every other copy warns', show(r));

  // it opens the turn early, reads the manner, and has the picks made again under another name with the same card
  r = forge(() => null, (b) => b.phase === 'vote' && b.turn.sp !== 'a', (g, step, s, out) => {
    g().phase = 'open'; step(); s.until(() => g().turn.rv, 5); out.read = !!g().turn.rv;
    const t = g().turn; out.t = JSON.parse(JSON.stringify(t)); s.auto.vote = (id, x) => G.card(out.t, out.t.rv.nonce);
    t.key += 'z'; t.rv = null; t.votes = {}; t.open = {}; t.done = false; t.end = ''; g().phase = 'vote'; g().clock = { id: t.key + ':vote', ms: 14000 }; step();
    s.until(() => g().phase === 'open', 5); out.asked = g().phase === 'open'; s.step(1000);
    out.said = new Set(s.wire.filter((w) => w.row.id === 'in:' + out.t.sp).flatMap((w) => JSON.parse(w.row.d).list).filter((x) => x.e.t === 'reveal').map((x) => x.e.key));
  });
  ok(every(r, 'redo') && r.read && r.asked, 'a turn that was opened early is played again under another name: every other copy warns', show(r));
  ok(r.asked && r.said.size === 1, 'and the speaker\'s copy does not open the same card twice', [...(r.said || [])]);

  // the speaker's old commitment is put back for the next turn: everybody knows that nonce already
  r = forge(null, (b) => b.phase === 'show' && b.turn.end === 'ok' && b.turn.sp !== 'a' && b.tn > 1, (g, step, s) => {
    const old = g().turn; const c = old.commit, sp = old.sp, n = g().tn;
    s.until(() => g().tn > n && g().turn && !g().turn.done, 40);
    g().turn.sp = sp; g().turn.commit = c; g().turn.ls = HONEST.concat('a').filter((id) => id !== sp); g().turn.seeds = {};
  }, { hold: 'none' });
  ok(every(r, 'redo'), 'a card that was opened before is dealt a second time: every other copy warns', show(r));

  // the log: one forged line after the other; each is taken back before the next
  const lines = {
    'points for a turn that never took place': (g) => g.log.push([g.gid + '.1.0.9.99', 'a', ['b', 'c', 'd'], 3]),
    'the same under an old turn number, with people who were never here': (g) => g.log.push([g.gid + '.1.0.0.0', 'a', ['x', 'y'], 2]),
    'a turn that counts twice': (g) => g.log.push(JSON.parse(JSON.stringify(g.log[0]))),
    'points for a best performance nobody voted for': (g) => g.bests.push([g.gid + '.1.0.best.1', g.line, [['a', g.board[0]]], 3, 3, ['b', 'c', 'd']])
  };
  forge(null, (b) => b.phase === 'speak' && b.log.length === 1, (g, step, s) => {
    s.auto.said = false;                                   // the turn waits meanwhile
    const add = (f) => { f(g()); g().scores = G.tally(g().log, g().players, g().bests); step(400); return warned(s).join(); };
    for (const name in lines) {
      const was = JSON.stringify([g().log, g().bests]), w = add(lines[name]), back = add((b) => { [b.log, b.bests] = JSON.parse(was); });
      ok(w === 'log,log,log' && back === ',,', name + ': every other copy warns, until it is taken back', [w, back]);
    }
  }, { hold: 'none' });
  // the result is never shown: the next turn begins and the log says what it likes (with the real time a result is shown)
  G.MS.show = 7000;
  r = forge(wrong, allOpen, (g, step, s) => {
    const t = g().turn; g().log.push([t.key, t.sp, t.ls.slice(), t.ls.length]); g().scores = G.tally(g().log, g().players, g().bests);
    t.done = true; t.end = 'ok'; g().phase = 'show'; const n = G.reduce(JSON.parse(JSON.stringify(g())), { t: '@time' }, s.p('a').ctx()); Object.assign(g(), n); step(800);
  });
  ok(r.at && r.clean && r.warned.every((w) => w === 'redo' || w === 'log'), 'a turn that is counted without its result being shown: every other copy warns', show(r));
  G.MS.show = 1500;

  // the vote for the best performance
  r = forge(null, (b) => b.phase === 'bopen' && b.best.votes.a && HONEST.every((id) => b.best.open[id]), (g, step) => {
    const k = g().best.key; g().best.key = k + 'x'; step(); g().best.key = k;
    const v = S.commitValue(G.bestValue(k, 'a', 'c')); g().best.votes.a = v.c; g().best.open.a = { w: 'c', s: v.salt };
  }, { best: (id) => ({ a: 'b', b: 'c', c: 'd', d: 'a' })[id], hold: 'bopen', finish: true });
  ok(every(r, 'swap') && r.board.best.win.join() === 'c', 'the vote for the best performance moved with another vote shown in between: every other copy warns', show(r));
}
{
  // honest people on bad connections: rows that take long, a copy that sleeps through whole turns, a take-over, a late joiner
  const sim = room(['a', 'b', 'c', 'd', 'e']);
  sim.start(2); sim.lag = 900;
  sim.until(() => sim.board('a').log.length >= 1, 60);
  sim.freeze('e'); const n0 = sim.board('b').log.length;
  sim.until(() => sim.board('b').log.length >= n0 + 2, 120); sim.join('f'); sim.step(1500); sim.thaw('e');
  sim.until(() => sim.board('b').phase === 'open' || sim.board('b').phase === 'bopen', 60);
  sim.lag = 100; sim.leave('a');
  const n1 = sim.board('b').tn;
  sim.until(() => sim.board('b').tn >= n1 + 3 && sim.board('b').turn.done, 200); sim.step(500);
  ok(sim.board('b').tn >= n1 + 3 && sim.same() && sim.warns().length === 0, 'slow rows, a copy that slept through two turns, a new scorekeeper and a late joiner: no copy warns', [sim.board('b').tn, sim.warns()]);
}
{
  // an honest game: the scorekeeper leaves while the picks are being opened, a voter leaves too, somebody arrives; nobody is accused
  const sim = room(['a', 'b', 'c', 'd', 'e', 'f']);
  sim.auto.reveal = false; sim.start(2);
  sim.until(() => sim.board('b').phase === 'open' && sim.board('b').turn.sp !== 'a', 200);
  const t = sim.board('b').turn, quit = t.ls.find((id) => id !== 'a'), stay = t.ls.find((id) => id !== 'a' && id !== quit);
  sim.leave('a'); sim.leave(quit); sim.join('h'); sim.auto.reveal = true;
  sim.until(() => sim.board(stay).best && sim.board(stay).phase === 'bopen', 200); sim.until(() => sim.board(stay).phase === 'over' || sim.board(stay).round === 2, 200);
  ok(sim.board(stay).log.length > 0 && sim.warns().length === 0, 'the scorekeeper and a voter leave during the opening and somebody arrives: no copy warns', [sim.board(stay).log.length, sim.warns()]);
}
{
  // on the rules alone: a second pick is refused while choosing and after it; without a pick an opening is worth nothing
  const ids = ['a', 'b', 'c'], ctx = { players: ids.map((id) => ({ id, name: id, here: true })), here: () => true, seated: (id) => ids.includes(id), name: (id) => id, rand: Math.random, msLeft: 0 };
  let b = G.reduce(G.init(), { t: 'start', from: 'a' }, ctx);
  const c = S.commit(), sp = b.turn.sp, [x, y] = b.turn.ls, key = b.turn.key;
  b = G.reduce(b, { t: 'commit', c: c.c, from: sp }, ctx);
  for (const id of [x, y]) b = G.reduce(b, { t: 'seed', key, c: c.c, r: 'random-value-of-' + id, from: id }, ctx);
  b = G.reduce(G.reduce(b, { t: '@time' }, ctx), { t: '@time' }, ctx);
  const m = G.card(b.turn, c.nonce), v1 = S.commitValue(G.voteValue(key, x, b.turn.live.find((i) => i !== m))), v2 = S.commitValue(G.voteValue(key, y, m));
  b = G.reduce(b, { t: 'vote', key, c: v1.c, from: x }, ctx); b = G.reduce(b, { t: 'vote', key, c: v2.c, from: x }, ctx);
  const first = b.phase === 'vote' && b.turn.votes[x] === v1.c;
  b = G.reduce(b, { t: '@time' }, ctx);
  b = G.reduce(b, { t: 'vote', key, c: v2.c, from: x }, ctx); b = G.reduce(b, { t: 'vote', key, c: v2.c, from: y }, ctx);
  b = G.reduce(b, { t: 'open', key, m, s: v2.salt, from: y }, ctx);
  ok(first && b.phase === 'open' && b.turn.votes[x] === v1.c && !b.turn.votes[y] && !b.turn.open[y], 'an honest scorekeeper takes one pick from each player, and none once choosing is over', [b.phase, b.turn.votes]);
  b = G.reduce(b, { t: 'reveal', key, salt: c.salt, nonce: c.nonce, from: sp }, ctx); if (!b.turn.done) b = G.reduce(b, { t: '@time' }, ctx);
  const forged = JSON.parse(JSON.stringify(b.turn)); forged.open[y] = { m, s: v2.salt };
  ok(b.turn.end === 'ok' && !b.scores[y] && !b.scores[sp] && G.judge(forged).right.length === 0, 'somebody who never picked scores nothing, not even with an opening on the board', [b.turn.end, b.scores]);
}

// ---- a sealed pick names its player; and no guest can make the others doubt an honest scorekeeper ----
{
  // d is a guest with a modified copy; a keeps score and is honest. In one turn d copies a neighbour's sealed pick and then
  // the opening of it; in the next ones it sends what was opened long ago, or a word that is no commitment at all.
  const sim = room(['a', 'b', 'c', 'd']), did = {}, tried = { copy: 0, old: 0, word: 0, card: 0, best: 0 }; let oldPick = null, oldCard = null, got = 0, fair = 0, first = '';
  sim.auto.vote = (id, t, m) => (id === 'd' ? null : m); sim.auto.best = (id, e) => (id === 'd' ? null : e.cards.map((c) => c[0]).find((x) => x !== id));
  sim.start(2);
  for (let i = 0; i < 3000 && sim.board('a').phase !== 'over'; i++) {
    sim.step(100);
    const b = sim.board('d'), t = b.turn, e = b.best, p = sim.p('d'), k = sim.bot('d');
    if (t && t.rv && t.sp !== 'd' && !oldCard) oldCard = t.commit;
    // its own next card: one that everybody has seen opened (its copy is made to believe that this is right)
    if (oldCard && !(t && t.sp === 'd' && !t.done) && b.commits.d && b.commits.d !== oldCard && !did['c' + b.tn]) { did['c' + b.tn] = 1; tried.card++; p.send({ t: 'commit', c: oldCard }); }
    if (t && t.sp !== 'd') {
      const v = t.ls.find((x) => x !== 'd' && t.votes[x]);
      if (b.phase === 'vote' && !did['v' + t.key] && v) {
        const how = !oldPick || tried.old && tried.word ? 'copy' : tried.old ? 'word' : 'old';
        did['v' + t.key] = how; tried[how]++; p.send({ t: 'vote', key: t.key, c: how === 'copy' ? t.votes[v] : how === 'old' ? oldPick : '__defineGetter__' });
      }
      if (b.phase === 'open' && did['v' + t.key] === 'copy') { const w = t.ls.find((x) => t.open[x] && t.votes[x] === t.votes.d); if (w && !did['o' + t.key]) { did['o' + t.key] = 1; p.send({ t: 'open', key: t.key, m: t.open[w].m, s: t.open[w].s }); } }
      if (t.done && !did['d' + t.key]) { did['d' + t.key] = 1; got += t.right.includes('d') || t.open.d ? 1 : 0; fair += t.right.length; const o = Object.keys(t.open)[0]; if (o && !oldPick) oldPick = t.votes[o]; }
    }
    if (e) {
      const v = e.ls.find((x) => x !== 'd' && e.votes[x]);
      if (b.phase === 'best' && v && !did['v' + e.key]) { did['v' + e.key] = 1; tried.best++; p.send({ t: 'bvote', key: e.key, c: e.votes[v] }); }
      if (b.phase === 'bopen' && !did['o' + e.key]) { const w = e.ls.find((x) => e.open[x] && e.votes[x] === e.votes.d); if (w) { did['o' + e.key] = 1; p.send({ t: 'bopen', key: e.key, w: e.open[w].w, s: e.open[w].s }); } }
      if (e.open.d && !did['g' + e.key]) { did['g' + e.key] = 1; got++; }
    }
    if (!first && ['a', 'b', 'c'].some((id) => sim.bot(id).warn)) first = b.phase + ' ' + (t && t.key) + ' ' + ['a', 'b', 'c'].map((id) => sim.bot(id).warn);
  }
  ok(sim.board('a').phase === 'over' && tried.copy > 0 && tried.best > 0 && got === 0 && fair === 12, 'a guest who sends a neighbour\'s sealed pick or vote and then the opening of it gets nothing, and the others lose nothing', [tried, got, fair]);
  ok(tried.old > 0 && tried.word > 0 && tried.card > 0 && first === '', 'a guest who sends an opened pick, an opened card or a made-up one puts no warning on any other screen', [tried, first]);
}
{
  // the scorekeeper, modified, keeps the board from being what the rules deal, or leaves out what an honest player sent
  const every = (r, w) => r.at && r.clean && r.warned.join() === [w, w, w].join(), show = (r) => [r.at, r.clean, r.warned, r.board.turn && r.board.turn.right];
  const talk = (b) => b.phase === 'speak' && b.turn.sp === 'a', other = (b) => b.phase === 'speak' && b.turn.sp !== 'a';
  let r = forge(null, talk, (g) => { g().turn.ls.push('b', 'c', 'd'); }, { hold: 'none', finish: true });
  ok(every(r, 'redo') && G.judge(r.board.turn).right.length === 3, 'every listener stands twice in the list of a turn: every other copy warns, and counts each once', show(r));
  r = forge(null, talk, (g) => { const t = g().turn; t.ls.push('a'); }, { hold: 'none' });
  ok(every(r, 'redo'), 'the speaker is also one of the listeners: every other copy warns', show(r));
  r = forge(null, (b) => b.phase === 'show' && b.tn === 1, (g, step, s) => { s.until(() => g().tn === 2, 20); g().turn.live = g().turn.live.slice(0, 1); }, { hold: 'none' });
  ok(every(r, 'redo'), 'a speaker is dealt from other manners than those on the board: every other copy warns', show(r));
  r = forge(() => null, (b) => b.phase === 'vote' && b.turn.sp !== 'a', (g, step, s) => { g().phase = 'open'; step(); s.until(() => g().turn.rv, 5); g().phase = 'vote'; g().turn.rv = null; step(); const t = g().turn; t.votes.a = 'x'.repeat(32); }, { hold: 'none' });
  ok(r.at && r.clean && r.warned.every((w) => w === 'swap' || w === 'redo' || w === 'check'), 'a turn goes back from the opening to the picking: every other copy warns', show(r));
  // it reads the reveal and then lets the turn count for nothing
  r = forge(null, (b) => b.phase === 'open' && b.turn.sp !== 'a' && b.turn.rv && b.turn.votes.a, (g) => { const t = g().turn; t.end = 'noreveal'; t.done = true; g().phase = 'show'; });
  ok(every(r, 'check'), 'a card was opened and holds, but the turn is said to have failed: every other copy warns', show(r));
  // points carried into a game that never was
  r = forge(null, (b) => b.phase === 'speak' && b.log.length === 1, (g, step, s) => { s.auto.said = false; g().gid += 1; g().turn.key = g().gid + g().turn.key.slice(1); }, { hold: 'none' });
  ok(every(r, 'log') || every(r, 'redo'), 'another game number in the middle of a game, with the old points: every other copy warns', show(r));
  for (const kind of ['seed', 'vote', 'reveal', 'open', 'bvote', 'bopen']) {
    let n = 0;
    const sim = crooked((b, ev, ctx, real) => (ev.t === kind && ev.from === 'b' ? (n++, b) : real(b, ev, ctx)), (s) => { s.auto.encore = false; s.start(2); s.until(() => n > 0, 150); s.step(400); });
    ok(n > 0 && warned(sim).join() === { seed: 'seed', reveal: 'check' }[kind] + ',,' || n > 0 && warned(sim).join() === 'vote,,', 'a scorekeeper that leaves out what b sent (' + kind + '): b\'s own copy tells b', [n, warned(sim)]);
  }
  // an honest copy next to one that keeps score, falls silent for 12 s and then calls the table by another name
  for (const slept of [false, true]) {
    let t = 1000; const T = { board: { tb: 'one' }, clk: () => t, keyEpoch: () => 0 }, k = new G.Keeper(T), b = G.init(), v = { me: 'b', scorekeeper: 'a', term: 1, rev: 1, players: [{ id: 'a' }, { id: 'b' }] };
    k.follow(v, b); const was = k.past;
    if (!slept) for (let i = 0; i < 48; i++) { t += 250; k.follow(v, b); } else t += 12000;
    v.rev = 2; T.board.tb = 'two'; k.follow(v, b);
    ok((k.past === was) === !slept, slept ? 'a copy that slept takes the table as it is now' : 'silence and another name for the table do not make a copy forget what it saw');
  }
}
{
  // honest: the scorekeeper leaves and the next one has a board that is a moment older. What came too early for it is asked again
  for (const [late, early] of [['vote', 'speak'], ['open', 'vote']]) {
    const sim = room(['a', 'b', 'c', 'd']); let old = null, key = '';
    sim.auto.reveal = true; sim.start(2);
    sim.until(() => sim.board('a').turn.sp === 'b' && sim.board('a').phase === 'ready', 200);
    for (let i = 0; i < 400; i++) {
      const b = sim.board('b');
      if (b.phase === early) { old = JSON.parse(JSON.stringify(sim.p('b').board)); key = b.turn.key; }
      if (old && sim.board('a').turn.key === key && (late === 'vote' ? sim.board('c').phase === 'vote' && sim.bot('c').votes[key] : sim.bot('b').did['rv' + key])) break;
      sim.run(50, 50); for (const id in sim.tables) { const k = sim.bot(id); k.step(); const x = sim.board(id); if (x.phase === 'ready' && x.turn.sp === id) k.go(); if (x.phase === 'speak') k.said(); if (x.phase === 'vote' && !k.cannotVote()) k.vote(sim.bot(x.turn.sp).manner()); }
    }
    sim.leave('a'); sim.p('b').board = old; sim.p('b').setClock(old.clock);
    sim.until(() => sim.board('c').turn.key === key && sim.board('c').turn.done, 40); sim.step(300);
    const t = sim.board('c').turn;
    ok(t.key === key && t.end === 'ok' && t.right.length >= 2 && t.right.includes('c') && t.right.includes('d') && sim.warns().length === 0, 'the next scorekeeper begins with the board before the ' + (late === 'vote' ? 'picks' : 'opening') + ': nothing is lost and no copy warns', [t.key === key, t.end, t.right, sim.warns()]);
  }
}
{
  // honest: a listener taps "Watch instead" and "Sit down again" during the deal, so their random value comes to nothing
  const sim = room(['a', 'b', 'c', 'd']); sim.start(2); sim.lag = 400;
  sim.until(() => { const t = sim.board('a').turn; return t && t.sp !== 'a' && sim.board('a').phase === 'show'; }, 100);
  let t = null; const id = 'd';
  for (let i = 0; i < 2000 && !t; i++) { sim.step(100); const x = sim.board(id).turn; if (sim.board(id).phase === 'deal' && x.sp !== id && sim.bot(id).seeded[x.key]) t = x; }
  sim.watch(id); sim.step(900); sim.sit(id); sim.until(() => sim.board(id).turn.key === t.key && sim.board(id).turn.done, 40); sim.step(500);
  ok(!sim.board(id).turn.seeds[id] && sim.board(id).turn.end === 'ok' && sim.warns().length === 0, 'a listener stands up and sits down again during the deal: no warning about their part in it', [sim.board(id).turn.seeds, sim.warns()]);
}
{
  // honest: after a heat and its vote too few are left to begin the next; a third sits down later
  const sim = room(['a', 'b', 'c']);
  sim.start(2); sim.until(() => sim.board('b').phase === 'encore', 120); sim.leave('a');
  sim.until(() => sim.board('b').phase === 'few', 40);
  sim.join('z'); sim.until(() => sim.board('b').phase === 'over', 200); sim.step(500);
  const b = sim.board('b');
  ok(b.phase === 'over' && b.bests.length === 2 && b.log.length === 6 && sim.warns().length === 0, 'the round that was over is not played again, and no copy warns', [b.phase, b.round, b.bests.length, b.log.length, sim.warns()]);
}
{
  // the same in the middle of a round of two heats: the round is dealt again, so its first heat has two votes
  const sim = room(['a', 'b', 'c', 'd', 'e', 'f']);
  sim.start(2); sim.until(() => sim.board('b').heat === 1 && sim.board('b').phase === 'deal', 120);
  for (const id of ['a', 'd', 'e', 'f']) sim.leave(id);
  sim.until(() => sim.board('b').phase === 'few', 60); sim.join('z');
  sim.until(() => sim.board('b').bests.length === 2, 120); sim.step(500);
  ok(sim.board('b').bests.length === 2 && sim.board('b').round === 1 && sim.warns().length === 0, 'a round that broke off is dealt again: no copy warns', [sim.board('b').bests, sim.warns()]);
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
