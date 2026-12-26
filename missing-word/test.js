// The Missing Word rules, tested under node: the topics, the points, and whole games played by several simulated
// copies over a shared store (party-kit's simulator), with players who leave, come late, restart and cheat.
globalThis.window = globalThis;
const Party = require('../party-kit/node.js');
require('./topics.js'); require('./game.js'); require('./secret.js');
const MW = globalThis.MissingWord, S = Party.secrets, U = Party.util;
let pass = 0, fail = 0;
// All simulated copies check the same signed rows. The check depends on nothing but its input, so its result is remembered.
{
  const check = S.verifyRow, known = new Map();
  S.verifyRow = (...a) => { const k = JSON.stringify(a); if (!known.has(k)) known.set(k, check(...a)); return known.get(k); };
}
function ok(cond, what, detail) {
  if (cond) { pass++; console.log('PASS ' + what); } else { fail++; console.log('FAIL ' + what + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')); }
}

// ---------------------------------------------------------------- the topics ----
{
  const all = MW.topics(), low = (s) => s.toLowerCase().replace(/[^a-z]+/g, ' ').trim().split(' ');
  ok(all.length >= 150 && new Set(all.map((x) => x.id)).size === all.length && new Set(all.map((x) => x.topic)).size === all.length, 'at least 150 topics, none twice', all.length);
  ok(all.every((x) => x.topic.length >= 6 && x.topic.length <= 40 && /^[a-z]+$/.test(x.banned) && Array.isArray(x.variants)), 'every topic is short and bans one plain word');
  const own = all.filter((x) => [x.banned].concat(x.variants).some((w) => low(x.topic).includes(w)));
  ok(own.length === 0, 'no topic contains the word it bans', own.map((x) => x.topic));
  ok(all.every((x) => [x.banned].concat(...x.more).every((w) => w !== MW.AND)), '"and" is kept for the second lap');
  const forms = (x) => [[x.banned].concat(x.variants), ...x.more];
  ok(all.every((x) => x.more.length === 2 && x.more.every((f) => f.length && f.every((w) => /^[a-z]+$/.test(w)))), 'every topic has two more words that go missing later');
  const clash = all.filter((x) => { const f = [].concat(...forms(x)); return new Set(f).size !== f.length || f.some((w) => low(x.topic).includes(w)); });
  ok(clash.length === 0, 'none of them is in the topic, and no form stands twice in one topic', clash.map((x) => x.topic));
}

// ---------------------------------------------------------------- small rules ----
{
  const cur = (o) => ({ opened: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { v }])) });
  ok(MW.tally(cur({ a: 1, b: 1, c: 0 })).ok && !MW.tally(cur({ a: 1, b: 0 })).ok && !MW.tally(cur({})).ok && !MW.tally(cur({ a: 0 })).ok, 'a majority upholds a catch; a tie or no vote favours the speaker');
  ok([4999, 5000, 23999, 30000, 34999, 35000, 45000].map(MW.talkPts).join() === '0,1,4,6,6,8,12', 'the talking pays 1 for every full 5 s, and 2 in the last 15 s', [35000, 45000].map(MW.talkPts));
  ok(MW.turnPts(45000, 0) === 12 && MW.turnPts(45000, 1) === 10 && MW.turnPts(45000, 2) === 8 && MW.turnPts(12000, 3) === 0 && MW.turnPts(45000, 2, 1) === 7, 'every strike takes 2 off the turn, one more if it was denied, never below 0');
  const w3 = (lap, left) => MW.words({ topic: 0, lap }, left).join();
  ok(w3(1, 45000) === 'bread' && w3(1, 30001) === 'bread' && w3(1, 30000) === 'bread,slice' && w3(1, 15001) === 'bread,slice' && w3(1, 15000) === 'bread,slice,eat' && w3(1, 0) === 'bread,slice,eat', 'one word is missing at 45 s, two at 30, three at 15', [w3(1, 45000), w3(1, 30000), w3(1, 15000)]);
  const L = MW.TALK_MS + MW.GRACE;
  ok(MW.talkLeft(L) === 45000 && MW.survived(L) === 0 && MW.survived(0) === 45000 && MW.survived(MW.GRACE) === 45000 && MW.survived(L - 7000) === 7000, 'the clock on screen stops at 0 a moment before the table closes');
  ok(MW.lapsFor(3, {}) === 2 && MW.lapsFor(4, { laps: 0 }) === 1 && MW.lapsFor(7, { laps: 0 }) === 1 && MW.lapsFor(12, { laps: 2 }) === 2 && MW.lapsFor(3, { laps: 1 }) === 1, 'three players speak twice, more speak once, unless the table chose');
  ok(w3(2, 45000) === 'bread' && w3(2, 30000) === 'bread,slice' && w3(2, 15000) === 'bread,slice,and', 'in the second lap the last word is "and"', w3(2, 15000));
  ok(MW.upNext({ players: ['a', 'b', 'c', 'e'], held: { a: 1, b: 0, c: 0, e: 0 }, laps: 1, turn: { speaker: 'b' } }, ['e', 'b', 'c']) === 'c', 'the order goes on after the last speaker\'s seat, also when a late joiner took an earlier one');
  const b = { players: ['a', 'b'], log: [{ s: 'a', ms: 12000, pts: 2, c: [['b', 1], ['c', 0], ['b', 1]], end: 'time' }], turn: null };
  ok(JSON.stringify(MW.count(b)) === '{"a":2,"b":4,"c":-1}', 'upheld catch 2, a call the vote turned down costs 1', MW.count(b));

  // the winner: level on points, then more catches, then fewer strikes
  const log = [{ s: 'a', tp: 0, ms: 45000, pts: 8, c: [['b', 1, 0, 9000], ['b', 1, 0, 20000]], end: 'time' }, { s: 'b', tp: 1, ms: 45000, pts: 4, c: [['c', 0, 0, 30000], ['a', 0, 1, 40000]], end: 'time' }];
  const st = MW.standing({ players: ['a', 'b', 'c'], log, scores: { a: 8, b: 8, c: 0 } });
  ok(st.map((r) => r.id + r.rank).join() === 'b1,a2,c3', 'level on points: more catches win', st);
  const s2 = MW.standing({ players: ['a', 'b', 'c'], log: [], scores: { a: 3, b: 3, c: 0 } });
  ok(s2.map((r) => r.id + r.rank).join() === 'a1,b1,c3', 'still level: they share the first place', s2);

  // the awards say what happened
  const turn = (s, ms, c, end) => ({ s, tp: 0, ms, pts: 0, c: c || [], end: end || 'time' }), P = ['a', 'b', 'c', 'd'];
  const a1 = MW.awards({ players: P, log: [turn('a', 45000, [['b', 1, 0, 25500]]), turn('b', 45000), turn('c', 45000, [['a', 0, 0, 20000]]), turn('d', 45000)] });
  ok(a1.tongue.n === 45 && a1.tongue.ids.join() === 'b,c,d', 'Silver Tongue: everyone who talked 45 s without a strike, not the one who had one', a1.tongue);
  const a2 = MW.awards({ players: P, log: [turn('a', 45000, [['b', 1, 0, 25500]]), turn('b', 45000, [['a', 1, 0, 10000], ['c', 1, 0, 30000]])] });
  ok(a2.tongue.n === 25 && a2.tongue.ids.join() === 'a' && a2.ears.n === 1 && a2.ears.ids.join() === 'a,b,c', 'when every turn had a strike it is the longest stretch between them; equal ears share the award', a2);
  const a3 = MW.awards({ players: P, log: [turn('a', 45000, [['b', 0, 1, 5000], ['b', 0, 1, 6000], ['c', 0, 0, 9000], ['c', 0, 0, 20000]])] });
  ok(a3.alarm.ids.join() === 'c' && a3.alarm.n === 2, 'False Alarm counts only calls that a vote turned down, not those nobody judged', a3.alarm);
}

