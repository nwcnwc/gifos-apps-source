// Lips Only: what each copy does with secrets. No page code here, so the same steps run in tests.
// One Keeper per copy; call step() whenever the table changed and a few times a second.
//
//   the speaker   locks four commitments when the turn opens, works out the phrase to mouth (nobody else can),
//                 and opens the commitment of each phrase when the lips have closed
//   a reader      adds randomness to the deal, commits to one tap or typed line, opens it after the last call, checks every
//                 reveal, and objects if the answer shown under their name is not the one they made
//   every copy    remembers the sealed deals and the sealed answers it has seen, works the draw and the points out again,
//                 and warns when something sealed changes, when they do not fit, or when the board says its player did
//                 what they did not
(function (root) {
  'use strict';
  var LO = root.LipsOnly, Party = root.Party, S = Party.secrets, U = Party.util;
  var LIVE = { ready: 1, read: 1, mouth: 1, last: 1, open: 1 };
  var RANK = { ready: 0, read: 1, mouth: 2, last: 3, open: 4, laugh: 5, show: 6, void: 7 };
  var ASLEEP = 5000;          // no step for this long: this copy was not running
  var WAKING = 10000;         // for this long after that it may still find a game that began without it
  var CUT = 40000;            // no new board for this long in a running game: the connection was gone (a silent scorekeeper is replaced sooner)

  function Keeper(party) {
    this.p = party;
    this.deals = {};      // turn key -> [{ c, salt, nonce } x 4], this copy's own
    this.picks = {};      // phrase key -> { v, s, c }, this copy's own tap
    this.done = {}; this.seeded = {};
    this.saved = [];      // sets this device has played tonight (the app loads and keeps them)
    this.seenSig = '';
    this.warn = null; this.warnKey = '';
    this.aud = null; this.scoreWarn = false;   // this copy's own count of the points
    // what this copy saw sealed, kept as long as the page is open
    this.sealed = {};     // the four commitments of a deal -> that turn: { key, speaker, pub, at: { phrase -> its answers } }
    this.commit = {};     // every commitment of a deal seen so far
    this.byKey = {};      // turn key -> the same records
    this.sealWarn = false;
    this.dealWarn = false;           // the draw does not follow from the random values
    this.nameWarn = null; this.crowned = {};   // 'objected' | 'crown': the board says I did what this copy did not
    this.place = null; this.reign = 0; this.who = null; this.tb = null; this.idle = false; this.drawSig = '';
    this.ranAt = null; this.napAt = null; this.gapAt = null; this.rev = 0; this.skip = false; this.boardId = null; this.boardAt = null;
  }
  var A = Keeper.prototype;
  A.board = function () { return this.p.view().board; };
  A.turn = function () { var b = this.board(); return b && b.turn && b.phase !== 'lobby' && b.phase !== 'over' ? b.turn : null; };
  A.isSpeaker = function () { var v = this.p.view(), t = this.turn(); return !!(t && t.speaker === v.me); };
  A.dealt = function () { var v = this.p.view(), b = v.board; return !!(b && b.players && b.players.indexOf(v.me) >= 0 && v.seated); };

  A.step = function () {
    var v = this.p.view(), b = v.board, me = v.me, t, cur, pk, mine, deal, chk, sig;
    if (!b || !me) return;
    // tell the table which sets this device has already played tonight
    if ((b.phase === 'lobby' || b.phase === 'over') && v.seated && this.saved.length) {
      var miss = this.saved.filter(function (i) { return b.used.indexOf(i) < 0; }), sig = b.gid + ':' + miss.join(',');
      if (miss.length && sig !== this.seenSig) { this.seenSig = sig; this.p.send({ t: 'seen', ids: miss }); }
    }
    t = this.turn(); cur = t && t.cur; pk = cur ? LO.pkey(t) : null;
    if (t && this.warnKey !== (pk || t.key)) { this.warnKey = pk || t.key; this.warn = null; }
    this.follow(v, b);
    this.audit(b);
    this.watchSeals(v, b);
    if (!t) return;
    if (t.speaker === me) {
      deal = this.deals[t.key];
      if (b.phase === 'ready' && !t.commits && v.seated && !deal) {
        deal = this.deals[t.key] = [S.commit(), S.commit(), S.commit(), S.commit()];
        this.p.send({ t: 'commit', key: t.key, cs: deal.map(function (d) { return d.c; }) });
      }
      // the board holds a deal this copy has no secrets for (the device restarted): give the turn up
      if (LIVE[b.phase] && t.commits && (!deal || deal[0].c !== t.commits[0]) && !this.done['ff' + t.key]) {
        this.done['ff' + t.key] = 1; this.p.send({ t: 'forfeit', key: t.key });
        return;
      }
      if (b.phase === 'open' && cur && !cur.rv && deal && !this.done['rv' + pk]) {
        this.done['rv' + pk] = 1;
        this.p.send({ t: 'rv', pk: pk, salt: deal[cur.k].salt, nonce: deal[cur.k].nonce });
      }
    } else if (b.players.indexOf(me) >= 0) {
      // my randomness for this deal, bound to the commitments I saw
      if (b.phase === 'ready' && t.commits && v.seated && !t.seeds[me] && !this.seeded[t.key + t.cid]) {
        this.seeded[t.key + t.cid] = U.randId(16); this.seededAt = this.ranAt;
        this.p.send({ t: 'seed', key: t.key, c: t.cid, r: this.seeded[t.key + t.cid] });
      }
      mine = pk ? this.picks[pk] : null;
      // this page was here while people were choosing and had not answered: an answer that turns up in its name later is not its own
      if ((b.phase === 'mouth' || b.phase === 'last') && !mine && !cur.picks.some(function (p) { return p.id === me; })) this.done['was' + pk] = 1;
      if (b.phase === 'open' && mine && !cur.opened[me] && !this.done['op' + pk] && cur.picks.some(function (p) { return p.id === me && p.c === mine.c; })) {
        this.done['op' + pk] = 1;
        this.p.send({ t: 'open', pk: pk, v: mine.v, s: mine.s });
      }
      // the board holds an answer of mine that this copy cannot open (the page was reloaded): nobody has to wait for it
      if (b.phase === 'open' && !mine && !this.done['was' + pk] && !cur.opened[me] && !this.done['lo' + pk] && cur.picks.some(function (p) { return p.id === me; })) {
        this.done['lo' + pk] = 1; this.p.send({ t: 'lost', pk: pk });
      }
      // the pick shown under my name is not the one I made
      if ((b.phase === 'show' || b.phase === 'laugh') && cur && cur.opened[me] && cur.objected.indexOf(me) < 0 && !this.done['ob' + pk] && (!mine || mine.v !== cur.opened[me].v)) {
        this.done['ob' + pk] = 1; this.warn = 'mine';
        this.p.send({ t: 'object', pk: pk });
      }
    }
    // everyone checks the reveal and the points for themselves, again whenever something in them changes
    if ((b.phase === 'show' || b.phase === 'laugh') && cur) {
      sig = JSON.stringify([t.speaker, t.commits, t.seeds, t.pub, cur]);
      if (sig !== this.chkSig) {
        this.chkSig = sig; chk = LO.check(t, cur);
        if (!chk.ok && !this.warn) this.warn = chk.why === 'draw' ? 'deal' : 'check';
      }
    }
  };

  // Did this copy run without a break, and does the same device still write the same table? A `reign` is one stretch of that.
  // Within a reign the board only moves forward. A new one starts when somebody else keeps score (they may begin from a board
  // that is a moment older), or when this copy slept. Another table (the room was split, say) is believed only when somebody
  // else wrote it too and this copy does not know the deal on it; then turns may carry numbers this copy has seen before.
  A.follow = function (v, b) {
    var T = this.p.table || this.p, now = T.clk ? T.clk() : 0, tb = T.board ? T.board.tb : '', at = v.term + '.' + v.rev, run = b.phase !== 'lobby' && b.phase !== 'over';
    var who = v.scorekeeper + '#' + (T.keyEpoch ? T.keyEpoch(v.scorekeeper) : 0), nap = this.ranAt !== null && now - this.ranAt > ASLEEP, c = b.turn && b.turn.commits;
    this.ranAt = now;
    if (this.boardAt === null || at !== this.boardId || !run) { if (this.boardAt !== null && run && now - this.boardAt > CUT) nap = true; 
      if (at !== this.boardId) this.skip = v.rev !== this.rev + 1;      // boards are numbered: one or more never got here
      this.boardId = at; this.boardAt = now; this.rev = v.rev; }
    if (nap || who !== this.who) this.gapAt = now;
    if (nap) this.napAt = now;
    if (this.tb !== null && tb !== this.tb && (who !== this.who || nap) && !(c && this.sealed[c.join()])) { this.byKey = {}; this.aud = null; this.place = null; this.idle = false; }
    if (nap || who !== this.who) { this.reign += 1; this.place = null; }
    this.tb = tb; this.who = who;
  };

  // What is sealed stays sealed. Whoever keeps score writes the board and could put another sealed answer in the place of one
  // that lost, once the phrase is known. So every copy compares each board with everything it saw since it was opened. A turn
  // is known by its four commitments, not by its number or the table's name, and nothing is forgotten in between:
  //   a sealed deal and a player's sealed answer never change, and a deal belongs to one turn and one speaker;
  //   once this copy has seen what the phrase was, no answer is added and the cards and the draw stay as they were;
  //   while the same person keeps score, the game never goes back a step, answers are only added at the end, and none of them
  //   nor an opening after the reveal. (A new scorekeeper may start from a board that is a moment older and take the last
  //   taps in again.)
  A.watchSeals = function (v, b) {
    var t = b.turn, cur = t && t.cur, idle = b.phase === 'lobby' || b.phase === 'over', self = this, bad = false, d, k, cs, face, shut, shown, same, now, place, was = this.place, open;
    if (idle || !t) { if (was) was.idle = true; return; }
    place = [b.gid | 0, t.no | 0, t.k | 0, RANK[b.phase] | 0];
    if (was && (before(place, was.at) || (was.idle && place[0] === was.at[0]))) bad = true;
    this.place = { at: place, idle: false };
    if (t.key !== b.gid + '.' + t.no) bad = true;
    cs = t.commits ? t.commits.join() : null;
    d = this.byKey[t.key];
    if (d && (cs ? cs !== d.cs : d.reign === this.reign)) bad = true;
    if (!cs) { if (bad) this.sealWarn = true; return; }
    d = this.sealed[cs];
    if (!d) {
      d = this.sealed[cs] = { cs: cs, key: t.key, speaker: t.speaker, pub: null, known: false, reign: this.reign, at: {} };
      t.commits.forEach(function (c) { if (self.commit[c]) bad = true; self.commit[c] = 1; });      // a commitment is used once
    }
    if (!this.byKey[t.key]) this.byKey[t.key] = d;
    if (d.key !== t.key || d.speaker !== t.speaker) bad = true;
    if (d.pub && t.pub !== d.pub && (d.known || d.reign === this.reign)) bad = true;
    d.pub = t.pub; d.reign = this.reign;
    if (t.pub) this.watchDraw(v, b, t);
    if (cur && b.phase !== 'void') {
      shown = b.phase === 'laugh' || b.phase === 'show'; shut = shown || b.phase === 'open';
      face = JSON.stringify([cur.set, cur.order, cur.skip, t.pub]);
      k = d.at[t.k] || (d.at[t.k] = { c: {}, list: [], shut: false, reign: this.reign, face: face, known: false, open: null, crown: cur.crown, fresh: !shut });
      same = k.reign === this.reign;
      if (cur.k !== t.k || !!cur.free !== (t.k === LO.PHRASES - 1)) bad = true;
      now = cur.picks.map(function (p) { return p.id; });
      cur.picks.forEach(function (p, i) {
        if (k.c[p.id] ? k.c[p.id] !== p.c : k.known) bad = true;
        if (now.indexOf(p.id) !== i || p.id === t.speaker || b.players.indexOf(p.id) < 0) bad = true;
        k.c[p.id] = p.c;
      });
      if (k.face !== face && (same || k.known)) bad = true;
      if (same && (k.list.some(function (id, i) { return now[i] !== id; }) || (k.shut && (!shut || now.length !== k.list.length)))) bad = true;
      open = shown ? JSON.stringify(cur.opened) : null;
      if (same && k.open && open !== k.open) bad = true;
      k.list = now; k.shut = shut; k.reign = this.reign; k.face = face; k.open = open;
      if (cur.rv || cur.target != null) k.known = d.known = true;
      if (shown) this.watchNames(v, t, cur, k);
    }
    if (bad) this.sealWarn = true;
  };
  function before(a, b) { for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i]; return false; }

  // The public half of the draw follows from the random values on the board, and nobody picks it. My own value must stand
  // there as this copy sent it, unless it left only a moment ago; the speaker adds none.
  A.watchDraw = function (v, b, t) {
    var r = t.seeds[v.me], sent = this.seeded[t.key + t.cid], sig = JSON.stringify([t.pub, t.cid, t.commits, t.seeds]);
    if (sig === this.drawSig) return;
    this.drawSig = sig;
    if (t.pub !== S.publicValue(t.seeds) || t.cid !== LO.dealId(t.commits) || (sent && (r ? r !== sent : this.ranAt - this.seededAt > ASLEEP)) ||
      Object.keys(t.seeds).some(function (id) { return id === t.speaker || b.players.indexOf(id) < 0; })) this.dealWarn = true;
  };

  // The board says I did something: did I? Only a copy that was here before the cards were opened can tell; one that was
  // reloaded since says nothing.
  A.watchNames = function (v, t, cur, k) {
    var pk = LO.pkey(t), me = v.me;
    if (cur.objected.indexOf(me) >= 0 && !this.done['ob' + pk] && (k.fresh || this.picks[pk])) this.nameWarn = this.warn = 'objected';
    if (t.speaker === me && cur.crown && !k.crown && this.crowned[pk] !== cur.crown) this.nameWarn = this.warn = 'crown';
  };

  // Every copy keeps its own count: a game starts at 0 for everyone, and the scores can only grow by the points of a reveal it
  // has seen, which it works out itself. When the board says otherwise for a while, the player is told (scoreWarn). Only a copy that
  // did not see the beginning goes on from the scores it finds. A new game is believed after the last one was over.
  A.audit = function (b) {
    var a = this.aud, t = b.turn, cur = t && t.cur, showing = (b.phase === 'show' || b.phase === 'laugh') && cur && cur.gain, pk = showing ? LO.pkey(t) : null, id, want = {}, k, bad = false, slept = this.napAt !== null && this.ranAt - this.napAt < WAKING, zero, lost;
    if (!b.scores) { this.idle = true; return; }
    if (!a || a.gid !== b.gid) {
      zero = !slept && !!(a || this.idle);
      lost = !!a && !slept && !a.over && Object.keys(a.sum).some(function (x) { return a.sum[x]; });
      a = this.aud = { gid: b.gid, base: {}, seen: {}, how: {}, missed: {}, sum: {}, off: 0, over: b.phase === 'lobby', first: !zero && b.prev ? b.prev.pk : null };     // first: already in the scores found here
      if (!zero) for (id in b.scores) a.base[id] = (b.scores[id] | 0) - (showing ? (cur.gain[id] | 0) : 0);
      this.scoreWarn = lost;
      if (!lost) { this.sealWarn = this.dealWarn = false; this.nameWarn = null; }
    }
    if (b.phase === 'over') a.over = true;
    if (b.prev && a.first !== b.prev.pk && this.fits(b, a.how[b.prev.pk], a.missed)) a.seen[b.prev.pk] = U.clone(b.prev.gain);
    if (showing) { a.seen[pk] = LO.points(t.speaker, cur).gain; a.how[pk] = { speaker: t.speaker, cur: U.clone(cur) }; }
    for (id in a.base) want[id] = a.base[id];
    for (k in a.seen) for (id in a.seen[k]) want[id] = (want[id] | 0) + (a.seen[k][id] | 0);
    a.sum = want;
    for (id in b.scores) if ((b.scores[id] | 0) !== (want[id] | 0)) bad = true;
    a.off = bad ? a.off + 1 : 0;
    if (a.off >= 8) this.scoreWarn = true;
  };
  // Can the points the board keeps for the last phrase be true? how: that reveal as this copy saw it last. After that only an
  // objection or the crown can have come in, and I know my own. A reveal this copy did not see is taken only when
  // a board went missing just then, this copy slept or somebody else took over, and only as far as the rules allow.
  A.fits = function (b, how, missed) {
    var g = b.prev.gain || {}, me = this.p.view().me, at = String(b.prev.pk).split('.'), ids = Object.keys(g), cur, crowns, self = this, top, over2;
    if (!how) {
      if (missed[b.prev.pk] === undefined) missed[b.prev.pk] = this.skip || (this.gapAt !== null && this.ranAt - this.gapAt < WAKING);
      if (!missed[b.prev.pk]) return false;
      top = Math.max.apply(null, ids.map(function (id) { return g[id]; }).concat([0]));
      over2 = ids.filter(function (id) { return g[id] > 2; }).length;
      return +at[0] === b.gid && +at[1] <= b.no && +at[2] < LO.PHRASES && top < ids.length + (ids.length < 3 ? 1 : 0) && over2 <= 1 &&
        ids.every(function (id) { return g[id] === (g[id] | 0) && g[id] >= 0 && b.players.indexOf(id) >= 0; });
    }
    cur = U.clone(how.cur);
    Object.keys(LO.points(how.speaker, cur).gain).forEach(function (id) { if (!(id in g) && (id !== me || self.done['ob' + b.prev.pk])) cur.objected.push(id); });
    crowns = cur.crown ? [cur.crown, null] : [null].concat(LO.misreadings(cur).map(function (x) { return x.key; }).filter(function (w) { return how.speaker !== me || self.crowned[b.prev.pk] === w; }));
    return crowns.some(function (w) { cur.crown = w; return LO.sameGain(LO.points(how.speaker, cur).gain, g); });
  };

  // The speaker's phrase for the round on the table: { i, text } (i: the card, or the number in the free list). Null for everyone else, and before the deal is done.
  A.phrase = function () {
    var v = this.p.view(), t = this.turn(), deal, i, opts;
    if (!t || t.speaker !== v.me || !t.cur || !t.pub) return null;
    deal = this.deals[t.key];
    if (!deal || deal[0].c !== t.commits[0]) return null;
    i = LO.targetOf(deal[t.cur.k].nonce, t.pub, t.cur); opts = t.cur.free ? LO.free() : LO.options(t.cur);
    return { i: i, text: opts[i] || '' };
  };
  // Can I tap a card now? '' when yes, else why not: 'phase' | 'speaker' | 'watch' | 'picked'.
  A.cannotPick = function () {
    var v = this.p.view(), b = v.board, t = this.turn();
    if (!t || !t.cur || (b.phase !== 'mouth' && b.phase !== 'last') || t.cur.shut) return 'phase';
    if (t.speaker === v.me) return 'speaker';
    if (!this.dealt()) return 'watch';
    if (this.picks[LO.pkey(t)] || t.cur.picks.some(function (p) { return p.id === v.me; })) return 'picked';
    return '';
  };
  // Tap card i, or type what I saw. The first answer is final: only a commitment leaves this device until the lips have closed.
  A.answer = function (v) {
    var t = this.turn(), a = LO.seal(LO.pkey(t), this.p.view().me, v);
    this.picks[LO.pkey(t)] = { v: v, s: a.salt, c: a.c };
    this.p.send({ t: 'pick', pk: LO.pkey(t), c: a.c });
    return true;
  };
  A.pick = function (i) {
    i = i | 0;
    if (this.cannotPick() || this.turn().cur.free || i < 0 || i >= LO.CARDS) return false;
    return this.answer(i);
  };
  A.type = function (text) {
    text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, LO.TEXT_MAX);
    if (this.cannotPick() || !this.turn().cur.free || !LO.norm(text)) return false;
    return this.answer(text);
  };
  // My own answer in the round on the table: 0..3 or the words I typed, or null.
  A.myPick = function () {
    var t = this.turn(), m = t && t.cur ? this.picks[LO.pkey(t)] : null;
    return m ? m.v : null;
  };
  // I answered, but the board took it, or its opening, too late or not at all: it does not count, and the player is told.
  A.tooLate = function () {
    var v = this.p.view(), b = v.board, t = this.turn();
    return !!(t && t.cur && (b.phase === 'laugh' || b.phase === 'show') && this.picks[LO.pkey(t)] && !t.cur.opened[v.me]);
  };
  // What this device remembers as played tonight, given what it remembered before. What other players only say they have
  // played is not taken over; an entry the table has let go (a level that started again) is forgotten during a game.
  A.remember = function (before) {
    var b = this.board(), idle = b.phase === 'lobby' || b.phase === 'over', ids;
    ids = before.filter(function (i) { return idle || b.used.indexOf(i) >= 0; });
    b.used.forEach(function (i) { if (ids.indexOf(i) < 0 && b.told.indexOf(i) < 0) ids.push(i); });
    return ids;
  };
  A.said = function () { var t = this.turn(), b = this.board(); if (t && t.cur && this.isSpeaker() && b.phase === 'mouth' && t.cur.said < LO.PASSES) this.p.send({ t: 'said', pk: LO.pkey(t) }); };
  A.go = function () { var t = this.turn(); if (t && this.isSpeaker() && this.board().phase === 'ready') this.p.send({ t: 'go', key: t.key }); };
  A.pass = function () { var t = this.turn(); if (t && this.isSpeaker() && this.board().phase === 'ready') this.p.send({ t: 'pass', key: t.key }); };
  // The funniest misreading, by its key (LO.misreadings).
  A.crown = function (w) { var t = this.turn(); if (t && t.cur && this.isSpeaker() && this.board().phase === 'laugh') { if (!this.crowned[LO.pkey(t)]) this.crowned[LO.pkey(t)] = w; this.p.send({ t: 'crown', pk: LO.pkey(t), w: w }); } };
  A.next = function () { var t = this.turn(), ph = this.board().phase; if (t && t.cur && this.isSpeaker() && (ph === 'show' || ph === 'laugh')) this.p.send({ t: 'next', pk: LO.pkey(t) }); };
  // For tests: this copy's own secrets only, and only while they are secret (until every answer is in).
  A.mine = function () {
    var b = this.board(), t = this.turn(), ph, m, pk;
    if (!t || !t.cur) return null;
    pk = LO.pkey(t);
    if (this.isSpeaker()) {
      ph = this.phrase();
      if (!ph || this.done['rv' + pk] || !(b.phase === 'read' || b.phase === 'mouth' || b.phase === 'last')) return null;
      return { phrase: ph.text, index: ph.i, free: !!t.cur.free, options: t.cur.free ? LO.free() : LO.options(t.cur) };
    }
    m = this.picks[pk];
    if (!m || this.done['op' + pk] || !(b.phase === 'mouth' || b.phase === 'last')) return null;
    return t.cur.free ? { typed: m.v } : { pick: m.v, options: LO.options(t.cur) };
  };
  LO.Keeper = Keeper;
})(typeof window !== 'undefined' ? window : globalThis);
