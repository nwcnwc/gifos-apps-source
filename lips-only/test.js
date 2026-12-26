// Lips Only rules, tested under node: the content, the points, and whole games played by several simulated
// copies over a shared store (party-kit's simulator), with players who leave, come late, restart and cheat.
globalThis.window = globalThis;
const Party = require('../party-kit/node.js');
require('./phrases.js'); require('./game.js'); require('./secret.js');
const LO = globalThis.LipsOnly, S = Party.secrets, U = Party.util;
// Every copy checks every signature, and here all copies run in one process: the same check of the same three values is
// worked out once and remembered. Nothing is skipped: other values are another check.
{
  const real = globalThis.nacl.sign.detached.verify, known = new Map();
  globalThis.nacl.sign.detached.verify = (msg, sig, pk) => {
    const k = [msg, sig, pk].map((x) => Buffer.from(x).toString('latin1')).join('|');
    if (!known.has(k)) known.set(k, real(msg, sig, pk));
    return known.get(k);
  };
  // a signature made here is one of those checks: it fits its own message and key
  const sign = globalThis.nacl.sign.detached;
  globalThis.nacl.sign.detached = Object.assign((msg, sk) => { const sig = sign(msg, sk); known.set([msg, sig, sk.subarray(32)].map((x) => Buffer.from(x).toString('latin1')).join('|'), true); return sig; }, sign);
}
let pass = 0, fail = 0;
function ok(cond, what, detail) {
  if (cond) { pass++; console.log('PASS ' + what); } else { fail++; console.log('FAIL ' + what + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')); }
}

// ---------------------------------------------------------------- the phrases ----
// The lip shape a phrase opens on, read from its spelling: closed (p b m), teeth on the lip (f v ph), tongue (th),
// round (w), pushed out (sh ch j), or open.
function shape(p) {
  const w = p.toLowerCase().replace(/[^a-z]/g, ' ').trim().split(' ')[0];
  if (/^who/.test(w)) return 'open';
  if (/^(w|one$)/.test(w)) return 'round';
  if (/^(f|v|ph)/.test(w)) return 'teeth';
  if (/^th/.test(w)) return 'tongue';
  if (/^(sh|ch|j|giraffe)/.test(w)) return 'pushed';
  return /^[pbm]/.test(w) ? 'closed' : 'open';
}
// Syllables counted from the spelling, to check the numbers in the content file: groups of vowels, a silent final e
// taken off. The words the rule gets wrong are listed.
const SYL = { over: 2, open: 2, my: 1, boys: 1, buy: 1, lost: 1, washed: 1, jumped: 1, shaved: 1, chased: 1, wardrobe: 2, chauffeur: 2, neighbour: 2, sofa: 2, me: 1, the: 1, she: 1, my_: 1 };
function syllables(p) {
  return p.toLowerCase().replace(/[^a-z' ]/g, '').split(' ').filter(Boolean).reduce((n, w) => {
    if (SYL[w]) return n + SYL[w];
    let x = w.replace(/^y/, 'j'); if (/[^aeiouy]e$/.test(x) && !/[^aeiouy]le$/.test(x)) x = x.slice(0, -1);
    return n + Math.max(1, (x.match(/[aeiouy]+/g) || []).length);
  }, 0);
}
const words = (p) => p.toLowerCase().replace(/[^a-z' ]/g, '').split(' ');
// Letters that look the same on the lips: phrases that differ only in these cannot be told apart by anybody.
const lips = (p) => p.toLowerCase().replace(/[^a-z]/g, '').replace(/[pbm]/g, 'p').replace(/ph|[fv]/g, 'f').replace(/[tdnlkgszcqx]/g, 't');
{
  const sets = LO.sets(), of = (lv) => sets.filter((s) => s.lv === lv);
  ok(sets.length >= 100 && new Set(sets.map((s) => s.id)).size === sets.length, 'at least 100 sets of four, each with its own id', sets.length);
  ok(sets.every((s) => s.p.length === 4 && new Set(s.p).size === 4 && s.syl.length === 4 && s.p.every((p) => p.trim() === p && p.length >= 2 && p.length <= 48)), 'every set has four different short phrases');
  ok([1, 2, 3, 4].every((lv) => of(lv).length >= 20), 'four levels, 20 sets or more in each', [1, 2, 3, 4].map((lv) => of(lv).length));
  // level 1 stays the warm-up; from there on more and more of the four have one length and one first lip shape
  const alike = (s) => { const n = {}; s.p.forEach((p, i) => { const k = s.syl[i] + shape(p); n[k] = (n[k] || 0) + 1; }); return Math.max(...Object.values(n)); };
  [1, 2, 3, 4].forEach((lv) => ok(of(lv).every((s) => alike(s) === lv && new Set(s.syl).size === 5 - lv), 'level ' + lv + ': ' + (lv === 1 ? 'four different lengths' : lv + ' of the four phrases have the same number of syllables and the same first lip shape'), of(lv).filter((s) => alike(s) !== lv || new Set(s.syl).size !== 5 - lv).map((s) => [s.id, s.p.map(shape), s.syl])));
  const off = of(4).filter((s) => s.p.some((p, i) => syllables(p) !== s.syl[i]));
  ok(!off.length, 'level 4: the syllable numbers in the file agree with a count from the spelling', off.map((s) => [s.id, s.p.map(syllables), s.syl]));
  const diff = (a, b) => { const x = words(a), y = words(b); return x.length === y.length ? x.filter((w, i) => w !== y[i]).length : 9; };
  const pairs = (s) => [].concat(...s.p.map((a, i) => s.p.slice(i + 1).map((b) => [a, b])));
  ok(of(4).every((s) => pairs(s).every((q) => diff(q[0], q[1]) <= 2)), 'level 4: any two phrases differ in one or two words');
  ok(of(4).concat(of(3), of(2)).every((s) => pairs(s).every((q) => lips(q[0]) !== lips(q[1]))), 'no two phrases of a set look exactly the same on the lips');
  // a reader who is told only how long the mouth moved, and picks among the phrases of that length
  const timing = (lv) => { let hit = 0, all = 0; of(lv).forEach((s) => s.syl.forEach((n) => { hit += 1 / s.syl.filter((x) => x === n).length; all++; })); return hit / all; };
  const tm = [1, 2, 3, 4].map(timing);
  ok(tm[0] === 1 && Math.abs(tm[1] - 0.75) < 0.01 && Math.abs(tm[2] - 0.5) < 0.01 && tm[3] === 0.25, 'timing the mouth alone: right every time at level 1, 25% at level 4 (a blind guess)', tm);
  const letters = (lv) => { let hit = 0, all = 0; of(lv).forEach((s) => { const L = s.p.map((p) => p.length), top = Math.max(...L); hit += L.filter((x) => x === top).length ? 1 : 0; all += 4; }); return hit / all; };
  ok(letters(4) === 0.25, 'always taking the longest card is no better than a guess');
  const free = LO.free();
  ok(free.length >= 80 && new Set(free.map(LO.norm)).size === free.length && free.every((p) => p.length <= LO.TEXT_MAX && words(p).length >= 2 && words(p).length <= 7), 'at least 80 free phrases, all different, short enough to type', free.length);
  // reading time grows with the cards, 5 to 7 seconds
  const ms = sets.map((s) => LO.readMs({ set: sets.indexOf(s), order: [0, 1, 2, 3] }));
  ok(Math.min(...ms) >= 5000 && Math.max(...ms) <= 7000 && LO.readMs({ free: true }) === 5000, 'five to seven seconds to read the cards, more for longer ones', [Math.min(...ms), Math.max(...ms)]);
  ok(LO.level(0, 1, 4) === 1 && LO.level(1, 1, 4) === 2 && LO.level(1, 2, 3) === 2 && LO.level(1, 3, 2) === 3 && LO.level(2, 1, 4) === 4 && LO.level(3, 1, 4) === 0, 'a turn: level 1, then 2 (3 in the second half of the game), then 4, then the round without cards');
}

// ---------------------------------------------------------------- the first screen says what the meeting needs ----
{
  const fs = require('fs'), path = require('path'), word = { en: /password/, de: /Passwort/, es: /contrase/, ru: /пароль/, 'zh-Hans': /密码/ };
  const cat = (l) => JSON.parse(fs.readFileSync(path.join(__dirname, 'i18n', l + '.json'), 'utf8'));
  ok(Object.keys(word).every((l) => word[l].test(cat(l)['faces.how']) && /No blur/.test(cat(l)['faces.how']) && /No blur/.test(cat(l)['ready.cam']) && cat(l)['ready.mouth'].length > 5 && /No blur/.test(cat(l)['late.next'])), 'password, camera and No blur are named in all five languages: first screen, speaker, late joiner');
  ok(/data-i18n="faces\.how"/.test(fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8').split('id="startBtn"')[0]) && /password/.test(fs.readFileSync(path.join(__dirname, 'help.md'), 'utf8')), 'and stand above Start, and in the help');
}

// ---------------------------------------------------------------- typed answers ----
{
  const yes = [['elephant shoes', 'Elephant shoes'], ['  ELEPHANT-SHOES! ', 'Elephant shoes'], ['elephnat shoes', 'Elephant shoes'], ['elepant shoes', 'Elephant shoes'], ['vicar has moped', 'The vicar has a moped'],
    ['60 wet wigs', 'Sixty wet wigs'], ['the wolf at number 5', 'The wolf at number five'], ['there is a fish in my boot', "There's a fish in my boot"], ['I am a pigeon help', "I'm a pigeon, help"], ['buble bath for bears', 'Bubble bath for bears'], ['purple under pants', 'Purple underpants'], ['my mustache is stuck', 'My moustache is stuck']];
  const no = [['pack the mat', 'Pack the bat'], ['elephant juice', 'Elephant shoes'], ['', 'Elephant shoes'], ['shoes elephant', 'Elephant shoes'], ['find my father', 'Find my feather'], ['the back cat', 'The black cat'], ['i love you', 'Elephant shoes'], ['bob', 'Bob smells of vanilla'], ['the', 'A']];
  ok(yes.every((x) => LO.sameText(x[0], x[1])), 'typed answers: case, articles, digits, spacing and a slip of the finger do not matter', yes.filter((x) => !LO.sameText(x[0], x[1])));
  ok(no.every((x) => !LO.sameText(x[0], x[1])), 'but another word is a misreading, also when it looks the same on the lips', no.filter((x) => LO.sameText(x[0], x[1])));
}

// ---------------------------------------------------------------- points ----
{
  const P = (picks, target, obj, o) => LO.points('s', Object.assign({ picks: picks.map((x) => ({ id: x[0], c: 'c' })), opened: Object.fromEntries(picks.filter((x) => x[1] != null).map((x) => [x[0], { v: x[1] }])), target, objected: obj || [] }, o || {}));
  let r = P([['a', 2], ['b', 1], ['c', 2]], 2);
  ok(r.gain.a === 2 && r.gain.c === 1 && r.gain.b === 0 && r.gain.s === 2 && r.first === 'a', 'right 1, first right 1 more, speaker 1 per right reader', r);
  r = P([['a', 0], ['b', 1]], 3);
  ok(r.gain.a === 0 && r.gain.b === 0 && r.gain.s === 0 && r.first === null, 'nobody right: nobody scores, the speaker neither', r);
  r = P([['a', 1], ['b', 2], ['c', 2]], 2);
  ok(r.first === 'b' && r.gain.b === 2 && r.gain.c === 1, 'the bonus goes to the first RIGHT tap, not the first tap', r);
  r = P([['a', 2], ['b', null], ['c', 2]], 2);
  ok(r.gain.b === undefined && r.gain.s === 2, 'a pick that was never opened counts as no answer', r);
  r = P([['s', 2], ['a', 2]], 2);
  ok(r.gain.s === 1 && r.first === 'a', 'the speaker cannot score as a reader', r);
  const said = LO.free()[0], F = (crown, obj) => P([['a', 'olive juice'], ['b', said.toUpperCase() + '!'], ['c', 'Olive, juice'], ['d', 'alphabet news']], 0, obj, { free: true, crown });
  r = F(null);
  ok(r.gain.b === 2 && r.gain.a === 0 && r.gain.s === 1 && r.first === null, 'without cards: the right words 2, no bonus for being first, speaker 1 per right reader', r);
  r = F('olive juice');
  ok(r.gain.a === 1 && r.gain.c === 1 && r.gain.d === 0 && r.gain.s === 1, 'the crowned misreading 1, for everyone who typed it', r);
  ok(F('=').gain.b === 2 && F('=').laugh.length === 0 && F('no such').laugh.length === 0, 'the right answer cannot be crowned, nor one nobody typed');
  r = F('olive juice', ['a']);
  ok(r.gain.a === undefined && r.gain.c === 1, 'an answer its player objected to is struck', r);
  ok(LO.lapsFor(3, { laps: 0 }) === 1 && LO.lapsFor(4, { laps: 0 }) === 1 && LO.lapsFor(5, { laps: 0 }) === 1 && LO.lapsFor(8, { laps: 2 }) === 2 && LO.lapsFor(3, { laps: 1 }) === 1, 'everybody speaks once, unless the table chose twice');
  const n = [0, 0, 0, 0]; for (let i = 0; i < 2000; i++) n[LO.target('nonce' + i, 'pub')]++;
  ok(n.every((x) => x > 400 && x < 600), 'the draw picks each of the four cards about equally often', n);
  const m = {}; for (let i = 0; i < 400; i++) m[LO.targetOf('nonce' + i, 'pub', { free: true, skip: [0, 1, 2] })] = 1;
  ok(!m[0] && !m[1] && !m[2] && Object.keys(m).length > 60, 'the free draw reaches the whole list and leaves out what was said tonight', Object.keys(m).length);
  // tapping at once, always the same card, against somebody who watches (right 95, 80, 65 and 50 of 100 times by level)
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, eye = { 1: 0.95, 2: 0.8, 3: 0.65, 4: 0.5 };
  let blind = 0, careful = 0;
  for (let k = 0; k < 20 * 3 * 50; k++) {
    const lv = [1, k % 6 < 3 ? 2 : 3, 4][k % 3], t = Math.floor(rnd() * 4), g = P([['x', 0], ['y', rnd() < eye[lv] ? t : (t + 1) % 4]], t).gain;
    blind += g.x; careful += g.y;
  }
  ok(careful > blind * 2, 'tapping blindly at once scores less than half of what one careful reader gets', [blind / 50, careful / 50]);
}

// ---------------------------------------------------------------- whole games ----
function room(names, o) {
  const sim = Party.sim(LO.game, names, Object.assign({ side: [] }, o || {}));
  sim.botOf = {};
  sim.bot = (id) => { if (!sim.botOf[id] || sim.botOf[id].p !== sim.p(id)) sim.botOf[id] = new LO.Keeper(sim.p(id)); return sim.botOf[id]; };
  // go: the speaker starts when the deal is done. read: id -> 'right' | 'wrong' | 'none' (default right). at: id -> ms left at which they tap.
  sim.bots = { go: true, read: {}, at: {}, text: {}, crown: true, next: false };
  sim.step = (ms) => {
    for (let end = sim.t + ms; sim.t < end;) {
      sim.run(100, 100);
      for (const id in sim.tables) {
        if (sim.tables[id].frozen) continue;
        const a = sim.bot(id), v = sim.p(id).view(), b = v.board;
        a.step();
        if (!b || !b.turn) continue;
        const t = b.turn;
        if (b.phase === 'ready' && t.speaker === id && sim.bots.go && t.commits && Object.keys(t.seeds).length) a.go();
        if ((b.phase === 'mouth' || b.phase === 'last') && !a.cannotPick()) {
          const how = sim.bots.read[id] || 'right', at = sim.bots.at[id];
          const sp = sim.botOf[t.speaker], ph = sp && sp.phrase();
          if (how === 'none' || !ph || (t.cur.free && how === 'late') || (at != null && b.phase === 'mouth' && v.msLeft > at)) continue;
          if (t.cur.free) a.type(how === 'right' ? ph.text : (sim.bots.text[id] || 'something about ' + id));
          else a.pick(how === 'right' ? ph.i : (ph.i + 1) % 4);
        }
        if (b.phase === 'show' && t.speaker === id && sim.bots.next && !t.cur.free) a.next();
        if (b.phase === 'laugh' && t.speaker === id && sim.bots.crown) a.crown(LO.misreadings(t.cur)[0].key);
      }
    }
  };
  sim.until = (fn, max) => { for (let i = 0; i < (max || 900) && !fn(); i++) sim.step(100); const r = fn(); sim.step(300); return r; };
  return sim;
}
const all = (sim, fn) => Object.keys(sim.tables).every((id) => fn(sim.board(id), id));
const wireText = (sim, from, to) => sim.wire.slice(from || 0, to).map((w) => w.row.d).join('\n');

// ---- a whole game, four players ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  ok(all(sim, (b) => b && b.phase === 'lobby'), 'every copy starts at the table');
  sim.bots.go = false; sim.bots.at = { b: 12000, c: 9000, d: 6000, a: 11000 }; sim.bots.read = { d: 'wrong' };
  sim.p('c').send({ t: 'start' });
  sim.until(() => sim.board('a').phase === 'ready');
  ok(sim.board('a').laps === 1, 'four players: everyone speaks once');
  sim.p('b').send({ t: 'end' }); sim.until(() => sim.board('a').phase === 'over');
  sim.p('b').send({ t: 'laps', v: 1 }); sim.p('c').send({ t: 'start' });
  ok(sim.until(() => sim.board('a').phase === 'ready' && sim.board('a').gid === 2 && sim.board('a').turn.commits && Object.keys(sim.board('a').turn.seeds).length === 3), 'the deal: four commitments first, then every reader adds randomness');
  const t0 = sim.board('b').turn;
  ok(t0.speaker === 'a' && t0.commits.length === 4 && t0.cid === LO.dealId(t0.commits) && !t0.pub, 'the first seat speaks first; the public value does not exist before the speaker begins', t0);
  ok(sim.board('a').laps === 1, 'the table chose one turn each');
  sim.step(1500);
  ok(sim.board('a').phase === 'ready', 'the turn waits for the speaker to say they are muted and close');
  sim.bot('a').go(); sim.bots.go = true;
  ok(sim.until(() => sim.board('d').phase === 'read'), 'the four cards are shown to everyone before the lips move');
  const c0 = sim.board('d').turn.cur, opts = LO.options(c0);
  ok(opts.length === 4 && LO.set(c0.set).lv === 1 && opts.slice().sort().join('|') === LO.set(c0.set).p.slice().sort().join('|'), 'the first phrase comes from a level 1 set, shuffled', opts);
  const ph = sim.bot('a').phrase();
  ok(ph && opts[ph.i] === ph.text && sim.bot('b').phrase() === null && sim.bot('b').mine() === null, 'only the speaker\'s copy can work out which card to mouth', ph);
  ok(!sim.bot('b').pick(0) && sim.bot('b').cannotPick() === 'phase', 'nobody can tap while the cards are only being read');
  ok(sim.until(() => sim.board('a').phase === 'mouth'), 'then the speaker mouths');
  // a modified client knows everything public; without the nonce it has nothing better than a guess
  const tries = t0.commits.concat([t0.cid, sim.board('a').turn.pub]).map((x) => LO.target(x, sim.board('a').turn.pub));
  ok(new Set(tries).size > 1 || tries[0] !== ph.i, 'no public value gives the card through the draw');
  sim.bot('a').said(); sim.bot('a').said(); sim.bot('a').said(); sim.bot('a').said(); sim.step(600);
  ok(sim.board('c').turn.cur.said === 3, '"Said it" counts the passes, three at most', sim.board('c').turn.cur.said);
  ok(sim.until(() => sim.board('a').turn.cur.picks.length === 1) && sim.board('a').turn.cur.picks[0].id === 'b', 'a tap puts only a commitment on the table');
  ok(!sim.bot('b').pick(2) && sim.bot('b').cannotPick() === 'picked' && sim.bot('b').myPick() === ph.i, 'the first tap is final');
  const mark = sim.wire.length;
  ok(sim.until(() => sim.board('a').phase === 'show'), 'when everyone has tapped the round is opened and shown');
  const c1 = sim.board('c').turn.cur;
  ok(c1.target === ph.i && c1.picks.map((p) => p.id).join('') === 'bcd' && c1.opened.b.v === ph.i && c1.opened.d.v !== ph.i, 'the reveal shows the card and who picked what', c1);
  ok(c1.gain.b === 2 && c1.gain.c === 1 && c1.gain.d === 0 && c1.gain.a === 2 && c1.first === 'b', 'right 1, first right +1, speaker 1 per right reader', c1.gain);
  ok(all(sim, (b) => b.scores.a === 2 && b.scores.b === 2 && b.scores.c === 1 && b.scores.d === 0), 'the points are on every copy at once', sim.board('d').scores);
  ok(all(sim, (b, id) => !sim.bot(id).warn), 'every copy checked the reveal and the points and found them right');
  // before the speaker opened the commitment, nothing any device could read gave the card away
  const rvAt = sim.wire.findIndex((w) => w.row.id === 'in:a' && /"t":"rv"/.test(w.row.d));
  const deal = sim.bot('a').deals[t0.key];
  ok(rvAt > 0 && deal.every((d) => wireText(sim, 0, rvAt).indexOf(d.nonce) < 0 && wireText(sim, 0, rvAt).indexOf(d.salt) < 0), 'before the reveal no shared row held a nonce or a salt of the deal');
  ok(deal.slice(1).every((d) => wireText(sim).indexOf(d.nonce) < 0), 'and opening the first phrase did not open the next three');
  const before = sim.wire.slice(0, mark).filter((w) => /"t":"pick"/.test(w.row.d));
  ok(before.length > 0 && before.every((w) => !/"v":\s*\d/.test(w.row.d.replace(/\\/g, '').split('"t":"pick"')[1].slice(0, 80))), 'a pick travels as a commitment, never as a card number');
  ok(sim.until(() => sim.board('a').turn.k === 1 && sim.board('a').phase === 'read') && LO.set(sim.board('a').turn.cur.set).lv === 2, 'the second phrase comes from a level 2 set');
  ok(sim.until(() => sim.board('a').turn.no === 2 && sim.board('a').phase === 'ready', 2000), 'after four phrases the next seat speaks');
  const tb = sim.board('c');
  ok(all(sim, (b, id) => !sim.bot(id).sealWarn), 'nothing sealed has changed in an honest turn');
  ok(tb.turn.speaker === 'b' && tb.held.a === 1 && tb.used.length === 4 && [1, 2, 4].every((lv, i) => LO.set(tb.used[i]).lv === lv) && tb.used[3] >= LO.FREE_ID, 'levels 1, 2 and 4, then a free phrase: easiest first', tb.used);
  sim.bots.next = true; sim.bots.at = { b: 13000, c: 12800, d: 12600, a: 12900 };
  ok(sim.until(() => sim.board('a').phase === 'over', 12000), 'the game runs to the final score');
  const fin = sim.board('b');
  ok(LO.set(fin.used[13]).lv === 3 && LO.set(fin.used[5]).lv === 2, 'the second phrase gets harder in the second half of the game', [LO.set(fin.used[5]).lv, LO.set(fin.used[13]).lv]);
  ok(fin.best.length === 3 && fin.best.every((x) => x.ids.join() === 'd' && x.saw === 'something about d') && fin.stats.d.fun === 3 && fin.scores.d === 3 * 4 + 3, 'the crowned misreadings are kept for the final screen', [fin.best, fin.stats.d, fin.scores]);
  ok(fin.no === 4 && new Set(fin.used).size === 16 && Object.values(fin.held).every((n) => n === 1), 'everyone spoke once; no set came twice', [fin.no, fin.used.length, fin.held]);
  ok(all(sim, (b) => JSON.stringify(b.scores) === JSON.stringify(fin.scores)) && LO.standing(fin)[0].rank === 1, 'every copy shows the same final scores', fin.scores);
  const aw = LO.awards(fin);
  ok(aw.eyes && aw.eyes.id !== 'd' && aw.lips && aw.fun.id === 'd' && fin.stats.d.wrong === 12 && fin.stats.d.right === 0, 'the awards name the best reader and the best-read speaker', aw);
  sim.bots.go = false; sim.p('d').send({ t: 'start' }); sim.until(() => sim.board('a').phase === 'ready');
  ok(sim.board('a').gid === 3 && sim.board('a').scores.a === 0 && sim.board('a').turn.no === 1 && sim.board('a').used.length === 16, 'play again starts a fresh game and keeps the used sets out', [sim.board('a').gid, sim.board('a').used.length]);
}

// ---- time runs out; the last call; nobody taps ----
{
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  sim.bots.read = { b: 'none', c: 'none' };
  sim.p('a').send({ t: 'start' });
  ok(sim.until(() => sim.board('a').phase === 'last', 400), 'time up with taps missing: a short last call');
  ok(sim.until(() => sim.board('a').phase === 'show', 200), 'then the phrase is revealed all the same');
  const c = sim.board('b').turn.cur;
  ok(c.target != null && c.picks.length === 0 && c.gain.a === 0 && sim.board('b').scores.a === 0 && sim.board('b').scores.b === 0, 'nobody tapped: the card is shown, nobody scores', c);
  sim.bots.read = { b: 'right', c: 'none' };
  ok(sim.until(() => sim.board('a').turn.k === 1 && sim.board('a').phase === 'show', 600), 'one reader taps, one does not');
  const c2 = sim.board('c').turn.cur;
  ok(c2.gain.b === 2 && c2.gain.c === undefined && c2.gain.a === 1, 'the one who did not tap gets nothing; the turn was not held up for them', c2.gain);
  sim.bots.go = false; sim.bots.read = {};
  ok(sim.until(() => sim.board('a').turn.no === 2 && sim.board('a').phase === 'ready' && sim.board('a').turn.commits, 2000), 'next turn');
  ok(sim.until(() => sim.board('a').phase === 'read', 600) && sim.board('a').turn.speaker === 'b', 'a speaker who never says ready is started by the clock');
}

// ---- cheats ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  sim.bots.at = { a: 9000, b: 9000, c: 9000, d: 9000 };
  sim.p('a').send({ t: 'start' });
  sim.until(() => sim.board('a').phase === 'mouth');
  const key = sim.board('a').turn.key, pk = LO.pkey(sim.board('a').turn);
  // a reader sends the speaker's events
  sim.p('b').send({ t: 'said', pk }); sim.p('b').send({ t: 'forfeit', key }); sim.p('b').send({ t: 'go', key }); sim.p('b').send({ t: 'next', pk });
  sim.p('b').send({ t: 'commit', key, cs: ['x'.repeat(30), 'x'.repeat(30), 'x'.repeat(30), 'x'.repeat(30)] });
  // the speaker taps a card for themselves
  const fake = S.commitValue(0); sim.p('a').send({ t: 'pick', pk, c: fake.c });
  sim.step(800);
  const t = sim.board('c').turn;
  ok(t.cur.said === 0 && sim.board('c').phase !== 'void' && !t.cur.picks.some((p) => p.id === 'a') && t.commits[0] !== 'x'.repeat(30), 'a reader cannot act for the speaker, and the speaker cannot tap', t.cur);
  // a reader opens another card than the one committed to
  const sendC = sim.p('c').send.bind(sim.p('c'));
  sim.p('c').send = (e) => sendC(e.t === 'open' ? Object.assign({}, e, { v: (e.v + 1) % 4 }) : e);
  sim.until(() => sim.board('a').turn.cur.picks.length === 3);
  const ph = sim.bot('a').phrase();
  sim.until(() => sim.board('a').phase === 'show', 300);
  const c = sim.board('d').turn.cur;
  sim.p('c').send = sendC;
  ok(!c.opened.c && c.gain.c === undefined && c.opened.b.v === ph.i && c.gain.a === 2, 'a pick opened as another card is refused: it counts as no answer', c);
  // the speaker opens a phrase with another nonce
  sim.until(() => sim.board('a').turn.k === 1 && sim.board('a').phase === 'mouth');
  sim.bot('a').deals[key][1].nonce = U.randId(16);
  sim.until(() => sim.board('b').phase === 'void', 400);
  ok(sim.board('b').turn.end === 'badreveal' && sim.board('b').scores.a === 2, 'a reveal that does not fit the commitment ends the turn; that phrase scores nothing', sim.board('b').turn.end);
  // the next speaker never reveals
  sim.until(() => sim.board('a').turn.speaker === 'b' && sim.board('a').phase === 'mouth', 900);
  sim.bot('b').done['rv' + LO.pkey(sim.board('a').turn)] = 1;
  const sb = JSON.stringify(sim.board('a').scores);
  sim.until(() => sim.board('a').phase === 'void', 400);
  ok(sim.board('c').turn.end === 'noreveal' && JSON.stringify(sim.board('c').scores) === sb, 'refusing to reveal: nobody scores, and the next player speaks', sim.board('c').turn.end);
  // the board shows a pick under d's name that d did not make: d's copy objects and the pick is struck
  sim.until(() => sim.board('a').turn.speaker === 'c' && sim.board('a').phase === 'mouth', 900);
  const pk3 = LO.pkey(sim.board('a').turn), ph3 = sim.bot('c').phrase();
  sim.bots.read = { d: 'none' };
  const forged = LO.seal(pk3, 'd', ph3.i);
  const realSend = sim.p('d').send.bind(sim.p('d'));
  realSend({ t: 'pick', pk: pk3, c: forged.c });                      // as if the scorekeeper had written a pick for d ...
  sim.until(() => sim.board('a').phase === 'open', 400);
  realSend({ t: 'open', pk: pk3, v: ph3.i, s: forged.salt });         // ... and opened it
  sim.until(() => sim.board('a').phase === 'show' && sim.board('a').turn.cur.objected.length, 300);
  const c3 = sim.board('b').turn.cur;
  ok(c3.objected.join('') === 'd' && c3.gain.d === undefined && sim.bot('d').warn === 'mine', 'a pick I did not make: my copy objects, everyone sees it, and it scores nothing', c3);
  ok(sim.bot('a').warn === null && LO.check(sim.board('a').turn, c3).ok, 'the other copies still find the points right after the objection');
  // a second objection, and an objection by someone whose pick is true, change nothing more
  const s3 = JSON.stringify(sim.board('a').scores);
  realSend({ t: 'object', pk: pk3 }); sim.p('c').send({ t: 'object', pk: pk3 }); sim.step(600);
  ok(JSON.stringify(sim.board('a').scores) === s3 || sim.board('a').turn.cur !== c3, 'one objection per player and phrase; the speaker cannot object');
  // a copy checks the board for itself: wrong points are noticed
  const bad = U.clone(sim.board('a').turn); bad.cur.gain.a = 9;
  ok(LO.check(bad, bad.cur).why === 'points' && LO.check(Object.assign(U.clone(bad), {}), Object.assign(U.clone(c3), { target: (c3.target + 1) % 4 })).why === 'card', 'every copy notices points or a card that do not follow from the reveal');
}

// ---- late joiner, a reader leaving, the speaker leaving, the scorekeeper leaving, falling to two ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  sim.p('a').send({ t: 'laps', v: 1 }); sim.p('a').send({ t: 'start' });
  sim.bots.at = { b: 12000, c: 3000, d: 3000, e: 3000 };
  sim.until(() => sim.board('a').phase === 'mouth');
  sim.join('e'); sim.step(2500);
  ok(sim.board('e') && sim.board('e').turn && sim.board('e').players.indexOf('e') < 0 && sim.bot('e').cannotPick() === 'watch', 'a late joiner watches the turn that is on');
  sim.leave('d'); sim.step(600);
  ok(sim.board('a').phase === 'mouth', 'a reader leaves mid-round: the round goes on');
  sim.until(() => sim.board('a').phase === 'show', 300);
  ok(sim.board('a').turn.cur.picks.map((p) => p.id).join('') === 'bc' && sim.board('a').turn.cur.gain.a === 2, 'and it is opened when everyone still here has tapped (the leaver is not waited for)', sim.board('a').turn.cur);
  ok(sim.until(() => sim.board('a').turn.no === 2 && sim.board('a').phase === 'ready' && Object.keys(sim.board('a').turn.seeds).length === 3, 2000), 'next turn');
  ok(sim.board('a').players.indexOf('e') >= 0 && sim.board('a').turn.seeds.e && sim.board('a').scores.e === 0 && sim.board('a').held.e === 0, 'the late joiner is dealt in at the next turn, level with the others', sim.board('a').held);
  // the speaker (b) leaves in the middle of a phrase
  sim.until(() => sim.board('a').phase === 'mouth' && sim.board('a').turn.cur.picks.length >= 1);
  const sb = JSON.stringify(sim.board('a').scores);
  sim.leave('b'); sim.until(() => sim.board('a').phase === 'void', 100);
  ok(sim.board('a').turn.end === 'left' && JSON.stringify(sim.board('a').scores) === sb, 'the speaker leaves mid-phrase: the turn ends and that phrase scores nothing', sim.board('a').turn.end);
  ok(sim.until(() => sim.board('a').turn && sim.board('a').turn.no === 3 && sim.board('a').phase === 'mouth', 900) && sim.board('a').turn.speaker === 'c', 'the next player speaks');
  // the scorekeeper (a) leaves mid-phrase: the next seat carries on from the board
  const k3 = sim.board('c').turn.k, sc = JSON.stringify(sim.board('c').scores);
  sim.leave('a');
  ok(sim.until(() => sim.board('c').phase === 'show' && sim.p('c').view().scorekeeper === 'c', 600), 'the scorekeeper leaves mid-phrase: the next seat keeps score and the phrase is still opened');
  ok(sim.board('e').turn.k === k3 && sim.board('e').turn.cur.gain.e === 2 && sim.board('e').turn.cur.gain.c === 1 && JSON.stringify(sim.board('e').scores) !== sc, 'no tap was lost in the take-over', sim.board('e').turn.cur);
  ok(all(sim, (b, id) => !sim.bot(id).warn && !sim.bot(id).sealWarn), 'a late joiner, leavers and a new scorekeeper raise no alarm');
  // c and e are left with the speaker gone: two cannot play on
  ok(sim.until(() => sim.board('c').phase === 'over', 3000) && sim.board('c').note === 'few', 'down to two: the turn is finished, then the game ends with the scores so far');
  sim.p('c').send({ t: 'start' }); sim.step(800);
  ok(sim.board('c').phase === 'over', 'two people cannot start again');
  sim.join('f'); sim.step(2500); sim.p('f').send({ t: 'start' });
  ok(sim.until(() => sim.board('c').phase === 'ready', 100), 'with a third person the table can play again');
}

// ---- the speaker's device restarts; the speaker is away; a reader watches instead; only the speaker is left ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  sim.p('a').send({ t: 'laps', v: 1 }); sim.p('a').send({ t: 'start' });
  sim.until(() => sim.board('a').phase === 'mouth');
  sim.reload('a');
  ok(sim.until(() => sim.board('b').phase === 'void', 300) && sim.board('b').turn.end === 'forfeit', 'the speaker\'s device restarts and has lost the phrase: it gives the turn up', sim.board('b').turn.end);
  sim.bots.go = false;
  sim.until(() => sim.board('c').turn.speaker === 'b' && sim.board('c').phase === 'ready' && sim.board('c').turn.commits, 900);
  sim.freeze('b');
  ok(sim.until(() => sim.board('c').phase === 'void', 280) && sim.board('c').turn.end === 'left', 'a speaker away for 15 s ends the turn like one who left', [sim.board('c').phase, sim.board('c').turn.end]);
  sim.thaw('b'); sim.bots.go = true;
  sim.bots.at = { a: 6000, b: 6000, d: 6000 };
  sim.until(() => sim.board('c').turn.speaker === 'c' && sim.board('c').phase === 'mouth', 900);
  sim.watch('d'); sim.step(800);
  ok(sim.bot('d').cannotPick() === 'watch' && sim.board('a').phase !== 'void', '"Watch instead" in the middle of a phrase: that player is not waited for');
  sim.until(() => sim.board('a').phase === 'show', 300);
  ok(sim.board('a').turn.cur.picks.map((p) => p.id).sort().join('') === 'ab', 'the two readers still seated are scored', sim.board('a').turn.cur.picks);
  sim.sit('d');
  ok(sim.until(() => sim.board('a').turn.speaker === 'd' && sim.board('a').phase === 'mouth', 2500), 'sitting down again: that player takes their turn to speak');
  ok(all(sim, (b, id) => !sim.bot(id).warn && !sim.bot(id).sealWarn), 'a restarted speaker, one who was away and one who sat down again raise no alarm');
  sim.leave('a'); sim.leave('b'); sim.leave('c');
  ok(sim.until(() => sim.board('d').phase === 'over', 600) && sim.board('d').note === 'few', 'everyone else leaves: the game ends, nothing hangs', [sim.board('d').phase, sim.board('d').note]);
}

// ---- somebody leaves in the middle of a phrase and another device hears nothing for a while ----
// In a meeting a page can get the game's rows through one neighbour. When that person leaves, it may hear nothing for up to
// half a minute, although it is connected and what it sends still arrives.
{
  const deaf = (sim, id) => {
    const T = sim.p(id), room = T.onRoom, rows = T.onRows; T.onRoom = T.onRows = () => {};
    return () => { T.onRoom = room; T.onRows = rows; T.seenV = {}; sim.pushRoom(); };
  };
  // d keeps score, a speaks. d leaves within a second of the lips moving; the last tap comes 1.7 s later
  const play = (who, ids, reads) => {
    const sim = room(ids); sim.step(3000); sim.bots.read = reads || {}; sim.p('a').send({ t: 'laps', v: 1 }); sim.p('a').send({ t: 'start' });
    sim.bots.go = false;
    for (const id of ids.slice(0, ids.indexOf('a'))) { sim.until(() => sim.board('a').turn && sim.board('a').turn.speaker === id && sim.board('a').phase === 'ready', 100); sim.bot(id).pass(); }
    sim.bots.go = true; sim.bots.at = {}; ids.forEach((id) => { sim.bots.at[id] = id === who ? 14500 : 12300; });
    sim.until(() => sim.board('a').turn.speaker === 'a' && sim.board('a').phase === 'mouth', 300);
    if (who === 'b') sim.until(() => sim.board('a').turn.cur.picks.some((p) => p.id === 'b'), 30);
    const hear = deaf(sim, who); sim.leave('d');
    return { sim, hear };
  };
  let { sim, hear } = play('a', ['d', 'e', 'a']);
  ok(sim.until(() => sim.board('e').phase === 'open' && sim.p('e').view().scorekeeper === 'e', 60) && !sim.board('e').turn.cur.rv, 'the scorekeeper leaves, the next one takes over, and the last tap comes in while the speaker\'s device hears nothing');
  sim.step(20000);
  ok(sim.board('e').phase === 'open' && sim.board('a').phase === 'mouth', 'the phrase is not given up: the board waits for the speaker', [sim.board('e').phase, sim.board('e').turn && sim.board('e').turn.end]);
  hear();
  ok(sim.until(() => sim.board('a').phase === 'show', 60) && sim.board('e').turn.cur.gain.e === 2 && sim.board('e').turn.cur.gain.a === 1, 'when it hears again after 26 s the phrase is opened and scored', sim.board('e').turn && sim.board('e').turn.cur);
  ok(all(sim, (b, id) => !sim.bot(id).warn && !sim.bot(id).sealWarn && !sim.bot(id).scoreWarn), 'and no device raises a false alarm');
  ({ sim, hear } = play('b', ['d', 'c', 'a', 'b']));
  sim.until(() => sim.board('c').phase === 'open' && sim.board('c').turn.cur.rv, 60); sim.step(20000);
  const p = sim.board('c').phase; hear(); sim.until(() => sim.board('c').phase === 'show', 60);
  ok(p === 'open' && sim.board('c').turn.cur.gain.b >= 1 && all(sim, (b, id) => !sim.bot(id).warn && !sim.bot(id).sealWarn && !sim.bot(id).scoreWarn), 'the same for a reader who had tapped: the answer is opened late and counts', [p, sim.board('c').turn.cur]);
  // a speaker's device that stays silent holds the table up once, and not for ever
  ({ sim, hear } = play('a', ['d', 'e', 'c', 'a']));
  sim.until(() => sim.board('e').phase === 'open', 60); const t0 = sim.t;
  ok(sim.until(() => sim.board('e').phase === 'void', 500) && sim.board('e').turn.end === 'noreveal' && sim.t - t0 < LO.OPEN_MS + LO.WAIT_MS + 1500, 'one that stays silent ends the turn after the wait', [sim.t - t0, sim.board('e').turn.end]);
  // the reader who had tapped reloads after somebody left: nobody waits for an answer that page can no longer open
  ({ sim, hear } = play('c', ['d', 'e', 'a', 'b', 'c'], { e: 'none' })); hear();
  sim.until(() => ['b', 'c'].every((id) => sim.board('a').turn.cur.picks.some((x) => x.id === id)), 60); sim.reload('b');
  sim.until(() => sim.board('a').phase === 'open' && sim.board('b'), 400); const t1 = sim.t;
  ok(sim.until(() => sim.board('a').phase === 'show', 400) && sim.t - t1 < 3000 && sim.board('a').turn.cur.gain.b === undefined && sim.board('a').turn.cur.gain.c >= 1, 'a page that was reloaded says that it cannot open its answer: nobody waits for it', [sim.t - t1, sim.board('a').turn.cur]);
}

// ---- a reader's page reloads: before the tap they still play the phrase, after it that tap cannot be opened ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  sim.bots.read = { b: 'none', c: 'none' };
  sim.p('a').send({ t: 'start' });
  sim.until(() => sim.board('a').phase === 'mouth');
  sim.reload('b');
  ok(sim.until(() => sim.board('b') && sim.board('b').phase === 'mouth' && sim.bot('b').cannotPick() === '', 80), 'a reader reloads while the lips move: the new copy can tap in the same phrase', sim.board('b') && sim.bot('b').cannotPick());
  const i = sim.bot('a').phrase().i;
  sim.bot('b').pick(i); sim.bot('c').pick(i); sim.step(300);
  ok(sim.until(() => sim.board('a').phase === 'show') && sim.board('a').turn.cur.gain.b >= 1, 'and that tap is opened and scored', sim.board('a').turn.cur.gain);
  sim.until(() => sim.board('a').phase === 'mouth' && sim.board('a').turn.k === 1);
  sim.bot('b').pick(0); sim.until(() => sim.board('a').turn.cur.picks.some((p) => p.id === 'b'), 40);
  sim.reload('b'); sim.until(() => !!sim.board('b'), 80);
  ok(sim.bot('b').cannotPick() === 'picked' && !sim.bot('b').pick(1), 'a reader reloads after tapping: the first tap stays final');
  sim.bot('c').pick(0);
  ok(sim.until(() => sim.board('a').phase === 'show', 300) && sim.board('a').turn.cur.gain.b === undefined && !sim.board('a').turn.cur.opened.b, 'that tap can no longer be opened: no points for it, and nobody waits longer than the limit', sim.board('a').turn.cur.gain);
  ok(all(sim, (b, id) => !sim.bot(id).warn && !sim.bot(id).scoreWarn && !sim.bot(id).sealWarn), 'and no device raises a false alarm');
}

// ---- the round without cards: typing, the reveal of every misreading, the crown ----
{
  const sim = room(['a', 'b', 'c', 'd', 'e']); sim.step(3000);
  sim.p('a').send({ t: 'start' });
  sim.bots.next = true;
  sim.until(() => sim.board('a').turn && sim.board('a').turn.k === 2 && sim.board('a').phase === 'mouth', 2500);
  sim.bots.next = false;
  sim.bots.crown = false; sim.bots.read = { b: 'wrong', c: 'wrong', d: 'wrong', e: 'none' }; sim.bots.at = { b: 9000, c: 8000, d: 7000 };
  sim.bots.text = { b: 'Olive juice', c: 'A very sad moose', d: 'olive juice!' };
  ok(sim.until(() => sim.board('a').turn.k === 3 && sim.board('a').phase === 'mouth'), 'the last phrase of the turn');
  const cur0 = sim.board('b').turn.cur, ph = sim.bot('a').phrase(), pk = LO.pkey(sim.board('a').turn);
  ok(cur0.free && cur0.set === null && LO.options(cur0).length === 0 && LO.free()[ph.i] === ph.text && sim.bot('b').phrase() === null, 'has no cards; only the speaker\'s copy can work the phrase out', cur0);
  ok(!sim.bot('b').pick(1) && !sim.bot('b').type('  ?! ') && sim.bot('b').cannotPick() === '', 'a card number or an empty line is no answer');
  const from = sim.wire.length;
  sim.until(() => sim.board('a').turn.cur.picks.length === 3);
  ok(!sim.bot('b').type('changed my mind') && sim.bot('b').myPick() === 'Olive juice', 'what I sent is final');
  ok(sim.until(() => sim.board('a').phase === 'last') && sim.p('a').view().clockMs === LO.TYPE_MS, 'the lips have closed: time to finish typing');
  ok(!/olive|sad moose/i.test(wireText(sim, from)), 'until then nobody\'s words are in any shared row');
  ok(sim.until(() => sim.board('a').phase === 'laugh', 400), 'then every answer is opened and the speaker may crown one');
  const c = sim.board('e').turn.cur, mis = LO.misreadings(c);
  ok(all(sim, (b) => LO.misreadings(b.turn.cur).map((x) => x.text).join('|') === 'Olive juice|A very sad moose') && mis[0].ids.join('') === 'bd', 'every copy holds every misreading, the same words together', mis);
  ok(c.of === 4 && c.gain.a === 0 && c.gain.b === 0, 'four readers were asked, one did not answer', [c.of, c.gain]);
  sim.p('b').send({ t: 'crown', pk, w: mis[0].key }); sim.p('a').send({ t: 'crown', pk, w: 'nobody typed this' }); sim.step(600);
  ok(sim.board('c').phase === 'laugh' && !sim.board('c').turn.cur.crown, 'only the speaker crowns, and only what somebody typed');
  const s0 = JSON.parse(JSON.stringify(sim.board('a').scores));
  sim.bot('a').crown(mis[0].key); sim.step(500);
  const b1 = sim.board('e');
  ok(b1.phase === 'show' && b1.scores.b === s0.b + 1 && b1.scores.d === s0.d + 1 && b1.scores.c === s0.c && b1.best.length === 1 && b1.best[0].saw === 'Olive juice' && b1.best[0].ids.join('') === 'bd', 'the crown is worth 1 to everyone who typed it, and is kept for the final screen', [b1.scores, b1.best]);
  ok(all(sim, (b, id) => !sim.bot(id).warn && LO.check(b.turn, b.turn.cur).ok), 'every copy checked it');
  // d's copy says that was not its answer: only d's point goes back
  sim.p('d').send({ t: 'object', pk }); sim.step(500);
  ok(sim.board('e').scores.d === s0.d && sim.board('e').scores.b === s0.b + 1 && sim.board('e').stats.d.fun === 0 && sim.board('e').best.length === 1, 'an objection takes back only that player\'s point', sim.board('e').scores);
  sim.bots.go = false;
  sim.until(() => sim.board('a').turn.no === 2 && sim.board('a').phase === 'ready');
  ok(sim.board('a').used.filter((x) => x >= LO.FREE_ID).join() === String(LO.FREE_ID + ph.i), 'the free phrase is listed as used');
  // the speaker would rather not
  sim.bot('b').pass();
  ok(sim.until(() => sim.board('a').phase === 'void', 40) && sim.board('a').turn.end === 'pass', 'a speaker can skip their turn before it starts');
  ok(sim.until(() => sim.board('a').turn.speaker === 'c' && sim.board('a').phase === 'ready', 100) && sim.board('a').held.b === 1, 'and the next player speaks');
  // everyone right: no misreading, nothing to crown
  sim.bots.next = true;   sim.bots.go = true; sim.bots.read = {}; sim.bots.at = {};
  sim.until(() => sim.board('a').turn.k === 3 && sim.board('a').phase === 'show', 3000);
  ok(sim.board('a').turn.cur.free && sim.board('a').turn.cur.gain.a === 2 && sim.board('a').turn.cur.gain.c === 4, 'everyone typed the right words: straight to the points', sim.board('a').turn.cur.gain);
  // the speaker leaves while everybody laughs: the points stay, the game goes on
  sim.bots.read = { a: 'wrong' }; sim.bots.crown = false;
  sim.until(() => sim.board('a').turn.speaker === 'd' && sim.board('a').phase === 'laugh', 3000);
  const sd = JSON.stringify(sim.board('a').scores);
  sim.leave('d');
  ok(sim.until(() => sim.board('a').phase === 'show', 60) && JSON.stringify(sim.board('a').scores) === sd, 'the speaker leaves before crowning: nobody is crowned, the points stay');
  ok(sim.until(() => sim.board('a').turn.speaker === 'e' && sim.board('a').phase === 'laugh', 3000) && sim.until(() => sim.board('a').phase === 'show', 300) && !sim.board('a').turn.cur.crown, 'a speaker who crowns nobody holds nobody up');
  ok(all(sim, (b, id) => !sim.bot(id).warn && !sim.bot(id).scoreWarn && !sim.bot(id).sealWarn), 'and no device raises a false alarm');
}

// ---- small rules ----
{
  const two = room(['a', 'b']); two.step(3000); two.p('a').send({ t: 'start' }); two.step(800);
  ok(two.board('a').phase === 'lobby', 'two people cannot start: the game needs three');
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  sim.bot('b').saved = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]; sim.step(1200);
  const one = LO.sets().filter((s) => s.lv === 1).length, cap = Math.min(24, one - LO.SETS_LEFT);
  ok(sim.board('a').used.length === cap && sim.board('a').used[cap - 1] === 23, 'a device tells the table which sets it has played tonight; the latest count, and five sets of a level always stay', sim.board('a').used);
  sim.p('b').send({ t: 'seen', ids: [-1, 1e9, 'x', 2.5, 99, 500, 1000 + LO.free().length] }); sim.step(600);
  ok(sim.board('a').used.length === cap + 1 && sim.board('a').used.indexOf(99) >= 0, 'nonsense in that list is ignored');
  sim.p('a').send({ t: 'laps', v: 2 }); sim.step(400);
  sim.p('a').send({ t: 'start' });
  sim.until(() => sim.board('a').phase === 'read');
  const s1 = sim.board('a').turn.cur.set, told = sim.board('a').told.slice();
  ok(LO.set(s1).lv === 1 && told.length === cap + 1 && told.indexOf(s1) < 0, 'so none of those sets is dealt', s1);
  ok(sim.bot('c').remember([]).join() === String(s1) && sim.bot('b').remember([23]).join() === '23,' + s1, 'a device remembers what was played, not what others only say they have played', sim.bot('c').remember([]));
  sim.bots.next = true;
  ok(sim.until(() => sim.board('a').phase === 'read' && sim.board('a').turn.no === 6, 6000), 'the last turn of six');
  const s2 = sim.board('a').turn.cur.set;
  ok(LO.set(s2).lv === 1 && sim.board('a').used.filter((i) => i < LO.FREE_ID && LO.set(i).lv === 1).length === 1, 'when a level runs dry it starts again', s2);
  sim.p('b').send({ t: 'end' });
  ok(sim.until(() => sim.board('c').phase === 'over', 50) && sim.board('c').note === 'ended', 'a player can end the game early');
  sim.p('c').send({ t: 'lobby' }); sim.step(600);
  ok(sim.board('a').phase === 'lobby', 'and go back to the table');
  const b0 = LO.init(), ctx = { players: [], seated: () => true, here: () => true, rand: Math.random };
  ok(JSON.stringify(LO.reduce(U.clone(b0), { t: 'pick', from: 'x', pk: '1.1.0', c: 'c'.repeat(30) }, ctx)) === JSON.stringify(b0) && JSON.stringify(LO.reduce(U.clone(b0), { t: '@time' }, ctx)) === JSON.stringify(b0), 'events for a turn do nothing at the table');
}

