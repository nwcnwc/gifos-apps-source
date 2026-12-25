// Noise Department: everyone hears the noise at the same moment. Pure: no page, no sound; the clock is handed in.
//
// The board tells every device that the replay has begun, but the news reaches some of them half a second later than
// others. So each device first measures how far its clock is from the scorekeeper's: it sends a small numbered row (a
// ping), the scorekeeper answers with the time the ping came in and the time the answer went out. No row arrives before it
// was sent, so each way gives a limit: the scorekeeper's clock is ahead of mine by no more than (came in - I sent), and by no
// less than (it sent - came to me). The answers to the others are read too. The middle between the tightest limits counts. Then the scorekeeper writes the start of the noise once, in its own time,
// and every device works out when that is on its own clock. A device that has no measurement counts from the moment the
// board reached it.
//
// One row per person in the collection 'beat', tagged for each reader (a fast row): { n, t } a ping,
// or from the scorekeeper { a: { id: [n, t, came in] }, s: went out, go: { k: which replay, at: when } }.
(function (root) {
  'use strict';
  var ND = root.NoiseDept;
  var BEAT = ND.BEAT = 'beat';
  var WANT = 2, GAP_MS = 350, LOST_MS = 4000, TOGETHER_MS = 700;     // round trips at first (then one more in each part of the game), and the pause between them
  var OLD_MS = 180000;                            // clocks drift, and a sleeping phone's may jump: older ones do not count
  var EARLY_MS = 2000, LATE_MS = 400;             // a start further than this from what the board says is not believed

  function Together(party, now) {
    this.p = party; this.now = now || function () { return Date.now(); };
    this.ref = null; this.most = []; this.least = []; this.lastS = 0; this.out = null; this.n = 0; this.next = 0; this.part = ''; this.did = 0;
    this.answered = {}; this.a = {}; this.start = {}; this.said = ''; this.due = false; this.wrote = 0;
  }
  var A = Together.prototype;
  // Which replay is on: null, or its name. Every turn has one or two.
  A.key = function () { var b = this.p.view().board, t = b && b.turn; return t && b.phase === 'replay' ? t.key + '.' + t.plays : null; };
  A.fresh = function (list) { var t = this.now(); return list.filter(function (x) { return t - x.at < OLD_MS; }); };
  // How far the scorekeeper's clock is ahead of mine, or null.
  A.ahead = function () {
    var hi = this.fresh(this.most), lo = this.fresh(this.least), a, z;
    if (this.p.view().amScorekeeper) return 0;
    if (!hi.length || !lo.length) return null;
    a = Math.min.apply(null, hi.map(function (x) { return x.v; })); z = Math.max.apply(null, lo.map(function (x) { return x.v; }));
    if (z > a + 50) { this.most = []; this.least = []; this.did = 0; return null; }      // impossible: one of the clocks was set. Measured anew
    return (a + z) / 2;
  };
  // Call it whenever the table changed and a few times a second.
  A.step = function () {
    var v = this.p.view(), b = v.board, me = v.me, sk = v.scorekeeper, t = this.now(), part, row, a, k, self = this, news = false;
    if (!b || !me || !sk) return;
    if (this.ref !== sk) { this.ref = sk; this.most = []; this.least = []; this.lastS = 0; this.out = null; this.part = ''; this.did = 0; this.said = ''; }
    k = this.key();
    if (sk === me) {
      this.p.list(BEAT, 'beat:').forEach(function (x) {
        var d = x.data;
        if (x.from === me || !d || typeof d.t !== 'number' || !(d.n > (self.answered[x.from] || 0))) return;
        self.answered[x.from] = d.n; self.a[x.from] = [d.n, d.t, t]; news = true;
      });
      if (news) this.due = true;
      if (k && this.at() !== null && this.said !== k) { this.said = k; this.due = true; this.wrote = 0; }
      // one answer for all who asked in the last moment: every row costs something
      if (this.due && t - this.wrote >= TOGETHER_MS) { this.due = false; this.wrote = t; this.p.put(BEAT, 'beat:' + me, { a: this.a, s: t, go: k ? { k: k, at: this.start[k] } : null }, { fast: true }); }
      return;
    }
    row = this.p.get(BEAT, 'beat:' + sk); a = row && row.a && row.a[me];
    if (row && typeof row.s === 'number' && row.s !== this.lastS) { this.lastS = row.s; this.least.push({ v: row.s - t, at: t }); if (this.least.length > 60) this.least.shift(); }
    if (this.out && a && a[0] === this.out.n && a[1] === this.out.t) {
      this.most.push({ v: a[2] - this.out.t, at: t }); if (this.most.length > 20) this.most.shift();
      this.out = null; this.did += 1; this.next = t + GAP_MS;
    }
    if (this.out && t - this.out.t > LOST_MS) this.out = null;
    // measured while everyone records, and again while everyone listens
    part = b.phase === 'make' ? 'make' + b.gid : b.phase === 'listen' && b.turn ? b.turn.key : '';
    if (part && part !== this.part) { this.part = part; this.did = 0; }
    if (part && !this.out && t >= this.next && (this.did < 1 || this.fresh(this.most).length < WANT)) {
      this.n = Math.max(this.n + 1, Math.floor(t));      // still rising after a reload
      this.out = { n: this.n, t: t };
      this.p.put(BEAT, 'beat:' + me, { n: this.n, t: t }, { fast: true });
    }
  };
  A.guess = function () { var v = this.p.view(); return this.now() + v.msLeft - (v.clockMs - ND.LEAD_MS); };
  // The same for the countdown on the screen: the best that is known at the moment.
  A.about = function () { var at = this.at(); return at === null && this.key() ? this.guess() : at; };
  // When the noise of this replay begins, on my clock. null while it is not known yet.
  A.at = function () {
    var k = this.key(), v = this.p.view(), t = this.now(), guess, off, row, at;
    if (!k) return null;
    if (this.start[k] != null) return this.start[k];
    guess = this.guess();      // what the board alone says: right, or late by the time the board was on its way
    if (v.amScorekeeper) return (this.start[k] = Math.round(guess));
    off = this.ahead(); row = this.p.get(BEAT, 'beat:' + v.scorekeeper);
    if (off !== null && row && row.go && row.go.k === k) {
      at = row.go.at - off;
      if (at > guess - EARLY_MS && at < guess + LATE_MS) return (this.start[k] = Math.round(at));
    }
    return guess - t < 700 ? (this.start[k] = Math.round(guess)) : null;
  };
  ND.Together = Together;
})(typeof window !== 'undefined' ? window : globalThis);
