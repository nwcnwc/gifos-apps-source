// Head Count rules. Pure: no page, no platform, no clock. The scorekeeper's copy runs reduce(); every copy
// uses the same helpers to check a reveal and to count the points, so they all agree.
//
//   answer  a statement is shown; each player commits to Yes or No about themselves
//   guess   each player commits to a guess: how many said Yes
//   void    fewer than two answered: the round does not count, and comes again with a new statement
//   open    every player opens both commitments; a missing or failed opening counts as no answer
//   reveal  the count, who said Yes, the points
//   pick    the table taps whose Yes surprised them most
//   story   that person has the floor: "Rather not" passes it on, "One more?" adds time
(function (root) {
  'use strict';
  var Party = root.Party, S = Party.secrets;
  var HC = root.HC || (root.HC = {});
  HC.MIN = 3; HC.MAX = 12; HC.ROUNDS = 7; HC.BEST = 4;
  HC.FREE = 20;                       // the lists of shown statements that devices send never leave fewer than this
  HC.first = function () {            // the statements that make the best stories, as places in the list
    var f = (root.PARTY_CONTENT && root.PARTY_CONTENT.first) || [], on = {}, out = [];
    f.forEach(function (id) { on[id] = 1; });
    HC.statements().forEach(function (s, i) { if (on[s.id]) out.push(i); });
    return out;
  };
  HC.MIN_ANS = 2;                     // fewer answers than this and there is nothing to guess
  HC.OWN_MAX = 90; HC.OWN_EACH = 3; HC.OWN_ALL = 24;   // the table's own statements: letters, per person, in all
  HC.MS = { void: 5000, answer: 12000, guess: 15000, open: 5000, reveal: 9000, pick: 10000, story: 20000, more: 15000 };

  HC.statements = function () { return (root.PARTY_CONTENT && root.PARTY_CONTENT.statements) || []; };
  // The statement of this round: one from the list, or one that somebody at the table wrote.
  HC.text = function (b) {
    if (b && b.sx) return b.sx.x;
    var st = b ? HC.statements()[b.s] : null;
    return st ? st.text : '';
  };
  // A statement typed by a player: one line, no spare spaces. Null if it is too short or too long.
  HC.cleanOwn = function (x) {
    x = typeof x === 'string' ? x.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim() : '';
    return x.length >= 5 && x.length <= HC.OWN_MAX ? x : null;
  };
  HC.ownOf = function (b, id) { return ((b && b.own) || []).filter(function (o) { return o.by === id; }); };
  // How many people answered this round: the highest count there can be.
  HC.answered = function (b) { return ((b && b.players) || []).filter(function (id) { return b.ans && b.ans[id]; }).length; };
  // What a player commits to. The round and the player are part of it, so a commitment copied from
  // someone else, or from an earlier round, opens to nothing.
  HC.value = function (kind, key, id, v) { return [String(key), String(id), kind, v]; };
  // Points for a guess: the exact count 3, one off 1.
  HC.points = function (guess, count) {
    if (guess == null) return 0;
    var d = Math.abs(guess - count);
    return d === 0 ? 3 : d === 1 ? 1 : 0;
  };
  function isGuess(g) { return typeof g === 'number' && g === Math.floor(g) && g >= 0 && g <= HC.MAX; }
  // One player's opening, checked against the two commitments: { a, g, bad }.
  HC.checkOpen = function (key, id, ansC, gsC, o) {
    var out = { a: null, g: null, bad: false };
    o = o || {};
    if (ansC) {
      if ((o.a === 0 || o.a === 1) && S.checkValue(ansC, o.as, HC.value('a', key, id, o.a))) out.a = o.a;
      else if (o.a != null || o.as != null) out.bad = true;
    }
    if (gsC) {
      if (isGuess(o.g) && S.checkValue(gsC, o.gs, HC.value('g', key, id, o.g))) out.g = o.g;
      else if (o.g != null || o.gs != null) out.bad = true;
    }
    return out;
  };
  // The result of a round from what was committed and opened. Every copy can run this on the board.
  //   { key, n, a, count, yes, no, none, bad, g: { id: guess }, pts: { id: points } }
  // n: players in the round. a: how many of them answered.
  // none: no answer (never tapped, or never opened). bad: an opening that did not fit its commitment.
  HC.tally = function (key, players, ans, gs, open) {
    var r = { key: key, n: players.length, a: players.filter(function (id) { return ans[id]; }).length, count: 0, yes: [], no: [], none: [], bad: [], g: {}, pts: {} };
    var ok = {};
    players.forEach(function (id) {
      var c = HC.checkOpen(key, id, ans[id], gs[id], open[id]);
      ok[id] = c;
      if (c.bad) r.bad.push(id);
      if (c.a === 1) { r.yes.push(id); r.count++; } else if (c.a === 0) r.no.push(id); else r.none.push(id);
    });
    var few = r.yes.length + r.no.length < HC.MIN_ANS;      // next to nobody showed an answer: no points for anyone
    players.forEach(function (id) {
      var c = ok[id];
      r.g[id] = c.g;
      // no answer, no points: never given, never shown, or one that did not fit
      r.pts[id] = (few || c.bad || c.a === null) ? 0 : HC.points(c.g, r.count);
    });
    return r;
  };

  // ---- statements already shown: one character per statement, '1' = shown ----
  HC.maskHas = function (m, i) { return (m || '').charAt(i) === '1'; };
  HC.maskSet = function (m, i) {
    m = m || '';
    while (m.length <= i) m += '0';
    return m.slice(0, i) + '1' + m.slice(i + 1);
  };
  HC.maskOr = function (a, b) {
    var out = '', i, n = Math.max((a || '').length, (b || '').length);
    for (i = 0; i < n; i++) out += (HC.maskHas(a, i) || HC.maskHas(b, i)) ? '1' : '0';
    return out;
  };
  HC.maskFree = function (m, n) { var out = [], i; for (i = 0; i < n; i++) if (!HC.maskHas(m, i)) out.push(i); return out; };

  // Everyone on the first place. Nobody, if nobody has a point.
  HC.winners = function (scores) {
    var ids = Object.keys(scores || {}), top = 0;
    ids.forEach(function (id) { top = Math.max(top, scores[id] | 0); });
    return top > 0 ? ids.filter(function (id) { return (scores[id] | 0) === top; }) : [];
  };
  // What to remember of a game, best first, three at most:
  //   { k: 'only', id, x, a }    the only Yes of a round (x: the statement, a: how many answered)
  //   { k: 'story', id, x, v }   a story that v players asked for
  //   { k: 'wild', id, x, g, c } the guess that was furthest off (g guessed, c counted; two off or more)
  HC.moments = function (b) {
    var out = [], told = {}, w = b.wild;
    function text(h) { return HC.text({ s: h.s, sx: h.x ? { x: h.x } : null }); }
    var h = (b.hist || []).slice();
    h.filter(function (x) { return x.o && x.a >= 3; }).sort(function (x, y) { return y.a - x.a || x.r - y.r; }).slice(0, 1)
      .forEach(function (x) { told[x.r] = 1; out.push({ k: 'only', id: x.o, x: text(x), a: x.a }); });
    h.filter(function (x) { return x.by && x.v > 0 && !told[x.r]; }).sort(function (x, y) { return y.v - x.v || x.r - y.r; }).slice(0, w ? 2 - out.length : 3 - out.length)
      .forEach(function (x) { out.push({ k: 'story', id: x.by, x: text(x), v: x.v }); });
    if (w) out.push({ k: 'wild', id: w.id, x: text(w), g: w.g, c: w.c });
    return out;
  };

  // ---- awards for the final screen: [{ k: 'mind' | 'horse' | 'yes', id, ids, n }], two at most. ids: everybody who had as many ----
  HC.awards = function (b) {
    var order = Object.keys(b.scores || {}), st = b.st || {}, out = [];
    function best(f) {
      var top = null, n = 0;
      order.forEach(function (id) {
        var v = (st[id] && st[id][f]) | 0;
        if (v > n || (v === n && v > 0 && top && (b.scores[id] | 0) > (b.scores[top] | 0))) { top = id; n = v; }
      });
      return top ? { id: top, ids: order.filter(function (id) { return ((st[id] && st[id][f]) | 0) === n; }), n: n } : null;
    }
    var mind = best('x'), horse = best('v'), yes = best('y');
    if (mind) out.push({ k: 'mind', id: mind.id, ids: mind.ids, n: mind.n });
    if (horse) out.push({ k: 'horse', id: horse.id, ids: horse.ids, n: horse.n });
    else if (yes) out.push({ k: 'yes', id: yes.id, ids: yes.ids, n: yes.n });
    return out;
  };

  // ---------------------------------------------------------------- the reducer ----
  function hereIds(ctx) { return ctx.players.filter(function (p) { return p.here; }).map(function (p) { return p.id; }); }
  function has(list, id) { return list.indexOf(id) >= 0; }
  function stat(b, id) { return b.st[id] || (b.st[id] = { x: 0, y: 0, v: 0, t: 0 }); }
  function playing(b) { return b.phase !== 'lobby' && b.phase !== 'over'; }
  function clean(b) { delete b.ans; delete b.gs; delete b.open; delete b.res; delete b.votes; delete b.queue; delete b.teller; delete b.tally; delete b.more; delete b.qi; delete b.nostory; delete b.back; }
  function last(b) { return b.hist && b.hist[b.hist.length - 1]; }

  function over(b) { clean(b); b.phase = 'over'; delete b.clock; delete b.redo; b.awards = HC.awards(b); return b; }
  // Fewer than three at the table: the game waits. A round that was not scored yet is played again.
  function short(b) {
    var scored = b.phase === 'reveal' || b.phase === 'pick' || b.phase === 'story';
    if (b.phase === 'short') return b;
    if (scored && b.round >= b.rounds) return over(b);
    if (!scored) b.redo = true;
    clean(b); b.phase = 'short'; delete b.clock;
    return b;
  }
  function deal(b, ctx) {
    var ids = hereIds(ctx).slice(0, HC.MAX), all = HC.statements(), free, i;
    if (ctx.players.length < HC.MIN || ids.length < 2) return short(b);
    clean(b);
    if (b.redo) delete b.redo; else b.round += 1;
    b.seq += 1; b.key = b.gid + '.' + b.seq;
    b.players = ids;
    ids.forEach(function (id) { b.names[id] = ctx.name(id) || b.names[id] || ''; if (b.scores[id] == null) b.scores[id] = 0; });
    function draw(n) { return Math.min(n - 1, Math.floor(ctx.rand() * n)); }
    delete b.sx;
    if (b.own && b.own.length) {
      // what people here wrote comes first, whoever wrote it
      i = draw(b.own.length);
      b.s = -1; b.sx = b.own.splice(i, 1)[0];
    } else {
      free = HC.maskFree(b.used, all.length);
      if (!free.length) { b.used = ''; free = HC.maskFree('', all.length); }
      var good = HC.first().filter(function (x) { return has(free, x); });
      if (good.length) free = good;
      i = free.length ? free[draw(free.length)] : 0;
      b.s = i; b.used = HC.maskSet(b.used, i);
    }
    b.ans = {}; b.gs = {};
    b.phase = 'answer'; b.clock = { id: b.key + ':a', ms: HC.MS.answer };
    return b;
  }
  function nextRound(b, ctx) { return b.round >= b.rounds && !b.redo ? over(b) : deal(b, ctx); }
  // Next to nobody answered. The round comes again with a new statement; the second time in a row the
  // table waits until somebody says to go on, so an empty room does not use up the list.
  function toVoid(b) {
    b.voids = (b.voids | 0) + 1;
    clean(b); b.redo = true; b.phase = 'void';
    if (b.voids >= 2) delete b.clock; else b.clock = { id: b.key + ':v', ms: HC.MS.void };
    return b;
  }
  function toGuess(b) {
    if (HC.answered(b) < HC.MIN_ANS) return toVoid(b);
    delete b.voids;
    b.phase = 'guess'; b.clock = { id: b.key + ':g', ms: HC.MS.guess };
    return b;
  }
  function toOpen(b) { b.phase = 'open'; b.open = {}; b.clock = { id: b.key + ':o', ms: HC.MS.open }; return b; }
  function toReveal(b) {
    var r = HC.tally(b.key, b.players, b.ans, b.gs, b.open);
    b.res = r;
    b.players.forEach(function (id) {
      var s = stat(b, id);
      Party.scores.add(b.scores, id, r.pts[id]);
      if (r.g[id] === r.count && !has(r.bad, id) && !has(r.none, id)) s.x += 1;
      if (has(r.yes, id)) s.y += 1;
      var off = r.g[id] == null ? 0 : Math.abs(r.g[id] - r.count);
      if (off >= 2 && r.yes.length + r.no.length >= HC.MIN_ANS && (!b.wild || off > b.wild.off)) {
        b.wild = { id: id, g: r.g[id], c: r.count, off: off, s: b.s };
        if (b.sx) b.wild.x = b.sx.x;
      }
    });
    var h = { r: b.round, s: b.s, c: r.count, a: r.a };
    if (b.sx) h.x = b.sx.x;
    if (r.yes.length === 1) h.o = r.yes[0];
    (b.hist || (b.hist = [])).push(h);
    b.phase = 'reveal'; b.clock = { id: b.key + ':r', ms: HC.MS.reveal };
    return b;
  }
  function candidates(b) { return b.res ? b.res.yes.filter(function (id) { return has(b.players, id); }) : []; }
  // The list of rounds remembers who told the story, and how many asked for it.
  function telling(b) { var h = last(b); if (h) { h.by = b.teller; h.v = (b.tally && b.tally[b.teller]) | 0; } }
  function startStory(b, ctx, queue) {
    b.queue = queue; b.qi = 0; b.teller = queue[0]; b.more = false;
    b.phase = 'story'; b.clock = { id: b.key + ':s0', ms: HC.MS.story };
    void ctx; telling(b);
    return b;
  }
  function afterReveal(b, ctx) {
    var c = candidates(b);
    if (!c.length) return nextRound(b, ctx);
    if (c.length === 1) { b.tally = {}; return startStory(b, ctx, c); }
    b.votes = {}; b.phase = 'pick'; b.clock = { id: b.key + ':p', ms: HC.MS.pick };
    return b;
  }
  function closePick(b, ctx) {
    var c = candidates(b), n = {}, seat = {};
    if (!c.length) return nextRound(b, ctx);
    c.forEach(function (id, i) { n[id] = 0; seat[id] = i; });
    Object.keys(b.votes || {}).forEach(function (v) { var to = b.votes[v]; if (n[to] != null) { n[to] += 1; stat(b, to).v += 1; } });
    c.sort(function (x, y) { return (n[y] - n[x]) || (stat(b, x).t - stat(b, y).t) || (seat[x] - seat[y]); });
    b.tally = n;
    return startStory(b, ctx, c);
  }
  function nextTeller(b, ctx) {
    var q = b.queue || [], i = (b.qi | 0) + 1;
    while (i < q.length && !has(b.players, q[i])) i++;
    if (i >= q.length) { b.nostory = true; if (last(b)) { delete last(b).by; delete last(b).v; } return nextRound(b, ctx); }
    b.qi = i; b.teller = q[i]; b.more = false; telling(b);
    b.clock = { id: b.key + ':s' + i, ms: HC.MS.story };
    return b;
  }
  function endStory(b, ctx) { if (b.teller) stat(b, b.teller).t += 1; return nextRound(b, ctx); }
  // Has everything this phase waits for arrived from the people who are here?
  function progress(b, ctx) {
    var here = hereIds(ctx).filter(function (id) { return has(b.players, id); });
    if (!here.length) return b;
    if (b.phase === 'answer' && here.every(function (id) { return b.ans[id]; })) return toGuess(b);
    if (b.phase === 'guess' && here.every(function (id) { return b.gs[id]; })) return toOpen(b);
    if (b.phase === 'open' && here.every(function (id) { return b.open[id] || (!b.ans[id] && !b.gs[id]); })) return toReveal(b);
    if (b.phase === 'pick') {
      var c = candidates(b);
      if (c.length < 2) return closePick(b, ctx);
      if (here.every(function (id) { return b.votes[id]; })) return closePick(b, ctx);
    }
    if (b.phase === 'story' && !has(b.players, b.teller)) return nextTeller(b, ctx);
    return b;
  }
  function people(b, ctx) {
    var seated = ctx.players.map(function (p) { return p.id; });
    if (!playing(b)) return b;
    // A seat can be lost for a few seconds without the person's doing. Back in the same step, they are in the round again
    // with what they had sealed.
    Object.keys(b.back || {}).forEach(function (id) {
      var k = b.back[id];
      if (k.p !== b.phase) { delete b.back[id]; return; }
      if (!has(seated, id)) return;
      delete b.back[id];
      if (has(b.players, id)) return;
      b.players.push(id);
      if (k.a) b.ans[id] = k.a;
      if (k.g) b.gs[id] = k.g;
      if (k.o) b.open[id] = k.o;
    });
    b.players = (b.players || []).filter(function (id) {
      if (has(seated, id)) return true;
      // a leaver: whatever the round waited for from them is dropped. After the reveal the commitments
      // stay, so every copy can still check the result.
      if (!b.res && b.ans && b.gs) (b.back || (b.back = {}))[id] = { p: b.phase, a: b.ans[id], g: b.gs[id], o: b.open && b.open[id] };
      if (!b.res) { if (b.ans) delete b.ans[id]; if (b.gs) delete b.gs[id]; if (b.open) delete b.open[id]; }
      if (b.votes) delete b.votes[id];
      return false;
    });
    // Once the answers are being opened the round is counted, however many leave: a round somebody has read is never
    // played again. (The game waits after the count.)
    if (b.phase === 'open') return progress(b, ctx);
    if (seated.length < HC.MIN) return short(b);
    if (b.phase === 'short') return hereIds(ctx).length >= HC.MIN ? nextRound(b, ctx) : b;
    if (b.players.length < 2) return short(b);
    return progress(b, ctx);
  }

  HC.game = {
    id: 'head-count',
    init: function () { return { phase: 'lobby', gid: 0, seq: 0, round: 0, rounds: HC.ROUNDS, players: [], scores: {}, st: {}, names: {}, used: '' }; },
    // Who has the floor: if they are away for a while the kit says so, and the floor passes on.
    holders: function (b) { return b && b.phase === 'story' && b.teller ? [b.teller] : []; },
    reduce: function (b, ev, ctx) {
      var from = ev.from, dealt = from && has(b.players || [], from), mine = ev.k === b.key;
      switch (ev.t) {
        case '@people': return people(b, ctx);
        case '@away':
          return b.phase === 'story' && ev.id === b.teller ? nextTeller(b, ctx) : b;
        case '@time':
          if (b.phase === 'answer') return toGuess(b);
          if (b.phase === 'void') return deal(b, ctx);
          if (b.phase === 'guess') return toOpen(b);
          if (b.phase === 'open') return toReveal(b);
          if (b.phase === 'reveal') return ctx.players.length < HC.MIN ? short(b) : afterReveal(b, ctx);
          if (b.phase === 'pick') return closePick(b, ctx);
          if (b.phase === 'story') return endStory(b, ctx);
          return b;
        case 'start':
          if (playing(b) || !ctx.seated(from) || hereIds(ctx).length < HC.MIN) return b;
          b.gid += 1; b.round = 0; b.scores = {}; b.st = {}; b.names = {}; delete b.awards; delete b.redo; delete b.voids; delete b.hist; delete b.wild;
          return deal(b, ctx);
        case 'lobby':
          if (b.phase !== 'over' || !ctx.seated(from)) return b;
          b.phase = 'lobby';
          return b;
        case 'end':
          return playing(b) && ctx.seated(from) ? over(b) : b;
        case 'go':
          return b.phase === 'void' && !b.clock && ctx.seated(from) ? deal(b, ctx) : b;
        case 'own': {
          var x = HC.cleanOwn(ev.x), low;
          // only before a game: nobody can write the next statement while a round is running
          if (b.phase !== 'lobby' || !x || !ctx.seated(from) || HC.ownOf(b, from).length >= HC.OWN_EACH || (b.own || []).length >= HC.OWN_ALL) return b;
          low = x.toLowerCase();
          if ((b.own || []).some(function (o) { return o.x.toLowerCase() === low; })) return b;
          b.ownN = (b.ownN | 0) + 1;
          (b.own || (b.own = [])).push({ i: b.ownN, by: from, x: x });
          return b;
        }
        case 'unown':
          if (b.own && b.phase === 'lobby') b.own = b.own.filter(function (o) { return !(o.by === from && o.i === ev.i); });
          return b;
        case 'seen':
          if (typeof ev.m === 'string' && ev.m.length <= HC.statements().length && /^[01]*$/.test(ev.m) && ctx.seated(from)) {
            var used = HC.maskOr(b.used, ev.m);      // (or one device could choose the next statement)
            if (HC.maskFree(used, HC.statements().length).length >= HC.FREE) b.used = used;
          }
          return b;
        case 'ans':
          if (b.phase !== 'answer' || !dealt || !mine || typeof ev.c !== 'string' || ev.c.length > 64) return b;
          b.ans[from] = ev.c;
          return progress(b, ctx);
        case 'gs':
          if (b.phase !== 'guess' || !dealt || !mine || typeof ev.c !== 'string' || ev.c.length > 64) return b;
          b.gs[from] = ev.c;
          return progress(b, ctx);
        case 'open':
          if (b.phase !== 'open' || !dealt || !mine || b.open[from]) return b;
          b.open[from] = { a: ev.a === 0 || ev.a === 1 ? ev.a : null, as: typeof ev.as === 'string' ? ev.as.slice(0, 64) : null,
            g: isGuess(ev.g) ? ev.g : null, gs: typeof ev.gs === 'string' ? ev.gs.slice(0, 64) : null };
          return progress(b, ctx);
        case 'vote':
          if (b.phase !== 'pick' || !dealt || !mine || ev.to === from || !has(candidates(b), ev.to)) return b;
          b.votes[from] = ev.to;
          return progress(b, ctx);
        case 'pass':
          return b.phase === 'story' && mine && from === b.teller ? nextTeller(b, ctx) : b;
        case 'done':
          return b.phase === 'story' && mine && from === b.teller ? endStory(b, ctx) : b;
        case 'more':
          if (b.phase !== 'story' || !mine || !dealt || b.more) return b;
          b.more = true;
          b.clock = { id: b.key + ':m' + (b.qi | 0), ms: Math.max(0, ctx.msLeft | 0) + HC.MS.more };
          return b;
      }
      return b;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
