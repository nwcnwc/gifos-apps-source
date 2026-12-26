// Drawphone rules, tested under node: the judge, custom lists, the word draw, and whole games played by
// several simulated copies over a shared store (party-kit's simulator), with players who leave and who cheat.
globalThis.window = globalThis;
const Party = require('../party-kit/node.js');
require('./words.js'); require('./game.js'); require('./secret.js');
const DP = globalThis.DP, GG = DP.GG, U = Party.util;
let pass = 0, fail = 0;
{ // signatures by node's own Ed25519 (the same bytes, many times faster): that is most of the time a simulated table takes
  const C = require('crypto'), keys = new Map(), js = nacl.sign.detached;
  const key = (raw, secret) => { const k = Buffer.from(raw).toString('latin1'); if (!keys.has(k)) keys.set(k, secret ? C.createPrivateKey({ key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), Buffer.from(raw.subarray(0, 32))]), format: 'der', type: 'pkcs8' }) : C.createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(raw)]), format: 'der', type: 'spki' })); return keys.get(k); };
  const quick = (m, sk) => new Uint8Array(C.sign(null, Buffer.from(m), key(sk, true)));
  quick.verify = (m, sig, pub) => { try { return sig.length === 64 && C.verify(null, Buffer.from(m), key(pub, false), Buffer.from(sig)); } catch (e) { return false; } };
  const kp = nacl.sign.keyPair(), m = new Uint8Array([1, 2, 3]), a = js(m, kp.secretKey), b = quick(m, kp.secretKey);
  if (Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0 && quick.verify(m, a, kp.publicKey) && !quick.verify(new Uint8Array([9]), a, kp.publicKey)) nacl.sign.detached = quick;
}
const falseAlarms = [];     // "something settled was changed" in a game where nobody cheats
function ok(cond, what, detail) {
  if (cond) { pass++; console.log('PASS ' + what); } else { fail++; console.log('FAIL ' + what + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')); }
}

// ---------------------------------------------------------------- the judge ----
{
  const one = (w) => ({ all: [w], en: [w] });
  const idx = (en) => DP.PACK.findIndex((w) => w[0] === en);
  const pack = (en) => { const i = idx(en); return { all: DP.answers(i), en: DP.answers(i, 'en') }; };
  const J = (a, g) => GG.judge(a, g);
  // what the player is told, with the whole pack and the clue of that very word
  const D0 = GG.deck({ level: 0, deck: null }), clue = {}, V = (en, g, lang) => { const i = idx(en), k = en + lang, w = clue[k] || (clue[k] = GG.group(D0, GG.shapes(D0, i, lang || 'en', []), [])); return GG.verdict(D0, w, i, g); };
  ok(J(pack('elephant'), 'Elephant') === 'hit' && J(pack('elephant'), '  ELEPHANT ') === 'hit', 'case and spaces do not matter');
  ok(J(pack('elephant'), 'the elephant') === 'hit' && J(pack('elephant'), 'an elephant') === 'hit' && J(pack('elephant'), 'der Elefant') === 'hit' && J(pack('elephant'), 'el elefante') === 'hit', 'articles are ignored');
  ok(J(pack('elephant'), 'elephants') === 'hit' && J(pack('socks'), 'sock') === 'hit' && J(one('cherry'), 'cherries') === 'hit' && J(one('box'), 'boxes') === 'hit', 'English plurals count');
  ok(J(pack('lemon'), 'limon') === 'hit' && J(pack('lemon'), 'LIMÓN') === 'hit' && J(pack('airplane'), 'самолет') === 'hit' && J(pack('airplane'), 'Самолёт') === 'hit', 'accents: limón = limon, самолёт = самолет');
  ok(J(pack('elephant'), 'слон') === 'hit' && J(pack('elephant'), '大象') === 'hit' && J(pack('elephant'), 'Elefant') === 'hit', 'a guess in any of the five languages counts');
  ok(J(pack('carrot'), 'Möhre') === 'hit' && J(pack('carrot'), 'mohre') === 'hit' && J(pack('airplane'), 'plane') === 'hit' && J(pack('pen'), 'Kuli') === 'hit', 'a second accepted spelling counts (carrot: Karotte / Möhre)');
  ok(J(one('ice-cream'), 'ice cream') === 'hit' && J(one('ice cream'), 'icecream') === 'hit' && J(pack('snowman'), 'snow man') === 'hit' && J(pack('hot air balloon'), 'hot-air balloon') === 'hit', 'hyphens and spaces inside a word do not matter');
  ok(J(pack('elephant'), 'elefant') === 'hit', 'elefant is the German word, so it counts');
  ok(J(pack('elephant'), 'elephent') === 'close' && J(pack('elephant'), 'elepahnt') === 'close' && J(pack('helicopter'), 'helicoptr') === 'close' && J(pack('helicopter'), 'hellicoptor') === 'close', 'a small typo is close, not right');
  ok(J(pack('elephant'), 'giraffe') === 'no' && J(pack('book'), 'boot') === 'close' && J(one('cat'), 'car') === 'no' && J(one('cat'), 'cot') === 'no', 'short words get no "close"; other words are wrong', [J(pack('book'), 'boot')]);
  ok(J(pack('elephant'), '') === 'no' && J(pack('elephant'), '   ') === 'no' && J(pack('elephant'), 'the') === 'no', 'an empty guess is wrong');
  const sg = one('seagull stealing fries');
  ok(J(sg, 'seagull stealing fries') === 'hit' && J(sg, 'fries stealing seagull') === 'hit' && J(sg, 'a seagull stealing the fries') === 'hit', 'several words: right in any order, small words ignored');
  ok(J(sg, 'seagull fries') === 'close' && J(sg, 'seagull') === 'close' && J(sg, 'stealing fries') === 'close', 'one word missing is close, not right');
  ok(J(sg, 'seagul stealing fries') === 'close', 'a typo in one of the words is close');
  ok(J(sg, 'pigeon eating bread') === 'no', 'none of the words is wrong');
  ok(J(sg, 'big seagull stealing my fries') === 'hit' && V('seagull stealing fries', 'seagull stealing fries cat dog bird fish cow') === 'many', 'a few extra words are fine, a word list is not a right guess');
  ok(V('cat', 'cat dog bird') === 'many' && V('cat', 'dog bird fish') === 'many' && V('cat', 'catdogbird') === 'many' && V('cat', 'dogbirdfish') === 'many' && V('cat', 'HundVogel') === 'many' && V('cat', '狗鸟') === 'many', 'several answers in one guess are not judged, whether the word is among them or not');
  const rk = pack('rocket');
  ok(['It is a rocket!', 'I think this is a rocket', "it's a rocket", 'red rocket', 'es ist eine Rakete', 'это ракета', '这是火箭'].every((g) => J(rk, g) === 'hit'), 'the answer inside a sentence counts, in every language', ['It is a rocket!', 'I think this is a rocket', "it's a rocket", 'red rocket', 'es ist eine Rakete', 'это ракета', '这是火箭'].map((g) => J(rk, g)));
  // a line that others get to see never has the word in it: every pack word, in every language, in many wrappings
  let shown = []; DP.PACK.forEach((w, i) => { if (i % 12) return; const a = { all: DP.answers(i), en: DP.answers(i, 'en') }; a.all.forEach((x) => { [x, 'It is a ' + x + '!', 'a big ' + x, x + ' dog house', 'xx' + x, x + 'zz', 'maybe the ' + x + ' or so', x.toUpperCase()].filter((g) => !(/^(xx|.*zz$)/.test(g) && /^[a-z]{2}$/i.test(x))).forEach((g) => { if (V(w[0], g) === 'no') shown.push([w[0], g]); }); }); });
  ok(!shown.length, 'no guess with the word inside is ever judged "wrong", so none is shown to the others (every twelfth word, all spellings, 8 wrappings)', shown.slice(0, 12));
  // ONE GUESS ASKS ABOUT ONE WORD. For any guess the reply may differ from that for the other words only for one word that
  // fits the clue (a right answer aside): long strings of answers, pairs, plurals, slips, parts.
  {
    let bad = [], n = 0, kept = 0, slips = 0, seed = 7; const R = (k) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >>> 8) % k; };
    for (const level of [0, 1, 2, 3]) for (const lang of level ? ['en'] : ['en', 'zh']) {
      const d = GG.deck({ level, deck: null }), groups = Object.values(GG.groups(d, lang, []));
      for (let k = 0; k < 60; k++) {
        const g = groups[R(groups.length)], pick = () => { const a = d.answers(g[R(g.length)]).all; return a[R(a.length)]; }, a = pick(), b = pick(), x = GG.key(a), y = GG.key(b);
        let long = ''; for (let q = 0; q < 12; q++) { const z = GG.key(pick()); if (long.length + z.length <= 40) long += z; }
        for (const t of [long, a + ' ' + b, x + y, x + 'es ' + y + 'es', x.slice(0, -1) + y, x.slice(1), x.slice(0, 2) + x.slice(3), GG.words(a)[0], 'orange ' + a, x.slice(0, Math.ceil(x.length * 0.7)) + y]) {
          const r = GG.reply(d, g, t), v = {}; n++;
          g.forEach((i) => { const w = GG.verdict(d, g, i, t); v[w] = (v[w] | 0) + 1; });
          if ((v.close | 0) > 1 || (v.close && v.hit) || (v.hit | 0) > 3 || g.length - (v.hit | 0) - (v.close | 0) !== (v[r.other] | 0) || (t === long && GG.key(pick()) && r.other === 'no' && long.length > 30)) bad.push([level, lang, t, v]);
        }
        const h = g[R(g.length)], w = d.text(h, lang); if (/^[a-z]{5,}$/.test(w)) { slips++; if (GG.verdict(d, g, h, w.slice(0, 2) + w.slice(3)) !== 'no') kept++; }
      }
    }
    ok(!bad.length && n > 2900, 'one guess never sorts the words that fit the clue: "close" is possible for one word at most, every other word gets one and the same reply (' + n + ' guesses)', bad.slice(0, 5));
    ok(kept === slips && slips > 80, 'a word with one letter missing is never shown to the others as a wrong guess', [kept, slips]);
    ok(V('elephant', 'elephent') === 'close' && V('helicopter', 'helicoptr') === 'close' && V('seagull stealing fries', 'seagull fries') === 'close' && V('rocket', 'Rakette') === 'close' && V('rocket', 'red rocket') === 'hit' && V('rocket', 'I think it is a rocket') === 'hit' && V('elephant', 'слон') === 'hit', 'near misses, sentences and other languages work as before');
  }
  ok(J(pack('hide and seek'), 'hide seek') === 'hit' && J(pack('hide and seek'), 'seek and hide') === 'hit' && J(pack('hide and seek'), 'hide') === 'close', 'hide and seek');
  ok(J(pack('moon'), '月') === 'hit' && J(pack('moon'), '月亮') === 'hit' && J(pack('moon'), '日') === 'no', 'Chinese: exact only');
  ok(GG.slips('abcd', 'abdc') === 1 && GG.slips('abcd', 'abc') === 1 && GG.slips('abcd', 'xbcd') === 1 && GG.slips('abcd', 'abcd') === 0, 'slips: swap, drop, change');
}

