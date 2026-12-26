// Drawphone: what each copy does with secrets in Draw & guess. No page code here, so the same steps run in
// tests. One Keeper per copy; call step() whenever the table changed and a few times a second.
//
//   every player   keeps a commitment ready for their next turn as the drawer; adds randomness to each deal;
//                  sends guesses boxed to the drawer; checks every reveal; objects if a right guess was refused
//   the drawer     works out the words on offer (nobody else can), picks one, judges the guesses, opens
//                  letters as hints, and opens the commitment when the turn ends
(function (root) {
  'use strict';
  var DP = root.DP, GG = DP.GG, Party = root.Party, S = Party.secrets, U = Party.util;
  var ASLEEP = 4000;  // ms between two steps: this copy was not running
  var LIVE = 'ink';   // the collection for fast rows: ink and boxed guesses

  function Keeper(party, o) {
    o = o || {};
    var top = 0;      // a clock that is never set back
    this.now = function () { top = Math.max(top, party.clk ? party.clk() : Date.now()); return top; };
    this.p = party; this.rand = o.rand || Math.random; this.lang = o.lang || function () { return 'en'; };
    this.commits = {}; this.sent = null; this.seeded = {}; this.key = null;
    this.cand = null; this.choice = null; this.page = 0; this.repick = false;
    this.judged = {}; this.guesses = []; this.gn = 0; this.hints = 0; this.done = {}; this.epoch = null;
    this.warn = null; this.book = {}; this.scoreFault = '';
    this.kept = {}; this.sealFault = null; this.seedOf = {}; this.votes = null; this.objections = {};
    this.looked = 0; this.wokeAt = -1e9; this.revAt = 0; this.quiet = 0; this.endAt = -1e9; this.objected = {}; this.called = {}; this.waits = {};
    this.met = {}; this.presence = {}; this.table = {}; this.opened = {}; this.guessed = {}; this.listed = {}; this.pace = {};
  }
  var A = Keeper.prototype;
  A.board = function () { return this.p.view().board; };
  A.deck = function () { var b = this.board(); return b ? GG.deck(b.cfg) : null; };
  A.isDrawer = function () { var v = this.p.view(), b = v.board; return !!(b && b.turn && b.turn.drawer === v.me && b.cfg.game === 'guess'); };
  A.langKey = function (deck) { var l = GG.langs(deck), mine = this.lang(); return l.indexOf(mine) >= 0 ? mine : l[0]; };

  A.step = function () {
    var v = this.p.view(), b = v.board, me = v.me, t, self = this;
    if (!b || !me) return;
    // A copy that starts in the middle of a game it is already dealt into is a restarted device: the others
    // give its new key no secrets until the next game, so it gives up its turns to draw in this one.
    if (this.first === undefined) { this.first = b.gid; this.firstNo = b.phase === 'lobby' ? 0 : b.no | 0; this.cameLate = b.phase === 'slides' || b.phase === 'over'; if (b.phase !== 'lobby' && b.phase !== 'over' && (b.players || []).indexOf(me) >= 0) this.restartedIn = b.gid; }
    if (this.gid !== b.gid) { this.gid = b.gid; this.table = {}; this.gameMs = GG.TIMES.indexOf(b.cfg.ms) >= 0 ? b.cfg.ms : GG.TIMES[GG.TIMES.length - 1]; if (this.p.trust) this.p.trust(); }      // a new game: every key is taken as it is
    if (b.phase !== 'lobby') (b.players || []).forEach(function (id) { self.table[id] = 1; });
    this.stillIn();
    this.look(v, b);
    this.audit(v, b);
    if (b.cfg.game !== 'guess') return;
    t = b.turn;
    // a new turn: forget the last one
    if ((t ? t.key : null) !== this.key) {
      this.key = t ? t.key : null; this.cand = null; this.choice = null; this.page = 0; this.repick = false;
      this.judged = {}; this.guesses = []; this.hints = 0; this.warn = null;
      this.epoch = t ? this.p.keyEpoch(t.drawer) : null;
      if (this.guessRow) { this.p.del(LIVE, 'g:' + me); this.guessRow = false; }
    }
    var drawing = t && t.drawer === me && (b.phase === 'deal' || b.phase === 'pick' || b.phase === 'draw');
    // 1. a commitment for my next turn (and for this one, if the turn opened before I had one)
    if (v.seated && !(drawing && t.commit)) {
      var onBoard = drawing ? t.commit : b.commits[me];
      if (!onBoard || !this.commits[onBoard]) {
        if (!this.sent || this.sent.rev + 12 < v.rev || this.sent.term !== v.term || (this.sent.ticks = (this.sent.ticks | 0) + 1) > 20) {
          var c = S.commit();
          this.commits[c.c] = { salt: c.salt, nonce: c.nonce };
          this.sent = { rev: v.rev, term: v.term };
          this.p.send({ t: 'commit', c: c.c });
        }
      } else this.sent = null;
    }
    if (!t) return;
    var dealt = b.players.indexOf(me) >= 0;
    // 2. my randomness for this deal, bound to the commitment I saw
    if (b.phase === 'deal' && t.commit && dealt && t.drawer !== me && !t.seeds[me] && !this.seeded[t.key + t.commit]) {
      this.seeded[t.key + t.commit] = 1;
      this.seedOf = { id: me, c: t.commit, r: U.randId(16) };
      this.p.send({ t: 'seed', key: t.key, c: t.commit, r: this.seedOf.r });
    }
    if (t.drawer === me) this.drawerStep(v, b, t);
    else if (dealt) this.guesserStep(v, b, t);
    // 3. everyone checks the reveal for themselves
    if (b.phase === 'reveal' && t.ok && t.rv && !this.done['chk' + t.key]) {
      this.done['chk' + t.key] = 1;
      var r = GG.checkReveal(this.before(b), t.rv);
      if (!r.ok || (!r.unchecked && r.i !== t.word)) this.warn = 'check';
    }
  };
  // What this copy knows besides the board: how long it saw nothing new, who is here, and what the players themselves sent.
  A.look = function (v, b) {
    var self = this, now = this.now(), t = b.turn, me = v.me, seen = {}, r;
    if (now - this.looked > ASLEEP) this.wokeAt = now;
    this.looked = now;
    if (this.sawTerm !== v.term || this.sawRev !== v.rev) { this.sawTerm = v.term; this.sawRev = v.rev; this.quiet = now - this.revAt; this.revAt = now; this.fresh = true; } else { this.quiet = 0; this.fresh = false; }
    v.players.forEach(function (p) { seen[p.id] = p.here ? 'here' : 'away'; self.met[p.id] = 1; });
    (v.watchers || []).forEach(function (p) { self.met[p.id] = 1; });
    Object.keys(this.presence).concat(Object.keys(seen)).forEach(function (id) {
      r = self.presence[id] || (self.presence[id] = { is: '', at: now });
      if (r.is !== (seen[id] || 'gone')) { r.is = seen[id] || 'gone'; r.at = now; }
    });
    v.players.forEach(function (p) {
      (self.p.recent ? self.p.recent(p.id) : []).forEach(function (e) {
        if (e && e.t === 'end') self.endAt = now;
        if (e && e.t === 'writing') self.called[e.key + '/' + p.id] = 1;
        if (e && e.t === 'protest' && e.ghost && p.id !== me) self.objected[e.key + '/' + p.id] = 1;
      });
    });
    if (t) {
      if (t.hits.some(function (h) { return h.id === me; })) this.listed[t.key] = 1;
      if (this.guesses.length && this.key === t.key) this.guessed[t.key] = 1;
    }
    this.knows = {
      quiet: now - this.wokeAt < 10000 ? 1e9 : this.quiet, same: this.kept.holder === undefined || this.kept.holder === v.scorekeeper, asleep: now - this.wokeAt < 10000, ended: now - this.endAt < 30000,
      here: v.players.filter(function (p) { return p.here; }).map(function (p) { return p.id; }),
      unsure: Object.keys(this.presence).filter(function (id) { return now - self.wokeAt < 10000 || self.presence[id].is !== 'here' || now - self.presence[id].at < 20000; }),
      // said by the players themselves, in their own signed rows, and more than half of those surely here
      wrote: function (key, ids, drawer) {
        if (now - self.wokeAt < 10000 || self.first === b.gid && t && t.no <= self.firstNo) return true;
        var uniq = ids.filter(function (id, i) { return ids.indexOf(id) === i && id !== drawer; });
        var sure = self.knows.here.filter(function (id) { return id !== drawer && self.knows.unsure.indexOf(id) < 0 && (b.players || []).indexOf(id) >= 0; });
        if (uniq.length < GG.writingNeeds(sure.length) && uniq.length < sure.length) return false;
        return uniq.every(function (id) { return self.called[key + '/' + id]; }) ? true : self.late('wr' + key, 6000) ? false : 'wait';
      },
      objected: function (key, id) {
        if (id === me) return !!self.objected[key + '/' + me] || (self.first === b.gid && t && t.no <= self.firstNo);
        return self.objected[key + '/' + id] || now - self.wokeAt < 10000 ? true : self.late('obj' + key + '/' + id, 6000) ? false : 'wait';
      }
    };
  };
  // Has this been so for longer than `ms`? Rows of two people do not arrive in a fixed order, so some things get a little time.
  A.late = function (what, ms) { if (this.waits[what] == null) this.waits[what] = this.now(); return this.now() - this.waits[what] > ms; };
  // Has this copy ever seen that person, or a key of theirs?
  A.knowsOf = function (id) { return !!this.met[id] || (this.p.hasKey && this.p.hasKey(id)); };
  // The scorekeeper writes the board, so nothing settled is taken on trust. What this copy finds stays up until the next game.
  A.audit = function (v, b) {
    var self = this, me = v.me, t = b.turn, why, id;
    var fresh = this.auditGid !== b.gid, idle = b.phase === 'lobby', same = this.kept.holder === v.scorekeeper;
    if (fresh || (idle && !this.wasIdle)) { if (this.auditGid !== undefined) this.votes = null; this.auditGid = b.gid; this.sealFault = null; this.scoreFault = ''; this.objections = {}; this.ghosts = null; this.crowd = null; }
    this.wasIdle = idle;
    // everyone adds up the points for themselves, in every phase (also at the table after a game); a fault stays up
    if (this.fresh || this.book.wait) this.scoreFault = GG.scoreFault(b, this.book, this.knows) || this.scoreFault;
    why = GG.sealFault(b, this.kept, v.scorekeeper, this.seedOf, this.knows) || this.ownFault(v, b);
    // the drawer: a right guess on the board that this copy never called right
    if (!why && t && t.drawer === me && t.key === this.key && this.choice && t.hits.some(function (h) { return self.judged[h.id] !== 'hit'; })) why = 'hits';
    // my own favourite: what stands there is one I gave, and it does not vanish
    if (b.phase === 'slides' || b.phase === 'over') {
      id = (b.favs || {})[me];
      if (!this.votes) this.votes = { gave: id == null ? [] : [id], on: null };
      if (this.cameLate && this.first === b.gid) { /* a heart I gave before my page was loaded again may still arrive */ }
      else if ((id != null && this.votes.gave.indexOf(id) < 0) || (id == null && this.votes.on != null && same)) why = why || 'vote';
      this.votes.on = id == null ? null : id;
    }
    // objections are read from the player who makes them, so a scorekeeper cannot leave one out
    if (t && (b.phase === 'draw' || b.phase === 'reveal')) {
      (b.players || []).forEach(function (pid) {
        if (pid === t.drawer || !self.p.recent) return;
        self.p.recent(pid).forEach(function (e) {
          if (!e || e.t !== 'protest' || e.key !== t.key) return;
          if (!e.ghost) { self.objections[t.key] = self.objections[t.key] || {}; self.objections[t.key][pid] = 1; }
          // listed as right without a guess: that hit must go. Four seconds of the reveal are time enough. (A copy that just came does not know the clock well yet.)
          else if (!self.ghosts && !(self.first === b.gid && t.no <= self.firstNo) && t.hits.some(function (h) { return h.id === pid; }) && (b.phase === 'draw' || v.msLeft > 4000)) self.ghosts = { key: t.key, no: t.no, id: pid, holder: v.scorekeeper };
        });
      });
    }
    if (this.ghosts && t && t.key === this.ghosts.key && t.struck.indexOf(this.ghosts.id) >= 0) this.ghosts = null;
    if (this.ghosts && (!t || t.key !== this.ghosts.key)) {
      id = this.ghosts; this.ghosts = null;
      if (id.holder === v.scorekeeper && (b.gallery || []).some(function (g) { return g.no === id.no && g.hits.indexOf(id.id) >= 0; })) why = why || 'hits';
    }
    if (why && !this.sealFault) this.sealFault = { why: why, by: v.scorekeeper };
  };
  // What only this device can know: what it sent, guessed and opened itself. And who is at the table at all.
  A.ownFault = function (v, b) {
    var self = this, me = v.me, t = b.turn, why = '', from = this.first === b.gid ? this.firstNo : 0;      // turns before this copy came are not its business
    if (b.cfg.game !== 'guess' || b.phase === 'lobby') return '';
    // randomness in my name that I did not send
    if (t && t.pub && t.seeds[me] && t.no > from && !this.seeded[t.key + t.commit]) why = 'seed';
    // a turn of mine that I never opened, or a right guess of mine in a turn I never guessed in
    (b.gallery || []).forEach(function (g) {
      if (g.no <= from) return;
      var key = b.gid + '.' + g.no;
      if ((g.drawer === me && !self.opened[key]) || (g.hits.indexOf(me) >= 0 && !self.guessed[key] && !self.listed[key])) why = why || 'turn';
    });
    // a turn that ran out of time before its time
    if (t && t.drawer === me && t.end === 'time' && this.choseAt && this.choseKey === t.key && !this.rang) {
      this.rang = true;
      if (this.now() - this.choseAt < this.choseMs - 1500 && !(t.last && this.oneMaybe && this.now() - this.oneMaybe >= GG.LAST_MS - 4000)) why = why || 'order';
    }
    // names nobody has ever seen; hearts from nobody, or from someone for their own drawing
    if (!this.crowd || this.knows.asleep) { this.crowd = this.crowd || {}; (b.players || []).forEach(function (id) { self.crowd[id] = 1; }); }      // (they may have left before I came, or while I slept)
    (b.players || []).concat(Object.keys(b.favs || {})).forEach(function (id) {
      if (!self.crowd[id] && !self.knowsOf(id) && self.late('who' + id, 15000)) why = why || 'players';
    });
    if (b.phase === 'slides' || b.phase === 'over') Object.keys(b.favs || {}).forEach(function (id) {
      if (!(b.gallery || []).some(function (g) { return g.no === b.favs[id] && g.drawer !== id; })) why = why || 'vote';
    });
    return why;
  };
  // A heart for one of the drawings.
  A.fav = function (no) { if (!this.votes) this.votes = { gave: [], on: null };
    this.votes.gave.push(no); this.p.send({ t: 'fav', no: no }); };
  // Who says that a right guess of theirs was refused in this turn.
  A.refused = function (t) {
    var out = t.feed.filter(function (f) { return f.k === 'protest'; }).map(function (f) { return f.id; });
    Object.keys(this.objections[t.key] || {}).forEach(function (id) { if (out.indexOf(id) < 0) out.push(id); });
    return out;
  };
  // The board as it was when the word was drawn (the revealed word is not yet among the used ones).
  A.before = function (b) {
    var c = U.clone(b), deck = GG.deck(b.cfg), t = b.turn;
    if (t.ok && t.word >= 0 && c.used[c.used.length - 1] === t.word) {
      c.used.pop();
      if (deck && deck.group(t.word) && c.usedGroups[c.usedGroups.length - 1] === deck.group(t.word)) c.usedGroups.pop();
    }
    return c;
  };

  A.drawerStep = function (v, b, t) {
    var secret = this.commits[t.commit], deck = GG.deck(b.cfg), self = this, me = v.me;
    if (((t.commit && !secret && b.phase !== 'deal') || this.restartedIn === b.gid) && !t.done && !this.done['ff' + t.key]) {
      // this copy does not hold the secret for this turn (the device restarted): give the turn up
      this.done['ff' + t.key] = 1; this.p.send({ t: 'forfeit', key: t.key });
      return;
    }
    if (!secret || !deck) return;
    if ((b.phase === 'pick' || b.phase === 'draw') && !this.cand && t.pub) this.cand = GG.candidates(deck, secret.nonce, t.pub, b.used, b.usedGroups);
    if (b.phase === 'pick' && !this.choice && b.hold == null && v.msLeft > 0 && v.msLeft < 2500) this.choose(this.page * 3);
    if (b.phase === 'draw' && this.choice && !this.repick && !this.opened[t.key]) {      // (once the word is open, no guess counts)
      var group = GG.group(deck, t.shapes, b.used);
      b.players.forEach(function (id) {
        if (id === me || t.hits.some(function (h) { return h.id === id; })) return;
        if (self.judged[id] === 'hit') { if (t.struck.indexOf(id) < 0 || self.again[id]) return; self.again[id] = 1; self.judged[id] = self.hitN[id]; }      // they said it was not theirs: they may guess again
        var row = self.p.get(LIVE, 'g:' + id);
        if (!row || row.key !== t.key || row.w !== t.rewords || !row.list) return;
        row.list.forEach(function (g) {
          if (!g || !(g.n > (self.judged[id] | 0)) || self.judged[id] === 'hit') return;
          // nobody types faster than this: a machine that tries word after word has to wait its turn
          if ((self.pace[id] | 0) >= GG.PACE[0] + Math.floor((self.now() - self.choseAt) / GG.PACE[1])) return;
          self.pace[id] = (self.pace[id] | 0) + 1;
          var open = self.p.open(id, g.b), text = open && typeof open.g === 'string' && open.by === id && open.k === t.key + '.' + t.rewords ? open.g.slice(0, 40) : null;      // (made by this player for this word: a copied box counts for nobody)
          self.judged[id] = g.n;
          if (text === null) return;
          var r = GG.verdict(deck, group, self.choice.i, text), e = { t: 'v', key: t.key, to: id, n: g.n, r: r };
          if (r === 'no') e.text = text;
          if (r === 'hit') { self.judged[id] = 'hit'; self.hitN[id] = g.n; }
          self.p.send(e);
        });
      });
      // how long, by my own judging, only one player has been left who does not have it (once sure who is here, once in doubt)
      var rest = this.unhit(t), some = Object.keys(this.table).some(function (id) { return self.judged[id] === 'hit'; });
      var near = function (sure) { return some && rest.filter(function (id) { var p = v.players.filter(function (x) { return x.id === id; })[0]; return p && p.here && (!sure || self.knows.unsure.indexOf(id) < 0); }).length <= 1; };
      if (!this.oneAt && near(false)) this.oneAt = this.now();
      if (!this.oneMaybe && near(true)) this.oneMaybe = this.now();
      // hints: one letter at half time, one more at three quarters
      // (by my own clock: the shared one could be turned forward to open them early)
      var part = function (from, all) { var f = (self.now() - from) / all; return f > 0.75 ? 2 : f > 0.5 ? 1 : 0; };
      var want = Math.max(part(this.choseAt, this.choseMs), t.last && this.oneAt ? part(this.oneAt, GG.LAST_MS) : 0);
      if (want > this.hints && v.msLeft > 0 && b.hold == null) {
        for (var plan = GG.hintPlan(deck, this.choice.i, t.shapes, b.used), open; this.hints < want; this.hints++) if (plan[this.hints]) {
          open = {}; open[Object.keys(t.shapes)[0]] = plan[this.hints]; this.p.send({ t: 'hint', key: t.key, open: open });
        }
      }
    }
    if (b.phase === 'reveal' && !t.done && this.choice && !this.done['rv' + t.key] && this.mayOpen(v, b, t)) {
      this.done['rv' + t.key] = 1; this.opened[t.key] = 1;
      var rv = { t: 'reveal', key: t.key, salt: secret.salt, nonce: secret.nonce, k: this.choice.k };
      if (this.inkCount) rv.n = this.inkCount();      // 0: nothing was drawn, so there is no picture to show later
      this.p.send(rv);
    }
  };
  // Is the turn really over? The scorekeeper says so, but a word opened too early is a word it could use. My own clock has run
  // out, or everyone here has it by my own judging, or only one player has been left for the short last clock. Otherwise the
  // word stays closed, whatever the shared clock shows, and the turn ends without points.
  // What it goes by is its own: who was dealt in at any time in this game (never fewer), who is here, whom it judged right, who
  // objected in their own signed row, and the time to draw as it was when the game began.
  A.unhit = function (t) {
    var self = this, me = this.p.view().me;
    return Object.keys(this.table).filter(function (id) { return id !== me && self.judged[id] !== 'hit' && !(t.struck.indexOf(id) >= 0 && self.objected[t.key + '/' + id]); });
  };
  A.mayOpen = function (v, b, t) {
    var self = this;
    if (this.now() - this.choseAt >= this.choseMs - 1500) return true;
    if (t.last && this.oneAt && this.now() - this.oneAt >= GG.LAST_MS - 1500) return true;
    if (t.end === 'all' && this.unhit(t).every(function (id) { var p = v.players.filter(function (x) { return x.id === id; })[0]; return !p || !p.here; })) return true;
    return false;
  };
  // The drawer: the three words on offer now: [{ k, text }]. Empty until the deal is done.
  A.offers = function () {
    var deck = this.deck(), self = this;
    if (!this.cand || !deck) return [];
    return this.cand.slice(this.page * 3, this.page * 3 + 3).map(function (i, j) { return { k: self.page * 3 + j, text: deck.text(i, self.langKey(deck)) }; });
  };
  A.canSwap = function () {
    var b = this.board(), t = b && b.turn;
    return !!(t && this.isDrawer() && this.page === 0 && this.cand && this.cand.length > 3 && ((b.phase === 'pick') || (b.phase === 'draw' && t.rewords < 1 && !t.hits.length)));
  };
  // "Other words": the second three. Once a turn; while drawing it starts the clock again.
  A.swap = function () {
    if (!this.canSwap()) return false;
    this.page = 1;
    if (this.board().phase === 'draw') this.repick = true;
    return true;
  };
  A.picking = function () { var b = this.board(); return !!(b && this.isDrawer() && this.cand && (b.phase === 'pick' ? !this.choice : (b.phase === 'draw' && this.repick))); };
  A.choose = function (k) {
    var b = this.board(), t = b && b.turn, deck = this.deck();
    if (!t || !this.isDrawer() || !this.cand || !deck || this.cand[k] == null) return false;
    if (!(b.phase === 'pick' && !this.choice) && !(b.phase === 'draw' && this.repick)) return false;
    this.choice = { k: k, i: this.cand[k] }; this.repick = false; this.hints = 0; this.judged = {};
    this.pace = {}; this.again = {}; this.hitN = {}; this.choseAt = this.now(); this.choseMs = this.gameMs; this.choseKey = t.key; this.rang = false; this.oneAt = 0; this.oneMaybe = 0;
    this.p.send({ t: 'chose', key: t.key, shapes: GG.shapes(deck, this.choice.i, GG.roomLang(deck, b.cfg), b.used), lock: GG.lock(this.commits[t.commit].nonce, k) });
    return true;
  };
  // The drawer's own word, in their language (null for everyone else).
  A.word = function () {
    var deck = this.deck();
    return this.isDrawer() && this.choice && deck ? deck.text(this.choice.i, this.langKey(deck)) : null;
  };

  A.guesserStep = function (v, b, t) {
    var self = this, me = v.me;
    // listed as having guessed it without a guess of mine that the drawer answered: the hit was invented
    // (a copy that came in the middle of this turn does not know what it guessed before)
    if ((b.phase === 'draw' || b.phase === 'reveal') && !(this.first === b.gid && t.no <= this.firstNo) && !this.done['gh' + t.key + '.' + t.struck.length] && t.hits.some(function (h) { return h.id === me; }) &&
        !this.guesses.some(function (g) { return g.w === t.rewords; })) {
      this.done['gh' + t.key + '.' + t.struck.length] = 1; this.warn = 'ghost'; this.objected[t.key + '/' + me] = 1;
      this.p.send({ t: 'protest', key: t.key, ghost: true });
    }
    // the drawer's answers to my guesses, read as soon as they are written
    if (this.guesses.length && (b.phase === 'draw' || b.phase === 'reveal')) {
      this.p.recent(t.drawer).forEach(function (e) {
        if (!e || e.t !== 'v' || e.to !== me || e.key !== t.key) return;
        self.guesses.forEach(function (g) { if (g.n === e.n && !g.r && (e.r === 'hit' || e.r === 'close' || e.r === 'many' || e.r === 'again' || e.r === 'no')) g.r = e.r; });
      });
    }
    // after the reveal: was a right guess of mine refused?
    if (b.phase === 'reveal' && t.ok && !t.wrote && !this.done['pr' + t.key]) {
      this.done['pr' + t.key] = 1;
      var deck = GG.deck(b.cfg);
      if (deck && t.word >= 0 && !t.hits.some(function (h) { return h.id === me; })) {
        var group = GG.group(deck, t.shapes, this.before(b).used);
        if (this.guesses.some(function (g) { return g.w === t.rewords && g.r && GG.verdict(deck, group, t.word, g.text) === 'hit'; })) { this.warn = 'denied'; this.p.send({ t: 'protest', key: t.key }); }
      }
    }
  };
  A.gotIt = function () {
    var v = this.p.view(), t = v.board && v.board.turn;
    return !!(t && (t.hits.some(function (h) { return h.id === v.me; }) || this.guesses.some(function (g) { return g.r === 'hit'; })));
  };
  // Is this person in the game, as far as the screen goes? The room can lose a seat for a few seconds: the guess box and
  // the pad stay that long. (Not after "Watch instead".)
  A.stillIn = function () {
    var v = this.p.view(), now = this.now();
    if (v.seated) { this.satAt = now; return true; }
    return this.satAt != null && now - this.satAt < GG.GRACE_MS && !(this.p.table || this.p).resigned;
  };
  // "That's writing!": { can, mine, n, need } for this turn, or null when there is nothing to say it about.
  A.writing = function () {
    var v = this.p.view(), b = v.board, t = b && b.turn, me = v.me, ids;
    if (!t || (b.phase !== 'draw' && b.phase !== 'reveal') || (t.done && !t.ok) || t.wrote || b.players.indexOf(me) < 0 || t.drawer === me || !v.seated) return null;
    ids = v.players.filter(function (p) { return p.here && p.id !== t.drawer && b.players.indexOf(p.id) >= 0; }).map(function (p) { return p.id; });
    return { mine: (t.writ || []).indexOf(me) >= 0 || this.wroteKey === t.key + '.' + (t.rewords | 0), n: (t.writ || []).length, need: GG.writingNeeds(ids.length) };
  };
  A.callWriting = function () {
    var w = this.writing(), t = this.board() && this.board().turn;
    if (!w || w.mine) return false;
    this.wroteKey = t.key + '.' + (t.rewords | 0); this.p.send({ t: 'writing', key: t.key, w: t.rewords | 0 });
    return true;
  };
  // How many guesses of mine still wait for an answer.
  A.waiting = function () { var t = this.board() && this.board().turn; return t ? this.guesses.filter(function (g) { return !g.r && g.w === t.rewords; }).length : 0; };
  // What I guessed and got right in this turn.
  A.answer = function () { var g = this.guesses.filter(function (x) { return x.r === 'hit'; })[0]; return g ? g.text : ''; };
  // A reaction while the others still guess: a signed row of mine with the number of a picture, at most one a second.
  A.canReact = function () { var b = this.board(); return !!(b && b.phase === 'draw' && !this.isDrawer() && this.gotIt() && this.stillIn()); };
  A.react = function (e) {
    var v = this.p.view(), now = this.now();
    if (!this.canReact() || !GG.PICTURES[e] || (this.reactAt != null && now - this.reactAt < 1000)) return false;
    this.reactAt = now; this.reactN = (this.reactN | 0) + 1;
    this.p.put(LIVE, 'react:' + v.me, { k: v.board.turn.key, n: this.reactN, e: e });
    return true;
  };
  // The reactions that came since the last look: [{ id, e }], only from players who have it, at most one a second each.
  A.reactions = function () {
    var b = this.board(), t = b && b.turn, self = this, out = [], now = this.now(), seen = this.reacted = this.reacted || {};
    if (!t || b.phase !== 'draw') return out;
    t.hits.forEach(function (h) {
      var row = self.p.get(LIVE, 'react:' + h.id), e = GG.reaction(row, t.key), s = seen[h.id];
      if (e < 0 || (s && s.k === row.k && row.n <= s.n)) return;
      if (s && now - s.at < 800) return;
      seen[h.id] = { k: row.k, n: row.n, at: now }; out.push({ id: h.id, e: e });
    });
    return out;
  };
  // Can I guess now? '' when yes, else why not: 'drawer' | 'watch' | 'got' | 'phase' | 'key'.
  A.cannotGuess = function () {
    var v = this.p.view(), b = v.board, t = b && b.turn;
    if (!t || b.phase !== 'draw') return 'phase';
    if (t.drawer === v.me) return 'drawer';
    if (b.players.indexOf(v.me) < 0 || !this.stillIn()) return 'watch';
    if (this.gotIt()) return 'got';
    if (!this.p.hasKey(t.drawer) || this.p.keyEpoch(t.drawer) !== this.epoch || (this.p.trusted && !this.p.trusted(t.drawer))) return 'key';
    return '';
  };
  // Send a guess, boxed for the drawer. Returns false when it cannot be sent.
  A.guess = function (text) {
    var v = this.p.view(), b = v.board, t = b && b.turn;
    text = String(text || '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '').slice(0, 40);
    if (!text || this.cannotGuess()) return false;
    this.guesses.push({ n: ++this.gn, text: text, r: null, w: t.rewords });
    if (this.guesses.length > 30) this.guesses.shift();
    var list = this.guesses.filter(function (g) { return !g.r && g.w === t.rewords; }).slice(-6), self = this, out = [];
    list.forEach(function (g) { var bx = self.p.seal(t.drawer, { g: g.text, by: v.me, k: t.key + '.' + t.rewords }, 256); if (bx) out.push({ n: g.n, b: bx }); });
    this.p.put(LIVE, 'g:' + v.me, { key: t.key, w: t.rewords, list: out }, { fast: true });
    this.guessRow = true;
    return true;
  };
  // For tests: this copy's own secrets only.
  A.mine = function () {
    if (!this.isDrawer()) return null;
    var deck = this.deck(), self = this, out = {};
    if (this.cand && deck) out.offers = this.offers().map(function (x) { return x.text; });
    if (this.choice && deck) { out.word = deck.text(this.choice.i, this.langKey(deck)); out.answers = deck.answers(this.choice.i).all; }
    void self;
    return out;
  };
  GG.Keeper = Keeper;
  GG.LIVE = LIVE;
})(typeof window !== 'undefined' ? window : globalThis);