// ---------------------------------------------------------------- a simulated table ----
function room(names, o) {
  const sim = Party.sim(MW.game, names, Object.assign({ side: [] }, o || {}));
  sim.botOf = {};
  sim.bot = (id) => { if (!sim.botOf[id] || sim.botOf[id].p !== sim.p(id)) sim.botOf[id] = new MW.Keeper(sim.p(id)); return sim.botOf[id]; };
  // go: the speaker starts. answer: 'agree' | 'contest' | 'none'. vote: id -> 1 | 0 | null (default 1), a second after the vote opens.
  sim.bots = { go: true, answer: 'agree', vote: {}, next: true };
  sim.step = (ms) => {
    for (let end = sim.t + ms; sim.t < end;) {
      sim.run(100, 100);
      for (const id in sim.tables) {
        if (sim.tables[id].frozen) continue;
        const k = sim.bot(id), v = sim.p(id).view(), b = v.board; k.step();
        if (!b || !b.turn) continue;
        if (b.phase === 'ready' && sim.bots.go) k.go();
        if (b.phase === 'end' && sim.bots.next) k.next();
        if (b.phase === 'claim' && sim.bots.answer !== 'none' && !k.cannotAnswer()) k.answer(sim.bots.answer === 'agree');
        if (b.phase === 'vote' && MW.voteLeft(sim.p(id).msLeft()) < 3000 && !k.cannotVote() && sim.bots.vote[id] !== null) k.vote(sim.bots.vote[id] === undefined ? 1 : sim.bots.vote[id]);
      }
    }
  };
  sim.until = (fn, max) => { for (let i = 0; i < (max || 900) && !fn(); i++) sim.step(100); const r = fn(); sim.step(300); return r; };
  sim.phase = (id, p, max) => sim.until(() => sim.board(id) && sim.board(id).phase === p, max);
  // press CAUGHT and wait for the talking to go on (or the turn to end)
  sim.catch = (id, why) => { const n = sim.board(id).turn.calls.length, done = sim.bot(id).caught(why || 'word'); if (!done) return sim.bot(id).cannotCatch(why || 'word'); sim.until(() => sim.board(id).turn && (sim.board(id).turn.calls.length > n && (sim.board(id).phase === 'talk' || sim.board(id).phase === 'end')), 300); return ''; };
  return sim;
}
const every = (sim, fn) => Object.keys(sim.tables).every((id) => fn(sim.board(id), id));
const quietAll = (sim) => every(sim, (b, id) => !sim.bot(id).scoreWarn && !sim.bot(id).warn && !sim.bot(id).swapped && !sim.bot(id).forged);
const wireText = (sim, from, to) => sim.wire.slice(from || 0, to).map((w) => w.row.d).join('\n');

// ---- a whole game, four players, two laps ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  ok(every(sim, (b) => b && b.phase === 'lobby'), 'every copy starts at the table');
  sim.bots.go = false; sim.bots.next = false;
  sim.p('c').send({ t: 'laps', v: 2 }); sim.p('c').send({ t: 'start' });
  ok(sim.phase('a', 'ready') && every(sim, (b) => b.turn.speaker === 'a' && b.laps === 2 && b.turn.lap === 1 && b.turn.topic === sim.board('a').turn.topic), 'the first seat speaks first; everyone sees the same topic');
  sim.p('b').send({ t: 'go', key: sim.board('b').turn.key }); sim.step(800);
  ok(sim.board('a').phase === 'ready', 'only the speaker can start the clock');
  sim.bot('a').go(); sim.phase('d', 'talk');
  ok(sim.bot('a').cannotCatch('word') === 'speaker' && sim.bot('b').cannotCatch('word') === '' && sim.bot('b').cannotCatch('quiet') === 'early', 'a silence cannot be called in the first 3 s, a word can');
  sim.p('b').send({ t: 'caught', ck: MW.ck(sim.board('b').turn), why: 'quiet' }); sim.step(500);
  ok(sim.board('a').phase === 'talk', 'and a changed copy that calls it anyway is refused');
  sim.step(6000);
  // upheld by the speaker
  sim.bots.answer = 'none';
  const before = sim.p('a').msLeft();
  sim.bot('b').caught('word'); sim.bot('c').caught('word'); sim.phase('a', 'claim');
  ok(sim.bot('c').beaten() && !sim.bot('b').beaten() && !sim.bot('d').beaten(), 'the slower one is told that somebody was faster');
  ok(sim.board('d').turn.cur.by === 'b' && sim.board('d').turn.cur.why === 'word', 'two press at once: the first one makes the call', sim.board('d').turn.cur);
  sim.step(3000);
  const left = sim.board('a').turn.left;
  ok(Math.abs(before - left) < 700, 'the talking clock stands still during a call', [before, left]);
  sim.bot('a').answer(true); sim.phase('a', 'call');
  ok(sim.board('c').turn.strikes === 1 && sim.board('c').scores.b === 2 && sim.board('c').turn.cur.res.how === 'agree', 'the speaker agrees: strike one, 2 points for the listener', sim.board('c').scores);
  sim.phase('a', 'talk');
  ok(Math.abs(sim.p('a').msLeft() - left) < 1000 && sim.bot('c').cannotCatch('quiet') === 'early', 'the talking goes on with the time that was left', [sim.p('a').msLeft(), left]);
  // contested, voted down: the button of c is off for 10 s of talking
  sim.step(3300); sim.bots.answer = 'contest'; sim.bots.vote = { b: 0, d: 1 };
  sim.bot('c').caught('quiet'); sim.phase('a', 'vote');
  ok(sim.bot('c').cannotVote() === 'by' && sim.bot('a').cannotVote() === 'speaker', 'contested: the others vote, not the caller and not the speaker');
  const mark = sim.wire.length;
  sim.phase('a', 'call', 200);
  const r1 = sim.board('b').turn.cur.res;
  ok(r1.how === 'vote' && r1.yes === 1 && r1.no === 1 && !r1.ok && sim.board('b').turn.strikes === 1 && sim.board('b').scores.c === -1, 'a tie favors the speaker: no strike, and the call costs its caller 1 point', [r1, sim.board('b').scores]);
  ok(every(sim, (b, id) => MW.checkVote(b.turn.cur.ck, b.turn.cur, b.turn.speaker, b.players) && !sim.bot(id).warn), 'every copy checks the vote and finds it right');
  const upTo = sim.wire.findIndex((w) => /"t":"open"/.test(w.row.d.replace(/\\/g, '')));
  ok(upTo > mark - 40 && !/"v":[01],"s"/.test(wireText(sim, 0, upTo).replace(/\\/g, '')) && ['b', 'd'].every((id) => Object.values(sim.bot(id).votes).every((x) => wireText(sim, 0, upTo).indexOf(x.s) < 0)), 'no vote was readable before everyone had voted', [mark, upTo]);
  sim.phase('a', 'talk');
  ok(sim.bot('c').cannotCatch('word') === 'block' && sim.bot('d').cannotCatch('word') === '', 'the rejected caller\'s button is off, the others\' is not');
  sim.p('c').send({ t: 'caught', ck: MW.ck(sim.board('c').turn), why: 'word' }); sim.step(500);
  ok(sim.board('a').phase === 'talk', 'a changed copy that presses anyway is refused');
  sim.step(8300); const at9 = sim.bot('c').cannotCatch('word'); sim.step(1500);
  ok(at9 === 'block' && sim.bot('c').cannotCatch('word') === '', 'after 10 s of talking it is back on', [at9, sim.bot('c').cannotCatch('word')]);
  // upheld by vote, no answer from the speaker
  sim.bots.answer = 'none'; sim.bots.vote = {};
  sim.bot('c').caught('word'); sim.phase('a', 'vote', 150);
  ok(sim.board('a').phase === 'vote', 'a speaker who does not answer: it goes to the vote');
  sim.phase('a', 'call', 200);
  ok(sim.board('d').turn.strikes === 2 && sim.board('d').scores.c === 1 && sim.board('d').turn.cur.res.yes === 2 && !sim.board('d').turn.cur.res.denied, 'upheld by the vote: strike two; a speaker who did not answer did not deny it', sim.board('d').turn.cur.res);
  sim.phase('a', 'end', 900);
  const e1 = sim.board('b').log[0];
  ok(e1.end === 'time' && e1.ms === 45000 && e1.pts === 8 && sim.board('b').scores.a === 8, '45 s survived with two strikes: 12 less 4', e1);
  ok(MW.upNext(sim.board('b'), ['a', 'b', 'c', 'd']) === 'b', 'the result says who is next');
  // turn 2: three strikes
  sim.bots.next = sim.bots.go = true; sim.bots.answer = 'agree';
  sim.until(() => sim.board('a').turn.no === 2 && sim.board('a').phase === 'talk');
  sim.step(10500); sim.catch('c'); sim.catch('d'); sim.bots.next = false; sim.catch('c');
  const b2 = sim.board('a');
  ok(b2.phase === 'end' && b2.turn.end === 'strikes' && b2.turn.strikes === 3 && MW.talkPts(b2.turn.ms) === 2 && b2.turn.pts === 0, 'three strikes end the turn at once; they cost more than 10 s of talking paid', [b2.turn.ms, b2.turn.pts]);
  ok(b2.scores.b === 2 + b2.turn.pts && b2.scores.c === 1 + 4 && b2.scores.d === 2, 'and each catch was worth 2', b2.scores);
  sim.bots.next = true;
  sim.until(() => sim.board('a').turn && sim.board('a').turn.no === 5 && sim.board('a').phase === 'talk', 3000);
  ok(sim.board('c').turn.speaker === 'a' && sim.board('c').turn.lap === 2 && MW.words(sim.board('c').turn, 15000)[2] === 'and', 'the second lap begins: its last word is "and"', sim.board('c').turn.speaker);
  ok(sim.until(() => sim.board('a').phase === 'over', 6000), 'the game runs to the final score');
  const f = sim.board('d');
  ok(f.log.length === 8 && new Set(f.used).size === 8 && Object.values(f.held).every((n) => n === 2), 'everyone spoke twice; no topic came twice', [f.log.length, f.used.length]);
  ok(every(sim, (b) => JSON.stringify(b.scores) === JSON.stringify(f.scores)) && JSON.stringify(f.scores) === JSON.stringify(MW.count(f)) && quietAll(sim), 'every copy has the same scores and counted them itself', f.scores);
  const aw = MW.awards(f);
  ok(aw.tongue && aw.ears && aw.tongue.n === 45 && aw.tongue.ids.length === 4 && aw.ears.ids.join() === 'c' && aw.slip && aw.slip.ids.join() === 'b' && aw.slip.topic === f.log[1].tp && !aw.alarm, 'the awards name the best listener, everyone with a clean 45 s, and the quickest three strikes with its topic', aw);
  sim.bots.go = false; sim.p('b').send({ t: 'start' }); sim.phase('a', 'ready');
  ok(sim.board('a').gid === 2 && sim.board('a').scores.a === 0 && sim.board('a').used.length === 9, 'play again: fresh scores, the used topics stay out');
  ok(sim.phase('a', 'talk', 330), 'a speaker who never taps is started by the clock');
}

