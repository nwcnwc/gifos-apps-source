// Head Count rules, tested under node: the points, the commit-and-open steps, and whole games played by
// several simulated copies over a shared store (party-kit's simulator), with players who leave and who cheat.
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
const HC = globalThis.HC, S = Party.secrets;
let pass = 0, fail = 0;
function ok(cond, what, detail) {
  if (cond) { pass++; console.log('PASS ' + what); } else { fail++; console.log('FAIL ' + what + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')); }
}

// ---------------------------------------------------------------- statements ----
{
  const st = HC.statements();
  ok(st.length >= 150, 'at least 150 statements', st.length);
  ok(new Set(st.map((s) => s.id)).size === st.length && new Set(st.map((s) => s.text)).size === st.length, 'no statement twice');
  ok(st.every((s) => /^I /.test(s.text) && /\.$/.test(s.text) && s.text.length <= 90), 'every statement is one short sentence about "I"', st.filter((s) => !/^I /.test(s.text) || s.text.length > 90).map((s) => s.id));
}

// ---------------------------------------------------------------- points ----
{
  ok(HC.points(3, 3) === 3 && HC.points(2, 3) === 1 && HC.points(4, 3) === 1 && HC.points(1, 3) === 0 && HC.points(0, 0) === 3, 'the exact count 3, one off 1, else 0, with any number of players');
  ok(HC.points(null, 3) === 0, 'no guess, no points');
  { const F = HC.first(), all = HC.statements(); ok(F.length === window.PARTY_CONTENT.first.length && F.length >= 40 && F.every((i) => all[i]), 'every statement on the list of the best is in the pack', F.length);
    const ctx = { players: ['a', 'b', 'c'].map((id) => ({ id, name: id, here: true })), seated: () => true, name: (id) => id, rand: Math.random, msLeft: 0 }; let b = HC.game.init(), late = 0;
    for (let i = 0; i < F.length; i++) { b.phase = 'lobby'; b = HC.game.reduce(b, { t: 'start', from: 'a' }, ctx); if (!F.includes(b.s)) late++; }
    b.phase = 'lobby'; b = HC.game.reduce(b, { t: 'start', from: 'a' }, ctx); ok(late === 0 && !F.includes(b.s), 'the best statements are dealt first, then the others', [late, b.s]);
    ok(HC.awards({ scores: { a: 5, b: 5 }, st: { a: { x: 4 }, b: { x: 4 } } })[0].ids.join() === 'a,b', 'two with as many exact guesses share the award'); }
  const key = '1.1', mk = (kind, id, v) => { const c = S.commitValue(HC.value(kind, key, id, v)); return { c: c.c, salt: c.salt }; };
  const a = mk('a', 'ann', 1), g = mk('g', 'ann', 2);
  ok(JSON.stringify(HC.checkOpen(key, 'ann', a.c, g.c, { a: 1, as: a.salt, g: 2, gs: g.salt })) === JSON.stringify({ a: 1, g: 2, bad: false }), 'an honest opening fits');
  ok(HC.checkOpen(key, 'ann', a.c, g.c, { a: 0, as: a.salt, g: 2, gs: g.salt }).bad && HC.checkOpen(key, 'ann', a.c, g.c, { a: 0, as: a.salt, g: 2, gs: g.salt }).a === null, 'an answer changed after committing does not fit');
  ok(HC.checkOpen(key, 'ann', a.c, g.c, { a: 1, as: a.salt, g: 3, gs: g.salt }).bad, 'a guess changed after committing does not fit');
  ok(HC.checkOpen(key, 'bob', a.c, g.c, { a: 1, as: a.salt, g: 2, gs: g.salt }).bad, 'a commitment copied from another player opens to nothing');
  ok(HC.checkOpen('1.2', 'ann', a.c, g.c, { a: 1, as: a.salt, g: 2, gs: g.salt }).bad, 'a commitment from an earlier round opens to nothing');
  ok(!HC.checkOpen(key, 'ann', a.c, g.c, {}).bad && HC.checkOpen(key, 'ann', a.c, g.c, {}).a === null, 'no opening is no answer, not a failed one');
  const b = mk('a', 'bob', 0), bg = mk('g', 'bob', 1), c = mk('a', 'cy', 1), cg = mk('g', 'cy', 2);
  const r = HC.tally(key, ['ann', 'bob', 'cy'], { ann: a.c, bob: b.c, cy: c.c }, { ann: g.c, bob: bg.c, cy: cg.c },
    { ann: { a: 1, as: a.salt, g: 2, gs: g.salt }, bob: { a: 0, as: b.salt, g: 1, gs: bg.salt }, cy: { a: 1, as: c.salt, g: 2, gs: cg.salt } });
  ok(r.count === 2 && r.yes.join() === 'ann,cy' && r.no.join() === 'bob' && r.pts.ann === 3 && r.pts.bob === 1 && r.pts.cy === 3, 'the tally: count, who said Yes, points', r);
  const r2 = HC.tally(key, ['ann', 'bob', 'cy'], { ann: a.c, bob: b.c, cy: c.c }, { ann: g.c, bob: bg.c, cy: cg.c },
    { ann: { a: 1, as: a.salt, g: 2, gs: g.salt }, bob: { a: 0, as: b.salt, g: 1, gs: bg.salt } });
  ok(r2.count === 1 && r2.none.join() === 'cy' && r2.pts.cy === 0 && r2.pts.bob === 3, 'a player who never opens counts as no answer and scores nothing', r2);
  ok(HC.maskSet('', 3) === '0001' && HC.maskOr('0100', '1') === '1100' && HC.maskFree('101', 4).join() === '1,3', 'the list of shown statements');
}

// ---------------------------------------------------------------- a table of simulated copies ----
// Bots follow a plan per round: sim.plan['1.2'] = { a: { a: 1, g: 3 }, ... } (game.round as dealt: the round key).
// A bot with no plan for the round, or no entry in it, does nothing. sim.vote: bots pick the first Yes that is not them.
function room(names, o) {
  const sim = Party.sim(HC.game, names, Object.assign({ side: [] }, o || {}));
  sim.keepers = {};
  sim.k = (id) => { if (!sim.keepers[id] || sim.keepers[id].p !== sim.p(id)) sim.keepers[id] = new HC.Keeper(sim.p(id)); return sim.keepers[id]; };
  sim.plan = {}; sim.vote = true; sim.did = {};
  sim.step = (ms) => {
    for (let end = sim.t + ms; sim.t < end;) {
      sim.run(100, 50);
      for (const id in sim.tables) {
        if (sim.tables[id].frozen) continue;
        const k = sim.k(id), v = sim.p(id).view(), b = v.board;
        k.step();
        if (!b || !k.dealt()) continue;
        const plan = (sim.plan[b.key] || {})[id], tag = id + b.key + b.phase;
        if (sim.did[tag]) continue;
        if (b.phase === 'answer' && plan && plan.a != null) { sim.did[tag] = 1; k.answer(!!plan.a); }
        if (b.phase === 'guess' && plan && plan.g != null) { sim.did[tag] = 1; k.guess(plan.g); }
        if (b.phase === 'pick' && sim.vote) { const to = b.res.yes.find((x) => x !== id && b.players.includes(x)); if (to) { sim.did[tag] = 1; sim.p(id).send({ t: 'vote', k: b.key, to }); } }
      }
    }
  };
  sim.until = (fn, max) => { for (let i = 0; i < (max || 900) && !fn(); i++) sim.step(100); return fn(); };
  sim.at = (id, round, phase) => sim.until(() => { const b = sim.board(id); return b && b.round === round && b.phase === phase; });
  sim.settle = () => { sim.step(400); return same(sim); };
  return sim;
}
const all = (sim, fn) => Object.keys(sim.tables).every((id) => fn(sim.board(id), id));
function same(sim) { const ids = Object.keys(sim.tables).filter((id) => !sim.tables[id].frozen), j = JSON.stringify(sim.board(ids[0])); return ids.every((id) => JSON.stringify(sim.board(id)) === j); }
// What any device could read in the rows written from `from` up to (not including) the first opening.
function publicBeforeOpening(sim, from) {
  const out = { opens: 0, keys: new Set(), text: '' };
  for (const w of sim.wire.slice(from)) {
    let d; try { d = JSON.parse(w.row.d); } catch (e) { continue; }
    if (/^in:/.test(w.row.id)) {
      if ((d.list || []).some((it) => it.e && it.e.t === 'open')) break;
      for (const it of d.list || []) for (const k of Object.keys(it.e || {})) out.keys.add('intent.' + k);
    } else if (w.row.id === 'board') for (const k of Object.keys(d.g || {})) { if (k !== 'open' || Object.keys(d.g.open).length) out.keys.add('board.' + k); }
    out.text += w.row.d + '\n';
  }
  return out;
}

// ---------------------------------------------------------------- game 1: six seats, the whole game ----
{
  const sim = room(['a', 'b', 'c', 'd', 'e']); sim.step(3000);
  ok(all(sim, (b) => b && b.phase === 'lobby') && sim.p('a').view().scorekeeper === 'a', 'five sit down; the first seat keeps score');
  sim.plan['1.1'] = { a: { a: 1 }, b: { a: 0 }, c: { a: 1 }, d: { a: 1 }, e: { a: 0 } };
  const w0 = sim.wire.length;
  sim.p('c').send({ t: 'start' });
  ok(sim.until(() => all(sim, (b) => b.phase === 'guess')) && all(sim, (b) => b.round === 1 && b.players.length === 5 && b.s >= 0), 'anyone can start; one statement for all five; when all have answered the guessing starts at once');
  ok(sim.p('b').view().clockMs === 15000 && sim.p('b').view().msLeft > 13000, 'guessing has 15 s', sim.p('b').view().clockMs);
  ok(sim.k('a').mine().answer === 1 && sim.k('b').mine().answer === 0 && sim.k('a').taken().a === 1, 'a copy knows its own answer', sim.k('a').mine());
  sim.plan['1.1'] = { a: { g: 3 }, b: { g: 3 }, c: { g: 2 }, d: { g: 0 }, e: { g: 4 } };
  sim.vote = false;
  ok(sim.until(() => all(sim, (b) => b.phase === 'reveal')) && sim.settle(), 'when all five have guessed the answers are opened, and the reveal is the same on every copy');
  const pub = publicBeforeOpening(sim, w0);
  ok([...pub.keys].every((k) => !/^(intent\.(a|as|g|gs|to)|board\.(open|res))$/.test(k)) && pub.keys.has('intent.c') && pub.keys.has('board.ans') && pub.keys.has('board.gs'),
    'before the opening the shared rows hold commitments only: no answer, no guess, no count', [...pub.keys]);
  const salts = ['a', 'b', 'c', 'd', 'e'].flatMap((id) => Object.values(sim.k(id).made).map((m) => m.salt));
  ok(salts.length === 10 && salts.every((x) => x.length >= 22 && pub.text.indexOf(x) < 0), 'nor a salt: a commitment cannot be opened by trying Yes and No');
  const r1 = sim.board('e').res;
  ok(r1.count === 3 && r1.yes.join() === 'a,c,d' && r1.no.join() === 'b,e' && r1.none.length === 0, 'the count, then who said Yes', r1);
  ok(r1.pts.a === 3 && r1.pts.b === 3 && r1.pts.c === 1 && r1.pts.d === 0 && r1.pts.e === 1, 'exact 3, one off 1', r1.pts);
  ok(all(sim, (b, id) => !sim.k(id).warn), 'every copy counted the points itself and agrees with the board');
  ok(sim.at('a', 1, 'pick') && sim.p('a').view().clockMs === 10000, 'then the table picks whose Yes surprised them most (10 s)');
  sim.p('a').send({ t: 'vote', k: '1.1', to: 'a' }); sim.p('b').send({ t: 'vote', k: '1.1', to: 'b' }); sim.step(500);
  ok(!sim.board('c').votes.a && !sim.board('c').votes.b, 'nobody can pick themselves, or someone who said No', sim.board('c').votes);
  sim.vote = true;
  sim.at('a', 1, 'story'); sim.settle();
  const s1 = sim.board('b');
  ok(s1.teller === 'a' && s1.queue.join() === 'a,c,d' && s1.tally.a === 4 && s1.tally.c === 1, 'the most picked Yes gets the floor', [s1.teller, s1.queue, s1.tally]);
  ok(sim.p('b').view().clockMs === 20000 && HC.game.holders(s1).join() === 'a', 'the story has 20 s');
  sim.p('a').send({ t: 'pass', k: s1.key }); sim.step(600);
  ok(sim.board('d').teller === 'c' && sim.p('d').view().clockMs === 20000 && sim.p('d').view().msLeft > 18500 && sim.board('d').phase === 'story', '"Rather not" passes the floor to the next person, with a fresh 20 s', sim.board('d').teller);
  sim.p('e').send({ t: 'pass', k: s1.key }); sim.step(400);
  ok(sim.board('d').teller === 'c', 'only the person with the floor can pass it on');
  sim.step(4000);
  const left0 = sim.p('d').view().msLeft;
  sim.p('b').send({ t: 'more', k: s1.key }); sim.step(600);
  const left1 = sim.p('d').view().msLeft;
  ok(sim.board('d').more === true && left1 > left0 + 13500 && left1 <= left0 + 15000, '"One more?" adds 15 s', [left0, left1]);
  sim.p('d').send({ t: 'more', k: s1.key }); sim.step(600);
  ok(sim.p('d').view().msLeft <= left1, 'once per story');
  sim.p('c').send({ t: 'done', k: s1.key });
  ok(sim.at('a', 2, 'answer'), 'when the story is over round 2 starts');
  ok(sim.board('a').st.c.t === 1 && sim.board('a').st.a.v === 4 && sim.board('a').st.a.x === 1 && !sim.board('a').res, 'the board remembers who told a story, who surprised, who guessed exactly', sim.board('a').st);

  // round 2: a late joiner watches; nobody says Yes, so there is no story
  sim.join('f'); sim.step(2500);
  ok(sim.board('f') && sim.board('f').round === 2 && !sim.board('f').players.includes('f') && !sim.k('f').dealt(), 'a late joiner sees the round at once and is not dealt into it');
  ok(sim.k('f').answer(true) === false && sim.k('f').mine() === null, 'and cannot answer in it');
  sim.plan['1.2'] = { a: { a: 0, g: 0 }, b: { a: 0, g: 1 }, c: { a: 0, g: 0 }, d: { a: 0, g: 2 }, e: { a: 0, g: 0 } };
  sim.at('a', 2, 'reveal');
  ok(sim.board('a').res.count === 0 && sim.board('a').res.pts.a === 3 && sim.board('a').res.pts.b === 1 && sim.board('a').res.pts.d === 0, 'a count of zero is a count too', sim.board('a').res);
  ok(sim.at('a', 3, 'answer') && sim.t > 0, 'with no Yes there is no story: the next round starts after the reveal');
  ok(sim.board('a').players.includes('f') && sim.board('a').players.length === 6 && sim.board('a').scores.f === 0, 'the late joiner plays from the next round');

  // round 3: e does not answer in time; d leaves while the others guess; f tries to change the answer
  sim.plan['1.3'] = { a: { a: 1 }, b: { a: 1 }, c: { a: 0 }, d: { a: 1 }, f: { a: 1 } };
  sim.step(11000);
  ok(sim.board('a').phase === 'answer' && Object.keys(sim.board('a').ans).length === 5, 'the answering waits for the last player, up to 12 s');
  sim.at('a', 3, 'guess');
  ok(!sim.board('a').ans.e && sim.p('a').view().msLeft > 14000, 'a player who does not answer in 12 s is not waited for');
  sim.leave('d'); sim.step(800);
  ok(!sim.board('a').players.includes('d') && !sim.board('a').ans.d && sim.board('a').phase === 'guess', 'a player leaves in the middle of the round: their answer is dropped and the round goes on');
  // f's copy is modified: it will open "No" although it committed to "Yes"
  const kf = sim.k('f'); for (const c in kf.made) if (kf.made[c].kind === 'a') kf.made[c].v = 0;
  sim.plan['1.3'] = { a: { g: 2 }, b: { g: 2 }, c: { g: 3 }, e: { g: 2 }, f: { g: 3 } };
  sim.at('a', 3, 'reveal'); sim.settle();
  const r3 = sim.board('b').res;
  ok(r3.n === 5 && r3.count === 2 && r3.yes.join() === 'a,b' && r3.none.join() === 'e,f' && r3.bad.join() === 'f', 'the leaver is not counted; the changed answer is refused and shown as such', r3);
  ok(r3.a === 4 && r3.pts.f === 0 && r3.g.e === 2 && r3.pts.e === 0 && r3.pts.a === 3 && r3.pts.c === 1, 'five play and four answered: exact 3, one off 1; a refused opening scores nothing; a player without an answer may still guess, but scores nothing even with the exact count', r3.pts);
  ok(all(sim, (b, id) => !sim.k(id).warn) && same(sim), 'every copy still agrees with the board');

  // round 4: the scorekeeper leaves in the middle of the round
  sim.plan['1.4'] = { a: { a: 1 }, b: { a: 1 }, c: { a: 0 }, e: { a: 1 } };
  sim.at('b', 4, 'answer'); sim.step(600);
  const term0 = sim.p('b').view().term;
  ok(Object.keys(sim.board('b').ans).length === 4, 'four of five have answered');
  sim.leave('a');
  ok(sim.until(() => all(sim, (b, id) => sim.p(id).view().scorekeeper === 'b' && sim.p(id).view().term > term0), 400), 'the scorekeeper leaves in the middle of a round: the next seat keeps score');
  ok(sim.board('c').round === 4 && sim.board('c').ans.b && sim.board('c').ans.e && !sim.board('c').ans.a, 'and carries the round on from the board alone: the answers already given stand', sim.board('c').phase);
  sim.plan['1.4'] = { b: { g: 2 }, c: { g: 3 }, e: { g: 2 }, f: { a: 0, g: 1 } };
  sim.at('b', 4, 'reveal'); sim.settle();
  const r4 = sim.board('c').res;
  ok(r4.n === 4 && r4.count === 2 && r4.yes.join() === 'b,e' && r4.pts.b === 3 && r4.pts.c === 1 && r4.pts.e === 3, 'four left: the same points as with more', r4);
  ok(all(sim, (b, id) => !sim.k(id).warn), 'no copy lost its count over the change of scorekeeper');

  // the person with the floor leaves; the next one is away too long
  sim.at('b', 4, 'story'); sim.settle();
  const q = sim.board('c').queue.slice();
  ok(q.join() === 'b,e' && sim.board('c').teller === 'b', 'two said Yes: two in the queue for the floor', q);
  sim.leave('b'); sim.step(1500);
  ok(sim.board('c').phase === 'story' && sim.board('c').teller === 'e' && sim.p('c').view().scorekeeper === 'c', 'the person with the floor (who also kept score) leaves: the floor passes on', sim.board('c').teller);
  sim.freeze('e');
  const tA = sim.t;
  sim.until(() => sim.board('c').round === 5, 400);
  ok(sim.board('c').round === 5 && sim.t - tA >= 14000 && sim.t - tA < 20500, 'a person with the floor who is away for 15 s loses it', sim.t - tA);
  sim.thaw('e'); sim.step(1500);

  // rounds 5 to 7 with three players, to the final score
  for (const n of [5, 6, 7]) sim.plan['1.' + n] = { c: { a: 1, g: 1 }, e: { a: 0, g: 1 }, f: { a: 0, g: 2 } };
  const seen = new Set();
  ok(sim.until(() => { const b = sim.board('c'); if (b && b.s != null) seen.add(b.round + ':' + b.s); return b.phase === 'over'; }, 3000) && sim.settle(), 'the game runs to the final score after seven rounds', [sim.board('c').phase, sim.board('c').round]);
  const fin = sim.board('f');
  ok(fin.round === 7 && fin.awards.length === 2 && fin.awards[0].k === 'mind' && fin.awards[1].k === 'horse' && fin.awards[1].id === 'a', 'the final score is the same on every copy, with two awards', fin.awards);
  ok(seen.size === 3 && new Set([...seen].map((x) => x.split(':')[1])).size === 3 && HC.maskFree(fin.used, 200).length === 200 - 7, 'no statement came twice', [...seen]);
  ok(all(sim, (b, id) => !sim.k(id).warn), 'no copy ever disagreed with the board');
  ok(fin.scores.a === 9 && fin.scores.d === 0 && fin.scores.b === 10 && fin.names.a === 'a', 'people who left keep their points and their names on the final board', fin.scores);
  sim.p('f').send({ t: 'start' });
  ok(sim.at('c', 1, 'answer') && sim.board('c').gid === 2 && Object.values(sim.board('c').scores).every((x) => x === 0) && HC.maskFree(sim.board('c').used, 200).length === 200 - 8,
    'Play again: a new game from zero, and the statements of the last game do not come back');
}

// ---------------------------------------------------------------- game 2: three players, a reload, falling to two ----
{
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  const N = HC.statements().length;
  sim.p('a').send({ t: 'seen', m: '1'.repeat(N - 1) + '0' }); sim.step(500);
  ok(HC.maskFree(sim.board('b').used, N).length === N, 'one device cannot leave a single statement to be dealt', HC.maskFree(sim.board('b').used, N).length);
  sim.p('a').send({ t: 'seen', m: '1'.repeat(N - 20) + '0'.repeat(20) }); sim.step(500);
  sim.plan['1.1'] = { a: { a: 1, g: 2 }, b: { a: 1, g: 1 }, c: { a: 0, g: 2 } };
  sim.p('b').send({ t: 'start' });
  sim.at('a', 1, 'reveal'); sim.settle();
  ok(sim.board('a').s >= N - 20, 'statements a device has shown tonight are not dealt again', sim.board('a').s);
  ok(sim.board('c').res.pts.a === 3 && sim.board('c').res.pts.b === 1 && sim.board('c').res.pts.c === 3, 'three players: exact 3, one off 1', sim.board('c').res.pts);
  sim.vote = false;
  ok(sim.at('a', 1, 'pick') && sim.until(() => sim.board('a').phase === 'story', 200) && sim.board('a').teller === 'a' && sim.board('a').tally.a === 0, 'nobody picks in 10 s: the floor goes to a Yes anyway');
  sim.vote = true;
  sim.at('a', 2, 'answer');
  { const o = JSON.parse(JSON.stringify(sim.board('a'))); o.phase = 'lobby'; o.used = '1'.repeat(N);
    const q = HC.game.reduce(o, { t: 'start', from: 'a' }, sim.p('a').ctx()); ok(q.phase === 'answer' && HC.maskFree(q.used, N).length === N - 1, 'when every statement has been shown the list starts again'); }

  // a reload in the middle of a round: the new copy has lost what it committed to
  sim.plan['1.2'] = { a: { a: 1 }, b: { a: 1 }, c: { a: 0 } };
  sim.at('a', 2, 'guess');
  sim.reload('c'); sim.step(5000);
  ok(sim.board('c') && sim.board('c').round === 2 && sim.board('c').phase === 'guess' && sim.k('c').lost === true, 'a device that reloads in the middle of a round reads the same game and knows its answer is lost', [sim.board('c') && sim.board('c').phase, sim.k('c').lost]);
  ok(sim.k('c').guess(2) === true, 'it can still guess');
  sim.plan['1.2'] = { a: { g: 2 }, b: { g: 1 } };
  sim.at('a', 2, 'reveal'); sim.settle();
  const r = sim.board('a').res;
  ok(r.none.includes('c') && r.pts.c === 0 && !r.bad.includes('c') && r.count === 2 && r.pts.a === 3, 'its answer counts as no answer, the others score as usual', r);
  ok(!sim.k('a').warn && !sim.k('b').warn && !sim.k('c').warn, 'and nobody is accused of anything');

  // falling to two in the middle of a round
  sim.at('a', 3, 'answer');
  const sc = JSON.stringify(sim.board('a').scores);
  sim.leave('b'); sim.step(1000);
  ok(all(sim, (b) => b.phase === 'short' && b.redo === true && !b.clock) && JSON.stringify(sim.board('a').scores) === sc, 'two players left: the game waits, nothing is scored, no clock runs');
  sim.step(30000);
  ok(sim.board('a').phase === 'short', 'it waits as long as it takes');
  sim.join('d');
  ok(sim.until(() => sim.board('a').phase === 'answer', 300) && sim.board('a').round === 3 && sim.board('a').players.join() === 'a,c,d', 'a third player sits down: round 3 is played again, with them', [sim.board('a').phase, sim.board('a').round]);
  sim.leave('d'); sim.step(1000);
  ok(sim.board('a').phase === 'short', 'two again: it waits again');
  sim.p('c').send({ t: 'end' }); sim.step(800);
  ok(all(sim, (b) => b.phase === 'over') && JSON.stringify(sim.board('a').scores) === JSON.stringify(Object.assign(JSON.parse(sc), { d: 0 })), 'or the two who are left end the game and keep the score');
  sim.p('a').send({ t: 'start' }); sim.step(800);
  ok(sim.board('a').phase === 'over', 'two cannot start a game');
  sim.p('a').send({ t: 'lobby' }); sim.step(800);
  ok(sim.board('c').phase === 'lobby', 'back to the first screen');
}

// ---------------------------------------------------------------- nobody answers ----
{
  const sim = room(['a', 'b', 'c', 'd', 'e']); sim.step(3000);
  sim.p('a').send({ t: 'start' });
  sim.at('a', 1, 'answer');
  const s0 = sim.board('a').s;
  ok(sim.until(() => sim.board('a').phase !== 'answer', 200) && sim.settle() && all(sim, (b) => b.phase === 'void' && !b.gs && !b.res) && sim.p('b').view().clockMs === 5000, 'nobody answers in 12 s: no guessing is opened, every copy says that the round does not count', sim.board('a').phase);
  sim.k('d').guess(1); sim.p('d').send({ t: 'gs', k: '1.1', c: 'x'.repeat(32) }); sim.step(600);
  ok(sim.k('d').guess(1) === false && !sim.board('a').gs, 'and nobody can guess about nothing');
  sim.plan['1.2'] = { c: { a: 1 } };
  ok(sim.at('a', 1, 'answer') && sim.board('a').key === '1.2' && sim.board('a').s !== s0, 'the same round comes again with a new statement', [sim.board('a').round, sim.board('a').key]);
  ok(sim.until(() => sim.board('a').phase === 'void', 200) && !sim.board('a').clock, 'one answer is not enough to guess about; the second time in a row the table waits');
  sim.step(20000);
  ok(sim.board('a').phase === 'void' && Object.values(sim.board('a').scores).every((x) => x === 0) && HC.maskFree(sim.board('a').used, 200).length === 198, 'as long as it takes: no points, and no statements used up', sim.board('a').scores);
  sim.plan['1.3'] = { a: { a: 1, g: 2 }, b: { a: 1, g: 1 }, c: { a: 0, g: 2 }, d: { g: 1 }, e: { g: 0 } };
  sim.p('e').send({ t: 'go' });
  ok(sim.at('a', 1, 'reveal') && sim.settle(), 'anyone can say go on');
  const r = sim.board('b').res;
  ok(r.n === 5 && r.a === 3 && r.count === 2 && r.none.join() === 'd,e' && r.pts.a === 3 && r.pts.c === 3 && r.pts.b === 1 && r.pts.d === 0, 'three of five answered: the board says three; who did not answer scores nothing', r);
  ok(all(sim, (b, id) => !sim.k(id).warn), 'every copy agrees');
  // a round that comes again in the last round is still played
  for (let n = 2; n <= 6; n++) sim.plan['1.' + (n + 2)] = { a: { a: 0, g: 0 }, b: { a: 0, g: 0 }, c: { a: 0, g: 0 }, d: { a: 0, g: 0 }, e: { a: 0, g: 0 } };
  ok(sim.at('a', 7, 'answer') && sim.until(() => sim.board('a').phase === 'void', 200) && sim.at('a', 7, 'answer'), 'the last round comes again too, instead of ending the game', [sim.board('a').phase, sim.board('a').round]);
  sim.leave('d'); sim.leave('e'); sim.leave('c'); sim.step(1200);
  ok(sim.board('a').phase === 'short', 'two are left in the last round');
  sim.join('f');
  ok(sim.at('a', 7, 'answer'), 'a third sits down: the last round is played, not skipped', [sim.board('a').phase, sim.board('a').round]);
}

// ---------------------------------------------------------------- the table's own statements ----
{
  ok(HC.cleanOwn('  I have\n met   a queen. ') === 'I have met a queen.' && HC.cleanOwn('I') === null && HC.cleanOwn('x'.repeat(91)) === null && HC.cleanOwn(5) === null && HC.cleanOwn('I have \u202Eevil') === 'I have evil', 'a typed statement: one line, 5 to 90 letters, no control characters');
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  sim.p('b').send({ t: 'own', x: 'I have met a queen.' }); sim.p('c').send({ t: 'own', x: 'i have MET a queen.' });
  for (let i = 1; i <= 4; i++) sim.p('c').send({ t: 'own', x: 'I have test number ' + i + '.' });
  sim.step(800);
  ok(all(sim, (b) => b.own.length === 4 && HC.ownOf(b, 'c').length === 3), 'people add their own statements before the start: three each, none twice', sim.board('a').own);
  sim.p('a').send({ t: 'unown', i: sim.board('a').own[0].i }); sim.step(500);
  ok(sim.board('a').own.length === 4, 'nobody can take back someone else\'s');
  sim.p('c').send({ t: 'unown', i: HC.ownOf(sim.board('a'), 'c')[0].i }); sim.step(500);
  ok(sim.board('a').own.length === 3 && HC.ownOf(sim.board('a'), 'c').length === 2, 'the writer can');
  for (let n = 1; n <= 7; n++) sim.plan['1.' + n] = { a: { a: 1, g: 1 }, b: { a: 0, g: 3 }, c: { a: 0, g: 1 } };
  const seen = [];
  sim.p('a').send({ t: 'start' });
  sim.until(() => { const b = sim.board('b'); if (b.phase === 'answer' && !seen.includes(HC.text(b))) seen.push(HC.text(b)); return b.phase === 'over'; }, 3000);
  ok(seen.length === 7 && seen.slice(0, 3).sort().join('|') === 'I have met a queen.|I have test number 2.|I have test number 3.' && seen.slice(3).every((x) => HC.statements().some((y) => y.text === x)), 'they come first, each once, then the list goes on', seen);
  const fin = sim.board('c'), m = HC.moments(fin);
  ok(sim.settle() && fin.hist.length === 7 && fin.hist[0].x === seen[0] && fin.hist.every((h) => h.o === 'a' && h.by === 'a' && h.c === 1 && h.a === 3), 'the board remembers the seven rounds', fin.hist[0]);
  ok(m.length === 2 && m[0].k === 'only' && m[0].id === 'a' && m[0].x === seen[0] && m[1].k === 'wild' && m[1].id === 'b' && m[1].g === 3 && m[1].c === 1, 'the final screen has the moments of this game: the only Yes, and the wildest guess', m);
  ok(all(sim, (b, id) => !sim.k(id).warn), 'every copy agrees');
}

// ---------------------------------------------------------------- who won ----
{
  ok(HC.winners({ a: 6, b: 6, c: 2 }).join() === 'a,b', 'two people level on the first place: both won');
  ok(HC.winners({ a: 1, b: 0 }).join() === 'a' && HC.winners({ a: 0, b: 0 }).length === 0, 'one winner; nobody wins a game without a point');
}

// ---------------------------------------------------------------- guessing without looking does not pay ----
{
  // six players over many rounds. How often a statement is true differs from one to the next. The reader judges each
  // face right three times in four; the others tap at random, or go through the numbers in order.
  let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const N = 6, sum = { reader: 0, random: 0, order: 0 }, T = 20 * 200;
  for (let i = 0; i < T; i++) {
    const p = 0.1 + 0.8 * rnd(), ans = Array.from({ length: N }, () => (rnd() < p ? 1 : 0)), c = ans.reduce((x, y) => x + y, 0);
    const read = ans.reduce((x, y, j) => x + (j === 0 || rnd() < 0.75 ? y : 1 - y), 0);
    sum.reader += HC.points(read, c); sum.random += HC.points(Math.floor(rnd() * (N + 1)), c); sum.order += HC.points(i % (N + 1), c);
  }
  const per = Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, Math.round(v / 200 * 10) / 10]));
  console.log('points in 20 rounds: ' + JSON.stringify(per));
  ok(sum.reader > 1.7 * sum.random && sum.reader > 1.7 * sum.order, 'tapping at random or in order scores far less than reading faces', per);
}

