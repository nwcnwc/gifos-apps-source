// Too Close: what each copy does with secrets. No page code here, so the same steps run in tests.
// One Keeper per copy; call step() whenever the table changed and a few times a second.
//
//   every player   offers one picture: the names stay on this device, a salted commitment goes to the table;
//                  commits to each guess on the board and seals the words to the owner; checks every reveal;
//                  opens a guess of its own when the list says something false about it
//                  keeps the pictures it was shown in memory, for the wall on the final screen
//   the owner      puts out the crop for the current step and nothing wider, matches the guesses, and opens
//                  the commitment when the look is over
(function (root) {
  'use strict';
  var TC = root.TC, Party = root.Party, S = Party.secrets;
  var LIVE = 'live';   // fast rows: sealed guesses
  var CROP = 'crop';   // the one crop on show
  TC.EARLY_MS = 3000;  // the board of a slow connection may run this far ahead of the owner's own clock

  // o.now()   the time in ms (tests pass their own)
  // o.auto()  called near the end of the setup when this player has no picture yet: pick one for them
  function Keeper(party, o) {
    o = o || {};
    this.p = party; this.auto = o.auto || null;
    this.now = o.now || function () { return Date.now(); };
    this.photo = null;          // { g, c, salt, names, crop(step) -> text, at: [x, y] where the close-up starts }
    this.pics = {};             // turn key -> { s: { step: picture text }, at }: what this copy was shown in this game
    this.queue = []; this.lastAt = -1e9; this.wants = 0;
    this.key = null; this.judged = {}; this.guesses = []; this.done = {}; this.epoch = null; this.ghosted = false; this.bad = null;
    this.mem = { gid: null, no: 0, at: 0, awake: 0, gap: 0, rev: '', revAt: 0, began: 0, sk: null, place: 0, live: false, players: [], turns: {}, log: {}, mine: null };
    this.offered = {}; this.sent = {}; this.mineC = {}; this.openAt = 0; this.dealt = [];
    // Guess numbers only ever go up, also across a restart of this device: the owner skips numbers it has seen.
    this.gn = Math.floor((o.now ? o.now() : Date.now()) / 1000);
    this.shown = 0; this.warn = null; this.alarm = ''; this.gid = null;
  }
  var A = Keeper.prototype;
  A.board = function () { return this.p.view().board; };
  A.isOwner = function () { var v = this.p.view(), b = v.board; return !!(b && b.turn && b.turn.owner === v.me); };
  // My picture for this game. names: every accepted name; crop(step) gives the picture text for a step.
  A.offer = function (names, crop, at) {
    var v = this.p.view(), b = v.board, c;
    names = TC.cleanNames(names);
    if (!b || !names || b.phase === 'lobby' || b.phase === 'over' || !v.seated) return false;
    if (b.phase !== 'setup' && this.photo && this.photo.g === b.gid) return false;
    c = S.commitValue(TC.bound(b.gid, v.me, names));
    this.photo = { g: b.gid, c: c.c, salt: c.salt, names: names, crop: crop, at: at || [0.5, 0.5] };
    this.offered[c.c] = this.photo;
    this.p.send({ t: 'ready', g: b.gid, c: c.c });
    return true;
  };
  A.hasPhoto = function () { var b = this.board(); return !!(b && this.photo && this.photo.g === b.gid); };

  A.step = function () {
    var v = this.p.view(), b = v.board, me = v.me, t, self = this;
    if (!b || !me) return;
    if (this.gid !== b.gid) {
      // a new game: every key is taken as it is, and the old picture is forgotten
      if (this.p.trust) this.p.trust();
      this.gid = b.gid; this.offered = {}; this.sent = {}; this.pics = {}; this.wants = 0; this.wantAt = 0;
      if (this.photo && this.photo.g !== b.gid) this.photo = null;
    }
    // the scores must add up from the facts on the board; say so for as long as they do not
    this.alarm = b.phase === 'lobby' ? '' : TC.audit(b);
    this.remember(v, b);
    if (!this.alarm && this.bad && !(this.bad.why === 'name' && b.phase === 'look' && b.turn && b.turn.key === this.bad.k)) this.alarm = this.bad.why;
    if (this.born === undefined) this.born = b.turn ? b.turn.key : '';
    if (b.phase === 'lobby') { this.pics = {}; return; }
    if (b.phase === 'over') { this.overStep(v, b); return; }
    // the table says I offered a picture and this copy holds none: the device restarted. Give the picture up.
    var said = b.ready[me] || (b.turn && b.turn.owner === me && !b.turn.done && b.turn.c);
    if (said && !this.hasPhoto() && !this.done['ff' + b.gid + said]) {
      this.done['ff' + b.gid + said] = 1;
      this.p.send({ t: 'forfeit', key: b.turn ? b.turn.key : null });
      this.gave = b.gid;
    }
    // the game began while a changed picture was still on its way: the one on the board is played
    if (said && b.phase !== 'setup' && this.offered[said]) this.photo = this.offered[said];
    if (b.phase === 'setup' && this.auto && v.seated && b.players.indexOf(me) >= 0 && !b.ready[me] && !this.hasPhoto() &&
        v.msLeft > 0 && v.msLeft < 6000 && !this.done['auto' + b.gid]) {
      this.done['auto' + b.gid] = 1;
      this.auto();
    }
    t = b.turn;
    if ((t ? t.key : null) !== this.key) {
      // a new turn: forget the last one, and take my rows off the table
      if (this.cropRow) { this.p.del(CROP, 'crop:' + me); this.cropRow = false; }
      if (this.guessRow) { this.p.del(LIVE, 'g:' + me); this.guessRow = false; }
      this.key = t ? t.key : null; this.openAt = this.now(); this.dealt = t ? b.players.slice() : []; this.judged = {}; this.guesses = []; this.queue = []; this.shown = 0; this.warn = null; this.ghosted = false;
      // Each picture is guessed under the key its owner has when the turn opens. An owner whose device restarted
      // and who then picked a picture again is taken at that key; a key that changes during the turn is not.
      // Somebody using a stolen name gains nothing here: without the salt the picture cannot be opened or scored.
      if (t && this.p.trust && t.owner !== me && this.p.hasKey(t.owner)) this.p.trust(t.owner);
      this.epoch = t ? this.p.keyEpoch(t.owner) : null;
    }
    if (!t) return;
    this.keep(t);
    this.pump();
    // the turn was seen before the owner's key: take the first key that comes
    if (this.epoch < 0 && this.p.hasKey(t.owner)) { this.p.trust(t.owner); this.epoch = this.p.keyEpoch(t.owner); }
    if (t.owner === me) this.ownerStep(v, b, t);
    else if (b.players.indexOf(me) >= 0) this.guesserStep(v, b, t);
    // everyone checks the reveal for themselves
    if (b.phase === 'result' && t.ok && t.rv && !this.done['chk' + t.key]) {
      this.done['chk' + t.key] = 1;
      if (!S.checkValue(t.c, t.rv.salt, TC.bound(t.key, t.owner, t.rv.names))) this.warn = 'check';
    }
    void self;
  };

  // What this copy has seen of the board, kept as long as it runs. An honest scorekeeper never takes back what it has
  // published: the phases only go forward, a locked name and a listed guess do not change, a name is opened once, a
  // player has one turn in a game, a finished turn stays as it was logged, and a new game starts from the final screen.
  // If the board says otherwise, `bad` stays set until the next game that begins properly. After a change of
  // scorekeeper the board may be a step older; what depends on that is not compared across the change.
  function num(key) { return +String(key).split('.')[1]; }
  function place(b) {
    var t = b.turn, n = (b.no | 0) * 20;
    return b.phase === 'lobby' ? 2e6 : b.phase === 'over' ? 1e6 : !t ? 0 : b.phase === 'look' ? n + t.step : n + (t.done ? 11 : 10);
  }
  A.flag = function (why) { var t = this.board().turn; if (!this.bad) this.bad = { why: why, k: t ? t.key : '' }; };
  A.remember = function (v, b) {
    var m = this.mem, t = b.turn, now = this.now(), self = this, x, k, at = place(b), same, n = 0;
    function bad(why) { self.flag(why); }
    // a device that slept may have missed the final screen, and first sees an old board when it wakes
    if (now - m.at > 3000) m.awake = m.gap = now;
    m.at = now;
    // a running clock brings a new board every 10 s at least: a longer silence means that the connection stood still
    if (m.rev !== v.term + '.' + v.rev) { if (now - m.revAt > 12000) m.gap = now; m.rev = v.term + '.' + v.rev; m.revAt = now; }
    if (m.gid !== b.gid) {
      if (!(m.live && now - m.awake > 15000)) this.bad = null;
      else bad('scores');
      m.gid = b.gid; m.no = 0; m.turns = {}; m.log = {}; m.mine = null; m.sk = null; m.began = b.phase === 'setup' ? now : 0;
    }
    same = m.sk === v.scorekeeper;
    if (b.phase === 'lobby') this.bad = null;
    if (same && at < m.place) bad('scores');
    m.sk = v.scorekeeper; m.place = at;
    m.live = b.phase === 'setup' || b.phase === 'look' || (b.phase === 'result' && b.order.length > 0);
    if (b.phase === 'lobby') return;
    if (same && m.no && (m.players || []).some(function (id) { return b.players.indexOf(id) < 0; })) bad('scores');
    m.players = b.players.slice();
    if ((b.no | 0) < m.no) {
      // the board of a new scorekeeper can be a step older; but not from before a name that was already shown
      for (k in m.turns) if (num(k) > b.no) { if (m.turns[k].open) bad('scores'); delete m.turns[k]; }
      for (k in m.log) if (num(k) >= b.no) delete m.log[k];
    }
    m.no = b.no | 0;
    if (t) {
      x = m.turns[t.key];
      if (x && !same && !x.open && x.o !== t.owner) { delete m.turns[t.key]; x = null; }
      if (!x) {
        for (k in m.turns) if (m.turns[k].o === t.owner) bad('scores');
        x = m.turns[t.key] = { o: t.owner, c: t.c, open: 0, at: now, g: null, step: 0, end: false };
      }
      if (x.o === t.owner && x.c !== t.c) bad('name');
      if (x.open && !t.rv) bad('scores');
      if (t.ok && t.rv) x.open = 1;
      // the guesses on the board: none changes or vanishes, none is put in for an earlier step, none after the look
      if (!same) { x.g = null; x.end = false; }
      var had = x.g, all = {};
      for (k in t.g) t.g[k].forEach(function (e) {
        var id = k + ':' + e[0];
        all[id] = [e[1], e[2]]; n++;
        if (had && (had[id] ? had[id][0] !== e[1] || had[id][1] !== e[2] : x.end || e[1] < x.step - 1)) bad('scores');
      });
      if (had && Object.keys(had).some(function (id) { return !all[id]; })) bad('scores');
      x.g = all; x.step = t.step; x.end = x.end || b.phase === 'result';
      if (t.owner === v.me) this.vouch(v, t.key);
    }
    (b.log || []).forEach(function (e) {
      var s = JSON.stringify(e), mine = m.mine, h, x, p;
      if (!e) return;
      if (m.log[e.k] === undefined) {
        m.log[e.k] = s;
        x = m.turns[e.k]; p = num(e.k) === 1 ? m.began : (m.turns[b.gid + '.' + (num(e.k) - 1)] || {}).at;
        // a turn that counted although this copy, here all the time, never saw it, or that was somebody else's
        if (x ? x.o !== e.o : e.v && p && p > m.gap) bad('scores');
        // points without a guess that was on the board when the look ended
        if (x && x.end && e.v && (e.h || []).some(function (y) { for (var id in x.g) if (id.slice(0, id.lastIndexOf(':')) === y[0] && x.g[id][0] === y[1]) return false; return true; })) bad('scores');
        if (x && x.end && e.v && e.o === v.me && !self.vouched(v, e)) bad('scores');
        if (!mine || mine.k !== e.k || !e.v) return;
        // my own guesses in it: a right one that is missing, or a hit I never had
        h = (e.h || []).filter(function (y) { return y[0] === v.me; })[0];
        if (mine.s ? !h || h[2] || h[1] > mine.s : h && !h[2]) bad('scores');
      } else if (m.log[e.k] !== s) bad('scores');
    });
    for (k in m.log) if (!(b.log || []).some(function (e) { return e && e.k === k; })) bad('scores');
  };
  // For my own picture: what this device answered, which misses it counted, and which guesses their owners opened.
  A.vouch = function (v, key) {
    var s = this.sent[key] || (this.sent[key] = { v: {}, acc: {}, right: {} }), x = this.mem.turns[key], self = this, id;
    this.p.recent(v.me).forEach(function (e) {
      if (!e || e.key !== key) return;
      if (e.t === 'v') s.v[e.to + ':' + e.n] = e.r === 'hit' ? { hit: true } : { text: TC.cleanText(e.text) };
      if (e.t === 'accept') s.acc[e.to] = 1;
    });
    if (!x || !x.g) return s;
    function right(id, n) { var g = x.g[id + ':' + n]; if (g && !(s.right[id] <= g[0])) s.right[id] = g[0]; }
    for (id in s.v) if (s.v[id].hit) right(id.slice(0, id.lastIndexOf(':')), id.slice(id.lastIndexOf(':') + 1));
    if (x.open && this.hasPhoto()) this.board().players.forEach(function (id) {
      if (id !== v.me) self.p.recent(id).forEach(function (e) {
        var g = e && e.t === 'open' && e.key === key && x.g[id + ':' + e.n];
        if (g && TC.opens(g[1], key, id, e.salt, e.text) && TC.match(self.photo.names, e.text) === 'hit') right(id, e.n);
      });
    });
    return s;
  };
  // Is every hit logged for my picture one that this device called right or counted, or that the guesser proved?
  A.vouched = function (v, e) {
    if (!this.hasPhoto() || !this.done['rv' + e.k]) return true;
    var s = this.vouch(v, e.k);
    return (e.h || []).every(function (y) { return y[2] ? s.acc[y[0]] : s.right[y[0]] === y[1]; });
  };

  // Remember each crop of this turn as it is shown. Nothing is saved: a new game or a reload forgets them.
  A.keep = function (t) {
    var c = this.crop(), e;
    if (!c) return;
    e = this.pics[t.key] || (this.pics[t.key] = { s: {}, at: null });
    e.s[c.s] = c.img;
    if (c.s === TC.STEPS && Array.isArray(c.at)) e.at = [+c.at[0], +c.at[1]];
  };
  // The final screen. A copy that was not here for every picture (it joined late, or restarted) asks once or
  // twice; the owner of such a picture, if still here, puts the whole picture out again.
  A.overStep = function (v, b) {
    var self = this, me = v.me, now = this.now(), lack, mine, asked;
    if (this.key !== 'over') {
      if (this.cropRow) { this.p.del(CROP, 'crop:' + me); this.cropRow = false; }
      if (this.guessRow) { this.p.del(LIVE, 'g:' + me); this.guessRow = false; }
      this.key = 'over'; this.queue = []; this.guesses = []; this.wantAt = now + 1500;
    }
    lack = (b.log || []).filter(function (e) { return e && e.v && !(self.pics[e.k] && self.pics[e.k].s[TC.STEPS]); });
    lack.forEach(function (e) {
      var row = self.p.get(CROP, 'crop:' + e.o), x;
      if (!row || row.key !== e.k || row.s !== TC.STEPS || typeof row.img !== 'string') return;
      x = self.pics[e.k] || (self.pics[e.k] = { s: {}, at: null });
      x.s[TC.STEPS] = row.img; if (Array.isArray(row.at)) x.at = [+row.at[0], +row.at[1]];
    });
    if (lack.length && this.wants < 2 && now >= this.wantAt) {
      this.wants++; this.wantAt = now + 8000;
      this.p.send({ t: 'want', k: lack.map(function (e) { return e.k; }) });
    }
    if (!this.hasPhoto() || this.cropRow) return;
    mine = (b.log || []).filter(function (e) { return e && e.v && e.o === me && self.done['rv' + e.k]; })[0];
    asked = mine && (v.players || []).some(function (p) {
      return p.id !== me && self.p.recent(p.id).some(function (e) { return e && e.t === 'want' && Array.isArray(e.k) && e.k.indexOf(mine.k) >= 0; });
    });
    if (!asked) return;
    var img = this.photo.crop ? this.photo.crop(TC.STEPS) : null;
    if (img) { this.p.put(CROP, 'crop:' + me, { key: mine.k, s: TC.STEPS, img: img, at: this.photo.at }); this.cropRow = true; }
  };

  // Is the look really over? The board alone does not decide that: its keeper may be playing for the name. Either this
  // device has seen the time of all five steps go by, or it has itself called a guess right for everybody who guesses.
  A.lookOver = function (v, b, t) {
    var s = this.sent[t.key], self = this, left;
    if (this.now() - this.openAt >= TC.STEPS * TC.STEP_MS - TC.EARLY_MS) return true;
    left = (v.players || []).filter(function (p) { return p.here && p.id !== v.me && (b.players.indexOf(p.id) >= 0 || self.dealt.indexOf(p.id) >= 0); });
    return !!s && left.length > 0 && left.every(function (p) { return s.right[p.id]; });
  };
  A.ownerStep = function (v, b, t) {
    var ph = this.photo, self = this, me = v.me, want, img, s = this.sent[t.key];
    if (!ph) return;
    if (ph.c !== t.c) { if (!this.offered[t.c] && this.gave !== b.gid) this.flag('name'); return; }
    if (t.foul === 'commit' && S.checkValue(t.c, ph.salt, TC.bound(t.key, me, ph.names))) this.flag('scores');
    // my answers must stand on the board as this device gave them
    if (b.phase === 'look' && s) {
      b.players.forEach(function (id) { (t.g[id] || []).forEach(function (x) { var y = s.v[id + ':' + x[0]]; if (x[3] && (!y || !!y.hit !== (x[3] === 2))) self.flag('scores'); }); });
      t.miss.forEach(function (m) { var y = s.v[m.id + ':' + m.n]; if (!y || y.text !== m.text) self.flag('scores'); });
    }
    // the crop for this step, and never a wider one, also when the board runs ahead of the time; the whole picture
    // once the look is over
    if (b.phase === 'look') want = Math.min(t.step, 1 + Math.floor((this.now() - this.openAt + TC.EARLY_MS) / TC.STEP_MS));
    else want = b.phase === 'result' && !t.gone && (t.done || this.lookOver(v, b, t)) ? TC.STEPS : 0;
    if (want && this.shown !== want) {
      img = ph.crop ? ph.crop(want) : null;
      if (img) { this.shown = want; this.p.put(CROP, 'crop:' + me, want === TC.STEPS ? { key: t.key, s: want, img: img, at: ph.at } : { key: t.key, s: want, img: img }); this.cropRow = true; }
    }
    if (b.phase === 'look') {
      // Only guesses the board lists are answered, a few of each player at a time, and again if the answer got lost:
      // so nobody can push another player's guess out of the line.
      b.players.forEach(function (id) {
        var row, now = self.now(), left = 6;
        if (id === me || t.hits.some(function (h) { return h.id === id; })) return;
        (t.g[id] || []).some(function (x) {
          var at = self.judged[id + ':' + x[0]], g, open, r, e;
          if (x[3]) return false;
          if (at !== undefined && now - at < TC.AFTER_MS) return self.judged[id + ':hit'] === x[0];
          row = row || self.p.get(LIVE, 'g:' + id);
          if (!row || row.key !== t.key || !Array.isArray(row.list)) return true;
          g = row.list.filter(function (y) { return y && y.n === x[0]; })[0];
          if (!g) return false;
          if (left-- <= 0) return true;
          self.judged[id + ':' + x[0]] = now;
          open = self.p.open(id, g.b);
          if (!open || !TC.opens(x[2], t.key, id, open.k, open.g)) return false;    // not the words they are bound to: no answer
          r = TC.match(ph.names, open.g); e = { t: 'v', key: t.key, to: id, n: x[0], r: r === 'hit' ? 'hit' : 'no' };
          if (r !== 'hit') { e.text = open.g; if (r === 'near') e.near = 1; }
          self.p.send(e);
          if (r === 'hit') self.judged[id + ':hit'] = x[0];
          return r === 'hit';
        });
      });
    }
    if (b.phase === 'result' && !t.done && !this.done['rv' + t.key] && this.lookOver(v, b, t)) {
      this.done['rv' + t.key] = 1;
      this.p.send({ t: 'reveal', key: t.key, salt: ph.salt, names: ph.names });
    }
  };
  // The owner counts a near miss as right.
  A.accept = function (id, n) {
    var b = this.board(), t = b && b.turn, m;
    if (!t || !this.isOwner() || b.phase !== 'result' || !t.ok) return false;
    m = t.miss.filter(function (x) { return x.id === id && x.n === n; })[0];
    if (!m || !TC.countable(t, m)) return false;
    this.p.send({ t: 'accept', key: t.key, to: id, n: n });
    return true;
  };

  A.guesserStep = function (v, b, t) {
    var self = this, me = v.me, hit = t.hits.filter(function (h) { return h.id === me; })[0], got, open, fresh;
    // Under my name the board lists only what I sent, and what the scorekeeper has taken in during the look is listed
    if (t.key !== this.born && (t.g[me] || []).some(function (x) { return !self.mineC[x[2]]; })) this.flag('scores');
    fresh = this.board();      // a guess that went out a moment ago may be on it already
    if (fresh.phase === 'look' && fresh.turn.key === t.key && !hit && !fresh.turn.hits.some(function (h) { return h.id === me; }) && this.guesses.length) {
      got = this.p.recent(me); open = this.p.pending(me);
      this.guesses.forEach(function (g) {
        function it(e) { return e.t === 'g' && e.key === t.key && e.n === g.n; }
        if (!TC.entry(fresh.turn, me, g.n) && got.some(it) && !open.some(it)) self.flag('scores');
      });
    }
    // the owner's answers to my guesses, read as soon as they are written, or from the board
    if (this.guesses.some(function (g) { return !g.r; })) {
      this.p.recent(t.owner).forEach(function (e) {
        if (!e || e.t !== 'v' || e.to !== me || e.key !== t.key) return;
        self.guesses.forEach(function (g) { if (g.n === e.n && !g.r && (e.r === 'hit' || e.r === 'no')) g.r = e.r === 'hit' ? 'hit' : e.near ? 'near' : 'no'; });
      });
      this.guesses.forEach(function (g) {
        var x = g.r ? null : TC.entry(t, me, g.n);
        if (x && x[3]) g.r = x[3] === 2 ? 'hit' : t.miss.some(function (m) { return m.id === me && m.n === g.n && m.near; }) ? 'near' : 'no';
      });
    }
    if (b.phase !== 'result' || !t.ok || !t.rv || t.gone) return;
    if (t.key !== this.born) {
      this.mem.mine = { k: t.key, s: 0 };
      this.guesses.forEach(function (g) {
        var x = TC.entry(t, me, g.n);
        if (x && TC.match(t.rv.names, g.text) === 'hit' && (!self.mem.mine.s || x[1] < self.mem.mine.s)) self.mem.mine.s = x[1];
      });
    }
    // After the reveal: is the list right about my guesses? If not, open the one it is wrong about.
    this.guesses.forEach(function (g) {
      var x = TC.entry(t, me, g.n), why = '';
      if (!x || self.done['op' + t.key + g.n]) return;
      if (TC.match(t.rv.names, g.text) === 'hit') {
        if (x[3] === 1) why = 'denied';
        else if (!hit || hit.acc || hit.s > x[1]) why = 'late';     // never answered: a slow connection, or held back
      } else if (x[3] === 2) why = 'ghost';
      else if (x[3] === 1 && t.miss.concat(t.fun || []).some(function (m) { return m.id === me && m.n === g.n && m.text !== g.text; })) why = 'words';
      if (!why) return;
      self.done['op' + t.key + g.n] = 1;
      if (why !== 'late') self.warn = why;
      self.p.send({ t: 'open', key: t.key, n: g.n, salt: g.salt, text: g.text });
    });
    // A hit with no guess of mine behind it cannot come from the rules, only from a scorekeeper that writes false lists
    if (hit && !hit.acc && !this.guesses.length && t.key !== this.born && !this.ghosted) { this.ghosted = true; this.warn = 'ghost'; }
  };
  A.gotIt = function () {
    var v = this.p.view(), t = v.board && v.board.turn;
    return !!(t && (t.hits.some(function (h) { return h.id === v.me; }) || this.guesses.some(function (g) { return g.r === 'hit'; })));
  };
  // Can I guess now? '' when yes, else why not: 'phase' | 'owner' | 'watch' | 'got' | 'key'.
  A.cannotGuess = function () {
    var v = this.p.view(), b = v.board, t = b && b.turn;
    if (!t || b.phase !== 'look') return 'phase';
    if (t.owner === v.me) return 'owner';
    if (b.players.indexOf(v.me) < 0 || !v.seated) return 'watch';
    if (this.gotIt()) return 'got';
    if (!this.p.hasKey(t.owner) || this.p.keyEpoch(t.owner) !== this.epoch || (this.p.trusted && !this.p.trusted(t.owner))) return 'key';
    return '';
  };
  // What the person typed. It goes out at once, or as soon as the rest after the last guess is over; it is never
  // dropped in silence. It keeps the step it was typed on. Returns false when no guess can be made now.
  A.say = function (text) {
    text = TC.cleanText(text);
    if (!text || this.cannotGuess()) return false;
    this.queue.push({ text: text, s: this.board().turn.step });
    this.pump();
    return true;
  };
  A.pump = function () {
    var why, g, now;
    if (!this.queue.length) return;
    why = this.cannotGuess(); now = this.now();
    if (why === 'key') return;
    if (why) { this.queue = []; return; }
    if (Math.abs(now - this.lastAt) < TC.REST_MS) return;
    g = this.queue.shift(); this.lastAt = now;
    this.guess(g.text, g.s);
  };
  // Send a guess, sealed for the owner. Returns false when it cannot be sent.
  A.guess = function (text, step) {
    var v = this.p.view(), b = v.board, t = b && b.turn, self = this, out = [], g;
    text = TC.cleanText(text);
    if (!text || this.cannotGuess()) return false;
    g = { n: ++this.gn, text: text, r: null, s: step || t.step, salt: Party.util.randId(16) };
    this.guesses.push(g);
    if (this.guesses.length > 60) this.guesses.shift();
    this.guesses.filter(function (g) { return !g.r; }).slice(-6).forEach(function (g) {
      var bx = self.p.seal(t.owner, { g: g.text, k: g.salt }, 192); if (bx) out.push({ n: g.n, b: bx });
    });
    this.p.put(LIVE, 'g:' + v.me, { key: t.key, list: out }, { fast: true });
    g.c = TC.lock(t.key, v.me, g.salt, text); this.mineC[g.c] = 1;
    this.p.send({ t: 'g', key: t.key, n: g.n, s: g.s, c: g.c });
    this.guessRow = true;
    return true;
  };
  // The crop on show now, as every copy may read it: { s, img } or null.
  A.crop = function () {
    var b = this.board(), t = b && b.turn, row;
    if (!t) return null;
    row = this.p.get(CROP, 'crop:' + t.owner);
    return row && row.key === t.key && typeof row.img === 'string' && row.s >= 1 && row.s <= TC.STEPS && (b.phase !== 'look' || row.s <= t.step) ? row : null;
  };
  // For tests: this copy's own secrets only.
  A.mine = function () {
    return this.hasPhoto() ? { names: this.photo.names.slice() } : null;
  };
  TC.Keeper = Keeper; TC.LIVE = LIVE; TC.CROP = CROP;
})(typeof window !== 'undefined' ? window : globalThis);