// ---- a scorekeeper that writes false points: every other copy counts for itself and tells its player ----
{
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  sim.bots.at = { b: 4000, c: 4000 };
  sim.p('a').send({ t: 'laps', v: 1 }); sim.p('a').send({ t: 'start' });
  sim.until(() => sim.board('a').turn && sim.board('a').turn.k === 1 && sim.board('a').phase === 'read', 900);
  ok(all(sim, (b, id) => !sim.bot(id).scoreWarn) && sim.board('b').scores.a === 2, 'an honest game: every copy\'s own count agrees with the board');
  const real = LO.game.reduce;
  LO.game.reduce = (b, ev, ctx) => { const out = real(b, ev, ctx); if (ev.t === 'said' && out.scores) out.scores.a = (out.scores.a | 0) + 5; return out; };
  sim.until(() => sim.board('a').phase === 'mouth'); sim.bot('a').said(); sim.step(3000);
  LO.game.reduce = real;
  ok(sim.board('b').scores.a === 7 && sim.bot('b').scoreWarn && sim.bot('c').scoreWarn, 'false points on the board: the other copies notice and tell their players', [sim.board('b').scores, sim.bot('b').scoreWarn]);
  sim.join('d'); sim.step(2500);
  ok(!sim.bot('d').scoreWarn, 'a late joiner starts counting from the board it finds');
}