// ---------------------------------------------------------------- cheats ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  // round 1: d copies a's commitments, then a's opening; b refuses to open
  sim.plan['1.1'] = { a: { a: 1 }, c: { a: 0 } };
  sim.p('a').send({ t: 'start' });
  sim.until(() => !!(sim.board('d').ans && sim.board('d').ans.a), 100);
  sim.p('d').send({ t: 'ans', k: '1.1', c: sim.board('d').ans.a });
  sim.k('b').answer(true);
  sim.at('a', 1, 'guess');
  sim.plan['1.1'] = { a: { g: 1 }, c: { g: 1 } };
  sim.until(() => !!sim.board('d').gs.a, 100);
  sim.p('d').send({ t: 'gs', k: '1.1', c: sim.board('d').gs.a });
  sim.k('b').guess(1);
  sim.k('b').step = function () {};          // b's copy is modified: it never opens
  sim.k('d').step = function () {};          // d's copy is modified too: it opens by hand
  sim.at('a', 1, 'open');
  const tO = sim.t;
  sim.until(() => !!(sim.board('d').open && sim.board('d').open.a) || sim.board('d').phase === 'reveal', 100);
  const oa = sim.board('d').open.a;
  ok(oa && sim.board('d').phase === 'open', 'while the table waits for the last opening, the first ones can be read');
  sim.p('d').send({ t: 'open', k: '1.1', a: oa.a, as: oa.as, g: oa.g, gs: oa.gs });
  sim.at('a', 1, 'reveal'); sim.settle();
  const r = sim.board('c').res;
  ok(r.bad.includes('d') && r.none.includes('d') && r.pts.d === 0, 'a copied commitment with a copied opening: refused, shown, no points', r);
  ok(r.none.includes('b') && r.pts.b === 0 && !r.bad.includes('b') && sim.t - tO <= 6500 && sim.t - tO >= 4500, 'a player who refuses to open: no answer, no points, and the table waits 5 s for them', [r.none, sim.t - tO]);
  ok(r.count === 1 && r.pts.a === 3 && r.pts.c === 3, 'the honest players score on the count that was shown', r.pts);
  ok(!sim.k('a').warn && !sim.k('c').warn, 'the honest copies agree with the board');

  // round 2: a guess or an answer that arrives late, or for another round, is not taken
  delete sim.keepers.b; delete sim.keepers.d;
  sim.at('a', 2, 'answer');
  sim.p('d').send({ t: 'gs', k: '1.2', c: 'x'.repeat(32) }); sim.p('d').send({ t: 'ans', k: '1.1', c: 'y'.repeat(32) }); sim.p('d').send({ t: 'open', k: '1.2', a: 1 }); sim.step(600);
  ok(!sim.board('a').gs.d && !sim.board('a').ans.d && !sim.board('a').open, 'a guess before its time, an answer for another round and an early opening are ignored');
  // a modified scorekeeper writes itself points
  const tb = sim.p('a'), write = tb.write;
  tb.write = function (col, id, d, fast) {
    if (id === 'board') { const o = JSON.parse(d); o.g.scores.a = (o.g.scores.a | 0) + 50; d = JSON.stringify(o); }
    return write.call(this, col, id, d, fast);
  };
  sim.plan['1.2'] = { a: { a: 1, g: 1 }, b: { a: 0, g: 1 }, c: { a: 0, g: 1 }, d: { a: 0, g: 1 } };
  sim.at('b', 2, 'reveal'); sim.settle();
  ok(sim.board('b').scores.a >= 50 && ['b', 'c', 'd'].every((id) => sim.k(id).warn === 'scores'), 'a scorekeeper that writes itself points: every other copy notices, because it counts for itself', ['b', 'c', 'd'].map((id) => sim.k(id).warn));

  // a modified scorekeeper shows a different count
  const sim2 = room(['a', 'b', 'c']); sim2.step(3000);
  sim2.plan['1.1'] = { a: { a: 0, g: 1 }, b: { a: 1, g: 1 }, c: { a: 0, g: 1 } };
  const t2 = sim2.p('a'), w2 = t2.write;
  t2.write = function (col, id, d, fast) {
    if (id === 'board') { const o = JSON.parse(d); if (o.g.res && o.g.res.yes.includes('b')) { o.g.res.yes = []; o.g.res.no.push('b'); o.g.res.count = 0; } d = JSON.stringify(o); }
    return w2.call(this, col, id, d, fast);
  };
  sim2.p('b').send({ t: 'start' });
  sim2.at('b', 1, 'reveal'); sim2.step(400);
  ok(sim2.k('b').warn === 'check' && sim2.k('c').warn === 'check', 'a scorekeeper that shows a different count: every copy opens the commitments itself and notices', [sim2.k('b').warn, sim2.k('c').warn]);
}