// ---------------------------------------------------------------- words and lists ----
{
  ok(DP.PACK.length >= 100 && DP.PACK.every((w) => w.length >= 5 && w.slice(0, 5).every((x) => x && x.trim())), 'every pack word has five languages');
  const d0 = GG.deck({ level: 0, deck: null }), d1 = GG.deck({ level: 1, deck: null });
  ok(d0.n === DP.PACK.length && d1.n > 20 && d1.n < d0.n && DP.LEVEL[d1.id(0)] === 1, 'a level deck holds only that level', [d0.n, d1.n]);
  // the old pack shape (five columns, no level, no DP.answers) still works
  const keep = { PACK: DP.PACK, LEVEL: DP.LEVEL, answers: DP.answers };
  DP.PACK = [['cat', 'Katze', 'gato', 'кот', '猫'], ['dog', 'Hund', 'perro', 'собака', '狗']]; DP.LEVEL = undefined; DP.answers = undefined;
  const old = GG.deck({ level: 0, deck: null });
  ok(old.n === 2 && GG.judge(old.answers(0), 'gato') === 'hit' && GG.judge(old.answers(0), 'cats') === 'hit' && old.text(1, 'de') === 'Hund', 'the old pack shape works too');
  DP.PACK = [['cat', 'Katze', 'gato', 'кот', '猫', 1], ['idea', 'Idee', 'idea', 'идея', '主意', 3]].concat(new Array(30).fill(['x', 'x', 'x', 'x', 'x', 3]));
  ok(GG.deck({ level: 3, deck: null }).n === 31, 'a level in the sixth column works too');
  Object.assign(DP, keep);

  const L = GG.parseList('Niño\nnino\n  Tree house \ncafé, cafe; Zebra\n\n12345\n' + 'x'.repeat(40) + '\nрай\nрайон\nйод\nиод\na b c d e f g\n<b>bold</b>\nkite\nlamp\nmoon\nrobot\nsnake\ntiger');
  ok(L.words[0] === 'Niño' && L.dups.indexOf('nino') >= 0 && L.dups.indexOf('cafe') >= 0 && L.dups.indexOf('иод') >= 0, 'a custom list drops doubles that differ only by accents (ñ/n, й/и) and says which', L);
  ok(L.bad.length === 3 && L.words.indexOf('Tree house') >= 0 && L.words.every((w) => !/[<>]/.test(w)), 'unusable lines are dropped and listed; markup is stripped', L.bad);
  ok(L.ok && !GG.parseList('one\ntwo\nthree').ok, 'a list needs ten words');
  ok(GG.listHash(['a', 'b']) === GG.listHash(['a', 'b']) && GG.listHash(['a', 'b']) !== GG.listHash(['a', 'c']), 'a list is named by its content');
  ok(GG.mask('ice-cream van') === '___-_____ ___' && GG.shown('___-_____ ___', [[0, 'i'], [10, 'v']]) === 'i__-_____ v__', 'the shape keeps spaces and hyphens; hints fill letters');
  // what everyone may know about the word: at least GG.CROWD words always fit the clue, whatever the level and language, also
  // late in a game; each open letter leaves at least 8, then 4
  {
    const few = [], tight = []; let hints = 0, turns = 0, exact = 0;
    for (const level of [0, 1, 2, 3]) for (const lang of DP.LANGS) {
      const d = GG.deck({ level, deck: null }), used = Array.from({ length: 36 }, (_, i) => (i * 7) % d.n);
      for (const gone of [[], used]) {
        const g = GG.groups(d, lang, gone), n = Object.values(g).reduce((x, y) => x + y.length, 0);
        Object.keys(g).forEach((k) => { if (g[k].length < GG.CROWD) few.push([level, lang, k, g[k].length]); });
        if (n !== d.n - new Set(gone).size) few.push([level, lang, 'words missing', n]);
        // what a curious device sees at half time and later, a letter or none: every word for which it would have seen the same
        for (const k in g) {
          const sh = { [lang]: k }, plans = g[k].map((i) => JSON.stringify(GG.hintPlan(d, i, sh, gone)));
          plans.forEach((p, x) => {
            const [h1, h2] = JSON.parse(p); turns++; if (h1) hints++; if (k[0] !== '~') exact++;
            const same1 = plans.filter((q) => JSON.stringify(JSON.parse(q)[0]) === JSON.stringify(h1)).length, same2 = plans.filter((q) => q === p).length;
            if (same1 < 8 || same2 < 4) tight.push([d.text(g[k][x], lang), k, p, same1, same2]);
            for (const h of [h1, h2]) if (h && Array.from(d.text(g[k][x], lang))[h[0]] !== h[1]) tight.push(['wrong letter', p]);
          });
        }
      }
    }
    ok(!few.length, 'the clue: at least ' + GG.CROWD + ' words fit it in every level and language, also after 36 used words', few.slice(0, 6));
    ok(!tight.length && hints > turns / 4 && exact > turns / 2, 'a hint, or no hint where others would have had one, leaves at least 8 words possible, the second time 4', [tight.slice(0, 4), hints, exact, turns]);
    const d = GG.deck({ level: 0, deck: null }), cat = DP.PACK.findIndex((w) => w[0] === 'cat'), long = DP.PACK.findIndex((w) => w[0] === 'seagull stealing fries');
    ok(GG.shapes(d, cat, 'en', []).en === '___' && /^~\d?$/.test(GG.shapes(d, long, 'en', []).en) && !GG.hintPlan(d, cat, { en: '___' }, []).some(Boolean), 'a common shape is shown exactly, a rare one only as a number of words; short words get no hint', GG.shapes(d, long, 'en', []));
  }
  const pts = [120, 31, 999, 0, 500, 640]; ok(JSON.stringify(GG.unpackPts(GG.packPts(pts))) === JSON.stringify(pts), 'ink packs to text and back');
  const st = GG.packStrokes([{ c: '#e85c40', w: 7, p: [1, 2, 3, 4, 5, 6] }]);
  ok(st[0].p.length === 12 && GG.unpackStrokes(st)[0].p[5] === 6 && GG.unpackStrokes([{ c: 'javascript:x', w: 999, p: 'AAAA' }])[0].c === '#111111', 'strokes pack small and unpack safely');
  ok(GG.guessPts(0, 60000, 60000) === 120 && GG.guessPts(2, 0, 60000) === 50 && GG.guessPts(1, 30000, 60000) === 85 && GG.drawerPts(2) === 60 && GG.drawerPts(9) === 120, 'points');

  // look-alike words are never offered together, nor both used in one game
  const deck = GG.deck({ level: 0, deck: null });
  const en = (i) => DP.PACK[deck.id(i)][0];
  let together = 0, reused = 0, n = 0;
  const boat = DP.PACK.findIndex((w) => w[0] === 'boat');
  for (let k = 0; k < 400; k++) {
    const c = GG.candidates(deck, 'nonce' + k, 'pub', [], []);
    const groups = c.map((i) => deck.group(i)).filter(Boolean);
    if (new Set(groups).size !== groups.length) together++;
    if (boat >= 0) { const c2 = GG.candidates(deck, 'nonce' + k, 'pub', [], [deck.group(boat)]); if (c2.some((i) => deck.group(i) === deck.group(boat))) reused++; }
    n += c.length;
  }
  ok(together === 0 && reused === 0 && n === 2400 && deck.group(boat) > 0 && deck.group(boat) === deck.group(DP.PACK.findIndex((w) => w[0] === 'sailboat')), 'look-alikes (boat / sailboat ...) never come together or twice', [together, reused, en(0)]);
}

// ---------------------------------------------------------------- whole games ----
function room(names, o) {
  const sim = Party.sim(DP.game, names, Object.assign({ side: ['ink'] }, o || {}));
  sim.botOf = {};
  sim.bot = (id) => sim.botOf[id] || (sim.botOf[id] = new GG.Keeper(sim.p(id)));
  sim.bots = { pick: true, guess: {}, wrong: {} };   // guess: { id: ms left at which they guess right }
  sim.step = (ms) => {
    for (let end = sim.t + ms; sim.t < end;) {
      sim.run(100, 50);
      for (const id in sim.tables) {
        if (sim.tables[id].frozen) continue;
        const a = sim.bot(id), v = sim.p(id).view(), b = v.board;
        if (a.p !== sim.p(id)) { sim.botOf[id] = null; delete sim.botOf[id]; continue; }
        a.step();
        if ((a.sealFault || a.scoreFault) && !sim.lying) { falseAlarms.push([id, a.sealFault, a.scoreFault, b && b.phase, b && b.turn && b.turn.key]); sim.lying = true; }
        if (!b || !b.turn || b.cfg.game !== 'guess') continue;
        if (sim.bots.pick && a.picking()) a.choose(a.offers()[0].k);
        if (b.phase === 'draw' && b.turn.drawer !== id && !a.cannotGuess()) {
          const drawer = sim.botOf[b.turn.drawer], word = drawer && drawer.word();
          if (sim.bots.wrong[id] && drawer && drawer.choice && !a.guesses.length) {      // (another word when this one is not wrong: "pencil" for "pen")
            const w = sim.bots.wrong[id]; a.guess(GG.judge(GG.deck(b.cfg).answers(drawer.choice.i), w) === 'no' ? w : 'castle');
          }
          const at = sim.bots.guess[id];
          if (word && at != null && v.msLeft <= at && !a.guesses.some((g) => g.text === word)) a.guess(word);
        }
      }
    }
  };
  sim.until = (fn, max) => { for (let i = 0; i < (max || 600) && !fn(); i++) sim.step(100); const r = fn(); sim.step(400); return r; };
  return sim;
}
const all = (sim, fn) => Object.keys(sim.tables).every((id) => fn(sim.board(id), id));
// Every answer spelling of a word, searched in everything any client could read up to now.
function leaked(sim, answers, from) {
  // every value, not the field names ("clock" is a field of the board and a word to draw)
  const vals = [], walk = (x) => { if (typeof x === 'string') vals.push(x); else if (x && typeof x === 'object') for (const k in x) walk(x[k]); };
  sim.wire.slice(from || 0).forEach((w) => { try { walk(JSON.parse(w.row.d)); } catch (e) { vals.push(String(w.row.d)); } });
  const hay = GG.fold(vals.join('\n'));
  // as a whole word: "star" must not be found inside the intent name "start"
  const edge = '[^a-z0-9\\u00c0-\\u024f\\u0400-\\u04ff]';
  return answers.filter((a) => { const f = GG.fold(a).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return f.length > 1 && new RegExp('(^|' + edge + ')' + f + '(' + edge + '|$)').test(hay); });
}

// ---- a whole game, everyone for themselves ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  sim.bots.pick = false;
  sim.p('b').send({ t: 'cfg', k: 'ms', v: 20000 }); sim.p('c').send({ t: 'start' });
  sim.bots.guess = { b: 15000, c: 12000, d: 9000, a: 14000 }; sim.bots.wrong = { d: 'spaceship' };
  ok(sim.until(() => sim.board('a').phase === 'pick'), 'the deal: commitment first, then everyone else\'s randomness, then the drawer picks');
  const t0 = sim.board('a').turn;
  ok(t0.drawer === 'a' && Object.keys(t0.seeds).sort().join('') === 'bcd' && t0.commit && t0.pub, 'every other player added randomness', t0);
  sim.step(600);
  const offers = sim.bot('a').offers();
  ok(offers.length === 3 && new Set(offers.map((x) => x.text)).size === 3, 'the drawer is offered three words', offers);
  ok(sim.bot('b').offers().length === 0 && sim.bot('b').word() === null && sim.bot('b').mine() === null, 'nobody else can work them out');
  // a modified client that knows everything public still cannot: it lacks the drawer's nonce
  const deck = GG.deck(sim.board('b').cfg);
  const guess = GG.candidates(deck, t0.commit, t0.pub, [], []);
  ok(JSON.stringify(guess.slice(0, 3)) !== JSON.stringify(sim.bot('a').cand.slice(0, 3)), 'the commitment itself does not yield the words');
  ok(sim.bot('a').swap() && sim.bot('a').offers()[0].k === 3 && !sim.bot('a').swap(), '"other words" shows the second three, once');
  sim.bot('a').choose(4); sim.bots.pick = true;
  const word = sim.bot('a').word(), answers = sim.bot('a').mine().answers;
  ok(sim.until(() => sim.board('d').phase === 'draw') && all(sim, (b) => JSON.stringify(b.turn.shapes) === JSON.stringify(GG.shapes(deck, sim.bot('a').choice.i, 'en', []))) && GG.fits(deck, sim.board('d').turn.shapes, {}, []).length >= GG.CROWD, 'everyone sees one clue to the word, in one language, and at least 20 words fit it', sim.board('d').turn.shapes);
  ok(sim.until(() => sim.board('a').phase === 'reveal' && sim.board('a').turn.done), 'the turn ends when everyone has it');
  const t1 = sim.board('c').turn;
  ok(t1.ok && t1.end === 'all' && t1.hits.map((h) => h.id).join('') === 'bcd' && t1.hits[0].pts > t1.hits[2].pts, 'three right guesses, the quick ones score more', t1);
  ok(t1.feed.some((f) => f.k === 'no' && f.id === 'd' && f.t === 'spaceship'), 'a wrong guess is shown to all in words');
  const before = sim.wire.findIndex((w) => { try { return w.row.id === 'in:a' && /"t":"reveal"/.test(w.row.d); } catch (e) { return false; } });
  ok(before > 0 && leaked({ wire: sim.wire.slice(0, before) }, answers).length === 0, 'before the reveal, no shared row ever held the word in any language', leaked({ wire: sim.wire.slice(0, before) }, answers));
  ok(sim.wire.slice(0, before).every((w) => w.row.d.indexOf(sim.bot('a').commits[t1.commit].nonce) < 0), 'nor the drawer\'s nonce');
  ok(sim.p('c').open('b', sim.p('b').get('ink', 'g:b') ? sim.p('b').get('ink', 'g:b').list[0] && sim.p('b').get('ink', 'g:b').list[0].b : { c: 'x', n: 'y' }) === null, 'a guess boxed for the drawer cannot be opened by another player');
  ok(sim.board('a').scores.a === 90 && sim.board('a').scores.b === t1.hits[0].pts, 'points go on the board at the reveal', sim.board('a').scores);
  ok(all(sim, (b, id) => !sim.bot(id).warn), 'every copy checked the reveal and found it right');
  ok(sim.until(() => sim.board('a').phase === 'over', 3000), 'the game runs to the final score');
  const fin = sim.board('b');
  ok(fin.gallery.length === 4 && fin.gallery.map((g) => g.drawer).join('') === 'abcd' && new Set(fin.used).size === 4, 'everyone drew once; no word came twice', fin.gallery);
  ok(all(sim, (b) => JSON.stringify(b.scores) === JSON.stringify(fin.scores)) && GG.standing(fin).players[0].rank === 1, 'every copy shows the same final scores', fin.scores);
  sim.bots.pick = false; sim.p('d').send({ t: 'start' }); sim.until(() => sim.board('a').phase === 'pick');
  ok(sim.board('a').gid === 2 && sim.board('a').scores.a === 0 && sim.board('a').turn.no === 1, 'play again starts a fresh game', [sim.board('a').gid, sim.board('a').phase, sim.board('a').scores]);
  void word;
}

