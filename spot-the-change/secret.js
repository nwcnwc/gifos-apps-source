// Spot the Change: what each copy does with secrets. No page code here, so the same steps run in tests.
// One Keeper per copy; call step() whenever the table changed and a few times a second.
//
//   the Changer    is offered three ideas (drawn on their own device: they are suggestions, not a deal),
//                  picks two zones and publishes one salted commitment to them and to what was changed, answers every tap with "found" or
//                  "not there", and opens the commitment when the looking is over
//   everyone else  sends taps boxed for the Changer, keeps to the lock after a wrong tap, checks the opened
//                  zone against the commitment, objects when the board lists a find they never made or when
//                  a right tap was answered "not there", and keeps its own book of who was dealt in, what the
//                  Changer's device said about the hunt, the turns and their points
(function (root) {
  'use strict';
  var SC = root.SpotChange, Party = root.Party, S = Party.secrets;
  var TAPS = 'taps';   // the collection for boxed taps: 'g:<id>'
  var NAP = 3000;      // no step for this long: this copy slept and may have missed the end of a turn
  var WOKE = 60000;    // for this long after that, one jump of the board is no surprise
  var STEADY = 10000;  // seated and here for this long, as this copy saw it: the scorekeeper has to have counted me
  var ORDER = ['ready', 'look', 'away', 'find', 'show', 'tally'];
  var LASTING = { scores: 1, swap: 1, jump: 1, deal: 1, told: 1, struck: 1, counted: 1, early: 1, check: 1 };   // the score is in doubt: these stay until the next game

  function Keeper(party, o) {
    o = o || {};
    this.p = party; this.rand = o.rand || Math.random;
    this.now = o.now || function () { return 0; };          // a clock that only this copy reads, for the lock
    this.seen = o.seen || function () { return []; };       // ideas this device already showed tonight
    this.key = null; this.picks = {}; this.pickC = null; this.ideas = null;
    this.set = []; this.did = {}; this.judged = {}; this.gave = {}; this.fin = []; this.missAt = {}; this.taps = []; this.tn = 0; this.lockUntil = 0;
    this.done = {}; this.warn = null; this.epoch = null;
    this.book = {}; this.seals = {}; this.deals = {}; this.last = null;      // by turn number: the points, what was locked in, who was dealt what; and where the board stood
    this.closing = null; this.vote = null; this.since = null;                   // what the Changer's device said of this turn, my own vote, since when I am here
  }
  var A = Keeper.prototype;
  A.board = function () { return this.p.view().board; };
  A.turn = function () { var b = this.board(); return b ? b.turn : null; };
  A.isChanger = function () { var v = this.p.view(), t = v.board && v.board.turn; return !!(t && t.changer === v.me); };

  A.step = function () {
    var v = this.p.view(), b = v.board, me = v.me, t;
    if (!b || !me) return;
    // A copy that starts in the middle of a game it is already dealt into is a restarted device: the others
    // seal nothing for its new key until the next game, so it gives up its turns as the Changer in this one.
    if (this.first === undefined) { this.first = b.gid; if (b.phase !== 'lobby' && b.phase !== 'over' && (b.players || []).indexOf(me) >= 0) this.restartedIn = b.gid; }
    if (this.gid !== b.gid) { this.gid = b.gid; this.book = {}; this.seals = {}; this.deals = {}; if (LASTING[this.warn]) this.warn = null; if (this.p.trust) this.p.trust(); }
    this.follow(b, v);
    this.deal(b, v);
    this.audit(b, v.scorekeeper);
    t = b.turn;
    if ((t ? t.key : null) !== this.key) {
      this.key = t ? t.key : null; this.picks = {}; this.pickC = null; this.ideas = null;
      this.set = []; this.did = {}; this.judged = {}; this.gave = {}; this.fin = []; this.missAt = {}; this.taps = []; this.lockUntil = 0; this.closing = null; this.vote = null;
      if (!LASTING[this.warn]) this.warn = null;
      this.epoch = t ? this.p.keyEpoch(t.changer) : null;
      this.base = t && this.restartedIn === b.gid ? t.got[me] | 0 : 0;     // finds this device made before it restarted
      if (this.tapRow) { this.p.del(TAPS, 'g:' + me); this.tapRow = false; }
    }
    if (!t) return;
    this.seal(b, t);
    this.hear(b, t);
    this.ended(b, t, me);
    if (t.changer === me) this.changerStep(v, b, t);
    else if (t.guessers.indexOf(me) >= 0) this.guesserStep(v, b, t);
    // everyone checks the opened zone for themselves
    var opened = [t.key, t.c, t.n, t.salt, t.zone, t.what].join(' ');
    if ((b.phase === 'show' || b.phase === 'tally') && t.ok && this.checked !== opened) {      // again, should it ever change
      this.checked = opened;
      if (!SC.checkReveal(t)) this.object('check');
    }
  };
  // A warning about the whole game is not covered by one about this turn.
  A.object = function (w) { if (!LASTING[this.warn] || LASTING[w]) this.warn = w; };
  // The board may only move the way the rules move it: the turns one after the other, each until it is over, and a new
  // game only after the last one ended. Whatever this copy remembers is kept under the turn's number, so a board that
  // gives a running turn another number, or puts another game in its place, would get rid of it: that is a warning.
  // Inside a turn the steps never go back either. A copy that slept may have missed the end of a turn and says nothing.
  // A new scorekeeper may be one step behind.
  A.follow = function (b, v) {
    var now = this.now(), l = this.last, t = b.turn, no = b.no | 0, live = b.phase !== 'lobby' && b.phase !== 'over', odd = false, at = ORDER.indexOf(b.phase), sk = v.scorekeeper, d;
    if (this.stepAt !== undefined && now - this.stepAt > NAP) { this.wokeAt = now; this.since = null; this.deals = {}; }
    this.stepAt = now;
    if (!v.seated || !v.players.some(function (p) { return p.me && p.here; })) this.since = null;
    else if (this.since === null) this.since = now;
    if (l && l.gid !== b.gid) odd = l.live ? !(sk !== l.sk && b.gid === l.gid - 1 && !live) : live && no !== 1;
    else if (l && !l.live) odd = live && sk === l.sk;
    else if (l && !live) odd = !l.done || b.phase === 'lobby';
    else if (l && no > l.no) odd = !l.done || no > l.no + 1;
    else if (l && no < l.no) odd = sk === l.sk || no < l.no - 1;
    else if (l && live) odd = sk === l.sk && at < l.at;
    if (odd && this.wokeAt !== undefined && now - this.wokeAt < WOKE) { odd = false; this.wokeAt = undefined; }
    if (t && (t.no !== no || t.key !== b.gid + '.' + no)) odd = true;
    if (odd) this.object('jump');
    // the game is over: did I still have a turn to come, or was I taken for gone?
    d = this.deals[no];
    if (l && l.live && l.gid === b.gid && b.phase === 'over' && sk !== v.me && this.steady() && d && d.players.indexOf(v.me) >= 0 && (b.note === 'few' || (d.held[v.me] | 0) < d.laps)) this.object('early');
    this.last = { gid: b.gid, no: no, live: live, done: !!(t && t.done), sk: sk, at: at };
  };
  A.steady = function () { return this.since !== null && this.now() - this.since >= STEADY; };
  // Whose turn it is follows from the turns before, and it does not change while the turn is on. Every copy works it out
  // again from the turn it saw before this one. Who was here when a turn began is the scorekeeper's word; only somebody
  // who was here all the time and was not dealt in knows better.
  A.deal = function (b, v) {
    var t = b.turn, no = b.no | 0, old = this.deals[no], sk = v.scorekeeper, sig, before;
    if (!t) return;
    sig = JSON.stringify([t.changer, t.guessers, b.players, sorted(b.held), b.last, b.laps]);
    if (old && old.sig === sig) { old.sk = sk; if (t.gone === 'left') old.left = t.changer; return; }
    if (old && old.sk === sk) { this.object('deal'); return; }
    before = no === 1 ? { players: [], held: {}, last: null, laps: SC.lapsFor(b.cfg, t.guessers.length + 1) } : this.deals[no - 1];
    if (before && !SC.dealt(before, b)) this.object('deal');
    if (sk !== v.me && this.steady() && t.changer !== v.me && t.guessers.indexOf(v.me) < 0 && (b.players.indexOf(v.me) >= 0 || b.players.length < SC.CAP)) this.object('deal');
    this.deals[no] = { no: no, left: t.gone === 'left' ? t.changer : null, sig: sig, sk: sk, players: b.players.slice(), held: sorted(b.held), last: b.last, laps: b.laps };
  };
  // The Changer's device closes the hunt with one signed message: the zones, who found which, how many wrong taps each
  // made, and who was done in which order. Whoever reads it holds the board to it, so nobody can be given a find, or be
  // spared a wrong tap, that the Changer's device knows nothing of. A copy that did not read it says nothing.
  A.hear = function (b, t) {
    var self = this, s, fin;
    if (b.phase !== 'show' && b.phase !== 'tally') return;
    if (!this.closing) this.p.recent(t.changer).forEach(function (e) { if (e && e.key === t.key && !self.closing && (e.t === 'reveal' || (e.t === 'forfeit' && e.swap))) self.closing = e; });
    s = this.closing;
    if (!s || b.phase !== 'tally' || !t.done || t.gone || this.warn === 'struck' || this.warn === 'swap') return;      // those two say more
    fin = function (l) { return (Array.isArray(l) ? l : []).filter(function (id) { return !t.ghost[id]; }).join(); };
    if (s.t !== 'reveal' || s.zone !== t.zone || s.what !== t.what || s.salt !== t.salt || fin(s.fin) !== fin(t.fin) || t.guessers.some(function (id) {
      var g = t.got[id] | 0, who = s.who && Array.isArray(s.who[id]) ? s.who[id].length : 0;
      return (t.ghost[id] ? g > who : g !== who) || (t.miss[id] | 0) !== ((s.miss && s.miss[id]) | 0);
    })) this.object('told');
  };
  // Once, when a turn is over: was it ended in a way that cannot be, and was I counted as I was?
  A.ended = function (b, t, me) {
    var self = this, now = this.now(), mine = t.changer === me && this.restartedIn !== b.gid, looks = t.guessers.indexOf(me) >= 0, rv = this.done['rv' + t.key], v;
    if (looks && !this.vote && (b.phase === 'show' || b.phase === 'tally')) this.p.recent(me).forEach(function (e) { if (e && e.t === 'see' && e.key === t.key && !self.vote) self.vote = { v: e.v, at: now }; });
    if (b.phase !== 'tally' || !t.done || this.done['end' + t.key]) return;
    this.done['end' + t.key] = 1;
    if (t.gone) {
      if (t.ok || (t.gone === 'none' && t.c) || (t.gone === 'bad' && (mine || SC.checkReveal(t))) || (t.gone === 'restart' && mine && !this.done['ff' + t.key]) ||
        (t.gone === 'left' && mine && this.steady()) || (t.gone === 'alone' && looks && this.steady()) || (t.gone === 'noreveal' && mine && rv && now - rv > SC.SHOW_MS / 2)) this.object('early');
    } else if (looks && this.restartedIn !== b.gid) {
      v = t.see[me];
      if ((v && !(this.vote && this.vote.v === v)) || (this.steady() && ((t.cnt || []).indexOf(me) < 0 || (!v && this.vote && now - this.vote.at > SC.SHOW_MS / 2)))) this.object('counted');
    }
  };
  // What was locked in has to stay locked in. Every copy remembers the commitment as it stood when it first saw the hunt
  // of a turn; a board that shows another one later in the turn was tampered with, whoever keeps score. A copy that came
  // in after that cannot know, and says nothing.
  A.seal = function (b, t) {
    var now = [t.c, t.n, t.changer].join(' ');
    if (t.gone === 'none' || (b.phase !== 'find' && b.phase !== 'show' && b.phase !== 'tally')) return;
    if (!this.seals[t.no]) this.seals[t.no] = now;
    else if (this.seals[t.no] !== now) this.object('swap');
  };
  // The scores are the sum of the turns in the log. The log holds every turn once, in order, and none that is not over.
  // For each turn this copy keeps the points it worked out itself, or, for one it did not watch, what the log said when
  // it first read it; void turns too. From then on the log has to say the same.
  var VOID = 'void';
  A.audit = function (b, sk) {
    var t = b.turn, no = b.no | 0, upTo = t && !t.done ? no - 1 : no, at = {}, before = 0, fine = SC.sums(b), rec = this.book[no], p, n;
    if (t && !t.done) { if (rec && rec.sk !== sk) delete this.book[no]; }      // a new scorekeeper had not seen the end of this turn: it ends again
    else if (t) {
      p = t.gone ? VOID : text(SC.points(t));
      if (!rec || rec.sk !== sk) this.book[no] = { p: p, sk: sk };
      if (text(t.pts) !== (t.gone ? '{}' : p)) fine = false;
      if ((t.cnt || []).some(function (id, i) { return t.guessers.indexOf(id) < 0 || t.cnt.indexOf(id) !== i; })) fine = false;   // each guesser counts once
    }
    (b.log || []).forEach(function (e) {
      if (e.no !== (e.no | 0) || e.no <= before || e.no > upTo) { fine = false; return; }
      before = e.no; at[e.no] = text(e.pts);
    });
    if (upTo > 200) { fine = false; upTo = 0; }                                // no game is that long
    for (n = 1; n <= upTo; n++) {
      p = at[n] || VOID;
      if (!this.book[n]) this.book[n] = { p: p, sk: sk };
      else if (this.book[n].p !== p) fine = false;
    }
    if (!fine) this.object('scores');
  };
  function text(pts) { return JSON.stringify(sorted(pts || {})); }
  function sorted(o) { var out = {}; Object.keys(o).sort().forEach(function (k) { out[k] = o[k]; }); return out; }

  // ---------------------------------------------------------------- the Changer ----
  A.changerStep = function (v, b, t) {
    var self = this, pick = t.c ? this.picks[t.c] : null;
    var lost = this.restartedIn === b.gid || ((b.phase === 'find' || b.phase === 'show') && t.c && !pick);
    var swap = lost && this.restartedIn !== b.gid;      // the board holds an answer that this device never locked in
    if (swap) this.object('swap');
    if (lost && !t.ok && !this.done['ff' + t.key]) { this.done['ff' + t.key] = 1; this.p.send(swap ? { t: 'forfeit', key: t.key, swap: 1 } : { t: 'forfeit', key: t.key }); return; }
    if (lost) return;
    if (!this.ideas && (b.phase === 'ready' || b.phase === 'look' || b.phase === 'away')) this.ideas = SC.pickIdeas(this.rand, (b.used || []).concat(this.seen() || []));
    if (b.phase === 'find' && pick && !this.done['rv' + t.key]) {      // once the zones are open no tap is answered any more
      var right = SC.split(pick.zone);
      t.guessers.forEach(function (id) {
        var gave = self.gave[id] || (self.gave[id] = { hit: [], miss: 0 });
        function over() { return gave.hit.length >= right.length || gave.hit.length + gave.miss > right.length; }
        if (over()) return;
        var row = self.p.get(TAPS, 'g:' + id);
        if (!row || row.key !== t.key || !Array.isArray(row.list)) return;
        row.list.forEach(function (g) {
          if (!g || !(g.n > (self.judged[id] | 0)) || over()) return;
          var open = self.p.open(id, g.b), z = open && typeof open.z === 'string' ? open.z : null, at = v.msLeft | 0;
          self.judged[id] = g.n;
          if (!SC.isZone(z) || gave.hit.indexOf(z) >= 0) return;                           // a zone counts once
          if (self.missAt[id] != null && at > self.missAt[id] - SC.LOCK_SLACK) return;     // tapped again while locked: not answered
          var r = right.indexOf(z) >= 0 ? 'hit' : 'miss';
          if (r === 'hit') { gave.hit.push(z); if (gave.hit.length === right.length) self.fin.push(id); } else { gave.miss += 1; self.missAt[id] = at; }
          self.p.send({ t: 'v', key: t.key, to: id, n: g.n, r: r, at: at });
        });
      });
    }
    if (b.phase === 'show' && !t.ok && !t.zone && pick && !this.done['rv' + t.key]) {
      this.done['rv' + t.key] = this.now() || 1;
      var zs = SC.split(pick.zone), who = {}, miss = {};
      t.guessers.forEach(function (id) { miss[id] = self.gave[id] ? self.gave[id].miss : 0; who[id] = (self.gave[id] ? self.gave[id].hit : []).map(function (z) { return zs.indexOf(z); }); });
      this.p.send({ t: 'reveal', key: t.key, salt: pick.salt, zone: pick.zone, what: pick.what, who: who, miss: miss, fin: this.fin, ideas: (this.ideas || []).map(function (x) { return x.id; }) });
    }
  };
  // The three ideas on offer: [{ id, zone, t, prop }]. Only on the Changer's copy.
  A.offers = function () { return this.isChanger() && this.ideas ? this.ideas.slice() : []; };
  // The Changer taps a zone: picked, or taken back when it was picked already. A third one replaces the first.
  // Allowed while everyone looks away, until Done. o.keep: do not take it back. o.idea: the offered idea that was done
  // there; '' or nothing: an idea of their own. Another idea for a picked zone replaces the one before.
  A.choose = function (zone, o) {
    var b = this.board(), t = b && b.turn, i = this.set.indexOf(zone), c, z, w, self = this, idea = o && o.idea;
    if (!this.canChoose() || !SC.isZone(zone)) return false;
    if (idea && !this.offers().some(function (x) { return x.id === idea && x.zone === zone; })) return false;
    if (i >= 0 && idea !== undefined && idea !== this.did[zone]) this.did[zone] = idea;
    else if (i >= 0) { if (o && o.keep) return true; this.set.splice(i, 1); }
    else { this.did[zone] = idea || ''; this.set.push(zone); if (this.set.length > SC.CHANGES) this.set.shift(); }
    if (!this.set.length) { this.pickC = null; this.p.send({ t: 'commit', key: t.key, c: null }); return true; }
    z = SC.join(this.set); w = SC.split(z).map(function (x) { return self.did[x] || 'own'; }).join('+'); c = S.commitValue(SC.sealText(z, w));
    this.picks[c.c] = { zone: z, what: w, salt: c.salt }; this.pickC = c.c;
    this.p.send({ t: 'commit', key: t.key, c: c.c, n: this.set.length });
    return true;
  };
  // The idea the Changer says was done in a picked zone, '' for one of their own, null when the zone is not picked.
  A.what = function (zone) { return this.set.indexOf(zone) >= 0 ? this.did[zone] || '' : null; };
  A.canChoose = function () {
    var b = this.board(), t = b && b.turn;
    return !!(t && this.isChanger() && b.phase === 'away' && !t.set && !this.done['set' + t.key]);
  };
  // "Done": the picks are final and the hunt opens in a moment.
  A.finish = function () {
    var t = this.turn();
    if (!this.canChoose() || !this.pickC) return false;
    this.done['set' + t.key] = 1;
    this.p.send({ t: 'done', key: t.key });
    return true;
  };
  // The zones the Changer picked, as a list: what was tapped last while it can still change, then what the board locked in.
  A.picked = function () {
    var b = this.board(), t = b && b.turn;
    if (!t || !this.isChanger()) return [];
    if (b.phase === 'away') return SC.split(SC.join(this.set));
    return t.c && this.picks[t.c] ? SC.split(this.picks[t.c].zone) : [];
  };

  // ---------------------------------------------------------------- everyone else ----
  A.guesserStep = function (v, b, t) {
    var self = this, me = v.me, right = SC.split(t.ok ? t.zone : ''), said, count;
    if (b.phase === 'tally' && t.done && !t.gone) {
      // The turn is added up. The Changer's own answers to me have to be on the board: every find, and no wrong tap more.
      count = function (r) { return self.taps.filter(function (g) { return g.r === r; }).length; };
      if ((t.got[me] | 0) < count('hit') || (this.restartedIn !== b.gid && (t.miss[me] | 0) > count('miss') + count(null))) this.object('struck');
    }
    if (b.phase !== 'find' && b.phase !== 'show') return;
    // the Changer's answers to my taps, read as soon as they are written
    if (this.taps.some(function (g) { return !g.sure; })) {
      this.p.recent(t.changer).forEach(function (e) {
        if (!e || e.t !== 'v' || e.to !== me || e.key !== t.key) return;
        self.taps.forEach(function (g) { if (g.n === e.n && !g.sure && (e.r === 'hit' || e.r === 'miss')) { g.sure = true; self.answer(g, e.r); } });
      });
      // and from the board, should the last answer have left the Changer's row already
      var open = this.taps.filter(function (g) { return !g.r; });
      if (open.length === 1 && (t.tries[me] | 0) >= open[0].n) {
        said = this.taps.filter(function (g) { return g.r === 'hit'; }).length;
        this.answer(open[0], (t.got[me] | 0) > said + this.base ? 'hit' : 'miss');
      }
    }
    // listed with more finds than my taps can have made: some were invented
    if ((t.got[me] | 0) > this.base && !this.done['gh' + t.key]) {
      var could = this.taps.filter(function (g) { return g.r === 'hit' || (!g.r && !t.ok) || (t.ok && right.indexOf(g.z) >= 0); }).length + this.base;
      if ((t.got[me] | 0) > could) { this.done['gh' + t.key] = 1; this.object('ghost'); this.p.send({ t: 'protest', key: t.key, ghost: true, have: could }); }
    }
    // after the zones are opened: was a right tap of mine answered "not there"?
    if (b.phase === 'show' && t.ok && !this.done['dn' + t.key]) {
      this.done['dn' + t.key] = 1;
      if (this.taps.some(function (g) { return g.r === 'miss' && right.indexOf(g.z) >= 0; })) { this.object('denied'); this.p.send({ t: 'protest', key: t.key, ghost: false }); }
    }
  };
  A.answer = function (g, r) {
    if (g.r === r) return;
    if (r === 'miss') this.lockUntil = this.now() + SC.LOCK_MS; else if (g.r === 'miss') this.lockUntil = 0;   // the board said so, the Changer did not
    g.r = r;
  };
  // The zones I found, and whether that is all of them.
  A.found = function () { return this.taps.filter(function (g) { return g.r === 'hit'; }).map(function (g) { return g.z; }); };
  A.gotAll = function () { var t = this.turn(); return !!(t && t.n > 0 && (SC.foundAll(t, this.p.view().me) || this.found().length >= t.n)); };
  // How many taps I still have in this turn.
  A.tapsLeft = function () { var t = this.turn(); return !t || this.gotAll() ? 0 : Math.max(0, SC.taps(t) - Math.max(this.taps.length, (t.got[this.p.view().me] | 0) + (t.miss[this.p.view().me] | 0))); };
  A.lockMs = function () { return Math.max(0, this.lockUntil - this.now()); };
  // The zones I tapped that were not it: [zone ids].
  A.misses = function () { return this.taps.filter(function (g) { return g.r === 'miss'; }).map(function (g) { return g.z; }); };
  A.waiting = function () { var g = this.taps[this.taps.length - 1]; return g && !g.r ? g.z : null; };
  // Can I tap now? '' when yes, else why not: 'phase' | 'changer' | 'watch' | 'got' | 'wait' | 'out' | 'locked' | 'key'.
  A.cannotTap = function () {
    var v = this.p.view(), b = v.board, t = b && b.turn;
    if (!t || b.phase !== 'find') return 'phase';
    if (t.changer === v.me) return 'changer';
    if (t.guessers.indexOf(v.me) < 0 || !v.seated) return 'watch';
    if (this.gotAll()) return 'got';
    if (this.waiting()) return 'wait';
    if (!this.tapsLeft()) return 'out';
    if (this.lockMs() > 0) return 'locked';
    if (!this.p.hasKey(t.changer) || this.p.keyEpoch(t.changer) !== this.epoch || (this.p.trusted && !this.p.trusted(t.changer))) return 'key';
    return '';
  };
  // Tap a zone: sent boxed for the Changer. Returns false when it cannot be sent.
  A.tap = function (zone) {
    var v = this.p.view(), t = v.board && v.board.turn, self = this, out = [];
    if (!SC.isZone(zone) || this.cannotTap()) return false;
    if (this.taps.some(function (g) { return g.z === zone; })) return false;      // I know what is there
    this.tn = Math.max(this.tn, t.tries[v.me] | 0) + 1;
    this.taps.push({ n: this.tn, z: zone, r: null });
    this.taps.filter(function (g) { return !g.r; }).slice(-3).forEach(function (g) {
      var bx = self.p.seal(t.changer, { z: g.z }, 64);
      if (bx) out.push({ n: g.n, b: bx });
    });
    if (!out.length) { this.taps.pop(); return false; }
    this.p.put(TAPS, 'g:' + v.me, { key: t.key, list: out });
    this.tapRow = true;
    return true;
  };
  // For tests: this copy's own secrets only.
  A.mine = function () {
    var b = this.board(), t = b && b.turn, z, out;
    if (!t) return null;
    if (this.isChanger()) {
      z = this.picked(); out = { ideas: this.offers().map(function (x) { return x.t; }) };
      if (z.length && !t.ok && !this.done['rv' + t.key]) { out.zones = z; out.set = SC.join(z); out.what = z.map(function (x) { return this.did[x] || 'own'; }, this); }
      return out;
    }
    if (t.guessers.indexOf(this.p.view().me) < 0) return null;
    return { taps: this.taps.map(function (g) { return { z: g.z, r: g.r }; }), cannot: this.cannotTap(), left: this.tapsLeft() };
  };
  SC.Keeper = Keeper;
  SC.inDoubt = function (w) { return !!LASTING[w]; };      // is the score in doubt, or was only one tap or find objected to?
  SC.TAPS = TAPS;
})(typeof window !== 'undefined' ? window : globalThis);