// ---------------------------------------------------------------- no answer, no points ----
{
  const key = '1.1', mk = (kind, id, v) => { const c = S.commitValue(HC.value(kind, key, id, v)); return { c: c.c, salt: c.salt }; };
  const a = mk('a', 'ann', 1), b = mk('a', 'bob', 1), g = mk('g', 'cy', 2);
  const r = HC.tally(key, ['ann', 'bob', 'cy'], { ann: a.c, bob: b.c }, { cy: g.c }, { ann: { a: 1, as: a.salt }, bob: { a: 1, as: b.salt }, cy: { g: 2, gs: g.salt } });
  ok(r.count === 2 && r.g.cy === 2 && r.none.join() === 'cy' && r.pts.cy === 0, 'a player who never answered and guesses the exact count scores nothing', r);
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  sim.plan['1.1'] = { a: { a: 1, g: 2 }, b: { a: 1, g: 1 }, c: { a: 0, g: 3 }, d: { g: 2 } };
  sim.p('a').send({ t: 'start' }); sim.at('a', 1, 'reveal'); sim.settle();
  const x = sim.board('b');
  ok(x.res.g.d === 2 && x.res.count === 2 && x.scores.d === 0 && x.scores.a === 3 && x.st.d.x === 0, 'at the table too: no points, and it is no exact guess for the award', [x.res, x.st]);
  ok(all(sim, (q, id) => !sim.k(id).warn), 'every copy agrees');
}

