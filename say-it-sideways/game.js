// Say It Sideways rules. Pure: no page, no platform, no clock. The scorekeeper's copy runs reduce(); every
// copy uses the same helpers to work out a card, to check a reveal and to add up the points, so they agree.
//
//   A heat    one dull line, a board of manners (two more than there are speakers, no two alike in sound).
//   A turn    deal -> ready -> speak -> vote -> open -> show
//             deal   the speaker's commitment is locked in; every listener adds a random value that names it
//             ready  the manner follows from the speaker's own nonce and those values: only the speaker's
//                    device can work it out, and the speaker cannot steer it
//             speak  the speaker says the line in that manner
//             vote   each listener commits to one manner (a salted hash that names the listener: a copy is worth nothing)
//             open   the speaker opens the commitment, the listeners open their votes
//             show   every device checks all of it; a listener who was right gets 1, the first of them 1 more, the speaker 1
//                    per listener who was right
//   After the last speaker of a heat
//             best   everyone who heard it taps who said it best, not themselves (a salted hash again)
//             bopen  the votes are opened together
//             encore the most votes: +2, and the line once more in any manner. A tie shares both; when every card has the same
//                    number of votes nobody gets points for it.
//   A manner that was revealed leaves the board and a new one takes its place, so the last speaker is as hard to read as the
//   first. No dealer ever knows a manner that is not their own.
(function (root) {
  'use strict';
  var Party = root.Party, S = Party.secrets;
  var C = root.PARTY_CONTENT || { lines: [], manners: [] };
  var G = root.SIS = {};
  G.id = 'say-it-sideways';
  G.MIN = 3;          // three can start it
  G.MAX = 8;          // two heats of four
  G.HEAT = 4;         // never more than four speakers in a heat
  G.EXTRA = 2;        // the board has two more manners than speakers
  G.ROUNDS = [2, 4, 6];
  G.MS = { deal: 6000, readyFirst: 9000, ready: 6000, speak: 8000, vote: 12000, open: 5000, show: 7000, void: 4500, best: 10000, encore: 11000 };
  G.BEST = 2;         // points for the best performance of a heat
  G.FIRST = 1;        // on top for the first listener who was right
  // The screens stop taking picks when the time they show is over; the scorekeeper closes this much later, so a
  // pick made in the last moment still arrives on a slow connection.
  G.GRACE = 2000;
  // "Done" stands where "I am ready" stood: it takes no tap for this long, so a double tap cannot end the turn.
  G.HOLD = 1500;
  G.lines = C.lines; G.manners = C.manners;
  G.FAMILIES = (function () { var seen = {}, out = []; G.manners.forEach(function (m) { if (!seen[m.f]) { seen[m.f] = 1; out.push(m.f); } }); return out; })();

  // The form of a commitment (see S.commit and S.commitValue).
  function sealed(c) { return typeof c === 'string' && /^[\w-]{32}$/.test(c); }
  function once(id, i, list) { return list.indexOf(id) === i; }
  function has(list, x) { return list.indexOf(x) >= 0; }
  function shuffle(list, rand) {
    var a = list.slice(), i, j, x;
    for (i = a.length - 1; i > 0; i--) { j = Math.floor(rand() * (i + 1)); x = a[i]; a[i] = a[j]; a[j] = x; }
    return a;
  }
  function ints(list, max, cap) {
    var out = [], i, v;
    if (!list || typeof list.length !== 'number') return out;
    for (i = 0; i < list.length && out.length < cap; i++) { v = list[i]; if (typeof v === 'number' && v >= 0 && v < max && Math.floor(v) === v && !has(out, v)) out.push(v); }
    return out;
  }
  function hereIds(ctx) { return ctx.players.filter(function (p) { return p.here; }).map(function (p) { return p.id; }); }
  function active(b, ctx) { return b.players.filter(function (id) { return ctx.here(id) && ctx.seated(id); }); }

  // ---------------------------------------------------------------- helpers every copy shares ----
  // The speaker's card: one of the manners still on the board when the turn opened.
  G.card = function (t, nonce) {
    if (!t || !t.pub || !t.live || !t.live.length) return -1;
    return t.live[S.draw(nonce, t.pub, t.live.length, 1)[0]];
  };
  // A sealed pick or vote names its turn and its player, so nobody can use another player's, or an old one again.
  G.voteValue = function (key, id, m) { return { k: key, p: id, m: m }; };
  // Everything a finished turn claims, worked out again from what is on the board.
  // -> { ok, m, right: [ids], n: opened votes, entry } ; ok false when the reveal does not hold.
  G.judge = function (t) {
    var out = { ok: false, m: -1, right: [], n: 0, entry: null }, ids, i, id, o;
    if (!t || !t.rv || !t.commit || !t.pub) return out;
    if (!S.checkCommit(t.commit, t.rv.salt, t.rv.nonce)) return out;
    if (S.publicValue(t.seeds) !== t.pub) return out;
    out.m = G.card(t, t.rv.nonce);
    if (out.m < 0) return out;
    // each listener once, never the speaker, in the order in which their picks came in
    ids = (t.vo || []).filter(function (id) { return has(t.ls || [], id); }).concat(t.ls || []).filter(function (id, i, l) { return id !== t.sp && once(id, i, l); });
    for (i = 0; i < ids.length; i++) {
      id = ids[i]; o = t.open && t.open[id];
      if (!o || typeof t.votes[id] !== 'string' || !has(t.live, o.m) || !S.checkValue(t.votes[id], o.s, G.voteValue(t.key, id, o.m))) continue;
      out.n += 1;
      if (o.m === out.m) out.right.push(id);
    }
    out.ok = true;
    out.entry = [t.key, t.sp, out.right, out.n];
    return out;
  };
  G.bestValue = function (key, id, w) { return { k: key, p: id, w: w }; };
  // The vote for the best performance, worked out again from the board. Nobody counts for themselves.
  // -> { win: [ids], n: votes of a winner, of: votes opened, by: { id: [who voted] }, entry }
  G.judgeBest = function (e) {
    var out = { win: [], n: 0, of: 0, by: {}, entry: null }, voters = [];
    if (!e) return out;
    e.cards.forEach(function (c) { out.by[c[0]] = []; });
    e.ls.filter(once).forEach(function (id) {
      var o = e.open[id];
      if (!o || typeof e.votes[id] !== 'string' || o.w === id || !out.by[o.w] || !S.checkValue(e.votes[id], o.s, G.bestValue(e.key, id, o.w))) return;
      out.by[o.w].push(id); out.of += 1; voters.push(id);
    });
    e.cards.forEach(function (c) { out.n = Math.max(out.n, out.by[c[0]].length); });
    if (out.n) out.win = e.cards.map(function (c) { return c[0]; }).filter(once).filter(function (id) { return out.by[id].length === out.n; });
    if (out.n) out.entry = [e.key, e.line, e.cards.filter(function (c) { return out.win.indexOf(c[0]) >= 0; }), out.n, out.of, voters, e.cards.length];
    return out;
  };
  // The score follows from two logs alone. Turns: [turn key, speaker, [listeners who were right, the first one first], votes opened].
  // Best performances: [key, line, [[winner, manner]], votes each winner got, votes opened, [who voted], number of cards].
  G.allTied = function (x) { return x[2].length > 1 && x[2].length === x[6]; };
  G.tally = function (log, ids, bests) {
    var sc = {}, i, j, e;
    (ids || []).forEach(function (id) { sc[id] = 0; });
    for (i = 0; i < (log || []).length; i++) {
      e = log[i];
      sc[e[1]] = (sc[e[1]] || 0) + e[2].length;
      for (j = 0; j < e[2].length; j++) sc[e[2][j]] = (sc[e[2][j]] || 0) + 1 + (j ? 0 : G.FIRST);
    }
    (bests || []).forEach(function (x) { if (!G.allTied(x)) x[2].forEach(function (c) { sc[c[0]] = (sc[c[0]] || 0) + G.BEST; }); });
    return sc;
  };
  // Is that turn or vote still being played? Then its line is not in the log yet.
  G.running = function (b, key) { return !!((b.turn && b.turn.key === key && !b.turn.done) || (b.best && b.best.key === key && !b.best.done)); };
  // Does the board's score follow from its log, and does the log say what this copy saw for itself?
  // seen: { turn key: entry or null (a turn that scored nothing) }. -> '' or 'score' | 'log'
  G.audit = function (b, seen) {
    var want = G.tally(b.log, [], b.bests), got = b.scores || {}, k, i, e, at = {};
    for (k in want) if ((got[k] || 0) !== want[k]) return 'score';
    for (k in got) if ((want[k] || 0) !== got[k]) return 'score';
    for (i = 0; i < b.log.length; i++) at[b.log[i][0]] = b.log[i];
    (b.bests || []).forEach(function (x) { at[x[0]] = x; });
    for (k in (seen || {})) {
      if (k.split('.')[0] !== String(b.gid) || G.running(b, k)) continue;
      e = seen[k];
      if (e === null ? !!at[k] : JSON.stringify(at[k] || null) !== JSON.stringify(e)) return 'log';
    }
    return '';
  };
  // Is the running turn or vote one that the rules can deal from this board? The next speaker of the heat, the
  // manners that are left, everybody once; for the best performance one card for each speaker who scored.
  G.dealt = function (b) {
    var t = b.turn, e = b.best, order = (b.heats || [])[b.heat] || [], heat = b.gid + '.' + b.round + '.' + b.heat + '.', spoke;
    if (t && !t.done) {
      if (t.sp !== order[b.at] || !order.every(once) || !t.ls.every(once) || has(t.ls, t.sp) || !t.ls.every(function (id) { return has(b.players, id); })) return false;
      if (b.board.length !== order.length + G.EXTRA || !b.board.every(once)) return false;
      if (JSON.stringify(t.live) !== JSON.stringify(b.board.filter(function (m) { return !has(b.gone, m); }))) return false;
    }
    if (e && !e.done) {
      spoke = b.log.filter(function (x) { return x[0].indexOf(heat) === 0; }).map(function (x) { return x[1]; });
      if (!e.ls.every(once) || JSON.stringify(e.cards) !== JSON.stringify(b.told)) return false;
      if (!e.cards.map(function (c) { return c[0]; }).every(function (id, i, l) { return once(id, i, l) && has(spoke, id); })) return false;
    }
    return true;
  };
  // The awards of the final screen, from the log.
  //   ear      most right guesses            { ids, n }
  //   mystery  the speaker fewest could read, half the picks or less { ids, got, of }
  //   book     the speaker most could read   { ids, got, of }
  //   best     the heats won with the most votes for the best performance, the latest first, two at most
  //            [{ line, cards: [[id, manner]], n, of }]
  G.awards = function (b) {
    var ear = {}, got = {}, of = {}, i, e, out = { ear: null, mystery: null, book: null, best: [] }, most = 0;
    (b.bests || []).forEach(function (x) { most = Math.max(most, x[3]); });
    out.best = (b.bests || []).filter(function (x) { return x[3] === most; }).slice(-2).reverse().map(function (x) { return { line: x[1], cards: x[2], n: x[3], of: x[4] }; });
    for (i = 0; i < b.log.length; i++) {
      e = b.log[i];
      got[e[1]] = (got[e[1]] || 0) + e[2].length; of[e[1]] = (of[e[1]] || 0) + e[3];
      e[2].forEach(function (id) { ear[id] = (ear[id] || 0) + 1; });
    }
    function top(map, sign) {
      var best = null, ids = [], k, v;
      for (k in map) { v = map[k] * sign; if (best === null || v > best) { best = v; ids = [k]; } else if (v === best) ids.push(k); }
      return ids;
    }
    var e1 = top(ear, 1);
    if (e1.length && e1.length <= 2) out.ear = { ids: e1, n: ear[e1[0]] };
    var ratio = {}, k, n = 0, lo = 1, hi = 0;
    for (k in of) if (of[k] > 0) { ratio[k] = got[k] / of[k]; n++; lo = Math.min(lo, ratio[k]); hi = Math.max(hi, ratio[k]); }
    if (n >= 2 && lo < hi) {
      var m = top(ratio, -1), bk = top(ratio, 1);
      if (m.length <= 2 && lo <= 0.5) out.mystery = { ids: m, got: got[m[0]], of: of[m[0]] };
      if (bk.length <= 2) out.book = { ids: bk, got: got[bk[0]], of: of[bk[0]] };
    }
    return out;
  };
  // How a table of n splits into heats: [speakers in heat 1, speakers in heat 2]. Five: four speak, one listens.
  G.split = function (n) {
    if (n >= 6) return [Math.ceil(n / 2), Math.floor(n / 2)];
    return [Math.min(n, G.HEAT)];
  };

  // ---------------------------------------------------------------- the board ----
  G.init = function () {
    return { v: 1, phase: 'lobby', gid: 0, cfg: { rounds: 4 }, scores: {}, log: [], bests: [], best: null, players: [], names: {}, commits: {}, spent: [],
      usedL: [], usedM: [], spoke: {}, round: 0, total: 0, heat: 0, heats: [], at: -1, line: -1, board: [], gone: [], told: [], turn: null, tn: 0 };
  };
  // Who holds a secret now: the speaker, until the reveal is in.
  G.holders = function (b) {
    var t = b && b.turn;
    return t && !t.done && !t.rv && b.phase !== 'show' ? [t.sp] : [];
  };

  function pickLine(b, ctx) {
    var free = [], i;
    for (i = 0; i < G.lines.length; i++) if (!has(b.usedL, i)) free.push(i);
    if (!free.length) { b.usedL = b.line >= 0 ? [b.line] : []; for (i = 0; i < G.lines.length; i++) if (i !== b.line) free.push(i); }
    i = free[Math.floor(ctx.rand() * free.length)];
    b.usedL.push(i);
    return i;
  }
  // n manners, each from another family, none used before tonight while a fresh one is left in its family.
  function pickBoard(b, n, ctx) {
    var by = {}, fams, out = [];
    G.manners.forEach(function (m, i) { (by[m.f] || (by[m.f] = [])).push(i); });
    fams = shuffle(G.FAMILIES, ctx.rand);
    function fresh(f) { return by[f].filter(function (i) { return !has(b.usedM, i); }); }
    fams.sort(function (x, y) { return (fresh(x).length ? 0 : 1) - (fresh(y).length ? 0 : 1); });
    fams.slice(0, n).forEach(function (f) {
      var list = fresh(f);
      if (!list.length) { b.usedM = b.usedM.filter(function (i) { return !has(by[f], i); }); list = by[f]; }
      var i = list[Math.floor(ctx.rand() * list.length)];
      b.usedM.push(i); out.push(i);
    });
    return shuffle(out, ctx.rand);
  }
  // Every manner that was shown leaves the board; one of another sound takes its place.
  function refill(b, ctx) {
    var on = {}, was = {};
    b.board.forEach(function (m) { (has(b.gone, m) ? was : on)[G.manners[m].f] = 1; });
    b.board = b.board.map(function (m) {
      var fams, f, list;
      if (!has(b.gone, m)) return m;
      fams = shuffle(G.FAMILIES, ctx.rand).filter(function (x) { return !on[x]; });
      function fresh(x, all) { return G.manners.map(function (q, i) { return i; }).filter(function (i) { return G.manners[i].f === x && !has(b.gone, i) && (all || !has(b.usedM, i)); }); }
      f = fams.filter(function (x) { return !was[x] && fresh(x).length; })[0] || fams.filter(function (x) { return fresh(x).length; })[0] || fams[0];
      list = fresh(f); if (!list.length) list = fresh(f, true);
      m = list[Math.floor(ctx.rand() * list.length)];
      on[f] = 1; if (!has(b.usedM, m)) b.usedM.push(m);
      return m;
    });
  }
  function setClock(b, name, ms) { b.clock = { id: (b.turn ? b.turn.key : 'g' + b.gid) + ':' + name, ms: ms }; }
  function over(b) { b.phase = 'over'; b.turn = null; b.best = null; delete b.clock; return b; }
  function few(b) { b.phase = 'few'; b.turn = null; b.best = null; b.redo = true; delete b.clock; return b; }

  function startGame(b, ev, ctx) {
    b.gid += 1; b.log = []; b.bests = []; b.round = 0; b.total = b.cfg.rounds; b.spoke = {}; b.redo = false; b.scores = {};
    ints(ev.seenL, G.lines.length, G.lines.length).forEach(function (i) { if (!has(b.usedL, i)) b.usedL.push(i); });
    ints(ev.seenM, G.manners.length, G.manners.length).forEach(function (i) { if (!has(b.usedM, i)) b.usedM.push(i); });
    return startRound(b, ctx);
  }
  function startRound(b, ctx) {
    var ids = hereIds(ctx).slice(0, G.MAX), n = ids.length, sizes, mix, k;
    if (!b.redo) b.round += 1;       // (a round that was over is not played again when too few are left to begin the next)
    b.redo = false;
    if (n < G.MIN) return few(b);
    b.players = ids;
    ids.forEach(function (id) { b.names[id] = ctx.name(id) || b.names[id] || ''; if (b.scores[id] == null) b.scores[id] = 0; if (b.spoke[id] == null) b.spoke[id] = 0; });
    for (k in b.commits) if (!ctx.seated(k)) delete b.commits[k];
    sizes = G.split(n);
    mix = shuffle(ids, ctx.rand);
    // five at the table: the four who have spoken least speak, so the listening turn goes round
    if (n === 5) mix.sort(function (x, y) { return b.spoke[x] - b.spoke[y]; });
    b.heats = sizes.length === 2 ? [mix.slice(0, sizes[0]), mix.slice(sizes[0])] : [shuffle(mix.slice(0, sizes[0]), ctx.rand)];
    b.heat = -1;
    return startHeat(b, ctx);
  }
  function startHeat(b, ctx) {
    b.heat += 1;
    if (b.heat >= b.heats.length) return b.round >= b.total ? over(b) : startRound(b, ctx);
    b.at = -1; b.best = null;
    b.line = pickLine(b, ctx);
    b.board = pickBoard(b, b.heats[b.heat].length + G.EXTRA, ctx);
    b.gone = []; b.told = [];
    return nextTurn(b, ctx);
  }
  function nextTurn(b, ctx) {
    var order = b.heats[b.heat] || [], i, sp, act, c;
    // someone who sat down during the last turn listens from this one (and speaks from the next round)
    ctx.players.forEach(function (p) {
      if (p.here && !has(b.players, p.id) && b.players.length < G.MAX) { b.players.push(p.id); b.names[p.id] = p.name || ''; if (b.scores[p.id] == null) b.scores[p.id] = 0; if (b.spoke[p.id] == null) b.spoke[p.id] = 0; }
    });
    act = active(b, ctx);
    if (act.length < G.MIN) return few(b);
    for (i = b.at + 1; i < order.length; i++) if (ctx.here(order[i]) && ctx.seated(order[i])) break;
    if (i >= order.length) return toBest(b, ctx);
    sp = order[i];
    refill(b, ctx);
    b.tn += 1;
    c = b.commits[sp];
    b.turn = { key: b.gid + '.' + b.round + '.' + b.heat + '.' + i + '.' + b.tn, sp: sp, first: b.at < 0, commit: c && !has(b.spent, c) ? c : null, seeds: {}, pub: null,
      live: b.board.filter(function (m) { return !has(b.gone, m); }), ls: act.filter(function (id) { return id !== sp; }),
      votes: {}, vo: [], open: {}, rv: null, m: -1, right: [], end: '', done: false };
    b.at = i;
    delete b.commits[sp];
    b.phase = 'deal';
    setClock(b, 'deal', G.MS.deal);
    return b;
  }
  // ---- after the last speaker: who said it best? ----
  // The cards are the speakers whose manner was shown. With fewer than two there is nothing to choose.
  function toBest(b, ctx) {
    var t = b.turn, ls;
    if (!t || b.told.length < 2) return startHeat(b, ctx);
    // whoever sat down after the last speaker heard nobody, so they have no vote
    ls = active(b, ctx).filter(function (id) { return id === t.sp || has(t.ls, id); });
    b.best = { key: b.gid + '.' + b.round + '.' + b.heat + '.best.' + b.tn, line: b.line, cards: b.told.map(function (x) { return x.slice(); }), ls: ls, votes: {}, open: {}, said: [], win: [], n: 0, of: 0, done: false };
    b.phase = 'best';
    b.clock = { id: b.best.key, ms: G.MS.best + G.GRACE };
    return bestDone(b, ctx);
  }
  function bestDone(b, ctx) {
    var e = b.best;
    if (!e.ls.every(function (id) { return e.votes[id] || !ctx.here(id) || !ctx.seated(id); })) return b;
    return toBestOpen(b, ctx);
  }
  function toBestOpen(b, ctx) {
    b.phase = 'bopen'; b.clock = { id: b.best.key + ':open', ms: G.MS.open };
    return bestOpened(b, ctx);
  }
  function bestOpened(b, ctx) {
    var e = b.best;
    if (!Object.keys(e.votes).every(function (id) { return e.open[id] || !ctx.here(id) || !ctx.seated(id); })) return b;
    return toEncore(b, ctx);
  }
  function winnersHere(b, ctx) { return b.best.win.filter(function (id) { return ctx.here(id) && ctx.seated(id); }); }
  function toEncore(b, ctx) {
    var e = b.best, j = G.judgeBest(e);
    e.done = true; e.win = j.win; e.n = j.n; e.of = j.of;
    if (j.entry) { b.bests.push(j.entry); b.scores = G.tally(b.log, b.players, b.bests); }
    b.phase = 'encore';
    e.on = winnersHere(b, ctx).length > 0;                 // is there anybody to give the encore?
    b.clock = { id: e.key + ':encore', ms: e.on ? G.MS.encore : G.MS.void };
    return b;
  }
  function encoreDone(b, ctx) {
    var e = b.best, w = winnersHere(b, ctx);
    if (!e.on) return b;
    if (!w.length) { e.on = false; b.clock = { id: e.key + ':gone', ms: G.MS.void }; return b; }
    return w.every(function (id) { return has(e.said, id); }) ? startHeat(b, ctx) : b;
  }
  function listenersHere(b, ctx) { return b.turn.ls.filter(function (id) { return ctx.here(id) && ctx.seated(id); }); }
  function dealDone(b, ctx) {
    var t = b.turn, ls = listenersHere(b, ctx), n = Object.keys(t.seeds).length;
    if (!t.commit || !n || !ls.every(function (id) { return t.seeds[id]; })) return b;
    return toReady(b);
  }
  function toReady(b) {
    var t = b.turn;
    t.pub = S.publicValue(t.seeds);
    b.phase = 'ready';
    setClock(b, 'ready', t.first ? G.MS.readyFirst : G.MS.ready);
    return b;
  }
  function toSpeak(b) { b.phase = 'speak'; setClock(b, 'speak', G.MS.speak); return b; }
  function toVote(b, ctx) {
    b.phase = 'vote'; setClock(b, 'vote', G.MS.vote + G.GRACE);
    return voteDone(b, ctx);
  }
  function voteDone(b, ctx) {
    var t = b.turn, ls = listenersHere(b, ctx);
    if (!ls.every(function (id) { return t.votes[id]; })) return b;
    b.phase = 'open'; setClock(b, 'open', G.MS.open);
    return b;
  }
  function openDone(b, ctx) {
    var t = b.turn;
    if (!t.rv) return b;
    if (!Object.keys(t.votes).every(function (id) { return t.open[id] || !ctx.here(id) || !ctx.seated(id); })) return b;
    return finish(b, 'ok');
  }
  // The end of a turn. 'ok' scores; anything else scores nothing and says why:
  //   left (the speaker went)  forfeit (the speaker's device restarted and lost the secret)
  //   nodeal (no listener added a value in time)  noreveal (the speaker never opened)  foul (the reveal did not hold)
  function finish(b, end) {
    var t = b.turn, j;
    if (end === 'ok') {
      j = G.judge(t);
      if (!j.ok) end = 'foul';
      else { t.m = j.m; t.right = j.right; b.log.push(j.entry); b.gone.push(j.m); b.told.push([t.sp, j.m]); b.scores = G.tally(b.log, b.players, b.bests); }
    }
    t.end = end; t.done = true;
    if (end !== 'left') b.spoke[t.sp] = (b.spoke[t.sp] || 0) + 1;
    b.phase = 'show';
    setClock(b, 'show', end === 'ok' ? G.MS.show : G.MS.void);
    return b;
  }

  G.reduce = function (b, ev, ctx) {
    var t = b.turn, from = ev.from, live = t && !t.done;
    switch (ev.t) {
      case 'cfg':
        if (b.phase === 'lobby' && ctx.seated(from) && ev.k === 'rounds' && has(G.ROUNDS, ev.v)) b.cfg.rounds = ev.v;
        return b;
      case 'start':
        if ((b.phase === 'lobby' || b.phase === 'over') && ctx.seated(from) && hereIds(ctx).length >= G.MIN) return startGame(b, ev, ctx);
        return b;
      case 'lobby':
        if (b.phase === 'over' && ctx.seated(from)) { b.phase = 'lobby'; b.turn = null; delete b.clock; }
        return b;
      case 'end':
        if (b.phase !== 'lobby' && b.phase !== 'over' && has(b.players, from) && ctx.seated(from)) return over(b);
        return b;
      case 'commit':
        // one that was opened before is worth nothing: everybody knows it
        if (!ctx.seated(from) || !sealed(ev.c) || has(b.spent, ev.c)) return b;
        if (live && t.sp === from) { if (!t.commit && b.phase === 'deal') { t.commit = ev.c; return dealDone(b, ctx); } return b; }
        b.commits[from] = ev.c;
        return b;
      case 'seed':
        if (!live || b.phase !== 'deal' || ev.key !== t.key || !t.commit || ev.c !== t.commit || !has(t.ls, from) || !ctx.seated(from) || t.seeds[from]) return b;
        if (typeof ev.r !== 'string' || ev.r.length < 16 || ev.r.length > 64) return b;
        t.seeds[from] = ev.r;
        return dealDone(b, ctx);
      case 'go':
        if (live && b.phase === 'ready' && ev.key === t.key && from === t.sp) return toSpeak(b);
        return b;
      case 'said':
        if (live && b.phase === 'speak' && ev.key === t.key && from === t.sp) return toVote(b, ctx);
        return b;
      case 'vote':
        if (!live || b.phase !== 'vote' || ev.key !== t.key || !has(t.ls, from) || !ctx.seated(from) || t.votes[from]) return b;
        if (!sealed(ev.c)) return b;
        t.votes[from] = ev.c; t.vo.push(from);
        return voteDone(b, ctx);
      case 'open':
        if (!live || b.phase !== 'open' || ev.key !== t.key || !t.votes[from] || t.open[from]) return b;
        if (typeof ev.s !== 'string' || !has(t.live, ev.m) || !S.checkValue(t.votes[from], ev.s, G.voteValue(t.key, from, ev.m))) return b;
        t.open[from] = { m: ev.m, s: ev.s };
        return openDone(b, ctx);
      case 'bvote':
        if (b.phase !== 'best' || ev.key !== b.best.key || !has(b.best.ls, from) || !ctx.seated(from) || b.best.votes[from]) return b;
        if (!sealed(ev.c)) return b;
        b.best.votes[from] = ev.c;
        return bestDone(b, ctx);
      case 'bopen':
        if (b.phase !== 'bopen' || ev.key !== b.best.key || !b.best.votes[from] || b.best.open[from]) return b;
        // a vote for oneself is refused, and so is one that is not what was promised
        if (ev.w === from || !b.best.cards.some(function (c) { return c[0] === ev.w; })) return b;
        if (typeof ev.s !== 'string' || !S.checkValue(b.best.votes[from], ev.s, G.bestValue(b.best.key, from, ev.w))) return b;
        b.best.open[from] = { w: ev.w, s: ev.s };
        return bestOpened(b, ctx);
      case 'bsaid':
        if (b.phase !== 'encore' || ev.key !== b.best.key || !has(b.best.win, from) || has(b.best.said, from)) return b;
        b.best.said.push(from);
        return encoreDone(b, ctx);
      case 'reveal':
        if (!live || b.phase !== 'open' || ev.key !== t.key || from !== t.sp || t.rv) return b;
        if (typeof ev.salt !== 'string' || typeof ev.nonce !== 'string' || !S.checkCommit(t.commit, ev.salt, ev.nonce)) return finish(b, 'foul');
        t.rv = { salt: ev.salt, nonce: ev.nonce };
        b.spent.push(t.commit);
        return openDone(b, ctx);
      case 'forfeit':
        if (live && ev.key === t.key && from === t.sp && !t.rv) return finish(b, 'forfeit');
        return b;
      case '@away':
        if (live && ev.id === t.sp && !t.rv) return finish(b, 'left');
        return b;
      case '@people':
        if (b.phase === 'few') return hereIds(ctx).length >= G.MIN ? startRound(b, ctx) : b;
        if (b.phase === 'best') return bestDone(b, ctx);
        if (b.phase === 'bopen') return bestOpened(b, ctx);
        if (b.phase === 'encore') return encoreDone(b, ctx);
        if (!live) return b;
        if (!ctx.seated(t.sp) && !t.rv) return finish(b, 'left');
        if (b.phase === 'deal') return dealDone(b, ctx);
        if (b.phase === 'vote') return voteDone(b, ctx);
        if (b.phase === 'open') return openDone(b, ctx);
        return b;
      case '@time':
        if (b.phase === 'deal') return t.commit && Object.keys(t.seeds).length ? toReady(b) : finish(b, 'nodeal');
        if (b.phase === 'ready') return toSpeak(b);
        if (b.phase === 'speak') return toVote(b, ctx);
        if (b.phase === 'vote') { b.phase = 'open'; setClock(b, 'open', G.MS.open); return b; }
        if (b.phase === 'open') return finish(b, t.rv ? 'ok' : 'noreveal');
        if (b.phase === 'show') return nextTurn(b, ctx);
        if (b.phase === 'best') return toBestOpen(b, ctx);
        if (b.phase === 'bopen') return toEncore(b, ctx);
        if (b.phase === 'encore') return startHeat(b, ctx);
        return b;
    }
    return b;
  };
})(typeof window !== 'undefined' ? window : globalThis);
