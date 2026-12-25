// Sort Yourselves Out: what each copy does with hidden things. No page code here, so the same steps run in
// tests. One Keeper per copy; call step() whenever the table changed and a few times a second.
//
//   every player   keeps a commitment ready for the next round; adds a random value to each deal (naming the
//                  commitments it saw); works out its own items; opens its hidden number when its turn to
//                  speak starts; and audits the board: it remembers what it saw for the whole sitting, counts
//                  every round's points itself, and tells its player when the two do not agree
(function (root) {
  'use strict';
  var SYO = root.SYO, Party = root.Party, S = Party.secrets, U = Party.util;
  var ASLEEP = 5000;        // no step for this long: this copy was not running and has missed boards
  var AWAKE = 10000;        // for this long after waking it takes over what it cannot check
  var GRACE = 3000;         // a move may show on the board a little before the mover's own row arrives
  var BEHIND = 8000;        // a new scorekeeper carries on from its own copy, which may lack what I saw this recently
  var MINE = 30000;         // ... and what I wrote myself while the table was cut in two may never have reached it
  var BRIDGE = 6000;        // a seat the room lost is taken as kept for this long
  var FOUND = 10000;        // a device that restarted finds its earlier copy's choices on the board, for this long at most
  var RANK = { deal: 0, say: 1, talk: 2, reveal: 3, score: 4 };

  function Keeper(party) {
    this.p = party;
    this.commits = {};      // commitment -> { salt, nonce }: mine, kept in memory only
    this.sent = null; this.done = {};
    this.warn = null;       // 'card' | 'score' | 'board': what this copy remembers disagrees with the board
    this.mem = null;        // what this copy has seen and counted (see audit)
    this.log = [];          // the same, as it was over the last half minute
    this.ended = { 0: 1 };  // the games whose end this copy has seen
    this.moves = {};        // the moves players asked for this round, from their own signed rows
    this.seeds = {};        // round key -> the random value I sent
    this.usedIn = {};       // my commitments the board has dealt from -> the round
    this.found = {}; this.born = 0; this.heir = false;      // what an earlier copy of me had left on the board
    this.refused = {};      // the rounds whose draw is not the one I took part in
    this.at = 0; this.woke = -1e9; this.sk = null; this.last = null;
  }
  var A = Keeper.prototype;
  A.board = function () { return this.p.view().board; };

  // Do I have a seat? The room can lose a seat for a few seconds without the person's doing. A player of the running round
  // keeps the buttons over such a gap: what they tap waits in their own row and counts when the seat is back.
  A.sits = function (v) {
    var T = this.p.table || this.p, now = T.clk ? T.clk() : 0, r = v.board && v.board.round;
    if (v.seated) { this.satAt = now; return true; }
    return !!(this.satAt && now - this.satAt < BRIDGE && !T.resigned && r && r.dealt.indexOf(v.me) >= 0);
  };

  A.step = function () {
    var v = this.p.view(), b = v.board, me = v.me, r, sec, c;
    if (!b || !me) return;
    r = b.round;
    this.sits(v);
    if (!this.first) this.arrive(b, me);
    // 1. a commitment for my next round
    if (v.seated) {
      c = b.commits[me];
      if (!c || !this.commits[c]) {
        if (!this.sent || this.sent.rev + 12 < v.rev || this.sent.term !== v.term || (this.sent.ticks = (this.sent.ticks | 0) + 1) > 20) {
          c = S.commit();
          this.commits[c.c] = { salt: c.salt, nonce: c.nonce };
          this.sent = { rev: v.rev, term: v.term };
          this.p.send({ t: 'commit', c: c.c });
        }
      } else this.sent = null;
    }
    this.audit(b, v);
    this.own(b, me);
    if (!r) return;
    var dealt = r.dealt.indexOf(me) >= 0, hidden = dealt && !r.open[me] && !r.out[me] && (b.phase === 'deal' || b.phase === 'say');
    sec = dealt ? this.commits[r.commits[me]] : null;
    if (this.refused[r.key]) sec = null;
    // this copy does not hold the hidden number for this round (the device restarted), or the draw is not the one it took
    // part in: give the items up
    if (hidden && !sec && !this.done['ff' + r.key]) { this.done['ff' + r.key] = 1; this.p.send({ t: 'forfeit', key: r.key }); }
    // 2. my random value for this deal, naming the commitments on the board
    if (b.phase === 'deal' && dealt && sec && !r.seeds[me] && !this.done['seed' + r.key] && SYO.commitsHash(r.commits) === r.cs) {
      this.done['seed' + r.key] = 1;
      this.seeds[r.key] = U.randId(16);
      this.p.send({ t: 'seed', key: r.key, cs: r.cs, r: this.seeds[r.key] });
    }
    // 3. my turn to speak: my items go on the ladder
    if (b.phase === 'say' && hidden && sec && r.speakers[r.say] === me && !this.done['show' + r.key] && !this.done['open' + r.commits[me]]) {
      this.done['show' + r.key] = this.done['open' + r.commits[me]] = 1;     // a hidden number is opened once
      this.p.send({ t: 'show', key: r.key, salt: sec.salt, nonce: sec.nonce });
    }
  };

  // ---------------------------------------------------------------- my own part of the draw ----
  // Only this copy knows what it sent. A commitment, a random value or an opening under my name that is not mine means
  // that somebody else draws for me and knows my things; a value under a name that was not dealt in lets the scorekeeper
  // choose. Then this copy says so, and sends nothing more for this round's draw.
  // One honest case looks the same: this device restarted, and the board still carries what its earlier copy sent. So a
  // copy that finds traces of an earlier one when it arrives takes over what it sees under its name in its first seconds.
  A.arrive = function (b, me) {
    var T = this.p.table || this.p, r = b.round;
    this.first = true; this.born = T.clk ? T.clk() : 0;
    this.heir = !!((T.board && T.board.applied && T.board.applied[me]) || b.commits[me] || (r && r.commits[me]));
  };
  A.own = function (b, me) {
    var T = this.p.table || this.p, now = T.clk ? T.clk() : 0, r = b.round, self = this, bad = false, c, s, id;
    var young = this.heir && now - this.born < FOUND;
    function mine(what, sent) { if (!sent && young) self.found[what] = 1; return sent || !!self.found[what]; }
    if (b.commits[me]) mine('c' + b.commits[me], !!this.commits[b.commits[me]]);
    if (!r) return;
    if (r.dealt.indexOf(me) >= 0) {
      c = r.commits[me]; s = r.seeds[me];
      if (!mine('c' + c, !!this.commits[c])) bad = true;
      if (this.commits[c]) { if (this.usedIn[c] && this.usedIn[c] !== r.key) bad = true; else this.usedIn[c] = r.key; }
      if (s !== undefined && !mine('s' + r.key + s, this.seeds[r.key] === s)) bad = true;
      if (r.open[me] && !mine('o' + r.key, !!this.commits[c])) bad = true;
    }
    for (id in r.seeds) if (r.dealt.indexOf(id) < 0) bad = true;
    for (id in r.open) if (r.dealt.indexOf(id) < 0) bad = true;
    if (bad) { this.refused[r.key] = 1; this.tell('card'); }
  };

  // ---------------------------------------------------------------- the audit ----
  // The scorekeeper's device writes the board, so every other copy keeps its own record: how far the game had come,
  // what the round's draw was made from, what was opened, how the ladder hung, and the points counted from it. It is
  // never dropped because the board says something else: a board that goes back, names another round or shows no round
  // for a moment is itself a warning.
  // Two cases need care. A copy that slept has missed boards; it takes over what it cannot check. A new scorekeeper
  // can honestly be a few seconds behind; the record then goes back to what it was a few seconds ago.
  function str(x) { return JSON.stringify(x); }
  function sorted(o) { return str(Object.keys(o || {}).sort().map(function (k) { return [k, o[k]]; })); }
  function cmp(a, b) { for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1; return 0; }
  function totals(b) { var o = {}; SYO.TOTAL.forEach(function (k) { o[k] = U.clone(b[k] || SYO.zero()[k]); }); return o; }
  // How far the game has come. This never gets smaller.
  function place(b) {
    var r = b.round;
    if (b.phase === 'over' || b.phase === 'lobby' || !r) return [b.gid | 0, 1e6, b.phase === 'over' ? 0 : 1, 0];
    return [b.gid | 0, r.no, RANK[b.phase], b.phase === 'say' ? r.say : b.phase === 'reveal' ? r.shown : 0];
  }
  A.tell = function (w) { if (!this.warn) this.warn = w; };
  A.audit = function (b, v) {
    var T = this.p.table || this.p, now = T.clk ? T.clk() : 0, m, at, r = b.round, slept, n;
    if (this.at && now - this.at > ASLEEP) this.woke = now;
    this.at = now; slept = now - this.woke < AWAKE;
    this.gather(b, T);
    if (b === this.last && !(this.mem && this.mem.r && this.mem.r.wait)) return;
    this.last = b;
    if (this.sk && this.sk !== v.scorekeeper) this.rewind(now, this.sk === v.me ? MINE : BEHIND);
    this.sk = v.scorekeeper;
    at = place(b); m = this.mem;
    if (r && (r.key !== b.gid + '.' + r.no || r.no !== b.no)) { this.tell('board'); return; }
    if (!m) m = this.mem = { gid: b.gid, at: at, sum: totals(b), applied: {}, commits: {}, r: null };       // it starts from what it finds
    if (cmp(at, m.at) < 0) { this.tell('board'); return; }
    if (b.gid !== m.gid) {
      // a new game begins only after the end of the old one, and from zero
      if ((this.ended[m.gid] && b.gid === m.gid + 1) || slept) this.warn = null; else this.tell('board');
      if (m.r && m.r.wait && !slept) this.tell('board');
      m.gid = b.gid; m.sum = SYO.zero(); m.r = null;
    }
    m.at = at;
    if (b.phase === 'over') {
      this.ended[b.gid] = 1;
      if (!b.note && b.hist.length < SYO.ROUNDS) this.tell('board');
    }
    // the points: each round is counted once, from the ladder as this copy saw it
    n = r ? r.no - (b.phase === 'score' ? 0 : 1) : null;
    if (n === null ? b.no > 0 && b.hist.length !== b.no && b.hist.length !== b.no - 1 : b.hist.length !== n) this.tell('score');
    if (b.hist.length !== m.sum.hist.length) this.count(b, m, slept);
    if (sorted(clean(b.scores)) !== sorted(clean(m.sum.scores)) || b.team !== m.sum.team || b.max !== m.sum.max || str(b.hist) !== str(m.sum.hist) ||
      sorted(b.spot) !== sorted(m.sum.spot) || sorted(b.hung) !== sorted(m.sum.hung)) this.tell('score');
    if (r) this.round(b, r, m, T, now, slept || v.scorekeeper === v.me);
    this.keep(now);
  };
  function clean(o) { var x = {}, k; for (k in o) if (o[k]) x[k] = o[k]; return x; }
  A.count = function (b, m, slept) {
    var h = m.sum.hist.length + 1, r = b.round, src = null, res;
    if (b.hist.length === h) {
      if (r && b.phase === 'score' && r.no === h) src = r;
      else if (m.r && m.r.no === h && (m.r.fixed || m.r.last.order.length < 2)) src = m.r.last;     // counted while this copy looked away
    }
    if (src) SYO.addRound(m.sum, src); else { if (!slept) this.tell('score'); m.sum = totals(b); }
    if (src !== r || !src) return;
    res = SYO.count(r);
    if (!!r.void !== r.order.length < 2 || (!r.void && (res.pts !== r.pts || str(res.off) !== str(r.off) || !!r.perfect !== res.perfect))) this.tell('score');
  };
  // Is this a round the rules could have dealt? Every two pools clearly apart, the right number of things for everyone.
  function fair(r) {
    var m = SYO.measure(r.m), i, j, own = {};
    if (!m || r.each !== SYO.cardsEach(r.dealt.length) || r.slots.length !== r.each * r.dealt.length || SYO.commitsHash(r.commits) !== r.cs) return false;
    r.slots.forEach(function (s) { own[s.o] = (own[s.o] | 0) + 1; });
    if (Object.keys(r.commits).length !== r.dealt.length || r.dealt.some(function (id) { return own[id] !== r.each || !r.commits[id]; })) return false;
    function apart(x) { return r.slots[j].pool.every(function (y) { return SYO.item(x).m === r.m && SYO.item(y).m === r.m && SYO.apart(m, x, y); }); }
    for (i = 0; i < r.slots.length; i++) {
      if (!r.slots[i].pool.length || !r.slots[i].pool.every(SYO.item)) return false;
      for (j = 0; j < i; j++) if (!r.slots[i].pool.every(apart)) return false;
    }
    return true;
  }
  // A draw is only fair while everything it is made from stays as it was: the commitments and the pools from the moment
  // the round opens, each random value from the moment it is on the board, and all of them once people speak. Nobody may
  // put in another commitment, their own included, after seeing the others' values.
  A.round = function (b, r, m, T, now, trust) {
    var k = m.r, self = this, id, deal = b.phase === 'deal';
    var base = str([r.m, r.cs, r.dealt, r.each, r.dealt.map(function (x) { return r.commits[x]; }), Object.keys(r.commits).length, r.slots.map(function (sl) { return [sl.o, sl.pool]; })]);
    if (!k || k.key !== r.key) {
      if (k && k.wait && !trust) this.tell('board');
      k = m.r = { key: r.key, no: r.no, base: base, seeds: U.clone(r.seeds), deal: deal, open: {}, order: r.order.slice(), fixed: false, wait: 0, last: null };
      if (!fair(r)) this.tell('card');
      r.dealt.forEach(function (x) { var c = r.commits[x]; if (m.commits[c] && m.commits[c] !== r.key) self.tell('card'); m.commits[c] = r.key; });
    }
    if (k.base !== base) this.tell('card');
    for (id in k.seeds) if (r.seeds[id] !== k.seeds[id]) this.tell('card');
    for (id in r.seeds) if (!(id in k.seeds)) { if (!k.deal) this.tell('card'); k.seeds[id] = r.seeds[id]; }
    k.deal = k.deal && deal;
    if (!deal && str(r.speakers) !== str(r.dealt)) this.tell('board');
    // every thing shown is what its owner was dealt, it stays that, and nothing else hangs there
    var own = {}, up = [];
    for (id in k.open) if (!r.open[id]) this.tell('card');
    for (id in r.open) {
      var o = r.open[id], sig = str([o.salt, o.nonce, r.commits[id], sorted(r.seeds)]);
      if (!k.open[id] || k.open[id].sig !== sig) {
        if (k.open[id] || !S.checkCommit(r.commits[id], o.salt, o.nonce)) this.tell('card');
        k.open[id] = { sig: sig, cards: SYO.cardsOf(r, id, o.nonce) || [] };
      }
      k.open[id].cards.forEach(function (cd) { own[cd.s] = cd.it; });
    }
    r.slots.forEach(function (sl, i) { if (sl.it != null) up.push(i); if ((sl.it == null ? undefined : sl.it) !== own[i]) self.tell('card'); });
    if (str(r.order.slice().sort(num)) !== str(up)) this.tell('board');
    // the ladder: a thing moves only when somebody who may move it asked for it, and not at all once the reveal starts
    if (str(k.order) !== str(r.order)) {
      if (trust || (!k.fixed && this.explained(k, r, m, T))) k.wait = 0;
      else if (k.fixed || !T.board || (k.wait && now - k.wait > GRACE)) { this.tell('board'); k.wait = 0; }
      else if (!k.wait) k.wait = now;
    } else k.wait = 0;
    if (!k.wait) {
      k.order = r.order.slice(); k.fixed = RANK[b.phase] >= 3;
      for (id in (T.board || {}).applied) m.applied[id] = Math.max(m.applied[id] | 0, T.board.applied[id]);
    }
    k.last = { m: r.m, dealt: r.dealt, slots: U.clone(r.slots), order: r.order.slice() };
  };
  function num(x, y) { return x - y; }
  // Collects the moves people asked for, from their own checked rows. Whoever may move a thing: its owner, and anybody
  // in the round once the owner is not here.
  A.gather = function (b, T) {
    var r = b.round, self = this;
    if (!r || !T.get) return;
    if (this.moves.key !== r.key) this.moves = { key: r.key, by: {}, free: {} };
    if (b.phase === 'deal') return;
    r.dealt.forEach(function (id) {
      if (!T.isHere(id)) self.moves.free[id] = 1;
      var list = id === T.me ? T.out : (T.get(T.main, 'in:' + id) || {}).list, mine = self.moves.by[id] || (self.moves.by[id] = {});
      (Array.isArray(list) ? list : []).forEach(function (x) { if (x && x.e && x.e.t === 'move' && x.e.key === r.key) mine[x.n] = x.e.s; });
    });
  };
  // Can the ladder have come from the one this copy saw before? Leave out what somebody asked to move in between and
  // what is new on it: the rest must hang in the same order.
  A.explained = function (k, r, m, T) {
    var moved = {}, self = this, id, n, sl, ap = (T.board || {}).applied || {};
    if (this.moves.key === r.key) for (id in this.moves.by) for (n in this.moves.by[id]) {
      sl = r.slots[this.moves.by[id][n]];
      if (+n > (m.applied[id] | 0) && +n <= (ap[id] | 0) && sl && (sl.o === id || self.moves.free[sl.o])) moved[this.moves.by[id][n]] = 1;
    }
    function rest(list, also) { return str(list.filter(function (s) { return !moved[s] && also.indexOf(s) >= 0; })); }
    return k.order.every(function (s) { return r.order.indexOf(s) >= 0; }) && rest(k.order, r.order) === rest(r.order, k.order);
  };
  A.keep = function (now) {
    var log = this.log;
    log.push({ at: now, mem: str(this.mem) });
    while (log.length > 1 && log[1].at <= now - MINE) log.shift();
  };
  A.rewind = function (now, by) {
    var log = this.log;
    while (log.length && log[log.length - 1].at > now - by) log.pop();
    this.mem = log.length ? JSON.parse(log[log.length - 1].mem) : null;
  };
  // My items this round: [{ s, it, item }] once the deal is closed, else null.
  A.cards = function () {
    var v = this.p.view(), b = v.board, r = b && b.round, sec, list;
    if (!r || b.phase === 'deal' || r.dealt.indexOf(v.me) < 0 || r.out[v.me] || this.refused[r.key]) return null;
    sec = this.commits[r.commits[v.me]];
    if (!sec) return null;
    list = SYO.cardsOf(r, v.me, sec.nonce);
    return list ? list.map(function (c) { return { s: c.s, it: c.it, item: SYO.item(c.it) }; }) : null;
  };
  // For tests: this copy's own hidden items, while they are hidden.
  A.mine = function () {
    var v = this.p.view(), b = v.board, r = b && b.round, cards = this.cards();
    if (!cards || !r || r.open[v.me]) return null;
    return { cards: cards.map(function (c) { return { name: c.item.name, slot: c.s, at: r.slots[c.s].pool.indexOf(c.it), pool: r.slots[c.s].pool.map(function (i) { return SYO.item(i).name; }) }; }) };
  };
  SYO.Keeper = Keeper;
})(typeof window !== 'undefined' ? window : globalThis);