// ---------------------------------------------------------------- own statements only before the start ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  sim.p('b').send({ t: 'own', x: 'I have met a queen.' }); sim.p('b').send({ t: 'own', x: 'I have met a king.' }); sim.step(500);
  sim.p('a').send({ t: 'start' }); sim.at('a', 1, 'answer');
  const left = JSON.stringify(sim.board('a').own);
  for (let i = 1; i <= 3; i++) sim.p('d').send({ t: 'own', x: 'I have slipped in number ' + i + '.' });
  sim.p('b').send({ t: 'unown', i: sim.board('a').own[0].i });
  sim.step(800);
  ok(sim.board('a').own.length === 1 && JSON.stringify(sim.board('a').own) === left, 'once the game has started nobody can add a statement, or take one back', sim.board('a').own);
  sim.p('a').send({ t: 'end' }); sim.step(500); sim.p('d').send({ t: 'own', x: 'I have come too late.' }); sim.step(500);
  ok(JSON.stringify(sim.board('a').own) === left, 'nor on the final screen');
  sim.p('a').send({ t: 'lobby' }); sim.step(500);
  for (let i = 1; i <= 4; i++) sim.p('d').send({ t: 'own', x: 'I have waited for number ' + i + '.' });
  sim.step(800);
  ok(HC.ownOf(sim.board('c'), 'd').length === 3, 'back on the first screen they can: three each', sim.board('c').own);
}

