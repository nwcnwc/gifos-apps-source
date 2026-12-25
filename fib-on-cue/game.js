// Fib on Cue: the rules. Pure: no page, no platform, no clock. Runs in the app and in the node tests.
//
// One player sits in the hot seat for three questions. For each question a private card says TRUTH or
// FIB; the hot seat answers out loud, the others vote which it was, and the card is turned over at once.
//
// The cards are a private fair draw. The hot seat locks three commitments into the board, then every
// other player adds a random value, and each card follows from one commitment's secret and all the
// random values. Only the hot seat's device can work a card out, and it cannot choose it. A card is
// opened by publishing its secret, which says nothing about the cards still to come.
(function (root) {
  'use strict';
  var Party = root.Party, U = Party.util, S = Party.secrets;
  var FC = root.FibOnCue = {};
  FC.id = 'fib-on-cue';
  FC.Q = (root.PARTY_CONTENT && root.PARTY_CONTENT.questions) || [];
  FC.TRUTH = 0; FC.FIB = 1;
  FC.CARDS = ['truth', 'fib'];
  FC.PER_SEAT = 3;                 // questions in one hot seat
  FC.MIN = 3;                      // players needed to start
  // ms: get ready, think, answer, vote, collect the opened votes, look at the result, a seat that ended early, and
  // the least time a vote stays open after another device took over the score (votes may still be on their way)
  FC.MS = { seat: 20000, think: 4000, answer: 15000, vote: 6000, open: 5000, show: 7000, gone: 4000, grace: 3000 };

  // The card for question `slot` (0..2) of a seat: a coin of its own for every question. No card says anything about
  // another, so nobody can work one out from those already shown.
  FC.card = function (slot, nonce, pub) {
    return U.pick(U.hash('fib-on-cue card v2', String(slot), String(nonce), String(pub)), 2);
  };

  // What a vote's commitment covers: the seat, the question and the voter as well as the vote. So nobody can put another
  // player's commitment on the board as their own and open it with that player's words.
  FC.sealed = function (t, id, v) { return [t.key, t.q, id, v]; };

  FC.init = function () {
    return { phase: 'lobby', gid: 0, cfg: { laps: 1 }, players: [], names: {}, scores: {}, held: {}, stats: {}, used: [], seatNo: 0, sn: 0, cn: 0, turn: null, note: null };
  };
  // Who holds a secret right now: the hot seat, from the deal until the card is shown.
  FC.holders = function (b) {
    var t = b.turn;
    return t && !t.end && (b.phase === 'seat' || b.phase === 'think' || b.phase === 'answer' || b.phase === 'vote' || b.phase === 'open') ? [t.hot] : [];
  };

  var FRESH = 40;      // questions that stay free whatever lists of questions already asked the players send

  function hereIds(ctx) { return ctx.players.filter(function (p) { return p.here; }).map(function (p) { return p.id; }); }
  function dealtHere(b, ctx) { var h = hereIds(ctx); return b.players.filter(function (id) { return h.indexOf(id) >= 0; }); }
  function watchers(b, ctx) { return dealtHere(b, ctx).filter(function (id) { return id !== b.turn.hot; }); }
  function names(b, ctx) { ctx.players.forEach(function (p) { if (p.name) b.names[p.id] = p.name; }); }
  function clock(b, kind, ms) { b.cn = (b.cn | 0) + 1; b.clock = { id: kind + ':' + b.gid + '.' + b.cn, ms: ms }; }
  function stat(b, id) { return b.stats[id] || (b.stats[id] = { right: 0, fool: 0, doubt: 0 }); }
  function isStr(x, min, max) { return typeof x === 'string' && x.length >= min && x.length <= max; }

  function over(b, note) {
    b.phase = 'over'; b.note = note || null; b.lastHot = b.turn ? b.turn.hot : b.lastHot; b.turn = null; delete b.clock;
    return b;
  }
  FC.seatsLeft = function (b, here) {
    var n = 0;
    (b.players || []).forEach(function (id) { if (!here || here.indexOf(id) >= 0) n += Math.max(0, b.cfg.laps - (b.held[id] | 0)); });
    return n;
  };
  function openSeat(b, ctx) {
    // people who sat down during the last seat are dealt in now
    ctx.players.forEach(function (p) {
      if (!p.here || b.players.indexOf(p.id) >= 0) return;
      b.players.push(p.id); b.scores[p.id] = 0;
      Party.rounds.catchUp(b.held, b.players, p.id);
    });
    names(b, ctx);
    var live = dealtHere(b, ctx), last = b.turn ? b.turn.hot : b.lastHot;
    // someone who is only away (a locked phone) still has their seat: the game waits for nobody, but does not end over it
    if (live.length < 2 || b.players.filter(function (id) { return ctx.seated(id); }).length < FC.MIN) return over(b, 'few');
    var can = live.filter(function (id) { return (b.held[id] | 0) < b.cfg.laps; });
    if (!can.length) return over(b, null);
    var hot = Party.rounds.next(b.held, can, last);
    b.held[hot] = (b.held[hot] | 0) + 1;
    b.seatNo += 1;
    b.turn = { key: b.gid + '.' + b.seatNo, hot: hot, c: null, seeds: {}, pub: null, ready: false, q: 0, qi: -1, skipped: false, bits: [], voters: [], vc: {}, vo: {}, rv: null, res: null, end: false };
    b.phase = 'seat';
    clock(b, 'seat', FC.MS.seat);
    return b;
  }
  function pickQuestion(b, ctx) {
    var n = FC.Q.length, used = {}, free = [], i;
    (b.used || []).forEach(function (x) { used[x] = 1; });
    for (i = 0; i < n; i++) if (!used[i]) free.push(i);
    if (!free.length) { b.used = []; for (i = 0; i < n; i++) free.push(i); }
    i = free[Math.min(free.length - 1, Math.floor(ctx.rand() * free.length))];
    b.used.push(i);
    return i;
  }
  function openQuestion(b, ctx) {
    var t = b.turn;
    t.qi = pickQuestion(b, ctx); t.skipped = false;
    t.voters = watchers(b, ctx); t.vc = {}; t.vo = {}; t.rv = null; t.res = null;
    b.phase = 'think';
    clock(b, 'think', FC.MS.think);
    return b;
  }
  // The deal is done when the hot seat's commitments are locked and every other player here has added to them.
  function dealDone(b, ctx) {
    var t = b.turn, w = watchers(b, ctx);
    return !!t.c && w.length > 0 && w.every(function (id) { return t.seeds[id]; });
  }
  function begin(b, ctx) {
    var t = b.turn;
    t.pub = S.publicValue(t.seeds);
    return openQuestion(b, ctx);
  }
  // The seat stops here and the open question scores nothing: the hot seat left, restarted, or did not show the card.
  function endSeat(b, why) {
    var t = b.turn;
    t.end = true; t.res = { ok: false, why: why };
    b.phase = 'reveal';
    clock(b, 'gone', FC.MS.gone);
    return b;
  }
  function toVote(b, ctx) { b.phase = 'vote'; b.turn.sk = ctx.scorekeeper || null; clock(b, 'vote', FC.MS.vote); return b; }
  function toOpen(b) { b.phase = 'open'; clock(b, 'open', FC.MS.open); return b; }
  function votedHere(b, ctx) {
    var t = b.turn, h = hereIds(ctx);
    return t.voters.filter(function (id) { return h.indexOf(id) >= 0; });
  }
  function score(b) {
    var t = b.turn, o, right = [], wrong = [], none = [];
    if (!t.rv) return endSeat(b, 'noreveal');
    if (!t.rv.ok) return endSeat(b, 'check');
    o = FC.card(t.q, t.rv.nonce, t.pub);
    t.bits.push(o);
    t.voters.forEach(function (id) {
      var v = t.vo[id];
      if (!v || (v.v !== 0 && v.v !== 1)) { none.push(id); return; }
      if (v.v === o) { right.push(id); Party.scores.add(b.scores, id, 1); stat(b, id).right += 1; }
      else { wrong.push(id); Party.scores.add(b.scores, t.hot, 1); if (o === FC.FIB) stat(b, t.hot).fool += 1; else stat(b, t.hot).doubt += 1; }
    });
    b.sn = (b.sn | 0) + 1;
    t.res = { ok: true, o: o, n: b.sn, right: right, wrong: wrong, none: none };
    b.phase = 'reveal';
    clock(b, 'show', FC.MS.show);
    return b;
  }
  function maybeScore(b, ctx) {
    var t = b.turn, need = votedHere(b, ctx).filter(function (id) { return t.vc[id]; });
    if (t.rv && need.every(function (id) { return t.vo[id]; })) return score(b);
    return b;
  }
  function advance(b, ctx) {
    var t = b.turn;
    if (t.end || t.q >= FC.PER_SEAT - 1 || !watchers(b, ctx).length) return openSeat(b, ctx);
    t.q += 1;
    return openQuestion(b, ctx);
  }
  function people(b, ctx, awayId) {
    names(b, ctx);
    var t = b.turn;
    if (!t || b.phase === 'lobby' || b.phase === 'over') return b;
    var hotGone = !ctx.seated(t.hot) || awayId === t.hot;
    if (b.phase === 'reveal') { if (hotGone) t.end = true; return b; }
    if (hotGone) return endSeat(b, 'left');
    if (!watchers(b, ctx).length) return endSeat(b, 'alone');
    if (b.phase === 'seat' && t.ready && dealDone(b, ctx)) return begin(b, ctx);
    if (b.phase === 'vote' && votedHere(b, ctx).every(function (id) { return t.vc[id]; })) return toOpen(b);
    if (b.phase === 'vote' && ctx.scorekeeper && t.sk !== ctx.scorekeeper) {
      t.sk = ctx.scorekeeper;
      if (ctx.msLeft < FC.MS.grace) clock(b, 'vote', FC.MS.grace);
    }
    if (b.phase === 'open') return maybeScore(b, ctx);
    return b;
  }

  FC.reduce = function (b, ev, ctx) {
    var t = b.turn, from = ev.from, here, i;
    if (ev.t === '@people') return people(b, ctx, null);
    if (ev.t === '@away') return people(b, ctx, ev.id);
    if (ev.t === '@time') {
      if (!t) return b;
      if (b.phase === 'seat') return t.c && Object.keys(t.seeds).length ? begin(b, ctx) : endSeat(b, 'deal');
      if (b.phase === 'think') { b.phase = 'answer'; clock(b, 'answer', FC.MS.answer); return b; }
      if (b.phase === 'answer') return toVote(b, ctx);
      if (b.phase === 'vote') return toOpen(b);
      if (b.phase === 'open') return score(b);
      if (b.phase === 'reveal') return advance(b, ctx);
      return b;
    }
    if (!ctx.seated(from)) return b;
    if (ev.t === 'cfg') {
      if (b.phase === 'lobby' && (ev.laps === 1 || ev.laps === 2)) b.cfg.laps = ev.laps;
      return b;
    }
    if (ev.t === 'used') {
      // questions this device has shown earlier tonight: they are not asked again
      if (Array.isArray(ev.ids)) for (i = 0; i < ev.ids.length && i < 400 && b.used.length < FC.Q.length - FRESH; i++) {
        if (ev.ids[i] === (ev.ids[i] | 0) && ev.ids[i] >= 0 && ev.ids[i] < FC.Q.length && b.used.indexOf(ev.ids[i]) < 0) b.used.push(ev.ids[i]);
      }
      return b;
    }
    if (ev.t === 'start') {
      if (b.phase !== 'lobby' && b.phase !== 'over') return b;
      here = hereIds(ctx);
      if (here.length < FC.MIN) return b;
      b.gid = (b.gid | 0) + 1; b.players = here; b.scores = {}; b.held = {}; b.stats = {}; b.seatNo = 0; b.sn = 0; b.note = null; b.turn = null; b.lastHot = null;
      here.forEach(function (id) { b.scores[id] = 0; b.held[id] = 0; });
      return openSeat(b, ctx);
    }
    if (ev.t === 'lobby') {
      if (b.phase === 'over') { b.phase = 'lobby'; b.note = null; }
      return b;
    }
    if (!t || b.players.indexOf(from) < 0) return b;
    // it ends the game, not one seat: a tap that arrives just after the seat changed still counts
    if (ev.t === 'end') return ev.gid === b.gid ? over(b, 'ended') : b;
    if (ev.key !== t.key) return b;
    if (from === t.hot) {
      if (ev.t === 'forfeit') {
        if (t.end) return b;
        if (b.phase === 'reveal') { t.end = true; return b; }
        return endSeat(b, 'restart');
      }
      if (ev.t === 'commit' && b.phase === 'seat' && !t.c && Array.isArray(ev.c) && ev.c.length === FC.PER_SEAT &&
          ev.c.every(function (x) { return isStr(x, 20, 64); })) {
        t.c = ev.c.slice();
        return b;
      }
      if (ev.t === 'ready' && b.phase === 'seat') {
        t.ready = true;
        return dealDone(b, ctx) ? begin(b, ctx) : b;
      }
      if (ev.q !== t.q) return b;
      if (ev.t === 'skip' && (b.phase === 'think' || b.phase === 'answer') && !t.skipped) {
        t.qi = pickQuestion(b, ctx); t.skipped = true;
        b.phase = 'think'; clock(b, 'think', FC.MS.think);
        return b;
      }
      if (ev.t === 'done' && b.phase === 'answer') return toVote(b, ctx);
      if (ev.t === 'reveal' && b.phase === 'open' && !t.rv) {
        t.rv = isStr(ev.salt, 22, 64) && isStr(ev.nonce, 22, 64) && S.checkCommit(t.c[t.q], ev.salt, ev.nonce) ? { ok: true, salt: ev.salt, nonce: ev.nonce } : { ok: false };
        return maybeScore(b, ctx);
      }
      if (ev.t === 'next' && b.phase === 'reveal') return advance(b, ctx);
      return b;
    }
    if (ev.t === 'seed' && b.phase === 'seat' && t.c && ev.c === t.c[0] && !t.seeds[from] && isStr(ev.r, 16, 64) && ctx.here(from)) {
      t.seeds[from] = ev.r;
      return t.ready && dealDone(b, ctx) ? begin(b, ctx) : b;
    }
    if (ev.q !== t.q || t.voters.indexOf(from) < 0) return b;
    if (ev.t === 'vote' && b.phase === 'vote' && !t.vc[from] && isStr(ev.c, 20, 64)) {
      t.vc[from] = ev.c;
      return votedHere(b, ctx).every(function (id) { return t.vc[id]; }) ? toOpen(b) : b;
    }
    if (ev.t === 'open' && b.phase === 'open' && t.vc[from] && !t.vo[from]) {
      t.vo[from] = (ev.v === 0 || ev.v === 1) && isStr(ev.s, 22, 64) && S.checkValue(t.vc[from], ev.s, FC.sealed(t, from, ev.v)) ? { v: ev.v, s: ev.s } : { v: -1 };
      return maybeScore(b, ctx);
    }
    return b;
  };

  // What every copy can check for itself once a card is shown: the commitment, the public value, the card,
  // and every opened vote. Returns { ok, o, why }.
  FC.checkReveal = function (t) {
    var id, v;
    if (!t || !t.res || !t.res.ok || !t.rv || !t.rv.ok || !t.c) return { ok: false, why: 'missing' };
    if (S.publicValue(t.seeds) !== t.pub) return { ok: false, why: 'public' };
    if (!S.checkCommit(t.c[t.q], t.rv.salt, t.rv.nonce)) return { ok: false, why: 'commit' };
    var o = FC.card(t.q, t.rv.nonce, t.pub);
    if (o !== t.res.o || t.bits[t.q] !== o) return { ok: false, why: 'card' };
    for (id in t.vo) { v = t.vo[id]; if (v && v.v >= 0 && !S.checkValue(t.vc[id], v.s, FC.sealed(t, id, v.v))) return { ok: false, why: 'vote' }; }
    return { ok: true, o: o };
  };
  // The points one shown card gives, worked out from the opened votes alone: { id: points }.
  FC.pointsOf = function (t) {
    var out = {}, o = t.res.o;
    t.voters.forEach(function (id) {
      var v = t.vo[id];
      if (!v || (v.v !== 0 && v.v !== 1)) return;
      if (v.v === o) out[id] = (out[id] | 0) + 1; else out[t.hot] = (out[t.hot] | 0) + 1;
    });
    return out;
  };

  // Best first: [{ id, pts, rank }] for everyone dealt into this game, leavers included.
  FC.standing = function (b) { return Party.scores.rank(b.scores || {}, b.players || []); };
  // Up to three awards for the final screen: [{ k, ids, n }]; everyone who tied for one has it. k: 'fibber' (most people
  // fooled by a fib), 'detector' (most right verdicts), 'doubted' (most people who took their truth for a fib).
  FC.awards = function (b) {
    var out = [];
    [['fibber', 'fool'], ['detector', 'right'], ['doubted', 'doubt']].forEach(function (a) {
      var ids = [], n = 0;
      (b.players || []).forEach(function (id) { var x = (b.stats[id] || {})[a[1]] | 0; if (x > n) { n = x; ids = [id]; } else if (n && x === n) ids.push(id); });
      if (ids.length) out.push({ k: a[0], ids: ids, n: n });
    });
    return out;
  };

  FC.game = { id: FC.id, init: FC.init, reduce: FC.reduce, holders: FC.holders };
})(typeof window !== 'undefined' ? window : globalThis);