// ---- eight players, the usual settings: every turn reaches three missing words, and one catch decides the game ----
{
  const sim = room(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']); sim.step(3000);
  sim.p('a').send({ t: 'start' });
  const seen = {}, look = () => { const b = sim.board('h'); if (b.turn && b.phase === 'talk') { const l = MW.talkLeft(sim.p('h').msLeft()); (seen[b.turn.no] = seen[b.turn.no] || {})[MW.words(b.turn, l).length] = 1; } };
  let called = false, tell = null;
  for (let i = 0; i < 9000 && (!sim.board('h') || sim.board('h').phase !== 'over'); i++) {
    if (sim.board('h') && sim.board('h').phase === 'talk') sim.run(600, 300);      // long talks: bigger steps
    sim.step(100); look();
    const b = sim.board('h');
    if (!called && b.turn && b.turn.no === 3 && b.phase === 'talk' && MW.talkLeft(sim.p('h').msLeft()) < 14000) { called = true; sim.bots.answer = 'none'; sim.bot('h').caught('word'); sim.phase('h', 'claim', 30); const t = sim.board('a').turn; tell = MW.words(t, MW.talkLeft(t.left)); sim.bots.answer = 'agree'; sim.bot(t.speaker).answer(true); }
  }
  const b = sim.board('a'), st = MW.standing(b);
  ok(b.phase === 'over' && b.log.length === 8 && Object.keys(seen).length === 8 && Object.values(seen).every((x) => x[1] && x[2] && x[3]), 'eight players: every turn has one, then two, then three missing words', seen);
  ok(tell && tell.length === 3 && new Set(tell).size === 3, 'a call in the last 15 s is about all three words', tell);
  ok(b.log[2].pts === 10 && b.log[0].pts === 12, 'a turn with one strike pays less than a clean one', b.log.map((e) => e.pts));
  ok(st[0].id === 'h' && st[1].rank === 2 && quietAll(sim), 'and one winner', st);
}

// ---- a call has a price: denied and voted down, denied and upheld, and calls that nobody made ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000); sim.bots.next = false;
  sim.p('a').send({ t: 'start' }); sim.phase('a', 'talk'); sim.step(4000);
  sim.bots.answer = 'contest'; sim.bots.vote = { b: 0, d: 0 };
  sim.catch('c', 'quiet'); sim.phase('a', 'talk');
  ok(sim.board('b').scores.c === -1 && sim.bot('c').cannotCatch('word') === 'block', 'the first wrong call: 1 point, and the buttons rest', sim.board('b').scores);
  sim.step(10500);
  ok(sim.bot('c').cannotCatch('word') === '', 'after 10 s of talking they are back');
  sim.catch('c'); const res = sim.board('d').turn.calls.slice(-1)[0]; sim.phase('a', 'talk'); sim.step(12000);
  ok(sim.board('b').scores.c === -2 && res[1] === 0 && sim.bot('c').cannotCatch('word') === 'block' && sim.bot('d').cannotCatch('word') === '', 'the second one in the turn: one more point, and the buttons stay off', [sim.board('b').scores, sim.board('b').turn.block]);
  sim.bots.vote = { b: 1, c: 1 }; sim.catch('d', 'quiet'); sim.phase('a', 'end', 900);
  const e = sim.board('b').log[0];
  ok(e.c.length === 3 && e.c[2][1] === 1 && e.c[2][4] === 1 && e.pts === 12 - 3 && sim.board('c').scores.d === 2, 'a slip that the speaker denied and the vote upheld takes 3 off the turn', e);
  sim.bots.next = true; sim.bots.answer = 'agree'; sim.until(() => sim.board('a').turn.no === 2 && sim.board('a').phase === 'talk');
  ok(sim.bot('c').cannotCatch('word') === '' && quietAll(sim), 'with the next speaker the buttons are back, and no copy raised a false alarm');
  const real = MW.game.reduce; let did = false;
  MW.game.reduce = (b, ev, ctx) => { const o = real(b, ev, ctx); if (!did && o.turn && o.phase === 'talk') { did = true; o.log[0].c.push(['b', 0, 0, 20000, 0]); o.scores = MW.count(o); } return o; };
  sim.step(1000); sim.catch('c'); sim.step(12000); MW.game.reduce = real;
  ok(did && ['b', 'c', 'd'].every((id) => sim.bot(id).forged || sim.bot(id).scoreWarn), 'a scorekeeper who writes a wrong call that nobody made against a player: every other copy warns', ['b', 'c', 'd'].map((id) => [sim.bot(id).forged, sim.bot(id).scoreWarn]));
}

// ---- the last moment, nobody votes, ending early ----
{
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  sim.p('a').send({ t: 'laps', v: 1 }); sim.p('a').send({ t: 'start' }); sim.phase('a', 'talk');
  sim.until(() => MW.talkLeft(sim.p('b').msLeft()) <= 200, 700);
  sim.bots.answer = 'agree'; sim.bots.next = false;
  const p = sim.board('b').phase;
  sim.run(100, 100);
  ok(p === 'talk' || p === 'end', 'near the end of the 45 s');
  sim.phase('a', 'end', 200);
  sim.bots.next = true; sim.until(() => sim.board('a').turn.no === 2 && sim.board('a').phase === 'talk');
  while (MW.talkLeft(sim.p('c').msLeft()) > 150) sim.step(50);
  sim.bots.next = false;
  const pressed = sim.bot('c').caught('word');
  sim.phase('a', 'claim', 20);
  ok(pressed && sim.board('a').turn.cur && sim.board('a').turn.cur.by === 'c', 'a press in the last tenth of a second still reaches the table');
  sim.phase('a', 'end', 200);
  ok(sim.board('a').turn.end === 'time' && sim.board('a').turn.strikes === 1 && sim.board('a').turn.pts === 10, 'after that call the turn is over: the time was up', sim.board('a').turn);
  sim.bots.next = true; sim.bots.answer = 'contest'; sim.bots.vote = { a: null, b: null };
  sim.until(() => sim.board('a').turn.no === 3 && sim.board('a').phase === 'talk');
  sim.bot('a').caught('word'); sim.phase('a', 'call', 200);
  ok(sim.board('b').turn.cur.res.how === 'novote' && !sim.board('b').turn.cur.res.ok, 'contested and nobody votes: the speaker talks on', sim.board('b').turn.cur.res);
  sim.phase('a', 'talk');
  ok(!sim.board('b').turn.cur && sim.bot('a').cannotCatch('word') === '', 'nobody judged that call: the caller may press again at once', sim.bot('a').cannotCatch('word'));
  sim.bot('a').caught('word'); sim.phase('a', 'call', 200); sim.phase('a', 'talk');
  ok(sim.bot('a').cannotCatch('word') === 'block' && sim.bot('b').cannotCatch('word') === '', 'the second unjudged call in one turn rests the button, so nobody can stop the clock for ever', sim.bot('a').cannotCatch('word'));
  ok(!MW.awards(sim.board('b')).alarm, 'and neither counts as a false alarm');
  sim.bots.answer = 'agree'; sim.step(1500); sim.catch('b');
  const s = JSON.stringify(sim.board('a').scores);
  sim.p('b').send({ t: 'end' });
  ok(sim.phase('c', 'over', 50) && sim.board('c').note === 'ended' && sim.board('c').endedBy === 'b' && JSON.stringify(sim.board('c').scores) === s && quietAll(sim), 'a player can end the game early; the points so far stay', [s, sim.board('c').scores]);
  sim.p('c').send({ t: 'lobby' }); ok(sim.phase('a', 'lobby', 50), 'and go back to the table');
}