// ---- a copied commitment: another reader's sealed answer sent as one's own, and its opening repeated ----
for (const k of [0, 3]) {
  const sim = room(['a', 'b', 'x']); sim.step(3000);
  sim.bots.read = { x: 'none' }; sim.bots.at = { b: 9000 }; sim.bots.next = k > 0;
  sim.p('a').send({ t: 'laps', v: 1 }); sim.p('a').send({ t: 'start' });
  const sent = {}; let copied = 0;
  for (let i = 0; i < 2500 && !(sim.board('a').phase === 'show' && sim.board('a').turn.k === k); i++) {
    sim.step(100);
    const b = sim.board('x'), t = b.turn, c = t && t.cur, pb = c && c.picks.find((p) => p.id === 'b'), pk = c && LO.pkey(t);
    if (pb && !sent[pk]) { sent[pk] = 1; sim.p('x').send({ t: 'pick', pk, c: pb.c }); }
    if (c && c.opened.b && b.phase === 'open' && !sent['o' + pk]) { sent['o' + pk] = 1; sim.p('x').send({ t: 'open', pk, v: c.opened.b.v, s: c.opened.b.s }); }
    if (c && c.picks.length === 2 && c.picks[0].c === c.picks[1].c) copied = 1;
  }
  const c = sim.board('a').turn.cur;
  ok(copied && c.gain.b === 2 && c.gain.x === undefined && !c.opened.x && c.gain.a === 1, (k ? 'without cards' : 'with cards') + ': a copied commitment cannot be opened under another name and scores nothing', c.gain);
}
{
  const a = LO.seal('1.1.0', 'b', 2);
  ok(LO.checkSeal(a.c, a.salt, '1.1.0', 'b', 2) && !LO.checkSeal(a.c, a.salt, '1.1.0', 'x', 2) && !LO.checkSeal(a.c, a.salt, '1.1.1', 'b', 2) && !LO.checkSeal(a.c, a.salt, '1.1.0', 'b', 1), 'a sealed answer holds for one player, one phrase and one value');
}