// ---- cheats ----
{
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  sim.p('a').send({ t: 'cfg', k: 'ms', v: 20000 }); sim.p('a').send({ t: 'start' });
  sim.bots.guess = { a: 14000, b: 15000, c: 12000 };
  sim.until(() => sim.board('a').phase === 'draw');
  // the drawer opens the commitment with another nonce (to claim another word)
  const ag = sim.bot('a'); ag.commits[sim.board('a').turn.commit].nonce = U.randId(16);
  sim.until(() => sim.board('b').phase === 'reveal' && sim.board('b').turn.done);
  ok(sim.board('b').turn.foul === 'commit' && sim.board('b').scores.b === 0 && sim.board('b').scores.a === 0, 'a bad reveal is shown to everyone and the turn scores nothing', sim.board('b').turn.foul);
  // next turn: the drawer (b) never reveals
  sim.until(() => sim.board('a').phase === 'draw' && sim.board('a').turn.drawer === 'b');
  sim.bot('b').done['rv' + sim.board('b').turn.key] = 1;
  sim.until(() => sim.board('a').turn && sim.board('a').turn.foul);
  ok(sim.board('a').turn.foul === 'noreveal' && sim.board('a').scores.a === 0 && sim.board('a').scores.c === 0, 'refusing to reveal: nobody scores');
  // next turn: the drawer (c) refuses a right guess; the guesser's copy notices at the reveal and says so
  sim.until(() => sim.board('a').phase === 'draw' && sim.board('a').turn.drawer === 'c');
  const realSend = sim.p('c').send.bind(sim.p('c'));
  sim.p('c').send = (e) => realSend(e.t === 'v' && e.r === 'hit' ? { t: 'v', key: e.key, to: e.to, n: e.n, r: 'no', text: 'nope' } : e);
  sim.until(() => sim.board('a').phase === 'reveal');
  sim.until(() => sim.board('a').turn && sim.board('a').turn.feed.some((f) => f.k === 'protest'), 100);
  ok(sim.board('b').turn.feed.filter((f) => f.k === 'protest').length === 2 && sim.bot('a').warn === 'denied', 'a refused right guess is noticed by the guesser\'s own copy and shown to all', sim.board('b').turn.feed);
  // a guesser sends verdicts and a reveal for a turn that is not theirs; a non-player seeds
  sim.until(() => sim.board('a').phase === 'over', 3000);
  ok(sim.board('a').phase === 'over', 'the game still ends');
}
{
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  sim.p('a').send({ t: 'cfg', k: 'ms', v: 20000 }); sim.p('a').send({ t: 'start' });
  sim.until(() => sim.board('a').phase === 'draw');
  const key = sim.board('a').turn.key;
  sim.p('b').send({ t: 'v', key, to: 'b', n: 1, r: 'hit' }); sim.p('b').send({ t: 'v', key, to: 'c', n: 1, r: 'hit' });
  sim.p('b').send({ t: 'chose', key, shapes: { en: '___' }, lock: 'x'.repeat(24) }); sim.p('b').send({ t: 'hint', key, open: { en: [0, 'x'] } });
  sim.p('b').send({ t: 'reveal', key, salt: 'x', nonce: 'y', k: 0 }); sim.p('b').send({ t: 'forfeit', key });
  sim.step(1500);
  const t = sim.board('a').turn;
  ok(t.hits.length === 0 && !t.done && sim.board('a').phase === 'draw' && !(t.hints.en || []).length, 'a guesser cannot give verdicts, hints or a reveal: only the drawer\'s count', t);
  sim.p('a').send({ t: 'v', key, to: 'a', n: 1, r: 'hit' }); sim.step(800);
  ok(sim.board('a').turn.hits.length === 0, 'the drawer cannot score a guess for themselves');
}

// ---- every device adds up the points ----
{
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  sim.p('a').send({ t: 'cfg', k: 'ms', v: 20000 }); sim.p('a').send({ t: 'start' });
  sim.bots.guess = { a: 14000, b: 15000, c: 12000 };
  let clean = true; const look = () => { for (const id in sim.tables) if (sim.bot(id).scoreFault) clean = false; };
  sim.until(() => { look(); return sim.board('b').phase === 'over'; }, 3000); look();
  ok(clean && Object.values(sim.board('b').scores).reduce((x, y) => x + y, 0) > 300, 'an honest game: the points add up on every device, at every step', sim.board('b').scores);
  sim.p('b').send({ t: 'lobby' }); sim.step(800);
  // the scorekeeper's device is modified: it gives itself 500 points
  sim.lying = true;
  const real = GG.reduce; const lie = (fn) => { DP.game.reduce = (b, ev, ctx) => { const n = real(b, ev, ctx); if (ctx.scorekeeper === 'a' && ev.t === 'cfg') fn(n); return n; }; sim.p('b').send({ t: 'cfg', k: 'ms', v: 45000 }); sim.step(900); DP.game.reduce = real; };
  const b0 = U.clone(sim.board('b')), book = () => { const k = {}; GG.scoreFault(b0, k); return k; };
  const bend = (fn) => { const x = U.clone(b0); fn(x); return GG.scoreFault(x, book()); };
  ok(bend(() => {}) === '' && bend((x) => { x.scores.a += 500; }) === 'sum', 'points out of nowhere are noticed');
  ok(bend((x) => { x.gallery[1].got[0] += 500; x.scores[x.gallery[1].hits[0]] += 500; }) !== '', 'so are points written into a turn');
  ok(bend((x) => { const g = x.gallery[1]; g.got[0] -= 5; x.scores[g.hits[0]] -= 5; }) === 'changed', 'so is a turn changed after it was counted');
  ok(bend((x) => { const g = x.gallery.shift(); g.hits.forEach((id, i) => { x.scores[id] -= g.got[i]; }); x.scores[g.drawer] -= g.pts; }) === 'changed', 'so is a turn that disappears');
  lie((n) => { n.scores.a += 500; });
  ok(sim.board('b').scores.a > 500 && sim.bot('b').scoreFault === 'sum' && sim.bot('c').scoreFault === 'sum', 'a scorekeeper that writes itself 500 points: every other device says so', [sim.board('b').scores, sim.bot('b').scoreFault]);
}

// ---- what was settled stays settled: a modified scorekeeper that is also a player ----
{
  const S = Party.secrets, real = GG.reduce;
  // a is the scorekeeper and draws first. `fn` changes the board on a's device only; the others are honest.
  const game = (phase, setup, teams) => {
    const sim = room(teams ? ['a', 'b', 'c', 'd'] : ['a', 'b', 'c']); sim.lying = true; sim.step(3000);
    if (teams) sim.p('a').send({ t: 'cfg', k: 'mode', v: 'teams' });
    sim.p('a').send({ t: 'cfg', k: 'ms', v: 45000 }); sim.p('a').send({ t: 'start' });
    if (setup) setup(sim);
    sim.until(() => sim.board('b').phase === phase && sim.board('b').turn && sim.board('b').turn.drawer === 'a', 900);
    return sim;
  };
  const tamper = (sim, fn) => {
    let did = false; DP.game.reduce = (b, ev, ctx) => { let n = real(b, ev, ctx); if (ctx.scorekeeper === 'a' && ev.t === 'poke' && !did) { did = true; n = U.clone(n); fn(n); } return n; };
    sim.p('b').send({ t: 'poke' }); sim.step(900); DP.game.reduce = real; return did;
  };
  const why = (sim, ids) => (ids || ['b', 'c']).map((id) => sim.bot(id).sealFault && sim.bot(id).sealFault.why).join();
  // the scorekeeper sees everyone's randomness, then looks for a commitment that gives it the words it likes
  let sim = game('pick', (x) => { x.bots.pick = false; });
  const deck = GG.deck({ level: 0, deck: null }), before = sim.bot('a').cand[0];
  let c, tries = 0; do { c = S.commit(); tries++; } while (GG.candidates(deck, c.nonce, sim.board('a').turn.pub, [], [])[0] % 50 !== 7);
  sim.bot('a').commits[c.c] = { salt: c.salt, nonce: c.nonce }; sim.bot('a').cand = null;
  ok(tamper(sim, (b) => { b.turn.commit = c.c; }) && sim.board('b').turn.commit === c.c && why(sim) === 'commit,commit', 'a scorekeeper that swaps its own commitment after the deal: every honest copy says so', [why(sim), tries]);
  sim.step(300); ok(sim.bot('a').cand && sim.bot('a').cand[0] !== before, '(the swap would have worked: it did choose its own words)');
  sim.bots.pick = true; sim.until(() => sim.board('b').phase === 'reveal' && sim.board('b').turn.done, 900);
  ok(sim.bot('b').warn !== 'check' && !!sim.bot('b').sealFault, 'and the reveal alone would not have shown it: the warning stays up');
  // swapped back again before the reveal: still remembered
  sim = game('pick', (x) => { x.bots.pick = false; }); const c0 = sim.board('b').turn.commit;
  tamper(sim, (b) => { b.turn.commit = c.c; }); tamper(sim, (b) => { b.turn.commit = c0; });
  ok(why(sim) === 'commit,commit' && sim.board('b').turn.commit === c0, 'changed and changed back: still noticed');
  // the randomness of another player
  sim = game('pick', (x) => { x.bots.pick = false; });
  tamper(sim, (b) => { b.turn.seeds.b = U.randId(16); b.turn.pub = S.publicValue(b.turn.seeds); });
  ok(why(sim) === 'seed,seed', 'a player\'s randomness replaced after the deal', why(sim));
  const t1 = { key: '1.1', drawer: 'a', commit: 'c', seeds: { b: 'x' }, pub: S.publicValue({ b: 'x' }), hits: [], rewords: 0 };
  ok(GG.sealFault({ gid: 1, phase: 'pick', cfg: { game: 'guess', mode: 'ffa' }, turn: t1 }, {}, 'a', { id: 'b', c: 'c', r: 'mine' }) === 'seed', 'or replaced before I ever saw the board: my copy knows what it sent');
  // the chosen word: its shape, or which of the six it was
  sim = game('draw'); tamper(sim, (b) => { for (const l in b.turn.shapes) b.turn.shapes[l] = '___ ___ _'; });
  ok(why(sim) === 'word,word', 'the shape of the word changed while the others guess', why(sim));
  const bd = sim.board('b'), bot = sim.bot('a'), sec = bot.commits[bd.turn.commit], two = U.clone(bd);
  two.turn.shapes = GG.shapes(deck, bot.cand[1], 'en', []);
  ok(GG.checkReveal(two, { salt: sec.salt, nonce: sec.nonce, k: 1 }).why === 'card', 'the drawer cannot claim another of its six words, whatever shape it has');
  // right guesses
  sim = game('draw'); sim.bots.guess = { b: 40000 }; sim.until(() => sim.board('c').turn.hits.length === 1, 300);
  tamper(sim, (b) => { b.turn.hits = []; }); ok(why(sim) === 'hits,hits', 'a right guess that disappears during the turn', why(sim));
  sim = game('draw'); sim.bots.guess = { b: 40000 }; sim.until(() => sim.board('c').turn.hits.length === 1, 300);
  tamper(sim, (b) => { b.turn.hits[0].pts = 60; }); ok(why(sim) === 'hits,hits', 'or is worth less later', why(sim));
  // a scorekeeper who guesses lists itself; the drawer never called it right
  sim = game('draw'); sim.until(() => sim.board('b').phase === 'draw' && sim.board('b').turn.drawer === 'b', 1500); sim.bot('a').done['gh' + sim.board('a').turn.key + '.0'] = 1;
  tamper(sim, (b) => { b.turn.hits.push({ id: 'a', pts: 120 }); }); ok(why(sim, ['b']) === 'hits', 'a scorekeeper that lists itself as right: the drawer\'s copy says so', why(sim));
  // teams
  sim = game('draw', null, true); tamper(sim, (b) => { b.teams.a = 1 - b.teams.a; });
  ok(why(sim, ['b', 'c', 'd']) === 'team,team,team', 'a player moved to the other team in the middle of a turn', why(sim, ['b', 'c', 'd']));
  const over = { phase: 'over', gid: 1, cfg: { game: 'guess', mode: 'teams' }, teams: { a: 0, b: 1 }, players: ['a', 'b'] }, ctx = { seated: () => true, players: [] };
  real(over, { t: 'team', from: 'a', team: 1 }, ctx); real(over, { t: 'cfg', from: 'a', k: 'mode', v: 'ffa' }, ctx);
  ok(over.teams.a === 0 && over.cfg.mode === 'teams', 'nobody can change teams under a final score');
  // hearts
  sim = game('draw'); sim.until(() => sim.board('b').phase === 'slides', 4000); sim.bot('b').fav(1); sim.step(800);
  tamper(sim, (b) => { b.favs.b = 3; }); ok(why(sim, ['b']) === 'vote', 'a heart moved to another drawing: its giver\'s copy says so', [sim.board('b').favs, why(sim)]);
  // an objection left out by the scorekeeper is still read from the player who made it
  sim = game('draw'); const drop = (b, ev, cx) => (ev.t === 'protest' ? b : real(b, ev, cx)); DP.game.reduce = drop;
  const send = sim.p('a').send.bind(sim.p('a')); sim.p('a').send = (e) => send(e.t === 'v' && e.r === 'hit' ? { t: 'v', key: e.key, to: e.to, n: e.n, r: 'no', text: 'nope' } : e);
  sim.bot('b').guess(sim.bot('a').word()); sim.until(() => sim.board('c').phase === 'reveal' && sim.board('c').turn.done, 900); sim.step(1500);
  const tn = sim.board('c').turn; ok(!tn.feed.some((f) => f.k === 'protest') && sim.bot('c').refused(tn).join() === 'b', 'a refused guess that the scorekeeper keeps off the board is shown all the same', [tn.feed, sim.bot('c').refused(tn), sim.bot('b').guesses]);
  // hits nobody sent, and the scorekeeper ignores the player who says so
  DP.game.reduce = real; sim = game('draw'); DP.game.reduce = drop;
  sim.p('a').send({ t: 'v', key: sim.board('a').turn.key, to: 'c', n: 1, r: 'hit' }); sim.bot('a').judged.c = 'hit';      // (a modified drawer, which opens the word at the end)
  const k1 = sim.board('b').turn.key; sim.until(() => sim.board('b').turn && sim.board('b').turn.key !== k1, 900);
  ok(why(sim, ['b']) === 'hits', 'an invented right guess that the scorekeeper does not strike out', why(sim)); DP.game.reduce = real;
}