// ---------------------------------------------------------------- a scorekeeper that changes a commitment ----
// The scorekeeper's copy is modified; everybody else's is as published. cheat(b, ev, ctx, real) stands in for its rules.
function crooked(names, cheat, play) {
  const real = HC.game.reduce, sim = room(names);
  HC.game.reduce = function (b, ev, ctx) { return ctx.scorekeeper === 'a' ? cheat(b, ev, ctx, real) : real(b, ev, ctx); };
  try { sim.step(3000); sim.p('b').send({ t: 'start' }); play(sim); } finally { HC.game.reduce = real; }
  return sim;
}
{
  // It keeps its own opening back until everybody else has opened, then puts a new commitment in place of its own.
  // what: 'g' a guess for the true count, 'a' an answer that makes its guess right
  for (const what of ['g', 'a']) {
    let held = null;
    const honest = ['b', 'c', 'd'];
    const sim = crooked(['a', 'b', 'c', 'd'], (b, ev, ctx, real) => {
      if (b.phase === 'open' && ev.t === 'open' && ev.from === 'a') { held = ev; return b; }
      b = real(b, ev, ctx);
      if (held && b.phase === 'open' && honest.every((id) => b.open[id])) {
        const e = Object.assign({}, held), n = honest.filter((id) => b.open[id].a === 1).length; held = null;
        const v = what === 'g' ? n + e.a : 1 - e.a, c = S.commitValue(HC.value(what, b.key, 'a', v));
        if (what === 'g') { b.gs.a = c.c; e.g = v; e.gs = c.salt; } else { b.ans.a = c.c; e.a = v; e.as = c.salt; }
        b = real(b, e, ctx);
      }
      return b;
    }, (s) => {
      s.plan['1.1'] = { a: { a: 0, g: what === 'g' ? 0 : 4 }, b: { a: 1, g: 1 }, c: { a: 1, g: 1 }, d: { a: 1, g: 1 } };
      s.at('b', 1, 'reveal'); s.settle();
    });
    ok(sim.board('b').res && sim.board('b').res.pts.a === 3 && honest.every((id) => sim.k(id).warn === 'swap'),
      'a scorekeeper reads the openings and then changes its own ' + (what === 'g' ? 'guess' : 'answer') + ': every other copy warns its player', [sim.board('b').res && sim.board('b').res.pts, honest.map((id) => sim.k(id).warn)]);
  }
}
{
  // It opens the answers while it has not guessed yet, reads them, and lets the guessing go on.
  let step = 0;
  const sim = crooked(['a', 'b', 'c', 'd'], (b, ev, ctx, real) => {
    if (step === 0 && b.phase === 'guess' && ['b', 'c', 'd'].every((id) => b.gs[id])) { step = 1; b.phase = 'open'; b.open = {}; b.clock = { id: 'early', ms: 5000 }; return b; }
    b = step === 1 && ev.t === 'open' && ev.from === 'a' ? b : real(b, ev, ctx);
    if (step === 1 && b.open && ['b', 'c', 'd'].every((id) => b.open[id])) { step = 2; b.kept = b.open; delete b.open; b.phase = 'guess'; b.clock = { id: 'again', ms: 8000 }; }
    if (step === 2 && b.phase === 'open' && b.kept) { b.open = b.kept; delete b.kept; }
    return b;
  }, (s) => {
    s.plan['1.1'] = { a: { a: 0 }, b: { a: 1, g: 1 }, c: { a: 1, g: 1 }, d: { a: 1, g: 1 } };
    s.until(() => step === 2, 300); s.step(300);
    s.k('a').guess(3);
    s.at('b', 1, 'reveal'); s.settle();
  });
  ok(step === 2 && ['b', 'c', 'd'].every((id) => sim.k(id).warn === 'swap'), 'a scorekeeper opens the answers early and guesses afterwards: every other copy warns its player', [step, sim.board('b').phase, sim.board('b').res && sim.board('b').res.pts, ['b', 'c', 'd'].map((id) => sim.k(id).warn)]);
}
{
  // It puts something else in the place of b's answer before the opening.
  let done = false;
  const sim = crooked(['a', 'b', 'c', 'd'], (b, ev, ctx, real) => {
    b = real(b, ev, ctx);
    if (!done && b.phase === 'guess' && b.gs.b) { done = true; b.ans.b = S.commitValue(HC.value('a', b.key, 'b', 0)).c; }
    return b;
  }, (s) => {
    s.plan['1.1'] = { a: { a: 0, g: 3 }, b: { a: 1, g: 3 }, c: { a: 1, g: 3 }, d: { a: 1, g: 3 } };
    s.at('b', 1, 'reveal'); s.settle();
  });
  ok(done && sim.k('b').warn === 'mine' && !sim.k('b').lost, 'a scorekeeper that changes another player\'s answer: that player is warned, and not told that their device restarted', [sim.k('b').warn, sim.k('b').lost]);
  ok(['c', 'd'].every((id) => sim.k(id).warn === 'swap'), 'and so is everybody else', ['c', 'd'].map((id) => sim.k(id).warn));
}