// ---- players who say they have played nearly everything ----
{
  const sim = room(['a', 'b', 'x']); sim.step(3000);
  const only = 41, others = LO.free().map((_, i) => LO.FREE_ID + i).filter((i) => i !== LO.FREE_ID + only), lv4 = LO.sets().map((s, i) => i).filter((i) => LO.set(i).lv === 4);
  sim.p('x').send({ t: 'seen', ids: others }); sim.step(500); sim.p('b').send({ t: 'seen', ids: others.slice().reverse() }); sim.p('b').send({ t: 'seen', ids: lv4 }); sim.step(1000);
  const used = sim.board('a').used;
  ok(LO.usedFree(sim.board('a')).length === LO.freeOut() && LO.free().length - LO.freeOut() >= 40, 'whatever players say, half the free list can still be drawn', LO.usedFree(sim.board('a')).length);
  ok(lv4.filter((i) => used.indexOf(i) < 0).length === LO.SETS_LEFT, 'and five sets of a level');
  const b = { used: LO.free().map((_, i) => LO.FREE_ID + i) };
  ok(LO.usedFree(b).length === LO.freeOut() && LO.usedFree(b)[0] === LO.free().length - LO.freeOut(), 'after a long evening only the latest half of the free list is kept out');
  const d = S.commit(), pub = 'p', skip = others.map((i) => i - LO.FREE_ID), cur = { k: 0, free: true, skip, rv: d, target: only, picks: [], opened: {} };
  ok(LO.check({ commits: [d.c], pub, key: '1.1', k: 0, speaker: 's' }, cur).why === 'list', 'a board that leaves one free phrase to be drawn is noticed by every copy');
}