// ---- a modified device that keeps score (a): what it could do unseen before ----
{
  const S = Party.secrets, real = (b, ev, c) => GG.reduce(U.clone(b), ev, c), deck = GG.deck({ level: 0, deck: null });
  const start = (o) => {
    o = o || {}; const sim = room(o.teams ? ['a', 'b', 'c', 'd'] : ['a', 'b', 'c']); sim.lying = true; sim.step(3000);
    if (o.teams) sim.p('a').send({ t: 'cfg', k: 'mode', v: 'teams' });
    sim.p('a').send({ t: 'cfg', k: 'ms', v: 45000 }); sim.p('a').send({ t: 'start' }); sim.bots.guess = { b: 40000, c: 38000, a: 36000, d: 34000 };
    return sim;
  };
  const at = (sim, phase, drawer) => sim.until(() => { const b = sim.board('b'); return b.phase === phase && (!drawer || (b.turn && b.turn.drawer === drawer)) && (phase !== 'reveal' || b.turn.done); }, 4000);
  // one change on a's own board, signed and sent like any other
  const poke = (sim, fn) => { let did = false; DP.game.reduce = (b, ev, c) => { let n = real(b, ev, c); if (c.scorekeeper === 'a' && ev.t === 'poke' && !did) { did = true; n = U.clone(n); fn(n); } return n; }; sim.p('b').send({ t: 'poke' }); sim.step(900); DP.game.reduce = real; return did; };
  const seen = (sim, ids) => (ids || ['b', 'c']).map((id) => { const k = sim.bot(id); return [k.scoreFault, k.sealFault && k.sealFault.why].filter(Boolean).join('+') || '-'; });
  const shown = (sim, ids) => seen(sim, ids).every((x) => x !== '-');
  let sim;

  // the word: end the turn, read the opening, put the turn back, guess first
  sim = start(); sim.bots.guess = {}; at(sim, 'draw', 'b'); sim.step(3000);
  let opened = null, back = false;
  DP.game.reduce = (b, ev, c) => {
    if (c.scorekeeper !== 'a') return real(b, ev, c);
    if (ev.t === 'poke') { const n = U.clone(b); n.phase = 'reveal'; n.turn.end = 'time'; n.clock = { id: 'rev' + b.turn.key, ms: 9000 }; return n; }
    if (ev.t === 'reveal' && !opened) { opened = ev; const n = U.clone(b); n.phase = 'draw'; n.clock = { id: 'draw' + b.turn.key + '.0', ms: 40000 }; back = true; return n; }
    return real(b, ev, c);
  };
  const had = JSON.stringify(sim.board('c').scores);
  sim.p('a').send({ t: 'poke' }); sim.step(8500);
  ok(!opened && !back && !sim.bot('b').opened[sim.board('b').turn.key], 'the turn is ended too early: the drawer\'s device does not open the word, however long the scorekeeper waits');
  sim.step(1500); ok(!opened && sim.board('c').turn.foul === 'noreveal' && JSON.stringify(sim.board('c').scores) === had && shown(sim, ['b']), 'that turn ends without points, and the drawer\'s screen says that something is wrong', [seen(sim), sim.board('c').turn]);
  DP.game.reduce = real;
  // a turn that ended is put back
  sim = start(); at(sim, 'reveal', 'b');
  poke(sim, (b) => { b.phase = 'draw'; b.turn.done = false; b.turn.ok = false; b.clock = { id: 'draw' + b.turn.key + '.0', ms: 40000 }; });
  const w = sim.bot('b').word(); sim.bot('a').guess(w); sim.step(1500);
  ok(shown(sim), 'a turn that ended is put back: every honest copy says so', seen(sim));

  // turns that never took place
  sim = start(); at(sim, 'slides');
  poke(sim, (b) => { [90, 91].forEach((no) => { b.gallery.push({ no, drawer: 'c', i: 5, id: 5, word: '', hits: ['a'], got: [120], pts: 30, out: [], blank: true, wrong: null }); b.scores.a += 120; b.scores.c += 30; }); });
  ok(shown(sim), 'two invented turns', seen(sim));
  sim = start(); at(sim, 'draw', 'c');
  poke(sim, (b) => { b.no += 1; b.turn.no += 1; b.turn.key = b.gid + '.' + b.no; b.gallery.push({ no: b.no - 1, drawer: 'b', i: 5, id: 5, word: '', hits: ['a'], got: [120], pts: 30, out: [], blank: true, wrong: null }); b.scores.a += 120; b.scores.b += 30; b.used.push(5); });
  ok(shown(sim), 'one invented turn with a number that fits', seen(sim));

  // an old turn struck out, or its points moved
  sim = start(); at(sim, 'slides');
  poke(sim, (b) => { const g = b.gallery.find((x) => x.drawer === 'b'); g.hits.forEach((id, i) => { b.scores[id] -= g.got[i]; }); b.scores.b -= g.pts; g.out = g.hits; g.hits = []; g.got = []; g.pts = 0; g.void = true; });
  sim.step(7000); ok(shown(sim), 'a counted turn struck out although nobody objected', seen(sim));

  // the counted turn is not the one everyone saw
  sim = start(); sim.bots.guess = { b: 30000, c: 25000 }; at(sim, 'draw', 'b');
  DP.game.reduce = (b, ev, c) => {
    const n = real(b, ev, c);
    if (c.scorekeeper === 'a' && ev.t === 'reveal' && n.turn && n.turn.ok && !b.turn.ok) { const g = n.gallery[n.gallery.length - 1]; g.hits.push('a'); g.got.push(60); n.scores.a += 60; n.scores[g.drawer] += 30; g.pts += 30; }
    return n;
  };
  at(sim, 'reveal', 'b'); sim.step(600); DP.game.reduce = real; ok(shown(sim), 'the scorekeeper adds itself to the turn when it is counted', seen(sim));

  // a new game number in the middle of a game, and settings changed under a running game
  sim = start(); at(sim, 'draw', 'c');
  poke(sim, (b) => { b.gid += 1; b.scores = { a: 120, b: 30, c: 0 }; b.gallery = [{ no: 1, drawer: 'b', i: 5, id: 5, word: '', hits: ['a'], got: [120], pts: 30, out: [], blank: true, wrong: null }]; b.used = [5]; b.usedGroups = []; });
  ok(shown(sim), 'a new game number in mid-game, with other turns', seen(sim));
  sim = start(); at(sim, 'draw', 'b'); poke(sim, (b) => { b.phase = 'lobby'; b.turn = null; delete b.clock; });
  ok(shown(sim), 'the game dropped in the middle of a turn', seen(sim));
  sim = start(); at(sim, 'draw', 'b'); poke(sim, (b) => { b.cfg.deck = { hash: 'nobody has this list', n: 20, name: 'x', by: 'c' }; });
  ok(shown(sim), 'another word list in the middle of a turn', seen(sim));
  // someone who presses "End this game" is no fault, nor is the next game
  sim = start(); sim.lying = false; at(sim, 'draw', 'b'); sim.p('c').send({ t: 'end' }); sim.p('c').send({ t: 'start' }); sim.step(1500);
  ok(sim.board('b').gid === 2 && !shown(sim, ['b']) && !shown(sim, ['c']), 'ending the game and starting the next in one go is fine', [sim.board('b').gid, seen(sim)]);

  // words of its choice for its own turn
  for (const id of ['a', 'zz']) {
    sim = start(); sim.bots.pick = false;
    DP.game.reduce = (b, ev, c) => { let n = real(b, ev, c); if (c.scorekeeper === 'a' && b.phase === 'deal' && n.phase === 'pick' && n.turn.drawer === 'a') { n = U.clone(n); n.turn.seeds[id] = U.randId(16); n.turn.pub = S.publicValue(n.turn.seeds); } return n; };
    at(sim, 'pick', 'a'); sim.step(800); DP.game.reduce = real;
    ok(shown(sim), 'one more random value in the deal, ' + (id === 'a' ? 'from the drawer itself' : 'from nobody at the table'), seen(sim));
  }
  sim = start(); sim.bots.pick = false; at(sim, 'pick', 'a');
  poke(sim, (b) => { b.used = Array.from({ length: deck.n }, (_, i) => i).filter((i) => ![10, 20, 30, 40, 50, 60].includes(i)); });
  ok(shown(sim), 'all other words listed as used', seen(sim));

  // teams after the last turn, and between two turns
  const swap = (n) => { n.teams.a = 1 - n.teams.a; const o = Object.keys(n.teams).find((i) => i !== 'a' && n.teams[i] === n.teams.a); n.teams[o] = 1 - n.teams[o]; n.moved = ['a', o]; };
  for (const to of ['slides', 'deal']) {
    sim = start({ teams: true }); at(sim, 'reveal', 'a'); sim.lying = true;
    DP.game.reduce = (b, ev, c) => { let n = real(b, ev, c); if (c.scorekeeper === 'a' && b.phase === 'reveal' && n.phase === to && !sim.did) { sim.did = true; n = U.clone(n); swap(n); } return n; };
    sim.until(() => sim.did, 4000); sim.step(800); DP.game.reduce = real;
    ok(shown(sim, ['b', 'c', 'd']), 'players moved to the other team ' + (to === 'slides' ? 'after the last turn' : 'between two turns, with even teams'), seen(sim, ['b', 'c', 'd']));
  }

  // hearts
  sim = start(); at(sim, 'slides'); const own = sim.board('a').gallery.find((g) => g.drawer === 'a').no;
  poke(sim, (b) => { b.favs.a = own; b.favs.zz1 = own; b.favs.zz2 = own; });
  ok(shown(sim) && !(GG.crown(sim.board('b')) || {}).votes, 'a heart for its own drawing and two from nobody: shown, and none of them counts', [seen(sim), GG.crown(sim.board('b'))]);
  sim = start(); at(sim, 'slides'); poke(sim, (b) => { b.favs.zz1 = own; }); sim.step(16000); ok(shown(sim), 'a heart from nobody alone', seen(sim));

  // every turn for itself
  sim = start(); at(sim, 'reveal', 'a');
  DP.game.reduce = (b, ev, c) => { const n = real(b, ev, c); if (c.scorekeeper === 'a' && n.phase === 'deal' && b.phase !== 'deal') { n.turn.drawer = 'a'; n.turn.commit = b.commits.a || null; } return n; };
  sim.until(() => sim.board('b').turn && sim.board('b').turn.no === 2, 900); sim.step(500); DP.game.reduce = real;
  ok(shown(sim), 'more turns to draw than were agreed', seen(sim));

  // a word tried after the other by a machine: the drawer's device takes a few at once, then one every three seconds
  sim = start(); sim.bots.guess = {}; at(sim, 'draw', 'a'); const n0 = sim.bot('c'), t0 = sim.p('c').view().msLeft;
  for (let i = 0; i < 100; i++) { n0.guess('zq' + i); sim.step(100); }
  const judged = n0.guesses.filter((g) => g.r).length, spent = (t0 - sim.p('c').view().msLeft) / 1000;
  ok(sim.bot('a').pace.c <= 3 + spent / 3 + 0.4 && sim.bot('a').pace.c >= 5, 'a machine that sends ten guesses a second gets one judged every three seconds', [sim.bot('a').pace, judged, spent]);
  // a false "I sent no such guess" costs only the player who says so
  sim = start(); sim.bots.guess = { b: 30000, c: 25000 }; at(sim, 'reveal', 'a'); const full = U.clone(sim.board('b').scores);
  sim.p('c').send({ t: 'protest', key: sim.board('c').turn.key, ghost: true }); sim.step(1500);
  ok(sim.board('b').scores.b === full.b && sim.board('b').scores.c === 0 && sim.board('b').scores.a === 30 && !shown(sim, ['a']) && !shown(sim, ['b']), 'a false objection: that player\'s own points go, nobody else\'s guess is touched, and no copy is accused', [full, sim.board('b').scores, seen(sim, ['a', 'b'])]);
}