// The same change of its own guess, hidden behind a new name: for the table, for the round, or for the whole game.
for (const name of ['table', 'round', 'game']) {
  let held = null, hide = false;
  const honest = ['b', 'c', 'd'];
  const sim = crooked(['a', 'b', 'c', 'd'], (b, ev, ctx, real) => {
    if (b.phase === 'open' && ev.t === 'open' && ev.from === 'a') { held = ev; return b; }
    b = real(b, ev, ctx);
    if (held && b.phase === 'open' && honest.every((id) => b.open[id])) {
      const e = held, v = e.a + 3, c = S.commitValue(HC.value('g', b.key, 'a', v)); held = null; hide = true;
      b.gs.a = c.c; b = real(b, Object.assign({}, e, { g: v, gs: c.salt }), ctx);
      if (name === 'game') b.gid += 1;
    }
    return b;
  }, (s) => {
    // (a table that is not the first one of the evening: only then do the others take one with an older number)
    if (name === 'table') ['a', 'b', 'c', 'd'].forEach((id) => { s.p(id).board.from = 5; });
    const tb = s.p('a'), write = tb.write;
    tb.write = function (col, id, d, fast) {
      if (id === 'board' && hide) {
        const o = JSON.parse(d);
        if (name === 'table') { o.tb = 'another'; o.from = 1; o.age = 1e6; }
        if (name === 'round') { o.g.key += 'x'; }
        d = JSON.stringify(o);
      }
      return write.call(this, col, id, d, fast);
    };
    s.plan['1.1'] = { a: { a: 0, g: 0 }, b: { a: 1, g: 1 }, c: { a: 1, g: 1 }, d: { a: 1, g: 1 } };
    s.until(() => { const o = s.board('b'); return !!(o && o.res); }, 600); s.step(1500);
  });
  if (name === 'table') ok(honest.every((id) => sim.p(id).board.tb === 'another'), 'the others follow the table with the other name');
  ok(hide && honest.every((id) => !!sim.k(id).warn), 'a changed guess is noticed when the scorekeeper gives the ' + name + ' another name too', honest.map((id) => sim.k(id).warn));
}