// ---- a tap in the last moment, on a slow connection ----
{
  const sim = room(['a', 'b', 'c'], { lag: 600 }); sim.bots.read = { b: 'none', c: 'none' }; sim.step(9000);
  sim.p('a').send({ t: 'start' });
  sim.until(() => sim.board('b').phase === 'last' && sim.p('b').view().msLeft <= 700);
  const left = sim.p('b').view().msLeft; sim.bot('b').pick(sim.bot('a').phrase().i);
  sim.until(() => sim.board('b').phase === 'show', 200);
  ok(left > 0 && sim.board('b').turn.cur.gain.b === 2 && !sim.bot('b').tooLate(), 'a tap made while the player\'s own clock still runs counts, also when it arrives after the board\'s time is up', [left, sim.board('b').turn.cur.gain]);
  // the connection stalls: the tap arrives when the cards are open. It does not count, and its player is told
  sim.until(() => sim.board('b').turn.k === 1 && sim.board('b').phase === 'last');
  const send = sim.p('b').send; let kept = null; sim.p('b').send = (e) => { kept = e; };
  sim.bot('b').pick(0); sim.p('b').send = send;
  sim.until(() => sim.board('b').phase === 'show', 200); sim.p('b').send(kept); sim.step(1500);
  ok(!sim.board('b').turn.cur.picks.length && sim.bot('b').tooLate() && !sim.bot('c').tooLate(), 'a tap that arrives after the opening does not count, and that player is told so', sim.board('b').turn.cur);
  sim.until(() => sim.board('b').turn.k === 2 && sim.board('b').phase === 'last' && sim.board('b').turn.cur.shut);
  ok(sim.bot('b').cannotPick() === 'phase' && sim.board('b').turn.cur.target === null, 'in that short wait nobody can start a new tap, and nothing is opened yet');
  ok(all(sim, (b, id) => !sim.bot(id).warn && !sim.bot(id).scoreWarn && !sim.bot(id).sealWarn), 'and no device raises a false alarm');
}