// ---- small rules the earlier version tested ----
{
  const sim = room(['a', 'b', 'c']); sim.lying = true; sim.step(3000);      // a's device gives verdicts by hand
  sim.p('a').send({ t: 'cfg', k: 'ms', v: 20000 }); sim.p('a').send({ t: 'start' });
  sim.until(() => sim.board('a').phase === 'draw');
  const key = sim.board('a').turn.key;
  sim.bot('b').guess('something');
  sim.p('a').send({ t: 'v', key, to: 'b', n: 1, r: 'hit' }); sim.bot('a').judged.b = 'hit'; sim.step(800);
  const p1 = sim.board('c').turn.hits[0].pts;
  sim.p('a').send({ t: 'v', key, to: 'b', n: 2, r: 'hit' }); sim.p('a').send({ t: 'v', key, to: 'zz', n: 1, r: 'hit' }); sim.step(800);
  ok(sim.board('c').turn.hits.length === 1 && sim.board('c').turn.hits[0].pts === p1, 'the same player is not scored twice; someone who is not in the round cannot score', sim.board('c').turn.hits);
  // the drawer's device lists c as having guessed it; c sent no guess: c's copy objects and the turn scores nothing
  sim.p('a').send({ t: 'v', key, to: 'c', n: 1, r: 'hit' }); sim.bot('a').judged.c = 'hit'; sim.step(1500);
  ok(!sim.board('b').turn.foul && sim.board('b').turn.struck.join() === 'c' && sim.board('b').turn.hits.map((h) => h.id).join() === 'b' && sim.bot('c').warn === 'ghost', 'a hit nobody guessed: the player listed objects, and that one hit goes', sim.board('b').turn);
  sim.until(() => sim.board('a').turn.key !== key || sim.board('a').phase === 'over', 600);
  ok(sim.board('a').scores.a === 30 && sim.board('a').scores.b === p1 && sim.board('a').scores.c === 0, 'and no points were given for it, to the player or to the drawer; the other right guess keeps its points', sim.board('a').scores);
  const s2 = room(['a', 'b']); s2.step(3000); s2.p('a').send({ t: 'cfg', k: 'ms', v: 20000 }); s2.p('a').send({ t: 'start' });
  s2.until(() => s2.board('a').phase === 'reveal' && s2.board('a').turn.done, 400);
  ok(s2.board('b').turn.end === 'time' && s2.board('b').turn.ok && s2.board('b').turn.drawerPts === 0 && s2.board('b').scores.a === 0 && s2.board('b').scores.b === 0, 'time up with no right guess: the word is shown, nobody scores', s2.board('b').turn);
  const one = room(['a']); one.step(3000); one.p('a').send({ t: 'start' }); one.step(800);
  ok(one.board('a').phase === 'lobby', 'one person cannot start');
  ok(DP.turnsWanted(5, false) === 4 && DP.turnsWanted(6, false) === 6, 'Telephone with five: four steps, nobody gets their own chain back');
  ok(DP.turnsWanted(4, false) === 4 && DP.turnsWanted(30, false) === 6 && DP.turnsWanted(2, false) === 2 && DP.turnsWanted(3, false) === 4 && DP.turnsWanted(2, true) === 3, 'Telephone: 4 people 4 steps; 30 people capped at 6');
  const tb = DP.start([{ id: 'a' }, { id: 'b' }], { rng: Math.random });
  ok(tb.chains[0].links[0].wi >= 0 && DP.wordIn(tb.chains[0].links[0].wi, 'ru') && DP.applyIntents(tb, { a: { kind: 'draw', ref: 'x' }, b: { kind: 'draw', ref: 'x' } }).turn === 1, 'Telephone: the first word has its pack number, so each person reads it in their language');
  const t2 = DP.applyIntents(tb, { a: { kind: 'draw', ref: 'x' }, b: { kind: 'draw', ref: 'x' } });
  ok(DP.applyIntents(t2, { a: { kind: 'word', word: '  ' }, b: { kind: 'word', word: 'x' } }) === null && DP.applyIntents(t2, { a: { kind: 'word', word: 'hat' }, b: { kind: 'word', word: 'x' } }).phase === 'results', 'Telephone: a blank word is refused; two players end on a guess');
  ok(GG.judge({ all: ['cat'], en: ['cat'] }, 'ca') === 'no', '"ca" is not "cat"');
}

// ---- two answers in one guess ----
{
  const J = (en, g) => { const i = DP.PACK.findIndex((w) => w[0] === en); return GG.judge(i < 0 ? { all: [en], en: [en] } : { all: DP.answers(i), en: DP.answers(i, 'en') }, g); };
  const not = [['soap', 'soap opera'], ['handshake', 'no handshake'], ['handshake', 'not a handshake'], ['cat', 'cat dog'], ['dog', 'cat dog'], ['banana', 'banana orange'], ['cherry', 'cherries dog'], ['rocket', 'Rakete Hund'], ['rocket', 'ракета кот'], ['question mark', 'question mark banana'], ['question mark', 'no question mark']];
  ok(not.every(([a, g]) => ['close', 'many'].includes(J(a, g))), 'a second answer, a no or another thing beside the word is no right guess, and is told to its sender only', not.map(([a, g]) => [g, J(a, g)]));
  const fine = [['rocket', 'red rocket'], ['rocket', 'I think it is a rocket'], ['cat', 'two cats'], ['cat', 'orange cat'], ['cat', 'el gato negro'], ['cat', 'eine schwarze Katze'], ['rocket', 'красная ракета'], ['sleeping', 'man sleeping'], ['walking the dog', 'a man walking the dog'], ['snowman', 'snow man'], ['house', "it's a big house"], ['teddy bear', 'brown teddy bear']];
  ok(fine.every(([a, g]) => J(a, g) === 'hit'), 'a colour, a size, a number or who is in the picture does no harm', fine.map(([a, g]) => [g, J(a, g)]));
  const d = GG.deck({ level: 0, deck: null }), lamp = DP.PACK.findIndex((w) => w[0] === 'lamp'), W = (g) => GG.verdict(d, GG.group(d, GG.shapes(d, lamp, 'en', []), []), lamp, g);
  ok(W('cat dog') === 'many' && W('hot dog') === 'no' && W('spider') === 'no', 'two answers in one guess are sent back also when both are wrong, so the reply tells nothing', [W('cat dog'), W('hot dog')]);
}

// ---- a short list of our own in a long game ----
{
  const words = ['volcano', 'lighthouse', 'robot', 'rainbow', 'treasure map', 'snail', 'rocket', 'pirate ship', 'cactus', 'igloo', 'dragon', 'windmill', 'anchor', 'candle', 'bridge', 'castle', 'pumpkin', 'zebra', 'ladder', 'helmet', 'kettle', 'violin', 'garden', 'planet', 'magnet', 'pillow', 'basket', 'parrot', 'tunnel', 'mirror'];
  let again = 0, dead = 0, twice = 0;
  for (const n of [10, 12, 30]) {
    const list = words.slice(0, n), h = GG.listHash(list); DP.decks[h] = list; const d = GG.deck({ deck: { hash: h } });
    for (let g = 0; g < 60; g++) {
      const used = [];
      for (let turn = 0; turn < 36; turn++) {
        const c = GG.candidates(d, 'n' + g + '.' + turn, 'p', used, []); if (new Set(c).size !== 6) twice++;
        c.forEach((i) => { if (used.length <= n - 6 && used.includes(i)) again++; if (!Object.keys(GG.shapes(d, i, 'x', used)).length) dead++; if (used[used.length - 1] === i) again++; });
        used.push(c[(g + turn) % 3]);
      }
    }
    delete DP.decks[h];
  }
  ok(!again && !dead && !twice, 'lists of 10, 12 and 30 words over 36 turns: six different words each time, no used word while others are left, and every one has a clue', [again, dead, twice]);
}

// ---- a word opened early, a copied box ----
{
  // the scorekeeper ends the turn at once, with a few seconds on the shared clock
  const sim = room(['a', 'b', 'c']); sim.step(3000); sim.p('a').send({ t: 'cfg', k: 'ms', v: 45000 }); sim.p('a').send({ t: 'start' });
  sim.until(() => sim.board('a').phase === 'draw' && sim.board('a').turn.drawer !== 'a', 1500); sim.lying = true;
  const real = GG.reduce, dr = sim.board('a').turn.drawer; let op = null;
  DP.game.reduce = (b, ev, c) => {
    if (c.scorekeeper === 'a' && ev.t === 'poke') { const n = U.clone(b); n.phase = 'reveal'; n.turn.end = 'time'; n.clock = { id: 'rev' + b.turn.key, ms: 4000 }; return n; }
    if (ev.t === 'reveal') op = ev;
    return real(b, ev, c);
  };
  sim.p('a').send({ t: 'poke' }); sim.step(4600); DP.game.reduce = real;
  ok(!op && !sim.bot(dr).opened[sim.board('a').turn.key] && sim.board('b').turn.foul === 'noreveal', 'a scorekeeper ends the turn early: the drawer goes by its own clock, the word stays closed and nobody scores', [!!op, sim.board('b').turn.foul]);
  // a player names another one's box key as its own and sends that one's boxed right guess again
  const s = room(['a', 'b']); s.lying = true; s.step(1500); const c = s.join('c'); c.ident.boxPk = s.p('b').ident.boxPk; s.step(3500); s.bot('c').guesserStep = () => {};
  s.p('a').send({ t: 'cfg', k: 'ms', v: 45000 }); s.p('a').send({ t: 'start' }); s.until(() => s.board('a').phase === 'draw' && s.board('a').turn.drawer === 'a', 900);
  s.bot('b').guess(s.bot('a').word()); s.step(500); const row = s.p('b').get('ink', 'g:b'); c.put('ink', 'g:c', { key: row.key, w: row.w, list: row.list }); s.step(1500);
  const h = s.board('a').turn.hits.map((x) => x.id).join(); ok(!!s.p('a').open('c', row.list[0].b) && h === 'b', 'a boxed guess sent again by another player counts for nobody but its maker', h);
}