// ---- late joiner, a voter leaving, the caller leaving, the scorekeeper leaving, the speaker leaving, falling to two ----
{
  const sim = room(['a', 'b', 'c', 'd', 'e']); sim.step(3000);
  sim.p('a').send({ t: 'laps', v: 1 }); sim.p('a').send({ t: 'start' }); sim.phase('a', 'talk');
  sim.join('f'); sim.step(2500);
  ok(sim.board('f') && sim.board('f').players.indexOf('f') < 0 && sim.bot('f').cannotCatch('word') === 'watch', 'a late joiner watches the turn that is on');
  sim.p('f').send({ t: 'caught', ck: MW.ck(sim.board('f').turn), why: 'word' }); sim.step(500);
  ok(sim.board('a').phase === 'talk', 'and cannot call, not even with a changed copy');
  sim.bots.answer = 'contest'; sim.bots.vote = { c: 1, d: null, e: 1 };
  sim.bot('b').caught('word'); sim.phase('a', 'vote'); sim.leave('d');
  sim.phase('a', 'call', 40);
  ok(sim.board('a').phase === 'call' && sim.board('a').turn.cur.res.ok && sim.board('a').turn.cur.res.yes === 2, 'a voter leaves: the vote is counted without waiting for them', sim.board('a').turn.cur.res);
  sim.phase('a', 'talk'); sim.bots.answer = 'none';
  sim.bot('e').caught('word'); sim.phase('a', 'claim'); sim.leave('e'); sim.step(600);
  ok(sim.board('a').phase === 'claim', 'the caller leaves: the call still stands');
  sim.bot('a').answer(true); sim.phase('b', 'call');
  ok(sim.board('b').turn.strikes === 2 && sim.board('b').turn.calls[1][0] === 'e', 'and can be agreed to');
  // the scorekeeper (a, who is also the speaker) goes: the turn ends, the next seat carries on
  sim.phase('b', 'talk'); sim.bots.next = false;
  const sb = sim.board('b').scores.b;
  sim.leave('a');
  ok(sim.until(() => sim.board('b').phase === 'end', 200) && sim.board('b').turn.end === 'left' && sim.board('b').turn.pts === 0 && sim.board('b').scores.b === sb && sim.p('b').view().scorekeeper === 'b', 'the speaker, who kept score, leaves in mid-sentence: no points for the talking, the catches stand, the next seat carries on', [sim.board('b').phase, sim.board('b').turn.end]);
  sim.bots.next = true;
  ok(sim.until(() => sim.board('b').turn.no === 2 && sim.board('b').phase === 'talk') && sim.board('b').players.indexOf('f') >= 0 && sim.bot('f').cannotCatch('word') === '', 'the late joiner plays from the next turn');
  // the scorekeeper leaves in the middle of a vote, as a listener
  sim.bots.answer = 'agree';
  sim.until(() => sim.board('c').turn.no === 3 && sim.board('c').phase === 'talk', 1500);
  ok(sim.board('c').turn.speaker === 'c' && sim.p('c').view().scorekeeper === 'b', 'the next turn: c speaks, b keeps score');
  sim.step(4000); const at = sim.p('c').msLeft();
  sim.leave('b');
  sim.until(() => sim.p('c').view().scorekeeper === 'c', 200);
  ok(sim.board('f').phase === 'talk' && sim.p('c').msLeft() < at && sim.p('c').msLeft() > at - 3000, 'the scorekeeper leaves in mid-turn: the clock runs on without a jump', [at, sim.p('c').msLeft()]);
  ok(sim.bot('f').caught('word') && sim.phase('f', 'call', 100) && sim.board('f').scores.f === 2, 'and the last listener can still call');
  sim.phase('f', 'talk'); sim.step(1000); sim.bots.answer = 'contest'; sim.bot('f').caught('word'); sim.phase('f', 'call', 50);
  ok(sim.board('f').turn.cur.res.how === 'novote' && !sim.board('f').turn.cur.res.ok, 'with nobody left to vote, a contested call falls to the speaker at once');
  ok(sim.phase('c', 'over', 1500) && sim.board('c').note === 'few', 'down to two: the turn is finished, then the game ends');
  sim.p('c').send({ t: 'start' }); sim.step(800);
  ok(sim.board('c').phase === 'over' && quietAll(sim), 'two people cannot start again; no copy raised a false alarm');
  sim.join('g'); sim.step(2500); sim.p('g').send({ t: 'start' });
  ok(sim.until(() => sim.board('c').gid === 2, 100) && sim.board('c').turn, 'with a third person the table can play again');
}

// ---- restarts, an absent speaker, "Watch instead", a table that empties ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  sim.p('b').send({ t: 'start' }); sim.phase('b', 'talk'); sim.step(3000);
  sim.reload('a'); const t1 = sim.t; sim.until(() => sim.board('a'), 200); const took = sim.t - t1;
  ok(sim.board('a') && sim.board('a').phase === 'talk' && sim.board('b').turn.speaker === 'a' && sim.board('a').turn.key === sim.board('b').turn.key, 'the speaker\'s page reloads: the turn goes on, nothing secret was lost', [took, sim.board('a') && sim.board('a').phase, sim.board('b').phase]);
  sim.reload('c'); sim.until(() => sim.board('c') && sim.bot('c').cannotCatch('word') === '', 100);
  ok(sim.bot('c').caught('word') && sim.phase('b', 'call', 100) && sim.board('b').scores.c === 2, 'a listener reloads and can call in the same turn', sim.board('b').scores);
  sim.bots.answer = 'contest'; sim.phase('b', 'talk');
  sim.bot('d').caught('word'); sim.phase('b', 'vote'); sim.reload('b'); sim.phase('d', 'call', 300);
  ok(['vote', 'novote'].includes(sim.board('d').turn.cur.res.how), 'a voter who reloads in the middle of a vote holds nobody up', sim.board('d').turn.cur.res);
  ok(sim.until(() => sim.board('d').turn.no === 2 && sim.board('d').phase === 'talk', 1500), 'and the game goes on');
  const sp = sim.board('d').turn.speaker;
  sim.freeze(sp);
  ok(sim.until(() => sim.board('d').turn.no === 2 && sim.board('d').phase === 'end', 300) && sim.board('d').turn.end === 'left', 'a speaker away for 15 s ends the turn like one who left', sim.board('d').turn);
  sim.thaw(sp); sim.step(1500);
  sim.until(() => sim.board('d').turn.no === 3 && sim.board('d').phase === 'talk', 600);
  const sp3 = sim.board('d').turn.speaker; sim.bots.next = false; sim.watch(sp3); sim.step(900);
  ok(sim.board('d').phase === 'end' && sim.board('d').turn.end === 'left' && sp3 !== 'd', '"Watch instead" by the speaker ends the turn', [sp3, sim.board('d').turn.end]);
  sim.bots.next = true; sim.sit(sp3); sim.step(1500);
  ok(quietAll(sim), 'no copy raised a false alarm');
  for (const id of ['a', 'b', 'c']) sim.leave(id);
  ok(sim.phase('d', 'over', 900) && sim.board('d').note === 'few', 'everyone else leaves: the game ends, nothing hangs', [sim.board('d').phase]);
}

