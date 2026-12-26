// Spot the Change rules. Pure: no page, no platform, no clock. The scorekeeper's copy runs reduce(); every
// copy uses the same helpers to check a reveal and to add up a turn, so they all agree.
//
//   One player, the Changer, is studied for a few seconds. The Changer ducks out of the picture, changes two
//   things, comes back and picks the two zones they are in. The zones are a SIMULTANEOUS-ANSWER secret
//   (party-kit): the Changer publishes only a salted commitment, and how many zones it covers, before anyone
//   may tap. Taps travel boxed to the Changer, who answers each with "found" or "not there" and nothing else.
//   When the turn ends the Changer opens the commitment and every copy checks it.
//
//   Looking has to beat guessing: there is one tap more than there are changes, a wrong tap takes a point
//   back, and only a hunt without a wrong tap can be the first.
(function (root) {
  'use strict';
  var Party = root.Party, S = Party.secrets;
  var SC = root.SpotChange = {};
  var CONTENT = root.PARTY_CONTENT || { zones: [], ideas: [], tips: [] };

  SC.MIN = 3;            // people needed to start
  SC.CAP = 8;            // players dealt in; more people watch
  SC.CHANGES = 2;        // things to change in a turn, each in its own zone
  SC.READY_MS = 5000;    // make the Changer's video large; the first turn of a game gives more time for it
  SC.READY1_MS = 9000;
  SC.LOOK_MS = 12000;    // everyone studies the Changer
  SC.AWAY_MS = 25000;    // at most: the Changer, out of the picture, changes two things, comes back, picks the zones, taps Done
  SC.LAST_MS = 6000;     // once more, when the time is up and no zone was picked
  SC.SIT_MS = 3000;      // after Done: the Changer sits back
  SC.FIND_MS = 25000;    // tap the zones
  SC.LOCK_MS = 5000;     // a wrong tap locks that player
  SC.LOCK_SLACK = 4500;  // what the Changer and the scorekeeper insist on between two taps of one player
  SC.SHOW_MS = 12000;    // the Changer shows it; the others say whether they could see it
  SC.TALLY_MS = 6000;    // the points of the turn
  SC.VOID_MS = 5000;     // a turn that scores nothing
  SC.FOUND = 1; SC.WRONG = 1; SC.FIRST = 1;   // for each change found; back for each wrong tap, never below 0; on top for the first to find all without one

  // A zone is known in the program only by its long token ('zone-hair'), never by a bare word or a number.
  SC.ZONES = (CONTENT.zones || []).map(function (z) { return { id: 'zone-' + z.id, k: z.id, name: z.name }; });
  SC.IDEAS = (CONTENT.ideas || []).map(function (x) { return { id: x.id, zone: 'zone-' + x.zone, t: x.t, prop: x.prop ? 1 : 0 }; });
  SC.TIPS = CONTENT.tips || [];
  SC.isZone = function (z) { return typeof z === 'string' && SC.ZONES.some(function (x) { return x.id === z; }); };
  SC.zone = function (z) { for (var i = 0; i < SC.ZONES.length; i++) if (SC.ZONES[i].id === z) return SC.ZONES[i]; return null; };
  SC.idea = function (id) { for (var i = 0; i < SC.IDEAS.length; i++) if (SC.IDEAS[i].id === id) return SC.IDEAS[i]; return null; };

  // The zones of a turn travel as one text, in the order of the picture: 'zone-hair+zone-top'.
  SC.join = function (list) { return SC.ZONES.map(function (z) { return z.id; }).filter(function (z) { return (list || []).indexOf(z) >= 0; }).join('+'); };
  // ... and back to a list; an empty list when the text is not exactly what join() makes.
  SC.split = function (text) {
    var list = typeof text === 'string' && text ? text.split('+') : [];
    return list.length && list.length <= SC.CHANGES && list.every(SC.isZone) && SC.join(list) === text ? list : [];
  };

  // What was changed travels beside the zones, in the same order: 'sc-hair-12+own'. Each is one of the Changer's ideas
  // for that zone, or 'own'. The commitment covers both texts, so neither can be changed once the hunt is on.
  SC.whats = function (zone, what) {
    var zs = SC.split(zone), ws = typeof what === 'string' && what ? what.split('+') : [];
    return zs.length && ws.length === zs.length && ws.every(function (w, i) { var x = SC.idea(w); return w === 'own' || !!(x && x.zone === zs[i]); }) ? ws : [];
  };
  SC.sealText = function (zone, what) { return zone + '|' + what; };

  // Three ideas for the Changer: from three different zones, at most one that needs a thing the Changer may
  // not have, none that was shown tonight (until every idea has been shown). rnd() is the Changer's own.
  SC.pickIdeas = function (rnd, used) {
    var no = {}, pool, out = [], zones = {}, prop = 0, i, j, x, tries;
    (used || []).forEach(function (id) { no[id] = 1; });
    pool = SC.IDEAS.filter(function (x) { return !no[x.id]; });
    if (pool.length < 9) pool = SC.IDEAS.slice();
    for (i = pool.length - 1; i > 0; i--) { j = Math.floor(rnd() * (i + 1)); x = pool[i]; pool[i] = pool[j]; pool[j] = x; }
    for (tries = 0; tries < 2 && out.length < 3; tries++) {
      for (i = 0; i < pool.length && out.length < 3; i++) {
        x = pool[i];
        if (out.indexOf(x) >= 0 || zones[x.zone]) continue;
        if (x.prop && prop >= 1 && tries === 0) continue;
        out.push(x); zones[x.zone] = 1; prop += x.prop;
      }
    }
    return out;
  };

  // ---------------------------------------------------------------- helpers ----
  function hereIds(ctx) { return ctx.players.filter(function (p) { return p.here; }).map(function (p) { return p.id; }); }
  function seatedIds(ctx) { return ctx.players.map(function (p) { return p.id; }); }
  function names(b, ctx) { ctx.players.forEach(function (p) { if (p.name) b.names[p.id] = p.name; }); }
  function clock(b, id, ms) { b.clock = { id: id, ms: ms }; }
  function dealtHere(b, ctx) { var h = hereIds(ctx); return (b.players || []).filter(function (id) { return h.indexOf(id) >= 0; }); }
  SC.taps = function (t) { return (t.n | 0) + 1; };                                             // taps each player has in a turn
  SC.foundAll = function (t, id) { return t.n > 0 && (t.got[id] | 0) >= t.n; };
  SC.tapsLeft = function (t, id) { return SC.foundAll(t, id) ? 0 : Math.max(0, SC.taps(t) - (t.got[id] | 0) - (t.miss[id] | 0)); };
  // The first to find every change without a wrong tap, or null.
  SC.first = function (t, among) {
    var f = t.fin.filter(function (id) { return !t.miss[id] && SC.foundAll(t, id) && (!among || among.indexOf(id) >= 0); });
    return f.length ? f[0] : null;
  };
  // Who found the change number i, and who missed it: { yes, no }. Someone who found only some of them is named only
  // when the Changer's answer about them fits the number of finds on the board.
  SC.foundBy = function (t, i, among) {
    var out = { yes: [], no: [] };
    (among || t.cnt || t.guessers).forEach(function (id) {
      var g = t.got[id] | 0, w = t.who && t.who[id];
      if (SC.foundAll(t, id)) out.yes.push(id);
      else if (!g) out.no.push(id);
      else if (w && w.length === g) out[w.indexOf(i) >= 0 ? 'yes' : 'no'].push(id);
    });
    return out;
  };
  // The guessers who still count: dealt into this turn, seated and here.
  function live(t, ctx) { return t.guessers.filter(function (id) { return ctx.seated(id) && ctx.here(id); }); }

  SC.init = function () {
    return { phase: 'lobby', gid: 0, cfg: { laps: 0 }, laps: 1, players: [], scores: {}, held: {}, names: {}, used: [], log: [], again: {}, best: null, stats: { first: {}, fooled: {}, wild: {} }, turn: null, last: null, note: '' };
  };
  // Who holds a secret the turn cannot end without: the Changer, until the zones have been opened.
  SC.holders = function (b) {
    var t = b.turn;
    if (!t || t.done) return [];
    if (b.phase === 'ready' || b.phase === 'look' || b.phase === 'away' || b.phase === 'find' || (b.phase === 'show' && !t.ok)) return [t.changer];
    return [];
  };
  // How many turns as the Changer each player gets: asked for in the lobby, or twice at a table of three.
  SC.lapsFor = function (cfg, n) { return cfg.laps === 1 || cfg.laps === 2 ? cfg.laps : (n <= 3 ? 2 : 1); };
  SC.turnsLeft = function (b, here) {
    var n = 0;
    (b.players || []).forEach(function (id) { if (!here || here.indexOf(id) >= 0) n += Math.max(0, b.laps - (b.held[id] | 0)); });
    return n;
  };

  function start(b, ctx) {
    var ids = hereIds(ctx).slice(0, SC.CAP);
    b.gid = (b.gid | 0) + 1; b.players = ids; b.scores = {}; b.held = {}; b.again = {}; b.log = []; b.best = null; b.note = ''; b.last = null;
    b.stats = { first: {}, fooled: {}, wild: {} };
    b.laps = SC.lapsFor(b.cfg, ids.length);
    ids.forEach(function (id) { b.scores[id] = 0; b.held[id] = 0; });
    b.no = 0;
    return openTurn(b, ctx);
  }
  function over(b, note) { b.phase = 'over'; b.turn = null; b.note = note || ''; delete b.clock; return b; }
  function openTurn(b, ctx) {
    var hereNow, can, changer, t, o = b.turn;
    // a Changer who was gone (a device that slept) gets the turn back, once in a game
    if (o && o.gone === 'left' && !b.again[o.changer]) { b.again[o.changer] = o.no; b.held[o.changer] = Math.max(0, (b.held[o.changer] | 0) - 1); }
    // people who sat down since the last turn are dealt in now, level with whoever has changed least
    seatedIds(ctx).forEach(function (id) {
      if (b.players.indexOf(id) >= 0 || b.players.length >= SC.CAP) return;
      b.players.push(id); b.scores[id] = b.scores[id] | 0;
      Party.rounds.catchUp(b.held, b.players, id);
    });
    hereNow = dealtHere(b, ctx);
    if (hereNow.length < 2) return over(b, 'few');
    can = hereNow.filter(function (id) { return (b.held[id] | 0) < b.laps; });
    if (!can.length) return over(b, '');
    changer = Party.rounds.next(b.held, can, b.last);
    b.held[changer] = (b.held[changer] | 0) + 1; b.last = changer;
    b.no = (b.no | 0) + 1;
    t = b.turn = {
      key: b.gid + '.' + b.no, no: b.no, changer: changer,
      guessers: hereNow.filter(function (id) { return id !== changer; }),
      c: null, n: 0, set: false, last: false,             // the commitment, how many zones it covers, Done, the last chance
      got: {}, fin: [], miss: {}, lock: {}, tries: {}, see: {}, ghost: {}, denied: {},
      zone: null, what: null, who: null, salt: null, ok: false, end: '', gone: '', pts: null, cnt: null, done: false
    };
    b.phase = 'ready';
    clock(b, 'ready' + t.key, b.no === 1 ? SC.READY1_MS : SC.READY_MS);
    return b;
  }
  // A turn that scores nothing: 'left' the Changer went, 'none' no zone was picked in time, 'noreveal' the
  // zones were never opened, 'bad' the opened zones did not fit the commitment, 'restart' the Changer's device
  // restarted, 'alone' nobody was left to look.
  function gone(b, why) {
    var t = b.turn;
    t.gone = why; t.done = true; t.pts = {}; t.cnt = [];
    b.phase = 'tally';
    clock(b, 'tally' + t.key, SC.VOID_MS);
    return b;
  }
  function endFind(b, why) {
    var t = b.turn;
    t.end = why; b.phase = 'show';
    clock(b, 'show' + t.key, SC.SHOW_MS);
    return b;
  }
  // The points of a turn, from what the board says about it. Every copy can run this on turn.cnt.
  //   1 for each change found, 1 back for each wrong tap (never below 0), and 1 on top for the first who found
  //   them all without a wrong tap; the Changer 1 for each player who did not find them all, and nothing when
  //   everybody did, or when the Changer has gone. When a majority says that it was not so, the Changer gets nothing
  //   and wrong taps cost nothing.
  SC.points = function (t) {
    var pts = {}, cnt = t.cnt || [], first = SC.first(t), missed = 0, no = SC.unseen(t);
    if (t.gone || !t.ok) return pts;
    cnt.forEach(function (id) {
      var n = (t.got[id] | 0) * SC.FOUND - (no ? 0 : (t.miss[id] | 0) * SC.WRONG) + (id === first ? SC.FIRST : 0);
      if (n > 0) pts[id] = n;
      if (!SC.foundAll(t, id)) missed += 1;
    });
    if (!t.left && missed > 0 && !no) pts[t.changer] = missed;
    return pts;
  };
  SC.unseen = function (t) {
    var cnt = t.cnt || [], cant = 0;
    cnt.forEach(function (id) { if (t.see[id] === 'cant') cant += 1; });
    return cnt.length > 0 && cant * 2 > cnt.length;
  };
  // The best hidden change of the game, for the final screen: missed by the largest part of the players. Up to two when
  // they are level. A change that most could not see clearly does not count.
  function hidden(b, t) {
    var ws = SC.whats(t.zone, t.what), of = t.cnt.length;
    if (!of || SC.unseen(t)) return;
    SC.split(t.zone).forEach(function (z, i) {
      var m = SC.foundBy(t, i).no.length, d = b.best ? m * b.best.of - b.best.m * of : m;
      if (!m || d < 0) return;
      if (!b.best || d > 0) b.best = { m: m, of: of, list: [] };
      if (b.best.list.length < 2) b.best.list.push({ c: t.changer, k: SC.zone(z).k, w: ws[i], m: m, of: of });
    });
  }
  function score(b, ctx, left) {
    var t = b.turn, id, first;
    t.cnt = live(t, ctx);      // who counts: the guessers still here
    t.left = !!left;
    t.pts = SC.points(t);
    for (id in t.pts) Party.scores.add(b.scores, id, t.pts[id]);
    first = SC.first(t);
    if (first && t.cnt.indexOf(first) >= 0) b.stats.first[first] = (b.stats.first[first] | 0) + 1;
    if (t.pts[t.changer]) b.stats.fooled[t.changer] = (b.stats.fooled[t.changer] | 0) + t.pts[t.changer];
    for (id in t.miss) b.stats.wild[id] = (b.stats.wild[id] | 0) + t.miss[id];
    b.log.push({ no: t.no, pts: t.pts });
    hidden(b, t);
    t.done = true;
    b.phase = 'tally';
    clock(b, 'tally' + t.key, SC.TALLY_MS);
    return b;
  }
  // Everybody still here has found all of it or has no tap left.
  function allDone(t, ctx) { var g = live(t, ctx); return g.length > 0 && g.every(function (id) { return SC.tapsLeft(t, id) === 0; }); }
  function allSaid(t, ctx) { var g = live(t, ctx); return g.every(function (id) { return t.see[id]; }); }

  // Do the opened zones and changes fit the commitment, and are they as many as was said? Every copy runs this on the board's own turn.
  SC.checkReveal = function (t) {
    return !!(t && t.c && t.n > 0 && SC.split(t.zone).length === t.n && SC.whats(t.zone, t.what).length === t.n && S.checkValue(t.c, t.salt, SC.sealText(t.zone, t.what)));
  };
  // Is the board's new turn the one that follows from `before` ({ players, held, last, laps } of the turn before it)?
  // The board says who was here; the rest is worked out again: newcomers at the end and level with whoever held least,
  // and the Changer the one who held least, in seat order after the last one.
  SC.dealt = function (before, b) {
    var t = b.turn, held = {}, k, n = before.players.length, first = n === 0, players = first ? b.players.slice() : before.players.slice(), here, can;
    for (k in before.held) held[k] = before.held[k];
    if (before.left && b.again && b.again[before.left] === before.no) held[before.left] = Math.max(0, (held[before.left] | 0) - 1);      // the turn given back
    if (first) players.forEach(function (id) { held[id] = 0; });
    else b.players.slice(n).forEach(function (id) { players.push(id); Party.rounds.catchUp(held, players, id); });
    if (players.length > SC.CAP || players.join() !== b.players.join() || players.some(function (id, i) { return players.indexOf(id) !== i; }) || b.laps !== before.laps) return false;
    here = players.filter(function (id) { return id === t.changer || t.guessers.indexOf(id) >= 0; });
    if (here.length < 2 || here.filter(function (id) { return id !== t.changer; }).join() !== t.guessers.join()) return false;
    can = here.filter(function (id) { return (held[id] | 0) < b.laps; });
    if (!can.length || Party.rounds.next(held, can, before.last) !== t.changer || b.last !== t.changer) return false;
    held[t.changer] = (held[t.changer] | 0) + 1;
    return players.every(function (id) { return (held[id] | 0) === (b.held[id] | 0); });
  };
  // The scores must be exactly the sum of the turns in the log. Every copy can check that at any time.
  SC.sums = function (b) {
    var sum = {}, id;
    (b.log || []).forEach(function (e) { for (var k in (e.pts || {})) sum[k] = (sum[k] | 0) + (e.pts[k] | 0); });
    for (id in b.scores) if ((b.scores[id] | 0) !== (sum[id] | 0)) return false;
    for (id in sum) if ((b.scores[id] | 0) !== (sum[id] | 0)) return false;
    return true;
  };

  function people(b, ev, ctx) {
    var t = b.turn;
    if (!t || t.done) return b;
    var noChanger = !ctx.seated(t.changer) || (ev.t === '@away' && ev.id === t.changer);
    if (noChanger) {
      if (b.phase === 'show' && t.ok) return score(b, ctx, true);
      return gone(b, 'left');
    }
    if (!live(t, ctx).length) {
      if (b.phase === 'show' && t.ok) return score(b, ctx, false);
      return gone(b, 'alone');
    }
    if (b.phase === 'find' && allDone(t, ctx)) return endFind(b, 'all');
    if (b.phase === 'show' && t.ok && allSaid(t, ctx)) return score(b, ctx, false);
    return b;
  }

  SC.reduce = function (b, ev, ctx) {
    var t = b.turn, from = ev.from, n, at, ids;
    names(b, ctx);
    switch (ev.t) {
      case 'cfg':
        if (b.phase === 'lobby' && ev.k === 'laps' && (ev.v === 0 || ev.v === 1 || ev.v === 2)) b.cfg.laps = ev.v;
        return b;
      case 'seen':            // ideas a device already showed tonight
        if (b.phase !== 'lobby' && b.phase !== 'over') return b;
        (Array.isArray(ev.ids) ? ev.ids : []).slice(0, 120).forEach(function (id) { if (SC.idea(id) && b.used.indexOf(id) < 0) b.used.push(id); });
        return b;
      case 'start':
        if ((b.phase === 'lobby' || b.phase === 'over') && ctx.seated(from) && hereIds(ctx).length >= SC.MIN) return start(b, ctx);
        return b;
      case 'lobby':
        if (b.phase === 'over' && ctx.seated(from)) { b.phase = 'lobby'; b.note = ''; }
        return b;
      case '@people': case '@away':
        return people(b, ev, ctx);
      case '@time':
        if (!t) return b;
        if (b.phase === 'ready') { b.phase = 'look'; clock(b, 'look' + t.key, SC.LOOK_MS); return b; }
        if (b.phase === 'look') { b.phase = 'away'; clock(b, 'away' + t.key, SC.AWAY_MS); return b; }
        if (b.phase === 'away') {
          if (!t.c && !t.last) { t.last = true; clock(b, 'last' + t.key, SC.LAST_MS); return b; }
          if (!t.c) return gone(b, 'none');
          b.phase = 'find'; clock(b, 'find' + t.key, SC.FIND_MS); return b;
        }
        if (b.phase === 'find') return endFind(b, 'time');
        if (b.phase === 'show') return t.ok ? score(b, ctx, false) : gone(b, 'noreveal');
        if (b.phase === 'tally') return openTurn(b, ctx);
        return b;
    }
    if (!t || ev.key !== t.key || t.done) return b;
    switch (ev.t) {
      case 'commit':          // the Changer's zones, as one salted commitment; may be replaced or taken back until Done
        if (from !== t.changer || b.phase !== 'away' || t.set) return b;
        if (ev.c === null) { t.c = null; t.n = 0; }
        else if (typeof ev.c === 'string' && ev.c.length >= 20 && ev.c.length <= 64 && (ev.n | 0) >= 1 && (ev.n | 0) <= SC.CHANGES) { t.c = ev.c; t.n = ev.n | 0; }
        return b;
      case 'done':            // the Changer is ready: a moment to sit back, then the hunt opens
        if (from !== t.changer || b.phase !== 'away' || !t.c || t.set) return b;
        t.set = true;
        if (ctx.msLeft > SC.SIT_MS) clock(b, 'sit' + t.key, SC.SIT_MS);
        return b;
      case 'v':               // the Changer's answer to one tap: found, or not there. Never which zone.
        // One given just before the time was up still counts: the Changer's messages arrive in order, so it comes before the opening.
        if (from !== t.changer || !(b.phase === 'find' || (b.phase === 'show' && !t.zone)) || t.guessers.indexOf(ev.to) < 0 || !SC.tapsLeft(t, ev.to)) return b;
        n = ev.n | 0; at = Math.max(0, Math.min(SC.FIND_MS, ev.at | 0));
        if (!(n > (t.tries[ev.to] | 0))) return b;
        if (t.lock[ev.to] != null && at > t.lock[ev.to] - SC.LOCK_SLACK) return b;      // tapped again while locked
        if (ev.r === 'hit') { t.got[ev.to] = (t.got[ev.to] | 0) + 1; if (SC.foundAll(t, ev.to)) t.fin.push(ev.to); }
        else if (ev.r === 'miss') { t.miss[ev.to] = (t.miss[ev.to] | 0) + 1; t.lock[ev.to] = at; }
        else return b;
        t.tries[ev.to] = n;
        if (b.phase === 'find' && allDone(t, ctx)) return endFind(b, 'all');
        return b;
      case 'reveal':          // the Changer opens the commitment
        if (from !== t.changer || b.phase !== 'show' || t.ok || t.zone) return b;
        t.zone = typeof ev.zone === 'string' ? ev.zone.slice(0, 60) : ''; t.salt = typeof ev.salt === 'string' ? ev.salt.slice(0, 64) : ''; t.what = typeof ev.what === 'string' ? ev.what.slice(0, 60) : '';
        if (!SC.checkReveal(t)) return gone(b, 'bad');
        t.ok = true; t.who = {};
        t.guessers.forEach(function (id) {      // which of them each player found; dropped when it does not fit the finds on the board
          var w = ev.who && Array.isArray(ev.who[id]) ? ev.who[id].slice(0, t.got[id] | 0) : null;
          if (w && w.length === (t.got[id] | 0) && w.every(function (x, i) { return x >= 0 && x < t.n && x === (x | 0) && w.indexOf(x) === i; })) t.who[id] = w;
        });
        ids = (Array.isArray(ev.ideas) ? ev.ideas : []).slice(0, 3);
        ids.forEach(function (id) { if (SC.idea(id) && b.used.indexOf(id) < 0) b.used.push(id); });
        if (b.used.length >= SC.IDEAS.length) b.used = ids.filter(function (id) { return !!SC.idea(id); });
        if (allSaid(t, ctx)) return score(b, ctx, false);
        return b;
      case 'see':             // after the Changer showed it: "yes, that was it" or "no"
        if (b.phase !== 'show' || !t.ok || t.guessers.indexOf(from) < 0 || (ev.v !== 'fair' && ev.v !== 'cant')) return b;
        t.see[from] = ev.v;
        if (allSaid(t, ctx)) return score(b, ctx, false);
        return b;
      case 'protest':
        if (t.guessers.indexOf(from) < 0 || (b.phase !== 'find' && b.phase !== 'show')) return b;
        if (ev.ghost) {       // "I am listed with more finds than I made": the list goes down to what the player stands by
          n = Math.max(0, ev.have | 0);
          if (n >= (t.got[from] | 0)) return b;
          t.got[from] = n; t.fin = t.fin.filter(function (id) { return id !== from; });
          t.ghost[from] = 1;
        } else if (b.phase === 'show' && t.ok && !SC.foundAll(t, from)) t.denied[from] = 1;   // "my right tap was answered with not there"
        return b;
      case 'forfeit':         // the Changer's device no longer holds the zone (it restarted)
        if (from === t.changer && !t.ok) return gone(b, 'restart');
        return b;
    }
    return b;
  };

  // Up to two awards for the final screen: [{ k: 'eagle' | 'disguise' | 'wild', ids, n }]. Everyone who is level is named;
  // an award that every player would get is left out.
  SC.awards = function (b) {
    var out = [], order = b.players || [];
    function best(k, map) {
      var n = 0, ids;
      order.forEach(function (p) { n = Math.max(n, map[p] | 0); });
      ids = order.filter(function (p) { return n > 0 && (map[p] | 0) === n; });
      if (ids.length && ids.length < order.length) out.push({ k: k, ids: ids, n: n });
    }
    best('eagle', b.stats.first); best('disguise', b.stats.fooled); best('wild', b.stats.wild);
    return out.slice(0, 2);
  };
  SC.standing = function (b) { return Party.scores.rank(b.scores, b.players); };

  SC.game = { id: 'spot-the-change', init: SC.init, reduce: SC.reduce, holders: SC.holders };
})(typeof window !== 'undefined' ? window : globalThis);