// ---- right for two words at once; four guesses at once; the drawer goes by what it knows itself ----
{
  const d = GG.deck({ level: 3, deck: null }), at = (w) => { for (let i = 0; i < d.n; i++) if (d.text(i, 'en') === w) return i; }, el = at('elephant on a swing'), cow = at('cow on the moon'), all = Array.from({ length: d.n }, (_, i) => i);
  const g = 'elephantes swinges cowes moones', rp = GG.reply(d, all, g);
  ok(GG.judge(d.answers(el), g) === 'hit' && GG.judge(d.answers(cow), g) === 'hit' && !rp.hit.length && !rp.close.length && GG.verdict(d, all, el, g) === 'many' && GG.verdict(d, all, cow, g) === 'many' && GG.verdict(d, all, at('banana phone') || 0, g) === 'many', 'a guess that is right for two words is right for none of them, and the reply is the same for every word', rp);
  let two = 0; for (let i = 0; i < d.n; i++) for (let j = i % 7; j < d.n; j += 7) if (i !== j) { const x = (k) => GG.words(d.text(k, 'en')).map((w) => w + 'es').join(' '); if (GG.reply(d, [i, j], (x(i) + ' ' + x(j)).slice(0, 40)).hit.length > 1) two++; }
  ok(!two, 'no pair of words with false plurals is right for both', two);
  const own = GG.reply(d, all, 'cow on the moon'); ok(own.hit.length === 1 && own.hit[0] === cow, 'the word itself is still right');

  const real = GG.reduce, start = () => { const s = room(['a', 'b', 'c']); s.lying = true; s.step(3000); s.p('a').send({ t: 'cfg', k: 'ms', v: 45000 }); s.step(300); return s; };
  const go = (s) => { s.p('a').send({ t: 'start' }); s.until(() => s.board('a').phase === 'draw' && s.board('a').turn.drawer !== 'a', 1500); return s.board('a').turn.drawer; };
  { const s = start(), dr = go(s), me = dr === 'b' ? 'c' : 'b', n = s.bot(dr); for (let i = 0; i < 6; i++) s.bot(me).guess('zq' + i);
    while (s.t - n.choseAt < 2800) s.step(100); ok(n.pace[me] === 3, 'three guesses are judged at once, no fourth before 3 s', n.pace); s.step(1000); ok(n.pace[me] === 4, 'then one more', n.pace); }
  // the scorekeeper ends the turn as "everyone has it", having emptied the table, struck everyone out, or cut the time before the pick
  const how = {
    'with only the drawer left on its list': (n) => { n.turn.end = 'all'; n.players = [n.turn.drawer]; },
    'with every guesser struck out': (n) => { n.turn.end = 'all'; n.turn.struck = n.players.filter((i) => i !== n.turn.drawer); },
    'with one second to draw, set before the pick': (n) => { n.turn.end = 'time'; }
  };
  for (const h in how) {
    const s = start(); let op = null;
    DP.game.reduce = (b, ev, c) => {
      if (ev.t === 'reveal') op = ev;
      if (c.scorekeeper === 'a' && ev.t === 'poke') { const n = U.clone(b); n.phase = 'reveal'; how[h](n); n.clock = { id: 'rev' + b.turn.key, ms: 9000 }; return n; }
      let n = real(b, ev, c); if (c.scorekeeper === 'a' && /one second/.test(h) && n.phase === 'pick') { n = U.clone(n); n.cfg.ms = 1000; } return n;
    };
    const dr = go(s); op = null; s.p('a').send({ t: 'poke' }); s.step(8000); DP.game.reduce = real;
    ok(!op && !s.bot(dr).opened[s.board(dr).turn.key], 'the turn ended early ' + h + ': the word stays closed', s.board(dr).turn);
  }
  // the shared clock turned forward and back: no letter opens early; at half time by the drawer's own clock it does
  { const s = start(); DP.game.reduce = (b, ev, c) => { if (c.scorekeeper === 'a' && (ev.t === 'fwd' || ev.t === 'back')) { const n = U.clone(b); n.clock = { id: 'draw' + b.turn.key + ev.t, ms: ev.t === 'fwd' ? 2000 : 40000 }; return n; } return real(b, ev, c); };
    const dr = go(s); s.p('a').send({ t: 'fwd' }); s.step(900); const early = s.bot(dr).hints; s.p('a').send({ t: 'back' }); s.step(900); DP.game.reduce = real;
    while (s.t - s.bot(dr).choseAt < 23500) s.step(100); ok(early === 0 && s.bot(dr).hints === 1, 'the shared clock turned forward opens no hint early', [early, s.bot(dr).hints]); }
}

// ---- the last clock, a seat that comes back, reactions ----
{
  const start = (names, ms) => { const sim = room(names); sim.step(3000); sim.p('a').send({ t: 'cfg', k: 'ms', v: ms || 80000 }); sim.p('a').send({ t: 'start' }); sim.until(() => sim.board('a').phase === 'draw'); return sim; };
  const left = (sim, id) => sim.p(id).view().msLeft;
  const gone = (sim, id) => { sim.seats = sim.seats.filter((s) => s.id !== id); sim.watching = [id]; sim.pushRoom(); };
  const back = (sim, id) => { sim.watching = []; sim.seats.push({ id, here: 'here' }); sim.pushRoom(); };
  let sim = start(['a', 'b', 'c', 'd']); const w = sim.bot('a').word();
  sim.bot('b').guess(w); sim.step(1000);
  ok(left(sim, 'c') > 60000 && sim.board('c').turn.last == null, 'two players still guess: the clock stays');
  // reactions: only a player who has it; one a second; a number and nothing else
  ok(!sim.bot('c').react(0) && !sim.bot('a').react(0) && sim.bot('b').react(2) && !sim.bot('b').react(1), 'only somebody who has it can react, once a second');
  sim.step(300); let got = ['a', 'c', 'd'].map((id) => sim.bot(id).reactions());
  ok(got.every((x) => x.length === 1 && x[0].id === 'b' && x[0].e === 2) && !sim.bot('c').reactions().length, 'a reaction reaches every screen, once', got);
  const row = sim.p('c').get('ink', 'react:b'); ok(Object.keys(row).sort().join() === 'e,k,n' && !!sim.cols.ink['react:b'].s && sim.cols.ink['react:b'].d.length < 60, 'its row is small and signed', sim.cols.ink['react:b']);
  sim.p('b').put('ink', 'react:b', { k: row.k, n: 99, e: w }); sim.p('c').put('ink', 'react:c', { k: row.k, n: 1, e: 1 }); sim.step(1500);
  ok(!sim.bot('d').reactions().length, 'a word instead of a number, or a reaction from somebody who does not have it, is shown nowhere');
  for (let i = 0; i < 10; i++) { sim.p('b').put('ink', 'react:b', { k: row.k, n: 100 + i, e: 1 }); sim.step(100); sim.bot('d').reactions().forEach(() => got.push(1)); }
  ok(got.length <= 5, 'a device that sends ten in a second is shown once or twice', got.length);
  ok(GG.PICTURES.length === 4 && GG.PICTURES.every((x) => DP.PACK.every((p) => p.indexOf(x) < 0)), 'four pictures');
  // one left: 15 s, on every copy, and the points still count from the turn's own time
  sim.bot('c').guess(w); sim.step(700);
  ok(['a', 'b', 'c', 'd'].every((id) => left(sim, id) <= 15000 && left(sim, id) > 13000) && sim.board('a').turn.last === 'd', 'one player left: the clock goes down to 15 s on every copy, and says who', left(sim, 'd'));
  const real = left(sim, 'd') + sim.board('d').cut, clean = () => Object.keys(sim.tables).every((id) => !sim.bot(id).sealFault && !sim.bot(id).scoreFault);
  sim.bot('d').guess(w); sim.step(600);
  ok(sim.board('a').turn.hits.length === 3 && sim.board('a').turn.hits[2].pts >= GG.guessPts(2, real - 1500, 80000), 'the last one gets the points of the time that was really left', [sim.board('a').turn.hits, real]);
  sim.until(() => sim.board('b').phase === 'draw'); const w2 = sim.bot('b').word(); sim.bot('a').guess(w2); sim.bot('c').guess(w2); sim.step(900);
  const t0 = sim.t; sim.until(() => sim.board('a').phase === 'reveal' && sim.board('a').turn.done, 400);
  ok(sim.board('a').turn.ok && sim.board('a').turn.end === 'time' && sim.t - t0 < 17500 && sim.t - t0 > 12000 && clean(), 'nobody else gets it: the turn ends after those 15 s, the drawer opens the word at once and no screen warns', [sim.t - t0, sim.board('a').turn.end, sim.bot('b').sealFault]);
  // two players: one guesser from the start, so no short clock
  sim = start(['a', 'b']); sim.step(1000); ok(left(sim, 'b') > 70000, 'a game of two keeps its time');

  // the room loses a guesser's seat for 3 s
  sim = start(['a', 'b', 'c']); const w3 = sim.bot('a').word(); sim.step(5000);
  gone(sim, 'c'); sim.step(300); sim.bot('b').guess(w3); sim.step(2500);
  ok(sim.board('a').phase === 'draw' && sim.bot('c').cannotGuess() === '' && sim.bot('c').stillIn(), 'a guesser\'s seat is gone for 3 s while everyone else has it: the turn waits, and the guess box stays');
  back(sim, 'c'); sim.step(400); ok(left(sim, 'a') > 9000, 'the seat is back: the last clock runs for them', left(sim, 'a'));
  sim.bot('c').guess(w3); sim.step(700); ok(sim.board('a').turn.hits.length === 2 && sim.board('a').phase === 'reveal', 'and their guess counts');
  sim.until(() => sim.board('b').phase === 'draw'); gone(sim, 'c'); sim.step(300); sim.bot('a').guess(sim.bot('b').word()); sim.step(3000);
  ok(sim.board('a').phase === 'draw', 'somebody who does not come back'); sim.step(4500);
  ok(sim.board('a').phase === 'reveal' && sim.board('a').turn.end === 'all' && clean(), 'is waited for 6 s, not longer', [sim.board('a').phase, sim.board('a').turn]);
  ok(sim.bot('c').cannotGuess() !== '' && !sim.bot('c').stillIn(), 'after that their own guess box goes too');

  // the room loses the drawer's seat for 3 s
  sim = start(['a', 'b', 'c']); sim.step(4000); const l0 = left(sim, 'b'); gone(sim, 'a'); sim.step(3000);
  ok(sim.board('b').phase === 'draw' && sim.board('b').hold != null && sim.bot('a').stillIn() && sim.bot('a').word(), 'the drawer\'s seat is gone for 3 s: the turn goes on, the drawer keeps the pad and the word');
  back(sim, 'a'); sim.step(500); const l1 = left(sim, 'b');
  ok(sim.board('b').hold == null && Math.abs(l0 - l1 - 3500) < 700, 'the seat is back: the clock shows the time as if nothing had happened', [l0, l1]);
  sim.bot('b').guess(sim.bot('a').word()); sim.step(800); ok(sim.board('c').turn.hits.length === 1 && clean(), 'and guesses count again');
  // "Watch instead" is no lost seat
  sim.p('c').resign(true); gone(sim, 'c'); sim.step(300); ok(!sim.bot('c').stillIn(), '"Watch instead": the guess box goes at once');

  // Telephone: a seat gone for 3 s is not skipped, one that stays away is
  sim = room(['a', 'b', 'c']); sim.step(3000); sim.p('a').send({ t: 'start', game: 'chain' }); sim.step(1000); const seq = sim.board('a').chain.seq, l2 = left(sim, 'a');
  gone(sim, 'c'); ['a', 'b'].forEach((id) => sim.p(id).send({ t: 'td', seq })); sim.step(3000);
  ok(sim.board('a').chain.seq === seq, 'Telephone: everyone else has sent, one seat is gone for 3 s: the step waits');
  back(sim, 'c'); sim.step(300); ok(Math.abs(l2 - left(sim, 'a') - 3300) < 700, 'the seat is back, with its whole time', [l2, left(sim, 'a')]);
  gone(sim, 'c'); sim.step(7000); ok(sim.board('a').chain.seq === seq + 1 && sim.board('a').chain.chains.some((c) => c.links.some((l) => l.skip && l.by === 'c')), 'who stays away for 6 s is skipped');
}

