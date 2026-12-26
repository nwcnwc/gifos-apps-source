// Too Close rules. Pure: no page, no platform, no clock. The scorekeeper's copy runs reduce(); every copy
// uses the same helpers to match a guess, to check a reveal and to score, so they all agree.
//
//   setup   every player picks one picture and names it. Only a salted commitment to the names goes on the
//           board, so the owner cannot change the answer later and nobody can read it early.
//   look    one turn per picture: five steps from extremely close to the whole thing. Guesses travel sealed
//           to the owner, whose device matches them and publishes the verdicts.
//   result  the owner opens the commitment; every copy checks it. The owner may accept a near miss.
(function (root) {
  'use strict';
  var TC = root.TC || (root.TC = {});
  var Party = root.Party, S = Party.secrets;

  TC.MIN = 3; TC.MAX = 12;
  TC.STEPS = 5;
  TC.STEP_MS = 9000;          // five steps make the 45 s turn
  TC.SETUP_MS = 120000;
  TC.RESULT_MS = 14000;
  TC.VOID_MS = 5000;
  TC.OBJECT_MS = 10000;       // however late a name is shown, this long is left to correct the list
  TC.GRACE_MS = 2600;         // a guess made on the step before still counts for it this long after the next opens
  TC.PTS = [5, 4, 3, 2, 1];
  TC.OWNER_PTS = 2; TC.OWNER_FROM = 3;
  // A miss the owner counts is worth half its step, rounded up, and nothing to the owner: so a friend cannot be
  // handed a full win, and the owner has nothing to gain either way.
  TC.ptsOf = function (step, counted) { var p = TC.PTS[step - 1] | 0; return counted ? Math.ceil(p / 2) : p; };
  TC.SCALES = [0.1, 0.18, 0.32, 0.58, 1];   // the side of the crop at each step, as a part of the whole picture
  TC.MISS_KEEP = 3;           // wrong guesses kept on the board for each guesser
  TC.TEXT_MAX = 32;
  TC.REST_MS = 2500;          // between two guesses of one player: thinking pays, typing at random does not
  TC.LAST_MS = 45000;         // when only one player is still choosing a picture, no more than this is left
  TC.BURST = 3;               // and this many more may arrive bunched up, on a slow connection
  TC.AFTER_MS = 4000;         // an owner's copy answers a guess again when the board still shows none after this long

  // ---------------------------------------------------------------- the crop ----
  // The square shown at a step, in parts of the whole picture: { x, y, w }. fx, fy is where the close-up starts.
  TC.cropRect = function (step, fx, fy) {
    var w = TC.SCALES[Math.max(1, Math.min(TC.STEPS, step | 0)) - 1];
    function fit(f) { f = +f; if (!(f >= 0 && f <= 1)) f = 0.5; return Math.max(0, Math.min(1 - w, f - w / 2)); }
    return { x: fit(fx), y: fit(fy), w: w };
  };

  // ---------------------------------------------------------------- the match ----
  var SMALL = {};
  ('a an the my your our his her its some this that of on in with and for to at ' +
   'der die das den dem ein eine einen mein meine ' +
   'el la los las un una unos unas mi tu ' +
   'le les une des mon ma').split(' ').forEach(function (w) { SMALL[w] = 1; });
  // Lower case, accents off, ß -> ss.
  TC.fold = function (s) {
    s = String(s == null ? '' : s).toLowerCase();
    try { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) {}
    return s.replace(/ß/g, 'ss');
  };
  // The words that count: split at spaces, hyphens and punctuation; articles dropped.
  TC.words = function (s) {
    var all = TC.fold(s).split(/[\s\-_\/.,!?;:'"()\[\]{}\u3000\u3001\u3002\uff01\uff1f\uff0c]+/).filter(Boolean);
    var content = all.filter(function (w) { return !SMALL[w]; });
    return content.length ? content : all;
  };
  TC.key = function (s) { return TC.words(s).join(''); };
  function latin(w) { return /^[a-z]+$/.test(w); }
  function plural(a, b) {
    if (!latin(a) || !latin(b)) return false;
    if (a.length > b.length) { var t = a; a = b; b = t; }
    return b === a + 's' || b === a + 'es' || (a.slice(-1) === 'y' && b === a.slice(0, -1) + 'ies');
  }
  // How many single slips apart: a letter added, dropped, changed, or two swapped.
  TC.slips = function (a, b) {
    var n = a.length, m = b.length, i, j, d = [], cost;
    if (Math.abs(n - m) > 3) return 4;
    for (i = 0; i <= n; i++) d[i] = [i];
    for (j = 1; j <= m; j++) d[0][j] = j;
    for (i = 1; i <= n; i++) for (j = 1; j <= m; j++) {
      cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[n][m];
  };
  function alphabet(s) { return !/[^\u0000-\u024f\u0400-\u04ff]/.test(s); }      // no "nearly" for signs: one off is another word
  // A typo: one slip in a word of 4 to 7 letters, two in a longer one. Short words must be exact.
  function typo(a, b) {
    var len = Math.max(a.length, b.length);
    return alphabet(a + b) && len >= 4 && TC.slips(a, b) <= (len >= 8 ? 2 : 1);
  }
  // Do two words share a run of four letters or more ("hairbrush" and "toothbrush")?
  function share(a, b) {
    var i, j, k;
    if (!alphabet(a + b)) return false;
    for (i = 0; i + 4 <= a.length; i++) for (j = 0; j + 4 <= b.length; j++) { k = 0; while (k < 4 && a.charAt(i + k) === b.charAt(j + k)) k++; if (k === 4) return true; }
    return false;
  }
  function same(a, g) { return a === g || plural(a, g) || typo(a, g); }
  function matchOne(answer, guess) {
    var A = TC.words(answer), G = TC.words(guess), aj = A.join(''), gj = G.join(''), i, j, used = {}, got = 0, some = 0, len;
    if (!aj || !gj) return 'no';
    if (same(aj, gj)) return 'hit';
    // every word of the answer must be in the guess, in any order; one extra word does no harm
    for (i = 0; i < A.length; i++) {
      for (j = 0; j < G.length; j++) {
        if (used[j]) continue;
        if (same(A[i], G[j])) { used[j] = 1; got++; break; }
      }
    }
    if (got === A.length && G.length <= A.length + 1) return 'hit';
    for (i = 0; i < A.length; i++) for (j = 0; j < G.length; j++) if (A[i].length >= 3 && (same(A[i], G[j]) || share(A[i], G[j]))) some++;
    len = Math.max(aj.length, gj.length);
    if (some > 0 || (alphabet(aj + gj) && len >= 5 && TC.slips(aj, gj) <= 3)) return 'near';
    return 'no';
  }
  // names: every accepted name. Returns 'hit', 'near' (a miss the owner may want to accept) or 'no'.
  TC.match = function (names, guess) {
    var out = 'no', i, r;
    for (i = 0; i < (names || []).length; i++) {
      r = matchOne(names[i], guess);
      if (r === 'hit') return 'hit';
      if (r === 'near') out = 'near';
    }
    return out;
  };
  TC.cleanText = function (s) { return String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '').slice(0, TC.TEXT_MAX); };
  // The names an owner gave, tidied: 1 to 8, no doubles. null when there is no usable name.
  TC.cleanNames = function (list) {
    var out = [], seen = {}, i, s, k;
    if (!Array.isArray(list)) return null;
    for (i = 0; i < list.length && out.length < 8; i++) {
      if (typeof list[i] !== 'string') continue;
      s = TC.cleanText(list[i]); k = TC.key(s);
      if (!k || seen[k]) continue;
      seen[k] = 1; out.push(s);
    }
    return out.length ? out : null;
  };

  // The other everyday names of a thing ("mug": "cup"), for whoever names a photo. The whole name counts, or its last word.
  TC.sameNames = function (name) {
    var all = (root.PARTY_CONTENT && root.PARTY_CONTENT.same) || [], k = TC.key(name), w = TC.words(name), last = w[w.length - 1], out = [];
    if (!k) return out;
    all.forEach(function (g) {
      if (!g.some(function (x) { var y = TC.key(x); return y === k || (w.length > 1 && y === last); })) return;
      g.forEach(function (x) { if (TC.key(x) !== k && out.indexOf(x) < 0) out.push(x); });
    });
    return out.slice(0, 5);
  };
  // ---------------------------------------------------------------- guesses ----
  // A guess is put on the board as a salted commitment the moment it arrives, so its step is fixed by the board and
  // not by the owner's answer. If the owner's answer is wrong, the guesser opens the commitment after the reveal and
  // the rules decide by the words themselves. It names the turn and the player, so nobody can use another's.
  TC.lock = function (key, id, salt, text) { return Party.util.hashId('too-close guess v1', key, id, salt, text).slice(0, 20); };
  TC.opens = function (c, key, id, salt, text) {
    return typeof text === 'string' && typeof salt === 'string' && salt.length >= 22 && salt.length <= 64 && text.length > 0 && text === TC.cleanText(text) && TC.lock(key, id, salt, text) === c;
  };
  // What the commitment to a picture's names covers: the game and the owner too, so that nobody can offer a copy of
  // another player's commitment, and an old one is worth nothing in a new game. key: a game number or a turn key.
  TC.bound = function (key, owner, names) { return [String(key).split('.')[0], owner, names]; };
  // t.g[player]: the guesses in the order they arrived, [number, step, commitment, 0 not answered | 1 wrong | 2 right].
  TC.entry = function (t, id, n) { var l = (t && t.g && t.g[id]) || [], i; for (i = 0; i < l.length; i++) if (l[i][0] === n) return l[i]; return null; };
  // How many guesses one player can have made by now: the pace the screen allows, so a program types no faster.
  TC.pace = function (step, msLeft) { return TC.BURST + Math.floor(Math.max(0, step * TC.STEP_MS - msLeft) / TC.REST_MS); };

  // One guess a picture may be counted by its owner: a near miss, or one made when most of the picture was in view.
  TC.countable = function (t, m) { return !(t.hits || []).some(function (h) { return h.acc; }) && !!(m.near || m.s >= TC.STEPS - 1); };

  // ---------------------------------------------------------------- points ----
  function some(l) { return !!(l && l.length); }
  function disputed(t) { return some(t.protest) || some(t.ghost) || some(t.words); }
  // What a finished turn is worth: { id: points }. Nothing unless the reveal was checked and right.
  TC.score = function (t) {
    var pts = {}, late = 0;
    if (!t || !t.ok || t.gone || t.foul) return pts;
    (t.hits || []).forEach(function (h) {
      pts[h.id] = TC.ptsOf(h.s, h.acc);
      if (h.s >= TC.OWNER_FROM && !h.acc) late++;
    });
    // 2 for each guesser who needed step 3 or later; so nothing if all had it at once, or nobody did
    pts[t.owner] = disputed(t) ? 0 : late * TC.OWNER_PTS;
    return pts;
  };
  function rescore(b) {
    var t = b.turn, old = t.pts || {}, now = TC.score(t), id;
    for (id in old) b.scores[id] = (b.scores[id] | 0) - old[id];
    for (id in now) b.scores[id] = (b.scores[id] | 0) + now[id];
    t.pts = now;
    return b;
  }

  // ---------------------------------------------------------------- the board ----
  TC.init = function () {
    return { phase: 'lobby', gid: 0, players: [], scores: {}, names: {}, ready: {}, order: [], stats: {}, log: [], no: 0, turn: null, note: null };
  };
  TC.holders = function (b) {
    var t = b && b.turn;
    return t && (b.phase === 'look' || (b.phase === 'result' && !t.done)) ? [t.owner] : [];
  };
  function hereIds(ctx) { return ctx.players.filter(function (p) { return p.here; }).map(function (p) { return p.id; }); }
  function names(b, ctx) { ctx.players.forEach(function (p) { if (p.name) b.names[p.id] = String(p.name).slice(0, 24); }); }
  function clock(b, id, ms) { b.clock = { id: id, ms: ms }; }
  function live(b, ctx) { var h = hereIds(ctx); return b.players.filter(function (id) { return h.indexOf(id) >= 0; }); }
  function guessers(b, ctx) { return live(b, ctx).filter(function (id) { return id !== b.turn.owner; }); }
  function blame(t, kind, id) { t[kind] = t[kind] || []; if (t[kind].indexOf(id) < 0) t[kind].push(id); }
  function hit(b, id, step) {
    var t = b.turn;
    t.hits.push({ id: id, s: step });
    t.miss = t.miss.filter(function (x) { return x.id !== id; });
    if (b.phase !== 'look' && t.fun && t.fun.id === id) t.fun = funniest(t.miss);
  }
  function miss(b, id, n, step, text, near) {
    var t = b.turn, m = { id: id, n: n, text: text, s: step, near: near ? 1 : 0 };
    t.miss.push(m);
    if (funnier(m, t.fun)) t.fun = { id: m.id, n: m.n, text: m.text, s: m.s, near: m.near };
    stat(b, id).miss++;
    m = t.miss.filter(function (x) { return x.id === id; });
    if (m.length > TC.MISS_KEEP) {
      // keep the near misses first, then the newest
      m.sort(function (x, y) { return (x.near - y.near) || (x.n - y.n); });
      t.miss.splice(t.miss.indexOf(m[0]), 1);
    }
  }
  function stat(b, id) { return b.stats[id] || (b.stats[id] = { fast: 0, own: 0, miss: 0 }); }

  function start(b, ctx) {
    var ids = hereIds(ctx).slice(0, TC.MAX);
    if (ids.length < TC.MIN) return b;
    b.gid = (b.gid | 0) + 1;
    b.players = ids; b.scores = {}; b.ready = {}; b.order = []; b.stats = {}; b.log = []; b.no = 0; b.turn = null; b.note = null;
    ids.forEach(function (id) { b.scores[id] = 0; });
    names(b, ctx);
    b.phase = 'setup';
    clock(b, 'setup' + b.gid, TC.SETUP_MS);
    return b;
  }
  // The wrong guess worth remembering: the one made when most of the picture was already in view. A near miss
  // is not funny, so it only counts when there is nothing else.
  function funnier(x, y) { return !y || (x.near !== y.near ? x.near < y.near : x.s > y.s); }
  function funniest(list) { var out = null; list.forEach(function (x) { if (funnier(x, out)) out = x; }); return out; }
  // A finished turn goes into the log as plain facts, so that every copy can add the score up again for itself
  // and show the picture with its story on the final screen:
  //   k turn, o owner, v 1 when it counted, h [[id, step, 1 if the owner counted a miss]], p disputed,
  //   n the name, g why it did not count, f [id, text, step] of the best wrong guess
  function closeTurn(b) {
    var t = b.turn, good;
    if (!t || t.logged) return;
    t.logged = 1;
    good = !!(t.ok && !t.gone && !t.foul);
    b.log.push({ k: t.key, o: t.owner, v: good ? 1 : 0, h: good ? t.hits.map(function (h) { return h.acc ? [h.id, h.s, 1] : [h.id, h.s]; }) : [], p: disputed(t) ? 1 : 0,
      n: good && t.rv ? t.rv.names[0] : '', g: good ? '' : t.gone || t.foul || 'cut', f: t.fun ? [t.fun.id, t.fun.text, t.fun.s] : null });
    if (good) {
      t.hits.forEach(function (h) { if (h.s <= 2 && !h.acc) stat(b, h.id).fast++; });
      stat(b, t.owner).own += (t.pts && t.pts[t.owner]) | 0;
    }
  }
  function over(b, note) {
    closeTurn(b);
    b.phase = 'over'; b.note = note || null; b.turn = null; delete b.clock;
    return b;
  }
  function openTurn(b, ctx) {
    var here = hereIds(ctx), owner = null, at;
    // late joiners are dealt in now
    ctx.players.forEach(function (p) {
      if (!p.here || b.players.indexOf(p.id) >= 0 || b.players.length >= TC.MAX) return;
      b.players.push(p.id); b.scores[p.id] = b.scores[p.id] | 0;
    });
    names(b, ctx);
    if (live(b, ctx).length < 2) return over(b, 'few');
    // the next picture whose owner is still here; owners who went are dropped
    while (b.order.length) {
      at = b.order.shift();
      if (here.indexOf(at) >= 0 && b.players.indexOf(at) >= 0 && b.ready[at]) { owner = at; break; }
    }
    if (!owner) return over(b, b.no ? null : 'nophoto');
    b.no = (b.no | 0) + 1;
    b.turn = { no: b.no, key: b.gid + '.' + b.no, owner: owner, c: b.ready[owner], step: 1, g: {}, hits: [], miss: [] };
    delete b.ready[owner]; stat(b, owner).had = 1;
    b.phase = 'look';
    clock(b, 'look' + b.turn.key + '.1', TC.STEP_MS);
    return b;
  }
  function begin(b, ctx) {
    var h = hereIds(ctx);
    b.order = b.players.filter(function (id) { return b.ready[id] && h.indexOf(id) >= 0; });
    return openTurn(b, ctx);
  }
  function nextTurn(b, ctx) {
    closeTurn(b);
    return openTurn(b, ctx);
  }
  // The look is over; the owner now opens the commitment.
  function endLook(b, ctx, why) {
    var t = b.turn;
    t.end = why;
    // only people who were still at the table can have missed it
    t.in = b.players.filter(function (id) { return id !== t.owner && ctx.seated(id); });
    b.phase = 'result';
    clock(b, 'res' + b.turn.key, TC.RESULT_MS);
    return b;
  }
  // The turn is over without a picture that counts: nobody scores.
  function voidTurn(b, why) {
    var t = b.turn;
    t.gone = why; t.done = true; t.hits = [];
    rescore(b);
    b.phase = 'result';
    clock(b, 'void' + t.key, TC.VOID_MS);
    return b;
  }
  function allReady(b, ctx) {
    var l = live(b, ctx);
    return l.length > 0 && l.every(function (id) { return b.ready[id]; });
  }
  function allHit(b, ctx) {
    var g = guessers(b, ctx), t = b.turn;
    return g.length > 0 && g.every(function (id) { return t.hits.some(function (h) { return h.id === id; }); });
  }

  TC.reduce = function (b, ev, ctx) {
    var t = b.turn, from = ev.from, idle = b.phase === 'lobby' || b.phase === 'over', m, i, x;
    switch (ev.t) {
      case 'start':
        if (!idle || !ctx.seated(from)) return b;
        return start(b, ctx);
      case 'lobby':
        if (b.phase !== 'over' || !ctx.seated(from)) return b;
        b.phase = 'lobby'; b.turn = null; delete b.clock;
        return b;
      case 'ready':
        // a commitment to the names of my picture
        if (idle || !ctx.seated(from) || typeof ev.c !== 'string' || ev.c.length < 20 || ev.c.length > 64 || ev.g !== b.gid) return b;
        if (b.phase === 'setup') {
          if (b.players.indexOf(from) < 0) { if (b.players.length >= TC.MAX) return b; b.players.push(from); b.scores[from] = 0; names(b, ctx); }
          b.ready[from] = ev.c;
          if (allReady(b, ctx)) return begin(b, ctx);
          i = live(b, ctx).filter(function (id) { return !b.ready[id]; });
          if (i.length === 1 && i[0] !== from && live(b, ctx).length > 2 && ctx.msLeft > TC.LAST_MS && b.clock.id === 'setup' + b.gid) clock(b, 'setup' + b.gid + 'l', TC.LAST_MS);
          return b;
        }
        // later: a late joiner, or someone who missed the setup, adds a picture to the end of the line
        if ((t && t.owner === from) || b.ready[from] || b.order.indexOf(from) >= 0 || (b.stats[from] && b.stats[from].had)) return b;
        b.ready[from] = ev.c; b.order.push(from);
        return b;
      case 'forfeit':
        // a device that restarted no longer holds its picture
        if (idle) return b;
        delete b.ready[from];
        b.order = b.order.filter(function (id) { return id !== from; });
        if (t && t.owner === from && !t.done) return voidTurn(b, 'forfeit');
        if (b.phase === 'setup' && allReady(b, ctx)) return begin(b, ctx);
        return b;
      case '@people':
      case '@away':
        names(b, ctx);
        if (b.phase === 'setup') {
          if (live(b, ctx).length < 2) return over(b, 'few');
          return allReady(b, ctx) ? begin(b, ctx) : b;
        }
        if (!t || idle) return b;
        if (live(b, ctx).length < 2) return over(b, 'few');
        if ((!ctx.seated(t.owner) || (ev.t === '@away' && ev.id === t.owner)) && !t.done) return voidTurn(b, 'left');
        if (b.phase === 'look' && allHit(b, ctx)) return endLook(b, ctx, 'all');
        return b;
      case '@time':
        if (b.phase === 'setup') return begin(b, ctx);
        if (!t) return b;
        if (b.phase === 'look') {
          // the owner's device is asleep: nobody can be told whether they are right, so the points wait too
          if (hereIds(ctx).indexOf(t.owner) < 0) { t.waits = (t.waits | 0) + 1; clock(b, 'look' + t.key + '.' + t.step + 'w' + t.waits, 2000); return b; }
          if (t.step >= TC.STEPS) return endLook(b, ctx, 'time');
          t.step++;
          clock(b, 'look' + t.key + '.' + t.step, TC.STEP_MS);
          return b;
        }
        if (b.phase === 'result') {
          if (!t.done) { t.done = true; t.foul = 'noreveal'; t.hits = []; rescore(b); clock(b, 'void' + t.key, TC.VOID_MS); return b; }
          return nextTurn(b, ctx);
        }
        return b;
    }
    if (idle || !t || ev.key !== t.key) return b;
    switch (ev.t) {
      case 'g':
        // a guess, as a commitment: its step counts from here on, whatever the owner's device does
        if (b.phase !== 'look' || from === t.owner || b.players.indexOf(from) < 0 || typeof ev.c !== 'string' || ev.c.length !== 20 || !(ev.n > 0) || ev.n !== Math.floor(ev.n)) return b;
        if (t.hits.some(function (h) { return h.id === from; })) return b;
        m = t.g[from] || [];
        if (m.length && m[m.length - 1][0] >= ev.n) return b;
        if (m.length >= TC.pace(t.step, ctx.msLeft)) return b;
        i = t.step;
        if ((ev.s | 0) === t.step - 1 && TC.STEP_MS - ctx.msLeft <= TC.GRACE_MS) i = t.step - 1;
        m.push([ev.n, i, ev.c, 0]);
        t.g[from] = m;
        return b;
      case 'v':
        // the owner's verdict on one guess that is on the board
        if (from !== t.owner || b.phase !== 'look' || ev.to === t.owner || !ctx.seated(ev.to)) return b;
        x = TC.entry(t, ev.to, ev.n);
        if (!x || x[3] || t.hits.some(function (h) { return h.id === ev.to; })) return b;
        if (ev.r === 'hit') {
          x[3] = 2;
          hit(b, ev.to, x[1]);
          return allHit(b, ctx) ? endLook(b, ctx, 'all') : b;
        }
        if (ev.r !== 'no' || typeof ev.text !== 'string') return b;
        x[3] = 1;
        miss(b, ev.to, ev.n, x[1], TC.cleanText(ev.text), ev.near);
        return b;
      case 'reveal':
        if (from !== t.owner || b.phase !== 'result' || t.done) return b;
        t.done = true;
        var nm = TC.cleanNames(ev.names);
        if (!nm || JSON.stringify(nm) !== JSON.stringify(ev.names) || !S.checkValue(t.c, ev.salt, TC.bound(t.key, from, ev.names))) { t.foul = 'commit'; t.hits = []; return rescore(b); }
        t.ok = true; t.rv = { names: nm, salt: ev.salt };
        if (ctx.msLeft < TC.OBJECT_MS) clock(b, 'late' + t.key, TC.OBJECT_MS);
        return rescore(b);
      case 'accept':
        // the owner counts a near miss as right, for the step it was made on
        if (from !== t.owner || b.phase !== 'result' || !t.ok || t.gone) return b;
        for (i = 0; i < t.miss.length; i++) if (t.miss[i].id === ev.to && t.miss[i].n === ev.n) break;
        if (i >= t.miss.length || t.hits.some(function (h) { return h.id === ev.to; })) return b;
        if (!TC.countable(t, t.miss[i])) return b;
        t.hits.push({ id: ev.to, s: t.miss[i].s, acc: 1, text: t.miss[i].text });
        t.miss = t.miss.filter(function (x) { return x.id !== ev.to; });
        if (t.fun && t.fun.id === ev.to && t.fun.n === ev.n) t.fun = funniest(t.miss);   // it was right after all
        return rescore(b);
      case 'open':
        // A guesser opens one of their own guesses because the list is wrong about it. Nothing is taken on trust: the
        // words must fit the commitment that has been on the board since they were typed, and the name decides.
        if (b.phase !== 'result' || !t.ok || from === t.owner) return b;
        x = TC.entry(t, from, ev.n);
        if (!x || !TC.opens(x[2], t.key, from, ev.salt, ev.text)) return b;
        m = t.hits.filter(function (h) { return h.id === from; })[0];
        if (TC.match(t.rv.names, ev.text) === 'hit') {
          // right. The owner loses the picture's points only if their device called it wrong; no answer at all can be
          // a slow connection
          if (x[3] === 1) { blame(t, 'protest', from); stat(b, from).miss--; }
          x[3] = 2;
          if (!m || m.acc || m.s > x[1]) { t.hits = t.hits.filter(function (h) { return h !== m; }); hit(b, from, x[1]); }
        } else if (x[3] === 2) {
          // wrong, and listed as right
          blame(t, 'ghost', from);
          x[3] = 1;
          t.hits = t.hits.filter(function (h) { return h !== m; });
          miss(b, from, ev.n, x[1], ev.text, TC.match(t.rv.names, ev.text) === 'near');
        } else if (x[3] === 1) {
          // wrong, but these are not the words on the board
          t.miss.concat(t.fun || []).forEach(function (y) { if (y.id === from && y.n === ev.n && y.text !== ev.text) { y.text = ev.text; blame(t, 'words', from); } });
        }
        return rescore(b);
    }
    return b;
  };

  // Do the scores on the board add up from the facts on the board? Every copy asks this for itself.
  // Returns '' when they do, 'scores' when they do not.
  TC.audit = function (b) {
    var sum = {}, id, t = b && b.turn, bad = false;
    if (!b || b.phase === 'lobby' || !b.scores) return '';
    function add(pts) { for (var k in pts) sum[k] = (sum[k] | 0) + (pts[k] | 0); }
    // one entry a turn, one turn a player, and only dealt players among the hits, each once and never the owner
    var ks = {}, os = {};
    if ((b.log || []).length > (b.no | 0)) bad = true;
    (b.log || []).forEach(function (e) {
      var hs = {};
      if (!e || ks[e.k] || os[e.o]) { bad = true; return; }
      ks[e.k] = os[e.o] = 1;
      if ((e.h || []).filter(function (x) { return x[2]; }).length > 1) bad = true;      // one counted miss a picture
      (e.h || []).forEach(function (x) { if (hs[x[0]] || x[0] === e.o || b.players.indexOf(x[0]) < 0 || !(x[1] >= 1 && x[1] <= TC.STEPS)) bad = true; hs[x[0]] = 1; });
      if (e && e.v) add(TC.score({ owner: e.o, ok: true, hits: (e.h || []).map(function (x) { return { id: x[0], s: x[1], acc: x[2] }; }), protest: e.p ? [1] : [] }));
    });
    if (t && !t.logged) {
      var now = TC.score(t), had = t.pts || {};
      for (id in now) if ((now[id] | 0) !== (had[id] | 0)) bad = true;
      for (id in had) if ((now[id] | 0) !== (had[id] | 0)) bad = true;
      // each player among the hits once, never the owner, and only with a guess on the board at that step
      var one = {};
      (t.hits || []).forEach(function (h) {
        if (one[h.id] || h.id === t.owner || b.players.indexOf(h.id) < 0 || !((t.g && t.g[h.id]) || []).some(function (x) { return x[1] === h.s && (h.acc || x[3] === 2); })) bad = true;
        one[h.id] = 1;
      });
      add(now);
    }
    for (id in b.scores) if ((b.scores[id] | 0) !== (sum[id] | 0)) bad = true;
    for (id in sum) if ((b.scores[id] | 0) !== (sum[id] | 0)) bad = true;
    return bad ? 'scores' : '';
  };

  // Who was at the table to the end of the look and did not get it.
  TC.missed = function (t) { return (t.in || []).filter(function (id) { return !t.hits.some(function (h) { return h.id === id; }); }); };
  // The first right guess of a logged turn, [id, step], or null. A miss the owner counted comes after real ones.
  TC.first = function (e) {
    var out = null;
    ((e && e.h) || []).forEach(function (h) { if (!out || (out[2] | 0) - (h[2] | 0) > 0 || ((out[2] | 0) === (h[2] | 0) && h[1] < out[1])) out = h; });
    return out;
  };

  // Final standing and the awards: [{ k: 'eagle' | 'disguise' | 'wild', id, ids, n }], two at most. ids: everybody who had as many.
  // Master of Disguise: the picture that was recognized last (nobody before step 3).
  TC.standing = function (b) { return Party.scores.rank(b.scores || {}, b.players || []); };
  TC.awards = function (b) {
    var out = [];
    function best(field) {
      var top = null, n = 0;
      (b.players || []).forEach(function (id) { var v = (b.stats[id] && b.stats[id][field]) | 0; if (v > n) { n = v; top = id; } });
      return top;
    }
    var hide = null, late = 2;
    (b.log || []).forEach(function (e) { var f = e && e.v && TC.first(e); if (f && !f[2] && f[1] > late) { late = f[1]; hide = e.o; } });
    [['eagle', 'fast'], ['disguise', 'own'], ['wild', 'miss']].forEach(function (a) {
      var id = a[0] === 'disguise' ? hide : best(a[1]), n;
      if (!id || out.length >= 2) return;
      n = a[0] === 'disguise' ? late : b.stats[id][a[1]];
      out.push({ k: a[0], id: id, n: n, ids: a[0] === 'disguise' ? [id] : b.players.filter(function (x) { return ((b.stats[x] && b.stats[x][a[1]]) | 0) === n; }) });
    });
    return out;
  };

  TC.game = { id: 'too-close', init: TC.init, reduce: TC.reduce, holders: TC.holders };
})(typeof window !== 'undefined' ? window : globalThis);