// ---------------------------------------------------------------- a seat lost for a moment ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  const away = (id) => { sim.seats = sim.seats.filter((x) => x.id !== id); sim.pushRoom(); sim.step(3000); sim.seats.push({ id, here: 'here' }); sim.pushRoom(); sim.step(1000); };
  sim.plan['1.1'] = { a: { a: 1 }, b: { a: 1 }, c: { a: 1 } };
  sim.p('a').send({ t: 'start' }); sim.until(() => { const o = sim.board('a'); return !!(o.ans && o.ans.c); }, 100);
  away('c');
  ok(sim.board('b').phase === 'answer' && sim.board('b').players.includes('c') && !!sim.board('b').ans.c, 'the room drops a seat for 3 s: back in the same step, the player is in the round again with the answer given before', sim.board('b').players);
  sim.plan['1.1'] = { d: { a: 0 } }; sim.at('c', 1, 'guess'); sim.k('c').guess(3); sim.step(500);
  away('c');
  sim.plan['1.1'] = { a: { g: 3 }, b: { g: 2 }, d: { g: 3 } };
  sim.at('a', 1, 'reveal'); sim.settle();
  ok(sim.board('a').res.count === 3 && sim.board('a').res.pts.c === 3 && all(sim, (q, id) => !sim.k(id).warn), 'the same while guessing: the round is scored as if nothing had happened, and nobody is accused', [sim.board('a').res, Object.keys(sim.tables).map((id) => sim.k(id).warn)]);
}

// ---------------------------------------------------------------- only the players a round was dealt to count in it ----
// The scorekeeper seals Yes for people of its own making, reads the openings, and opens as many as its own guess needs.
for (const how of ['added when the guessing starts', 'added after the openings', 'dealt in like everybody else', 'a latecomer who only watches this round']) {
  const honest = ['b', 'c', 'd'], late = how[2] === 'l', X = late ? ['e'] : ['x1', 'x2', 'x3'], seals = {};
  const yes = (b, id) => { const c = seals[id] = S.commitValue(HC.value('a', b.key, id, 1)); b.ans[id] = c.c; };
  let held = null, dealt = '';
  const sim = crooked(['a', 'b', 'c', 'd'], (b, ev, ctx, real) => {
    if (b.phase === 'open' && ev.t === 'open' && ev.from === 'a') { held = ev; return b; }
    if (held && b.phase === 'open' && how[0] === 'd' && ev.t === '@people') return b;
    const was = b.phase;
    b = real(b, ev, ctx);
    if (how[0] === 'd' && b.phase === 'answer' && dealt !== b.key) { dealt = b.key; b.players = b.players.concat(X); X.forEach((id) => { b.scores[id] = 0; }); }
    if (b.phase === 'guess' && was === 'answer' && how !== 'added after the openings') X.forEach((id) => yes(b, id));
    if (held && b.phase === 'open' && honest.every((id) => b.open[id])) {
      if (how === 'added after the openings') X.forEach((id) => yes(b, id));
      // Ada has guessed 4 and three people said Yes
      b.open[X[0]] = { a: 1, as: seals[X[0]].salt, g: null, gs: null };
      const e = held; held = null; b.open.a = { a: e.a, as: e.as, g: e.g, gs: e.gs };
      const was2 = b.players; b.players = b.players.filter((id) => !X.includes(id)).concat(X);
      b = real(b, { t: '@time' }, ctx); b.players = was2;
    }
    return b;
  }, (s) => {
    s.plan['1.1'] = { a: { a: 0, g: 4 }, b: { a: 1, g: 3 }, c: { a: 1, g: 3 }, d: { a: 1, g: 3 } };
    s.until(() => !!(s.board('b') && s.board('b').phase === 'answer'), 100);
    if (late) { s.join('e'); s.step(1500); }
    s.until(() => s.board('b').phase === 'reveal', 600); s.step(6500);
  });
  const r = sim.board('b').res;
  ok(r && r.count === 4 && r.pts.a > 0 && honest.every((id) => sim.k(id).warn === 'who' || (how === 'added after the openings' && sim.k(id).warn === 'swap')),
    'a scorekeeper counts an answer of somebody who is not in the round (' + how + '): every other copy warns its player', [r && r.pts, honest.map((id) => sim.k(id).warn)]);
}

// ---------------------------------------------------------------- a round that was read has to be counted ----
for (const how of ['calls it void', 'just deals the next one', 'says that players left', 'goes on to the next round']) {
  let first = null; const honest = ['b', 'c', 'd'];
  const sim = crooked(['a', 'b', 'c', 'd'], (b, ev, ctx, real) => {
    if (!first && b.phase === 'open' && ev.t === 'open' && ev.from === 'a') return b;
    b = real(b, ev, ctx);
    if (first || b.phase !== 'open' || !honest.every((id) => b.open[id])) return b;
    first = b.key;
    if (how === 'says that players left') { b.phase = 'short'; b.redo = true; return real(b, { t: '@people' }, ctx); }
    if (how !== 'goes on to the next round') b.redo = true;
    b.phase = 'void'; b.clock = { id: 'v', ms: 5000 };
    return how === 'calls it void' ? b : real(b, { t: '@time' }, ctx);
  }, (s) => {
    s.plan['1.1'] = { a: { a: 0, g: 0 }, b: { a: 1, g: 1 }, c: { a: 1, g: 1 }, d: { a: 1, g: 1 } };
    s.until(() => !!(first && s.board('b').key !== first), 600); s.step(1000);
  });
  ok(first && sim.board('b').key !== first && honest.every((id) => sim.k(id).warn === 'again'), 'a scorekeeper reads the openings, throws the round away (' + how + ') and deals another: every other copy warns its player', honest.map((id) => sim.k(id).warn));
}
{
  // The same without a modified scorekeeper: with three at the table a player reads the openings and leaves, to have the round played again.
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  sim.plan['1.1'] = { a: { a: 1, g: 2 }, b: { a: 1, g: 1 }, c: { a: 0, g: 0 } };
  sim.p('a').send({ t: 'start' });
  { const tc = sim.p('c'), send = tc.send; tc.send = function (e) { if (e.t !== 'open') send.call(this, e); }; }      // c's copy is modified: it never opens
  sim.until(() => { const b = sim.board('c'); return b.phase === 'open' && b.open.a && b.open.b; }, 200);
  sim.leave('c');
  ok(sim.until(() => sim.board('b').phase !== 'open', 100) && sim.board('b').phase === 'reveal' && sim.board('b').res.count === 2 && sim.board('b').scores.a > 0, 'three at the table and one leaves while the answers are opened: the round is counted all the same', [sim.board('b').phase, sim.board('b').scores]);
  ok(sim.board('b').scores.a === 3, 'and the exact guess gets its 3 points', sim.board('b').scores);
  ok(sim.until(() => sim.board('b').phase === 'short', 200) && !sim.board('b').redo && sim.settle(), 'then the game waits for a third');
  sim.join('f');
  ok(sim.until(() => sim.board('a').phase === 'answer', 300) && sim.board('a').round === 2 && all(sim, (q, id) => !sim.k(id).warn), 'and goes on with the next round, not with the same one; nobody is accused', [sim.board('a').round, Object.keys(sim.tables).map((id) => sim.k(id).warn)]);
}

