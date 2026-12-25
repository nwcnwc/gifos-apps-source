// Noise Department rules. Pure: no page, no platform, no clock. The scorekeeper's copy runs reduce(); every copy
// uses the same helpers to check a reveal and to count the points, so they all agree.
//
//   deal    every player is given one family of briefs (public) and draws one brief from it that only their own
//           device can work out: a PRIVATE FAIR DRAW (party-kit). All commitments are locked before anyone adds
//           randomness, so nobody can peek and nobody can choose.
//   make    everyone records one short noise. The board holds the hash of the clip, so it cannot be swapped later.
//   listen  one turn per clip. The maker's device puts out four briefs of the family; everyone else commits to one.
//   open    the maker opens the draw, the others open their picks. Every copy checks all of it.
//   replay  everyone hears the noise at the same moment, still muted, before any screen shows the answer (together.js).
//           The maker may ask for this once more after the answer
//   show    what it was, who picked what, and the maker shows on camera how it was done
//   vote    the funniest clip, again committed first and opened together (count)
(function (root) {
  'use strict';
  var Party = root.Party, S = Party.secrets, U = Party.util;
  var ND = root.NoiseDept || (root.NoiseDept = {});

  ND.MIN = 3; ND.MAX = 12;
  ND.CHOICES = 4;
  ND.DEAL_MS = 8000;          // each half of the deal: the commitments, then the randomness
  ND.MAKE_MS = 90000;
  ND.LISTEN_MS = 30000;
  ND.OPEN_MS = 5000;
  ND.BEAT_MS = 800;           // 3, 2, 1: three beats
  ND.LEAD_MS = 3200;          // from the start of the replay to the noise: the beats, and time for every device to hear of it
  ND.TAIL_MS = 500;           // after the noise, before the answer
  ND.PLAYS = 2;               // the shared replay, and once more if the maker asks for it
  ND.SHOW_MS = 20000;
  ND.VOID_MS = 4000;
  ND.VOTE_MS = 14000;         // and VOTE_EACH_MS more for every clip on the list
  ND.VOTE_EACH_MS = 4000;
  ND.RIGHT = 2; ND.MAKER = 1; ND.FUNNY = 3;

  // ---------------------------------------------------------------- the briefs ----
  var flat = null, fams = null;
  function load() {
    var c = root.PARTY_CONTENT || { families: [] };
    flat = []; fams = [];
    c.families.forEach(function (f, i) {
      var ix = [];
      f.briefs.forEach(function (x) { ix.push(flat.length); flat.push({ id: x.id, text: x.text, fam: i }); });
      fams.push({ id: f.id, name: f.name, briefs: ix });
    });
  }
  ND.briefs = function () { if (!flat) load(); return flat; };
  ND.families = function () { if (!fams) load(); return fams; };
  ND.text = function (i) { var b = ND.briefs()[i]; return b ? b.text : ''; };

  // ---------------------------------------------------------------- the draw ----
  // The name of one deal: every commitment in it. A player's randomness names it.
  ND.dealId = function (deal) {
    var parts = ['noise deal v1'];
    Object.keys(deal).sort().forEach(function (id) { if (deal[id].c) parts.push(id, deal[id].c); });
    return U.hashId.apply(null, parts);
  };
  // What a player's draw follows from besides their own nonce: the randomness of everybody else.
  ND.pubFor = function (seeds, id) {
    var o = {}, n = 0, k;
    for (k in seeds) if (k !== id) { o[k] = seeds[k]; n++; }
    return n ? S.publicValue(o) : null;
  };
  // The same for one player on this board. Somebody whose order got lost while everyone records (their device
  // restarted, or their half of the deal came too late) is dealt once more, with fresh randomness: b.redeal.
  ND.pubOf = function (b, id) {
    var r = b.redeal && b.redeal[id];
    return r ? (r.ok ? S.publicValue(r.s) : null) : ND.pubFor(b.seeds, id);
  };
  // The brief and the four choices: { target, opts: [4 brief numbers, in the order shown] }.
  ND.hand = function (nonce, pub, pool) {
    var four = S.draw(nonce, pub, pool.length, ND.CHOICES), order = S.draw(nonce, pub + '.order', ND.CHOICES, ND.CHOICES);
    return { target: pool[four[0]], opts: order.map(function (i) { return pool[four[i]]; }) };
  };
  ND.clipHash = function (a) { return U.hashId('noise clip v1', String(a)); };

  // ---------------------------------------------------------------- points ----
  // opened: { id: { v } }, v and target are places 0..3. A right guess 2, the maker 1 for each.
  ND.points = function (maker, opened, target, objected) {
    var gain = {}, right = [];
    Object.keys(opened || {}).forEach(function (id) {
      if (id === maker || (objected || []).indexOf(id) >= 0) return;
      if (opened[id].v === target) { right.push(id); gain[id] = ND.RIGHT; } else gain[id] = 0;
    });
    gain[maker] = right.length * ND.MAKER;
    return { gain: gain, right: right };
  };
  // The funniest clip: most votes, 3 points; clips that tie each get them. Nobody voted: nobody gets them.
  ND.tally = function (list, opened) {
    var n = {}, best = 0, win;
    list.forEach(function (id) { n[id] = 0; });
    Object.keys(opened || {}).forEach(function (id) { var v = opened[id].v; if (v !== id && n[v] != null) n[v]++; });
    list.forEach(function (id) { if (n[id] > best) best = n[id]; });
    win = best ? list.filter(function (id) { return n[id] === best; }) : [];
    return { n: n, best: best, win: win };
  };
  // What a locked guess or vote says: which deal, which turn (or 'vote'), whose, and the choice. So a commitment copied from
  // another player's cannot be opened under any other name, nor in another turn or game.
  ND.sealed = function (b, what, id, v) { return ['noise choice v2', b.cid, what, id, v]; };
  // Every copy checks a reveal against what the board locked before.
  ND.check = function (b) {
    var t = b.turn, d = t && b.deal[t.maker], h, id, i, p;
    if (!t || !t.rv || !d) return { ok: false, why: 'none' };
    if (!S.checkCommit(d.c, t.rv.salt, t.rv.nonce)) return { ok: false, why: 'commit' };
    h = ND.hand(t.rv.nonce, ND.pubOf(b, t.maker), d.pool);
    if (JSON.stringify(h.opts) !== JSON.stringify(t.opts) || h.opts.indexOf(h.target) !== t.target) return { ok: false, why: 'brief' };
    for (id in t.opened) {
      p = null; for (i = 0; i < t.picks.length; i++) if (t.picks[i].id === id) p = t.picks[i];
      if (!p || !S.checkValue(p.c, t.opened[id].s, ND.sealed(b, t.key, id, t.opened[id].v))) return { ok: false, why: 'pick' };
    }
    return { ok: true };
  };
  // The same for the vote: each one counted was committed to before, and is for somebody else's clip.
  ND.checkVote = function (b) {
    var w = b.vote, by = {};
    w.picks.forEach(function (p) { by[p.id] = p.c; });
    return Object.keys(w.opened).every(function (id) { var o = w.opened[id]; return !!by[id] && o.v !== id && w.list.indexOf(o.v) >= 0 && S.checkValue(by[id], o.s, ND.sealed(b, 'vote', id, o.v)); });
  };
  // A finished turn on the log carries the maker's opened draw. Only the maker's device could open it, so a turn that
  // was never played cannot be written down for somebody who has not opened theirs.
  ND.proof = function (b, l) {
    var d = b.deal && b.deal[l.m], r = l.r, pub, h;
    if (!d || !d.c || !r || !S.checkCommit(d.c, r.salt, r.nonce)) return false;
    pub = ND.pubOf(b, l.m); if (!pub) return false;
    h = ND.hand(r.nonce, pub, d.pool);
    return JSON.stringify(h.opts) === JSON.stringify(l.w) && h.opts.indexOf(h.target) === l.t && h.target === l.b;
  };
  // The orders one player can be dealt: all of one family that nobody has seen tonight. Every copy can work that out.
  ND.poolOf = function (fam, used) { var f = ND.families()[fam]; return f ? f.briefs.filter(function (x) { return used.indexOf(x) < 0; }) : []; };
  // The scores follow from the log of finished turns and the vote. Returns the scores as they should be.
  ND.count = function (b) {
    var want = {}, w;
    (b.players || []).forEach(function (id) { want[id] = 0; });
    (b.log || []).forEach(function (l) { var g = ND.points(l.m, l.v, l.t, l.o).gain, id; for (id in g) want[id] = (want[id] | 0) + g[id]; });
    if (b.vote && b.vote.done) { w = ND.tally(b.vote.list, b.vote.opened).win; w.forEach(function (id) { want[id] = (want[id] | 0) + ND.FUNNY; }); }
    return want;
  };

  // ---------------------------------------------------------------- the board ----
  ND.init = function () { return { v: 1, phase: 'lobby', gid: 0, used: [], names: {}, players: [], scores: {}, log: [] }; };
  ND.holders = function (b) { return b && b.turn && (b.phase === 'listen' || b.phase === 'open') ? [b.turn.maker] : []; };
  function hereIds(ctx) { return ctx.players.filter(function (p) { return p.here; }).map(function (p) { return p.id; }); }
  function live(b, ctx) { var h = hereIds(ctx); return b.players.filter(function (id) { return h.indexOf(id) >= 0; }); }
  function names(b, ctx) { ctx.players.forEach(function (p) { if (p.name) b.names[p.id] = String(p.name).slice(0, 24); }); }
  function clock(b, id, ms) { b.clock = { id: id + b.gid, ms: ms }; }
  function guessers(b, ctx) { return live(b, ctx).filter(function (id) { return id !== b.turn.maker; }); }
  function str(x, min, max) { return typeof x === 'string' && x.length >= min && x.length <= max; }
  function has(list, id) { return list.some(function (p) { return p.id === id; }); }
  function over(b, note) { b.phase = 'over'; b.note = note || null; b.turn = null; delete b.clock; return b; }

  // One family for each player, with at least four briefs nobody has seen tonight. No family twice in a game.
  function families(b, n, rnd) {
    function fresh() {
      return ND.families().map(function (f, i) { return { fam: i, pool: ND.poolOf(i, b.used) }; }).filter(function (f) { return f.pool.length >= ND.CHOICES; });
    }
    var list = fresh(), i, j, x;
    if (list.length < n) { b.used = []; list = fresh(); }
    for (i = list.length - 1; i > 0; i--) { j = Math.floor(rnd() * (i + 1)) % (i + 1); x = list[i]; list[i] = list[j]; list[j] = x; }
    return list.slice(0, n);
  }
  function start(b, ctx) {
    var ids = hereIds(ctx).slice(0, ND.MAX), f;
    if (ids.length < ND.MIN) return b;
    f = families(b, ids.length, ctx.rand);
    b.gid = (b.gid | 0) + 1; b.players = ids; b.scores = {}; b.log = []; b.note = null; b.turn = null; b.vote = null; b.no = 0;
    b.deal = {}; b.cid = null; b.seeds = {}; b.redeal = {}; b.clips = {}; b.out = {}; b.done = [];
    ids.forEach(function (id, i) { b.scores[id] = 0; b.deal[id] = { fam: f[i].fam, pool: f[i].pool, c: null }; });
    names(b, ctx);
    b.phase = 'deal'; clock(b, 'commit', ND.DEAL_MS);
    return b;
  }
  // The deal goes on when everyone here has done their part, or when time is up.
  function dealOn(b, ctx, timeUp) {
    var l = live(b, ctx), n;
    if (!b.cid) {
      n = b.players.filter(function (id) { return b.deal[id].c; }).length;
      if (n >= 2 && (timeUp || l.every(function (id) { return b.deal[id].c; }))) { b.cid = ND.dealId(b.deal); clock(b, 'seed', ND.DEAL_MS); return b; }
      return timeUp ? over(b, 'nodeal') : b;
    }
    n = Object.keys(b.seeds).length;
    if (n >= 2 && (timeUp || l.every(function (id) { return b.seeds[id]; }))) {
      b.players.forEach(function (id) { if (!b.deal[id].c) b.out[id] = 'lost'; });
      b.phase = 'make'; clock(b, 'make', ND.MAKE_MS);
      return makeOn(b, ctx);
    }
    return timeUp ? over(b, 'nodeal') : b;
  }
  function makeOn(b, ctx, timeUp) {
    var l = live(b, ctx);
    if (l.length < 2) return over(b, 'few');
    if (timeUp || l.every(function (id) { return b.clips[id] || b.out[id]; })) {
      if (!Object.keys(b.clips).length) return over(b, 'noclips');
      return openTurn(b, ctx);
    }
    return b;
  }
  function pending(b) { return b.players.filter(function (id) { return b.clips[id] && !b.out[id] && b.done.indexOf(id) < 0; }); }
  ND.turnsLeft = function (b) { return b.clips ? pending(b).length : 0; };
  function openTurn(b, ctx) {
    var l, maker;
    // late joiners are dealt in now: they guess and vote
    ctx.players.forEach(function (p) {
      if (!p.here || b.players.indexOf(p.id) >= 0 || b.players.length >= ND.MAX) return;
      b.players.push(p.id); b.scores[p.id] = 0;
    });
    names(b, ctx); b.turn = null;
    l = live(b, ctx);
    if (l.length < 2) return over(b, 'few');
    maker = pending(b).filter(function (id) { return l.indexOf(id) >= 0; })[0];
    if (!maker) return openVote(b, ctx);
    b.no += 1; b.done.push(maker);
    b.turn = { no: b.no, key: b.gid + '.' + b.no, maker: maker, opts: null, heard: [], picks: [], plays: 0, opened: {}, rv: null, target: null, gain: null, objected: [], end: null };
    b.phase = 'listen'; clock(b, 'listen' + b.no + '.', ND.LISTEN_MS);
    return b;
  }
  function voidTurn(b, why) { b.turn.end = why; b.phase = 'void'; clock(b, 'void' + b.no + '.', ND.VOID_MS); return b; }
  function toOpen(b) { b.phase = 'open'; clock(b, 'open' + b.no + '.', ND.OPEN_MS); return b; }
  function toReplay(b) {
    var t = b.turn, c = b.clips[t.maker];
    t.plays += 1; b.phase = 'replay';
    clock(b, 'replay' + b.no + '.' + t.plays + '.', ND.LEAD_MS + (c ? c.ms : 0) + ND.TAIL_MS);
    return b;
  }
  function toShow(b) { b.phase = 'show'; clock(b, 'show' + b.no + '.' + b.turn.plays + '.', ND.SHOW_MS); return b; }
  function listenOn(b, ctx) {
    var g = guessers(b, ctx);
    if (!g.length) return voidTurn(b, 'alone');
    return b.turn.opts && g.every(function (id) { return has(b.turn.picks, id); }) ? toOpen(b) : b;
  }
  function score(b) {
    var t = b.turn, id, v = {};
    t.gain = ND.points(t.maker, t.opened, t.target, t.objected).gain;
    for (id in t.gain) Party.scores.add(b.scores, id, t.gain[id]);
    for (id in t.opened) v[id] = { v: t.opened[id].v };
    b.log.push({ k: t.key, m: t.maker, t: t.target, b: t.opts[t.target], w: t.opts.slice(), v: v, o: [], r: { salt: t.rv.salt, nonce: t.rv.nonce } });
    return toShow(b);
  }
  function openOn(b, ctx) {
    var t = b.turn, h = hereIds(ctx);
    return t.rv && t.picks.every(function (p) { return t.opened[p.id] || h.indexOf(p.id) < 0; }) ? toReplay(b) : b;
  }
  function openVote(b, ctx) {
    var l = live(b, ctx), list = b.log.map(function (x) { return x.m; }).filter(function (id) { return l.indexOf(id) >= 0; });
    if (list.length < 2 || l.length < 3) return over(b, null);
    b.vote = { list: list, picks: [], opened: {}, done: false };
    b.phase = 'vote'; clock(b, 'vote', ND.VOTE_MS + ND.VOTE_EACH_MS * list.length);
    return b;
  }
  function voteOn(b, ctx) {
    var l = live(b, ctx);
    if (!l.every(function (id) { return has(b.vote.picks, id); })) return b;
    b.phase = 'count'; clock(b, 'count', ND.OPEN_MS); return b;
  }
  function finish(b) {
    b.vote.done = true;
    ND.tally(b.vote.list, b.vote.opened).win.forEach(function (id) { Party.scores.add(b.scores, id, ND.FUNNY); });
    return over(b, null);
  }
  function countOn(b, ctx) {
    var h = hereIds(ctx);
    return b.vote.picks.every(function (p) { return b.vote.opened[p.id] || h.indexOf(p.id) < 0; }) ? finish(b) : b;
  }

  ND.reduce = function (b, ev, ctx) {
    var from = ev.from, idle = b.phase === 'lobby' || b.phase === 'over', t = b.turn, seated, player, d, all, i, o, p, h;
    if (ev.t === '@people' || ev.t === '@away') {
      if (idle) return b;
      names(b, ctx);
      if (t && ND.holders(b).length && (!ctx.seated(t.maker) || (ev.t === '@away' && ev.id === t.maker))) return voidTurn(b, 'left');
      switch (b.phase) {
        case 'deal': return live(b, ctx).length < 2 ? over(b, 'few') : dealOn(b, ctx);
        case 'make': return makeOn(b, ctx);
        case 'listen': return listenOn(b, ctx);
        case 'open': return openOn(b, ctx);
        case 'vote': return voteOn(b, ctx);
        case 'count': return countOn(b, ctx);
      }
      return b;
    }
    if (ev.t === '@time') {
      switch (b.phase) {
        case 'deal': return dealOn(b, ctx, true);
        case 'make': return makeOn(b, ctx, true);
        case 'listen': return !guessers(b, ctx).length ? voidTurn(b, 'alone') : t.opts ? toOpen(b) : voidTurn(b, 'noreveal');
        case 'open': return t.rv ? toReplay(b) : voidTurn(b, 'noreveal');
        case 'replay': return t.gain ? toShow(b) : score(b);      // the points are given once
        case 'show': case 'void': return openTurn(b, ctx);
        case 'vote': b.phase = 'count'; clock(b, 'count', ND.OPEN_MS); return b;
        case 'count': return finish(b);
      }
      return b;
    }
    seated = ctx.seated(from); player = seated && b.players.indexOf(from) >= 0;
    switch (ev.t) {
      case 'seen':
        // the briefs this device has already seen tonight (kept in its own file): not dealt again
        if (!idle || !seated || !Array.isArray(ev.ids)) return b;
        all = ND.briefs();
        for (i = 0; i < ev.ids.length && i < 400; i++) { o = ev.ids[i]; if (o === (o | 0) && o >= 0 && o < all.length && b.used.indexOf(o) < 0) b.used.push(o); }
        return b;
      case 'start': return idle && seated ? start(b, ctx) : b;
      case 'lobby': if (b.phase === 'over' && seated) { b.phase = 'lobby'; b.turn = null; } return b;
      case 'end': return idle || !player ? b : over(b, 'ended');
    }
    if (idle || !player) return b;
    if (ev.g !== undefined ? ev.g !== b.gid : !t || ev.key !== t.key) return b;
    d = b.deal[from];
    switch (ev.t) {
      case 'commit':
        if (b.phase !== 'deal' || b.cid || !d || d.c || !str(ev.c, 20, 64)) return b;
        d.c = ev.c; return dealOn(b, ctx);
      case 'seed':
        if (b.phase !== 'deal' || !b.cid || ev.c !== b.cid || b.seeds[from] || !str(ev.r, 20, 64)) return b;
        b.seeds[from] = ev.r; return dealOn(b, ctx);
      case 'clip':
        if (b.phase !== 'make' || ev.g === undefined || !d || b.clips[from] || b.out[from] || !str(ev.h, 20, 64)) return b;
        b.clips[from] = { h: ev.h, ms: Math.max(0, Math.min(3000, ev.ms | 0)) }; return makeOn(b, ctx);
      case 'pass':
        if (b.phase !== 'make' || ev.g === undefined || !d || b.clips[from] || b.out[from]) return b;
        b.out[from] = 'pass'; return makeOn(b, ctx);
      case 'unpass':      // the microphone works after all
        if (b.phase !== 'make' || ev.g === undefined || b.out[from] !== 'pass') return b;
        delete b.out[from]; return b;
      case 'forfeit':
        // my device restarted and has lost my brief. While everyone records I may ask for another one (recommit);
        // later I guess and vote only
        if (ev.g === undefined || !d || b.out[from] || b.phase === 'deal') return b;
        if (t && t.maker === from) { if (!ND.holders(b).length) return b; b.out[from] = 'lost'; return voidTurn(b, 'restart'); }
        if (b.done.indexOf(from) >= 0) return b;
        b.out[from] = 'lost'; delete b.clips[from];
        // (once more: the phase does not end on this alone, the new order is asked for in the same moment)
        return b.phase === 'make' && b.redeal[from] ? makeOn(b, ctx) : b;
      case 'recommit':
        if (b.phase !== 'make' || ev.g === undefined || !d || b.out[from] !== 'lost' || b.redeal[from] || !str(ev.c, 20, 64)) return b;
        d.c = ev.c; b.redeal[from] = { s: {}, ok: false }; delete b.out[from];
        return b;
      case 'reseed':
        p = b.redeal[ev.to];
        if (b.phase !== 'make' || ev.g === undefined || !p || p.ok || from === ev.to || p.s[from] || b.deal[ev.to].c !== ev.c || !str(ev.r, 20, 64)) return b;
        p.s[from] = ev.r;
        p.ok = Object.keys(p.s).length >= Math.min(2, live(b, ctx).filter(function (id) { return id !== ev.to; }).length);
        return b;
      case 'opts':
        if (b.phase !== 'listen' || from !== t.maker || t.opts || !Array.isArray(ev.o) || ev.o.length !== ND.CHOICES) return b;
        if (!ev.o.every(function (x, j) { return d.pool.indexOf(x) >= 0 && ev.o.indexOf(x) === j; })) return b;
        t.opts = ev.o.slice(); t.opts.forEach(function (x) { if (b.used.indexOf(x) < 0) b.used.push(x); });
        return b;
      case 'hear':        // this player has begun to listen: something for the maker to watch
        if (b.phase !== 'listen' || ev.key === undefined || from === t.maker || t.heard.indexOf(from) >= 0) return b;
        t.heard.push(from); return b;
      case 'pick':
        if (b.phase !== 'listen' || !t.opts || from === t.maker || has(t.picks, from) || !str(ev.c, 20, 64)) return b;
        t.picks.push({ id: from, c: ev.c }); return listenOn(b, ctx);
      case 'rv':
        if (b.phase !== 'open' || from !== t.maker || t.rv || ev.key === undefined) return b;
        if (!S.checkCommit(d.c, ev.salt, ev.nonce)) return voidTurn(b, 'badreveal');
        h = ND.hand(ev.nonce, ND.pubOf(b, from), d.pool);
        if (JSON.stringify(h.opts) !== JSON.stringify(t.opts)) return voidTurn(b, 'badreveal');
        t.rv = { salt: ev.salt, nonce: ev.nonce }; t.target = h.opts.indexOf(h.target);
        return openOn(b, ctx);
      case 'open':
        if (b.phase !== 'open' || ev.key === undefined || t.opened[from]) return b;
        p = null; t.picks.forEach(function (x) { if (x.id === from) p = x; });
        if (!p || ev.v !== (ev.v | 0) || ev.v < 0 || ev.v >= ND.CHOICES || !S.checkValue(p.c, ev.s, ND.sealed(b, t.key, from, ev.v))) return b;
        t.opened[from] = { v: ev.v, s: String(ev.s) }; return openOn(b, ctx);
      case 'object':
        // "The guess shown under my name is not the one I made." It is struck, with the maker's point for it.
        if (!t || !t.gain || (b.phase !== 'show' && b.phase !== 'replay') || ev.key === undefined || from === t.maker || !t.opened[from] || t.objected.indexOf(from) >= 0) return b;
        t.objected.push(from); b.log[b.log.length - 1].o = t.objected.slice();
        for (i in t.gain) Party.scores.add(b.scores, i, -t.gain[i]);
        t.gain = ND.points(t.maker, t.opened, t.target, t.objected).gain;
        for (i in t.gain) Party.scores.add(b.scores, i, t.gain[i]);
        return b;
      case 'again':       // "Play it for everyone again"
        return b.phase === 'show' && from === t.maker && ev.key !== undefined && t.plays < ND.PLAYS ? toReplay(b) : b;
      case 'next': return b.phase === 'show' && from === t.maker && ev.key !== undefined ? openTurn(b, ctx) : b;
      case 'vote':
        if (b.phase !== 'vote' || ev.g === undefined || has(b.vote.picks, from) || !str(ev.c, 20, 64)) return b;
        b.vote.picks.push({ id: from, c: ev.c }); return voteOn(b, ctx);
      case 'vopen':
        if (b.phase !== 'count' || ev.g === undefined || b.vote.opened[from]) return b;
        p = null; b.vote.picks.forEach(function (x) { if (x.id === from) p = x; });
        if (!p || ev.v === from || b.vote.list.indexOf(ev.v) < 0 || !S.checkValue(p.c, ev.s, ND.sealed(b, 'vote', from, ev.v))) return b;
        b.vote.opened[from] = { v: ev.v, s: String(ev.s) }; return countOn(b, ctx);
    }
    return b;
  };

  // ---------------------------------------------------------------- the final screen ----
  ND.standing = function (b) { return Party.scores.rank(b.scores || {}, b.players || []); };
  // funny: the clip(s) that won the vote. ears: the most right guesses. clear: the noise most people got.
  // miss: the wrong order that most players took for the right one (two or more).
  // mystery: the noise fewest got (only below half, and never the same person as clear). Ties: the earlier seat or turn.
  ND.awards = function (b) {
    var out = {}, n = {}, best = 0, hi = 0, lo = 0.5, w;
    if (b.vote && b.vote.done) { w = ND.tally(b.vote.list, b.vote.opened); if (w.win.length) out.funny = { ids: w.win, n: w.best }; }
    (b.log || []).forEach(function (l) {
      var p = ND.points(l.m, l.v, l.t, l.o), of = Object.keys(p.gain).length - 1, r = of > 0 ? p.right.length / of : -1, miss = {};
      p.right.forEach(function (id) { n[id] = (n[id] | 0) + 1; });
      Object.keys(l.v).forEach(function (id) { var v = l.v[id].v; if (v !== l.t && (l.o || []).indexOf(id) < 0 && l.w) { miss[v] = (miss[v] | 0) + 1; if (miss[v] >= 2 && (!out.miss || miss[v] > out.miss.n)) out.miss = { id: l.m, n: miss[v], b: l.b, w: l.w[v] }; } });
      if (r > hi) { hi = r; out.clear = { id: l.m, n: p.right.length, of: of, b: l.b }; }
      if (r >= 0 && r < lo) { lo = r; out.mystery = { id: l.m, n: p.right.length, of: of, b: l.b }; }
    });
    (b.players || []).forEach(function (id) { if ((n[id] | 0) > best) { best = n[id]; out.ears = { id: id, n: best }; } });
    if (out.mystery && out.clear && out.mystery.id === out.clear.id) delete out.mystery;
    return out;
  };

  ND.game = { id: 'noise-department', init: ND.init, reduce: ND.reduce, holders: ND.holders };
})(typeof window !== 'undefined' ? window : globalThis);
