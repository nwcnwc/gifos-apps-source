// Fib on Cue: what each copy does with secrets. No page code here, so the same steps run in the tests.
// One Keeper per copy; call step() whenever the table changed and a few times a second.
//
//   the hot seat    locks three commitments when the seat opens, works out its cards once everyone else
//                   has added randomness, and opens one commitment each time voting on a question is really over
//   everyone else   adds randomness to the deal, commits to a vote, opens it when voting is over
//   every copy      remembers the course of the game and what was sealed in it, checks each shown card, every opened
//                   vote and every added random value it can check, and counts the points itself
(function (root) {
  'use strict';
  var FC = root.FibOnCue, Party = root.Party, S = Party.secrets, U = Party.util;

  var ASLEEP = 5000;        // no step for this long: this copy was not running
  var WAKING = 15000;       // for this long after that, the board it shows may still be an old one of its own
  var CUT = 11000;          // the board is written again every 10 s: nothing for longer means this copy heard nobody
  var OVERDUE = 4000;       // ... and so does a clock that ended this long ago with nothing happening
  var SETTLING = 60000;     // for this long after that, the board may be ahead of what this copy saw
  var SLACK = 1500;         // a board may reach this copy this much late
  var RANK = { seat: 0, think: 1, answer: 2, vote: 3, open: 4, reveal: 5 };
  var GRAVE = { swap: 1, order: 1, deal: 1 };      // warnings that stay until the next game

  // The room can drop a seat for a few seconds and give it back. The kit asks for it again; meanwhile the player goes on,
  // and what they tap is counted when the seat is back, if the step is still open.
  function sits(v) { return !!(v.seated || v.seating); }

  function Keeper(party) {
    this.p = party;
    this.sec = {};        // seat key -> { c: [three commitments], s: [{ salt, nonce }] }
    this.seeded = {};     // seat key + commitment -> { r: my random value, at }
    this.votes = {};      // seat key . question -> { v, salt, opened }
    this.done = {};
    this.warn = null;     // { k: 'check' | 'vote' | 'scores' | 'left' | 'swap' | 'order' | 'deal' } what this copy could not confirm
    this.warnN = 0;
    this.at = null;       // where the game stood at the last step: { who writes the board, gid, seat, question, phase }
    this.born = null;     // the seat that was running when this copy began to watch: it cannot judge how that one was dealt
    this.forget();
    this.course = {};     // seat key . question -> when the hot seat's copy saw its steps
    this.signed = {};     // what others sent under their own signature: 'seed' or 'vote' + where -> { person: { value: 1 } }
    this.ranAt = null; this.wokeAt = -1e9; this.cutAt = -1e9; this.boardId = null; this.boardAt = 0;
    this.count = null;    // this copy's own count of the points (see audit())
  }
  var A = Keeper.prototype;
  A.board = function () { return this.p.view().board; };
  A.isHot = function () { var v = this.p.view(), b = v.board; return !!(b && b.turn && b.turn.hot === v.me); };
  A.say = function (w) { if (this.warn && GRAVE[this.warn.k]) return; this.warn = w; this.warnN += 1; };
  // What this copy saw sealed, kept for the whole session by seat and question.
  A.forget = function () { this.deals = {}; this.seals = {}; this.known = {}; };

  A.step = function () {
    var v = this.p.view(), b = v.board, me = v.me, T = this.p.table || this.p, now = T.clk ? T.clk() : 0, t, how, bad;
    if (!b || !me) return;
    t = b.turn;
    how = this.follow(b, t, T, now);
    bad = how === 'bad'; if (bad) how = 'same';
    if (this.gid !== b.gid) {
      this.gid = b.gid;
      if (!bad) { this.warn = null; if (this.p.trust) this.p.trust(); }   // a new game: every key is taken as it is
    }
    if (bad) this.say({ k: 'order' });
    if (t) {
      this.listen(t);
      if (how !== 'woke') this.remember(v, b, t, how, now);
      var dealt = b.players.indexOf(me) >= 0 && sits(v);
      if (t.hot === me) this.hotStep(v, b, t, now);
      else if (dealt) this.watcherStep(v, b, t, now);
      // everyone checks a shown card for themselves
      if (b.phase === 'reveal' && t.res && t.res.ok && !this.done['chk' + t.key + '.' + t.q]) {
        this.done['chk' + t.key + '.' + t.q] = 1;
        var r = FC.checkReveal(t);
        if (!r.ok) this.say({ k: 'check', why: r.why });
        var mine = this.votes[t.key + '.' + t.q];
        if (mine && t.voters.indexOf(me) >= 0 && !(t.vo[me] && t.vo[me].v === mine.v)) this.say({ k: 'vote' });
      }
    }
    this.audit(b, t, how);
  };

  // THE COURSE OF THE GAME. While one device writes the board, a game only moves forward: seat by seat, question by
  // question, step by step (a swapped question may think again, once), and a new game follows a final score. A board
  // that goes back could have been put forward only to make others open their secrets, so every copy says so.
  // When another device takes over it may have missed the last step, so that one step back is honest.
  // Returns 'woke' (this copy slept: what it shows may be its own old board; it judges nothing), 'first' (nothing to
  // compare with), 'other' (another device writes now), 'same', or 'bad'.
  A.follow = function (b, t, T, now) {
    var tb = T.board, who = tb ? tb.sk + '#' + (T.keyEpoch ? T.keyEpoch(tb.sk) : 0) : this.p.view().scorekeeper;
    var was = this.at, is = { who: who, tb: tb ? tb.tb : '', gid: b.gid | 0, no: b.seatNo | 0, over: b.phase === 'over' || b.phase === 'lobby', key: t ? t.key : null, q: t ? t.q : -1, r: t ? RANK[b.phase] : -1, skipped: !!(t && t.skipped) };
    if (this.ranAt !== null && now - this.ranAt > ASLEEP) this.wokeAt = now;
    this.ranAt = now;
    // A copy that just woke up may be on a board the others never saw; what it saw then counts for nothing.
    if (now - this.wokeAt < WAKING) { this.at = null; this.forget(); return 'woke'; }
    // A copy that heard nothing for a while (its network was gone, its page went on) was cut off. What was sealed it
    // remembers all the same; only that the game has moved on without it is no surprise then.
    var id = tb ? who + '|' + tb.term + '.' + tb.rev : null;
    if (id !== this.boardId) { this.boardId = id; this.boardAt = now; }
    if (tb && b.phase !== 'lobby' && b.phase !== 'over' && (now - this.boardAt > CUT || (T.deadline && now - T.deadline > OVERDUE))) this.cutAt = now;
    // ... or it keeps score itself: it just took over, or sees nobody else here
    if (tb && tb.sk === T.me && ((was && was.who !== who) || (T.seats && !T.seats.some(function (x) { return x.id !== T.me && x.here; })))) this.cutAt = now;
    var cut = now - this.cutAt < SETTLING;
    this.at = is;
    if (!was || (was.who !== who && was.tb !== is.tb)) { this.born = is.key; this.forget(); return 'first'; }
    if (was.who !== who) return 'other';
    if (is.gid !== was.gid) return is.gid === was.gid + 1 && (was.over || cut) ? 'same' : 'bad';
    if (is.over) return 'same';
    if (was.over || is.no < was.no) return 'bad';
    if (cut && is.no > was.no) return 'same';
    if (is.no > was.no + 1) return 'bad';
    if (is.no === was.no) {
      if (is.q < was.q) return 'bad';
      if (cut && is.q > was.q) return 'same';
      if (is.q > was.q + 1) return 'bad';
      if (is.q === was.q) return is.r >= was.r || (is.r === 1 && is.skipped && !was.skipped && was.r <= 2) ? 'same' : 'bad';
    }
    // a question that is new here and already over: nobody could have answered it, or voted
    return is.r === 4 || (is.r === 5 && t.res && t.res.ok) ? 'bad' : 'same';
  };

  // Everything a player asks for goes out in their own signed row. Keep what bears on the deal and the votes, to
  // compare it with what the scorekeeper's device wrote in their name.
  A.listen = function (t) {
    var self = this, T = this.p.table || this.p, me = this.p.view().me, ids = {};
    if (!T.recent) return;
    ids[t.hot] = 1;
    Object.keys(t.seeds || {}).concat(t.voters || []).forEach(function (id) { ids[id] = 1; });
    Object.keys(ids).forEach(function (id) {
      if (id === me) return;
      T.recent(id).forEach(function (e) {
        var k = e.t === 'seed' ? 'seed' + e.key + '|' + e.c : e.t === 'vote' ? 'vote' + e.key + '.' + e.q : e.t === 'commit' && Array.isArray(e.c) ? 'commit' + e.key : '', at;
        if (!k) return;
        at = self.signed[k] || (self.signed[k] = {}); (at[id] || (at[id] = {}))[e.t === 'seed' ? e.r : String(e.c)] = 1;
      });
    });
  };
  // Did this copy see `id` send this value?
  A.sentBy = function (k, id, value) {
    var at = this.signed[k] && this.signed[k][id];
    return !!(at && at[value]);
  };

  // WHAT WAS SEALED STAYS SEALED. A commitment is worth nothing if it can be exchanged after the openings are on the
  // board, and the scorekeeper writes the board. So every copy remembers, from the moment each appears: the hot seat's
  // commitments, the random values and what they add up to, the voters, their commitments, and every card once shown.
  // It does so before it sends its own opening, so whoever changes something after reading an opening is seen by every
  // copy that sent one. The memory goes by the seat's number, and a seat under any other name is itself a warning.
  // When another device takes over before voting closed, two honest copies may each have finished the deal or the
  // vote; then the voters, late votes and the public value may still settle. A commitment never changes.
  A.remember = function (v, b, t, how, now) {
    var id, i, me = v.me, r = RANK[b.phase], swap = false, deal = false, key = t.key, k = key + '.' + t.q, d, s, mine, sent, self = this;
    var ran = key !== this.born;      // this copy was here before the seat opened
    function here(x) { return v.players.some(function (p) { return p.id === x && p.here !== false; }); }
    if (key !== b.gid + '.' + b.seatNo) swap = true;
    d = this.deals[key] || (this.deals[key] = { hot: null, c: null, pub: null, pubAt: 0, bits: [], closed: false, asked: false });
    if (how === 'other') {
      // also for the steps the device before this one had already gone on to
      for (id in this.deals) if (!this.deals[id].closed) { this.deals[id].pub = null; this.deals[id].asked = false; this.deals[id].moved = true; }
      for (id in this.seals) { this.seals[id].voters = null; this.seals[id].last = null; this.seals[id].all = null; }
      if (d.hot !== t.hot) d.c = null;
    }
    if (d.c && !t.c) swap = true;
    if (t.c) {
      if (!d.c) {
        d.hot = t.hot; d.c = t.c.slice();
        // a commitment belongs to one seat: one that was opened before proves nothing (a hot seat that sends an old one
        // itself only gives its own card away)
        t.c.forEach(function (c) { if (self.known[c] && self.known[c] !== key && t.hot !== me && !self.sentBy('commit' + key, t.hot, t.c.join())) swap = true; self.known[c] = key; });
      } else if (t.hot !== d.hot || t.c.join() !== d.c.join()) swap = true;
      if (t.hot === me && ran && (!this.sec[key] || this.sec[key].c.join() !== t.c.join())) swap = true;
    }
    if (d.pub && t.pub !== d.pub) swap = true;
    if (t.pub && !d.pub) { d.pub = t.pub; d.pubAt = now; }
    for (i = 0; i < t.bits.length; i++) { if (d.bits[i] === undefined) d.bits[i] = t.bits[i]; else if (d.bits[i] !== t.bits[i]) swap = true; }
    // The random values. My own must stand there as I sent it; everyone who is here sees to theirs. A value of somebody
    // who is not here must be one this copy saw them sign, and the hot seat adds none. (A device that slept and took over
    // may have dealt without me: that is no fault of anybody.)
    if (t.pub && ran) {
      sent = this.seeded[key + t.c[0]];
      if (t.seeds[me] && !(sent && sent.r === t.seeds[me])) deal = true;
      if (sent && !t.seeds[me] && !d.moved && now - this.cutAt > SETTLING && d.pubAt - sent.at > ASLEEP && !this.done['left' + key]) { this.done['left' + key] = 1; this.say({ k: 'left' }); }
      if (t.seeds[t.hot]) deal = true;
      for (id in t.seeds) if (id !== me && id !== t.hot) {
        if (!d.asked && now - d.pubAt > SLACK && !here(id) && !this.restarted(id) && !this.sentBy('seed' + key + '|' + t.c[0], id, t.seeds[id])) deal = true;
      }
      if (now - d.pubAt > SLACK) d.asked = true;
    }
    // the votes on this question
    if (r > 0) {
      s = this.seals[k] || (this.seals[k] = { early: r < 3, there: r < 4, voters: null, vc: {}, last: null, all: null, openAt: 0 });
      if (!s.voters) {
        s.voters = t.voters.join();
        if (t.voters.some(function (x, n) { return x === t.hot || t.voters.indexOf(x) !== n || b.players.indexOf(x) < 0; })) swap = true;
      } else if (s.voters !== t.voters.join()) swap = true;
      for (id in t.vc) { if (s.vc[id] && s.vc[id] !== t.vc[id]) swap = true; s.vc[id] = s.vc[id] || t.vc[id]; }
      for (id in s.last || {}) if (!t.vc[id]) swap = true;
      s.last = U.clone(t.vc);
      if (r === 4 && s.there && !s.all) { s.all = U.clone(t.vc); d.closed = true; }
      if (s.all && (r === 4 || (r === 5 && t.res && t.res.ok)) && !same(t.vc, s.all)) swap = true;
      // my own: the board may hold my vote or none (a copy that restarted cannot know what it sent before)
      mine = this.votes[k];
      if (s.early && t.vc[me] && (!mine || t.vc[me] !== mine.c)) swap = true;
      // a vote in the name of somebody who is not here counts only if this copy saw it signed
      if (r === 5 && t.res && t.res.ok && s.early) {
        s.openAt = s.openAt || now;
        for (id in t.vo) if (id !== me && t.vo[id].v >= 0) {
          if (now - s.openAt > SLACK && !s.asked && !here(id) && !this.restarted(id) && !this.sentBy('vote' + k, id, t.vc[id])) swap = true;
        }
        if (now - s.openAt > SLACK) s.asked = true;
      }
    }
    if (swap) this.say({ k: 'swap' }); else if (deal) this.say({ k: 'deal' });
  };
  // a device that restarted may have sent twice, and this copy may have seen only one of the two
  A.restarted = function (id) { var T = this.p.table || this.p; return !!(T.keyEpoch && T.keyEpoch(id) > 0); };
  // Can `most` right and wrong verdicts at most have turned the points `a` into `b`? Points only grow.
  function gave(a, b, most) {
    var id, n = 0, x;
    for (id in a) if ((b[id] | 0) < (a[id] | 0)) return false;
    for (id in b) { x = (b[id] | 0) - (a[id] | 0); if (x < 0) return false; n += x; }
    return n <= most;
  }
  function same(a, b) {
    var k;
    for (k in a) if (a[k] !== b[k]) return false;
    for (k in b) if (!(k in a)) return false;
    return true;
  }

  // The hot seat.
  A.hotStep = function (v, b, t, now) {
    var sec = this.sec[t.key], i, c;
    if (b.phase === 'seat' && !t.c && !sec) {
      sec = this.sec[t.key] = { c: [], s: [] };
      for (i = 0; i < FC.PER_SEAT; i++) { c = S.commit(); sec.c.push(c.c); sec.s.push({ salt: c.salt, nonce: c.nonce }); }
      this.p.send({ t: 'commit', key: t.key, c: sec.c });
      return;
    }
    // this copy does not hold the secrets of this seat (the device restarted): give the seat up
    if (t.c && (!sec || sec.c[0] !== t.c[0]) && !t.end && !this.done['ff' + t.key]) {
      this.done['ff' + t.key] = 1;
      this.p.send({ t: 'forfeit', key: t.key });
      return;
    }
    if (!sec || !t.c || b.phase === 'seat' || b.phase === 'reveal') return;
    if (this.votingOver(v, b, t, now) && !this.done['rv' + t.key + '.' + t.q]) {
      this.done['rv' + t.key + '.' + t.q] = 1;
      this.p.send({ t: 'reveal', key: t.key, q: t.q, salt: sec.s[t.q].salt, nonce: sec.s[t.q].nonce });
    }
  };
  // The hot seat's own judgement: the board may say "open" while nobody has voted yet, so that the scorekeeper's device
  // could read the card first. The card is opened only when
  //   - every voter who is here has sent a signed vote that stands on the board; or
  //   - this device tapped Done, or saw the time to think and answer go by, and the vote was open for its time.
  // Whoever sees a step late waits a little longer; the time to collect the openings leaves room for that.
  A.votingOver = function (v, b, t, now) {
    var k = t.key + '.' + t.q, r = RANK[b.phase], T = this.p.table || this.p, MS = FC.MS, self = this, all, answered;
    var o = this.course[k] || (this.course[k] = { at: now, r: r, voters: t.voters.slice(), vote: null, open: null, done: false });
    if (r < 3) o.vote = null; else if (r === 3 && o.vote === null) o.vote = now;
    if (r < 4) o.open = null; else if (o.open === null) o.open = now;
    if (!o.done && T.recent) o.done = T.recent(v.me).some(function (e) { return e.t === 'done' && e.key === t.key && e.q === t.q; });
    if (r !== 4) return false;
    all = o.voters.filter(function (id) { return v.players.some(function (p) { return p.id === id && p.here !== false; }); });
    if (all.length && all.every(function (id) { return t.vc[id] && self.sentBy('vote' + k, id, t.vc[id]); })) return true;
    answered = o.done || (o.r === 1 ? now - o.at >= MS.think + MS.answer - SLACK : o.r === 2 ? now - o.at >= MS.answer - SLACK : now - this.wokeAt < 2 * WAKING);
    return answered && (o.vote !== null ? now - o.vote >= MS.vote - SLACK - 500 : now - o.open >= MS.open - SLACK - 500);
  };
  // The hot seat's cards for this seat: [0 | 1, ...] (FC.TRUTH / FC.FIB). null for everyone else, and before the deal is done.
  A.cards = function () {
    var v = this.p.view(), b = v.board, t = b && b.turn, sec = t && this.sec[t.key], out = [], i;
    if (!t || t.hot !== v.me || !sec || !t.pub || !t.c || sec.c[0] !== t.c[0]) return null;
    for (i = 0; i < FC.PER_SEAT; i++) out.push(FC.card(i, sec.s[i].nonce, t.pub));
    return out;
  };
  // The card for the question that is open now, while it is still face down: 0 | 1, else null.
  A.card = function () {
    var b = this.board(), t = b && b.turn, c = this.cards();
    return c && !t.end && (b.phase === 'think' || b.phase === 'answer' || b.phase === 'vote' || b.phase === 'open') ? c[t.q] : null;
  };

  // Everyone else.
  A.watcherStep = function (v, b, t, now) {
    var me = v.me, k = t.key + '.' + t.q, mine = this.votes[k];
    if (b.phase === 'seat' && t.c && !t.seeds[me] && !this.seeded[t.key + t.c[0]]) {
      mine = this.seeded[t.key + t.c[0]] = { r: U.randId(16), at: now };
      this.p.send({ t: 'seed', key: t.key, c: t.c[0], r: mine.r });
      return;
    }
    if (b.phase === 'open' && mine && !mine.opened && t.vc[me]) {
      mine.opened = true;
      this.p.send({ t: 'open', key: t.key, q: t.q, v: mine.v, s: mine.salt });
    }
  };
  // Can I vote now? '' when yes, else why not: 'phase' | 'hot' | 'watch' | 'voted'.
  A.cannotVote = function () {
    var v = this.p.view(), b = v.board, t = b && b.turn;
    if (!t || b.phase !== 'vote') return 'phase';
    if (t.hot === v.me) return 'hot';
    if (!sits(v) || t.voters.indexOf(v.me) < 0) return 'watch';
    if (this.votes[t.key + '.' + t.q]) return 'voted';
    return '';
  };
  // Vote: FC.TRUTH or FC.FIB. The first tap is final. Only a commitment leaves this device until voting is over.
  A.vote = function (val) {
    var b = this.board(), t = b && b.turn, c;
    if ((val !== 0 && val !== 1) || this.cannotVote()) return false;
    c = S.commitValue(FC.sealed(t, this.p.view().me, val));
    this.votes[t.key + '.' + t.q] = { v: val, c: c.c, salt: c.salt, opened: false };
    this.p.send({ t: 'vote', key: t.key, q: t.q, c: c.c });
    return true;
  };
  // My vote on the open question: 0 | 1, or null.
  A.myVote = function () {
    var b = this.board(), t = b && b.turn, m = t && this.votes[t.key + '.' + t.q];
    return m ? m.v : null;
  };

  // This copy counts the points itself, from the opened votes it has checked, and keeps to its own count. If the board
  // shows other points, the scorekeeper's device wrote something the votes do not give. It never matters what the board
  // says about how many cards were shown. Only a copy that was not there starts from the board: one that joined late or
  // was asleep; or one that saw a vote but not its result, or a new scorekeeper with one card more, for
  // as many points as those cards can give.
  A.audit = function (b, t, how) {
    var c = this.count, id, pts, top, bad = [], pos = (b.seatNo | 0) * FC.PER_SEAT + (t ? t.q : 0), k = t ? t.key + '.' + t.q : null, shown = !!(t && b.phase === 'reveal' && t.res && t.res.ok), counted = false;
    if (how === 'woke') { this.count = null; return; }
    if (b.phase === 'lobby') return;
    if (!c || how === 'first' || (c.gid !== b.gid && how === 'other')) {
      c = this.count = { gid: b.gid, n: b.sn | 0, pts: U.clone(b.scores || {}), done: {}, hist: [], open: null, gap: 0, pos: pos };
      if (shown) c.done[k] = 1;
    } else if (c.gid !== b.gid) c = this.count = { gid: b.gid, n: 0, pts: {}, done: {}, hist: [], open: null, gap: 0, pos: pos };      // I saw it begin: from zero
    // another device writes now, and may not have had the last result: that card is shown and counted again
    if (how === 'other' && t) while (c.hist.length && c.hist[c.hist.length - 1].pos >= pos) { top = c.hist.pop(); c.pts = top.pts; delete c.done[top.k]; c.n -= 1; }
    // Cards this copy did not see: one it saw the vote of; one that another device showed before it took over; and, after
    // it was cut off, as many as the game moved on.
    if (c.open && c.open !== k) { if (!c.done[c.open]) c.gap = Math.max(c.gap, 1); c.open = null; }
    if (how === 'other' && (b.sn | 0) > c.n) c.gap = Math.max(c.gap, 1);
    if (this.ranAt - this.cutAt < SETTLING) {
      if (how === 'other') c.far = true;        // it may have gone on by itself meanwhile, with other seats
      c.gap = Math.max(c.gap, Math.min((b.sn | 0) - c.n - (shown && !c.done[k] ? 1 : 0), t && !c.far ? pos - c.pos : Infinity));
    }
    if (shown && !c.done[k]) {
      counted = true;
      c.hist.push({ k: k, pos: pos, pts: U.clone(c.pts) }); c.done[k] = 1; c.n += 1; c.blind = null;
      if (FC.checkReveal(t).ok) { pts = FC.pointsOf(t); for (id in pts) c.pts[id] = (c.pts[id] | 0) + pts[id]; }
      else for (id in b.scores) c.pts[id] = b.scores[id] | 0;     // already said under 'check'
    }
    if (t && !c.done[k] && !t.end && (b.phase === 'vote' || b.phase === 'open')) c.open = k; else if (t && t.end) c.open = null;
    for (id in b.scores) if ((b.scores[id] | 0) !== (c.pts[id] | 0)) bad.push({ id: id, board: b.scores[id] | 0, mine: c.pts[id] | 0 });
    for (id in c.pts) if (b.scores[id] == null && c.pts[id]) bad.push({ id: id, board: 0, mine: c.pts[id] | 0 });
    if (bad.length && c.gap && gave(c.pts, b.scores, c.gap * (b.players.length - 1))) {
      if (counted) { top = c.hist[c.hist.length - 1]; top.pts = U.clone(b.scores); for (id in pts) top.pts[id] -= pts[id]; c.blind = null; } else c.blind = c.pts;
      c.pts = U.clone(b.scores); c.gap = 0; bad = [];
    } else if (bad.length && how === 'other' && !counted && c.blind && gave(c.blind, b.scores, b.players.length - 1)) {
      // the last card went by unseen, and the device that writes now had other votes for it than the one before
      c.pts = U.clone(b.scores); bad = [];
    }
    if (bad.length) {
      var sig = JSON.stringify(bad);
      if (this.done.scores !== sig) { this.done.scores = sig; this.say({ k: 'scores', list: bad }); }
    } else {
      if (c.gap) c.blind = U.clone(c.pts);
      c.gap = 0; c.n = b.sn | 0; c.far = false; if (t) c.pos = pos;
      if (this.done.scores) { this.done.scores = null; if (this.warn && this.warn.k === 'scores') this.warn = null; }
    }
  };

  // For tests: this copy's own secrets only. The hot seat's cards that are still face down, and a vote not opened yet.
  A.mine = function () {
    var v = this.p.view(), b = v.board, t = b && b.turn, out = null, c, i, m;
    if (!t || t.end) return null;
    c = this.cards();
    if (c) {
      out = { cards: [] };
      for (i = t.q; i < FC.PER_SEAT; i++) {
        if (i === t.q && (b.phase === 'reveal' || this.done['rv' + t.key + '.' + i])) continue;
        out.cards.push({ slot: i, index: c[i], card: FC.CARDS[c[i]] });
      }
      if (!out.cards.length) out = null;
    }
    m = this.votes[t.key + '.' + t.q];
    if (m && !m.opened && b.phase === 'vote') { out = out || {}; out.vote = { index: m.v, card: FC.CARDS[m.v] }; }
    return out;
  };
  FC.Keeper = Keeper;
})(typeof window !== 'undefined' ? window : globalThis);
