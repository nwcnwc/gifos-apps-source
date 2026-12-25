// Noise Department: what each copy does with secrets. No page code here, so the same steps run in tests.
// One Keeper per copy; call step() whenever the table changed and a few times a second.
//
//   every player   locks a commitment, adds randomness to everyone else's draw, works out their own brief, puts
//                  their clip on the table, commits to guesses and a vote and opens them in time
//   the maker      puts out the four choices when the turn comes and opens the draw when the guesses are in
//   every copy     checks that what it sent counts, checks each reveal, keeps its own list of the turns, adds the scores up again, and objects to a guess
//                  it did not make
(function (root) {
  'use strict';
  var ND = root.NoiseDept, Party = root.Party, S = Party.secrets, U = Party.util;
  var CLIP = ND.CLIP = 'clip';     // one signed row per player: their clip
  var AGAIN_MS = 10000;            // with less recording time left than this a lost order is not dealt again
  var AUTO_MS = 3500;              // so close to the end of the recording time a waiting take is handed in
  var LATE_MS = 8000;              // the maker's device may have heard of its turn this much later than the scorekeeper
  var HOLD_MS = 2000;              // guesses are missing and the time was not up: the maker's device waits this long before it opens

  function Keeper(party) {
    this.p = party;
    this.deals = {}; this.seeded = {}; this.picks = {}; this.votes = {}; this.done = {};
    this.take = null;              // { g, a, ms }: recorded, not handed in yet
    this.saved = []; this.seenSig = '';
    this.warn = null; this.warnKey = ''; this.alarm = false; this.off = 0;
    this.hashes = {}; this.row = false; this.gid = null;
    this.kept = null;              // this game as this copy saw it: what was locked, and the turns (see seals(), course())
    this.books = {};               // the same for every game this copy has seen
    this.wrong = false;            // the turns on the board are not the ones this copy saw
    this.sent = {};                // the random values this copy has given, by the deal they were for
    this.late = null;              // { k: 'value' | 'clip' | 'guess' | 'vote', by }: something this copy sent does not count (see counts())
    this.broken = null;            // who kept score when something locked was changed
  }
  var A = Keeper.prototype;
  A.board = function () { return this.p.view().board; };
  A.on = function () { var b = this.board(); return !!(b && b.deal && b.phase !== 'lobby'); };
  A.turn = function () { var b = this.board(); return b && b.turn ? b.turn : null; };
  A.isMaker = function () { var t = this.turn(); return !!(t && t.maker === this.p.view().me); };
  A.dealt = function () { var v = this.p.view(), b = v.board; return !!(b && b.players.indexOf(v.me) >= 0 && v.seated); };

  // My own brief: { target, opts }. Nobody else's device can work it out before the reveal.
  A.hand = function () {
    var v = this.p.view(), b = v.board, d = b && b.deal && b.deal[v.me], mine = b && this.deals[b.gid], pub;
    if (!d || !mine || d.c !== mine.c || !b.cid || b.phase === 'deal' || b.phase === 'lobby') return null;
    if (mine.hand) return mine.hand;
    pub = ND.pubOf(b, v.me);
    return (mine.hand = pub ? ND.hand(mine.nonce, pub, d.pool) : null);
  };

  A.step = function () {
    var v = this.p.view(), b = v.board, me = v.me, t, d, mine, h, idle, k;
    if (!b || !me) return;
    idle = b.phase === 'lobby' || b.phase === 'over';
    if (this.gid !== b.gid) {
      if (this.p.trust) this.p.trust();
      if (this.row) { this.p.del(CLIP, 'clip:' + me); this.row = false; }
      this.gid = b.gid; this.take = null; this.off = 0; this.alarm = false;
    }
    if (idle && v.seated && this.saved.length) {
      var miss = this.saved.filter(function (i) { return b.used.indexOf(i) < 0; }), sig = b.gid + ':' + miss.join(',');
      if (miss.length && sig !== this.seenSig) { this.seenSig = sig; this.p.send({ t: 'seen', ids: miss }); }
    }
    this.seals(b);
    this.audit(b);
    this.late = this.counts(b);
    if (idle) return;
    d = b.deal[me]; mine = this.deals[b.gid];
    if (b.phase === 'deal' && d && v.seated) {
      if (!b.cid && !d.c && !mine) { mine = this.deals[b.gid] = S.commit(); this.p.send({ t: 'commit', g: b.gid, c: mine.c }); }
      if (b.cid && b.cid === ND.dealId(b.deal) && !b.seeds[me] && !this.seeded[b.cid]) { this.seeded[b.cid] = 1; this.kept.gave = this.sent[b.cid] = U.randId(16); this.p.send({ t: 'seed', g: b.gid, c: b.cid, r: this.kept.gave }); }
    }
    // the board holds a draw this copy has no secret for (the device restarted): give the brief up, and ask for another while there is time
    if (b.phase !== 'deal' && d && d.c && !b.out[me] && (!mine || mine.c !== d.c) && !this.done['ff' + b.gid] && (b.done.indexOf(me) < 0 || (b.turn && b.turn.maker === me))) {
      this.done['ff' + b.gid] = 1; this.p.send({ t: 'forfeit', g: b.gid });
    }
    if (b.phase === 'make' && v.seated && d && b.out[me] === 'lost' && !b.redeal[me] && !this.done['rc' + b.gid] && v.msLeft > AGAIN_MS) {
      this.done['rc' + b.gid] = 1; this.take = null;
      mine = this.deals[b.gid] = S.commit(); this.p.send({ t: 'recommit', g: b.gid, c: mine.c });
    }
    if (b.phase === 'make' && this.dealt()) for (k in b.redeal) {
      // (one new order for each player in a game: a second one gets nothing from this device)
      if (k === me || b.redeal[k].ok || b.redeal[k].s[me] || this.seeded[b.deal[k].c] || !this.kept || this.kept.again[k] !== b.deal[k].c) continue;
      this.seeded[b.deal[k].c] = 1; this.p.send({ t: 'reseed', g: b.gid, to: k, c: b.deal[k].c, r: this.sent[b.deal[k].c] = U.randId(16) });
    }
    if (b.phase === 'make' && this.take && v.msLeft > 0 && v.msLeft < AUTO_MS) this.accept();
    t = b.turn;
    if (t) {
      if (this.warnKey !== t.key) { this.warnKey = t.key; this.warn = null; }
      if (t.maker === me) {
        h = this.hand();
        if (h && b.phase === 'listen' && !t.opts && !this.done['o' + t.key]) { this.done['o' + t.key] = 1; this.p.send({ t: 'opts', key: t.key, o: h.opts }); }
        if (h && b.phase === 'open' && !t.rv && !this.done['rv' + t.key] && this.mayOpen(b, t, h)) { this.done['rv' + t.key] = 1; this.p.send({ t: 'rv', key: t.key, salt: mine.salt, nonce: mine.nonce }); }
      } else {
        k = this.picks[t.key];
        if (b.phase === 'open' && k && !t.opened[me] && !this.done['op' + t.key] && t.picks.some(function (p) { return p.id === me && p.c === k.c; })) {
          this.done['op' + t.key] = 1; this.p.send({ t: 'open', key: t.key, v: k.v, s: k.s });
        }
        if (b.phase === 'show' && t.opened[me] && t.objected.indexOf(me) < 0 && !this.done['ob' + t.key] && (k ? k.v !== t.opened[me].v : !(this.kept && this.kept.had[t.key]))) {
          this.done['ob' + t.key] = 1; this.warn = 'mine'; this.p.send({ t: 'object', key: t.key });
        }
      }
      if (b.phase === 'show' && !this.done['chk' + t.key]) {
        this.done['chk' + t.key] = 1;
        if (!ND.check(b).ok && !this.warn) this.warn = 'check';
      }
    }
    k = this.votes[b.gid];
    if (b.phase === 'count' && k && !b.vote.opened[me] && !this.done['vo' + b.gid] && b.vote.picks.some(function (p) { return p.id === me && p.c === k.c; })) {
      this.done['vo' + b.gid] = 1; this.p.send({ t: 'vopen', g: b.gid, v: k.v, s: k.s });
    }
  };

  // Before the maker's device opens the draw: is this really my turn, are the four orders the ones I put out, and is the
  // guessing over? A board that only claims so gets nothing.
  A.mayOpen = function (b, t, h) {
    var s = this.kept, me = this.p.view().me, now = this.clock(), all;
    if (!s || !this.done['o' + t.key] || s.odd[t.key] || !t.opts || JSON.stringify(t.opts) !== JSON.stringify(h.opts)) return false;
    all = this.p.view().players.every(function (p) { return !p.here || p.id === me || b.players.indexOf(p.id) < 0 || t.picks.some(function (x) { return x.id === p.id; }); });
    // everybody here has guessed, or the time was up. If neither fits what this device sees, two devices may differ
    // about who is here: then it waits a little, and a board that goes back to the guessing is reported by everyone.
    return all || now - s.since >= ND.LISTEN_MS - LATE_MS || now - s.opened >= HOLD_MS;
  };
  A.clock = function () { return (this.p.table || this.p).clk(); };

  // Every copy adds the scores up again from the finished turns, and compares those with the turns it saw itself
  // (course()). When the board says otherwise for two seconds, the player is told.
  A.audit = function (b) {
    var bad = this.wrong, want, id, my = this.votes[b.gid], me = this.p.view().me;
    if (!b.players || !b.scores) { this.off = 0; this.alarm = false; return; }
    want = ND.count(b);
    for (id in b.scores) if ((b.scores[id] | 0) !== (want[id] | 0)) bad = true;
    for (id in want) if (b.scores[id] == null) bad = true;
    if (b.vote && b.vote.done && b.vote.opened[me] && (my ? my.v !== b.vote.opened[me].v : !(this.kept && this.kept.had.vote))) bad = true;
    this.off = bad ? this.off + 1 : 0;
    if (!bad) this.alarm = false; else if (this.off >= 8) this.alarm = true;
  };
  // What this copy sent and the board does not hold once that step is closed: its random value in the deal, its noise, its
  // guess in this turn, its vote. From here a slow connection and a scorekeeper that leaves something out look the same, so the
  // player is told just that. It matters most for the random values: a scorekeeper that may choose which of them count can
  // choose among several orders for itself.
  A.counts = function (b) {
    var s = this.kept, v = this.p.view(), me = v.me, sk = v.scorekeeper, t = b.turn, ph = b.phase, k, p, lost;
    if (!s || !b.deal || ph === 'lobby' || sk === me || !v.seated) return null;
    lost = s.lost || (s.lost = {});
    function mine(list) { return list.filter(function (x) { return x.id === me; })[0]; }
    if (s.gave && ph !== 'deal' && (ph !== 'over' || b.no) && !b.seeds[me] && !lost.value) lost.value = sk;
    if (s.clip && ph !== 'deal' && ph !== 'make' && (ph !== 'over' || b.no) && (!b.clips[me] || b.clips[me].h !== s.clip) && !lost.clip) lost.clip = sk;
    k = t && this.picks[t.key];
    if (k && ph !== 'listen' && ph !== 'void') { p = mine(t.picks); if (!p || p.c !== k.c || (t.gain && !t.opened[me])) return { k: 'guess', by: sk }; }
    k = this.votes[b.gid];
    if (k && b.vote && ph !== 'vote') { p = mine(b.vote.picks); if (!p || p.c !== k.c || (b.vote.done && !b.vote.opened[me])) return { k: 'vote', by: sk }; }
    return lost.clip ? { k: 'clip', by: lost.clip } : lost.value ? { k: 'value', by: lost.value } : null;
  };
  function facts(l) { return JSON.stringify([l.m, l.t, l.b, l.w, Object.keys(l.v).sort().map(function (x) { return [x, l.v[x].v]; })]); }
  function startsWith(list, first) { return first.every(function (x, i) { return i >= list.length || list[i] === x; }); }

  // THE COURSE OF THE GAME, as this copy saw it. Turns come one after the other, and a turn goes from listening to opening
  // to the answer; the list of finished turns only grows, and each stays as it was. The scorekeeper writes the
  // board, so every copy compares each new board with its own list. `bad`: something was changed that cannot change.
  // this.wrong: the finished turns are not the ones that were played.
  // One thing is fair: a new scorekeeper may carry on from a board that is a moment (one turn at most) older.
  A.course = function (b, s, sk, bad) {
    var self = this, me = this.p.view().me, t = b.turn, same = s.sk === sk, done = b.done || [], log = b.log || [], k, x, r, h, f, n, i, wrong = false;
    // the list of orders each player was dealt from: everyone can work it out, and it never changes
    for (k in b.deal) {
      x = JSON.stringify([b.deal[k].fam, b.deal[k].pool]);
      if (s.pools[k] === undefined && (s.any || (b.phase !== 'deal' && b.phase !== 'make'))) { if (s.any) bad(); }
      else if (s.pools[k] === undefined && (b.deal[k].pool.length < ND.CHOICES || JSON.stringify(ND.poolOf(b.deal[k].fam, b.used)) !== JSON.stringify(b.deal[k].pool))) bad();
      else if (s.pools[k] !== undefined && s.pools[k] !== x) bad();
      s.pools[k] = x;
    }
    for (k in s.pools) if (!b.deal[k]) bad();
    s.any = true;
    // a guess or a vote of mine that was there before this copy was (the device restarted): it cannot say whether it is right
    f = function (l) { return l.some(function (p) { return p.id === me; }); };
    if (t && s.had[t.key] === undefined) s.had[t.key] = f(t.picks);
    if (b.vote && s.had.vote === undefined) s.had.vote = f(b.vote.picks);
    // a new order after a restart: once for each player
    for (k in b.redeal) if (b.deal[k]) { if (!s.again[k]) s.again[k] = b.deal[k].c; else if (s.again[k] !== b.deal[k].c) bad(); }
    // the random values shown under my name are the ones I gave
    if (this.deals[b.gid] && b.deal[me] && b.deal[me].c === this.deals[b.gid].c) {
      x = s.gave || this.sent[b.cid]; if (b.seeds[me] && x && b.seeds[me] !== x) bad();
      for (k in b.redeal) if (b.deal[k] && this.sent[b.deal[k].c] && b.redeal[k].s[me] && b.redeal[k].s[me] !== this.sent[b.deal[k].c]) bad();
    }
    // whose turns there were, and who plays
    if (!startsWith(done, s.done) || done.length < s.done.length - (same ? 0 : 1) || done.some(function (id, j) { return done.indexOf(id) !== j; })) bad();
    if (!startsWith(b.players, s.players) || (same && b.players.length < s.players.length)) bad();
    s.done = done.slice(); s.players = b.players.slice();
    if (t) {
      r = b.phase === 'listen' ? 0 : b.phase === 'open' ? 1 : b.phase === 'void' ? 3 : 2;
      if (s.key !== t.key) { s.key = t.key; s.rank = 0; s.since = this.clock(); s.opened = 0; }
      else if (same && (r < s.rank || (r === 3 && s.rank === 2))) { bad(); s.odd[t.key] = 1; }
      if (r === 1 && (s.rank !== 1 || !s.opened)) s.opened = this.clock();
      s.rank = r;
      if (r === 3) s.voided[t.key] = 1; else delete s.voided[t.key];
      if (t.no !== b.no || t.key !== b.gid + '.' + b.no || done.length !== b.no || done[b.no - 1] !== t.maker) { bad(); s.odd[t.key] = 1; }
      // the four orders: the same for everyone, from the moment they are shown; and the maker's device knows the right ones
      x = t.opts ? JSON.stringify(t.opts) : null; h = t.maker === me ? this.hand() : null;
      if (s.opts[t.key] ? (x ? x !== s.opts[t.key] : same) : false) { bad(); s.odd[t.key] = 1; }
      if (x && h && x !== JSON.stringify(h.opts)) { bad(); s.odd[t.key] = 1; }
      if (x && !s.opts[t.key]) s.opts[t.key] = x;
    } else if (s.key) s.rank = 4;
    // the finished turns
    if (!same && s.log.length && (log.length === s.log.length - 1 || (log.length === s.log.length && facts(log[log.length - 1]) !== s.log[s.log.length - 1].f && log[log.length - 1].k === s.log[s.log.length - 1].k))) s.log.pop();
    if (log.length < s.log.length) wrong = true;
    for (i = 0; i < log.length; i++) {
      x = log[i]; f = facts(x);
      if (i < s.log.length) {
        if (s.log[i].k !== x.k || s.log[i].f !== f || (same && s.log[i].o.some(function (id) { return x.o.indexOf(id) < 0; }))) wrong = true; else s.log[i].o = x.o.slice();
      } else {
        n = +String(x.k).slice(String(b.gid).length + 1);
        if (x.k !== b.gid + '.' + n || n !== (n | 0) || n < 1 || n > b.no || done[n - 1] !== x.m || (i && n <= +String(log[i - 1].k).slice(String(b.gid).length + 1)) || s.voided[x.k]) wrong = true;
        else if (t && t.key === x.k && (!t.gain || f !== facts({ m: t.maker, t: t.target, b: t.opts[t.target], w: t.opts, v: t.opened }))) wrong = true;
        else if ((s.opts[x.k] && s.opts[x.k] !== JSON.stringify(x.w)) || !ND.proof(b, x)) wrong = true;
        else if (!wrong) s.log.push({ k: x.k, f: f, o: x.o.slice() });
      }
      // what stands there under my own name
      if (self.picks[x.k] && ((x.v[me] && x.v[me].v !== self.picks[x.k].v && !self.done['ob' + x.k]) || (x.o.indexOf(me) >= 0 && !self.done['ob' + x.k]))) wrong = true;
    }
    // the counted vote stays as it was
    x = b.vote && b.vote.done ? JSON.stringify([b.vote.list, Object.keys(b.vote.opened).sort().map(function (id) { return [id, b.vote.opened[id].v]; })]) : null;
    if (s.counts && !same && !x) s.counts = null;
    if (s.counts && s.counts !== x) wrong = true; else if (x) s.counts = x;
    s.sk = sk; this.wrong = wrong;
  };

  // A commitment is worth nothing if it can be exchanged once others have opened theirs, and the scorekeeper writes
  // the board. So every copy keeps what was locked at the moment it was closed, always before it sends its own opening:
  // the deal, then the random values and the clips, the guesses of each turn, the votes. After that nothing may be
  // exchanged, added or taken away, and the same scorekeeper cannot open it again. Whoever does it is reported by every
  // copy that saw the closing. A copy that came later starts from the first board it sees.
  // One thing is fair: a new scorekeeper may carry on from a board a moment older than the last one.
  A.seals = function (b) {
    var T = this.p.table || this.p, e = T.board, self = this, s = this.kept, id, rule, late, d = {}, r = {}, c = {}, k, x = null, t = b.turn;
    if (!b.deal || !e) { this.wrong = false; return; }
    id = e.tb + '|' + b.gid; rule = e.sk;
    function bad() { if (!self.broken) self.broken = e.sk; }
    if (!s || s.id !== id) {
      // another game, or the same one under another name: the commitments tell. What this copy knows of a game is never forgotten.
      for (k in this.books) if (this.books[k].id === id || sameDeal(this.books[k], b, this.p.view().me)) x = this.books[k];
      if (x) { s = this.kept = x; if (x.sk === e.sk) bad(); x.id = id; }
      else { s = this.kept = this.books[id] = { id: id, sk: e.sk, pools: {}, again: {}, done: [], players: [], key: '', rank: 0, since: 0, opened: 0, odd: {}, opts: {}, had: {}, voided: {}, log: [], counts: null }; this.broken = null; }
    }
    this.course(b, s, e.sk, bad);
    // free: a change this list allows. gone: entries may be taken away. again: what a reopened list may do: 'any' or 'add'
    function keep(name, closed, now, o) {
      var x = s[name], i, was;
      if (!closed) {
        if (x && x.on) { if (x.rule === rule) bad(); else if (o.again === 'any') delete s[name]; else x.on = false; }
        return;
      }
      if (x) {
        was = x.was;
        for (i in now) if (now[i] !== was[i] && !(o.free && o.free(i, now[i], x)) && (x.on || was[i] !== undefined)) bad();
        if (x.on && !o.gone) for (i in was) if (now[i] === undefined) bad();
      } else x = s[name] = { seen: {} };
      x.on = true; x.rule = rule; x.was = now; x.re = Object.keys(b.redeal || {});
      for (i in now) x.seen[i + ' ' + now[i]] = 1;
    }
    for (k in b.deal) if (b.deal[k].c) d[k] = b.deal[k].c;
    // a lost order is dealt again once, while everyone records; a new scorekeeper may not have heard of that yet
    keep('deal', !!b.cid, d, { again: 'any', free: function (i, v, x) { return b.redeal[i] && !s.rest && x.re.indexOf(i) < 0 || x.rule !== rule && x.seen[i + ' ' + v]; } });
    late = !!b.cid && b.phase !== 'deal' && b.phase !== 'make';
    for (k in b.seeds) r['s ' + k] = b.seeds[k];
    for (k in b.redeal) r['r ' + k] = JSON.stringify(b.redeal[k]);
    for (k in b.clips) c[k] = b.clips[k].h;
    keep('rest', late, r, { again: 'any' });
    keep('clips', late, c, { again: 'any', gone: true });
    if (t) keep('turn ' + t.key, b.phase !== 'listen', locked(t.picks), {});
    if (b.vote) {
      keep('vote', b.phase !== 'vote', locked(b.vote.picks), {});
      if (b.vote.done && !s.counted) { s.counted = true; if (!ND.checkVote(b)) bad(); }
    }
  };
  // The same game under another name: my own commitment is there again (this copy never uses one twice), or more than half of
  // them. One alone proves nothing: any player can send an old one of theirs again, and that is not the scorekeeper's doing.
  function sameDeal(s, b, me) {
    var was = s.deal && s.deal.was, all = 0, n = 0, k;
    for (k in was) { all++; if (b.deal[k] && b.deal[k].c === was[k]) { if (k === me) return true; n++; } }
    return n * 2 > all;
  }
  function locked(picks) { var o = {}; picks.forEach(function (p) { o[p.id] = p.c; }); return o; }

  // ---- the clip ----
  A.canMake = function () { var v = this.p.view(), b = v.board; return !!(b && b.phase === 'make' && this.dealt() && b.deal[v.me] && !b.clips[v.me] && !b.out[v.me] && this.hand()); };
  A.setTake = function (a, ms) { if (!this.canMake()) return false; this.take = { g: this.board().gid, a: a, ms: ms }; return true; };
  A.accept = function () {
    var k = this.take, b = this.board();
    if (!k || !this.canMake() || k.g !== b.gid) return false;
    this.take = null;
    this.p.put(CLIP, 'clip:' + this.p.view().me, { g: b.gid, a: k.a }); this.row = true;
    this.kept.clip = ND.clipHash(k.a); this.p.send({ t: 'clip', g: b.gid, h: this.kept.clip, ms: k.ms });
    return true;
  };
  A.pass = function () { var b = this.board(); if (this.canMake()) { this.take = null; this.p.send({ t: 'pass', g: b.gid }); } };
  A.unpass = function () { var b = this.board(); if (b && b.phase === 'make' && b.out[this.p.view().me] === 'pass') this.p.send({ t: 'unpass', g: b.gid }); };
  // A player's clip as text: only the one whose hash the board has held since it was handed in. Else null.
  A.clip = function (id) {
    var b = this.board(), c = b && b.clips && b.clips[id], row, h;
    if (!c) return null;
    row = this.p.get(CLIP, 'clip:' + id);
    if (!row || row.g !== b.gid || typeof row.a !== 'string' || row.a.length > ND.sound.MAX_TEXT) return null;
    h = this.hashes[id]; if (!h || h.a !== row.a) h = this.hashes[id] = { a: row.a, h: ND.clipHash(row.a) };
    return h.h === c.h ? row.a : null;
  };

  // ---- guesses ----
  // '' when I can tap a card, else why not: 'phase' | 'maker' | 'watch' | 'picked' | 'wait'.
  A.cannotPick = function () {
    var v = this.p.view(), b = v.board, t = this.turn();
    if (!t || b.phase !== 'listen') return 'phase';
    if (t.maker === v.me) return 'maker';
    if (!this.dealt()) return 'watch';
    if (this.picks[t.key] || t.picks.some(function (p) { return p.id === v.me; })) return 'picked';
    return t.opts ? '' : 'wait';
  };
  A.pick = function (i) {
    var t = this.turn(), c;
    i = i | 0; if (this.cannotPick() || i < 0 || i >= ND.CHOICES) return false;
    c = S.commitValue(ND.sealed(this.board(), t.key, this.p.view().me, i)); this.picks[t.key] = { v: i, s: c.salt, c: c.c };
    this.p.send({ t: 'pick', key: t.key, c: c.c });
    return true;
  };
  A.myPick = function () { var t = this.turn(), k = t && this.picks[t.key]; return k ? k.v : null; };
  A.again = function () { var t = this.turn(); if (t && this.isMaker() && this.board().phase === 'show' && t.plays < ND.PLAYS) this.p.send({ t: 'again', key: t.key }); };
  // I have begun to listen. Said once a turn.
  A.hear = function () { var t = this.turn(); if (t && !this.isMaker() && this.dealt() && this.board().phase === 'listen' && !this.done['he' + t.key]) { this.done['he' + t.key] = 1; this.p.send({ t: 'hear', key: t.key }); } };
  A.next = function () { var t = this.turn(); if (t && this.isMaker() && this.board().phase === 'show') this.p.send({ t: 'next', key: t.key }); };
  // ---- the vote ----
  A.cannotVote = function () {
    var v = this.p.view(), b = v.board;
    if (!b || b.phase !== 'vote') return 'phase';
    if (!this.dealt()) return 'watch';
    return this.votes[b.gid] || b.vote.picks.some(function (p) { return p.id === v.me; }) ? 'picked' : '';
  };
  A.vote = function (id) {
    var b = this.board(), c;
    if (this.cannotVote() || id === this.p.view().me || b.vote.list.indexOf(id) < 0) return false;
    c = S.commitValue(ND.sealed(b, 'vote', this.p.view().me, id)); this.votes[b.gid] = { v: id, s: c.salt, c: c.c };
    this.p.send({ t: 'vote', g: b.gid, c: c.c });
    return true;
  };
  A.myVote = function () { var b = this.board(), k = b && this.votes[b.gid]; return k ? k.v : null; };

  // For tests: this copy's own secrets only, and only while they are secret.
  A.mine = function () {
    var v = this.p.view(), b = v.board, t = this.turn(), h, out = {}, any = false, k;
    if (!b || !b.deal || b.phase === 'lobby' || b.phase === 'over') return null;
    h = this.hand();
    if (h && !b.out[v.me] && (b.done.indexOf(v.me) < 0 || (t && t.maker === v.me && (b.phase === 'listen' || b.phase === 'open') && !this.done['rv' + t.key]))) {
      any = true; out.brief = ND.text(h.target); out.pool = b.deal[v.me].pool.map(ND.text); out.poolIndex = b.deal[v.me].pool.indexOf(h.target);
      out.options = h.opts.map(ND.text); out.index = h.opts.indexOf(h.target);
    }
    k = t && this.picks[t.key];
    if (k && (b.phase === 'listen' || b.phase === 'open') && !this.done['op' + t.key]) { any = true; out.pick = k.v; out.pickOptions = t.opts.map(ND.text); }
    k = this.votes[b.gid];
    if (k && (b.phase === 'vote' || b.phase === 'count') && !this.done['vo' + b.gid]) { any = true; out.vote = k.v; out.voteList = b.vote.list.slice(); }
    return any ? out : null;
  };
  ND.Keeper = Keeper;
})(typeof window !== 'undefined' ? window : globalThis);
