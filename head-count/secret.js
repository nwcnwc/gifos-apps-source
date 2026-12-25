// Head Count: what each copy does with its own two secrets (the answer and the guess). No page code here,
// so the same steps run in tests. One Keeper per copy; call step() whenever the table changed and a few
// times a second.
//
//   every player  commits to an answer, then to a guess (a commitment says nothing about the value);
//                 remembers every commitment on the board when the answering and the guessing close;
//                 remembers who was dealt into each round;
//                 opens both when the board asks; then checks the whole reveal and the points for itself
(function (root) {
  'use strict';
  var HC = root.HC, Party = root.Party, S = Party.secrets, U = Party.util;
  var ASLEEP = 5000;          // no step for this long: this copy was not running and may have missed a count
  var AWAKE = 10000;          // for this long after waking it may still act on a round that the others finished without it
  var BRIDGE = 6000;          // the room lost this person's seat for a moment: the buttons stay this long
  var MEET = 6000;            // a player on the board whom the room has not shown to this copy after this long is not at the table
  var LEFT = 20000;           // the scorekeeper may hear this much later that somebody left the table
  var RANK = ['scores', 'check', 'again', 'who', 'swap', 'mine'];     // of two warnings the later one in this list is shown

  function Keeper(party) {
    this.p = party;
    this.key = null;          // the round this copy's secrets belong to
    this.made = {};           // commitment -> { kind: 'a' | 'g', v, salt }: everything committed this round
    this.a = null; this.g = null;       // my latest choice (shown on my own screen only)
    this.lost = false;        // the board holds a commitment of mine that this copy cannot open (it restarted)
    this.warn = null;         // one of RANK: this copy's own count or memory disagrees with the board
    this.sat = {};            // player -> when the room last showed them at the table
    this.read = null;         // the round whose answers were opened and whose count this copy has not seen yet
    this.rounds = {};         // round key -> the commitments as they stood when each phase closed (see seals()); kept for the whole session
    this.sealed = {};         // the one of this round
    this.phase = '';          // the last phase this copy saw
    this.led = null;          // this copy's own tally of the scores
    this.at = 0; this.woke = 0;    // when it last ran; when it woke, while a count may have passed unseen
  }
  var A = Keeper.prototype;
  A.board = function () { return this.p.view().board; };
  // Am I in this round? The room can lose a seat for some seconds without the person's doing. For the screen they stay in:
  // the buttons stay, and what they tap is sent when the seat is back. (Not after "Watch instead".)
  A.dealt = function () {
    var v = this.p.view(), b = v.board, T = this.p.table || this.p, now = T.clk();
    if (inRound(v)) { this.dealtAt = now; this.dealtKey = b.key; return true; }
    return !!(b && b.key && this.dealtKey === b.key && now - this.dealtAt < BRIDGE && !T.resigned);
  };
  function inRound(v) { var b = v.board; return !!(b && v.seated && (b.players || []).indexOf(v.me) >= 0); }
  // What the board keeps for me while my seat is lost.
  function kept(v) { var b = v.board, k = b && !inRound(v) && b.back && b.back[v.me]; return k && k.p === b.phase ? k : null; }
  // How many players there are in this round, and how many of them answered: the same while my seat is lost.
  A.size = function () { var v = this.p.view(), b = v.board; return ((b && b.players) || []).length + (b && !inRound(v) && this.dealt() ? 1 : 0); };
  A.answered = function () { var v = this.p.view(), k = kept(v); return HC.answered(v.board) + (k && k.a && this.dealt() ? 1 : 0); };
  A.say = function (w) { if (w && RANK.indexOf(w) > RANK.indexOf(this.warn)) this.warn = w; };

  A.step = function () {
    var v = this.p.view(), b = v.board, me = v.me;
    if (!b || !me) return;
    var now = (this.p.table || this.p).clk();
    if (this.at && now - this.at > ASLEEP) this.woke = now;
    this.at = now;
    for (var i = 0; i < v.players.length; i++) this.sat[v.players[i].id] = now;
    if (this.gid !== b.gid) {        // a new game: every key is taken as it is, and the count starts again
      // The old game must have ended on this copy too. Otherwise a scorekeeper could wipe a warning, or a score, by
      // calling the round a new game.
      var ended = !this.phase || this.phase === 'over' || this.phase === 'lobby' || this.woke;
      if (this.gid !== undefined) this.led = { gid: b.gid, scores: {}, done: null };
      this.gid = b.gid; this.read = null;
      if (ended) this.warn = null; else this.say('scores');
      if (this.p.trust) this.p.trust();
    }
    var before = this.phase;
    this.phase = b.phase;
    if (b.key !== this.key) { this.key = b.key; this.made = {}; this.a = null; this.g = null; this.lost = false; }
    var dealt = inRound(v), mineA = b.ans && b.ans[me], mineG = b.gs && b.gs[me];
    this.seals(b, me, dealt);
    this.guests(b, v, before);
    // (once the board has held a commitment of this copy's, anything else in its place is not a restart)
    this.lost = !!(dealt && ((mineA && !this.made[mineA] && !this.sealed.a) || (mineG && !this.made[mineG] && !this.sealed.g)));
    // open what the board holds from me, once
    if (b.phase === 'open' && dealt && !this.sealed.opened && !(b.open && b.open[me])) {
      var e = { t: 'open', k: b.key }, x;
      x = mineA && this.made[mineA]; if (x) { e.a = x.v; e.as = x.salt; }
      x = mineG && this.made[mineG]; if (x) { e.g = x.v; e.gs = x.salt; }
      if (mineA || mineG) { this.sealed.opened = true; this.sentOpen = e; this.p.send(e); }
    }
    this.audit(b, me, v.term);
  };

  // A commitment is worth nothing if it can be exchanged after the openings are on the board, and the scorekeeper
  // writes the board. So every copy remembers the commitments as they stood when a phase closed: the answers when the
  // guessing starts, both when the opening starts, always before it sends its own opening. After that nothing may be
  // added or exchanged, and nothing may go missing unless that player left the round. Nobody can open anything
  // before the players' copies have seen the board ask for it, so whoever changes a commitment after reading an
  // opening is seen by every copy that sent one.
  A.seals = function (b, me, dealt) {
    // By round key alone, never forgotten: a table, a round or a game that is given another name in between changes nothing.
    var s = this.sealed = this.rounds[b.key] || (this.rounds[b.key] = { ans: null, gs: null, a: false, g: false, opened: false });
    if (dealt && b.ans && this.made[b.ans[me]]) s.a = true;       // the board has held an answer of mine
    if (dealt && b.gs && this.made[b.gs[me]]) s.g = true;
    if (b.phase === 'answer' && !s.gs) s.ans = null;              // nothing was opened yet: the answering is not over
    if (b.phase === 'guess' && !s.ans) s.ans = held(b, 'a', b.ans);
    if (b.phase === 'open' && !s.gs) {
      s.ans = s.ans || held(b, 'a', b.ans); s.gs = held(b, 'g', b.gs);
      if (dealt && ((s.a && !this.made[(b.ans || {})[me]]) || (s.g && !this.made[(b.gs || {})[me]]))) this.say('mine');
    }
    if (changed(s.ans, b.ans, b.players) || changed(s.gs, b.gs, b.players) || (b.res && b.res.key !== b.key)) this.say('swap');
  };
  // The commitments on the board, with those kept for players whose seat is lost for a moment.
  function held(b, kind, list) {
    var out = U.clone(list || {}), id, k;
    for (id in (b.back || {})) { k = b.back[id]; if (k.p === b.phase && k[kind] && !out[id]) out[id] = k[kind]; }
    return out;
  }

  // Who may answer, guess and score: the players this round was dealt to, and nobody else. The scorekeeper writes the
  // board, so every copy that saw the deal remembers who was in it. Nobody can be added to the round afterwards, and
  // everybody in it must be somebody the room shows at the table. And a round whose answers were opened has to be
  // counted: otherwise the scorekeeper could read it, throw it away, and deal another.
  A.guests = function (b, v, before) {
    var s = this.sealed, r = b.res, now = this.at, self = this, id, k;
    if (this.woke) this.read = null;
    if (r && r.key === this.read) this.read = null;
    if (this.read && b.key !== this.read) { this.say('again'); this.read = null; }
    if (b.phase === 'open' && !this.woke) this.read = b.key;
    // (another copy that takes the scorekeeping over while the answering runs may deal the round once more)
    if (b.phase === 'answer' && !s.gs && s.term !== v.term && before && !this.woke) {
      s.term = v.term; s.at = now; s.who = {}; s.unmet = {};
      (b.players || []).concat(Object.keys(b.back || {})).forEach(function (x) { s.who[x] = s.unmet[x] = 1; });
    }
    if (r) s.scored = Object.keys(r.pts || {});
    if (s.who && !this.woke) {
      var there = (b.players || []).concat(s.scored || []);
      [b.ans, b.gs, b.open, b.votes].forEach(function (x) { there = there.concat(Object.keys(x || {})); });
      if (there.some(function (x) { return !s.who[x]; })) this.say('who');
      if (r && (b.players || []).some(function (x) { return s.scored.indexOf(x) < 0; })) this.say('check');
    }
    for (k in this.rounds) {
      s = this.rounds[k];
      for (id in (s.unmet || {})) {
        if (self.sat[id] > s.at - LEFT) delete s.unmet[id];
        else if (!this.woke && now - s.at > MEET && ((s.scored || []).indexOf(id) >= 0 || (k === b.key && (b.players || []).indexOf(id) >= 0))) this.say('who');
      }
    }
  };
  function changed(was, now, players) {
    if (!was || !now) return false;
    for (var id in now) if (now[id] !== was[id]) return true;
    for (id in was) if (!now[id] && (players || []).indexOf(id) >= 0) return true;
    return false;
  }

  // Every copy counts the points itself: from the openings on the board, never from the board's own sums.
  A.audit = function (b, me, term) {
    var L = this.led, r = b.res, id, calc, w = null, counted = false;
    if (!L) {
      // the first board this copy sees is its starting point; a result already on it is taken as counted
      L = this.led = { gid: b.gid, scores: U.clone(b.scores || {}), done: r ? r.key : null };
    }
    // Each round is counted once. Only when another copy took the scorekeeping over is it counted again, from the score
    // before that round: two copies may both have finished it, and the board that stays is the later one's.
    if (r && b.ans && b.gs && b.open && (L.done !== r.key || (L.before && L.term !== term))) {
      if (L.done === r.key) L.scores = U.clone(L.before); else L.before = U.clone(L.scores);
      L.done = r.key; L.term = term; counted = true;
      var who = (this.rounds[r.key] || {}).who;       // (somebody who was not dealt into the round counts for nothing)
      calc = HC.tally(r.key, Object.keys(r.pts).filter(function (x) { return !who || who[x]; }), b.ans, b.gs, b.open);
      for (id in calc.pts) L.scores[id] = (L.scores[id] | 0) + calc.pts[id];
      if (calc.count !== r.count || JSON.stringify(calc.yes.slice().sort()) !== JSON.stringify(r.yes.slice().sort())) w = 'check';
      // my own opening must be the one I sent
      var mine = b.open[me], sent = this.sentOpen && this.sentOpen.k === r.key ? this.sentOpen : null;
      if (sent && mine && (mine.a !== (sent.a == null ? null : sent.a) || mine.g !== (sent.g == null ? null : sent.g))) w = 'mine';
    }
    var ids = {};
    for (id in L.scores) ids[id] = 1;
    for (id in (b.scores || {})) ids[id] = 1;
    for (id in ids) if ((L.scores[id] | 0) !== ((b.scores || {})[id] | 0)) {
      // a count went by while this copy was asleep: it cannot check that one, so it goes on from the board
      if (this.woke) { L.scores = U.clone(b.scores || {}); L.before = null; counted = true; } else w = w || 'scores';
      break;
    }
    if (counted && this.at - this.woke > AWAKE) this.woke = 0;      // from here on it has seen every count itself
    this.say(w);
  };

  function commit(self, kind, v) {
    var view = self.p.view(), b = view.board, c;
    c = S.commitValue(HC.value(kind, b.key, view.me, v));
    self.made[c.c] = { kind: kind, v: v, salt: c.salt };
    return c.c;
  }
  // My answer: true for Yes. May be changed until the phase closes; the last one the board took counts.
  A.answer = function (yes) {
    var b = this.board();
    if (!b || b.phase !== 'answer' || !this.dealt()) return false;
    if (this.key !== b.key) this.step();
    this.a = yes ? 1 : 0;
    this.p.send({ t: 'ans', k: b.key, c: commit(this, 'a', this.a) });
    return true;
  };
  A.guess = function (n) {
    var b = this.board();
    n = n | 0;
    if (!b || b.phase !== 'guess' || !this.dealt() || n < 0 || n > this.size()) return false;
    if (this.key !== b.key) this.step();
    this.g = n;
    this.p.send({ t: 'gs', k: b.key, c: commit(this, 'g', n) });
    return true;
  };
  // What the board has taken from me so far (the screen shows this, not what I tapped).
  A.taken = function () {
    var v = this.p.view(), b = v.board, out = { a: null, g: null };
    if (!b || !v.me) return out;
    var k = kept(v) || {}, x = this.made[(b.ans && b.ans[v.me]) || k.a]; if (x) out.a = x.v;
    x = this.made[(b.gs && b.gs[v.me]) || k.g]; if (x) out.g = x.v;
    return out;
  };
  // I tapped a number in this round, and the count was made without it: it reached the scorekeeper after the time was over.
  A.late = function () { var v = this.p.view(), b = v.board, r = b && b.res; return !!(r && r.key === this.key && this.g !== null && r.pts[v.me] != null && r.g[v.me] == null); };
  // For tests: this copy's own secrets only, and only while they are secret.
  A.mine = function () {
    var b = this.board(), t;
    if (!b || !(b.phase === 'answer' || b.phase === 'guess' || b.phase === 'open') || !this.dealt()) return null;
    t = this.taken();
    if (t.a === null && t.g === null && this.a === null && this.g === null) return null;
    return { key: b.key, answer: t.a === null ? this.a : t.a, guess: t.g === null ? this.g : t.g };
  };
  HC.Keeper = Keeper;
})(typeof window !== 'undefined' ? window : globalThis);
