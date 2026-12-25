// Show-Off Showdown: what each copy does with its sealed vote, and what it re-checks for itself.
// No page code here, so the same steps run in tests. One Keeper per copy; call step() whenever the table
// changed and a few times a second.
//
//   a voter      commits to a choice (a salted hash goes to the board, the choice stays here), and opens it
//                only when the board says the vote is closed
//   a caller     taps whom they want to hear from; that is no secret, but each copy checks that the board shows
//                its own call as it was made
//   every copy   adds the rounds up again, checks each round against the rules and against what it saw of it, and
//                checks that what the board shows in its own player's name is what that player tapped. It remembers the
//                seals as they stood when the vote closed, so that none can be exchanged, added or taken away after
//                that; and it says so when the game under its eyes is replaced by one it did not see played
(function (root) {
  'use strict';
  var G = root.SOS, Party = root.Party, S = Party.secrets, U = Party.util;

  var SLEPT = 10000;       // this copy did not run for this long: rounds may have been played without it
  var WOKE = 60000;        // and for this long after waking it takes the game as it finds it
  var BRIDGE = 6000;       // the room lost this person's seat for a moment: the buttons stay this long
  var STAYS = 10000;       // a person who left can still show a seat here for a moment: after this long they are really there
  var EARLY = ['fetch', 'show', 'call'];      // before the two are chosen

  function Keeper(party) {
    this.p = party; this.my = null; this.myCall = null; this.myGot = null; this.sent = {};
    this.warn = '';          // '' | 'scores' | 'votes' | 'mine' | 'history' | 'swap' | 'rules' | 'jump'
    this.seenLog = [];       // the finished rounds of this game as this copy first saw them
    this.sealed = {};        // round key -> the seals of that round as they stood when the vote closed
    this.rec = {};           // round key -> what this copy saw of that round, see saw()
    this.known = {};         // everybody this copy ever saw in the room
    this.stay = [];          // who had a thing and got no duel, since when: see step()
    this.satAt = 0; this.checked = null; this.why = '';
    this.at = null;          // the board as last seen: which table, game and round, how many finished rounds
    this.old = null;         // the game before this one, and its finished rounds
    this.ranAt = 0; this.wokeAt = 0;
  }
  var A = Keeper.prototype;
  A.board = function () { return this.p.view().board; };
  // Do I have a seat? The room can lose a seat for a few seconds without the person's doing. A player of the running round
  // keeps the buttons over such a gap: what they tap waits in their own row and counts when the seat is back.
  A.sits = function (v) {
    var T = this.p.table || this.p, now = T.clk(), t = v.board && v.board.turn;
    if (v.seated) { this.satAt = now; return true; }
    return !!(this.satAt && now - this.satAt < BRIDGE && !T.resigned && t && t.ps.indexOf(v.me) >= 0);
  };
  // My answer to the brief: 'thing' | 'tell' | 'none'. One a round.
  A.got = function (how) {
    var v = this.p.view(), b = v.board, t = b && b.turn;
    if (!t || b.phase !== 'fetch' || !this.sits(v) || t.ps.indexOf(v.me) < 0 || this.answer()) return false;
    this.myGot = { key: t.key, how: how };
    this.p.send({ t: 'got', key: t.key, how: how });
    return true;
  };
  // what I answered in this round, or null
  A.answer = function () {
    var v = this.p.view(), t = v.board && v.board.turn, g = t && t.got.filter(function (x) { return x.id === v.me; })[0];
    return !t ? null : g ? g.how : this.myGot && this.myGot.key === t.key ? this.myGot.how : null;
  };
  // May I vote now? '' when yes, else why not.
  A.cannotVote = function () {
    var v = this.p.view(), b = v.board, t = b && b.turn;
    if (!t || b.phase !== 'vote') return 'phase';
    if (!this.sits(v) || b.players.indexOf(v.me) < 0) return 'watch';
    if (t.duel[0] === v.me || t.duel[1] === v.me) return 'duel';
    if (t.commits[v.me] || (this.my && this.my.key === t.key)) return 'done';
    return '';
  };
  // Cast my vote: 0 for the first duellist, 1 for the second. Final.
  A.vote = function (choice) {
    var b = this.board(), t = b && b.turn, c;
    if ((choice !== 0 && choice !== 1) || this.cannotVote()) return false;
    c = S.commitValue(G.ballot(t.key, this.p.view().me, choice));
    this.my = { key: t.key, v: choice, s: c.salt, c: c.c, d: t.duel.join() };
    this.p.send({ t: 'vote', key: t.key, c: c.c });
    return true;
  };
  // Whom may I call? The ids, or none when it is not the time or I have called.
  A.canCall = function () {
    var v = this.p.view(), b = v.board, t = b && b.turn;
    if (!t || b.phase !== 'call' || !t.pick || !this.sits(v) || b.players.indexOf(v.me) < 0 || t.calls[v.me] || (this.myCall && this.myCall.key === t.key)) return [];
    return this.others();
  };
  // everyone but me who has a thing and still sits here
  A.others = function () {
    var v = this.p.view(), b = v.board, t = b && b.turn;
    if (!t) return [];
    return v.players.map(function (p) { return p.id; }).filter(function (id) { return id !== v.me && t.got.some(function (g) { return g.id === id && g.how !== 'none'; }); });
  };
  A.call = function (id) {
    var b = this.board(), t = b && b.turn;
    if (this.canCall().indexOf(id) < 0) return false;
    this.myCall = { key: t.key, id: id };
    this.p.send({ t: 'call', key: t.key, id: id });
    return true;
  };
  // the one I called in this round, or null
  A.callee = function () {
    var v = this.p.view(), b = v.board, t = b && b.turn;
    return !t ? null : t.calls[v.me] || (this.myCall && this.myCall.key === t.key ? this.myCall.id : null);
  };
  // My own choice in this round, or null.
  A.choice = function () {
    var b = this.board(), t = b && b.turn;
    return t && this.my && this.my.key === t.key ? this.my.v : null;
  };
  // A seal is worth nothing if it can be exchanged once the votes are opened, and the scorekeeper writes the board. So a copy
  // that saw the vote keeps the seals of the first board on which it was closed, always before it opens its own. From then on
  // none may change, appear or go missing. (Between two scorekeepers the board can step back into the vote for a moment: only
  // boards with a closed vote are compared.) True when a seal was touched.
  A.touched = function (phase, t) {
    var s, k;
    if (!t) return false;
    s = this.sealed[t.key] || (this.sealed[t.key] = { saw: false, c: null, d: '' });
    if (phase === 'vote') s.saw = true;
    if (!s.saw || (phase !== 'open' && phase !== 'result')) return false;
    if (!s.c) { s.c = U.clone(t.commits); s.d = t.duel.join(); return false; }
    if (s.d !== t.duel.join()) return true;      // the two changed places: every vote would count for the other one
    for (k in t.commits) if (s.c[k] !== t.commits[k]) return true;
    for (k in s.c) if (!t.commits[k]) return true;
    return false;
  };
  // Is this still the game this copy knows? A new game begins from the lobby or a final score, with no round played, and
  // rounds are finished one at a time. A board that does anything else (another game number or another table in the middle
  // of a game, several rounds at once) shows rounds this copy never saw, so what it remembers cannot be compared with them:
  // '' the same game; 'new' a game to follow from here; 'back' the game before this one again; 'jump' the player must be told.
  // A copy that slept, or has just started, cannot know and takes the board as it is.
  A.follow = function (v, b) {
    var T = this.p.table || this.p, now = T.clk(), was = this.at, old = this.old, ended, is;
    if (this.ranAt && now - this.ranAt > SLEPT) this.wokeAt = now;
    this.ranAt = now;
    is = this.at = { tb: T.board ? T.board.tb : '', gid: b.gid, round: b.round, n: b.log.length, phase: b.phase, sk: v.scorekeeper };
    if (!was) return 'new';
    if (was.tb === is.tb && was.gid === is.gid) return is.n > this.seenLog.length + 1 && !this.dozed(now) ? 'jump' : '';
    if (this.dozed(now)) return 'new';
    ended = was.phase === 'lobby' || was.phase === 'over' || (was.phase === 'result' && was.round >= G.ROUNDS);
    if (ended && !is.n && is.round <= 1) return 'new';
    // a table this copy had set up by itself, before it heard of the one the others play at
    if (was.tb !== is.tb && !was.gid && was.sk !== is.sk) return 'new';
    // the scorekeeper went as the new game began, and the next one still holds the final score of the old one
    if (old && was.tb === is.tb && old.gid === is.gid && old.log.join() === b.log.map(function (e) { return JSON.stringify(e); }).join()) return 'back';
    return 'jump';
  };
  A.dozed = function (now) { return !!this.wokeAt && now - this.wokeAt < WOKE; };
  // A tap of mine that came after its step had closed, so it is not on the board: 'got' | 'call' | 'vote' | ''.
  A.missed = function () {
    var v = this.p.view(), b = v.board, t = b && b.turn;
    if (!t) return '';
    if ((b.phase === 'open' || b.phase === 'result') && this.my && this.my.key === t.key && !t.commits[v.me]) return 'vote';
    if (b.phase !== 'call' && this.myCall && this.myCall.key === t.key && !t.calls[v.me]) return 'call';
    if (b.phase !== 'fetch' && this.myGot && this.myGot.key === t.key && !t.got.some(function (g) { return g.id === v.me; })) return 'got';
    return '';
  };
  // What the scorekeeper wrote about a round only grows: the brief and the players stay, and an answer, a call or a seal that was
  // there is still there, unchanged.
  function grew(old, t) {
    function kept(k) { return Object.keys(old[k]).every(function (id) { return JSON.stringify(old[k][id]) === JSON.stringify(t[k][id]); }); }
    return old.brief === t.brief && String(old.ps) === String(t.ps) && kept('got') && kept('calls') && kept('commits') && kept('open');
  }
  // Compare a round on the board with what this copy saw of it and did in it: the running one, and the finished one before it,
  // which is still on the board in full. So a result that was never shown is checked all the same. '' or what is wrong.
  A.saw = function (v, t, phase, gap) {
    var b = v.board, me = v.me, r = this.rec[t.key], known = this.known, early = EARLY.indexOf(phase) >= 0, my, o, g, why = '', s;
    // born: this copy was at the table before the round began, so it knows everything it did in it
    if (!r) r = this.rec[t.key] = { first: phase, born: !!this.at.was && !gap, sk: v.scorekeeper, before: null, last: null, ended: false };
    // another scorekeeper may be a step behind and do that step again: compare from there
    if (r.sk !== v.scorekeeper) { r.sk = v.scorekeeper; r.last = null; if (early) r.before = null; }
    if (early && !r.before) r.before = { duels: U.clone(b.duels), last: b.last };
    // mine: my answer, my call, my vote. What I did not do is not mine either, if this copy would know.
    ['my', 'myCall', 'myGot'].forEach(function (k) { if (this[k] && this[k].key === t.key) r[k] = this[k]; }, this);
    my = r.my; o = t.open[me]; g = t.got.filter(function (x) { return x.id === me; })[0];
    if (phase === 'open' || phase === 'result') {
      if (o && (my ? o.v !== my.v : t.ps.indexOf(me) < 0 || EARLY.concat('lineup', 'plead').indexOf(r.first) >= 0)) why = 'mine';
      if (my && t.commits[me] && (t.commits[me] !== my.c || t.duel.join() !== my.d || t.bad.indexOf(me) >= 0)) why = 'mine';
    }
    if (t.calls[me] && (r.myCall ? t.calls[me] !== r.myCall.id : t.ps.indexOf(me) < 0 || r.first === 'fetch' || r.first === 'show')) why = 'mine';
    if (g && (r.myGot ? g.how !== r.myGot.how : r.born)) why = 'mine';
    if (why && phase === 'result' && b.turn === t && !this.sent['p' + t.key]) { this.sent['p' + t.key] = 1; this.p.send({ t: 'protest', key: t.key }); }
    if (this.touched(phase, t) && !why) why = 'swap';
    if (!why && r.last && !grew(r.last, t)) why = 'rules';
    r.last = U.clone(t);
    // the two who go up are the ones the rules choose, and the count of who was up goes on from there
    s = r.before && G.chosen(t, r.before);
    if (r.before && (!s || (b.turn === t && !same(s, b)))) why = why || 'rules';
    if (s && b.turn && b.turn !== t && EARLY.indexOf(b.phase) >= 0 && !same(s, b)) why = why || 'rules';
    if (t.end && !r.ended) {
      // no duel only when nobody else who has a thing sits here
      r.ended = true;
      if (!gap && t.end !== 'duel') G.had(t).forEach(function (id) { if (t.out.indexOf(id) < 0 && id !== b.log[b.log.length - 1].w) this.stay.push({ id: id, at: this.ranAt }); }, this);
    }
    // nobody played whom this copy never saw in the room
    if (!why && t.end && r.born && t.ps.some(function (id) { return !known[id]; })) why = 'rules';
    return why;
  };
  function same(s, b) {
    var id;
    for (id in s.duels) if ((s.duels[id] | 0) !== (b.duels[id] | 0)) return false;
    for (id in b.duels) if ((s.duels[id] | 0) !== (b.duels[id] | 0)) return false;
    return s.last === b.last;
  }
  A.step = function () {
    var v = this.p.view(), b = v.board, me = v.me, t, p, why, i, moved, was = this.at, gap, now, ran = this.ranAt, my;
    if (!b || !me) return;
    this.sits(v);
    moved = this.follow(v, b);
    now = this.ranAt; gap = !was || !ran || now - ran > 1500;           // this copy did not look for a moment
    this.at.was = !!was;
    v.players.forEach(function (x) { this.known[x.id] = 1; }, this);
    v.watchers.forEach(function (x) { this.known[x.id] = 1; }, this);
    if (moved === 'back') { this.seenLog = this.old.log; this.old = null; }
    else if (moved === 'new' || (moved === 'jump' && (was.gid !== b.gid || was.tb !== this.at.tb))) {      // every key is taken as it is, the ledger starts again
      this.old = was ? { gid: was.gid, log: this.seenLog } : null;
      this.seenLog = []; this.sealed = {}; this.rec = {}; this.stay = []; this.warn = '';
      if (this.p.trust) this.p.trust();
    }
    if (moved === 'jump') this.warn = 'jump';
    t = b.turn; p = b.phase === 'result' ? null : b.prev; my = this.my;
    ['my', 'myCall', 'myGot'].forEach(function (k) { if (this[k] && !(t && this[k].key === t.key) && !(p && this[k].key === p.key)) this[k] = null; }, this);
    // every copy adds up for itself; a board it cannot even read is no honest one
    try {
      if (this.checked !== b) { this.checked = b; this.why = 'rules'; this.why = G.audit(b); }
      why = this.why;
      if (b.round === 1 && EARLY.indexOf(b.phase) >= 0 && (b.last || Object.keys(b.duels).length)) why = why || 'rules';
      if (p) i = this.saw(v, p, 'result', gap); else i = '';
      why = why || i;
      if (t) i = this.saw(v, t, b.phase, gap);
      why = why || i;
    } catch (e) { why = why || 'rules'; }
    // a round without a duel because the others had left: here they are, all the time since
    if (gap) this.stay = [];
    this.stay = this.stay.filter(function (x) { return v.players.some(function (q) { return q.id === x.id; }); });
    if (this.stay.some(function (x) { return now - x.at > STAYS; })) why = why || 'rules';
    // the vote is closed: open mine, once
    if (t && b.phase === 'open' && my && my.key === t.key && t.commits[me] === my.c && t.duel.join() === my.d && !t.open[me] && !this.sent['o' + my.c]) {
      this.sent['o' + my.c] = 1;
      this.p.send({ t: 'open', key: t.key, v: my.v, s: my.s });
    }
    for (i = 0; i < b.log.length; i++) {
      if (i >= this.seenLog.length) this.seenLog.push(JSON.stringify(b.log[i]));
      else if (this.seenLog[i] !== JSON.stringify(b.log[i])) why = why || 'history';
    }
    // a finished round is never taken back (the next scorekeeper may be one round behind for a moment, not at the end)
    i = this.seenLog.length - b.log.length;
    if (!why && i > 0 && (i > 1 || b.phase === 'over' || (was && was.n > b.log.length && was.term === v.term))) why = 'history';
    this.at.term = v.term;
    // that the game jumped is said until a new one starts: after it nothing older can be compared
    if (why && this.warn !== 'jump') this.warn = why;
  };
  // For tests: this copy's own secret only, and only while it is one.
  A.mine = function () {
    var b = this.board(), t = b && b.turn;
    if (!t || b.phase !== 'vote' || !this.my || this.my.key !== t.key) return null;
    return { vote: this.my.v, key: t.key };
  };
  G.Keeper = Keeper;
})(typeof window !== 'undefined' ? window : globalThis);
