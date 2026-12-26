// Three Poses rules. Pure: no page, no platform, no clock. The scorekeeper's copy runs reduce(); every copy uses
// the same helpers to check a reveal and to count the points, so they all agree.
//
//   A turn      one actor, one board of twelve words, three poses.
//   The secret  which of the twelve words the actor strikes. It is a PRIVATE FAIR DRAW (party-kit): the actor locks
//               a commitment before anyone adds randomness, so only the actor's device can work the word out and the
//               actor cannot choose it.
//   The picks   a guesser may tap a word from the moment a pose is held until the next pose is held. Each tap travels
//               as a commitment, so nobody can copy a neighbour. The last choice carries forward to the next pose. A guesser who is
//               sure says so (a second tap on the same word); when everyone is, the word comes out at once.
(function (root) {
  'use strict';
  var Party = root.Party, S = Party.secrets, U = Party.util;
  var TP = root.ThreePoses = {};

  TP.MIN = 3; TP.MAX = 12;
  TP.POSES = 3;
  TP.READY_MS = 25000;       // the actor steps up and gets into the picture; who does not is skipped
  TP.LOOK_MS = 8000;         // the actor reads the word and plans; the others read the board
  TP.MOVE_MS = 4000;         // time to get into a pose
  TP.HOLD_MS = 8000;         // the pose is held: no moving, no talking
  TP.LAST_MS = 4000;         // after the third pose: the last taps
  TP.OPEN_MS = 5000;         // the actor and the guessers open what they committed to
  TP.SHOW_MS = 9000;         // the reveal stays on screen
  TP.VOID_MS = 4000;         // "nobody scores" stays on screen
  TP.GRACE_MS = 1000;        // a tap made for the pose before still counts for it this long into the next hold
  TP.KEEP = 6;               // a board is played with its used words crossed out while at least this many are left

  TP.boards = function () { return (root.PARTY_CONTENT && root.PARTY_CONTENT.boards) || []; };
  TP.words = function (i) { var b = TP.boards()[i]; return b ? b.words.map(function (w) { return w.t; }) : []; };
  TP.wordNo = function (board, i) { return board * 12 + i; };          // one number for every word of every board
  TP.lapsFor = function (n, cfg) { return cfg && (cfg.laps === 1 || cfg.laps === 2) ? cfg.laps : (n <= 3 ? 2 : 1); };
  // Which pose a tap counts for right now: 1, 2, 3, or 0 when no pose has been seen yet or the taps are closed.
  TP.window = function (b) {
    var t = b && b.turn;
    if (!t) return 0;
    return b.phase === 'hold' ? t.k : b.phase === 'move' ? t.k - 1 : b.phase === 'last' ? TP.POSES : 0;
  };
  TP.worth = function (k) { return k >= 1 && k <= TP.POSES ? TP.POSES + 1 - k : 0; };

  // ---------------------------------------------------------------- the draw ----
  // The board everyone sees: one of those shown least tonight, chosen by the public value, so no single device picks it.
  TP.pickBoard = function (pub, shown) {
    var n = TP.boards().length, low = null, free = [], i, c;
    for (i = 0; i < n; i++) { c = (shown && shown[i]) | 0; if (low === null || c < low) { low = c; free = []; } if (c === low) free.push(i); }
    return free[U.pick(U.hash('three-poses board v1', pub), free.length)];
  };
  // The words of this board already played tonight. They are crossed out for everyone and never drawn.
  TP.crossed = function (board, used) {
    var out = (used || []).filter(function (w) { return Math.floor(w / 12) === board; }).map(function (w) { return w % 12; }).sort(function (a, b) { return a - b; });
    return 12 - out.length >= TP.KEEP ? out : [];
  };
  // The actor's word: only a device that holds the nonce can work this out before the reveal.
  TP.target = function (nonce, pub, out) { return S.draw(nonce, pub, 12, 1, out)[0]; };
  // What a tap commits to. It names the turn and the player, so one player's commitment is useless to another.
  TP.pickValue = function (key, id, v) { return ['three-poses pick', key, id, v]; };

  // ---------------------------------------------------------------- points ----
  // One guesser's three choices, the last one carried forward. o: { 1: { v }, 2: ..., 3: ... }, any may be missing.
  // Returns { v: [at pose 1, 2, 3], final, since }: since is the pose from which the final choice was kept.
  TP.line = function (o) {
    var v = [], last = null, k, since = 0;
    for (k = 1; k <= TP.POSES; k++) { if (o && o[k]) last = o[k].v; v.push(last); }
    if (last !== null) for (since = TP.POSES; since > 1 && v[since - 2] === last; since--) { /* walk back */ }
    return { v: v, final: last, since: since };
  };
  // 3, 2 or 1 for the right word kept from pose 1, 2 or 3 to the end. The actor: 1 for every right guesser, and 2 more
  // if somebody had the word at pose 1. Returns { gain: { id: pts }, right: [ids], early: bool }.
  TP.points = function (actor, opened, target, objected) {
    var gain = {}, right = [], early = false;
    Object.keys(opened || {}).sort().forEach(function (id) {
      if (id === actor || (objected || []).indexOf(id) >= 0) return;
      var l = TP.line(opened[id]);
      if (l.final === null) return;
      if (l.v[0] === target) early = true;
      if (l.final === target) { gain[id] = TP.worth(l.since); right.push(id); } else gain[id] = 0;
    });
    gain[actor] = right.length + (early ? 2 : 0);
    return { gain: gain, right: right, early: early };
  };
  // What is remembered of a finished turn for the final screen: the actor, the word, who had it, how many at pose 1, and
  // the wrong word most people ended on.
  TP.entry = function (t) {
    var e = { a: t.actor, w: TP.wordNo(t.board, t.target), of: 0, r: 0, e: 0, m: null, by: null }, votes = {}, best = 0;
    Object.keys(t.opened).sort().forEach(function (id) {
      if (t.objected.indexOf(id) >= 0) return;
      var l = TP.line(t.opened[id]);
      e.of++;
      if (l.final === t.target) { e.r++; if (l.since === 1) e.e++; return; }
      votes[l.final] = (votes[l.final] | 0) + 1;
      if (votes[l.final] > best) { best = votes[l.final]; e.m = TP.wordNo(t.board, l.final); e.by = id; }
    });
    return e;
  };
  function sorted(o) { var out = {}; Object.keys(o).sort().forEach(function (k) { out[k] = o[k]; }); return out; }
  // Are all taps of one player opened, each with the value it committed to?
  TP.checkOpen = function (key, id, picks, o) {
    var k, n = 0;
    if (!picks || !o || typeof o !== 'object') return false;
    for (k = 1; k <= TP.POSES; k++) {
      if (!picks[k]) { if (o[k]) return false; continue; }
      if (!o[k] || o[k].v !== (o[k].v | 0) || o[k].v < 0 || o[k].v > 11 || !S.checkValue(picks[k], o[k].s, TP.pickValue(key, id, o[k].v))) return false;
      n++;
    }
    return n > 0;
  };
  // Check the draw, every opened tap and the points against what the board holds. Every copy can run this.
  TP.check = function (t) {
    var id;
    if (!t || !t.rv) return { ok: false, why: 'none' };
    if (!S.checkCommit(t.commit, t.rv.salt, t.rv.nonce)) return { ok: false, why: 'commit' };
    if (t.pub !== S.publicValue(t.seeds) || TP.target(t.rv.nonce, t.pub, t.out) !== t.target) return { ok: false, why: 'card' };
    for (id in t.opened) if (!TP.checkOpen(t.key, id, t.picks[id], t.opened[id])) return { ok: false, why: 'pick' };
    if (JSON.stringify(sorted(TP.points(t.actor, t.opened, t.target, t.objected).gain)) !== JSON.stringify(sorted(t.gain || {}))) return { ok: false, why: 'points' };
    return { ok: true };
  };

  // ---------------------------------------------------------------- the board ----
  // used: words played tonight (wordNo). shown: { board: how often it was on the table tonight }.
  TP.init = function () { return { v: 1, phase: 'lobby', gid: 0, cfg: { laps: 0 }, used: [], shown: {}, names: {} }; };
  var ACTING = ['ready', 'look', 'move', 'hold', 'last', 'open'], BEFORE_OPEN = ['ready', 'look', 'move', 'hold', 'last'];
  TP.holders = function (b) { return b && b.turn && ACTING.indexOf(b.phase) >= 0 ? [b.turn.actor] : []; };
  function hereIds(ctx) { return ctx.players.filter(function (p) { return p.here; }).map(function (p) { return p.id; }); }
  function dealtHere(b, ctx) { var h = hereIds(ctx); return (b.players || []).filter(function (id) { return h.indexOf(id) >= 0; }); }
  function guessers(b, ctx) { return dealtHere(b, ctx).filter(function (id) { return id !== b.turn.actor; }); }
  function names(b, ctx) { ctx.players.forEach(function (p) { if (p.name) b.names[p.id] = p.name; }); }
  function clock(b, id, ms) { b.clock = { id: id + b.turn.key, ms: ms }; return b; }
  function stat(b, id) { return b.stats[id] || (b.stats[id] = { right: 0, early: 0, lost: 0, got: 0, of: 0 }); }

  function start(b, ctx) {
    var ids = hereIds(ctx).slice(0, TP.MAX);
    if (ids.length < TP.MIN) return b;
    b.gid = (b.gid | 0) + 1;
    b.players = ids; b.scores = {}; b.held = {}; b.stats = {}; b.no = 0; b.note = null; b.endedBy = null; b.turn = null; b.log = [];
    b.laps = TP.lapsFor(ids.length, b.cfg);
    ids.forEach(function (id) { b.scores[id] = 0; b.held[id] = 0; stat(b, id); });
    return openTurn(b, ctx);
  }
  function over(b, note) { b.phase = 'over'; b.note = note || null; b.turn = null; delete b.clock; return b; }
  function openTurn(b, ctx) {
    var here = hereIds(ctx), last = b.turn ? b.turn.actor : null, live, can;
    // late joiners are dealt in now, level with whoever posed least
    ctx.players.forEach(function (p) {
      if (b.players.indexOf(p.id) >= 0 || b.players.length >= TP.MAX || here.indexOf(p.id) < 0) return;
      b.players.push(p.id); b.scores[p.id] = 0; stat(b, p.id); Party.rounds.catchUp(b.held, b.players, p.id);
    });
    names(b, ctx);
    live = dealtHere(b, ctx);
    can = live.filter(function (id) { return (b.held[id] | 0) < b.laps; });
    if (live.length < TP.MIN) return over(b, 'few');
    if (!can.length) return over(b, null);
    b.no = (b.no | 0) + 1;
    b.turn = { no: b.no, key: b.gid + '.' + b.no, actor: Party.rounds.next(b.held, can, last), commit: null, seeds: {}, pub: null,
      board: null, out: [], k: 0, picks: {}, sure: {}, opened: {}, rv: null, target: null, gain: null, early: false, objected: [], end: null };
    b.phase = 'ready';
    return clock(b, 'ready', TP.READY_MS);
  }
  function nextTurn(b, ctx) { b.held[b.turn.actor] = (b.held[b.turn.actor] | 0) + 1; return openTurn(b, ctx); }
  // The turn ends here and scores nothing: the actor left, gave up or did not show the word.
  function voidTurn(b, why) { b.turn.end = why; b.phase = 'void'; return clock(b, 'void', TP.VOID_MS); }
  TP.dealDone = function (t, ids) { return !!t.commit && ids.length > 0 && ids.every(function (id) { return t.seeds[id]; }); };
  function openLook(b) {
    var t = b.turn;
    t.pub = S.publicValue(t.seeds);
    t.board = TP.pickBoard(t.pub, b.shown);
    t.out = TP.crossed(t.board, b.used);
    b.shown[t.board] = (b.shown[t.board] | 0) + 1;
    b.phase = 'look';
    return clock(b, 'look', TP.LOOK_MS);
  }
  function move(b) { b.turn.k += 1; b.phase = 'move'; return clock(b, 'move' + b.turn.k + '-', TP.MOVE_MS); }
  // Put the points and the counts of the turn on the board (sign 1), or take them off again (sign -1).
  function tally(b, sign) {
    var t = b.turn, p = TP.points(t.actor, t.opened, t.target, t.objected), id, s, l;
    for (id in p.gain) Party.scores.add(b.scores, id, sign * p.gain[id]);
    s = stat(b, t.actor); s.got += sign * p.right.length;
    for (id in t.opened) {
      if (t.objected.indexOf(id) >= 0) continue;
      stat(b, t.actor).of += sign;
      l = TP.line(t.opened[id]); s = stat(b, id);
      if (l.final === t.target) { s.right += sign; if (l.since === 1) s.early += sign; } else if (l.v.indexOf(t.target) >= 0) s.lost += sign;
    }
    t.gain = p.gain; t.early = p.early;
    return b;
  }
  // A change while the word is on show (an opening that arrives late, an objection): count the turn again.
  function recount(b, change) { tally(b, -1); change(); tally(b, 1); b.log[b.log.length - 1] = TP.entry(b.turn); return b; }
  function score(b) {
    var t = b.turn, no = TP.wordNo(t.board, t.target);
    tally(b, 1);
    b.log.push(TP.entry(t));
    if (b.used.indexOf(no) < 0) b.used.push(no);
    b.phase = 'show';
    return clock(b, 'show', TP.SHOW_MS);
  }
  function maybeScore(b, ctx) {
    var t = b.turn, here = hereIds(ctx);
    if (!t.rv || !Object.keys(t.picks).every(function (id) { return t.opened[id] || here.indexOf(id) < 0; })) return b;
    return score(b);
  }
  // Every guesser here is sure: nobody waits for the poses that are left.
  function maybeSure(b, ctx) {
    var g = guessers(b, ctx);
    if (!TP.window(b) || !g.length || !g.every(function (id) { return b.turn.sure[id]; })) return b;
    b.phase = 'open'; return clock(b, 'open', TP.OPEN_MS);
  }
  function str(x, min, max) { return typeof x === 'string' && x.length >= min && x.length <= max; }

  TP.reduce = function (b, ev, ctx) {
    var from = ev.from, idle = b.phase === 'lobby' || b.phase === 'over', t = b.turn, i, k, w, o;
    switch (ev.t) {
      case 'laps':
        if (idle && ctx.seated(from) && (ev.v === 1 || ev.v === 2)) b.cfg.laps = ev.v;
        return b;
      case 'seen':
        // what this device has already played tonight (kept in its own file)
        if (!idle || !ctx.seated(from)) return b;
        w = TP.boards().length;
        if (Array.isArray(ev.w)) for (i = 0; i < ev.w.length && i < 400; i++) { o = ev.w[i]; if (o === (o | 0) && o >= 0 && o < w * 12 && b.used.indexOf(o) < 0) b.used.push(o); }
        if (Array.isArray(ev.b)) for (i = 0; i < ev.b.length && i < w; i++) { o = ev.b[i]; if (o === (o | 0) && o > 0 && o < 100) b.shown[i] = Math.max(b.shown[i] | 0, o); }
        return b;
      case 'start': return idle && ctx.seated(from) ? start(b, ctx) : b;
      case 'lobby':
        if (b.phase === 'over' && ctx.seated(from)) { b.phase = 'lobby'; b.turn = null; delete b.clock; }
        return b;
      case 'end': return idle || (b.players || []).indexOf(from) < 0 || !ctx.seated(from) ? b : (b.endedBy = from, over(b, 'ended'));
    }
    if (idle || !t) return b;
    if (ev.t === '@people' || ev.t === '@away') {
      names(b, ctx);
      if ((!ctx.seated(t.actor) || (ev.t === '@away' && ev.id === t.actor)) && TP.holders(b).length) return voidTurn(b, 'left');
      if (BEFORE_OPEN.indexOf(b.phase) >= 0 && !guessers(b, ctx).length) return voidTurn(b, 'alone');
      return b.phase === 'open' ? maybeScore(b, ctx) : maybeSure(b, ctx);
    }
    if (ev.t === '@time') {
      if (BEFORE_OPEN.indexOf(b.phase) >= 0 && !guessers(b, ctx).length) return voidTurn(b, 'alone');
      switch (b.phase) {
        // everything was ready and the actor did not press: the next one. A deal that hangs on one guesser's device goes on.
        case 'ready': return TP.dealDone(t, guessers(b, ctx)) ? voidTurn(b, 'noshow') : t.commit && Object.keys(t.seeds).length ? openLook(b) : voidTurn(b, 'nodeal');
        case 'look': return move(b);
        case 'move': b.phase = 'hold'; return clock(b, 'hold' + t.k + '-', TP.HOLD_MS);
        case 'hold':
          if (t.k < TP.POSES) return move(b);
          b.phase = 'last'; return clock(b, 'last', TP.LAST_MS);
        case 'last': b.phase = 'open'; return clock(b, 'open', TP.OPEN_MS);
        case 'open': return t.rv ? score(b) : voidTurn(b, 'noreveal');
        case 'show': case 'void': return nextTurn(b, ctx);
      }
      return b;
    }
    if (ev.key !== t.key) return b;               // everything below belongs to one turn and names it
    switch (ev.t) {
      case 'commit':
        if (from === t.actor && b.phase === 'ready' && !t.commit && str(ev.c, 20, 64)) { t.commit = ev.c; t.seeds = {}; }
        return b;
      case 'seed':
        if (b.phase !== 'ready' || !t.commit || ev.c !== t.commit || from === t.actor || b.players.indexOf(from) < 0) return b;
        if (str(ev.r, 20, 64) && !t.seeds[from]) t.seeds[from] = ev.r;
        return b;
      case 'go': return from === t.actor && b.phase === 'ready' && TP.dealDone(t, guessers(b, ctx)) ? openLook(b) : b;
      case 'forfeit': return from === t.actor && TP.holders(b).length ? voidTurn(b, 'forfeit') : b;
      case 'pick':
        w = TP.window(b);
        if (!w || from === t.actor || b.players.indexOf(from) < 0 || !ctx.seated(from) || !str(ev.c, 20, 64)) return b;
        // a tap made in the last instant of the pose before, still on its way when the next pose began
        k = b.phase === 'hold' && w > 1 && ev.k === w - 1 && ctx.msLeft > TP.HOLD_MS - TP.GRACE_MS && !(t.picks[from] && t.picks[from][w]) ? w - 1 : w;
        // fresh: "forget my earlier taps". A page that was reloaded cannot open those any more. It only costs points.
        if (!t.picks[from] || ev.fresh === 1) t.picks[from] = {};
        t.picks[from][k] = ev.c; delete t.sure[from];
        return b;
      case 'sure':
        // "I am sure": it says nothing about the word, and the next tap takes it back
        if (!TP.window(b) || from === t.actor || !t.picks[from] || !ctx.seated(from)) return b;
        t.sure[from] = 1;
        return maybeSure(b, ctx);
      case 'rv':
        if (from !== t.actor || b.phase !== 'open' || t.rv) return b;
        if (!S.checkCommit(t.commit, ev.salt, ev.nonce)) return voidTurn(b, 'badreveal');
        t.rv = { salt: String(ev.salt), nonce: String(ev.nonce) };
        t.target = TP.target(t.rv.nonce, t.pub, t.out);
        return maybeScore(b, ctx);
      case 'open':
        // All of my taps or none: nobody shows only the ones that turned out well. One that was held up on its way still counts
        // while the word is on show: what was tapped cannot be changed any more.
        if ((b.phase !== 'open' && b.phase !== 'show') || !t.picks[from] || t.opened[from] || !TP.checkOpen(t.key, from, t.picks[from], ev.o)) return b;
        o = {};
        for (k = 1; k <= TP.POSES; k++) if (t.picks[from][k]) o[k] = { v: ev.o[k].v, s: String(ev.o[k].s) };
        if (b.phase === 'show') return recount(b, function () { t.opened[from] = o; });
        t.opened[from] = o;
        return maybeScore(b, ctx);
      case 'object':
        // "The taps shown under my name are not mine." They are struck: their points go back, and so does what the
        // actor got for them. Everyone sees who objected.
        if (b.phase !== 'show' || !t.gain || !t.opened[from] || t.objected.indexOf(from) >= 0) return b;
        return recount(b, function () { t.objected.push(from); });
      case 'next': return from === t.actor && b.phase === 'show' ? nextTurn(b, ctx) : b;
    }
    return b;
  };

  // ---------------------------------------------------------------- the final screen ----
  TP.standing = function (b) { return Party.scores.rank(b.scores || {}, b.players || []); };
  // Two awards. The first: most words known at pose 1 (or, if nobody had one, most right words). The second, the first that
  // fits: let the right word go most often; an actor hardly anybody could make out; the actor who was read best.
  TP.awards = function (b) {
    var out = [], ids = b.players || [], st = b.stats || {}, hi = 0, lo = 2, hiId = null, loId = null;
    function most(f) { var best = 0, who = null; ids.forEach(function (id) { var n = st[id] ? st[id][f] : 0; if (n > best) { best = n; who = id; } }); return who && { id: who, n: best }; }
    ids.forEach(function (id) {
      var s = st[id], r; if (!s || !(s.of > 0)) return;
      r = s.got / s.of;
      if (r > hi) { hi = r; hiId = id; }
      if (r < lo) { lo = r; loId = id; }
    });
    var e = most('early'), r = most('right'), l = most('lost');
    if (e) out.push({ k: 'early', id: e.id, n: e.n }); else if (r) out.push({ k: 'reader', id: r.id, n: r.n });
    if (l) out.push({ k: 'second', id: l.id, n: l.n });
    else if (loId && loId !== hiId && lo < 0.5) out.push({ k: 'modern', id: loId, n: st[loId].got, of: st[loId].of });
    else if (hiId) out.push({ k: 'statue', id: hiId, n: st[hiId].got, of: st[hiId].of });
    return out;
  };
  // Two moments of this very game: the turn that was read best (most at pose 1, then most in all), and the wrong word most
  // people ended on. Either may be missing.
  TP.moments = function (b) {
    var best = null, miss = null, n = 0;
    (b.log || []).forEach(function (e) {
      if (e.r && (!best || e.e > best.e || (e.e === best.e && e.r > best.r))) best = e;
      if (e.m !== null && e.of - e.r > n) { n = e.of - e.r; miss = e; }
    });
    return { best: best, miss: miss };
  };
  TP.wordAt = function (no) { return TP.words(Math.floor(no / 12))[no % 12] || ''; };

  TP.game = { id: 'three-poses', init: TP.init, reduce: TP.reduce, holders: TP.holders };
})(typeof window !== 'undefined' ? window : globalThis);