// ---- late joiner, leavers, the drawer leaving, the scorekeeper leaving mid-round ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  sim.p('a').send({ t: 'cfg', k: 'ms', v: 20000 }); sim.p('a').send({ t: 'start' });
  sim.bots.guess = { a: 8000, b: 8000, c: 8000, d: 8000, e: 8000 };
  sim.until(() => sim.board('a').phase === 'draw');
  sim.join('e'); sim.step(2500);
  ok(sim.board('e') && sim.board('e').phase === 'draw' && sim.board('e').players.indexOf('e') < 0 && sim.bot('e').cannotGuess() === 'watch', 'a late joiner watches the turn that is on');
  sim.leave('c'); sim.step(600);
  ok(sim.board('a').phase === 'draw', 'a guesser leaves mid-round: the turn goes on');
  sim.until(() => sim.board('a').phase === 'reveal');
  ok(sim.board('a').turn.end === 'all' && sim.board('a').turn.hits.length === 2, 'and it ends when everyone still here has it (the leaver is not waited for)', sim.board('a').turn);
  sim.until(() => sim.board('a').turn.drawer === 'b' && sim.board('a').phase === 'draw');
  ok(sim.board('a').players.indexOf('e') >= 0 && sim.board('e').turn.seeds.e, 'the late joiner is dealt in at the next round and adds randomness', sim.board('a').players);
  // the drawer leaves mid-round: the seat is kept for a few seconds, then the turn ends
  const drew = sim.board('a').turn.key; sim.leave('b'); sim.step(4000);
  ok(sim.board('a').phase === 'draw' && sim.board('a').turn.key === drew && sim.board('a').hold != null, 'the drawer is gone: the turn waits a few seconds for the seat to come back');
  sim.step(2800);
  ok(sim.board('a').phase === 'reveal' && sim.board('a').turn.end === 'left' && sim.board('a').turn.hits.length === 0, 'the drawer leaves: the turn ends, nobody scores');
  sim.until(() => sim.board('a').turn.drawer === 'd' && sim.board('a').phase === 'draw');
  // the scorekeeper (a) leaves mid-round, with a guess in flight
  const pre = JSON.stringify(sim.board('d').scores);
  sim.leave('a');
  sim.until(() => sim.board('d').phase === 'reveal' && sim.board('d').turn.done, 400);
  ok(sim.p('d').view().scorekeeper === 'd' && sim.board('d').turn.ok && sim.board('d').turn.hits.length === 1, 'the scorekeeper leaves mid-round: the next one carries the turn to its reveal', [sim.p('d').view().scorekeeper, sim.board('d').turn]);
  ok(JSON.stringify(sim.board('d').scores) !== pre, 'and the scores go on');
  sim.until(() => sim.board('d').phase === 'over', 3000);
  ok(sim.board('e').phase === 'over' && sim.board('e').gallery.some((g) => g.drawer === 'e'), 'the game ends; the late joiner drew too', [sim.board('e').phase, sim.board('d').phase, sim.p('e').view().term, sim.p('d').view().term]);
  // the last one still to draw leaves: the game ends, it does not wait for them
  const s5 = room(['a', 'b', 'c']); s5.step(3000); s5.p('a').send({ t: 'cfg', k: 'ms', v: 20000 }); s5.p('a').send({ t: 'start' });
  s5.bots.guess = { a: 15000, b: 15000, c: 15000 };
  s5.until(() => s5.board('a').turn && s5.board('a').turn.no === 2 && s5.board('a').phase === 'draw', 2000);
  s5.leave('c'); s5.until(() => s5.board('a').phase === 'over', 400);
  ok(s5.board('a').phase === 'over' && !s5.board('a').note && s5.board('a').gallery.length === 2 && s5.board('b').phase === 'over', 'the last player still to draw leaves: the game ends with its final score instead of waiting', [s5.board('a').phase, s5.board('a').note]);
  // down to one player
  const s2 = room(['a', 'b', 'c']); s2.step(3000); s2.p('a').send({ t: 'cfg', k: 'ms', v: 20000 }); s2.p('a').send({ t: 'start' });
  s2.until(() => s2.board('a').phase === 'draw'); s2.leave('b'); s2.leave('c'); s2.step(12000);
  ok(s2.board('a').phase === 'over' && s2.board('a').note === 'few', 'left alone: the game says so and stops', [s2.board('a').phase, s2.board('a').note]);
  // the drawer is away 15 s
  const s3 = room(['a', 'b', 'c']); s3.step(3000); s3.p('a').send({ t: 'cfg', k: 'ms', v: 80000 }); s3.p('b').send({ t: 'start' });
  s3.until(() => s3.board('b').phase === 'draw'); s3.freeze('a'); s3.step(16500);
  ok(s3.board('b').turn.end === 'left' || s3.board('b').turn.drawer !== 'a', 'a drawer away for 15 s ends the turn like one who left', s3.board('b').turn);
  // a player reloads and loses the seat for a moment: back at the table with their own points, dealt in once
  const s6 = room(['a', 'b', 'c']); s6.step(3000); s6.p('a').send({ t: 'cfg', k: 'ms', v: 20000 }); s6.p('a').send({ t: 'cfg', k: 'laps', v: 2 }); s6.p('a').send({ t: 'start' });
  s6.bots.guess = { a: 15000, b: 15000, c: 15000 };
  s6.until(() => s6.board('a').turn && s6.board('a').turn.no === 2 && s6.board('a').phase === 'draw', 2000);
  const had = s6.board('a').scores.c; s6.leave('c'); delete s6.botOf.c; s6.step(2500); s6.join('c'); s6.step(4000);
  ok(had > 0 && s6.board('c') && s6.board('c').scores.c >= had && s6.board('c').players.filter((x) => x === 'c').length === 1, 'a player who reloads and gets a seat again has their own points and is at the table once', [had, s6.board('c') && s6.board('c').scores, s6.board('a').players]);
  s6.until(() => s6.board('a').turn && s6.board('a').turn.drawer === 'c' && s6.board('a').phase !== 'deal', 1500);
  ok(s6.board('a').turn.drawer === 'c', 'and still draws when it is their turn');
  // the drawer's device restarts: the new copy holds no secret and gives the turn up
  const s4 = room(['a', 'b', 'c']); s4.step(3000); s4.p('a').send({ t: 'cfg', k: 'ms', v: 80000 }); s4.p('b').send({ t: 'start' });
  s4.until(() => s4.board('b').phase === 'draw'); s4.reload('a'); delete s4.botOf.a;
  s4.until(() => s4.board('b').turn.end === 'forfeit' || s4.board('b').turn.drawer !== 'a', 200);
  ok(s4.board('b').turn.end === 'forfeit' || s4.board('b').turn.drawer !== 'a', 'a drawer whose device restarted gives the turn up; no secret goes to the new key');
}

// ---- teams ----
{
  const sim = room(['a', 'b', 'c', 'd', 'e']); sim.step(3000);
  sim.p('a').send({ t: 'cfg', k: 'mode', v: 'teams' }); sim.p('a').send({ t: 'cfg', k: 'ms', v: 20000 }); sim.step(800);
  ok(JSON.stringify(Party.teams.sizes(sim.board('a').teams, 2)) === '[3,2]', 'teams are balanced automatically', sim.board('a').teams);
  sim.p('a').send({ t: 'team', team: 1 }); sim.step(800);
  ok(sim.board('b').teams.a === 1, 'a player moves themselves to the other team');
  sim.bots.guess = { a: 9000, b: 9000, c: 9000, d: 9000, e: 9000 };
  sim.p('a').send({ t: 'start' });
  sim.until(() => sim.board('a').phase === 'draw');
  const first = sim.board('a').turn.drawer;
  sim.until(() => sim.board('a').phase === 'draw' && sim.board('a').turn.no === 2);
  ok(sim.board('a').teams[first] !== sim.board('a').teams[sim.board('a').turn.drawer], 'the teams take turns to draw');
  sim.until(() => sim.board('a').phase === 'over', 4000);
  const st = GG.standing(sim.board('c'));
  ok(st.teams.length === 2 && st.teams[0].pts >= st.teams[1].pts && st.teams[0].members.length + st.teams[1].members.length === 5, 'the final score has a team standing', st.teams);
  // too few for teams: start does nothing
  const s2 = room(['a', 'b', 'c']); s2.step(3000); s2.p('a').send({ t: 'cfg', k: 'mode', v: 'teams' }); s2.p('a').send({ t: 'start' }); s2.step(1000);
  ok(s2.board('a').phase === 'lobby', 'teams need four players');
}

// ---- a custom list ----
{
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  const list = GG.parseList('volcano\nlighthouse\nrobot\nrainbow\ntreasure map\nsnail\nrocket\npirate ship\ncactus\nigloo\ndragon\nwindmill').words;
  const hash = GG.listHash(list); DP.decks[hash] = list;
  sim.p('b').send({ t: 'cfg', k: 'deck', v: { hash, n: list.length, name: 'Ours' } }); sim.p('b').send({ t: 'cfg', k: 'ms', v: 20000 }); sim.p('b').send({ t: 'start' });
  sim.bots.guess = { a: 9000, b: 9000, c: 9000 };
  sim.until(() => sim.board('a').phase === 'draw');
  ok(list.indexOf(sim.bot('a').word()) >= 0 && (sim.board('b').turn.shapes || {}).x === '~', 'a custom list is drawn from the same private way', [sim.bot('a').word(), sim.board('b').phase, sim.board('b').cfg, sim.board('b').turn]);
  sim.until(() => sim.board('a').phase === 'reveal' && sim.board('a').turn.done);
  ok(sim.board('a').turn.ok && list.indexOf(sim.board('a').gallery[0].word) >= 0, 'and checked at the reveal');
  delete DP.decks[hash];
}

// ---- the drawings get their moment ----
{
  const sim = room(['a', 'b', 'c', 'd']); sim.step(3000);
  for (const id of ['a', 'b', 'c', 'd']) sim.bot(id).inkCount = () => (id === 'c' ? 0 : 5);      // c draws nothing
  sim.p('a').send({ t: 'cfg', k: 'ms', v: 20000 }); sim.p('a').send({ t: 'start' });
  sim.bots.guess = { a: 15000, b: 15000, c: 15000, d: 15000 }; sim.bots.wrong = { d: 'pencil', b: 'zzxq' };
  ok(sim.until(() => sim.board('a').phase === 'slides', 3000), 'after the last turn every drawing is shown once more');
  let bd = sim.board('b');
  ok(bd.gallery[0].wrong && ['pencil', 'castle'].includes(bd.gallery[0].wrong.t) && all(sim, (x) => JSON.stringify(x.gallery) === JSON.stringify(bd.gallery)), 'the best wrong guess is a real word, the same on every copy', bd.gallery[0].wrong);
  ok(bd.slide.list.join() === '1,2,4', 'an empty drawing is not shown', bd.slide);
  const seen = [], tick = () => { const v = Object.keys(sim.tables).map((id) => sim.board(id)); if (v.every((x) => x.phase === 'slides' && x.slide.at === v[0].slide.at) && seen[seen.length - 1] !== v[0].slide.at) seen.push(v[0].slide.at); };
  sim.bot('a').fav(1); sim.bot('b').fav(1); sim.bot('c').fav(4); sim.step(600); tick();
  bd = sim.board('d'); ok(!bd.favs.a && bd.favs.b === 1 && !bd.favs.c, 'a heart for my own drawing, or for one not shown yet, does not count', bd.favs);
  sim.until(() => { tick(); return sim.board('a').phase === 'slides' && sim.board('a').slide.at === 2; }, 200);
  sim.bot('c').fav(4); sim.bot('b').fav(4); sim.step(500);
  ok(sim.board('a').favs.b === 4, 'one heart each: the last tap counts', sim.board('a').favs);
  sim.leave('a');       // the scorekeeper leaves in the middle of it
  ok(sim.until(() => { tick(); return sim.board('d').phase === 'over'; }, 400) && seen.join() === '0,1,2', 'the scorekeeper leaves: the show goes on to the final score, each drawing once, together', seen);
  const cr = GG.crown(sim.board('b')); ok(cr && cr.g.no === 4 && cr.votes === 2, 'the most loved drawing is the drawing of the game', cr);
  ok(GG.crown({ gallery: [{ no: 1, hits: ['x'] }, { no: 2, hits: ['x', 'y'] }, { no: 3, hits: ['x', 'y', 'z'], blank: true }], favs: {} }).g.no === 2, 'without hearts it is the one most people got');
  const many = Array.from({ length: 36 }, (_, i) => ({ no: i + 1, drawer: 'p' + (i % 12), hits: new Array(i % 5).fill('x') })), sl = GG.slideList(many);
  ok(sl.length === GG.SLIDES && new Set(sl.map((no) => many[no - 1].drawer)).size === GG.SLIDES && sl.join() === sl.slice().sort((x, y) => x - y).join() && GG.SLIDES * GG.SLIDE_MIN <= GG.SLIDES_MS, 'with 36 drawings: ten, from ten people, 40 s at most', sl);
  // someone who sat down too late for a turn is not ranked
  const late = U.clone(sim.board('b')); late.players.push('z'); late.scores.z = 0;
  ok(!GG.standing(late).players.some((x) => x.id === 'z') && GG.standing(late).players.length === 4, 'someone who came too late for even one turn is not ranked last with 0 points');
}
{
  // the word inside a sentence, in a real turn: it counts; a list with the word is told to nobody but its sender
  const sim = room(['a', 'b', 'c']); sim.step(3000); sim.p('a').send({ t: 'cfg', k: 'ms', v: 45000 }); sim.p('a').send({ t: 'start' });
  sim.until(() => sim.board('a').phase === 'draw'); const word = sim.bot('a').word(), from = sim.wire.length;
  sim.bot('b').guess('cat dog ' + word + ' bird fish house'); sim.step(1200);
  ok(sim.bot('b').guesses[0].r === 'many' && !sim.board('c').turn.feed.length && !sim.board('c').turn.hits.length && !leaked(sim, sim.bot('a').mine().answers, from).length, 'a list with the word in it: no points, and no shared row or screen shows it', [sim.bot('b').guesses, sim.board('c').turn.feed]);
  sim.bot('b').guess('I think it is a ' + word + '!'); sim.step(1200);
  ok(sim.board('c').turn.hits.length === 1 && !leaked(sim, sim.bot('a').mine().answers, from).length, 'the word in a sentence is a hit, and is not shown', sim.board('c').turn.hits);
}