// ---- cheats ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  sim.p('a').send({ t: 'start' }); sim.phase('a', 'talk'); sim.step(3500);
  const ck = MW.ck(sim.board('b').turn);
  sim.p('a').send({ t: 'caught', ck, why: 'word' }); sim.p('b').send({ t: 'caught', ck: ck.replace(/\d+$/, '7'), why: 'word' }); sim.p('b').send({ t: 'caught', ck, why: 'boring' }); sim.step(600);
  ok(sim.board('c').phase === 'talk', 'the speaker cannot call; a call for another stretch or for no reason is ignored');
  sim.bots.answer = 'none'; sim.bot('b').caught('word'); sim.phase('a', 'claim');
  sim.p('b').send({ t: 'agree', ck }); sim.p('c').send({ t: 'vote', ck, c: 'x'.repeat(30) }); sim.step(600);
  ok(sim.board('c').phase === 'claim' && sim.board('c').turn.cur.votes.length === 0, 'nobody can agree for the speaker, or vote before the vote');
  sim.bots.vote = { c: null, d: null }; sim.bot('a').answer(false); sim.phase('a', 'vote');
  sim.p('b').send({ t: 'vote', ck, c: 'y'.repeat(30) }); sim.p('a').send({ t: 'vote', ck, c: 'y'.repeat(30) });
  // d copies c's commitment and then c's opening
  sim.bot('c').vote(1); sim.step(400);
  const copied = sim.board('d').turn.cur.votes.filter((x) => x.id === 'c')[0].c;
  sim.p('d').send({ t: 'vote', ck, c: copied }); sim.phase('a', 'open', 30);
  const mine = sim.bot('c').votes[ck]; sim.p('d').send({ t: 'open', ck, v: 1, s: mine.s });
  sim.phase('a', 'call', 100);
  const c1 = sim.board('b').turn.cur;
  ok(c1.votes.map((x) => x.id).join('') === 'cd' && !c1.opened.d && c1.res.yes === 1 && c1.res.ok, 'caller and speaker have no vote, and a copied vote opens for nobody', c1);
  // a voter opens the other answer than the one locked
  sim.bots.vote = { c: 1, d: 1 }; sim.phase('a', 'talk'); sim.bots.answer = 'contest';
  const real = sim.p('c').send.bind(sim.p('c'));
  sim.p('c').send = (e) => real(e.t === 'open' ? Object.assign({}, e, { v: 1 - e.v }) : e);
  sim.bot('b').caught('word'); sim.phase('a', 'call', 200); sim.p('c').send = real;
  ok(!sim.board('d').turn.cur.opened.c && sim.board('d').turn.cur.res.yes === 1, 'a vote opened as the other answer is refused', sim.board('d').turn.cur.opened);
  ok(quietAll(sim), 'none of that made an honest copy raise an alarm');
  const bad = U.clone(sim.board('d').turn.cur); bad.res.ok = !bad.res.ok;
  ok(!MW.checkVote(bad.ck, bad, sim.board('d').turn.speaker, sim.board('d').players), 'every copy notices a verdict that does not follow from the votes');
  // the scorekeeper writes something under b's name
  sim.phase('a', 'talk'); sim.step(500);
  sim.p('d').send({ t: 'caught', ck: MW.ck(sim.board('d').turn), why: 'word' });      // as if someone else had pressed for d
  sim.bots.answer = 'agree'; sim.until(() => sim.board('d').phase === 'call' || sim.board('d').phase === 'end', 100);
  ok(sim.bot('d').warn === 'mine' && !sim.bot('b').warn, 'a call under my name that I did not make: my device tells me');
}
// ---- a scorekeeper that writes false points ----
{
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  sim.p('a').send({ t: 'start' }); sim.phase('a', 'talk');
  const real = MW.game.reduce;
  MW.game.reduce = (b, ev, ctx) => { const out = real(b, ev, ctx); if (ev.t === 'agree' && out.scores) out.scores.a += 5; return out; };
  sim.bot('b').caught('word'); sim.phase('a', 'call', 100); sim.step(2000); MW.game.reduce = real;
  ok(sim.bot('b').scoreWarn && sim.bot('c').scoreWarn, 'false points on the board: the other copies notice and tell their players', sim.board('b').scores);
  // a verdict turned round afterwards
  const s2 = room(['a', 'b', 'c']); s2.step(3000); s2.p('a').send({ t: 'start' }); s2.phase('a', 'talk'); s2.catch('b');
  MW.game.reduce = (b, ev, ctx) => { const out = real(b, ev, ctx); if (out.turn && out.turn.calls[0]) { out.turn.calls[0][1] = 0; out.scores = MW.count(out); } return out; };
  s2.bot('c').caught('word'); s2.step(3000); MW.game.reduce = real;
  ok(s2.bot('b').scoreWarn && s2.bot('c').scoreWarn, 'a verdict that is changed afterwards is noticed too', s2.board('b').turn && s2.board('b').turn.calls);
  s2.join('d'); s2.step(2500);
  ok(!s2.bot('d').scoreWarn, 'a late joiner judges only what it saw');
}

// ---- a sealed vote stays the one that was sealed ----
{
  // a keeps score and is a voter in the turn of b. The changed copy of a does `cheat` once the others have opened.
  const play = (cheat, o) => {
    const sim = room(['a', 'b', 'c', 'd', 'e'], o); sim.step(3000);
    sim.p('a').send({ t: 'laps', v: 1 }); sim.p('a').send({ t: 'start' });
    sim.phase('a', 'talk'); for (let i = 0; i < 3; i++) sim.catch('b');      // three quick strikes: b speaks next
    sim.until(() => sim.board('a').turn && sim.board('a').turn.no === 2 && sim.board('a').phase === 'talk', 1500);
    sim.bots.answer = 'contest'; sim.bots.vote = { a: 0, d: 1, e: 0 };
    const real = MW.game.reduce; let done = false;
    MW.game.reduce = (b, ev, ctx) => {
      const was = b.phase, out = real(b, ev, ctx), c = out.turn && out.turn.cur;
      if (cheat && !done && was === 'open' && ev.t === 'open' && ev.from !== 'a' && c) { done = true; cheat(out, c, ev); }
      return out;
    };
    sim.bot('c').caught('word'); sim.phase('d', 'open', 200);
    return { sim, end: () => { sim.phase('d', 'call', 200); sim.step(600); MW.game.reduce = real; return done; } };
  };
  const others = ['b', 'c', 'd', 'e'], tell = (sim) => others.map((id) => id + ':' + (sim.bot(id).swapped ? 1 : 0)).join();
  const all = 'b:1,c:1,d:1,e:1', none = 'b:0,c:0,d:0,e:0';
  const now = (c, v) => { const a = S.commitValue(MW.voteText('1.2.0', 'a', v)); return { row: { id: 'a', c: a.c }, open: { v, s: a.salt } }; };
  let x = play((b, c) => { const n = now(c, 1); c.votes = c.votes.map((r) => (r.id === 'a' ? n.row : r)); c.opened.a = n.open; }), did = x.end();
  ok(did && x.sim.board('d').turn.cur.opened.a.v === 1 && MW.checkVote(x.sim.board('d').turn.cur.ck, x.sim.board('d').turn.cur, 'b', x.sim.board('d').players) && tell(x.sim) === all, 'the scorekeeper exchanges its own sealed vote after reading the others: every other copy says so, although the count adds up', [did, tell(x.sim)]);
  x.sim.phase('d', 'talk', 200); x.sim.step(1000);
  ok(tell(x.sim) === all, 'and goes on saying it when the talking goes on');
  x.sim.join('f'); x.sim.step(2500);
  ok(!x.sim.bot('f').swapped, 'a late joiner, who did not see the vote, says nothing');
  x = play((b, c) => { c.votes = c.votes.filter((r) => r.id !== 'a'); }); did = x.end();
  ok(did && tell(x.sim) === all, 'a sealed vote that disappears is noticed', tell(x.sim));
  x = play((b, c) => { const n = now(c, 1); n.row.id = 'c'; c.votes.push(n.row); }); did = x.end();
  ok(did && tell(x.sim) === all, 'so is one that appears after the vote closed', tell(x.sim));
  x = play((b, c) => { c.votes = c.votes.map((r) => (r.id === 'a' ? now(c, 1).row : r)); b.phase = 'vote'; }); did = x.end();
  ok(did && tell(x.sim) === all, 'and a vote that is held again for the same call', tell(x.sim));
  // somebody who never voted
  x = play(null); x.end();
  ok(tell(x.sim) === none && others.every((id) => !x.sim.bot(id).warn), 'an honest vote raises no alarm', tell(x.sim));
  const cur = { by: 'c', votes: [], opened: { a: { v: 1, s: 'x' } }, res: { how: 'vote', ok: true, yes: 1, no: 0 } };
  ok(!MW.checkVote('1.2.0', cur, 'b', ['a', 'b', 'c']), 'an opening by somebody who never voted does not count: every copy sees it');
  ok(!MW.checkVote('1.2.0', { by: 'c', votes: [{ id: 'a', c: 'x' }], opened: {}, res: { how: 'novote', ok: false, yes: 0, no: 0 } }, 'b', ['a', 'b', 'c']) && MW.checkVote('1.2.0', { by: 'c', votes: [], opened: {}, res: { how: 'novote', ok: false, yes: 0, no: 0 } }, 'b', ['a', 'b', 'c']), '"nobody voted" is only believed when there was no vote');

  // honest, with all that can happen in between: a late joiner, a voter who leaves, the scorekeeper who leaves
  const sim = room(['a', 'b', 'c', 'd', 'e', 'f']); sim.step(3000);
  sim.p('a').send({ t: 'laps', v: 1 }); sim.p('a').send({ t: 'start' });
  sim.until(() => sim.board('b').turn && sim.board('b').turn.no === 2 && sim.board('b').phase === 'talk', 1500);
  sim.bots.answer = 'contest'; const real = MW.game.reduce;
  // openings are held up, so that the votes stay sealed while people come and go
  let hold = true; MW.game.reduce = (b, ev, ctx) => (hold && ev.t === 'open' ? b : real(b, ev, ctx));
  sim.bot('c').caught('word'); sim.phase('b', 'open', 200);
  const kept = Object.keys(sim.bot('d').sealed['1.2.0'] || {}).join('');
  sim.join('g'); sim.leave('e'); sim.step(300); sim.leave('a'); hold = false;
  const on = sim.until(() => sim.board('b').turn && sim.board('b').phase === 'talk', 400); MW.game.reduce = real;
  ok(kept.length === 4 && on && sim.p('b').view().scorekeeper === 'b' && quietAll(sim) && every(sim, (b, id) => !sim.bot(id).swapped), 'a late joiner, a voter who leaves and a new scorekeeper in the middle of the opening: no copy raises a false alarm', [kept, on, sim.p('b').view().scorekeeper]);
}

