// Say It Sideways: what each copy does with secrets. No page code here, so the same steps run in tests.
// One Keeper per copy; call step() whenever the table changed and a few times a second.
//
//   every player   keeps a commitment ready for their next turn as the speaker; adds a random value to each
//                  deal; commits to a vote and opens it later; checks every reveal and the score for itself
//   everyone who heard a heat   commits to who said it best and opens that vote with the others
//   the speaker    works out the manner (nobody else can) and opens the commitment when the votes are in
(function (root) {
  'use strict';
  var G = root.SIS, Party = root.Party, S = Party.secrets, U = Party.util;

  function Keeper(party) {
    this.p = party;
    this.commits = {};     // commitment -> { salt, nonce }: mine, never shared before the reveal
    this.sent = null;
    this.seeded = {};      // turn key -> { c, r }
    this.votes = {};       // turn key -> { m, s, c }
    this.bvotes = {};      // key of a vote for the best performance -> { w, s, c }
    this.did = {};
    this.seen = {};        // turn key -> the log entry this copy worked out itself (null: the turn scored nothing)
    this.sealed = {};      // turn or vote -> the commitments as they stood when that vote closed (see seals())
    this.book = {};        // turn or vote -> what was fixed about it when this copy first saw it (see fixed())
    this.opened = {};      // a speaker's commitment -> the turn it was opened in: it is worth nothing in any other
    this.asks = {};        // kind of request and key -> what this copy asked for, and of whom (see answers())
    this.past = null;      // the table and the game as this copy has followed them (see follow())
    this.bad = '';         // a warning that stays: '' | 'swap' | 'redo' | 'check' | 'vote' | 'seed'
    this.warn = '';        // what the player reads: the above, or 'score' | 'log' for as long as that is so
  }
  var A = Keeper.prototype;
  A.board = function () { return this.p.view().board; };
  A.once = function (k) { if (this.did[k]) return false; this.did[k] = 1; return true; };

  A.step = function () {
    var v = this.p.view(), b = v.board, me = v.me, t, mine, onBoard, c;
    if (!b || !me) return;
    this.follow(v, b);
    if (!G.dealt(b)) this.flag('redo');
    t = b.turn;
    mine = !!(t && t.sp === me && !t.done);
    // 1. a commitment for my next turn as the speaker (and for this one, if it opened before I had one).
    //    Once a turn has locked one in, it stays: the listeners' values name it.
    if (v.seated && !(mine && t.commit)) {
      onBoard = mine ? null : b.commits[me];
      if (!onBoard || !this.commits[onBoard] || this.commits[onBoard].gave) {
        if (!this.sent || this.sent.rev + 12 < v.rev || this.sent.term !== v.term || (this.sent.ticks = (this.sent.ticks | 0) + 1) > 20) {
          c = S.commit();
          this.commits[c.c] = { salt: c.salt, nonce: c.nonce };
          this.sent = { rev: v.rev, term: v.term };
          this.p.send({ t: 'commit', c: c.c });
        }
      } else this.sent = null;
    }
    if (t) {
      // this copy was here before anybody could pick: a pick or vote it did not send is not its own (a copy that
      // restarted in between has simply forgotten)
      if (b.phase === 'deal' || b.phase === 'ready' || b.phase === 'speak') this.heard = t.key;
      c = this.seeded[t.key];
      // did my random value have a fair chance to be counted? Not if I stood up meanwhile
      if (c && !c.by) { if (!v.seated) c.stood = true; if (b.phase !== 'deal') c.by = this.awake.at; }
      this.fixed('turn', t.key, t, ['sp', 'live', 'ls', 'commit', 'pub'], t.seeds, !!(t.rv || Object.keys(t.open).length || this.did['op' + t.key] || this.did['rv' + t.key]));
      this.seals(v, t.key, t.votes, t.open, b.phase === 'open' || t.done || !!t.rv, this.votes[t.key]);
      if (b.phase === 'open' || t.done) this.order(t.key, t.vo || []);
      if (t.sp === me) this.speakerStep(b, t);
      else if (t.ls.indexOf(me) >= 0 && v.seated) this.listenerStep(b, t);
      if (t.done && this.once('chk' + t.key + '|' + this.past.sk)) this.check(b, t, me);
    }
    if (b.best) {
      this.fixed('best', b.best.key, b.best, ['line', 'cards', 'ls'], {}, !!(Object.keys(b.best.open).length || this.did['bo' + b.best.key]));
      this.seals(v, b.best.key, b.best.votes, b.best.open, b.phase !== 'best', this.bvotes[b.best.key]);
      this.bestStep(b, b.best, me);
    } else this.past.best = '';
    this.answers(this.board(), me);                          // (the board as it is now: sending may have changed it)
    // 2. does the score on the table follow from what this copy saw?
    c = G.audit(b, this.seen) || this.history(b, me);
    this.warn = this.bad === 'swap' || this.bad === 'redo' ? this.bad : c || this.bad;
  };
  // A warning that stays until the page is loaded again. An exchanged pick is the one worth naming most.
  A.flag = function (w) { if (!this.bad || w === 'swap' || (w === 'redo' && this.bad !== 'swap')) this.bad = w; };

  // ---- what this copy asked the scorekeeper for ----
  A.keeper = function () { var T = this.p.table || this.p; return T.board ? T.board.sk + '|' + T.board.term + '|' + T.board.tb : ''; };
  A.ask = function (e) { this.asks[e.t + '|' + e.key] = { e: e, of: this.keeper() }; this.p.send(e); };
  // The board says how many of my requests are dealt with. One that is, while the board still waits for it and does
  // not show it, was left out on purpose. (A new scorekeeper may have begun with an older board, on which it came
  // too early: then it is asked for once more.)
  A.answers = function (b, me) {
    var T = this.p.table || this.p, t = b.turn, e = b.best, self = this;
    if (!T.board || !T.out || T.held.length) return;
    function look(kind, phase, on, got, warn) {
      var a = on && b.phase === phase && !got && self.asks[kind + '|' + on.key];
      if (!a || on.done || (kind === 'seed' && a.e.c !== on.commit)) return;
      if (T.out.some(function (x) { return x.n > (T.board.applied[me] || 0) && x.e.t === kind && x.e.key === on.key; })) return;
      if (a.of === self.keeper()) self.flag(warn); else self.ask(a.e);
    }
    look('seed', 'deal', t, t && t.seeds[me], 'seed');
    look('vote', 'vote', t, t && t.votes[me], 'vote');
    look('open', 'open', t, t && t.open[me], 'vote');
    look('reveal', 'open', t, t && t.rv, 'check');
    look('bvote', 'best', e, e && e.votes[me], 'vote');
    look('bopen', 'bopen', e, e && e.open[me], 'vote');
  };

  // ---- this copy's own memory of the game ----
  // The scorekeeper writes the board, so nothing on it is taken for granted: neither that a turn is the one it was
  // a moment ago, nor that a line in the log belongs to a turn that was played.
  A.follow = function (v, b) {
    var T = this.p.table || this.p, tb = T.board ? T.board.tb : '', sk = v.scorekeeper + '#' + T.keyEpoch(v.scorekeeper), h = this.past, stamp = tb + '|' + v.term + '|' + v.rev, now = T.clk(), wall = Date.now(), gap;
    // did this copy itself stand still (a sleeping device) since the last new board?
    if (this.awake && Math.max(now - this.awake.at, wall - this.awake.wall) > 5000) { this.slept = true; this.sleptAt = now; }
    this.awake = { at: now, wall: wall };
    if (this.stamp !== stamp) {
      // how long nothing new was heard. Both clocks: some devices stop the first one while they sleep
      gap = this.stamp ? Math.max(now - this.at, wall - this.wall) : 0;
      if (gap > 1500) this.gap = { ms: gap, at: now };
      this.stamp = stamp; this.at = now; this.wall = wall;
    }
    // The first board this copy sees, or really another table (this copy restarted, or the room had been split).
    // The same copy keeping score under a new table name is not another table, however long it was silent, unless
    // this copy slept meanwhile.
    if (!h || (h.tb !== tb && (h.sk !== sk || (this.slept && this.missed(10000))))) {
      if (h) { this.seen = {}; this.votes = {}; this.bvotes = {}; this.seeded = {}; this.did = {}; this.opened = {}; this.asks = {}; }
      h = this.past = { known: {}, bad: {}, folk: {}, turn: '', best: '', first: [b.turn ? b.turn.key : '', b.best ? b.best.key : ''] };
      b.log.concat(b.bests || []).forEach(function (e) { h.known[e[0]] = JSON.stringify(e); });
    }
    h.tb = tb; h.sk = sk;
    if (this.fresh !== stamp) { this.fresh = stamp; this.slept = false; }
    v.players.forEach(function (p) { h.folk[p.id] = 1; });
  };
  // Was this copy cut off or asleep for so long, until just now, that it can have missed something of that length?
  A.missed = function (ms) { return !!this.gap && this.gap.ms >= ms && (this.p.table || this.p).clk() - this.gap.at < 2000; };

  // What is fixed about a turn or a vote from the moment it is shown stays as it is. Only a new scorekeeper may
  // begin a turn again (its board can be a moment older), and only while nobody has opened anything in it.
  A.fixed = function (kind, key, t, names, seeds, mine) {
    var h = this.past, id = h.tb + '|' + key, rec = this.book[id], last = this.book[h[kind]], now = {}, k, same = true;
    names.forEach(function (n) { now[n] = t[n] == null ? null : JSON.stringify(t[n]); });
    if (h[kind] !== id) {
      // back to a turn that was left, or away from one that was not over
      if (rec && rec.sk === h.sk) this.flag('redo');
      if (kind === 'turn' && last && last.sk === h.sk && !last.done && last.gid === key.split('.')[0] && !this.missed(G.MS.void * 0.8)) this.flag('redo');
      h[kind] = id;
    }
    if (rec) {
      for (k in rec.now) if (rec.now[k] !== null && now[k] !== rec.now[k]) same = false;
      for (k in rec.seeds) if (seeds[k] !== rec.seeds[k]) same = false;
      if (!same && (rec.sk === h.sk || rec.open)) { this.flag('redo'); return; }
    }
    if (!rec || !same) rec = this.book[id] = { gid: key.split('.')[0], open: false, sp: t.sp, ls: t.ls.slice() };
    rec.sk = h.sk; rec.now = now; rec.seeds = U.clone(seeds); rec.done = !!t.done;
    if (mine) rec.open = true;
    // a commitment is opened once. In another turn it would be a secret that everybody knows already
    if (t.commit) {
      if (this.opened[t.commit] && this.opened[t.commit] !== id) this.flag('redo');
      else if (t.rv) this.opened[t.commit] = id;
    }
  };

  // Does every line of the two logs belong to a turn this copy saw, or can have missed? -> '' or 'log'
  A.history = function (b, me) {
    var h = this.past, self = this, keys = {}, heats = {}, out = '', gid = String(b.gid), k;
    function num(key) { return parseInt(key.split('.').pop(), 10); }
    function strangers(ids) { return ids.some(function (id, i) { return ids.indexOf(id) !== i || (!h.folk[id] && !self.missed(15000)); }); }
    function wrong(e, best) {
      var key = e[0], id = h.tb + '|' + key, rec = self.book[id], own = h.first.indexOf(key) < 0, right = e[2], by;
      if (num(key) > b.tn) return true;
      if (best) {
        by = e[5] || []; right = e[2].map(function (c) { return c[0]; });
        if (e[4] !== by.length || e[3] * right.length > e[4]) return true;
        if (own && by.indexOf(me) >= 0 && !self.did['bo' + key]) return true;       // a vote I never gave
        if (own && (strangers(by) || strangers(right))) return true;
        return !rec && !self.missed(G.HOLD * 2);
      }
      if (right.indexOf(e[1]) >= 0 || e[3] < right.length) return true;
      if (own && ((e[1] === me && !self.did['rv' + key]) || (right.indexOf(me) >= 0 && !self.did['op' + key]))) return true;   // a turn I never had
      if (own && strangers([e[1]].concat(right))) return true;
      if (rec && (rec.sp !== e[1] || right.some(function (x) { return rec.ls.indexOf(x) < 0 || (self.sealed[id] && !self.sealed[id][x]); }))) return true;
      // the result of a turn is shown for some seconds: nobody misses that without being cut off
      return self.seen[key] === undefined && !self.missed(G.MS.show * 0.9);
    }
    function line(e, best) {
      var key = String(e[0]), text = JSON.stringify(e), heat = key.split('.').slice(0, 3).join('.');
      if (keys[key] || key.split('.')[0] !== gid) { out = 'log'; return; }
      keys[key] = 1;
      if (best) {
        // one vote for a heat; a heat that is dealt again, because too few were left, has turns of its own before the next
        if (heats[heat] && !b.log.some(function (x) { return x[0].indexOf(heat + '.') === 0 && num(x[0]) > heats[heat] && num(x[0]) <= num(key); })) { out = 'log'; return; }
        heats[heat] = num(key);
      }
      if (self.seen[key]) { h.known[key] = text; return; }      // compared with what this copy worked out: G.audit
      if (h.known[key] === undefined && h.bad[key] !== text) { if (wrong(e, best)) h.bad[key] = text; else h.known[key] = text; }
      if (h.known[key] !== text) out = 'log';
    }
    b.log.forEach(function (e) { line(e, false); });
    (b.bests || []).forEach(function (e) { line(e, true); });
    // and nothing that was there is gone (a turn that a new scorekeeper is finishing again is on its way)
    for (k in h.known) if (k.split('.')[0] === gid && !keys[k] && !G.running(b, k)) out = 'log';
    return out;
  };

  // A commitment is worth nothing if it can be exchanged after the openings are on the board, and the scorekeeper
  // writes the board. So every copy remembers the commitments as they stood when a vote closed, before it opens
  // anything of its own. From then on none may change or be added, and none may go missing while that player is
  // here. Nobody opens before their own copy has seen the board ask for it, so whoever changes a commitment after
  // reading an opening is seen by every copy that sent one.
  // One memory for each turn and each vote, kept for good: leaving a turn and coming back to it changes nothing.
  // (A pick names its turn and its player, so one from an earlier turn, or a neighbour's, cannot be opened here.)
  A.seals = function (v, key, votes, open, closed, mine) {
    var id = this.past.tb + '|' + key, me = v.me, was = this.sealed[id], k;
    if (!was) {
      if (!closed) return;                                  // a commitment that comes now is an ordinary one
      was = this.sealed[id] = U.clone(votes);
      // (heard: a copy that restarted while people were choosing may have forgotten what it sent first)
      if (mine && votes[me] && votes[me] !== mine.c && this.heard === this.board().turn.key) this.flag('vote');
    }
    function here(x) { return v.players.some(function (p) { return p.id === x && p.here; }); }
    for (k in votes) if (votes[k] !== was[k]) this.flag('swap');
    if (closed) for (k in was) if (!votes[k] && here(k)) this.flag('swap');
  };

  // Who was right first gets a point more, and the scorekeeper writes the order. Once the picking is closed it stays.
  A.order = function (key, vo) {
    var id = this.past.tb + '|' + key, was = (this.orders || (this.orders = {}))[id];
    if (was && was.sk === this.past.sk && was.vo.join() !== vo.join()) this.flag('swap');
    this.orders[id] = { sk: this.past.sk, vo: vo.slice() };
  };

  A.speakerStep = function (b, t) {
    var secret = t.commit ? this.commits[t.commit] : null;
    if (t.done) return;
    // this copy does not hold the secret of this turn (the device restarted): give the turn up
    // (said again every few seconds until the board shows it: the others take a restarted device's rows only
    // after a short wait)
    if (t.commit && !secret) {
      if (this.ffKey !== t.key) { this.ffKey = t.key; this.ffTick = 0; }
      if (this.ffTick++ % 20 === 0) this.p.send({ t: 'forfeit', key: t.key });
      return;
    }
    // never a second time under another turn: whoever asks for that has read the first one
    if (b.phase === 'open' && !t.rv && secret && !secret.gave && this.once('rv' + t.key)) {
      secret.gave = true;
      this.ask({ t: 'reveal', key: t.key, salt: secret.salt, nonce: secret.nonce });
    }
  };
  // This copy speaks but does not hold the manner any more: the device restarted in the middle of the turn.
  A.lost = function () {
    var b = this.board(), t = b && b.turn;
    return !!(t && !t.done && !t.rv && t.sp === this.p.view().me && t.commit && !this.commits[t.commit]);
  };
  // My vote or pick is on the table, but this copy cannot open it (the device restarted since).
  A.lostPick = function () { var b = this.board(), t = b && b.turn, me = this.p.view().me; return !!(t && t.votes[me] && !this.votes[t.key]); };
  // The speaker's own manner (an index into the manners), or -1: for everyone else, and before the deal is done.
  A.manner = function () {
    var v = this.p.view(), b = v.board, t = b && b.turn, secret;
    if (!t || t.sp !== v.me || !t.pub || !t.commit) return -1;
    secret = this.commits[t.commit];
    return secret ? G.card(t, secret.nonce) : -1;
  };
  A.go = function () { var t = this.turn('ready'); if (t && t.sp === this.p.view().me) this.p.send({ t: 'go', key: t.key }); };
  // "Done" for the speaker, and for the winner after an encore. Not in the first moment: see G.HOLD.
  A.canSay = function () {
    var v = this.p.view(), b = v.board, t = this.turn('speak'), e = b && b.best;
    if (t) return t.sp === v.me && this.p.msLeft() <= G.MS.speak - G.HOLD;
    return !!(e && b.phase === 'encore' && e.on && e.win.indexOf(v.me) >= 0 && e.said.indexOf(v.me) < 0 && this.p.msLeft() <= G.MS.encore - G.HOLD);
  };
  A.said = function () {
    var b = this.board();
    if (!this.canSay()) return false;
    this.p.send(b.phase === 'speak' ? { t: 'said', key: b.turn.key } : { t: 'bsaid', key: b.best.key });
    return true;
  };
  A.turn = function (phase) { var b = this.board(), t = b && b.turn; return t && !t.done && b.phase === phase ? t : null; };

  A.listenerStep = function (b, t) {
    var me = this.p.view().me, r, mv;
    // my random value for this deal, bound to the commitment I saw
    if (b.phase === 'deal' && t.commit && !this.opened[t.commit] && !t.seeds[me] && !(this.seeded[t.key] && this.seeded[t.key].c === t.commit)) {
      r = U.randId(16);
      this.seeded[t.key] = { c: t.commit, r: r, at: this.awake.at, by: 0, stood: false };
      this.ask({ t: 'seed', key: t.key, c: t.commit, r: r });
    }
    mv = this.votes[t.key];
    if (b.phase === 'open' && mv && !t.open[me] && t.votes[me] === mv.c && this.once('op' + t.key)) this.ask({ t: 'open', key: t.key, m: mv.m, s: mv.s });
  };
  // The time left to pick, as the screen shows it.
  A.voteLeft = function () { return Math.max(0, this.p.msLeft() - G.GRACE); };
  // Can I vote now? '' when yes, else why not: 'phase' | 'speaker' | 'watch' | 'voted' | 'time'.
  A.cannotVote = function () {
    var v = this.p.view(), b = v.board, t = b && b.turn;
    if (!t || t.done || b.phase !== 'vote') return 'phase';
    if (t.sp === v.me) return 'speaker';
    if (t.ls.indexOf(v.me) < 0 || !v.seated) return 'watch';
    if (this.votes[t.key] || t.votes[v.me]) return 'voted';
    if (this.voteLeft() <= 0) return 'time';
    return '';
  };
  // Commit to one manner. The first tap is final. Returns false when it cannot be sent.
  A.vote = function (m) {
    var b = this.board(), t = b && b.turn, a;
    if (this.cannotVote() || t.live.indexOf(m) < 0) return false;
    a = S.commitValue(G.voteValue(t.key, this.p.view().me, m));
    this.votes[t.key] = { m: m, s: a.salt, c: a.c };
    this.ask({ t: 'vote', key: t.key, c: a.c });
    return true;
  };
  // What I picked this turn (an index into the manners), or -1.
  A.myVote = function () { var b = this.board(), t = b && b.turn, mv = t && this.votes[t.key]; return mv ? mv.m : -1; };

  // ---- who said it best? ----
  A.bestStep = function (b, e, me) {
    var mv = this.bvotes[e.key], j;
    if (b.phase === 'bopen' && mv && !e.open[me] && e.votes[me] === mv.c && this.once('bo' + e.key)) this.ask({ t: 'bopen', key: e.key, w: mv.w, s: mv.s });
    if (!e.done || !this.once('bchk' + e.key + '|' + this.past.sk)) return;
    j = G.judgeBest(e);
    this.seen[e.key] = j.entry;
    if (JSON.stringify([j.win, j.n, j.of]) !== JSON.stringify([e.win, e.n, e.of])) this.flag('check');
    if (mv ? e.open[me] && e.open[me].w !== mv.w : this.heard === b.turn.key && (e.votes[me] || e.open[me])) this.flag('vote');
  };
  // Can I vote for the best performance? '' when yes, else 'phase' | 'watch' | 'voted' | 'time'.
  A.cannotBest = function () {
    var v = this.p.view(), b = v.board, e = b && b.best;
    if (!e || b.phase !== 'best') return 'phase';
    if (e.ls.indexOf(v.me) < 0 || !v.seated) return 'watch';
    if (this.bvotes[e.key] || e.votes[v.me]) return 'voted';
    if (this.voteLeft() <= 0) return 'time';
    return '';
  };
  // Vote for one speaker. Never for myself. Returns false when it cannot be sent.
  A.voteBest = function (id) {
    var b = this.board(), e = b && b.best, a;
    if (this.cannotBest() || id === this.p.view().me || !e.cards.some(function (c) { return c[0] === id; })) return false;
    a = S.commitValue(G.bestValue(e.key, this.p.view().me, id));
    this.bvotes[e.key] = { w: id, s: a.salt, c: a.c };
    this.ask({ t: 'bvote', key: e.key, c: a.c });
    return true;
  };
  A.myBest = function () { var b = this.board(), e = b && b.best, mv = e && this.bvotes[e.key]; return mv ? mv.w : ''; };

  // Every copy works a finished turn out again and compares.
  A.check = function (b, t, me) {
    var j = G.judge(t), mv = this.votes[t.key], sd = this.seeded[t.key], bad = '';
    if (t.end === 'ok') {
      if (!j.ok || j.m !== t.m || JSON.stringify(j.right) !== JSON.stringify(t.right)) bad = 'check';
      // (one that was only late, because this player stood up, slept, or sent it in the last moments, is no reason to warn)
      if (sd && (t.commit !== sd.c || (t.seeds[me] ? t.seeds[me] !== sd.r : !sd.stood && sd.by - sd.at > 3000 && !(this.sleptAt >= sd.at)))) bad = 'seed';
      if (mv && t.open[me] && t.open[me].m !== mv.m) bad = 'vote';
      if (!mv && this.heard === t.key && (t.votes[me] || t.open[me])) bad = 'vote';
      this.seen[t.key] = j.ok ? j.entry : null;
    } else {
      this.seen[t.key] = null;
      if (j.ok) bad = 'check';                               // the card was opened and holds, and yet nobody scores?
    }
    if (bad) this.flag(bad);
  };

  // For tests: this copy's own secrets only.
  A.mine = function () {
    var v = this.p.view(), b = v.board, t = b && b.turn, out = {}, m, mv;
    if (!t || t.done) return null;
    if (t.sp === v.me && !t.rv) {
      m = this.manner();
      if (m >= 0) { out.manner = G.manners[m].t; out.idx = m; out.pos = t.live.indexOf(m); out.live = t.live.map(function (i) { return G.manners[i].t; }); }
    }
    mv = this.votes[t.key];
    if (mv && !t.open[v.me] && b.phase === 'vote') out.vote = { text: G.manners[mv.m].t, idx: mv.m, pos: t.live.indexOf(mv.m) };
    return out.manner || out.vote ? out : null;
  };
  G.Keeper = Keeper;
})(typeof window !== 'undefined' ? window : globalThis);
