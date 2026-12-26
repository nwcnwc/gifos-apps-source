// Show-Off Showdown rules. Pure: no page, no platform, no clock. The scorekeeper's copy runs reduce();
// every copy uses points() and tally() to re-check the scores for itself.
//
//   fetch   a brief for everyone, 40 s. Each player answers: got one, will describe one from their seat, or nothing.
//   show    3-2-1.
//   call    everyone holds theirs to the camera; everyone taps whom they want to hear from, 10 s.
//   lineup  4 s: the two whom most wanted to hear go up; among equals those who duelled least.
//   plead   the two plead for 15 s each. If one goes, another who has one steps in.
//   vote    everyone else votes, sealed: a commitment first, opened only when the vote is closed.
//   result  winner 4, loser 1, tie 2 each (1 each when nobody voted); every other fetcher 1; 1 for being called at all;
//           voters with the majority 1 when at least two voted.
// Six rounds, then the final score and two awards.
(function (root) {
  'use strict';
  var Party = root.Party, S = Party.secrets;
  var G = root.SOS = {};
  G.id = 'show-off-showdown';
  G.MIN = 3; G.ROUNDS = 6;
  G.FREE = 30;          // what players say they have met never leaves fewer briefs than this to draw from
  G.FETCH_MS = 40000; G.COUNT_MS = 3000; G.HOLD_MS = 5000; G.CALL_MS = 10000; G.LINEUP_MS = 4000; G.PLEAD_MS = 15000;
  G.VOTE_MS = 12000; G.OPEN_MS = 5000; G.RESULT_MS = 12000;
  G.WIN = 4; G.LOSE = 1; G.TIE = 2; G.WALK = 2; G.FETCH = 1; G.MAJORITY = 1; G.CALL = 1; G.CALL_CAP = 1;
  G.LAST_MS = 15000;    // everybody has answered but one: no more than this is left to fetch

  // What a voter seals: the round, the voter and the choice. So a seal of one round says nothing in another, and a seal copied
  // from somebody else's row does not open for the one who copied it.
  G.ballot = function (key, id, choice) { return JSON.stringify([String(key), String(id), choice]); };
  G.briefs = function () { return (root.PARTY_CONTENT && root.PARTY_CONTENT.briefs) || []; };

  // ---- which briefs were used: a string of hex digits, one bit a brief ----
  G.bitHas = function (h, i) { var d = parseInt(String(h || '').charAt(i >> 2) || '0', 16) || 0; return !!(d & (1 << (i & 3))); };
  G.bitSet = function (h, i, n) {
    var len = Math.ceil(n / 4), s = String(h || ''), d;
    while (s.length < len) s += '0';
    d = (parseInt(s.charAt(i >> 2), 16) || 0) | (1 << (i & 3));
    return s.slice(0, i >> 2) + d.toString(16) + s.slice((i >> 2) + 1);
  };
  G.bitCount = function (h, n) { var c = 0, i; for (i = 0; i < n; i++) if (G.bitHas(h, i)) c++; return c; };
  G.bitOr = function (a, b, n) { var out = '', i; for (i = 0; i < n; i++) if (G.bitHas(a, i) || G.bitHas(b, i)) out = G.bitSet(out, i, n); return out || G.bitSet('', 0, n).replace(/./g, '0'); };

  // ---- points: one finished round as the log keeps it ----
  //   { b: brief, k: 'duel' | 'walk' | 'none', d: [a, b], w: lone fetcher, f: [fetchers in the order they answered],
  //     t: [those who described one from their seat], c: { caller: the one they called }, v: { voter: 0 | 1 } }
  G.count = function (e) {
    var n = [0, 0], id;
    for (id in (e.v || {})) if ((e.v[id] === 0 || e.v[id] === 1) && id !== e.d[0] && id !== e.d[1]) n[e.v[id]]++;
    return n;
  };
  // Who was called how often. Only calls for someone who has a thing count, and never one's own.
  G.called = function (e) {
    var n = {}, id, c = (e && e.c) || {};
    for (id in c) if (c[id] !== id && (e.f || []).indexOf(c[id]) >= 0) n[c[id]] = (n[c[id]] | 0) + 1;
    return n;
  };
  // 0 or 1: the winning side; -1: a tie; null: no duel, or nobody voted
  G.winner = function (e) {
    if (!e || e.k !== 'duel') return null;
    var n = G.count(e);
    if (!n[0] && !n[1]) return null;
    return n[0] > n[1] ? 0 : n[1] > n[0] ? 1 : -1;
  };
  G.points = function (e) {
    var pts = {}, w, id, n;
    function add(i, p) { pts[i] = (pts[i] | 0) + p; }
    if (!e || e.k === 'none') return pts;
    n = G.called(e);
    for (id in n) add(id, Math.min(G.CALL_CAP, n[id] * G.CALL));
    if (e.k === 'walk') {
      if (e.w) add(e.w, G.WALK);
      (e.f || []).forEach(function (i) { if (i !== e.w) add(i, G.FETCH); });
      return pts;
    }
    w = G.winner(e);
    if (w === null) { add(e.d[0], G.LOSE); add(e.d[1], G.LOSE); }
    else if (w === -1) { add(e.d[0], G.TIE); add(e.d[1], G.TIE); }
    else { add(e.d[w], G.WIN); add(e.d[1 - w], G.LOSE); }
    (e.f || []).forEach(function (i) { if (i !== e.d[0] && i !== e.d[1]) add(i, G.FETCH); });
    n = G.count(e);
    if ((w === 0 || w === 1) && n[0] + n[1] >= 2) for (id in (e.v || {})) if (e.v[id] === w && id !== e.d[0] && id !== e.d[1]) add(id, G.MAJORITY);
    return pts;
  };
  G.tally = function (log) {
    var scores = {}, id;
    (log || []).forEach(function (e) { var p = G.points(e); for (id in p) scores[id] = (scores[id] | 0) + p[id]; });
    return scores;
  };
  function has(list, x) { return list.indexOf(x) >= 0; }
  // those who have a thing or will describe one, in the order they answered
  G.had = function (t) { return t.got.filter(function (g) { return g.how !== 'none'; }).map(function (g) { return g.id; }); };
  // Is everything in this round something the rules allow? Only players who were dealt in answer, call and vote, once each;
  // the two who go up have a thing and do not vote; an opened vote fits its seal.
  G.legal = function (t) {
    var id, o, seen = {}, had = G.had(t), up = t.duel || [];
    if (t.got.some(function (g) { var bad = !has(t.ps, g.id) || seen[g.id] || !has(['thing', 'tell', 'none'], g.how); seen[g.id] = 1; return bad; })) return 'rules';
    for (id in t.calls) if (!t.pick || !has(t.ps, id) || t.calls[id] === id || !has(had, t.calls[id])) return 'rules';
    if (t.duel && (up.length !== 2 || up[0] === up[1] || !has(had, up[0]) || !has(had, up[1]))) return 'rules';
    for (id in t.commits) if (!t.duel || !has(t.ps, id) || has(up, id)) return 'rules';
    if (t.bad.some(function (x) { return !t.commits[x] || t.open[x]; })) return 'rules';
    for (id in t.open) { o = t.open[id]; if (!t.commits[id] || !o || !S.checkValue(t.commits[id], o.s, G.ballot(t.key, id, o.v))) return 'votes'; }
    return '';
  };
  // Is the round as it was written down the round that was played?
  G.written = function (e, t) {
    var id, tell = t.got.filter(function (g) { return g.how === 'tell'; }).map(function (g) { return g.id; });
    if (!t.end || e.k !== t.end || e.b !== t.brief || String(e.d || '') !== String(e.k === 'duel' ? t.duel : '') || (e.k === 'walk') !== !!e.w ||
        (e.w && !has(e.f, e.w)) || e.f.join() !== G.had(t).join() || e.t.join() !== tell.join()) return 'scores';
    for (id in (e.c || {})) if (t.calls[id] !== e.c[id]) return 'votes';
    for (id in t.calls) if (!e.c || t.calls[id] !== e.c[id]) return 'votes';
    if (e.k !== 'duel') return e.v ? 'votes' : '';
    for (id in e.v) if (!t.open[id] || t.open[id].v !== e.v[id]) return 'votes';
    for (id in t.open) if (e.v[id] === undefined) return 'votes';      // an opened vote was left out
    return '';
  };
  // Do the scores on a board follow from its rounds, and the last finished round from what was played? '' when they do, else what is wrong.
  G.audit = function (b) {
    var want, id, e, t, why;
    if (!b || b.phase === 'lobby') return '';
    // one finished round after the other: in round n there are n - 1 of them, and n once its result is up
    e = b.phase === 'over' ? b.round - b.log.length : 0;
    if (b.turn ? b.log.length !== b.round - (b.phase === 'result' ? 0 : 1) || b.turn.key !== b.gid + '.' + b.round : e !== 0 && e !== 1) return 'history';
    want = G.tally(b.log);
    for (id in want) if ((b.scores[id] | 0) !== want[id]) return 'scores';
    for (id in b.scores) if ((b.scores[id] | 0) !== (want[id] | 0)) return 'scores';
    if (b.turn && (why = G.legal(b.turn))) return why;
    // the last finished round stays on the board in full until the next one is finished
    t = b.phase === 'result' ? b.turn : b.prev; e = b.log[b.log.length - 1];
    if (!e) return t ? 'history' : '';
    if (!t || t.key !== b.gid + '.' + b.log.length) return 'history';
    return (t !== b.turn && G.legal(t)) || G.written(e, t);
  };

  // ---- awards for the final screen: at most two ----
  G.awards = function (log, order) {
    var wins = {}, chair = {}, crowd = {}, legs = {}, wanted = {}, out = [], list;
    function add(m, id) { m[id] = (m[id] | 0) + 1; }
    function best(m, least) {
      var top = null, ids = (order || []).concat(Object.keys(m).filter(function (i) { return (order || []).indexOf(i) < 0; }));
      ids.forEach(function (id) { if ((m[id] | 0) >= least && (top === null || m[id] > m[top])) top = id; });
      return top;
    }
    (log || []).forEach(function (e) {
      var w = G.winner(e), id;
      if (w === 0 || w === 1) { add(wins, e.d[w]); for (id in e.v) if (e.v[id] === w) add(crowd, id); }
      w = G.called(e); for (id in w) wanted[id] = (wanted[id] | 0) + w[id];
      (e.t || []).forEach(function (i) { add(chair, i); });
      if (e.f && e.f.length && (e.t || []).indexOf(e.f[0]) < 0) add(legs, e.f[0]);
    });
    list = [['tongue', wins, 1], ['wanted', wanted, 3], ['chair', chair, 2], ['legs', legs, 2], ['crowd', crowd, 2], ['legs', legs, 1]];
    // two awards for two different people where that is possible
    [true, false].forEach(function (apart) {
      list.forEach(function (a) {
        var id = best(a[1], a[2]);
        if (id && out.length < 2 && !out.some(function (x) { return x.k === a[0] || (apart && x.id === id); })) out.push({ k: a[0], id: id, n: a[1][id] });
      });
    });
    return out;
  };

  // ---------------------------------------------------------------- the board ----
  G.init = function () {
    return { phase: 'lobby', gid: 0, round: 0, players: [], names: {}, scores: {}, log: [], duels: {}, last: null, used: '', turn: null, prev: null, note: null, left: [] };
  };
  // turn.duel: the two who go up; turn.said: who has pleaded; turn.sp: who speaks now; turn.n: how many pleas began;
  // turn.why: how each came up ('room' called, or their 'turn'); turn.out: who gave the place up; turn.sub: the last stand-in
  // turn.ps: the players of this round; turn.picks: who could go up, at each choice (choice 1 fills both places, each later one
  // the place of the one who gave it up); prev: the last finished round, in full
  // the speaker of a plea holds the turn: away for 15 s counts as gone
  G.holders = function (b) { return b && b.phase === 'plead' && b.turn && b.turn.duel ? [b.turn.duel[b.turn.sp]] : []; };

  function hereIds(ctx) { return ctx.players.filter(function (p) { return p.here; }).map(function (p) { return p.id; }); }
  function isHere(ctx, id) { return ctx.players.some(function (p) { return p.id === id && p.here; }); }
  function dealt(b, id) { return b.players.indexOf(id) >= 0; }
  // a finished round is kept until the next one is finished, so that every copy can check what was written down
  function keep(b) { if (b.turn && b.turn.end) b.prev = b.turn; }
  function inDuel(t, id) { return !!(t.duel && (t.duel[0] === id || t.duel[1] === id)); }
  function fetchers(b, ctx) {
    return b.turn.got.filter(function (g) { return g.how !== 'none' && ctx.seated(g.id); }).map(function (g) { return g.id; });
  }
  // everyone in the round may call, if somebody else has a thing
  function callers(b, ctx) {
    var f = fetchers(b, ctx);
    return b.players.filter(function (id) { return ctx.seated(id) && f.some(function (x) { return x !== id; }); });
  }
  function voters(b, ctx) { return b.players.filter(function (id) { return !inDuel(b.turn, id) && ctx.seated(id); }); }

  function endGame(b, ctx, note) {
    keep(b);
    b.phase = 'over'; b.turn = null; b.note = note || null; delete b.clock;
    b.left = Object.keys(b.names).filter(function (id) { return !ctx.seated(id); });
    return b;
  }
  function startRound(b, ctx) {
    var ids = hereIds(ctx), n = G.briefs().length, free = [], i;
    if (ctx.players.length < G.MIN || ids.length < 2) return endGame(b, ctx, 'few');
    keep(b);
    b.round += 1; b.players = ids;
    ids.forEach(function (id) { b.names[id] = String(ctx.name(id) || '').slice(0, 40); });
    for (i = 0; i < n; i++) if (!G.bitHas(b.used, i)) free.push(i);
    if (!free.length) { b.used = ''; for (i = 0; i < n; i++) free.push(i); }
    i = free[Math.min(free.length - 1, Math.floor(ctx.rand() * free.length))];
    b.used = G.bitSet(b.used, i, n);
    b.turn = { key: b.gid + '.' + b.round, brief: i, ps: ids.slice(), got: [], calls: {}, duel: null, picks: [], why: [], said: [0, 0], sp: 0, n: 0, out: [], sub: null, commits: {}, open: {}, bad: [], end: '' };
    b.phase = 'fetch'; b.clock = { id: b.turn.key + 'f', ms: G.FETCH_MS };
    return b;
  }
  function newGame(b, ctx) {
    b.gid += 1; b.round = 0; b.scores = {}; b.log = []; b.duels = {}; b.last = null; b.note = null; b.names = {}; b.left = []; b.turn = b.prev = null;
    return startRound(b, ctx);
  }
  // the round is over: write it down, add it up
  function finish(b, ctx, kind, lone) {
    var t = b.turn, e = { b: t.brief, k: kind, f: [], t: [], c: t.calls }, id;
    t.got.forEach(function (g) { if (g.how !== 'none') { e.f.push(g.id); if (g.how === 'tell') e.t.push(g.id); } });
    if (kind === 'walk') { if (lone) e.w = lone; else e.k = 'none'; }
    if (kind === 'duel') {
      e.d = t.duel.slice(); e.v = {};
      for (id in t.open) if (!inDuel(t, id)) e.v[id] = t.open[id].v;
    }
    if (!e.f.length) e.k = 'none';
    t.end = e.k;
    b.log.push(e); b.scores = G.tally(b.log);
    b.phase = 'result'; b.clock = { id: t.key + 'r', ms: G.RESULT_MS };
    return b;
  }
  function afterFetch(b, ctx) {
    if (!fetchers(b, ctx).length) return finish(b, ctx, 'none');
    b.phase = 'show'; b.clock = { id: b.turn.key + 's', ms: G.COUNT_MS };
    return b;
  }
  // the 3-2-1 is over: hold it up. With three or more things the room calls; with two both go up anyway.
  function afterShow(b, ctx) {
    var n = fetchers(b, ctx).length;
    b.phase = 'call'; b.turn.pick = n > 2;
    b.clock = { id: b.turn.key + 'c', ms: n > 2 ? G.CALL_MS : G.HOLD_MS };
    return b;
  }
  // The best of ids: most called first, then who duelled least, then the seat after the last duellist.
  function choose(s, ids, called) {
    var top = Math.max.apply(null, ids.map(function (id) { return called[id] | 0; }));
    return Party.rounds.next(s.duels, ids.filter(function (id) { return (called[id] | 0) === top; }), s.last);
  }
  // The one rule for who goes up. s: { duels, last } before the choice and { duel } so far; pick: { ids, gone }. Changes s.
  // Returns the places that were filled.
  function pickOne(s, pick, calls, round) {
    var ids = pick.ids, called = G.called({ c: calls, f: ids }), fresh, left, i, a;
    function up(at, id) { s.duel[at] = id; s.duels[id] = (s.duels[id] | 0) + 1; s.last = id; }
    if (pick.gone) { i = s.duel[0] === pick.gone ? 0 : 1; up(i, choose(s, ids, called)); return [i]; }
    // both places are the room's choice, unless the rounds that are left would not do for those who were never up: from then
    // on the second place is theirs, and the first one too when one a round is not enough
    fresh = ids.filter(function (id) { return !s.duels[id]; }); left = G.ROUNDS - round + 1;
    s.duel = [];
    up(0, choose(s, fresh.length > left ? fresh : ids, called)); a = s.duel[0];
    fresh = fresh.filter(function (id) { return id !== a; });
    up(1, choose(s, fresh.length >= left ? fresh : ids.filter(function (id) { return id !== a; }), called));
    return [0, 1];
  }
  // The choices of a round made again, from who had duelled how often before it: { duels, last, duel }, or null when they break the rules.
  G.chosen = function (t, before) {
    var s = { duels: Party.util.clone(before.duels), last: before.last, duel: null }, had = G.had(t), out = [], ok;
    ok = t.picks.every(function (p, i) {
      if (!i !== !p.gone || p.ids.length < (i ? 1 : 2)) return false;
      if (i) { if (!has(s.duel, p.gone) || has(out, p.gone)) return false; out.push(p.gone); }
      if (p.ids.some(function (id, n) { return !has(had, id) || has(out, id) || p.ids.indexOf(id) !== n || (i && has(s.duel, id)); })) return false;
      pickOne(s, p, t.calls, +t.key.split('.')[1]);
      return true;
    });
    return ok && String(s.duel || '') === String(t.duel || '') ? s : null;
  };
  // who can go up: has a thing, sits here, has not given the place up in this round; not someone who is away, if it can be helped
  function able(b, ctx, but) {
    var f = fetchers(b, ctx), t = b.turn, ids = ctx.players.map(function (p) { return p.id; }).filter(function (id) {
      return f.indexOf(id) >= 0 && t.out.indexOf(id) < 0 && (but || []).indexOf(id) < 0;
    }), here = ids.filter(function (id) { return isHere(ctx, id); });
    return here.length + (but ? 1 : 0) >= 2 ? here : ids;
  }
  function goUp(b, pick) {
    var t = b.turn, s = { duels: b.duels, last: b.last, duel: t.duel }, called = G.called({ c: t.calls, f: pick.ids });
    t.picks.push(pick);
    pickOne(s, pick, t.calls, b.round).forEach(function (i) { t.why[i] = wanted(s.duel[i], i) ? 'room' : 'turn'; t.said[i] = 0; });
    // up because most wanted to hear them, or because it was their turn although somebody else was wanted more?
    function wanted(id, i) { return called[id] && !pick.ids.some(function (x) { return x !== s.duel[0] && x !== s.duel[1] && (called[x] | 0) > called[id]; }); }
    b.last = s.last; t.duel = s.duel;
  }
  function afterCall(b, ctx) {
    var t = b.turn, ids = able(b, ctx);
    if (ids.length < 2) return finish(b, ctx, 'walk', ids[0] || null);
    goUp(b, { ids: ids });
    b.phase = 'lineup'; b.clock = { id: t.key + 'l', ms: G.LINEUP_MS };
    return b;
  }
  function plea(b, i) {
    b.phase = 'plead'; b.turn.sp = i; b.turn.n += 1;
    b.clock = { id: b.turn.key + 'p' + b.turn.n, ms: G.PLEAD_MS };
    return b;
  }
  function startVote(b, ctx) {
    if (!voters(b, ctx).some(function (id) { return isHere(ctx, id); })) return finish(b, ctx, 'duel');
    b.phase = 'vote'; b.clock = { id: b.turn.key + 'v', ms: G.VOTE_MS };
    return b;
  }
  function startOpen(b, ctx) {
    if (!Object.keys(b.turn.commits).length) return finish(b, ctx, 'duel');
    b.phase = 'open'; b.clock = { id: b.turn.key + 'o', ms: G.OPEN_MS };
    return b;
  }
  // the speaker has had their say: the other one speaks, or the vote opens
  function nextPlea(b, ctx) {
    var t = b.turn;
    t.said[t.sp] = 1;
    return t.said[1 - t.sp] ? startVote(b, ctx) : plea(b, 1 - t.sp);
  }
  // A duellist is gone before both have pleaded: another player who has one steps in and pleads. Only when nobody
  // else has one does the other duellist win without a duel.
  function standIn(b, ctx, gone) {
    var t = b.turn, i = t.duel[0] === gone ? 0 : 1, other = t.duel[1 - i], ids;
    t.out.push(gone);
    ids = able(b, ctx, [other]);
    if (!ids.length) return finish(b, ctx, 'walk', ctx.seated(other) ? other : null);
    goUp(b, { ids: ids, gone: gone });
    t.sub = { id: t.duel[i], of: gone };
    // the stand-in starts with a full clock when it was the speaker who went
    return b.phase === 'plead' && t.sp === i ? plea(b, i) : b;
  }
  // whatever the phase waits for: is it all in?
  function settle(b, ctx) {
    var t = b.turn, wait;
    if (!t) return b;
    if (ctx.players.length < G.MIN && b.phase !== 'result') return endGame(b, ctx, 'few');
    if (b.phase === 'fetch') {
      wait = b.players.filter(function (id) { return isHere(ctx, id) && !t.got.some(function (g) { return g.id === id; }); });
      if (!wait.length) return afterFetch(b, ctx);
      if (wait.length === 1 && t.got.length > 1 && b.clock.id === t.key + 'f' && ctx.msLeft > G.LAST_MS) b.clock = { id: t.key + 'f1', ms: G.LAST_MS };
    } else if (b.phase === 'call') {
      // everyone here has called: no need to wait for the clock
      if (t.pick && !callers(b, ctx).some(function (id) { return isHere(ctx, id) && !t.calls[id]; })) return afterCall(b, ctx);
    } else if (b.phase === 'lineup' || b.phase === 'plead') {
      wait = t.duel.filter(function (id) { return !ctx.seated(id); })[0];
      if (wait) return settle(standIn(b, ctx, wait), ctx);
    } else if (b.phase === 'vote') {
      // both have pleaded, so the vote stands, even if one of them has left
      wait = voters(b, ctx).filter(function (id) { return isHere(ctx, id) && !t.commits[id]; });
      if (!wait.length) return startOpen(b, ctx);
    } else if (b.phase === 'open') {
      wait = Object.keys(t.commits).filter(function (id) { return isHere(ctx, id) && !t.open[id] && t.bad.indexOf(id) < 0; });
      if (!wait.length) return finish(b, ctx, 'duel');
    }
    return b;
  }

  G.reduce = function (b, ev, ctx) {
    var t = b.turn, from = ev.from, n = G.briefs().length, merged;
    switch (ev.t) {
      case 'start':
        if ((b.phase === 'lobby' || b.phase === 'over') && hereIds(ctx).length >= G.MIN) return newGame(b, ctx);
        return b;
      case 'seen':       // briefs this player has already met: not dealt again, as long as enough are left to draw from
        if ((b.phase === 'lobby' || b.phase === 'over') && typeof ev.h === 'string' && /^[0-9a-f]{1,64}$/.test(ev.h)) {
          merged = G.bitOr(b.used, ev.h, n);
          if (n - G.bitCount(merged, n) >= G.FREE) b.used = merged;
        }
        return b;
      case 'got':
        if (b.phase === 'fetch' && ev.key === t.key && dealt(b, from) && ctx.seated(from) &&
            (ev.how === 'thing' || ev.how === 'tell' || ev.how === 'none') && !t.got.some(function (g) { return g.id === from; })) {
          t.got.push({ id: from, how: ev.how });
          return settle(b, ctx);
        }
        return b;
      case 'call':
        if (b.phase === 'call' && t.pick && ev.key === t.key && dealt(b, from) && ctx.seated(from) && !t.calls[from] &&
            typeof ev.id === 'string' && ev.id !== from && fetchers(b, ctx).indexOf(ev.id) >= 0) {
          t.calls[from] = ev.id;
          return settle(b, ctx);
        }
        return b;
      case 'done':
        if (b.phase === 'plead' && ev.key === t.key && ev.n === t.n && t.duel[t.sp] === from) return nextPlea(b, ctx);
        return b;
      case 'vote':
        if (b.phase === 'vote' && ev.key === t.key && dealt(b, from) && ctx.seated(from) && !inDuel(t, from) &&
            !t.commits[from] && typeof ev.c === 'string' && ev.c.length >= 16 && ev.c.length <= 64) {
          t.commits[from] = ev.c;
          return settle(b, ctx);
        }
        return b;
      case 'open':
        if (b.phase === 'open' && ev.key === t.key && t.commits[from] && !t.open[from] && t.bad.indexOf(from) < 0) {
          if ((ev.v === 0 || ev.v === 1) && S.checkValue(t.commits[from], ev.s, G.ballot(t.key, from, ev.v))) t.open[from] = { v: ev.v, s: ev.s };
          else t.bad.push(from);
          return settle(b, ctx);
        }
        return b;
      case 'protest':    // "the board shows a vote I did not cast": shown to everyone
        if (t && ev.key === t.key && b.phase === 'result' && ctx.seated(from)) {
          t.protest = t.protest || [];
          if (t.protest.indexOf(from) < 0 && t.protest.length < 12) t.protest.push(from);
        }
        return b;
      case 'next':
        if (b.phase === 'result' && ev.key === t.key && ctx.seated(from)) return b.round >= G.ROUNDS ? endGame(b, ctx) : startRound(b, ctx);
        return b;
      case '@time':
        if (b.phase === 'fetch') return afterFetch(b, ctx);
        if (b.phase === 'show') return afterShow(b, ctx);
        if (b.phase === 'call') return afterCall(b, ctx);
        if (b.phase === 'lineup') return plea(b, 0);
        if (b.phase === 'plead') return nextPlea(b, ctx);
        if (b.phase === 'vote') return startOpen(b, ctx);
        if (b.phase === 'open') return finish(b, ctx, 'duel');
        if (b.phase === 'result') return b.round >= G.ROUNDS ? endGame(b, ctx) : startRound(b, ctx);
        delete b.clock;
        return b;
      case '@away':
        if (b.phase === 'plead' && t.duel[t.sp] === ev.id) return standIn(b, ctx, ev.id);
        return b;
      case '@people':
        if (b.phase === 'lobby' || b.phase === 'over') return b;
        return settle(b, ctx);
    }
    return b;
  };
})(typeof window !== 'undefined' ? window : globalThis);
