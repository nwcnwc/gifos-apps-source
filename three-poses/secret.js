// Three Poses: what each copy does with secrets. No page code here, so the same steps run in tests.
// One Keeper per copy; call step() whenever the table changed and a few times a second.
//
//   the actor    locks a commitment when the turn opens, works out the word (nobody else can), and opens the
//                commitment when the taps are closed
//   a guesser    adds randomness to the deal, commits to every tap, opens all of them at the end, checks the reveal,
//                and objects if the taps shown under their name are not theirs
//   everyone     remembers what was sealed, and warns if any of it changes afterwards; works the board and the crossed-out
//                words out again; and asks whether every value, tap and objection was really sent by the player it names
(function (root) {
  'use strict';
  var TP = root.ThreePoses, Party = root.Party, S = Party.secrets, U = Party.util;
  var ASLEEP = 5000;      // no step for this long: this copy was not running and may have missed a reveal
  var CAUGHT_UP = 10000;  // awake and in touch this long: it knows the table again
  var ARRIVED = 2000;     // a new copy has read the table after this long
  var VOUCH_MS = 6000;    // how long a player's own signed row may lag behind the board that quotes it

  function Keeper(party) {
    this.p = party;
    this.deals = {};      // turn key -> { c, salt, nonce }, this copy's own
    this.taps = {};       // turn key -> [{ v, s, c }], this copy's own taps in order
    this.done = {};
    this.first = {};      // turn key -> did this copy see the turn before any tap stood under its player's name?
    this.saved = { w: [], b: [] };   // what this device has played tonight (the app loads and keeps it)
    this.seenSig = '';
    this.warn = null; this.warnKey = '';       // 'mine' | 'swap' | 'deal' | 'forged' | 'check'
    this.alarm = { n: 0, kind: '' };           // counts every warning raised, so a screen can show each one at once
    this.rec = null; this.recs = {};           // what this copy first saw of a turn (see seals()); all of them by commitment
    this.olds = [];                            // turns that are over, while a question about them is open
    this.lost = 0; this.eps = {};           // when it was last out of touch; everybody's key count at the last step
    this.fakes = {};                           // turns that nobody played: their points are not counted
    this.met = {};                             // everybody this copy has seen in the room
    this.said = null;                          // my own signed word on this turn: { key, c, r, p: [taps], o }
    this.tab = null; this.same = true;         // the table (name, scorekeeper) of the last step; is this still that table?
    this.log0 = '';
    this.chk = '';
    this.at = 0; this.woke = 0; this.slept = false;   // when it last ran, when it woke; whether a reveal may have passed unseen
    this.aud = null; this.idle = false; this.scoreWarn = false;   // this copy's own count of the points
  }
  var A = Keeper.prototype;
  A.once = function (k) { if (this.done[k]) return false; return (this.done[k] = true); };
  A.turn = function () { var b = this.p.view().board; return b && b.turn && b.phase !== 'lobby' && b.phase !== 'over' ? b.turn : null; };
  A.isActor = function () { var t = this.turn(); return !!(t && t.actor === this.p.view().me); };
  A.dealt = function () { var v = this.p.view(), b = v.board; return !!(b && b.players && b.players.indexOf(v.me) >= 0 && v.seated); };
  // My tap behind a commitment that stands on the board, or null if this copy did not make it.
  A.tapOf = function (key, c) { var l = this.taps[key] || [], i; for (i = 0; i < l.length; i++) if (l[i].c === c) return l[i]; return null; };
  // Are there taps under my name that this copy cannot open (made before a reload)?
  A.stale = function (t, me) { var p = t.picks[me], k; for (k in p || {}) if (!this.tapOf(t.key, p[k])) return true; return false; };

  A.step = function () {
    var v = this.p.view(), b = v.board, me = v.me, t, deal, k, o, mine, sig, w, sh, T = this.p.table || this.p, idle, eps = {};
    if (!b || !me) return;
    w = T.clk(); idle = b.phase === 'lobby' || b.phase === 'over';
    if (!this.at) { this.woke = w; this.lost = w - CAUGHT_UP + ARRIVED; }
    if (this.at && w - this.at > ASLEEP) { this.slept = true; this.woke = this.lost = w; if (this.rec) this.rec.nap = true; }
    // nobody else in the room, in the middle of a game: this copy lost its line, and a reveal may pass unseen
    if (!idle && !v.players.some(function (p) { return p.id !== me && p.here; })) { this.slept = true; this.lost = w; }
    if (!idle && !v.seated) this.lost = w;
    this.present = w - this.lost > CAUGHT_UP;
    this.at = w;
    v.players.concat(v.watchers || []).forEach(function (p) { this.met[p.id] = 1; }, this);
    this.table(b);
    if (idle && v.seated) {
      w = this.saved.w.filter(function (x) { return b.used.indexOf(x) < 0; });
      sh = this.saved.b.some(function (n, i) { return (n | 0) > (b.shown[i] | 0); });
      sig = b.gid + ':' + w.join() + ':' + (sh ? this.saved.b.join() : '');
      if ((w.length || sh) && sig !== this.seenSig) { this.seenSig = sig; this.p.send({ t: 'seen', w: w, b: this.saved.b }); }
    }
    this.audit(b);
    if (idle) { this.shelve(null); if (w - this.woke > CAUGHT_UP) this.slept = false; }
    this.olds = this.olds.filter(function (s) { return w <= s.till; });
    this.olds.forEach(function (s) { this.vouch(s.t, s, w); }, this);
    t = this.turn();
    if (!t) return;
    if (!(t.key in this.first)) this.first[t.key] = !t.picks[me] && b.phase !== 'open' && b.phase !== 'show';
    if (this.warnKey !== t.key) { this.warnKey = t.key; this.warn = null; this.chk = ''; }
    this.seals(b, t);
    v.players.forEach(function (p) { if (T.hasKey(p.id)) eps[p.id] = T.keyEpoch(p.id); });
    this.eps = eps;
    if (b.phase !== 'void') this.vouch(t, this.rec, w);
    if (t.actor === me) {
      deal = this.deals[t.key];
      if (b.phase === 'ready' && !t.commit && v.seated && !deal) {
        deal = this.deals[t.key] = S.commit();
        this.said = { key: t.key, c: deal.c, r: null, p: [], o: 0 }; this.tell();
        this.p.send({ t: 'commit', key: t.key, c: deal.c });
      }
      // the board holds a deal this copy has no secret for (the device restarted): give the turn up
      if (TP.holders(b).length && t.commit && (!deal || deal.c !== t.commit)) {
        if (this.once('ff' + t.key)) this.p.send({ t: 'forfeit', key: t.key });
        return;
      }
      if (b.phase === 'open' && !t.rv && deal && this.once('rv' + t.key)) this.p.send({ t: 'rv', key: t.key, salt: deal.salt, nonce: deal.nonce });
    } else if (b.players.indexOf(me) >= 0) {
      // my randomness for this deal, bound to the commitment I saw
      if (b.phase === 'ready' && t.commit && v.seated && !t.seeds[me] && this.once('sd' + t.key + t.commit)) {
        o = U.randId(16); this.say(t).r = o; this.tell();
        this.p.send({ t: 'seed', key: t.key, c: t.commit, r: o });
      }
      if ((b.phase === 'open' || b.phase === 'show') && t.picks[me] && !t.opened[me] && !this.stale(t, me) && this.once('op' + t.key)) {
        o = {};
        for (k in t.picks[me]) { mine = this.tapOf(t.key, t.picks[me][k]); o[k] = { v: mine.v, s: mine.s }; }
        this.p.send({ t: 'open', key: t.key, o: o });
      }
      // taps are shown under my name that this copy did not make (a page reloaded in mid-turn cannot tell, so it says nothing)
      if (b.phase === 'show' && this.first[t.key] && t.opened[me] && t.objected.indexOf(me) < 0 && this.stale(t, me) && this.once('ob' + t.key)) {
        this.raise('mine');
        this.say(t).o = 1; this.tell();
        this.p.send({ t: 'object', key: t.key });
      }
    }
    // everyone checks the reveal and the points for themselves, again whenever they change
    if (b.phase === 'show') {
      sig = JSON.stringify([t.commit, t.seeds, t.pub, t.out, t.rv, t.target, t.picks, t.opened, t.objected, t.gain]);
      if (sig !== this.chk) { this.chk = sig; if (!TP.check(t).ok && !this.warn) this.raise('check'); }
    }
  };

  A.raise = function (kind) {
    if (this.warn === kind || this.warn === 'mine') return;
    this.warn = kind; this.alarm = { n: this.alarm.n + 1, kind: kind };
  };

  // Is this the table of the step before? A table keeps its name for life. When a board with another name turns up, it
  // may be an older table of this room that this copy goes over to. But a scorekeeper does not get a new table in the
  // middle of a game, and another table does not hold a turn or a history this copy already knows: then it is the same
  // game with the name painted over, and nothing this copy remembers is forgotten.
  A.table = function (b) {
    var T = this.p.table || this.p, tb = T.board ? T.board.tb : '', sk = T.board ? T.board.sk : '', o = this.tab;
    var log = b.log && b.log.length ? JSON.stringify(b.log[0]) : '', c = b.turn && b.turn.commit;
    this.same = !o || o.tb === tb || o.sk === sk || !!(c && this.recs[c]) || (!!log && log === this.log0);
    this.tab = { tb: tb, sk: sk }; this.log0 = log;
  };

  // A sealed choice is worth nothing if it can be exchanged after the word is out, and the scorekeeper writes the board.
  // So every copy keeps what it first saw: the actor's commitment as soon as it stands, the board of words when it is
  // dealt, the taps of a pose once no tap can count for that pose any more. After that nothing may be added or exchanged.
  // Nothing may go missing either, except while a guesser can still say "forget my earlier taps" (their page was reloaded).
  // A copy that came later keeps what it finds, so it never accuses anybody of what it did not see.
  // The actor's commitment names the turn: a turn that comes back under another number or table name is still known.
  // Every turn begins with "ready", and it stays there until every guesser here has added a value. A copy that was at the
  // table all the while and finds a turn already past that did not see it dealt (skip): then the signed rows have to
  // show that it was. See vouch().
  A.seals = function (b, t) {
    var s = this.rec, ph = b.phase, bad = false, last, closed, deal, k, who, now;
    if (t.commit && this.recs[t.commit]) s = this.recs[t.commit];
    else if (!s || s.key !== t.key || !this.same) {
      s = { key: t.key, commit: null, deal: null, taps: {}, whole: this.present || (ph === 'ready' && !t.pub), had: this.present ? {} : U.clone(t.seeds), born: this.present || !t.commit, here: this.present, skip: this.present && (ph !== 'ready' || !!t.pub), used: U.clone(b.used), shown: U.clone(b.shown), nap: false, vows: {}, keys: this.present ? Object.assign({}, this.eps) : {}, wait: {}, bad: {} };
    }
    if (this.rec !== s) this.shelve(s);
    if (ph === 'void') return;
    if (s.key !== t.key) bad = true;
    if (!s.commit) { s.commit = t.commit; if (t.commit) this.recs[t.commit] = s; } else if (t.commit !== s.commit) bad = true;
    deal = t.pub ? JSON.stringify([t.pub, t.board, t.out]) : null;
    if (!s.deal) {
      s.deal = deal;
      // The board and the crossed-out words follow from everybody's values and from what was played before the deal, as
      // this copy saw it before any value was known. Nobody picks them, the scorekeeper neither.
      if (deal && s.whole && !s.skip && (t.pub !== S.publicValue(t.seeds) || t.board !== TP.pickBoard(t.pub, s.shown) || JSON.stringify(t.out) !== JSON.stringify(TP.crossed(t.board, s.used)))) this.raise('deal');
    } else if (deal !== s.deal) bad = true;
    closed = ph === 'open' || ph === 'show';
    last = closed ? TP.POSES : ph === 'last' ? TP.POSES - 1 : t.k - 2;      // taps up to this pose are final
    for (k = 1; k <= last; k++) {
      now = {};
      for (who in t.picks) if (t.picks[who][k]) now[who] = t.picks[who][k];
      if (s.taps[k]) {
        for (who in now) if (now[who] !== s.taps[k][who]) bad = true;
        for (who in s.taps[k]) if (!now[who]) { if (closed) bad = true; else delete s.taps[k][who]; }
      } else s.taps[k] = now;
    }
    if (bad) this.raise('swap');
    s.t = t; s.players = b.players;
  };

  // On to another turn. What was claimed in the one before is still asked about for a while.
  A.shelve = function (s) {
    if (this.rec) this.olds.push(Object.assign({}, this.rec, { till: this.at + VOUCH_MS + 1000, late: true }));
    this.rec = s;
  };

  // My own word on this turn, in a row that only this device can sign: my commitment if I am the actor, the value I added, my taps (commitments), whether I
  // objected. It stays until the next turn, so everybody can compare it with what the board says in my name.
  A.say = function (t) {
    if (!this.said || this.said.key !== t.key || this.said.c !== t.commit) this.said = { key: t.key, c: t.commit, r: null, p: [], o: 0 };
    return this.said;
  };
  A.main = function () { return (this.p.table || this.p).main || 'table'; };
  A.tell = function () { this.p.put(this.main(), 'vow:' + this.p.view().me, this.said); };

  // The scorekeeper writes the board, but it cannot sign for anybody else. Without this it could add a value of its own
  // choice in another player's name until the draw gives the word it wants, tap and object in somebody's name, or write
  // down a whole turn that nobody played. A turn needs the actor's own commitment and at least one guesser's value.
  // Only a copy that was there when the turn began judges, and only players whose key it holds and whose device did not
  // restart meanwhile. The rows travel apart, so a claim gets VOUCH_MS to be confirmed.
  A.vouch = function (t, s, now) {
    var me = this.p.view().me, T = this.p.table || this.p, self = this, players = s.players || [], id, k;
    if (!t || !s.whole || s.nap || now - s.heardAt < 300) return;
    s.heardAt = now;
    function heard(pid) {
      var h = s.vows[pid] || (s.vows[pid] = { r: {}, p: {}, c: false, o: false }), v = pid === me ? self.said : T.get(self.main(), 'vow:' + pid);
      if (v && v.key === t.key && v.c === t.commit) {
        if (typeof v.r === 'string') h.r[v.r] = 1;
        if (Array.isArray(v.p)) v.p.forEach(function (c) { if (typeof c === 'string') h.p[c] = 1; });
        h.c = true;
        if (v.o) h.o = true;
      }
      if (pid !== me) T.recent(pid).forEach(function (e) {
        if (e.key !== t.key) return;
        if (e.t === 'commit' && e.c === t.commit) h.c = true;
        if (e.t === 'seed' && e.c === t.commit && typeof e.r === 'string') h.r[e.r] = 1;
        if (e.t === 'pick' && typeof e.c === 'string') h.p[e.c] = 1;
        if (e.t === 'object') h.o = true;
      });
      return h;
    }
    function claim(pid, kind, value) {
      var tag = pid + '|' + kind + '|' + value, h, ok;
      if (s.bad[tag]) return;
      if (kind !== 'o' && ((kind !== 'c' && pid === t.actor) || players.indexOf(pid) < 0)) ok = false;
      else if (pid !== me && self.met[pid]) {
        if (!T.hasKey(pid)) { if (!s.here) return; }      // somebody in the meeting who does not have the game open cannot play
        else if (s.keys[pid] == null) s.keys[pid] = T.keyEpoch(pid);
        else if (s.keys[pid] !== T.keyEpoch(pid)) return;
      }
      if (ok !== false) { h = heard(pid); ok = kind === 'r' ? h.r[value] === 1 : kind === 'p' ? h.p[value] === 1 : kind === 'c' ? h.c : h.o; }
      if (ok) { delete s.wait[tag]; return; }
      if (!s.wait[tag]) s.wait[tag] = now;
      if (pid === me || now - s.wait[tag] >= VOUCH_MS) { s.bad[tag] = 1; if (s.skip) self.fakes[t.key] = 1; self.raise('forged'); }
    }
    players.forEach(function (pid) { if (pid !== me && T.hasKey(pid)) { if (s.keys[pid] == null) s.keys[pid] = T.keyEpoch(pid); heard(pid); } });
    if (t.commit && s.born) claim(t.actor, 'c', t.commit);
    if (t.pub && !Object.keys(t.seeds).length) claim('', 'r', '');
    for (id in t.seeds) if (s.had[id] !== t.seeds[id]) claim(id, 'r', t.seeds[id]);      // (had: values from before this copy came)
    for (id in t.picks) if (id !== me) for (k in t.picks[id]) claim(id, 'p', t.picks[id][k]);     // my own taps: see step()
    if (!s.late) (t.objected || []).forEach(function (pid) { claim(pid, 'o', 1); });
  };

  // Every copy keeps its own count: a game starts at 0 for everyone, and scores can only grow by the points of a reveal
  // this copy has seen, of a turn that was really played. When the board says otherwise for a while, the player is told (scoreWarn). Only a copy that did not
  // see the beginning (it came later, slept, or came over from another table) goes on from the scores it finds.
  A.audit = function (b) {
    var a = this.aud, t = b.turn, showing = b.phase === 'show' && t && t.gain, id, k, want = {}, bad = false, fresh = false, zero;
    if (!this.same) { a = this.aud = null; this.idle = false; }
    if (!b.scores) { this.aud = null; this.idle = true; return; }
    if (!a || a.gid !== b.gid) {
      zero = !!a || this.idle;
      a = this.aud = { gid: b.gid, base: {}, seen: {}, off: 0 };
      if (!zero) for (id in b.scores) a.base[id] = (b.scores[id] | 0) - (showing ? (t.gain[id] | 0) : 0);
      this.scoreWarn = false; this.idle = false;
    }
    if (showing) { fresh = !a.seen[t.key]; a.seen[t.key] = U.clone(t.gain); }
    for (id in a.base) want[id] = a.base[id];
    for (k in a.seen) if (!this.fakes[k]) for (id in a.seen[k]) want[id] = (want[id] | 0) + (a.seen[k][id] | 0);
    for (id in b.scores) if ((b.scores[id] | 0) !== (want[id] | 0)) bad = true;
    if (this.slept) {
      // a reveal went by while this copy was asleep: it cannot check that one, so it goes on from the board
      if (bad) { k = this.scoreWarn; this.slept = false; this.aud = null; this.audit(b); this.scoreWarn = k; return; }
      if (fresh) this.slept = false;      // it was awake for this one, and the scores fit
    }
    if (t && t.key !== b.gid + '.' + t.no) bad = true;      // the turn belongs to another game than the board says
    a.off = bad ? a.off + 1 : 0;
    if (a.off >= 8) this.scoreWarn = true;
  };

  // The actor's word: { i, text }. Null for everyone else, and before the deal is done.
  A.word = function () {
    var t = this.turn(), deal = t && this.isActor() ? this.deals[t.key] : null, i;
    if (!deal || t.board === null || deal.c !== t.commit) return null;
    i = TP.target(deal.nonce, t.pub, t.out);
    return { i: i, text: TP.words(t.board)[i] || '' };
  };
  // Can I tap a word now? '' when yes, else why not: 'phase' | 'actor' | 'watch'.
  A.cannotTap = function () {
    var t = this.turn();
    if (!t || !TP.window(this.p.view().board)) return 'phase';
    return this.isActor() ? 'actor' : this.dealt() ? '' : 'watch';
  };
  // Tap word i. Only a commitment leaves this device until all poses are over.
  A.tap = function (i) {
    var v = this.p.view(), t = this.turn(), a, l;
    i = i | 0;
    if (this.cannotTap() || i < 0 || i > 11 || t.out.indexOf(i) >= 0 || i === this.choice()) return false;
    a = S.commitValue(TP.pickValue(t.key, v.me, i));
    l = this.taps[t.key] || (this.taps[t.key] = []);
    l.push({ v: i, s: a.salt, c: a.c });
    this.say(t).p.push(a.c); if (this.said.p.length > 60) this.said.p.shift();
    this.tell();
    this.p.send(this.stale(t, v.me) ? { t: 'pick', key: t.key, k: TP.window(v.board), c: a.c, fresh: 1 } : { t: 'pick', key: t.key, k: TP.window(v.board), c: a.c });
    return true;
  };
  // I am sure of my word: nobody has to wait for me.
  A.isSure = function () { var t = this.turn(); return !!(t && t.sure && t.sure[this.p.view().me]); };
  A.sure = function () {
    var t = this.turn();
    if (this.cannotTap() || this.choice() === null || !this.heard() || this.isSure()) return false;
    this.p.send({ t: 'sure', key: t.key });
    return true;
  };
  // My choice now (0..11), or null. It is my last tap, whether or not the board has it yet.
  A.choice = function () { var t = this.turn(), l = t && this.taps[t.key]; return l && l.length ? l[l.length - 1].v : null; };
  // Since which pose have I held my choice? 0 when I have none. Taps still on their way count for the pose of now.
  A.since = function () {
    var t = this.turn(), me = this.p.view().me, l = t && this.taps[t.key], p, k, o = {}, m, line, on = false;
    if (!l || !l.length) return 0;
    p = t.picks[me] || {};
    for (k = 1; k <= TP.POSES; k++) if (p[k] && (m = this.tapOf(t.key, p[k]))) { o[k] = { v: m.v }; if (m === l[l.length - 1]) on = true; }
    if (!on) o[TP.window(this.p.view().board) || TP.POSES] = { v: l[l.length - 1].v };
    line = TP.line(o);
    return line.since;
  };
  // Does the board have my last tap? A tap that is still on its way counts only from when it arrives.
  A.heard = function () {
    var t = this.turn(), l = t && this.taps[t.key], p = t && t.picks[this.p.view().me], k;
    if (!l || !l.length) return true;
    for (k in p || {}) if (p[k] === l[l.length - 1].c) return true;
    return false;
  };
  A.lostTaps = function () { var t = this.turn(), me = this.p.view().me; return !!(t && t.picks[me] && !(this.taps[t.key] || []).length); };
  A.go = function () { var t = this.turn(); if (t && this.isActor()) this.p.send({ t: 'go', key: t.key }); };
  A.next = function () { var t = this.turn(); if (t && this.isActor()) this.p.send({ t: 'next', key: t.key }); };
  // For tests: this copy's own secrets only, and only while they are secret.
  A.mine = function () {
    var b = this.p.view().board, t = this.turn(), w, c;
    if (!t || t.board === null || b.phase === 'show' || b.phase === 'void') return null;
    if (this.isActor()) { w = this.word(); return !w || this.done['rv' + t.key] ? null : { word: w.text, index: w.i, options: TP.words(t.board) }; }
    c = this.choice();
    return c === null || this.done['op' + t.key] ? null : { pick: c, options: TP.words(t.board) };
  };
  TP.Keeper = Keeper;
})(typeof window !== 'undefined' ? window : globalThis);