{
  // an honest game with a late joiner, two leavers (the scorekeeper is one of them) and teams
  let ends = 0;
  for (let k = 1; k < 2; k++) {
    const ids = ['a', 'b', 'c', 'd', 'e'], sim = room(ids); sim.step(3000);
    if (k % 2) sim.p('a').send({ t: 'cfg', k: 'mode', v: 'teams' });
    sim.p('a').send({ t: 'cfg', k: 'ms', v: 20000 }); sim.p('a').send({ t: 'start' });
    ids.forEach((id, i) => { sim.bots.guess[id] = 16000 - i * 900; });
    const phase = ['deal', 'pick', 'draw', 'reveal'][k % 4], no = 1 + (k % 3);
    sim.until(() => { const x = sim.board('b'); return x.phase === phase && x.turn && x.turn.no >= no; }, 1500);
    sim.join('z'); sim.leave(k % 3 === 2 ? 'c' : 'a');
    sim.until(() => sim.board('b').turn && sim.board('b').turn.no >= no + 2, 1500); sim.leave('d');
    if (sim.until(() => { const x = sim.board('b'); if (x.phase === 'slides' && x.slide && !((x.favs || {}).b)) sim.bot('b').fav(x.slide.list[0]); return x.phase === 'over'; }, 5000)) ends++;
  }
  ok(ends === 1, 'an honest team game with a late joiner, two leavers and a new scorekeeper ends', ends);
}

// ---- "That's writing!" ----
{
  const calm = (sim) => Object.keys(sim.tables).every((id) => !sim.bot(id).scoreFault && !sim.bot(id).sealFault);
  const begin = (guess) => { const sim = room(['a', 'b', 'c', 'd']); sim.step(3000); sim.p('a').send({ t: 'cfg', k: 'ms', v: 45000 }); sim.p('a').send({ t: 'start' }); sim.bots.guess = guess || {}; sim.until(() => sim.board('b').phase === 'draw'); return sim; };
  // while it is drawn
  let sim = begin();
  ok(!sim.bot('a').writing() && !sim.bot('a').callWriting(), 'the drawer cannot say it of the own drawing');
  sim.p('a').send({ t: 'writing', key: sim.board('a').turn.key, w: 0 }); sim.step(600); ok(!(sim.board('b').turn.writ || []).length, 'nor by a hand-made message');
  ok(sim.bot('b').writing().need === 2 && sim.bot('b').callWriting() && !sim.bot('b').callWriting(), 'three guess: two of them have to say it, each once'); sim.step(800);
  ok(sim.board('c').phase === 'draw' && sim.board('c').turn.writ.join() === 'b' && sim.bot('b').writing().mine, 'one of three is not enough: the turn goes on', sim.board('c').turn);
  sim.bot('c').callWriting(); sim.step(900);
  ok(all(sim, (x) => x.phase === 'reveal' && x.turn.end === 'writing' && x.turn.done) && Object.values(sim.board('d').scores).every((n) => n === 0), 'the second ends it: nobody scores', sim.board('d').turn);
  ok(sim.until(() => sim.board('b').turn.no === 2, 300) && calm(sim), 'and the next player draws, with no warning on any screen');
  // after the word is shown: the points of that turn go back
  sim = begin({ b: 40000, c: 38000, d: 36000 }); sim.until(() => sim.board('b').phase === 'reveal' && sim.board('b').turn.ok);
  const had = U.clone(sim.board('b').scores); ok(had.a === 90 && had.b > 0, 'everybody read it: points for all', had);
  sim.freeze('d'); sim.bot('b').callWriting(); sim.step(500); sim.bot('c').callWriting(); sim.step(900);
  let x = sim.board('c'); ok(Object.values(x.scores).every((n) => n === 0) && x.gallery.length === 1 && x.gallery[0].blank && x.gallery[0].writ.join() === 'b,c' && x.turn.wrote, 'said while the word is shown: every point of that turn goes back, and it is no drawing of the game', [x.scores, x.gallery]);
  ok(!GG.slideList(x.gallery).length && !GG.crown(x), 'it is not shown again and gets no crown');
  sim.thaw && sim.thaw('d'); sim.step(12000); ok(calm(sim), 'a device that slept through it does not warn either', ['a', 'b', 'c', 'd'].map((id) => [sim.bot(id).scoreFault, sim.bot(id).sealFault]));
  ok(sim.until(() => sim.board('b').phase === 'over' || sim.board('b').turn.no >= 3, 2000) && calm(sim), 'the game goes on in good order');
  // a scorekeeper that invents the votes, or half of them
  const real = GG.reduce;
  for (const [who, what] of [[['c', 'd'], 'two votes'], [['b', 'c'], 'one of the two votes']]) {
    sim = begin({ b: 40000, c: 38000, d: 36000 }); sim.lying = true; sim.until(() => sim.board('b').phase === 'reveal' && sim.board('b').turn.ok); if (what !== 'two votes') { sim.bot('b').callWriting(); sim.step(500); }
    DP.game.reduce = (b, ev, c) => { let n = real(b, ev, c); if (ev.t === 'poke') { who.forEach((id) => { n = real(n, { t: 'writing', from: id, key: n.turn.key, w: 0 }, c); }); } return n; };
    sim.p('b').send({ t: 'poke' }); sim.step(900); DP.game.reduce = real; sim.step(9000);
    ok(sim.board('c').gallery[0].writ && ['c', 'd'].every((id) => sim.bot(id).scoreFault || sim.bot(id).sealFault), 'the scorekeeper invents ' + what + ': every other device warns', ['b', 'c', 'd'].map((id) => [sim.bot(id).scoreFault, sim.bot(id).sealFault]));
  }
  // two at the table: the only guesser decides
  sim = room(['a', 'b']); sim.step(3000); sim.p('a').send({ t: 'start' }); sim.until(() => sim.board('b').phase === 'draw'); ok(sim.bot('b').writing().need === 1, 'with two players the one who guesses decides');
}

// ---- Telephone after a game with points: nothing of it is left to be compared ----
{
  const sim = room(['a', 'b', 'c']); sim.step(3000); sim.p('a').send({ t: 'cfg', k: 'ms', v: 20000 }); sim.p('a').send({ t: 'start' }); sim.bots.guess = { a: 15000, b: 15000, c: 15000 };
  sim.until(() => sim.board('b').phase === 'over', 3000); sim.p('b').send({ t: 'lobby' }); sim.step(500);
  sim.p('c').send({ t: 'start', game: 'chain' }); sim.step(3000);
  const calm = () => Object.keys(sim.tables).every((id) => !sim.bot(id).scoreFault && !sim.bot(id).sealFault);
  ok(sim.board('a').phase === 'play' && calm(), 'Telephone after a game with points: no red line', ['a', 'b', 'c'].map((id) => [sim.bot(id).scoreFault, sim.bot(id).sealFault]));
  sim.p('a').send({ t: 'end' }); sim.step(800); sim.p('a').send({ t: 'start', game: 'guess' }); sim.until(() => sim.board('b').phase === 'reveal' && sim.board('b').turn.done);
  ok(sim.board('b').turn.ok && calm(), 'nor in the game with points after it');
}

// ---- Telephone ----
{
  const sim = room(['a', 'b', 'c']); sim.step(3000);
  sim.p('a').send({ t: 'cfg', k: 'ms', v: 20000 }); sim.p('a').send({ t: 'start', game: 'chain' }); sim.step(1000);
  const c0 = sim.board('b').chain;
  ok(sim.board('b').phase === 'play' && c0.chains.length === 3 && c0.turns === 4 && DP.expectedKind(c0) === 'draw', 'Telephone: three chains, four steps, drawing first', c0.turns);
  for (let step = 0; step < 4; step++) {
    const c = sim.board('a').chain, kind = DP.expectedKind(c);
    for (const id of ['a', 'b', 'c']) {
      if (step === 2 && id === 'c') continue;    // c is too slow once: skipped when the time is up
      if (kind === 'draw') sim.p(id).send({ t: 'td', seq: c.seq }); else sim.p(id).send({ t: 'tw', seq: c.seq, word: 'guess ' + id + step });
    }
    sim.until(() => sim.board('a').phase === 'results' || sim.board('a').chain.seq !== c.seq, 400);
  }
  const fin = sim.board('c');
  ok(fin.phase === 'results' && fin.chain.chains.every((ch) => ch.links.length === 5), 'Telephone runs to the results', fin.chain.chains.map((ch) => ch.links.length));
  ok(fin.chain.chains.some((ch) => ch.links.some((l) => l.skip && l.by === 'c')) && fin.chain.chains[0].links[1].ref, 'someone out of time is skipped; drawings are kept by reference');
  // the chains are told on every screen at once; two people tapping together are one step
  sim.p('a').send({ t: 'next', c: 0, s: 0 }); sim.p('b').send({ t: 'next', c: 0, s: 0 }); sim.step(900);
  ok(all(sim, (x) => x.show.c === 0 && x.show.s === 1), 'the first word is shown on every copy, one step for two taps', sim.board('c').show);
  const tapNext = () => { const s = sim.board('b').show; sim.p('b').send({ t: 'next', c: s.c, s: s.s }); sim.step(500); };
  for (let i = 0; i < 5; i++) tapNext();
  ok(all(sim, (x) => x.show.c === 1 && x.show.s === 0) && !GG.allShown(sim.board('a')), 'then its steps, then the next chain', sim.board('c').show);
  sim.p('b').send({ t: 'start', game: 'guess' }); sim.p('c').send({ t: 'lobby' }); sim.step(600); ok(sim.board('a').phase === 'results', 'a tap on "Play again" before the last chain is told ends nothing');
  sim.p('c').send({ t: 'goto', c: 2 }); sim.step(600); ok(sim.board('a').show.c === 1, 'nobody can jump ahead to a chain not shown yet');
  sim.p('c').send({ t: 'goto', c: 0 }); sim.step(600); ok(all(sim, (x) => x.show.c === 0 && x.show.s === 5), 'going back to one that was shown, on every copy', sim.board('b').show);
  sim.p('c').send({ t: 'goto', c: 1 }); sim.step(600); for (let i = 0; i < 11; i++) tapNext();
  ok(GG.allShown(sim.board('a')) && sim.board('a').show.c === 2 && sim.board('a').show.s === 5, 'and on to the end of the last chain', sim.board('a').show);
  sim.p('b').send({ t: 'start', game: 'guess' }); sim.until(() => sim.board('a').phase === 'pick');
  ok(sim.board('a').cfg.game === 'guess' && sim.board('a').turn, 'from the results anyone can switch to Draw & guess');
}

ok(!falseAlarms.length, 'no honest game in this file ever warned that something settled was changed', falseAlarms.slice(0, 6));
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