// ---- nothing stands on the board that nobody did: catches, voters and votes a scorekeeper invents ----
{
  // a keeps score. `cheat(board, event, phase before)` runs after its copy's rules. o.first: a is the speaker, b calls;
  // else b speaks and c calls. Contested, unless o.answer says otherwise.
  const play = (cheat, o) => {
    o = o || {};
    const sim = room(['a', 'b', 'c', 'd', 'e']); sim.step(3000);
    sim.p('a').send({ t: 'laps', v: 1 }); sim.p('a').send({ t: 'start' }); sim.phase('a', 'talk');
    if (!o.first) { for (let i = 0; i < 3; i++) sim.catch('b'); sim.until(() => sim.board('a').turn && sim.board('a').turn.no === 2 && sim.board('a').phase === 'talk', 1500); }
    sim.bots.answer = o.answer || 'contest'; sim.bots.vote = o.vote || { a: 0, d: 1, e: 0 };
    const real = MW.game.reduce, st = {};
    MW.game.reduce = (b, ev, ctx) => { const was = b.phase, out = real(b, ev, ctx); cheat(out, ev, was, st); return out; };
    sim.bot(o.first ? 'b' : 'c').caught('word'); sim.phase('d', 'call', 250);
    const cur = sim.board('d').turn.cur, at = sim.bot('d').warn; sim.step(13000); MW.game.reduce = real;
    return { sim, cur, at, st, told: ['b', 'c', 'd', 'e'].filter((id) => sim.bot(id).forged).join('') };
  };
  const mk = (ck, id, v) => { const a = S.commitValue(MW.voteText(ck, id, v)); return { row: { id, c: a.c }, open: { v, s: a.salt } }; };
  const stuff = (ck, ids, v) => (b, ev, was, st) => {
    const c = b.turn && b.turn.cur; if (!c) return;
    if (!st.n && b.phase === 'vote') { st.n = ids.map((id) => mk(ck, id, v)); st.n.forEach((n) => c.votes.push(n.row)); if (st.also) st.also(b); }
    if (b.phase === 'open' && st.n) st.n.forEach((n) => { c.opened[n.row.id] = n.open; });
  };
  let x = play(() => {});
  ok(x.told === '' && x.cur.res.how === 'vote' && quietAll(x.sim), 'honest calls and votes: every copy finds them confirmed', x.told);

  x = play((b, ev, was, st) => { if (!st.d && b.log[0]) { st.d = 1; const e = b.log[0]; for (let i = 0; i < 5; i++) e.c.push(['a', 1, 0, e.ms]); b.scores = MW.count(b); } });
  ok(x.st.d && x.sim.board('d').scores.a >= 10 && x.told === 'bcde', 'five catches invented in a finished turn: every other copy warns', [x.sim.board('d').scores, x.told]);
  x = play((b, ev, was, st) => { if (!st.d && was === 'call' && b.phase === 'talk') { st.d = 1; b.turn.calls.push(['a', 1, 0, 3000]); b.turn.strikes++; b.scores = MW.count(b); b.clock = { id: 'talk' + MW.ck(b.turn), ms: b.turn.left }; } });
  ok(x.st.d && x.told === 'bcde', 'a catch slipped into the turn that is on: every other copy warns', [x.st, x.told]);
  x = play((b, ev, was, st) => { if (was === 'claim' && ev.t === 'contest') { const t = b.turn; st.d = 1; t.cur.votes = []; t.cur.res = { ok: true, how: 'agree', yes: 0, no: 0, off: false }; t.cur.ck = MW.ck(t); t.calls.push([t.cur.by, 1, 0, 100]); t.strikes++; b.scores = MW.count(b); b.phase = 'call'; b.clock = { id: 'call' + t.cur.ck, ms: 3500 }; } });
  ok(x.st.d && x.told === 'bcde', '"the speaker agreed", when the speaker said no: every other copy warns', x.told);

  x = play(stuff('1.2.0', ['x1', 'x2', 'x3'], 1));
  ok(x.cur.res.yes === 4 && x.at === 'vote' && ['b', 'c', 'd', 'e'].every((id) => x.sim.bot(id).forged), 'three voters who are not at the table: every other copy sees it at the verdict', [x.cur.res, x.at, x.told]);
  x = play((b, ev, was, st) => { if (b.players && !b.players.includes('x1')) b.players.push('x1'); stuff('1.2.0', ['x1'], 1)(b, ev, was, st); });
  ok(x.told === 'bcde', 'nor does it help to write the invented voter into the list of players', x.told);
  x = play(stuff('1.1.0', ['a'], 0), { first: true, vote: { c: 1, d: null, e: null } });
  ok(x.cur.res.no === 1 && x.at === 'vote', 'a speaker who keeps score and votes in the own case: seen at the verdict', [x.cur.res, x.at]);
  x = play(stuff('1.2.0', ['e'], 1), { vote: { a: 0, d: 1, e: null } });
  ok(x.told === 'bcde', 'a vote written under the name of a player who did not vote: every other copy warns, not only theirs', [x.cur.res, x.told]);

  x = play((b, ev, was) => { const c = b.turn && b.turn.cur; if (c && ev.t === 'vote' && ev.from === 'd') { c.votes = c.votes.filter((v) => v.id !== 'd'); if (b.phase === 'open' && was === 'vote') { b.phase = 'vote'; b.clock = { id: 'again', ms: 900 }; } } });
  ok(x.cur.res.how === 'vote' && !x.cur.opened.d && x.at === 'lost', 'my vote is left out before the vote closes: my device says that it is not in the count', [x.cur.res, x.at]);
  x = play((b, ev, was) => { const c = b.turn && b.turn.cur; if (c && b.phase === 'vote') c.votes = []; }, { vote: { a: null, d: 1, e: null } });
  ok(x.cur.res.how === 'novote' && x.at === 'lost', 'also when it was the only vote', [x.cur.res, x.at]);

  // a finished turn stays as it was, whoever confirms the change
  {
    const sim = room(['a', 'b', 'c']); sim.step(3000); sim.p('a').send({ t: 'start' }); sim.phase('a', 'talk'); for (let i = 0; i < 3; i++) sim.catch('b');
    sim.until(() => sim.board('b').turn.no === 2 && sim.board('b').phase === 'talk', 900); sim.step(1000);
    const real = MW.game.reduce; let did = false;
    MW.game.reduce = (b, ev, ctx) => { const out = real(b, ev, ctx); if (!did) { did = true; out.log[0].ms = 45000; out.log[0].pts = MW.turnPts(45000, 3); out.scores = MW.count(out); } return out; };
    sim.bots.answer = 'agree'; sim.bot('c').caught('word'); sim.step(4000); MW.game.reduce = real;
    ok(did && sim.bot('b').scoreWarn && sim.bot('c').scoreWarn, 'the time of a finished turn is changed later: the other copies notice', sim.board('b').log[0]);
  }

  // honest, with people who press and are gone, reload, come late, and a new scorekeeper
  const sim = room(['a', 'b', 'c', 'd', 'e']); sim.step(3000);
  sim.p('a').send({ t: 'laps', v: 1 }); sim.p('a').send({ t: 'start' }); sim.phase('a', 'talk'); sim.bots.answer = 'contest'; sim.bots.vote = { b: 0 };
  sim.bot('b').caught('word'); sim.phase('a', 'open', 200); sim.reload('d'); sim.phase('a', 'talk', 200);
  sim.join('f'); sim.step(9000);
  sim.bots.answer = 'none'; sim.bot('c').caught('word'); sim.phase('a', 'claim'); sim.bot('a').answer(true); sim.phase('b', 'call'); sim.leave('a');
  sim.until(() => sim.board('b').turn && sim.board('b').turn.no === 2 && sim.board('b').phase === 'talk', 1200); sim.bots.answer = 'agree'; sim.catch('f'); sim.reload('b'); sim.step(9000);
  const c = sim.board('c');
  ok(c.log[0].c.length === 2 && c.log[0].c[1][1] === 1 && quietAll(sim) && sim.p('c').view().scorekeeper !== 'a', 'people who press and then reload or leave, a late joiner, a new scorekeeper: no copy raises a false alarm', [c.log, Object.keys(sim.tables).map((id) => [id, sim.bot(id).warn, sim.bot(id).forged, sim.bot(id).scoreWarn])]);
}