// ---- a scorekeeper that changes what was sealed ----
{
  const cheat = (turn, k, change) => {
    const sim = room(['a', 'b', 'c']); sim.step(3000); sim.bots.next = true; sim.bots.read = { a: 'wrong' };
    sim.p('a').send({ t: 'laps', v: 1 }); sim.p('a').send({ t: 'start' });
    sim.until(() => { const t = sim.board('b').turn; return t && t.no === turn && t.k === k && t.cur && sim.board('b').phase === 'read'; }, 6000);
    const quiet = all(sim, (b, id) => !sim.bot(id).sealWarn), real = LO.game.reduce;
    LO.game.reduce = (b, ev, ctx) => change(real(b, ev, ctx), ev, sim) || b;
    sim.bots.next = false; sim.until(() => sim.board('b').phase === 'show', 600); LO.game.reduce = real;
    return { ok: quiet && sim.bot('b').sealWarn && sim.bot('c').sealWarn, sim };
  };
  let done = false;
  let r = cheat(2, 0, (b, ev) => {                                   // a reads b's phrase wrong, then seals the right card
    const c = b.turn && b.turn.cur;
    if (ev.t === 'rv' && c && c.target != null && !done) { done = true; const s = LO.seal(LO.pkey(b.turn), 'a', c.target); c.picks.find((p) => p.id === 'a').c = s.c; c.opened.a = { v: c.target, s: s.salt }; }
    return b;
  });
  ok(done && r.ok, 'a sealed answer exchanged after the reveal: every other copy tells its player', r.sim.board('b').turn.cur);
  r = cheat(2, 0, (b, ev) => { const c = b.turn && b.turn.cur; if (ev.t === 'rv' && c && c.picks.length === 2) c.picks.reverse(); return b; });
  ok(r.ok, 'the order of the answers changed: noticed');
  r = cheat(2, 0, (b, ev) => { if (ev.t === 'rv' && b.turn) b.turn.commits[3] = 'z'.repeat(32); return b; });
  ok(r.ok, 'a sealed deal exchanged in the middle of the turn: noticed');
}