// ---------------------------------------------------------------- honest games with people coming and going: no warning ----
{
  const plan = { a: { a: 1, g: 2 }, b: { a: 1, g: 2 }, c: { a: 0, g: 3 }, d: { a: 1, g: 1 }, e: { a: 0, g: 2 }, f: { a: 1, g: 3 }, g: { a: 0, g: 1 }, h: { a: 1, g: 4 } };
  // what happens to whom in which phase of rounds 1, 2, 3 ...; 'a' keeps the score at first
  const acts = [['answer', (s) => s.join('f')], ['open', (s) => s.reload('c')], ['open', (s) => s.leave('e')], ['open', (s) => s.leave('a')], ['guess', (s) => { s.join('g'); s.reload('b'); }], ['reveal', (s) => { s.leave('d'); s.join('h'); }]];
  const sim = room(['a', 'b', 'c', 'd', 'e']), bad = []; sim.step(3000);
  for (let n = 1; n < 20; n++) sim.plan['1.' + n] = plan;
  sim.p('b').send({ t: 'start' });
  let i = 0;
  const done = sim.until(() => {
    const id = Object.keys(sim.tables)[1], b = sim.board(id);
    for (const x in sim.tables) if (sim.k(x).warn) bad.push(x + ' ' + (sim.board(x) || {}).key + ' ' + sim.k(x).warn);
    if (b && i < acts.length && b.round === i + 1 && b.phase === acts[i][0]) acts[i++][1](sim);
    return !!b && b.phase === 'over';
  }, 4000);
  ok(done && i === acts.length && bad.length === 0, 'latecomers, leavers, reloads and a scorekeeper who leaves while the answers are opened: seven rounds without a warning on any copy', [done, i, [...new Set(bad)]]);
}

// ---------------------------------------------------------------- the buttons while the seat is lost ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  const drop = (id) => { sim.seats = sim.seats.filter((x) => x.id !== id); sim.pushRoom(); }, back = (id) => { sim.seats.push({ id, here: 'here' }); sim.pushRoom(); };
  sim.plan['1.1'] = { a: { a: 1 }, b: { a: 1 } };
  sim.p('a').send({ t: 'start' }); sim.until(() => { const o = sim.board('c'); return !!(o.ans && o.ans.b); }, 100);
  drop('c'); sim.step(1500);
  ok(!sim.board('a').players.includes('c') && sim.k('c').dealt() && sim.k('c').answer(true), 'the seat is lost for a moment: the player can still tap');
  sim.step(500); back('c'); sim.step(800);
  ok(sim.board('a').players.includes('c') && !!sim.board('a').ans.c && sim.k('c').taken().a === 1, 'and the tap counts as soon as the seat is back');
  sim.k('d').answer(false); sim.until(() => sim.board('c').phase === 'guess', 50); sim.step(300);
  drop('c'); sim.step(1000);
  ok(sim.k('c').answered && sim.k('c').answered() === 4 && sim.k('c').taken().a === 1 && sim.k('c').guess(4), 'while guessing the numbers stay the same, and the own answer is not called missing');
  sim.step(6000);
  ok(!sim.k('c').dealt() && !sim.k('c').guess(3) && !sim.k('c').warn, 'after six seconds the player only watches');
  back('c'); sim.step(800); sim.watch('d'); sim.step(300);
  ok(!sim.k('d').dealt() && !sim.k('c').warn && sim.k('c').taken().g === 4, 'after "Watch instead" the buttons go at once');
}

// ---------------------------------------------------------------- a guess tapped in the last moment ----
{
  // A slow connection: a row needs 1.2 s. c taps with about a second left on its own clock, and the time is over before the guess arrives.
  const sim = room(['a', 'b', 'c'], { lag: 1200 }); sim.step(14000);
  sim.plan['1.1'] = { a: { a: 1, g: 2 }, b: { a: 1, g: 1 }, c: { a: 0 } };
  sim.p('a').send({ t: 'start' });
  const tap = sim.until(() => { const v = sim.p('c').view(); return v.board.phase === 'guess' && v.msLeft < 1000; }, 600) && sim.k('c').guess(2);
  sim.until(() => all(sim, (b) => !!b.res), 200);
  const r = sim.board('c').res;
  ok(tap && r && r.count === 2 && r.g.c === null && r.pts.c === 0 && r.pts.a === 3 && !r.bad.length, 'a guess that arrives after the time is over is not counted; the answer given before is', r);
  ok(!!sim.k('c').late && sim.k('c').late() && !sim.k('a').late() && !sim.k('b').late(), 'that player is told that the guess came too late, not that there was none; nobody else is');
  ok(all(sim, (b, id) => !sim.k(id).warn), 'and nobody is accused', Object.keys(sim.tables).map((id) => sim.k(id).warn));
}

// ---------------------------------------------------------------- a device that slept through a count ----
{
  const sim = room(['a', 'b', 'c', 'd', 'e']); sim.step(3000);
  sim.plan['1.1'] = { a: { a: 1, g: 4 }, b: { a: 1, g: 4 }, c: { a: 1 }, d: { a: 1, g: 4 }, e: { a: 1, g: 4 } };
  sim.p('a').send({ t: 'start' }); sim.at('a', 1, 'guess');
  sim.freeze('c'); sim.at('a', 2, 'answer'); sim.thaw('c'); sim.step(4000);
  ok(sim.board('c').round === 2 && sim.board('c').scores.a === 3 && !sim.k('c').warn, 'a device that slept through a count takes the score as it stands, and accuses nobody', [sim.board('c').scores, sim.k('c').warn]);
  const plan = { a: { a: 1, g: 1 }, b: { a: 0, g: 1 }, c: { a: 0, g: 1 }, d: { a: 0, g: 1 }, e: { a: 0, g: 1 } };
  sim.plan['1.2'] = sim.plan['1.3'] = sim.plan['1.4'] = plan;
  sim.at('a', 3, 'reveal'); sim.settle();
  ok(!sim.k('c').warn && sim.board('c').res.n === 5 && sim.board('c').scores.c === 3, 'and plays and counts along again from the next round', sim.board('c').scores);
  // The scorekeeper sleeps while the answers are opened, for just as long as it takes to be replaced: its own copy and
  // the next one both finish the round, and one of the two boards stays.
  const out = [];
  for (const ms of [6000, 8000, 9000]) {
    const names = ['a', 'b', 'c', 'd', 'e'], s2 = Party.sim(HC.game, names), K = {};
    names.forEach((id) => { K[id] = new HC.Keeper(s2.p(id)); });
    const run = (n) => { for (let x = 0; x < n; x += 100) { s2.run(100, 50); names.forEach((id) => { if (!s2.p(id).frozen) K[id].step(); }); } };
    run(3000); s2.p('b').send({ t: 'start' }); run(1000); names.forEach((id) => K[id].answer(true)); run(1000); names.forEach((id) => K[id].guess(5));
    while (s2.board('a').phase !== 'open') run(100);
    s2.freeze('a'); run(ms); s2.thaw('a'); run(6000);
    names.forEach((id) => { if (K[id].warn || JSON.stringify(s2.board(id).scores) !== JSON.stringify(s2.board('a').scores)) out.push(ms + ' ' + id + ' ' + K[id].warn); });
  }
  ok(out.length === 0, 'a scorekeeper sleeps through the opening and may be replaced just as it wakes: one score on every copy, and nobody is accused', out);
  const tb = sim.p('a'), write = tb.write;
  tb.write = function (col, id, d, fast) { if (id === 'board') { const o = JSON.parse(d); o.g.scores.a += 50; d = JSON.stringify(o); } return write.call(this, col, id, d, fast); };
  sim.at('b', 4, 'reveal'); sim.settle();
  ok(sim.k('c').warn === 'scores', 'so it still notices wrong points after that', sim.k('c').warn);
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
