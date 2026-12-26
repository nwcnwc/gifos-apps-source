// party-kit tests (node). They attack the kit the way a modified client could: forged rows, replays,
// swapped keys, bad reveals, two scorekeepers at once, the scorekeeper leaving in every phase.
const Party = require('./node.js');
const S = Party.secrets, U = Party.util;
let pass = 0, fail = 0;
function ok(cond, what, detail) {
  if (cond) { pass++; console.log('PASS ' + what); } else { fail++; console.log('FAIL ' + what + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')); }
}
const clone = (x) => JSON.parse(JSON.stringify(x));

// A little game: count up on 'inc'; phases a -> b -> c on a 2 s clock; remembers people and away events.
const game = {
  id: 'kit-test',
  init: () => ({ phase: 'lobby', n: 0, log: [], here: 0, away: [], holder: null }),
  holders: (b) => (b.holder ? [b.holder] : []),
  reduce(b, ev, ctx) {
    if (ev.t === 'inc') { b.n++; b.log.push(ev.from); }
    if (ev.t === 'hold') b.holder = ev.from;
    if (ev.t === 'go' && b.phase === 'lobby') { b.phase = 'a'; b.clock = { id: 'a', ms: 2000 }; }
    if (ev.t === '@time') {
      if (b.phase === 'a') { b.phase = 'b'; b.clock = { id: 'b', ms: 2000 }; }
      else if (b.phase === 'b') { b.phase = 'c'; b.clock = { id: 'c', ms: 2000 }; }
      else if (b.phase === 'c') { b.phase = 'over'; delete b.clock; }
    }
    if (ev.t === '@people') b.here = ctx.players.filter((p) => p.here).length;
    if (ev.t === '@away') { b.away.push(ev.id); b.holder = null; }
    return b;
  }
};
const views = (sim) => Object.keys(sim.tables).map((id) => sim.p(id).view());
const agree = (sim) => { const v = views(sim).map((x) => JSON.stringify([x.scorekeeper, x.term, x.rev, x.board])); return v.every((x) => x === v[0]); };
function signedRow(ident, col, id, p, n, data) { return S.signRow(ident, game.id, col, { id, p, n, d: JSON.stringify(data) }); }

// ---- 1. the basics: one scorekeeper, intents folded once, in every copy the same board ----
{
  const sim = Party.sim(game, ['a', 'b', 'c', 'd']); sim.run(3000);
  ok(views(sim).every((v) => v.scorekeeper === 'a' && v.term === 1), 'first person in seat order keeps score');
  ['b', 'c', 'd', 'a', 'b'].forEach((id) => sim.p(id).send({ t: 'inc' }));
  sim.run(1500);
  ok(sim.board('a').n === 5 && agree(sim), 'five intents folded once each, all copies agree', sim.board('c'));
  sim.run(12000);
  ok(sim.board('a').n === 5, 'a kept intent is not folded twice');
}

// ---- 2. forged rows ----
{
  const sim = Party.sim(game, ['a', 'b', 'c']); sim.run(3000);
  const evil = S.identity();
  sim.raw('table', { id: 'in:b', p: 'b', n: 99, d: JSON.stringify({ list: [{ n: 1, e: { t: 'inc' } }] }), s: 'AAAA' });
  sim.run(500);
  ok(sim.board('a').n === 0, 'an unsigned intent row is ignored');
  sim.raw('table', signedRow(evil, 'table', 'in:b', 'b', 99, { list: [{ n: 1, e: { t: 'inc' } }] }));
  sim.run(500);
  ok(sim.board('a').n === 0, 'an intent row signed with a stranger\'s key is ignored');
  sim.raw('table', signedRow(sim.p('c').ident, 'table', 'in:b', 'b', 99, { list: [{ n: 1, e: { t: 'inc' } }] }));
  sim.run(500);
  ok(sim.board('a').n === 0, 'c cannot sign a row under b\'s name');
  sim.raw('table', signedRow(sim.p('c').ident, 'table', 'in:b', 'c', 99, { list: [{ n: 1, e: { t: 'inc' } }] }));
  sim.run(500);
  ok(sim.board('a').n === 0, 'a row whose id names another person is ignored');
  sim.p('b').send({ t: 'inc' }); sim.run(2500);
  ok(sim.board('c').n === 1, 'b puts the real row back and it counts', sim.board('c'));
  // a forged board
  const fake = { term: 1, rev: 999, applied: {}, clock: null, ppl: '', g: { phase: 'lobby', n: 1000, log: [], here: 0, away: [], holder: null } };
  sim.raw('table', signedRow(evil, 'table', 'board', 'a', 5000, fake)); sim.run(300);
  ok(sim.board('b').n === 1 && sim.board('c').n === 1, 'a board signed with a stranger\'s key is ignored');
  sim.run(2500);
  ok(sim.cols.table.board.s === sim.p('a').mine.table.board.row.s, 'the scorekeeper puts the real board back');
  // an intent signed for another app or another row cannot be moved here
  const moved = clone(sim.cols.table['in:b']); moved.id = 'in:c'; moved.p = 'c';
  sim.raw('table', moved); sim.run(500);
  ok(sim.board('a').n === 1, 'a signed row moved under another id is ignored');
}

// ---- 3. replay ----
{
  const sim = Party.sim(game, ['a', 'b', 'c']); sim.run(3000);
  sim.p('b').send({ t: 'inc' }); sim.run(1000);
  const oldIn = clone(sim.cols.table['in:b']), oldBoard = clone(sim.cols.table.board);
  sim.p('b').send({ t: 'inc' }); sim.p('b').send({ t: 'inc' }); sim.run(1000);
  ok(sim.board('c').n === 3, 'three counted');
  sim.raw('table', oldIn); sim.raw('table', oldBoard); sim.run(600);
  ok(sim.board('c').n === 3 && sim.board('b').n === 3, 'an old board and an old intent row put back change nothing', sim.board('c'));
  sim.run(3000);
  ok(sim.board('c').n === 3 && sim.cols.table.board.n > oldBoard.n, 'replayed intents are not folded again; newest rows are restored');
  // an old side row put back
  sim.p('b').put('ink', 'ink:b', { v: 1 }); sim.run(300);
  const oldInk = clone(sim.cols.ink['ink:b']);
  sim.p('b').put('ink', 'ink:b', { v: 2 }); sim.run(300);
  ok(sim.p('c').get('ink', 'ink:b').v === 2, 'a side row is read, checked');
  sim.raw('ink', oldInk); sim.run(300);
  ok(sim.p('c').get('ink', 'ink:b').v === 2, 'an older side row put back is ignored');
}

// ---- 4. swapped key ----
{
  const sim = Party.sim(game, ['a', 'b', 'c']); sim.run(3000);
  const evil = S.identity();
  const seen = {}; ['a', 'c'].forEach((id) => { seen[id] = sim.p(id).ident.boot; });
  sim.raw('table', signedRow(evil, 'table', 'key:b', 'b', 1, { sign: evil.signPk, box: evil.boxPk, boot: evil.boot, seen, t: 1 }));
  sim.run(400);
  sim.raw('table', signedRow(evil, 'table', 'in:b', 'b', 2, { list: [{ n: 1, e: { t: 'inc' } }] }));
  sim.run(5000);
  ok(sim.board('a').n === 0, 'a swapped key does not let the attacker act as b');
  ok(sim.p('a').keys.b.sign === sim.p('b').ident.signPk && sim.p('c').keys.b.sign === sim.p('b').ident.signPk, 'b\'s first key stays pinned');
  ok(sim.lines.some((l) => l.t === 'impostor' && l.id === 'b'), 'everyone is told somebody else claimed to be b');
  ok(sim.lines.some((l) => l.t === 'foreign' && l.at === 'b'), 'b is told loudly');
  ok(sim.p('a').seal('b', { w: 1 }) && S.open(evil, sim.p('a').ident.boxPk, sim.p('a').seal('b', { w: 1 })) === null, 'a secret for b cannot be opened with the attacker\'s key');
  // a real restart: accepted after the wait, with a line, and the new copy plays on
  sim.reload('b'); sim.run(6000);
  ok(sim.lines.some((l) => l.t === 'restart' && l.id === 'b'), 'a restarted device is announced');
  ok(sim.p('a').keyEpoch('b') === 1, 'the key change is counted (no secret of the current turn goes to it)');
  sim.p('b').send({ t: 'inc' }); sim.run(1500);
  ok(sim.board('a').n === 1 && sim.board('b').n === 1, 'the restarted copy reads the board and plays on');
}

// ---- 5. rows from an earlier sitting are never taken for people ----
{
  const first = Party.sim(game, ['a', 'b']); first.run(3000); first.p('b').send({ t: 'inc' }); first.run(1000);
  const saved = clone(first.cols.table);
  const sim = Party.sim(game, []); Object.assign(sim.cols, { table: saved }); sim.ver.table = 1;
  sim.join('a'); sim.join('b'); sim.join('c'); sim.run(5000);
  ok(sim.board('c') && sim.board('c').n === 0 && agree(sim), 'a saved file starts a fresh table; old signed rows count for nothing', sim.board('c'));
  ok(!sim.lines.some((l) => l.t === 'restart' || l.t === 'impostor' || l.t === 'foreign'), 'and nobody is accused of anything', sim.lines);
}

// ---- 6. the private fair draw, commit and reveal ----
{
  const c = S.commit();
  ok(S.checkCommit(c.c, c.salt, c.nonce), 'a commitment opens with its salt and nonce');
  ok(!S.checkCommit(c.c, c.salt, U.randId(16)) && !S.checkCommit(c.c, U.randId(16), c.nonce), 'a bad reveal (other nonce or salt) fails');
  ok(!S.checkCommit(c.c, '', '') && !S.checkCommit(c.c, 'a', 'b'), 'a short salt fails');
  const pub = S.publicValue({ b: 'x1', a: 'x2' });
  ok(pub === S.publicValue({ a: 'x2', b: 'x1' }) && pub !== S.publicValue({ a: 'x2', b: 'x3' }), 'the public value depends on every contribution, not on their order');
  const cards = S.draw(c.nonce, pub, 200, 3, [5, 6]);
  ok(cards.length === 3 && new Set(cards).size === 3 && cards.every((k) => k >= 0 && k < 200 && k !== 5 && k !== 6), 'three different cards, none of the used ones', cards);
  ok(JSON.stringify(cards) === JSON.stringify(S.draw(c.nonce, pub, 200, 3, [5, 6])), 'everyone works out the same cards from the reveal');
  ok(JSON.stringify(cards) !== JSON.stringify(S.draw(c.nonce, S.publicValue({ a: 'x2', b: 'x4' }), 200, 3, [5, 6])), 'another contribution gives other cards');
  ok(JSON.stringify(cards) !== JSON.stringify(S.draw(S.commit().nonce, pub, 200, 3, [5, 6])), 'without the nonce the cards cannot be worked out');
  const counts = new Array(10).fill(0); for (let i = 0; i < 3000; i++) counts[S.draw('n' + i, 'p', 10, 1)[0]]++;
  ok(Math.min(...counts) > 220 && Math.max(...counts) < 380, 'the draw is even', counts);
  const v = S.commitValue({ answer: 'blue' });
  ok(S.checkValue(v.c, v.salt, { answer: 'blue' }) && !S.checkValue(v.c, v.salt, { answer: 'red' }), 'a committed answer cannot be changed at the reveal');
  const A = S.identity(), B = S.identity(), E = S.identity();
  const s1 = S.seal(A, B.boxPk, { g: 'cat' }), s2 = S.seal(A, B.boxPk, { g: 'a much longer guess than that, really' });
  ok(S.open(B, A.boxPk, s1).g === 'cat' && S.open(E, A.boxPk, s1) === null && S.open(B, E.boxPk, s1) === null, 'a boxed secret opens only for its reader, only from its writer');
  ok(s1.c.length === s2.c.length, 'secrets of one kind have one length');
}

// ---- 7. the scorekeeper leaves, in every phase ----
for (const phase of ['lobby', 'a', 'b', 'c']) {
  const sim = Party.sim(game, ['a', 'b', 'c', 'd']); sim.run(3000);
  sim.p('c').send({ t: 'inc' }); sim.run(600);
  if (phase !== 'lobby') { sim.p('b').send({ t: 'go' }); sim.run(600); while (sim.board('b').phase !== phase) sim.run(100); }
  sim.p('d').send({ t: 'inc' });           // in flight while the scorekeeper goes
  sim.leave('a'); sim.run(1500);
  ok(views(sim).every((v) => v.scorekeeper === 'b' && v.term === 2), 'scorekeeper left in ' + phase + ': the next in seat order takes over');
  ok(sim.board('d').n === 2, 'scorekeeper left in ' + phase + ': the intent in flight is neither lost nor repeated', sim.board('d'));
  ok(sim.board('d').here === 3, 'scorekeeper left in ' + phase + ': the game is told who is here');
  if (phase !== 'lobby') { sim.run(7000); ok(sim.board('c').phase === 'over' && agree(sim), 'scorekeeper left in ' + phase + ': the clock runs on to the end', sim.board('c').phase); }
}
// away (not gone): replaced after 8 s on each copy's own clock; back again, they just play on
{
  const sim = Party.sim(game, ['a', 'b', 'c']); sim.run(3000);
  sim.freeze('a'); sim.run(7000);
  ok(views(sim).filter((v) => v.me !== 'a').every((v) => v.scorekeeper === 'a'), 'an away scorekeeper is kept for 8 s');
  sim.run(2000);
  ok(sim.p('b').view().scorekeeper === 'b' && sim.p('c').view().scorekeeper === 'b', 'then the next person takes over');
  sim.p('c').send({ t: 'inc' }); sim.run(1000);
  sim.thaw('a'); sim.run(2000);
  ok(views(sim).every((v) => v.scorekeeper === 'b' && v.term === 2) && sim.board('a').n === 1, 'the former scorekeeper comes back, sees the higher term and plays on');
  sim.p('a').send({ t: 'inc' }); sim.run(1000);
  ok(sim.board('b').n === 2 && agree(sim), 'and their intents count');
}

// "Watch instead": the scorekeeper gives up the seat and stays; the next one takes over at once
{
  const sim = Party.sim(game, ['a', 'b', 'c']); sim.run(3000);
  sim.p('c').send({ t: 'inc' }); sim.run(800);
  sim.watch('a'); sim.p('b').send({ t: 'inc' }); sim.run(1500);
  ok(views(sim).every((v) => v.scorekeeper === 'b' && v.term === 2), 'the scorekeeper chooses to watch: the next seat keeps score at once', views(sim).map((v) => [v.me, v.scorekeeper, v.term]));
  ok(sim.board('a').n === 2 && !sim.p('a').view().seated && sim.p('a').view().watchers.length === 1, 'the watcher still sees the game, and is listed as watching');
  sim.sit('a'); sim.run(1000); sim.p('a').send({ t: 'inc' }); sim.run(1000);
  ok(sim.board('c').n === 3 && sim.p('a').view().seated && sim.p('c').view().scorekeeper === 'b', 'sitting down again, they play on; the scorekeeper does not change back');
}

// the new scorekeeper's key row can cross the store before its board: nobody else may take over meanwhile
{
  const sim = Party.sim(game, ['a', 'b', 'c', 'd']); sim.run(3000);
  const put = sim.tables.b.io.put;
  sim.tables.b.io.put = (col, row) => { if (row.id === 'board') setTimeout(() => {}, 0), sim.queue.push({ at: sim.t + 700, col, row: clone(row), del: null }); else put(col, row); };
  sim.watch('a'); sim.run(4000);
  ok(views(sim).every((v) => v.scorekeeper === 'b' && v.term === 2), 'a take-over whose board arrives late: the others wait for it, nobody else takes over', views(sim).map((v) => [v.me, v.scorekeeper, v.term]));
}

// ---- 8. two scorekeepers at once ----
{
  const sim = Party.sim(game, ['a', 'b', 'c', 'd']); sim.run(3000);
  // c is shown a room where a and b are away; b is shown the truth minus a. Both take over in the same term.
  const room = (me, away) => ({ me: { id: me, name: me, role: 'player' }, seats: sim.seats.map((s) => ({ seat: s.id, id: s.id, name: s.id, here: away.includes(s.id) ? 'away' : 'here' })), people: [] });
  sim.p('a').frozen = true;
  sim.p('c').onRoom(room('c', ['a', 'b'])); sim.p('b').onRoom(room('b', ['a'])); sim.p('d').onRoom(room('d', ['a']));
  for (let i = 0; i < 82; i++) { sim.t += 100; sim.p('b').tick(); sim.p('c').tick(); }   // 8 s pass, nothing crosses the store
  ok(sim.p('b').view().amScorekeeper && sim.p('c').view().amScorekeeper && sim.p('b').view().term === 2 && sim.p('c').view().term === 2, 'two copies take over in the same term');
  sim.p('d').send({ t: 'inc' });
  sim.p('c').onRoom(room('c', ['a']));     // the views agree again
  sim.run(3000);
  const sk = views(sim).filter((v) => v.me !== 'a').map((v) => v.scorekeeper + v.term);
  ok(sk.every((x) => x === 'b2'), 'the earlier seat wins, every copy follows one scorekeeper', sk);
  ok(sim.board('b').n === 1 && sim.board('c').n === 1 && sim.board('d').n === 1, 'the intent sent meanwhile counted once', [sim.board('b').n, sim.board('c').n]);
  ok(!sim.p('c').view().amScorekeeper, 'the other one stood down');
  // a seated modified client drops in a board with a higher term and invented scores
  const d = sim.p('d'), b = sim.p('b');
  const fake = { term: 9, rev: 1, applied: clone(b.board.applied), clock: null, ppl: b.board.ppl, g: Object.assign(clone(b.board.g), { n: 777 }) };
  sim.raw('table', signedRow(d.ident, 'table', 'board', 'd', 9999, fake)); sim.run(2500);
  ok(views(sim).every((v) => v.board.n !== 777) && views(sim).filter((v) => v.me !== 'a').every((v) => v.scorekeeper === 'b'), 'a board dropped in by a player who is not the scorekeeper is not taken', views(sim).map((v) => [v.me, v.scorekeeper, v.term, v.board.n]));
  ok(sim.cols.table.board.p === 'b', 'and the real board is put back');
}

// ---- 9. a holder who is away 15 s ends the turn; a leaver is reported at once ----
{
  const sim = Party.sim(game, ['a', 'b', 'c']); sim.run(3000);
  sim.p('c').send({ t: 'hold' }); sim.run(600);
  sim.freeze('c'); sim.run(14000);
  ok(sim.board('a').away.length === 0, 'a holder away under 15 s still holds');
  sim.run(1500);
  ok(sim.board('a').away[0] === 'c' && sim.board('a').holder === null, 'a holder away 15 s: the game is told once', sim.board('a').away);
  sim.thaw('c'); sim.leave('b'); sim.run(600);
  ok(sim.board('a').here === 2, 'a leaver changes the people the game sees in the same pass');
}

// ---- 10. late joiner, fast rows ----
{
  const sim = Party.sim(game, ['a', 'b'], { side: ['ink'] }); sim.run(3000);
  sim.p('b').send({ t: 'go' }); sim.run(900);
  sim.p('b').put('ink', 'ink:b:0', { s: 'abc' }, { fast: true }); sim.run(300);
  ok(sim.p('a').get('ink', 'ink:b:0').s === 'abc', 'a fast row is read by the people it was tagged for');
  const forged = clone(sim.cols.ink['ink:b:0']); forged.d = JSON.stringify({ s: 'EVIL' }); forged.n += 1;
  sim.raw('ink', forged); sim.run(300);
  ok(sim.p('a').get('ink', 'ink:b:0').s === 'abc', 'a fast row changed by someone else is ignored');
  sim.join('z'); sim.run(3500);
  const v = sim.p('z').view();
  ok(v.ready && v.board.phase !== 'lobby' && v.scorekeeper === 'a', 'a late joiner reads the running game', v.board && v.board.phase);
  ok(Math.abs(v.msLeft - sim.p('a').view().msLeft) < 400, 'and its clock is within a batch of the scorekeeper\'s', [v.msLeft, sim.p('a').view().msLeft]);
  sim.run(1000);
  ok(sim.p('z').get('ink', 'ink:b:0') && sim.p('z').get('ink', 'ink:b:0').s === 'abc', 'fast rows are tagged again for the late joiner');
  ok(sim.p('z').list('ink', 'ink:').length === 1, 'list() gives the checked rows');
  let threw = false; try { sim.p('z').put('ink', 'ink:a', {}); } catch (e) { threw = true; }
  ok(threw, 'put() refuses a row id that names somebody else');
}

// ---- 10b. faults a review found, each kept as a test ----
{ // a scorekeeper that is shown "here" but has stopped: judged by its work, passed over
  const sim = Party.sim(game, ['a', 'b', 'c']); sim.run(3000);
  sim.p('b').send({ t: 'go' }); sim.run(1000);
  sim.tables.a.frozen = true; sim.p('b').send({ t: 'inc' }); sim.run(30000);
  const nsk = sim.p('c').view().scorekeeper;
  ok(sim.board('b').n === 1 && sim.board('b').phase !== 'a' && nsk !== 'a' && sim.p('b').view().scorekeeper === nsk, 'a stopped scorekeeper still shown here is passed over: the intent is folded, the clock closes', [sim.board('b').n, sim.board('b').phase, nsk]);
  sim.tables.a.frozen = false; sim.tables.a.seenV = {}; sim.run(3000);
  ok(sim.p('a').view().scorekeeper === nsk && sim.board('a').n === 1, 'when it runs again it reads the table before it acts, and follows');
}
{ // the scorekeeper's clock is set back an hour in the middle of a round
  const sim = Party.sim(game, ['a', 'b']); let off = 0; sim.tables.a.now = () => sim.t + off;
  sim.run(3000); sim.p('b').send({ t: 'go' }); sim.run(1000); off = -3600000; sim.run(8000);
  ok(sim.board('b').phase === 'over', 'a clock set back does not stop the round', sim.board('b').phase);
}
{ // a reloads while b sleeps with the real board: a must not set up a new table over it
  const sim = Party.sim(game, ['a', 'b']); sim.run(3000);
  for (let i = 0; i < 7; i++) sim.p('b').send({ t: 'inc' }); sim.run(1500);
  sim.freeze('b'); sim.reload('a'); sim.run(20000);
  ok(!sim.p('a').view().ready, 'a reloaded copy waits while a seated player who may hold the board is away');
  sim.thaw('b'); sim.run(12000);
  ok(sim.board('a') && sim.board('a').n === 7 && sim.board('b').n === 7, 'the sleeper wakes and the real board is kept on both', [sim.board('a') && sim.board('a').n, sim.board('b').n]);
}
{ // a sleeper comes back with an old board after new people started a new table
  const sim = Party.sim(game, ['a', 'b', 'c']); sim.run(3000);
  sim.freeze('a'); sim.run(10000); sim.thaw('a'); sim.run(2000);          // term 2
  sim.freeze('c'); sim.leave('a'); sim.leave('b'); sim.join('x'); sim.join('y'); sim.run(40000);
  sim.p('x').send({ t: 'inc' }); sim.run(2000);
  const live = sim.p('x').view();
  sim.thaw('c'); sim.run(15000);
  ok(live.ready && sim.board('x').n === 1 && sim.p('x').view().term === live.term && sim.board('c').n === 1, 'a new table starts above every term seen; the sleeper\'s old board does not replace it', [live.term, sim.p('x').view().term, sim.board('c').n]);
}
{ // two copies that disagree about who is here must not pass the board back and forth
  const sim = Party.sim(game, ['a', 'c', 'b']); sim.run(3000);
  const room = (me, away) => ({ me: { id: me, name: me, role: 'player' }, seats: ['a', 'c', 'b'].map((id) => ({ seat: id, id, name: id, here: id === away ? 'away' : 'here' })), people: [] });
  sim.p('a').onRoom(room('a', 'c')); sim.p('c').onRoom(room('c', 'a')); sim.p('b').onRoom(room('b', null));
  const t0 = sim.p('b').view().term; sim.run(25000);
  const w0 = sim.wire.filter((w) => w.row.id === 'board').length; sim.run(60000);
  const sks = ['a', 'b', 'c'].map((id) => sim.p(id).view().scorekeeper), writes = sim.wire.filter((w) => w.row.id === 'board').length - w0;
  ok(new Set(sks).size === 1 && writes <= 12 && sim.p('b').view().term - t0 <= 4, 'copies that see different people here settle on one scorekeeper within 25 s, and the board is not rewritten in a loop', { sks, writes, terms: sim.p('b').view().term - t0 });
}
{ // intents of someone who is not seated never reach the game
  const sim = Party.sim(game, ['a', 'b', 'c']); sim.run(3000);
  sim.watch('c'); sim.run(1000); sim.p('c').send({ t: 'inc' }); sim.run(2000);
  ok(sim.board('a').n === 0, 'a watcher\'s intents are not folded');
}
{ // a row that failed its check is not checked again on every read
  const sim = Party.sim(game, ['a', 'b'], { side: ['ink'] }); sim.run(3000);
  sim.raw('ink', signedRow(S.identity(), 'ink', 'x:a:1', 'a', 5, { v: 1 })); sim.run(500);
  let n = 0; const v0 = S.verifyRow; S.verifyRow = function () { n++; return v0.apply(this, arguments); };
  for (let i = 0; i < 50; i++) sim.p('b').list('ink', 'x:');
  S.verifyRow = v0;
  ok(n <= 1, 'a failed check is remembered by signature', n);
}
{ // a late joiner is shown a wrong key for a present player, by a client that always wins the race for the row
  const sim = Party.sim(game, ['a', 'b', 'c']); sim.run(3000);
  const evil = S.identity(); let k = 1000, on = false;
  const feed = () => { if (!on || !sim.p('d')) return; sim.cols.table['key:a'] = signedRow(evil, 'table', 'key:a', 'a', k++, { sign: evil.signPk, box: evil.boxPk, boot: evil.boot, seen: { d: sim.p('d').ident.boot }, pins: {}, t: 1 }); sim.ver.table++; };
  sim.join('d'); on = true;
  for (let i = 0; i < 200; i++) { sim.queue = sim.queue.filter((q) => !(q.row && q.row.id === 'key:a')); feed(); sim.run(50); }
  ok(!sim.p('d').keys.a || sim.p('d').keys.a.sign === sim.p('a').ident.signPk, 'a joiner does not pin a key that the people already at the table do not vouch for', sim.p('d').keys.a && sim.p('d').keys.a.sign === evil.signPk);
  ok(sim.lines.some((l) => l.at === 'd' && l.t === 'twokeys'), 'and its player is told that two devices claim one name');
  on = false; sim.run(8000);
  ok(sim.p('d').keys.a && sim.p('d').keys.a.sign === sim.p('a').ident.signPk && sim.board('d'), 'once the real row gets through, the joiner pins it and reads the board');
}
{ // forty self-signed key rows under names that are not in the room
  const sim = Party.sim(game, ['a', 'b']); sim.run(3000);
  for (let i = 0; i < 40; i++) { const x = S.identity(); sim.raw('table', signedRow(x, 'table', 'key:' + i, String(i), 1, { sign: x.signPk, box: x.boxPk, boot: x.boot, seen: {}, t: 0 })); }
  sim.run(500); sim.join('c'); sim.run(6000);
  ok(sim.board('c') && sim.p('c').view().scorekeeper === 'a' && sim.p('a').view().term === 1, 'key rows of people who are not in the room are not echoed; a newcomer still joins the one table');
}
{ // a seated client says it holds term 1 and never writes a board
  const sim = Party.sim(game, []); sim.seats.push({ id: 'm', here: 'here' });
  const x = S.identity(); sim.join('a'); sim.join('b'); sim.run(500);
  sim.raw('table', signedRow(x, 'table', 'key:m', 'm', 1, { sign: x.signPk, box: x.boxPk, boot: x.boot, seen: { a: sim.p('a').ident.boot, b: sim.p('b').ident.boot }, pins: {}, t: 1 }));
  sim.run(30000);
  ok(sim.board('a') && sim.board('b'), 'waiting for a claimed board ends: the table is set up');
}
{ // a deleted row stays deleted
  const sim = Party.sim(game, ['a', 'b', 'c'], { side: ['art'] }); sim.run(3000);
  sim.p('b').put('art', 'ans:b', { v: 1 }); sim.run(500);
  const old = clone(sim.cols.art['ans:b']);
  sim.p('b').del('art', 'ans:b'); sim.run(500);
  sim.raw('art', old); sim.run(3000);
  ok(sim.p('c').get('art', 'ans:b') === null && sim.p('c').list('art', 'ans:').length === 0, 'a deleted row that somebody writes back is not read again');
}
{ // a key change gets no secret until the game says so
  const sim = Party.sim(game, ['a', 'b']); sim.run(3000);
  sim.reload('b'); sim.run(6000);
  ok(sim.p('a').keyEpoch('b') === 1 && sim.p('a').seal('b', { w: 1 }) === null && !sim.p('a').trusted('b'), 'after a key change nothing is sealed for that person');
  // the store goes on showing the key of the page before, and the others still name it: that is no other device
  { const s2 = Party.sim(game, ['a', 'b', 'c']); s2.run(3000); const old = clone(s2.cols.table['key:b']);
    s2.reload('b'); for (let i = 0; i < 20; i++) { s2.raw('table', clone(old)); s2.run(700); }
    ok(!s2.lines.some((l) => l.t === 'foreign'), 'after a reload the key of my own earlier page is no other device', s2.lines);
    s2.run(4000); ok(s2.p('a').keys.b.sign === s2.p('b').ident.signPk && s2.cols.table['key:b'].s === s2.p('b').mine.table['key:b'].row.s, 'and the new key stands');
    const evil = S.identity(); s2.raw('table', signedRow(evil, 'table', 'key:b', 'b', 9e6, { sign: evil.signPk, box: evil.boxPk, boot: evil.boot, seen: {}, t: 1 })); s2.run(4000);
    ok(s2.lines.some((l) => l.t === 'foreign' && l.at === 'b'), 'a key that is really somebody else\'s is still told, after a reload too'); }
  sim.p('a').trust('b');
  ok(sim.p('a').seal('b', { w: 1 }) !== null, 'until the game trusts the new key (a new game, or a confirm on screen)');
}

{ // a store that shows a copy its own older key row late (its own put first, then an older echo): no alarm
  const sim = Party.sim(game, ['a', 'b', 'c']); sim.run(1500); sim.join('d'); sim.run(1500); sim.join('e'); sim.run(2000);
  const mineOld = sim.wire.filter((w) => w.by === 'b' && w.row.id === 'key:b').map((w) => clone(w.row));
  ok(mineOld.length >= 2 && mineOld.length <= 8, 'the key row is written a few times, not once per newcomer per tick', mineOld.length);
  for (let i = 0; i < 80; i++) {            // 8 s of late echoes of every older version, newest last
    const rows = Object.values(sim.cols.table).map(clone).filter((r) => r.id !== 'key:b').concat([clone(mineOld[i % (mineOld.length - 1)])]);
    sim.t += 100; sim.p('b').onRows('table', rows); sim.p('b').tick();
  }
  ok(!sim.lines.some((l) => l.t === 'foreign'), 'a copy that is shown its own older key row is not told that another device uses its seat', sim.lines);
  // damage under my name (no valid signature): put back, no alarm
  sim.raw('table', { id: 'key:b', p: 'b', n: 99999, d: '{"sign":"x"}', s: 'AAAA' }); sim.run(3000);
  ok(!sim.lines.some((l) => l.t === 'foreign') && sim.cols.table['key:b'].s === sim.p('b').mine.table['key:b'].row.s, 'a damaged row under my name is put back without the alarm');
}

// ---- 10b. a device that restarts never wipes the game ----
{
  const toy = { id: 'wipe', init: () => ({ n: 0 }), reduce: (b, e) => { if (e.t === 'tap') b.n++; return b; } };
  // `gone` reload; for `hold` ms nothing they send arrives and they have no seat; the others keep playing copies
  const play = (names, gone, hold, wrong) => {
    const sim = Party.sim(toy, names); sim.run(3500);
    for (let i = 0; i < 5; i++) sim.p(names[i % names.length]).send({ t: 'tap' }); sim.run(1500);
    const seats = sim.seats.slice(), flush = []; let low = 5; const stay = names.filter((n) => gone.indexOf(n) < 0);
    gone.forEach((id) => sim.leave(id)); sim.run(1000);
    gone.forEach((id) => {
      sim.watching = (sim.watching || []).concat([id]); const now = sim.seats.slice(), q0 = sim.queue.length, tb = sim.join(id); sim.seats = now; sim.pushRoom();
      const early = sim.queue.splice(q0), put = tb.io.put, held = []; tb.io.put = (c, r) => held.push(() => put(c, r));
      flush.push(() => { tb.io.put = put; early.forEach((x) => { x.at = sim.t + sim.lag; sim.queue.push(x); }); held.forEach((f) => f()); });
      if (wrong) { const real = tb.expected; let t0; tb.expected = function () { t0 = t0 || this.clk(); return !this.board && this.clk() - t0 > 4000 && this.seatIndex(this.me) >= 0 ? this.me : real.call(this); }; }
    });
    const go = (ms) => { for (let k = 0; k < ms; k += 500) { sim.run(500); stay.forEach((s) => { low = Math.min(low, sim.board(s) ? sim.board(s).n : 0); }); } };
    go(hold); flush.forEach((f) => f()); sim.watching = []; sim.seats = seats; sim.pushRoom(); go(35000);
    return [low].concat(names.map((n) => sim.board(n) ? sim.board(n).n : null));
  };
  const same = (r) => r.every((x) => x === 5);
  const all = (names, gone, wrong) => { const bad = {}; [5, 12, 15, 30, 60, 120].forEach((s) => { const r = play(names, gone, s * 1000, wrong); if (!same(r)) bad[s] = r; }); return bad; };
  let r = all(['a', 'b'], ['a']); ok(!Object.keys(r).length, 'the scorekeeper restarts and nobody hears it for 5 to 120 s: it sets up no new table, no point is lost', r);
  r = all(['a', 'b', 'c'], ['a', 'c']); ok(!Object.keys(r).length, 'two of three restart: the one who stayed keeps the game, and both get it back', r);
  r = all(['a', 'b'], ['a'], true); ok(!Object.keys(r).length, 'a copy that sets up a table of its own all the same: the running game is not left for it, and that copy comes back to it', r);
}

// ---- 11. teams, rotation, scores ----
{
  const T = Party.teams, R = Party.rounds, C = Party.scores;
  let t = T.assign({}, ['a', 'b', 'c', 'd', 'e'], 2);
  ok(JSON.stringify(T.sizes(t, 2)) === '[3,2]', 'auto balance 5 into 3 and 2', t);
  t = T.move(t, 'a', 1, 2);
  ok(t.a === 1 && T.balanced(t, 2), 'a player moves themselves');
  t = T.move(t, 'c', 1, 2); ok(!T.balanced(t, 2), 'lopsided teams are not balanced');
  const r = T.rebalance({ a: 0, b: 0, c: 0, d: 1, e: 1 }, ['a', 'b', 'c'], 2);
  ok(JSON.stringify(T.sizes(r.teams, 2)) === '[2,1]' && r.moved.length === 1 && r.moved[0] === 'c', 'after leaves the teams are evened out, and the game is told who moved', r);
  const held = {}; const order = []; let last = null; const ids = ['a', 'b', 'c'];
  for (let i = 0; i < 6; i++) { last = R.next(held, ids, last); held[last] = (held[last] | 0) + 1; order.push(last); }
  ok(order.join('') === 'abcabc', 'everyone holds in seat order', order);
  const h2 = { a: 2, b: 2, c: 1 };
  ok(R.next(h2, ['a', 'c'], 'b') === 'c', 'after a leaver, whoever held least goes next');
  ok(R.catchUp({ a: 2, b: 3 }, ['a', 'b', 'z'], 'z').z === 2, 'a late joiner starts level with the least');
  ok(R.nextInTeams({}, ['a', 'b', 'c', 'd'], { a: 0, b: 1, c: 0, d: 1 }, 2, 0, 'a') === 'b', 'teams take turns');
  ok(R.nextInTeams({}, ['a', 'c'], { a: 0, b: 1, c: 0 }, 2, 0, 'a') === 'c', 'a team with nobody here is passed over');
  const rk = C.rank({ a: 5, b: 9, c: 5, d: 0 }, ['a', 'b', 'c', 'd']);
  ok(rk.map((x) => x.id + x.rank).join(' ') === 'b1 a2 c2 d4', 'ties share a rank', rk);
  ok(C.teams({ a: 10, b: 20, c: 40 }, { a: 0, b: 0, c: 1 }, 2)[0].team === 1, 'team score is the average of its players');
}

// ---- 12. the page parts, on a small stand-in for a browser ----
{
  const vm = require('vm'), fs = require('fs'), path = require('path');
  const later = [];
  const stand = () => {
    const on = {}, w = { console, on, under: null };
    w.window = w; w.skew = 0; w.beats = []; w.performance = { now: () => w.skew }; w.setTimeout = (fn, ms) => { later.push([fn, ms | 0]); return later.length; }; w.setInterval = (f) => { w.beats.push(f); return 0; }; w.innerHeight = 800;
    w.addEventListener = (k, fn) => { (on[k] = on[k] || []).push(fn); };
    w.document = { elementFromPoint: () => w.under, documentElement: { classList: { toggle() {} } }, createElement: () => ({}) };
    w.fire = (k, target, o) => { for (const fn of on[k] || []) fn(Object.assign({ target, pointerId: 1, isPrimary: true, button: 0, clientX: 5, clientY: 5 }, o)); };
    w.Party = Object.create(Party); w.Party.EN = { 'party.youWatch': 'You are watching.', 'party.nextRound': 'You play from the next round.', 'party.watching': 'The table is full. You are watching.' };
    return w;
  };
  const load = (w, f) => { vm.createContext(w); vm.runInContext(fs.readFileSync(path.join(__dirname, f), 'utf8'), w); return w; };
  const run = (max) => { for (const [fn, ms] of later.splice(0)) if (ms <= (max || 0)) fn(); };
  const button = (o) => { const b = { tagName: 'BUTTON', id: o.id || '', textContent: o.text || '', isConnected: true, disabled: !!o.disabled, clicks: 0, click() { b.clicks++; } };
    b.attributes = Object.keys(o.data || {}).map((k) => ({ name: 'data-' + k, value: String(o.data[k]) })).concat({ name: 'aria-pressed', value: String(!!o.on) }); b.closest = () => b; return b; };

  const w = load(stand(), 'ui.js');
  const press = (a, b, o) => { a.isConnected = true; w.fire('pointerdown', a); if (a !== b) a.isConnected = false; w.under = b; w.fire(o && o.cancel ? 'pointercancel' : 'pointerup', b); run(); return b.clicks; };
  ok(press(button({ data: { n: 3 }, text: '3' }), button({ data: { n: 3 }, text: '3', on: true })) === 1, 'a redraw while a button is pressed: the same button in its place gets the click');
  ok(press(button({ data: { id: 'a' }, text: 'Ada' }), button({ data: { id: 'b' }, text: 'Bob' })) === 0 && press(button({ text: 'Ada' }), button({ text: 'Bob' })) === 0 && press(button({ data: { id: 'a' }, text: 'Vote' }), button({ data: { id: 'b' }, text: 'Vote' })) === 0 && press(button({ id: 'x', text: 'Ada' }), button({ id: 'x', text: 'Bob' })) === 0,
    'pressed "Ada", released on "Bob" in the same place: no click, whether the id, the data or only the words differ');
  const twice = (a, b) => { w.fire('pointerdown', a); a.isConnected = false; w.under = b; w.fire('pointerup', b); let stopped = 0; const native = () => { w.fire('click', b, { isTrusted: true, detail: 1, preventDefault() {}, stopImmediatePropagation() { stopped++; } }); if (!stopped) b.clicks++; }; return { native, clicks: () => b.clicks }; };
  const ada = () => button({ data: { id: 'a' }, text: 'Ada' }), bob = () => button({ data: { id: 'b' }, text: 'Bob' });
  let tw = twice(ada(), ada()); tw.native(); run(); ok(tw.clicks() === 1, 'the browser clicks the new "Ada" by itself (touch), before the kit does: one click, not two', tw.clicks());
  tw = twice(ada(), ada()); run(); tw.native(); ok(tw.clicks() === 1, 'and after the kit did: still one', tw.clicks());
  tw = twice(ada(), bob()); tw.native(); run(); ok(tw.clicks() === 0, 'the browser would click "Bob" by itself: stopped', tw.clicks());
  ok(press(button({ data: { n: 3 } }), button({ data: { n: 3 }, disabled: true })) === 0, 'nor a disabled one');
  const same = button({ id: 'x' }); ok(press(same, same) === 0, 'a button that is still there is left to the browser: no second click');
  ok(press(button({ data: { n: 3 } }), button({ data: { n: 3 } }), { cancel: true }) === 0, 'a press that turned into a scroll does nothing');

  // a double tap does not reach the next screen
  { let now = 1e6; w.Date = { now: () => now };
    const tap = (b, x, y) => { let stopped = 0; w.fire('click', b, { isTrusted: true, detail: 1, clientX: x, clientY: y, preventDefault() {}, stopImmediatePropagation() { stopped++; } }); return !stopped; };
    const next = button({ id: 'next', text: 'Show the guess' }), again = button({ id: 'again', text: 'Play again' });
    ok(tap(next, 100, 100) && (now += 200, !tap(again, 104, 98)), 'a second tap on the same spot, where another button stands now, does nothing');
    now += 501; ok(tap(again, 104, 98), 'half a second later it counts');
    now += 100; ok(tap(next, 104, 160), 'a quick tap somewhere else counts');
    now += 100; ok(tap(next, 104, 160) && (now += 100, tap(button({ id: 'next', text: 'Next chain' }), 104, 160)), 'so does the same button again, also with new words on it'); }

  { const U = w.Party.ui, box = { scrollTop: 90 };
    ok(U.top('vote1', [box, null]) && box.scrollTop === 0, 'a new step begins at its top');
    box.scrollTop = 40; ok(!U.top('vote1', [box]) && box.scrollTop === 40, 'and stays where the player scrolled to'); }

  // who reads "You are watching"
  const seat = (join) => {
    const r = stand(); let tell = null; later.length = 0;
    r.gifos = { db: () => ({ subscribe() {}, put: () => Promise.resolve(), delete: () => Promise.resolve() }), room: { subscribe(fn) { tell = fn; }, join, leave: () => Promise.resolve() } };
    load(r, 'room.js');
    const party = r.Party.start({ game: { id: 'x', init: () => ({}), reduce: (b) => b }, onChange() {} });
    return { r, party, say: () => r.Party.t('party.youWatch'), role: (role) => tell({ me: { id: 'a', role }, people: [{ id: 'a', name: 'Ada', here: 'here' }], seats: [], players: [], watchers: [] }) };
  };
  const s1 = seat(() => new Promise(() => {}));
  s1.role('watcher');
  ok(/next round/.test(s1.say()) && s1.party.view().seating === true, 'someone who just opened the game and has no seat yet reads "You play from the next round"', s1.say());
  s1.party.watch(); ok(/watching/.test(s1.say()), 'after "Watch instead" they read that they are watching', s1.say());
  const s2 = seat(() => new Promise(() => {})); s2.role('watcher'); s2.r.skew = 20000; run(20000);
  ok(/watching/.test(s2.say()), 'without a seat after ten seconds too', s2.say());
  const s3 = seat(() => new Promise(() => {})); s3.role('waiting'); ok(/table is full/.test(s3.say()), 'someone the room put in line reads that the table is full', s3.say());

  // a seat is asked for as long as the person wants one
  const flow = (fn) => { const c = { joins: 0, leaves: 0, open: 0, most: 0 }; c.s = seat(() => { c.joins++; c.open++; c.most = Math.max(c.most, c.open); return { then: (y, n) => { c.answer = (good) => { c.open--; (good ? y : n)(new Error('no')); }; return Promise.resolve(); } }; });
    c.s.r.gifos.room.leave = () => { c.leaves++; return Promise.resolve(); };
    c.pass = (ms) => { for (let i = 0; i < ms; i += 250) { c.s.r.skew += 250; for (const f of c.s.r.beats) f(); } }; fn(c); return c; };
  flow((c) => {
    c.s.role('watcher'); ok(c.joins === 1, 'opening the game asks for a seat');
    c.pass(2500); ok(c.joins === 1, 'no second request while the first has no answer');
    c.answer(true); c.s.role('player'); c.pass(10000); ok(c.joins === 1, 'with a seat nothing more is asked');
    c.s.role('watcher'); c.pass(250); ok(c.joins === 2, 'the seat is lost (a reload let the earlier connection go): asked again');
    c.answer(false); c.pass(2500); ok(c.joins === 2, 'a refusal is not answered by a flood'); c.pass(750); ok(c.joins === 3, 'but by a new request after 3 s');
    for (let i = 0; i < 20; i++) { c.answer(false); c.pass(3000); } ok(c.joins === 23 && c.most === 1, 'without a limit on tries, one at a time', [c.joins, c.most]);
    c.answer(true); c.s.role('waiting'); c.pass(20000); ok(c.joins === 23, 'in line the room keeps the place: nothing is asked');
    c.s.role('player'); c.s.party.watch(); ok(c.leaves === 1, '"Watch instead" gives the seat up');
    c.s.role('watcher'); c.pass(60000); ok(c.joins === 23, 'and the kit never asks for one again');
    c.s.party.sit(); ok(c.joins === 24, 'until the person sits down again');
    c.s.party.watch(); c.answer(true); ok(c.leaves === 3, 'a seat that arrives after "Watch instead" was tapped is given back', c.leaves);
  });
  flow((c) => { c.s.role('watcher'); c.answer(true); c.s.role('asking'); c.s.role('watcher'); c.pass(60000); ok(c.joins === 1 && /watching/.test(c.s.say()), 'the host said no: the kit does not ask the host again', c.joins); });
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