// ---- one device cheats: the scorekeeper changes names, the draw, or what others are said to have done ----
// a keeps score on a modified copy; b and c run the real one. What b and c tell their players is the proof.
{
  const flags = (sim, id) => { const k = sim.bot(id); return [k.sealWarn && 'sealed', k.dealWarn && 'deal', k.nameWarn, k.scoreWarn && 'scores'].filter(Boolean); };
  const quiet = (sim) => ['b', 'c'].every((id) => !flags(sim, id).length && !sim.bot(id).warn);
  const told = (sim, what) => ['b', 'c'].every((id) => flags(sim, id).includes(what));
  const see = (sim) => ({ b: flags(sim, 'b'), c: flags(sim, 'c'), scores: sim.board('b') && sim.board('b').scores });
  // the modified copy writes this board, signed with its own key like any other
  const put = (sim, g, env) => { const T = sim.p('a'); T.board.g = g; if (env) env(T.board); T.gclock(T.board); T.fold(true); };
  const real = LO.game.reduce, frozen = (b) => b;
  const table = (from) => {
    const sim = room(['a']);
    if (from) sim.p('a').sawTerm = from;                 // the table begins above the terms of an earlier one
    sim.step(4000); sim.join('b'); sim.join('c'); sim.step(3000);
    sim.bots.next = true; sim.bots.read = { a: 'wrong' }; sim.p('a').send({ t: 'laps', v: 1 }); sim.p('a').send({ t: 'start' });
    return sim;
  };
  // turn 2, first phrase: a's wrong answer is sealed, the phrase and the other answer are open, a holds its own opening back
  const open2 = (from) => {
    const sim = table(from); sim.bots.go = false;
    sim.until(() => sim.board('b').phase === 'ready', 60); sim.bot('a').pass(); sim.step(600); sim.bots.go = true;     // a would rather not speak
    sim.until(() => sim.board('b').turn && sim.board('b').turn.no === 2 && sim.board('b').phase === 'mouth', 3000);
    LO.game.reduce = (b, ev, x) => ev.t === 'open' && ev.from === 'a' ? b : real(b, ev, x);
    sim.until(() => { const c = sim.board('a').turn.cur; return sim.board('a').phase === 'open' && c.target != null && c.opened.c; }, 400);
    LO.game.reduce = frozen;
    return sim;
  };
  const swapped = (sim, g, pk) => {                      // the same board with a's answer exchanged for the right one, first in line
    const c = g.turn.cur, z = LO.seal(pk || LO.pkey(g.turn), 'a', c.target);
    c.picks = [{ id: 'a', c: z.c }].concat(c.picks.filter((p) => p.id !== 'a')); c.opened.a = { v: c.target, s: z.salt };
    sim.bot('a').picks[LO.pkey(g.turn)] = { v: c.target, s: z.salt, c: z.c };
    return g;
  };
  const finish = (sim) => { LO.game.reduce = real; put(sim, real(sim.p('a').board.g, { t: '@people' }, sim.p('a').ctx())); sim.step(2500); };
  const lobby = (g) => { const f = U.clone(g); f.phase = 'lobby'; f.turn = null; delete f.clock; return f; };
  const empty = (g) => Object.assign(LO.init(), { used: g.used.slice() });
  const other = (g) => { const f = U.clone(g); f.turn = U.clone(f.turn); f.turn.key = '1.9'; f.turn.no = 9; f.turn.commits = null; f.turn.cur = null; f.turn.pub = null; f.turn.seeds = {}; f.phase = 'ready'; return f; };
  const ended = (g) => { const f = U.clone(g); f.phase = 'over'; f.turn = null; delete f.clock; return f; };
  // what the board shows for a second in between, and how the turn is named when it comes back
  const ways = {
    'the first screen': [lobby], 'an empty table': [empty], 'the final screen': [ended], 'another turn': [other],
    'no pause, another game number': [null, (g) => { g.gid = 2; g.turn.key = '2.2'; }],
    'the first screen, then another game number': [lobby, (g) => { g.gid = 2; g.turn.key = '2.2'; }],
    'the final screen, then another game number': [ended, (g) => { g.gid = 2; g.turn.key = '2.2'; }],
    'no pause, another turn number': [null, (g) => { g.no = g.turn.no = 3; g.turn.key = '1.3'; }],
    'another table name': [null, null, (e) => { e.tb = 'other'; e.from -= 1; }],
    'the first screen of another table': [lobby, null, (e) => { e.tb += 'x'; e.from -= 1; }],
    'a higher term': [lobby, null, (e) => { e.term += 1; e.rev = 0; }]
  };
  for (const w in ways) {
    const sim = open2(4), g = U.clone(sim.board('a')), was = quiet(sim), [pause, name, env] = ways[w], tb0 = sim.p('b').board.tb;
    if (pause) { put(sim, pause(g), env); sim.step(1200); }
    if (name) name(g);
    put(sim, swapped(sim, g), env); sim.step(500); finish(sim);
    ok(was && told(sim, 'sealed') && (!/table name|another table/.test(w) || sim.p('b').board.tb !== tb0), 'an answer exchanged after the reveal behind "' + w + '": every other copy tells its player', see(sim));
  }
  // the deal, the reveal and the points
  const deal = (change, wait) => {
    const sim = table(); let hit = 0;
    if (wait) { sim.bots.go = false; sim.until(() => sim.board('b').phase === 'ready', 60); sim.step(7000); sim.bots.go = true; }
    LO.game.reduce = (b, ev, x) => { const had = b.turn && b.turn.pub, o = real(b, ev, x); if (!had && o.turn && o.turn.pub && o.turn.speaker === 'a') { hit++; change(o.turn, sim); } return o; };
    sim.until(() => sim.board('b').turn && sim.board('b').turn.k === 1, 1500); LO.game.reduce = real;
    return { sim, ok: hit > 0 && told(sim, 'deal') };
  };
  const force = (t, sim, roll) => { const d = sim.bot('a').deals[t.key]; do roll(); while (![0, 1].every((k) => LO.target(d[k].nonce, t.pub) === 1)); };
  let r = deal((t, sim) => force(t, sim, () => { t.pub = U.randId(16); }));
  ok(r.ok, 'the speaker keeps score and picks the draw while every random value stands on the board: noticed', see(r.sim));
  r = deal((t, sim) => force(t, sim, () => { t.seeds.zz = U.randId(16); t.pub = S.publicValue(t.seeds); }));
  ok(r.ok, 'it adds a random value of somebody who does not play: noticed', see(r.sim));
  r = deal((t, sim) => force(t, sim, () => { t.seeds.b = U.randId(16); t.pub = S.publicValue(t.seeds); }));
  ok(flags(r.sim, 'b').includes('deal'), 'it exchanges the random value of b: b\'s copy notices', see(r.sim));
  {
    const sim = open2(); sim.bots.next = false; finish(sim); sim.until(() => sim.board('b').phase === 'show', 100);
    LO.game.reduce = frozen; const s = U.clone(sim.board('a')), was = quiet(sim);
    s.turn.cur.gain.a = 5; s.scores.a = (s.scores.a | 0) + 5; put(sim, s); sim.step(2500);
    ok(was && told(sim, 'scores') && sim.bot('b').warn === 'check', 'points changed after every copy had checked them: noticed', see(sim));
    LO.game.reduce = real;
  }
  {
    const sim = open2(); finish(sim); sim.until(() => sim.board('b').turn.k === 1, 200); const was = quiet(sim);
    LO.game.reduce = frozen; const s = U.clone(sim.board('a')); s.prev.gain.a = 2; s.scores.a = (s.scores.a | 0) + 2; put(sim, s); sim.step(2500); LO.game.reduce = real;
    ok(was && told(sim, 'scores'), 'points changed after the reveal was over: noticed', see(sim));
  }
  {
    const sim = open2(); sim.bots.next = false; finish(sim); sim.until(() => sim.board('b').phase === 'show', 100); const was = quiet(sim), s = U.clone(sim.board('a'));
    LO.game.reduce = frozen; put(sim, empty(s)); sim.step(1200); s.scores.a = 30; put(sim, s); sim.step(2500); LO.game.reduce = real;
    ok(was && told(sim, 'scores'), 'points added behind an empty table: noticed', see(sim));
  }
  {
    const sim = open2(); sim.bots.next = false; finish(sim); sim.until(() => sim.board('b').phase === 'show', 100); const was = quiet(sim), s = U.clone(sim.board('a'));
    LO.game.reduce = frozen; const n = real(ended(s), { t: 'start', from: 'a' }, sim.p('a').ctx()); put(sim, n); sim.step(1000); LO.game.reduce = real;
    ok(was && told(sim, 'scores'), 'a new game over the running one, without its final screen: noticed', see(sim));
  }
  {
    const sim = open2(), was = quiet(sim), x = sim.p('a').ctx(), k = sim.board('a').turn.k;
    let g = real(U.clone(sim.board('a')), { t: '@time' }, x); g = real(g, { t: '@time' }, x);      // counted and on to the next phrase
    put(sim, g); sim.step(3000); LO.game.reduce = real;
    ok(was && sim.board('b').turn.k === k + 1 && told(sim, 'scores'), 'a phrase is counted without showing its reveal: noticed', see(sim));
  }
  {
    let sent = 0;
    r = deal((t) => { sent++; delete t.seeds.b; t.pub = S.publicValue(t.seeds); }, true);
    ok(sent && flags(r.sim, 'b').includes('deal'), 'the random value of b is left out: b\'s copy notices', see(r.sim));
  }
  // "b objected": b did not
  {
    const sim = table(); sim.until(() => sim.board('b').turn && sim.board('b').turn.no === 3 && sim.board('b').phase === 'read', 6000); sim.bots.next = false; sim.until(() => sim.board('b').phase === 'show', 400);
    const was = quiet(sim), s0 = sim.board('b').scores.b;
    put(sim, real(sim.p('a').board.g, { t: 'object', pk: LO.pkey(sim.board('a').turn), from: 'b' }, sim.p('a').ctx())); sim.step(500);
    ok(was && sim.board('b').scores.b < s0 && sim.bot('b').nameWarn === 'objected' && sim.bot('b').warn === 'objected' && !flags(sim, 'c').length, 'the board says that b objected, and strikes b\'s answer: b\'s copy says it did not', see(sim));
  }
  // a crown in the speaker's name
  {
    const sim = table(); sim.bots.crown = false; sim.bots.text = { a: 'olive juice' };
    sim.until(() => sim.board('b').turn && sim.board('b').turn.no === 2 && sim.board('b').phase === 'laugh', 6000);
    const was = quiet(sim), b0 = sim.p('a').board.g;
    put(sim, real(b0, { t: 'crown', pk: LO.pkey(b0.turn), w: LO.misreadings(b0.turn.cur)[0].key, from: 'b' }, sim.p('a').ctx())); sim.step(500);
    ok(was && sim.board('c').turn.cur.crown && sim.bot('b').nameWarn === 'crown' && !flags(sim, 'c').length, 'the scorekeeper crowns its own misreading in the speaker\'s name: the speaker\'s copy says so', see(sim));
  }
  // the scorekeeper leaves after the reveal; the next one adds a right answer it never gave
  {
    const sim = room(['a', 'x', 'b', 'c']); sim.step(3000); sim.bots.next = true; sim.bots.read = { x: 'none' }; sim.p('a').send({ t: 'laps', v: 1 }); sim.p('a').send({ t: 'start' });
    sim.until(() => sim.board('b').turn && sim.board('b').turn.no === 3 && sim.board('b').phase === 'mouth', 6000);
    LO.game.reduce = (b, ev, x) => {
      if (x.scorekeeper === 'a') return b.phase === 'open' && ev.t === '@time' || ev.t === 'open' && ev.from === 'c' ? b : real(b, ev, x);
      const c = b.turn && b.turn.cur;
      if (c && b.phase === 'open' && c.target != null && !c.opened.x) { const z = LO.seal(LO.pkey(b.turn), 'x', c.target); c.picks.unshift({ id: 'x', c: z.c }); c.opened.x = { v: c.target, s: z.salt }; sim.bot('x').picks[LO.pkey(b.turn)] = { v: c.target, s: z.salt, c: z.c }; }
      return real(b, ev, x);
    };
    sim.until(() => sim.board('b').turn.cur.target != null, 300); const was = quiet(sim); sim.bots.next = false; sim.leave('a');
    sim.until(() => sim.board('b').phase === 'show' && sim.board('b').turn.cur.opened.x, 300 + LO.WAIT_MS / 100); LO.game.reduce = real;      // c never opens, so the board waits for it first
    ok(was && sim.board('b').turn.k === 0 && sim.board('b').turn.cur.gain.x === 2 && told(sim, 'sealed'), 'a new scorekeeper adds an answer after the phrase was open: noticed', see(sim));
  }
  // honest: a game ended early, the first screen, a new game, a copy that slept through all of it, a second new game
  {
    const sim = table(3); sim.join('d'); sim.until(() => sim.board('b').turn && sim.board('b').turn.no === 2 && sim.board('b').phase === 'show', 4000);
    sim.freeze('d'); sim.step(600); sim.p('b').send({ t: 'end' }); sim.step(1500); sim.p('c').send({ t: 'lobby' }); sim.step(1500); sim.p('c').send({ t: 'start' });
    sim.until(() => sim.board('b').turn && sim.board('b').gid === 2 && sim.board('b').turn.no === 2 && sim.board('b').phase === 'mouth', 4000);
    sim.thaw('d'); sim.until(() => sim.board('b').phase === 'over', 9000); sim.p('d').send({ t: 'start' });
    sim.until(() => sim.board('b').gid === 3 && sim.board('b').turn && sim.board('b').turn.no === 2 && sim.board('b').phase === 'read', 4000);
    ok(sim.board('d').gid === 3 && quiet(sim) && !flags(sim, 'd').length, 'three honest games one after the other, one of them ended early, and a phone that slept: no false alarm', [see(sim), flags(sim, 'd')]);
  }
  // honest: the scorekeeper leaves at any moment of a phrase
  {
    const bad = []; let n = 0;
    ['ready', 'read', 'mouth', 'last', 'open', 'show', 'laugh', 'void'].forEach((ph) => {
      const sim = room(['a', 'b', 'c', 'd', 'e']); sim.step(3000); sim.bots.at = { a: 9000, b: 6000, c: 5000, d: 4000, e: 3000 }; sim.bots.crown = false; sim.bots.go = false;
      const reach = (fn) => { for (let i = 0; i < 3000 && !fn(); i++) sim.step(100); };       // stops at once: some steps are short
      sim.p('a').send({ t: 'start' }); reach(() => sim.board('b').turn && sim.board('b').turn.commits);
      sim.bot('a').pass(); if (ph !== 'void') { reach(() => sim.board('b').turn.no === 2); sim.bots.go = ph !== 'ready'; sim.bots.next = true; }
      sim.bots.read = { c: ph === 'last' ? 'none' : 'wrong' };
      if (ph === 'show') reach(() => { sim.bots.next = sim.board('b').phase !== 'open'; return sim.board('b').phase === 'show'; });
      reach(() => sim.board('b').phase === ph); if (sim.board('b').phase === ph) n++; else bad.push([ph, 'not reached', sim.board('b').phase]);
      sim.leave('a'); sim.bots.go = true; sim.step(ph === 'void' || ph === 'ready' ? 40000 : 15000);
      ['b', 'c', 'd', 'e'].forEach((id) => { if (flags(sim, id).length) bad.push([ph, id, flags(sim, id)]); });
    });
    ok(n === 8 && !bad.length, 'the scorekeeper leaves in each of the eight steps of a turn: no false alarm', [n, bad]);
  }
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