// ---- what a copy noticed or remembers cannot be wiped by a new name ----
{
  // a keeps score; `cheat` changes its board once, in turn 2
  const play = (cheat, from) => {
    const sim = room(['a', 'b', 'c']); if (from) { sim.until(() => sim.board('a')); sim.p('a').board.from = from; } sim.step(3000);
    sim.p('a').send({ t: 'start' }); sim.phase('a', 'talk'); for (let i = 0; i < 3; i++) sim.catch('b');
    sim.until(() => sim.board('b').turn.no === 2 && sim.board('b').phase === 'talk', 900); sim.step(1000);
    const real = MW.game.reduce; let did = false;
    MW.game.reduce = (b, ev, ctx) => { const out = real(b, ev, ctx); if (!did) { did = true; cheat(out, sim); out.scores = MW.count(out); } return out; };
    sim.bots.answer = 'agree'; sim.bot('c').caught('word'); sim.step(9500); MW.game.reduce = real;
    return { sim, did, told: ['b', 'c'].filter((id) => sim.bot(id).scoreWarn).join('') };
  };
  let x = play(() => {}); ok(x.did && x.told === '' && quietAll(x.sim), 'the same steps without a cheat: no alarm');
  const extra = { s: 'a', tp: 5, ms: 45000, pts: 12, c: [], end: 'time' };
  x = play((b) => { b.log.push(extra); }); ok(x.did && x.told === 'bc', 'a finished turn that nobody saw is noticed', x.told);
  x = play((b) => { b.log.push(extra); b.no++; b.turn.no++; b.turn.key = b.gid + '.' + b.no; }); ok(x.did && x.told === 'bc', 'also when the turn that is on gets another number to make room for it', x.told);
  x = play((b) => { b.log.push(U.clone(b.log[0])); }); ok(x.told === 'bc', 'so is one that stands twice', x.told);
  x = play((b) => { b.log = []; }); ok(x.told === 'bc', 'and one that is taken away', x.told);
  x = play((b) => { b.laps = 3; }); ok(x.told === 'bc', 'and more turns each than agreed', x.told);
  x = play((b) => { b.gid++; b.log = [extra]; b.no = 1; b.turn = null; b.phase = 'over'; delete b.clock; }); ok(x.told === 'bc', 'a new game number while the old game was still on: noticed, nothing is forgiven', x.told);
  x = play((b, sim) => { b.log[0].pts = 6; b.log[0].ms = 45000; }); x.sim.step(500); const was = x.told;
  ok(was === 'bc', 'points changed in a finished turn: noticed', was);
  x = play((b, sim) => { b.log[1] = extra; sim.p('a').board.tb = 'other'; sim.p('a').board.from = 1; }, 5);
  ok(x.sim.p('b').board.tb === 'other' && x.told === 'bc', 'the same game under another table name: the copies follow it and still notice', [x.sim.p('b').board.tb, x.told]);
}

// ---- a scorekeeper that hides behind a new key of its own device, or behind another table ----
{
  // the device of a makes itself a new key, as after a restart, and signs its rows again
  const newKey = (sim) => {
    const T = sim.p('a'); T.ident = S.identity(); T.keyJson = ''; T.keyAt = 0;
    for (const c in T.mine) for (const r in T.mine[c]) if (r !== 'key:a') T.write(c, r, T.mine[c][r].row.d, false);
  };
  const lines = (sim) => ['b', 'c', 'd'].map((id) => sim.lines.some((l) => l.at === id && l.t === 'restart' && l.id === 'a') ? 1 : 0).join('');
  const start = (from) => {
    const sim = room(['a', 'b', 'c', 'd']); if (from) { sim.until(() => sim.board('a')); sim.p('a').board.from = from; } sim.step(3000);
    sim.p('a').send({ t: 'laps', v: 1 }); sim.p('a').send({ t: 'start' }); sim.phase('a', 'talk'); for (let i = 0; i < 3; i++) sim.catch('b');
    sim.until(() => sim.board('b').turn.no === 2 && sim.board('b').phase === 'talk', 1500); sim.step(1000);
    return sim;
  };
  // the rules of a's copy, with `cheat(board, event, phase before)` after them; no other copy runs them while a keeps score
  const changed = (cheat, run) => { const real = MW.game.reduce; MW.game.reduce = (b, ev, ctx) => { const was = b.phase, out = real(b, ev, ctx); cheat(out, ev, was); return out; }; run(); MW.game.reduce = real; };
  const told = (sim, k) => ['b', 'c', 'd'].filter((id) => sim.bot(id)[k]).join('');
  const five = (e) => { for (let i = 0; i < 5; i++) e.c.push(['a', 1, 0, e.ms]); e.pts = e.end === 'time' || e.end === 'strikes' ? MW.turnPts(e.ms, MW.strikesIn(e.c)) : 0; };

  let sim = start(), did = false;
  changed((b, ev, was) => { if (!did && was === 'talk' && b.phase === 'end') { did = true; const e = b.log[1]; five(e); b.turn.calls = e.c; b.turn.strikes = MW.strikesIn(e.c); b.turn.pts = e.pts; b.scores = MW.count(b); } }, () => {
    sim.until(() => sim.p('a').msLeft() < 3000, 900); newKey(sim); sim.phase('c', 'end', 300); sim.step(12000);
  });
  ok(did && lines(sim) === '111' && sim.board('c').scores.a >= 10 && told(sim, 'forged') === 'bcd', 'five catches invented in the turn that just ended, by a scorekeeper whose device has a new key: every other copy warns', [lines(sim), sim.board('c').scores, told(sim, 'forged')]);

  // b's admission is invented for a real press of a: only b's word is missing, and b's key did not change
  sim = start(); did = false; sim.bots.answer = 'none';
  changed((b, ev, was) => { if (!did && b.phase === 'claim') { did = true; const t = b.turn, ck = MW.ck(t); t.cur.res = { ok: true, how: 'agree', yes: 0, no: 0, off: false }; t.cur.ck = ck; t.calls.push(['a', 1, 0, 100]); t.strikes++; b.scores = MW.count(b); b.phase = 'call'; b.clock = { id: 'call' + ck, ms: 3500 }; } }, () => {
    newKey(sim); sim.step(4500); sim.bot('a').caught('word'); sim.step(12000);
  });
  ok(did && told(sim, 'forged') === 'bcd', 'an admission the speaker never gave, for a scorekeeper with a new key: every other copy warns', [did, told(sim, 'forged')]);

  // honest: the scorekeeper presses, and its page reloads at once
  sim = start(); sim.bots.answer = 'contest'; sim.bot('a').caught('word'); sim.phase('c', 'vote', 100); sim.phase('c', 'call', 200); sim.reload('a'); sim.step(12000);
  const kept = sim.board('c').log.concat(sim.board('c').turn || []).length, quiet1 = quietAll(sim);
  sim.until(() => sim.board('c').phase === 'talk' && sim.bot('d').cannotCatch('word') === '', 600); sim.bots.vote = { a: 1 }; sim.catch('d'); sim.reload('a'); sim.step(12000);
  ok(kept >= 2 && quiet1 && quietAll(sim), 'an honest scorekeeper who calls or votes and reloads in the same moment: no copy raises a false alarm', [quiet1, Object.keys(sim.tables).map((id) => [id, sim.bot(id).warn, sim.bot(id).forged, sim.bot(id).scoreWarn])]);

  // the same players under another table name, and the first finished turn, by which the copies know the game, is changed too
  const other = (more) => (b) => { if (did) return; did = true; five(b.log[0]); if (more) more(b); b.scores = MW.count(b); sim.p('a').board.tb = 'other'; sim.p('a').board.from = 1; };
  sim = start(5); did = false;
  changed(other(), () => { sim.bot('c').caught('word'); sim.step(20000); });
  ok(did && sim.board('c').scores.a >= 10 && sim.p('c').board.tb === 'other' && told(sim, 'scoreWarn') === 'bcd', 'another table name together with a changed first turn: every other copy warns', [sim.p('c').board.tb, told(sim, 'scoreWarn')]);

  sim = start(5); did = false; ['b', 'c', 'd'].forEach((id) => { sim.bot(id).swapped = true; sim.bot(id).forged = true; });
  changed(other(), () => { sim.bot('c').caught('word'); sim.step(20000); });
  ok(did && told(sim, 'swapped') === 'bcd' && told(sim, 'forged') === 'bcd', 'and what a copy had already warned about stays on its screen', [told(sim, 'swapped'), told(sim, 'forged')]);

  sim = start(5); did = false; ['b', 'c', 'd'].forEach((id) => { sim.bot(id).swapped = true; });
  changed((b) => { if (did) return; did = true; const n = MW.init(); for (const k in b) delete b[k]; Object.assign(b, n); sim.p('a').board.tb = 'other'; sim.p('a').board.from = 1; }, () => { sim.bot('c').caught('word'); sim.step(4000); });
  ok(did && sim.board('c').phase === 'lobby' && told(sim, 'scoreWarn') === 'bcd' && told(sim, 'swapped') === 'bcd', 'an empty table in the middle of a game wipes nothing either', [sim.board('c').phase, told(sim, 'scoreWarn'), told(sim, 'swapped')]);
  sim.p('b').send({ t: 'start' }); sim.phase('c', 'talk', 100); sim.step(3000);
  ok(quietAll(sim), 'the warning ends with the next game', told(sim, 'scoreWarn'));

  // honest: two tables that were set up at the same moment become one before anybody has talked
  sim = room(['a', 'b', 'c', 'd']); sim.until(() => sim.board('a')); sim.p('a').board.from = 5; sim.step(3000); sim.bots.go = false; sim.p('a').send({ t: 'start' }); sim.phase('c', 'ready'); did = false;
  changed((b) => { if (did) return; did = true; const n = MW.init(); for (const k in b) delete b[k]; Object.assign(b, n); sim.p('a').board.tb = 'other'; sim.p('a').board.from = 1; }, () => { sim.p('a').send({ t: 'go', key: sim.board('a').turn.key }); sim.step(4000); });
  ok(did && sim.board('c').phase === 'lobby' && quietAll(sim), 'a table that is exchanged before anybody has talked raises no alarm', [sim.board('c').phase, told(sim, 'scoreWarn')]);

  // the game is over; then the final scores are changed under another table name
  sim = start(5); sim.p('c').send({ t: 'end' }); sim.phase('c', 'over', 100); sim.step(500); did = false; const before = quietAll(sim);
  changed(other(), () => { sim.p('b').send({ t: 'laps', v: 2 }); sim.step(20000); });
  ok(before && did && sim.board('c').phase === 'over' && sim.board('c').scores.a >= 10 && told(sim, 'scoreWarn') === 'bcd', 'final scores changed under another table name: every other copy warns', [did, sim.board('c').scores, told(sim, 'scoreWarn')]);
  sim.p('b').send({ t: 'start' }); sim.phase('c', 'talk', 100); sim.step(3000);
  ok(sim.board('c').log.length === 0 && quietAll(sim), 'the next game starts with a clean screen', told(sim, 'scoreWarn'));

  // honest: a device slept while all the others started again at a new table; it follows them and says nothing
  sim = start(); sim.freeze('d'); sim.step(2000); ['a', 'b', 'c'].forEach((id) => sim.leave(id)); sim.step(1000); ['e', 'f', 'g'].forEach((id) => sim.join(id));
  sim.until(() => sim.board('e'), 900); sim.p('e').send({ t: 'laps', v: 1 }); sim.p('e').send({ t: 'start' }); sim.phase('e', 'talk'); for (let i = 0; i < 3; i++) sim.catch(sim.board('e').turn.speaker === 'e' ? 'f' : 'e');
  sim.until(() => sim.board('f').turn && sim.board('f').turn.no === 2 && sim.board('f').phase === 'talk', 1500); const tb = sim.p('d').board.tb;
  sim.thaw('d'); sim.step(12000); sim.catch(sim.board('e').turn.speaker === 'e' ? 'f' : 'e'); sim.step(12000);
  ok(sim.p('d').board.tb !== tb && sim.p('d').board.tb === sim.p('e').board.tb && sim.board('d').log.length >= 1 && quietAll(sim), 'a device that slept finds the others at a new table: it goes there and raises no alarm', [sim.p('d').board.tb === sim.p('e').board.tb, Object.keys(sim.tables).map((id) => [id, sim.bot(id).warn, sim.bot(id).forged, sim.bot(id).scoreWarn])]);
}

