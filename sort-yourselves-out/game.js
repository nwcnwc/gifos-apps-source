// Sort Yourselves Out: the rules. Pure: no page, no platform, no clock. The scorekeeper's copy runs reduce();
// every copy uses the same helpers to work out its own cards, to check what the others show, and to count
// the points, so they all agree.
//
//   The whole table is one team. A round has one measure ("Lightest to heaviest") and one ladder.
//   deal    every player gets one item (two each with 3 or 4 players, three each when only two are left).
//           An item is a PRIVATE FAIR DRAW (party-kit): each rung-to-be has a small public pool of items, and
//           which item of its pool a player holds follows from that player's hidden number and the other
//           players' random values. Any two items from two different pools differ by a margin no source
//           would dispute, so a round never asks for a coin flip.
//   say     one after another the players say their items out loud. A player's items go on the ladder, and
//           their hidden number is opened, when their turn to speak starts. Everyone can check them.
//   talk    45 s of open talk. You move only your own items (up, down or by dragging).
//   reveal  from the bottom, rung by rung, with the true number: quick at first, slow for the last two.
//   score   the things slide into the true order. A thing that hung on its true rung is worth two points, one
//           that hung a single rung away is worth one.
(function (root) {
  'use strict';
  var Party = root.Party, S = Party.secrets, U = Party.util;
  var SYO = root.SYO || (root.SYO = {});
  var C = SYO.content = root.PARTY_CONTENT || { measures: [], items: [] };

  SYO.MIN = 3;            // players needed to start
  SYO.MAX = 8;            // players dealt in a round; more people watch
  SYO.ROUNDS = 5;
  SYO.DEAL_MS = 6000;
  SYO.SAY_MS = 8000;      // for each item a player has to say
  SYO.TALK_MS = 45000;
  SYO.FIRST_MS = 1000;    // the beat before the first rung is revealed
  SYO.STEP_MS = 1200;     // one rung
  SYO.SLOW_MS = [2000, 2600];  // the waits before the last rung but one, and before the last one
  SYO.END_MS = 1200;      // the whole ladder with its numbers, before the things slide into the true order
  SYO.SCORE_MS = 15000;   // the true order, the slide of about two seconds included
  SYO.VOID_MS = 5000;
  SYO.SEEN_MAX = 400;
  SYO.SPENT_MAX = 400;       // the start of every commitment dealt from: none is taken twice

  // ---------------------------------------------------------------- content ----
  var byMeasure = null;
  function index() {
    if (byMeasure) return byMeasure;
    byMeasure = {};
    C.items.forEach(function (it, i) { (byMeasure[it.m] || (byMeasure[it.m] = [])).push(i); });
    return byMeasure;
  }
  SYO.measure = function (id) { for (var i = 0; i < C.measures.length; i++) if (C.measures[i].id === id) return C.measures[i]; return null; };
  SYO.item = function (i) { return C.items[i] || null; };
  SYO.itemsOf = function (mid) { return (index()[mid] || []).slice(); };
  // May these two items be in one round? Only if the spread of one ends clearly before the other's starts.
  SYO.apart = function (m, i, j) {
    var a = C.items[i], b = C.items[j], t;
    if (!a || !b || i === j) return false;
    if (a.lo > b.lo) { t = a; a = b; b = t; }
    return m.rule.type === 'gap' ? a.hi + m.rule.min <= b.lo : a.hi * m.rule.min <= b.lo;
  };
  SYO.cardsEach = function (n) { return n >= 5 ? 1 : n >= 3 ? 2 : n === 2 ? 3 : 0; };

  function shuffle(list, rand) {
    var a = list.slice(), i, j, t;
    for (i = a.length - 1; i > 0; i--) { j = Math.floor(rand() * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  // n items of one measure that are all clearly apart, or null.
  function chain(m, idxs, n, rand) {
    var tries, sh, c, i, k;
    for (tries = 0; tries < 40; tries++) {
      sh = shuffle(idxs, rand); c = [];
      for (i = 0; i < sh.length; i++) { for (k = 0; k < c.length; k++) if (!SYO.apart(m, sh[i], c[k])) break; if (k === c.length) c.push(sh[i]); }
      if (c.length >= n) return shuffle(c, rand).slice(0, n);
    }
    // the longest one there is: always take the item whose spread ends first
    sh = idxs.slice().sort(function (x, y) { return C.items[x].hi - C.items[y].hi; }); c = [];
    for (i = 0; i < sh.length; i++) if (!c.length || SYO.apart(m, c[c.length - 1], sh[i])) c.push(sh[i]);
    return c.length >= n ? shuffle(c, rand).slice(0, n) : null;
  }
  // The pools for a round: n lists of item numbers. Any item of one pool is clearly apart from any item of
  // every other pool. Items in `used` (shown at this table) are left out while the measure still has enough others.
  // Items in `seen` are only a wish: one player's device says it has shown them earlier tonight, and nobody can check
  // that. So the wish counts only while it leaves plenty to draw from, and never leaves a pool with a single item.
  // A pool of one item would name what its player holds, so of TRIES sets the one with the fewest such pools is taken.
  var TRIES = 12;
  SYO.pools = function (mid, n, used, rand, seen) {
    var m = SYO.measure(mid), all = SYO.itemsOf(mid), no = {}, wish = {}, open, fresh, t, set, lone, best = null, least = Infinity;
    if (!m || n < 2) return null;
    (used || []).forEach(function (x) { no[x] = 1; });
    (seen || []).forEach(function (x) { wish[x] = 1; });
    open = all.filter(function (x) { return !no[x]; });
    if (!chain(m, open, n, rand)) open = all;
    fresh = open.filter(function (x) { return !wish[x]; });
    if (fresh.length < 2 * n || !chain(m, fresh, n, rand)) fresh = open;
    for (t = 0; t < TRIES && least > 0; t++) {
      set = fill(m, fresh, open, n, rand);
      if (!set) continue;
      lone = set.filter(function (p) { return p.length === 1; }).length;
      if (lone < least) { least = lone; best = set; }
    }
    return best;
  };
  // Which one of these pools may this item join? Its number, -1 for any of them, -2 for none (too close to two).
  function home(m, pools, x) {
    var hit = -1, p, k;
    for (p = 0; p < pools.length; p++) for (k = 0; k < pools[p].length; k++) if (!SYO.apart(m, x, pools[p][k])) { if (hit >= 0) return -2; hit = p; break; }
    return hit;
  }
  function fill(m, fresh, open, n, rand) {
    var base = chain(m, fresh, n, rand), pools, h;
    if (!base) return null;
    pools = base.map(function (x) { return [x]; });
    function smallest() { for (var p = 1, s = 0; p < pools.length; p++) if (pools[p].length < pools[s].length) s = p; return s; }
    shuffle(fresh.filter(function (x) { return base.indexOf(x) < 0; }), rand).forEach(function (x) {
      h = home(m, pools, x);
      if (h >= -1) pools[h < 0 ? smallest() : h].push(x);
    });
    shuffle(open.filter(function (x) { return fresh.indexOf(x) < 0; }), rand).forEach(function (x) {
      h = home(m, pools, x); if (h === -1) h = smallest();
      if (h >= 0 && pools[h].length === 1) pools[h].push(x);
    });
    return shuffle(pools.map(function (pl) { return shuffle(pl, rand); }), rand);
  }
  // The measure for the next round: one this table has not had lately, that can fill n rungs.
  SYO.pickMeasure = function (usedM, n, used, rand, seen) {
    var ids = C.measures.map(function (m) { return m.id; }), freshM = ids.filter(function (id) { return (usedM || []).indexOf(id) < 0; });
    var order = shuffle(freshM, rand).concat(shuffle(ids.filter(function (id) { return freshM.indexOf(id) < 0; }), rand)), i, pools;
    for (i = 0; i < order.length; i++) { pools = SYO.pools(order[i], n, used, rand, seen); if (pools) return { m: order[i], pools: pools }; }
    return null;
  };

  // ---------------------------------------------------------------- the draw ----
  // What the players' random values name: the commitments of this round, so nobody can swap one afterwards.
  SYO.commitsHash = function (commits) {
    var ids = Object.keys(commits || {}).sort(), parts = ['sort-yourselves-out commits v1'], i;
    for (i = 0; i < ids.length; i++) parts.push(ids[i], String(commits[ids[i]]));
    return U.hashId.apply(null, parts);
  };
  // The public value for one player's draw: everyone's random value but their own.
  SYO.pubFor = function (seeds, id) {
    var o = {}, k;
    for (k in seeds) if (k !== id) o[k] = seeds[k];
    return S.publicValue(o);
  };
  // Which item of its pool sits in a slot. Only the holder knows `nonce` until they show it.
  SYO.card = function (nonce, pub, slot, len) {
    return U.pick(U.hash('sort-yourselves-out card v1', nonce, pub, String(slot)), len);
  };
  // A player's items in this round: [{ s: slot number, it: item number }]. Null while it cannot be known.
  SYO.cardsOf = function (round, id, nonce) {
    var pub, out = [], j, sl, others = 0, k;
    if (!round || !nonce) return null;
    for (k in round.seeds) if (k !== id) others++;
    if (!others) return null;
    pub = SYO.pubFor(round.seeds, id);
    for (j = 0; j < round.slots.length; j++) {
      sl = round.slots[j];
      if (sl.o === id && !sl.x) out.push({ s: j, it: sl.pool[SYO.card(nonce, pub, j, sl.pool.length)] });
    }
    return out;
  };

  // ---------------------------------------------------------------- points ----
  // values: the true numbers from the bottom rung up. off: how many rungs too high (or, below zero, too low)
  // each thing hung. On its true rung: 2 points. One rung away: 1 point. So a full ladder is worth 2 a thing.
  SYO.score = function (values) {
    var sorted = values.slice().sort(function (a, b) { return a - b; }), stars = 0, near = 0, off, n = values.length;
    off = values.map(function (v, i) { var d = i - sorted.indexOf(v); if (d === 0) stars++; else if (d === 1 || d === -1) near++; return d; });
    return { off: off, n: n, stars: stars, near: near, max: n * 2, perfect: n >= 2 && stars === n, pts: n >= 2 ? stars * 2 + near : 0 };
  };
  // The rungs of a finished round in the true order, bottom first: slot numbers.
  SYO.trueOrder = function (round) {
    return (round.order || []).slice().sort(function (x, y) { return C.items[round.slots[x].it].value - C.items[round.slots[y].it].value; });
  };
  // The best call and the worst miss of a finished round. Best: of the things on their true rung, the one that was
  // hardest to place, the one with the closest neighbour. Worst: the one furthest from its rung. Null if there is none.
  // { it, o: whose, off, lo, hi: the things just below and above it in the true order }
  SYO.calls = function (round) {
    var res = SYO.count(round), tr = SYO.trueOrder(round), m = SYO.measure(round.m), best = null, worst = null, bg = Infinity, wd = 0;
    function gap(x, y) { var a = C.items[round.slots[x].it], b = C.items[round.slots[y].it]; return m.rule.type === 'gap' ? b.lo - a.hi : b.lo / a.hi; }
    round.order.forEach(function (s, i) {
      var d = res.off[i], at = tr.indexOf(s), g = Infinity, c = { it: round.slots[s].it, o: round.slots[s].o, off: d };
      if (at > 0) { c.lo = round.slots[tr[at - 1]].it; g = Math.min(g, gap(tr[at - 1], s)); }
      if (at + 1 < tr.length) { c.hi = round.slots[tr[at + 1]].it; g = Math.min(g, gap(s, tr[at + 1])); }
      if (d === 0 && g < bg) { bg = g; best = c; }
      if (Math.abs(d) > wd) { wd = Math.abs(d); worst = c; }
    });
    return { best: best, worst: worst };
  };
  // The team rating at the end: 0 (lowest) to 4, by the share of the points there were to win.
  SYO.rating = function (team, max) {
    var f = max > 0 ? team / max : 0;
    return f >= 0.9 ? 4 : f >= 0.7 ? 3 : f >= 0.5 ? 2 : f >= 0.35 ? 1 : 0;
  };
  // The points of a finished round, from what the board shows. Every copy counts for itself.
  SYO.count = function (round) {
    var vals = (round.order || []).map(function (s) { var it = C.items[round.slots[s].it]; return it ? it.value : NaN; });
    return SYO.score(vals);
  };

  // ---------------------------------------------------------------- the running total ----
  // What a game has counted so far. The scorekeeper adds each finished round to the board with addRound(), and every
  // other copy adds it to a total of its own with the same steps, and compares the two.
  SYO.TOTAL = ['scores', 'team', 'max', 'hist', 'spot', 'hung'];
  SYO.zero = function () { return { scores: {}, team: 0, max: 0, hist: [], spot: {}, hung: {} }; };
  SYO.addRound = function (tot, r) {
    var res, calls, hung = {}, h;
    if (r.order.length < 2) { tot.hist.push({ m: r.m, pts: 0, of: 0, void: 1 }); return { pts: 0, off: [], perfect: false }; }
    res = SYO.count(r); calls = SYO.calls(r);
    tot.team += res.pts; tot.max += res.max;
    r.dealt.forEach(function (id) { tot.scores[id] = (tot.scores[id] | 0) + res.pts; });
    r.order.forEach(function (s, i) { var o = r.slots[s].o; hung[o] = 1; if (res.off[i] === 0) tot.spot[o] = (tot.spot[o] | 0) + 1; });
    Object.keys(hung).forEach(function (id) { tot.hung[id] = (tot.hung[id] | 0) + 1; });
    h = { m: r.m, pts: res.pts, of: res.max, stars: res.stars, n: res.n, perfect: res.perfect ? 1 : 0 };
    if (calls.best) h.best = { it: calls.best.it, o: calls.best.o };
    if (calls.worst) h.worst = { it: calls.worst.it, o: calls.worst.o, off: calls.worst.off };
    tot.hist.push(h);
    return res;
  };

  // ---------------------------------------------------------------- the board ----
  SYO.init = function () {
    return { v: 1, phase: 'lobby', gid: 0, names: {}, commits: {}, spent: [], used: [], seen: [], usedM: [], players: [], scores: {}, team: 0, max: 0, no: 0, hist: [], round: null, note: null };
  };
  // Who holds something hidden right now: dealt players who have not shown their items yet.
  SYO.holders = function (b) {
    var r = b && b.round;
    if (!r || (b.phase !== 'deal' && b.phase !== 'say')) return [];
    return r.dealt.filter(function (id) { return !r.open[id] && !r.out[id]; });
  };
  function hereIds(ctx) { return ctx.players.filter(function (p) { return p.here; }).map(function (p) { return p.id; }); }
  function active(ctx, id) { return ctx.seated(id) && ctx.here(id); }
  function names(b, ctx) { ctx.players.forEach(function (p) { if (p.name) b.names[p.id] = p.name; }); }
  function clock(b, id, ms) { b.clock = { id: id, ms: ms }; }
  // The dealt players the round still waits for.
  function waiting(b, ctx) { var r = b.round; return r.dealt.filter(function (id) { return active(ctx, id) && !r.out[id]; }); }
  SYO.canStart = function (b, hereWithCommit) { return (b.phase === 'lobby' || b.phase === 'over') && hereWithCommit >= SYO.MIN; };

  function over(b, note) {
    b.phase = 'over'; b.note = note || null; b.round = null; delete b.clock;
    return b;
  }
  function start(b, ctx, ev) {
    var ids = hereIds(ctx).filter(function (id) { return b.commits[id]; }), seen = {}, i, x;
    if (ids.length < SYO.MIN) return b;
    b.gid = (b.gid | 0) + 1;
    b.players = []; b.scores = {}; b.team = 0; b.max = 0; b.no = 0; b.hist = []; b.moves = {}; b.spot = {}; b.hung = {}; b.note = null; b.by = null; b.round = null;
    // what this device says it has shown earlier tonight: a wish, see pools()
    if (ev && Array.isArray(ev.seen)) {
      b.seen = [];
      for (i = 0; i < ev.seen.length && b.seen.length < SYO.SEEN_MAX; i++) {
        x = ev.seen[i];
        if (typeof x === 'number' && x >= 0 && x < C.items.length && x === Math.floor(x) && !seen[x]) { seen[x] = 1; b.seen.push(x); }
      }
    }
    names(b, ctx);
    return openRound(b, ctx);
  }
  function openRound(b, ctx) {
    var dealt = hereIds(ctx).filter(function (id) { return b.commits[id]; }).slice(0, SYO.MAX), each, pick, r, j = 0;
    if (dealt.length < 2) return over(b, 'few');
    each = SYO.cardsEach(dealt.length);
    pick = SYO.pickMeasure(b.usedM, dealt.length * each, b.used, ctx.rand, b.seen);
    if (!pick) return over(b, 'few');
    names(b, ctx);
    b.no = (b.no | 0) + 1;
    r = b.round = { no: b.no, key: b.gid + '.' + b.no, m: pick.m, dealt: dealt, each: each, slots: [], commits: {}, seeds: {}, open: {}, out: {}, order: [], ready: {}, speakers: [], say: -1, shown: 0 };
    dealt.forEach(function (id) {
      if (b.players.indexOf(id) < 0) b.players.push(id);       // a late joiner is dealt in here
      if (b.scores[id] == null) b.scores[id] = 0;
      r.commits[id] = b.commits[id]; delete b.commits[id];
      b.spent.push(r.commits[id].slice(0, 10));
      for (var k = 0; k < each; k++) r.slots.push({ o: id, pool: pick.pools[j++] });
    });
    if (b.spent.length > SYO.SPENT_MAX) b.spent = b.spent.slice(-SYO.SPENT_MAX);
    r.cs = SYO.commitsHash(r.commits);
    b.usedM.push(pick.m); if (b.usedM.length >= C.measures.length) b.usedM = b.usedM.slice(-2);
    b.phase = 'deal';
    clock(b, 'deal' + r.key, SYO.DEAL_MS);
    return b;
  }
  // A player's hidden items are lost for this round: they left, were away too long, restarted, ran out of
  // time, or showed something that does not check.
  function drop(b, id, why) {
    var r = b.round;
    if (r.open[id] || r.out[id]) return;
    r.out[id] = why;
    r.slots.forEach(function (sl) { if (sl.o === id && sl.it == null) sl.x = 1; });
  }
  function voidRound(b, why) {
    var r = b.round;
    r.void = why; r.pts = 0; r.off = [];
    SYO.addRound(b, r);
    b.phase = 'score';
    clock(b, 'void' + r.key, SYO.VOID_MS);
    return b;
  }
  function dealDone(b, ctx) {
    var r = b.round, w = waiting(b, ctx);
    return Object.keys(r.seeds).length >= 2 && w.every(function (id) { return r.seeds[id]; });
  }
  function toSay(b, ctx) {
    var r = b.round;
    r.speakers = r.dealt.slice();
    r.say = -1;
    b.phase = 'say';
    return nextSpeaker(b, ctx);
  }
  function nextSpeaker(b, ctx) {
    var r = b.round, i = r.say + 1, id;
    for (; i < r.speakers.length; i++) {
      id = r.speakers[i];
      if (!active(ctx, id)) drop(b, id, 'left');
      if (!r.out[id]) break;
    }
    if (i >= r.speakers.length) return toTalk(b);
    r.say = i;
    clock(b, 'say' + r.key + '.' + i, SYO.SAY_MS * r.each);
    return b;
  }
  function toTalk(b) {
    var r = b.round;
    r.say = r.speakers.length;
    if (r.order.length < 2) return voidRound(b, 'few');
    b.phase = 'talk';
    clock(b, 'talk' + r.key, SYO.TALK_MS);
    return b;
  }
  function toReveal(b) {
    var r = b.round;
    r.shown = 0;
    b.phase = 'reveal';
    clock(b, 'rev' + r.key + '.0', SYO.FIRST_MS);
    return b;
  }
  // How long the reveal rests when `shown` of `n` rungs are up.
  SYO.restMs = function (shown, n) {
    return shown <= 0 ? SYO.FIRST_MS : shown >= n ? SYO.END_MS : shown === n - 1 ? SYO.SLOW_MS[1] : shown === n - 2 ? SYO.SLOW_MS[0] : SYO.STEP_MS;
  };
  function toScore(b) {
    var r = b.round, res = SYO.addRound(b, r);
    r.off = res.off; r.pts = res.pts; if (res.perfect) r.perfect = 1;
    b.phase = 'score';
    clock(b, 'score' + r.key, SYO.SCORE_MS);
    return b;
  }
  function advance(b, ctx) {
    if (b.no >= SYO.ROUNDS) return over(b, null);
    return openRound(b, ctx);
  }
  function allReady(b, ctx) {
    var r = b.round, w = r.dealt.filter(function (id) { return active(ctx, id); });
    return w.length > 0 && w.every(function (id) { return r.ready[id]; });
  }

  SYO.reduce = function (b, ev, ctx) {
    var r = b.round, from = ev.from, t = ev.t, id, i, s, to, sl, at;
    if (t === 'commit') {
      if (typeof ev.c !== 'string' || ev.c.length < 20 || ev.c.length > 64 || !ctx.seated(from)) return b;
      // one that was dealt from before, or that another player holds, is not taken: every copy would call it a false draw
      if (b.spent.indexOf(ev.c.slice(0, 10)) >= 0) return b;
      for (id in b.commits) if (id !== from && b.commits[id] === ev.c) return b;
      b.commits[from] = ev.c;
      return b;
    }
    if (t === 'start') { if (b.phase === 'lobby' || b.phase === 'over') return start(b, ctx, ev); return b; }
    if (t === 'lobby') { if (b.phase === 'over') { b.phase = 'lobby'; b.note = null; } return b; }
    if (t === '@people') {
      names(b, ctx);
      for (id in b.commits) if (!ctx.seated(id)) delete b.commits[id];
      if (b.phase === 'lobby' || b.phase === 'over' || !r) return b;
      if (hereIds(ctx).length < 2 || !r.dealt.some(function (x) { return active(ctx, x); })) return over(b, 'few');
      if (b.phase === 'deal') {
        r.dealt.forEach(function (x) { if (!ctx.seated(x)) drop(b, x, 'left'); });
        if (dealDone(b, ctx)) return toSay(b, ctx);
      } else if (b.phase === 'say') {
        r.dealt.forEach(function (x) { if (!ctx.seated(x)) drop(b, x, 'left'); });
        id = r.speakers[r.say];
        // a speaker who has gone is not waited for; what they had already hung stays on the ladder
        if (r.out[id] || !active(ctx, id)) { drop(b, id, 'left'); return nextSpeaker(b, ctx); }
      } else if (b.phase === 'talk') {
        if (allReady(b, ctx)) return toReveal(b);
      }
      return b;
    }
    if (t === 'end') { if (r && b.phase !== 'lobby' && b.phase !== 'over' && ctx.seated(from)) { over(b, 'ended'); b.by = from; } return b; }
    if (!r || b.phase === 'lobby' || b.phase === 'over') return b;

    if (t === '@away' || t === 'forfeit') {
      id = t === '@away' ? ev.id : from;
      if (t === 'forfeit' && ev.key !== r.key) return b;
      if ((b.phase !== 'deal' && b.phase !== 'say') || r.dealt.indexOf(id) < 0 || r.open[id] || r.out[id]) return b;
      drop(b, id, t === '@away' ? 'away' : 'restart');
      if (b.phase === 'deal') { if (dealDone(b, ctx)) return toSay(b, ctx); return b; }
      if (r.speakers[r.say] === id) return nextSpeaker(b, ctx);
      return b;
    }
    if (t === '@time') {
      if (b.phase === 'deal') return Object.keys(r.seeds).length >= 2 ? toSay(b, ctx) : voidRound(b, 'deal');
      if (b.phase === 'say') { id = r.speakers[r.say]; if (!r.open[id]) drop(b, id, 'late'); return nextSpeaker(b, ctx); }
      if (b.phase === 'talk') return toReveal(b);
      if (b.phase === 'reveal') {
        if (r.shown < r.order.length) { r.shown += 1; clock(b, 'rev' + r.key + '.' + r.shown, SYO.restMs(r.shown, r.order.length)); return b; }
        return toScore(b);
      }
      if (b.phase === 'score') return advance(b, ctx);
      return b;
    }
    if (ev.key !== r.key || r.dealt.indexOf(from) < 0) {
      // "Next round" may come from anyone playing this game
      if (t === 'next' && ev.key === r.key && b.phase === 'score' && b.players.indexOf(from) >= 0 && ctx.seated(from)) return advance(b, ctx);
      return b;
    }
    if (t === 'seed') {
      if (b.phase !== 'deal' || r.seeds[from] || r.out[from] || ev.cs !== r.cs || typeof ev.r !== 'string' || ev.r.length < 16 || ev.r.length > 64) return b;
      r.seeds[from] = ev.r;
      if (dealDone(b, ctx)) return toSay(b, ctx);
      return b;
    }
    if (t === 'show') {
      if (b.phase !== 'say' || r.speakers[r.say] !== from || r.open[from] || r.out[from]) return b;
      if (!S.checkCommit(r.commits[from], ev.salt, ev.nonce)) {
        drop(b, from, 'bad');
        return nextSpeaker(b, ctx);
      }
      r.open[from] = { salt: ev.salt, nonce: ev.nonce };
      (SYO.cardsOf(r, from, ev.nonce) || []).forEach(function (c) {
        r.slots[c.s].it = c.it; r.order.push(c.s);
        if (b.used.indexOf(c.it) < 0) b.used.push(c.it);
      });
      if (b.used.length > SYO.SEEN_MAX) b.used = b.used.slice(-SYO.SEEN_MAX);
      return b;
    }
    if (t === 'said') {
      if (b.phase === 'say' && r.speakers[r.say] === from && ev.i === r.say && r.open[from]) return nextSpeaker(b, ctx);
      return b;
    }
    if (t === 'move') {
      if (b.phase !== 'say' && b.phase !== 'talk') return b;
      s = ev.s; to = ev.to; at = r.order.indexOf(s); sl = r.slots[s];
      if (at < 0 || !sl || typeof to !== 'number' || to !== Math.floor(to) || to < 0 || to >= r.order.length || to === at) return b;
      // your own items only; an item whose owner has gone can be moved by anyone at the ladder
      if (sl.o !== from && active(ctx, sl.o)) return b;
      r.order.splice(at, 1); r.order.splice(to, 0, s);
      b.moves[from] = (b.moves[from] | 0) + 1;
      r.ready = {};
      return b;
    }
    if (t === 'ready') {
      if (b.phase !== 'talk') return b;
      if (ev.on === false) delete r.ready[from]; else r.ready[from] = true;
      if (allReady(b, ctx)) return toReveal(b);
      return b;
    }
    if (t === 'next') { if (b.phase === 'score' && ctx.seated(from)) return advance(b, ctx); return b; }
    return b;
  };

  SYO.game = { id: 'sort-yourselves-out', init: SYO.init, reduce: SYO.reduce, holders: SYO.holders };
})(typeof window !== 'undefined' ? window : globalThis);