// ---- the texts get every value they ask for ----
{
  const fs = require('fs'), src = fs.readFileSync(__dirname + '/app.js', 'utf8'), langs = ['en', 'de', 'es', 'ru', 'zh-Hans'], bad = [];
  let calls = 0;
  const close = (i) => { let n = 0, q = ''; for (; i < src.length; i++) { const ch = src[i]; if (q) { if (ch === '\\') i++; else if (ch === q) q = ''; } else if (ch === "'") q = ch; else if ('([{'.includes(ch)) n++; else if (')]}'.includes(ch) && --n === 0) return i; } return -1; };
  const parts = (s) => { const out = ['']; let n = 0, q = ''; for (const ch of s) { if (q) { if (ch === q) q = ''; } else if (ch === "'") q = ch; else if ('([{'.includes(ch)) n++; else if (')]}'.includes(ch)) n--; if (ch === ',' && !n && !q) out.push(''); else out[out.length - 1] += ch; } return out; };
  const wants = (text) => [...text.matchAll(/\{(\w+)(?=[},])/g)].map((m) => m[1]).filter((k) => !/^(one|few|many|other)$/.test(k));
  // does this first argument, 'a.b' or x ? 'a' : 'b' or 'a.' + kind + '.line', name that text?
  const asks = (arg, id) => (arg.includes("' + ") ? new RegExp('^' + arg.split(/\s*\+\s*/).map((p) => (p[0] === "'" ? p.slice(1, -1).replace(/\./g, '\\.') : '[\\w-]+')).join('') + '$').test(id) && !src.includes("'" + id + "'") : arg.includes("'" + id + "'"));
  for (const m of src.matchAll(/\bT\(/g)) {
    const at = m.index + 1, args = parts(src.slice(at + 1, close(at))), first = args[0], obj = (args[1] || '').trim();
    const given = obj ? parts(obj.slice(1, -1)).map((p) => p.split(':')[0].trim()) : []; calls++;
    for (const l of langs) { const cat = JSON.parse(fs.readFileSync(__dirname + '/i18n/' + l + '.json', 'utf8')); for (const id in cat) if (asks(first, id)) for (const w of wants(cat[id])) if (!given.includes(w)) bad.push(l + ' ' + id + ' {' + w + '}'); }
  }
  ok(calls > 80 && bad.length === 0, 'every text on the screens gets the values it asks for, in all five languages', [calls, bad]);
}

// ---- a press the table turned down does not lock the button ----
{
  const sim = room(['a', 'b', 'c']); sim.step(3000); sim.bots.answer = 'none';
  sim.p('a').send({ t: 'start' }); sim.phase('a', 'talk');
  const real = MW.game.reduce;
  MW.game.reduce = (b, ev, ctx) => (ev.t === 'caught' ? b : real(b, ev, ctx));
  sim.bot('b').caught('word'); const now = sim.bot('b').cannotCatch('word'); sim.step(1500);
  MW.game.reduce = real;
  ok(now === 'sent' && sim.board('b').phase === 'talk' && sim.bot('b').cannotCatch('word') === '' && sim.bot('b').caught('word') && sim.phase('b', 'claim', 30), 'a press that was turned down can be made again in the same stretch', [now, sim.board('b').phase, sim.bot('b').cannotCatch('word')]);
}

// ---- topics tonight ----
{
  const two = room(['a', 'b']); two.step(3000); two.p('a').send({ t: 'start' }); two.step(800);
  ok(two.board('a').phase === 'lobby', 'two people cannot start: the game needs three');
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  const n = MW.topics().length, most = Array.from({ length: n - 1 }, (_, i) => i);
  sim.bot('b').saved = Array.from({ length: 100 }, (_, i) => i); sim.step(1500);
  ok(sim.board('a').had.length === 100 && sim.board('a').used.length === 0, 'a device tells the table which topics it has had tonight', sim.board('a').had.length);
  sim.p('b').send({ t: 'seen', ids: [-1, 1e9, 'x', 2.5] }); sim.step(500);
  ok(sim.board('a').had.length === 100, 'nonsense in that list is ignored');
  // what the draw does with such lists: many draws from one board
  const draws = (b, k) => { const out = []; for (let i = 0; i < k; i++) out.push(MW.pickTopic(U.clone(b), Math.random)); return out; }, list = (k) => Array.from({ length: k }, (_, i) => i);
  ok(draws({ used: [], had: list(100) }, 600).every((x) => x >= 100) && draws({ used: [], had: list(n - MW.TOPICS_LEFT) }, 300).every((x) => x >= n - MW.TOPICS_LEFT), 'topics somebody had tonight are not dealt again');
  const wide = new Set(draws({ used: [3, 4], had: most }, 3000));
  ok(wide.size > n / 2 && !wide.has(3) && !wide.has(4), 'but a player cannot choose the topic by reporting all the others: such a report is set aside, what was dealt here stays out', wide.size);
  const b1 = { used: most.slice(), had: [] }; ok(MW.pickTopic(b1, Math.random) === n - 1, 'the last topic this table has not had is dealt');
  const b2 = { used: list(n), had: [1] }, last = MW.pickTopic(b2, Math.random); ok(last >= 0 && last < n && b2.used.length === 0 && b2.had.length === 0, 'when they run out they start again');
  const want = 42; sim.p('c').send({ t: 'seen', ids: list(n).filter((i) => i !== want) }); sim.step(800);
  sim.p('a').send({ t: 'start' }); sim.phase('a', 'ready', 50);
  ok(sim.board('a').used.length === 1 && sim.board('a').turn.topic === sim.board('a').used[0], 'the table counts only what it dealt itself as used', sim.board('a').used);
  const b0 = MW.init(), ctx = { players: [], seated: () => true, here: () => true, rand: Math.random, msLeft: 0 };
  ok(JSON.stringify(MW.reduce(U.clone(b0), { t: 'caught', from: 'x', ck: '1.1.0', why: 'word' }, ctx)) === JSON.stringify(b0) && JSON.stringify(MW.reduce(U.clone(b0), { t: '@time' }, ctx)) === JSON.stringify(b0), 'events for a turn do nothing at the table');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
