// The Missing Word: what each copy does with votes, and what it checks for its player. No page code here, so the
// same steps run in tests. One Keeper per copy; call step() whenever the table changed and a few times a second.
//
//   a voter    commits to Yes or No, and opens it when everyone has voted
//   everyone   remembers the commitments as they stood when the vote closed, and sees it when one is changed after that,
//              checks every vote, keeps the verdicts it saw, counts the points itself, and tells its player when
//              the board says something else
//   everyone   signs what they pressed (their "word"), and looks for that word behind every catch and every vote on the
//              board: the scorekeeper writes the board, but it cannot sign for anybody else
(function (root) {
  'use strict';
  var MW = root.MissingWord, Party = root.Party, S = Party.secrets;

  var NAP = 5000;         // no step for this long: this copy was not running
  var STALL = 15000;      // no new board for this long while a clock ran (one comes every 10 s): the connection stood still
  var AWAKE = 10000;      // after a nap it takes what it missed as it is, for this long
  var WOKE = 70000;       // after a nap it may find the others at another table for this long, and says nothing about it
  var WORD_MS = 8000;     // rows travel apart: a player's word may arrive this much later than the board that needs it
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  function Keeper(party) {
    this.p = party;
    this.votes = {};      // catch -> { v, s, c }: this copy's own vote
    this.did = {};        // catch -> what this copy itself pressed: 'caught' | 'agree' | 'contest'
    this.sent = {};       // catch -> steps since this copy pressed
    this.done = {};
    this.saw = {};        // catch -> this copy was here while the talking before it was on
    this.calls = {};      // catch -> [by, upheld, denied], as this copy saw it
    this.saved = [];      // topics this device has had tonight (the app loads and keeps them)
    this.seenSig = '';
    this.sealed = {};     // catch -> { voter: commitment }, as they stood when the vote closed
    this.tb = null;       // the table these belong to
    this.gid = null; this.off = 0;
    this.warn = '';       // about the catch on the table: 'mine' | 'vote' | 'lost' (my own vote is not in the count)
    this.forged = false;  // a catch or a vote that nobody confirmed: said until the next game
    this.word = { a: [], y: [], v: [] };   // what I pressed: catches called, catches admitted, [catch, sealed vote]
    this.heard = {};      // player -> what they signed, as this copy read it
    this.how = {};        // catch -> 'agree' | 'vote' | 'novote', as this copy saw the verdict
    this.asked = {};      // every catch and vote that stood on the board -> since when it waits for that word (0: settled)
    this.open = [];       // those that wait
    this.met = {}; this.epoch = {}; this.keyAt = {};      // people seen here; how often their key changed, and when
    this.kept = [];       // the finished turns as this copy first saw them
    this.turns = {};      // the turns this copy saw being played: speaker and topic (1: taken as it is)
    this.laps = 0; this.ph = ''; this.term = 0;
    this.at = 0; this.news = ''; this.newsAt = 0; this.blindTill = 0; this.wokeAt = -WOKE;
    this.strange = false; // the table was exchanged for one that this copy cannot connect with its game
    this.swapped = false; // a vote was changed after it was sealed: said until the next game
    this.warnCk = '';
    this.scoreWarn = false;
  }
  var K = Keeper.prototype;
  K.board = function () { return this.p.view().board; };
  K.turn = function () { var b = this.board(); return b && b.turn && b.phase !== 'lobby' && b.phase !== 'over' ? b.turn : null; };
  K.dealt = function () { var v = this.p.view(), b = v.board; return !!(b && b.players && b.players.indexOf(v.me) >= 0 && v.seated); };
  K.isSpeaker = function () { var t = this.turn(); return !!(t && t.speaker === this.p.view().me); };

  K.step = function () {
    var v = this.p.view(), b = v.board, me = v.me, t, ck, cur, my, miss, sig;
    if (!b || !me) return;
    this.awake(v, b);
    this.sameTable();
    this.newGame(b);
    this.strange = false;
    this.hear(v, b);
    if ((b.phase === 'lobby' || b.phase === 'over') && v.seated && this.saved.length) {
      miss = this.saved.filter(function (i) { return b.used.indexOf(i) < 0 && b.had.indexOf(i) < 0; }); sig = b.gid + ':' + miss.join(',');
      if (miss.length && sig !== this.seenSig) { this.seenSig = sig; this.p.send({ t: 'seen', ids: miss }); }
    }
    t = this.turn();
    if (t) {
      cur = t.cur; ck = cur && cur.ck ? cur.ck : MW.ck(t);
      if (this.warnCk !== ck) { this.warnCk = ck; this.warn = ''; }
      if (b.phase === 'talk') {
        this.saw[ck] = 1;
        // my press was read and turned down (two clocks may differ a little) and the talking goes on: I may press again
        if (this.did[ck] === 'caught' && ++this.sent[ck] > 5 && !this.p.pending(me).some(function (e) { return e.t === 'caught' && e.ck === ck; })) delete this.did[ck];
      }
      this.seal(b, t);        // before this copy opens anything
      my = this.votes[ck];
      if (b.phase === 'open' && my && !cur.opened[me] && !this.done['op' + ck] && cur.votes.some(function (x) { return x.id === me && x.c === my.c; })) {
        this.done['op' + ck] = 1;
        this.p.send({ t: 'open', ck: ck, v: my.v, s: my.s });
      }
      if (b.phase === 'call' && cur && !this.done['ck' + ck]) {
        this.done['ck' + ck] = 1;
        this.calls[ck] = [cur.by, cur.res.ok ? 1 : 0, cur.res.denied ? 1 : 0];
        this.how[ck] = cur.res.how;
        if (!MW.checkVote(ck, cur, t.speaker, b.players)) this.warn = 'vote';
        // something is written under my name that I did not do (only judged when this copy saw the whole catch)
        if (this.saw[ck] && ((cur.by === me && this.did[ck] !== 'caught') || (t.speaker === me && cur.res.denied && this.did[ck] !== 'contest') || (t.speaker === me && cur.res.how === 'agree' && this.did[ck] !== 'agree') ||
          (cur.opened[me] && (!my || my.v !== cur.opened[me].v)))) this.warn = 'mine';
      }
    }
    this.confirm(b, t);
    this.audit(b, v.term);
    this.ph = b.phase; this.term = v.term;
  };
  K.T = function () { return this.p.table || this.p; };
  // Was this copy watching all the time? What went by while it slept, or while its connection stood still, it cannot judge.
  K.awake = function (v, b) {
    var now = this.T().clk(), sig = v.term + '.' + v.rev, k;
    if (this.at && now - this.at > NAP) {
      this.blindTill = now + AWAKE; this.wokeAt = now;
      for (k in this.asked) if (this.asked[k]) this.asked[k] = now;
    }
    this.at = now;
    if (sig === this.news) return;
    if (this.newsAt && now - this.newsAt > STALL && this.ph && this.ph !== 'lobby' && this.ph !== 'over') this.blindTill = Math.max(this.blindTill, now);
    this.news = sig; this.newsAt = now;
  };
  // Was a game on when this copy last looked?
  K.playing = function () { return !!this.ph && this.ph !== 'lobby' && this.ph !== 'over'; };
  K.blind = function () { return this.at <= this.blindTill; };
  // A new game wipes what was noticed in the old one. So it is believed only when the old one had ended on this copy.
  // The first board this copy sees is its starting point: it judges nothing that was on it. Warnings stay until a game
  // has ended here, whatever else changes.
  K.newGame = function (b) {
    var first = this.gid === null, self = this, n;
    if (this.gid === b.gid || !b.players) return;
    n = !first && this.playing() && !this.blind();
    this.gid = b.gid; this.kept = []; this.turns = {}; this.laps = b.laps;
    if (n) { this.scoreWarn = true; return; }
    this.calls = {}; this.off = 0;
    if (!this.playing()) { this.scoreWarn = false; this.swapped = false; this.forged = false; }
    if (this.strange) this.scoreWarn = true;
    if (!first) return;
    b.log.forEach(function (e, i) { self.turns[b.gid + '.' + (i + 1)] = 1; });
    this.claims(b, b.turn).forEach(function (c) { self.asked[c.tag] = 0; });
    if (b.turn && b.turn.cur) this.asked['c|' + (b.turn.cur.ck || MW.ck(b.turn))] = 0;
  };

  // ---------------------------------------------------------------- everybody's word ----
  // My presses stand in a row of my own, signed by this device, for the whole game. It goes out before the press does.
  K.say = function (kind, x) { this.word[kind].push(x); this.p.put(this.T().main || 'table', 'word:' + this.p.view().me, this.word); };
  K.hear = function (v, b) {
    var T = this.T(), self = this, ids = {}, main = T.main || 'table';
    v.players.concat(v.watchers || []).forEach(function (p) { self.met[p.id] = 1; ids[p.id] = 1; });
    (b.players || []).forEach(function (id) { ids[id] = 1; });
    Object.keys(ids).forEach(function (id) {
      var h = self.heard[id] || (self.heard[id] = {}), w = T.get(main, 'word:' + id), n = T.keyEpoch(id);
      if (has(self.epoch, id) && self.epoch[id] >= 0 && self.epoch[id] !== n) self.keyAt[id] = self.at;
      self.epoch[id] = n;
      if (w && Array.isArray(w.a) && Array.isArray(w.y) && Array.isArray(w.v)) {
        w.a.forEach(function (ck) { h['a|' + ck] = 1; });
        w.y.forEach(function (ck) { h['y|' + ck] = 1; });
        w.v.forEach(function (x) { if (Array.isArray(x)) { h['v|' + x[0]] = 1; h['v|' + x[0] + '|' + x[1]] = 1; } });
      }
      T.recent(id).forEach(function (e) {
        if (e.t === 'caught') h['a|' + e.ck] = 1;
        if (e.t === 'agree') h['y|' + e.ck] = 1;
        if (e.t === 'vote') { h['v|' + e.ck] = 1; h['v|' + e.ck + '|' + e.c] = 1; }
      });
    });
  };
  K.said = function (id, what) { return !!(this.heard[id] && this.heard[id][what]); };
  // Somebody whose word this copy may have missed: their key is not known yet, or their device restarted just then.
  // A name that was never in the room is no such person, and neither is the scorekeeper who wrote the board: what that
  // player pressed was signed on the same device before the board was. Each missing word is excused for its own player only.
  K.unsure = function (id, since, sk) {
    if (id === sk || id === this.p.view().me || !this.met[id]) return false;
    return !this.T().hasKey(id) || (has(this.keyAt, id) && this.keyAt[id] > since - NAP);
  };
  // Everything on the board that somebody must have pressed: catches, calls that a vote turned down (they cost a point),
  // and the votes of the call that is on.
  K.claims = function (b, t) {
    var out = [];
    function calls(key, speaker, list) { list.forEach(function (c, i) { if (c[1] || !c[2]) out.push({ tag: 'c|' + key + '.' + i, ck: key + '.' + i, by: c[0], speaker: speaker, down: !c[1] }); }); }
    (b.log || []).forEach(function (e, i) { calls(b.gid + '.' + (i + 1), e.s, e.c); });
    if (t && !t.end) {
      calls(t.key, t.speaker, t.calls);
      if (t.cur) t.cur.votes.forEach(function (x) { var ck = t.cur.ck || MW.ck(t); out.push({ tag: 'v|' + ck + '|' + x.id + '|' + x.c, voter: x.id, what: 'v|' + ck + '|' + x.c }); });
    }
    return out;
  };
  K.confirm = function (b, t) {
    var self = this;
    this.claims(b, t).forEach(function (c) {
      if (has(self.asked, c.tag)) return;
      self.asked[c.tag] = self.at; c.players = b.players.slice(); c.sk = self.p.view().scorekeeper; self.open.push(c);
    });
    // a vote is gone from the board after a few seconds; it is judged all the same
    this.open = this.open.filter(function (c) {
      var at = self.asked[c.tag], voters, how, open, called, upheld, doubt = function (id) { return self.unsure(id, at, c.sk); };
      if (c.voter) {
        if (self.said(c.voter, c.what)) { self.asked[c.tag] = 0; return false; }
        open = doubt(c.voter);
      } else {
        // a catch needs the word of the caller, and of the speaker who admitted it or of somebody who voted
        how = c.down ? 'vote' : self.how[c.ck];
        voters = c.players.filter(function (id) { return id !== c.by && id !== c.speaker; });
        called = self.said(c.by, 'a|' + c.ck);
        upheld = (how !== 'vote' && self.said(c.speaker, 'y|' + c.ck)) || (how !== 'agree' && voters.some(function (id) { return self.said(id, 'v|' + c.ck); }));
        if (called && upheld) { self.asked[c.tag] = 0; return false; }
        open = (called || doubt(c.by)) && (upheld || (how === 'vote' ? [] : [c.speaker]).concat(how === 'agree' ? [] : voters).some(doubt));
      }
      if (self.at - at < WORD_MS) return true;
      self.asked[c.tag] = 0;
      if (!open) self.forged = true;
      return false;
    });
  };
  // The names of the catches start again at a new table, so nothing kept from the old one may be used there. But the
  // scorekeeper writes the name of the table too. A table that takes the place of the game this copy was watching, or
  // that brings catches or turns this copy never saw, is a warning. Before anybody has talked nothing is lost: two
  // tables that were set up at the same moment become one. A device that slept may find the others somewhere else.
  K.sameTable = function () {
    var T = this.p.table || this.p, tb = T.board ? String(T.board.tb || '') : '', b = this.board(), t = b && b.turn;
    if (!tb || tb === this.tb) return;
    if (this.tb !== null && this.renamed()) { this.tb = tb; return; }
    if (this.tb !== null) {
      this.strange = this.gid !== null && this.at - this.wokeAt > WOKE && 
        ((this.playing() && Object.keys(this.saw).length > 0) || (b.log || []).length > 0 || !!(t && (t.cur || t.calls.length)));
      if (this.strange) this.scoreWarn = true;
      this.word = { a: [], y: [], v: [] }; this.heard = {}; this.how = {}; this.asked = {}; this.open = []; this.votes = {}; this.did = {}; this.sent = {}; this.done = {}; this.saw = {}; this.sealed = {}; this.gid = null;
    }
    this.tb = tb;
  };
  // Another table does not hold a finished turn, or a turn, that this copy already knows: then it is the same game with the
  // name painted over, and nothing is forgotten.
  K.renamed = function () {
    var b = this.board(), t = b.turn;
    if (this.gid === null || !b.players) return false;
    if (this.kept.length && b.log.length) return JSON.stringify(b.log[0]) === this.kept[0];
    return !!(t && this.known && t.key + '|' + t.speaker + '|' + t.topic === this.known);
  };
  // A sealed vote is worth nothing if it can be exchanged once the openings can be read, and the scorekeeper writes
  // the board. Every copy keeps the commitments of the first board that asks for the openings, before it sends its
  // own. From then on none may be added or exchanged, and none may go missing while its voter is here. A copy that
  // came later (a late joiner, a reloaded page) has nothing to compare and says nothing.
  K.seal = function (b, t) {
    var cur = t.cur, ck, was, now = {}, id, me = this.p.view().me, my;
    if (!cur || (b.phase !== 'vote' && b.phase !== 'open' && b.phase !== 'call')) return;
    ck = t.key + '.' + (b.phase === 'call' ? t.calls.length - 1 : t.calls.length);
    cur.votes.forEach(function (x) { now[x.id] = x.c; });
    was = this.sealed[ck];
    if (!was) {
      if (b.phase === 'call' && this.votes[ck] && !now[me] && !this.warn) this.warn = 'lost';       // nothing was opened at all
      if (b.phase !== 'open') return;
      this.sealed[ck] = now; my = this.votes[ck];
      if (now[me] && my && now[me] !== my.c) this.warn = 'mine';      // a commitment under my name that is not mine
      if (my && !now[me]) this.warn = 'lost';                         // it came too late, or it was left out
      return;
    }
    if (cur.votes.length !== Object.keys(now).length) this.swapped = true;
    for (id in now) if (was[id] !== now[id]) this.swapped = true;
    for (id in was) if (!now[id] && this.here(id)) this.swapped = true;
  };
  K.here = function (id) { return this.p.view().players.some(function (p) { return p.id === id && p.here; }); };
  // The scores must be the points of the turns, and the turns must hold the verdicts this copy saw.
  K.audit = function (b, term) {
    var bad = false, want, id, ck, p, e, c, t = b.turn, n, had = {}, self = this, took = term !== this.term, blind = this.blind();
    if (!b.scores || !b.players) return;
    if (t && !t.end) this.known = t.key + '|' + t.speaker + '|' + t.topic;
    // One finished turn for every turn played, each seen by this copy, nobody more often than agreed, and none changed
    // afterwards. Only the last one may differ when somebody else took the scorekeeping over: they may finish it again.
    n = b.log.length;
    if (t && (b.phase !== 'end' || t.end === 'left' || t.end === 'alone' || blind)) this.turns[t.key] = t.speaker + '|' + t.topic;
    if (n !== (t && b.phase !== 'end' ? t.no - 1 : b.no) || b.laps !== this.laps || (t && this.saw[t.key + '.0'] && t.strikes !== MW.strikesIn(t.calls))) bad = true;
    if (this.kept.length > n && took && this.kept.length === n + 1) this.kept.pop();
    if (this.kept.length > n) bad = true;
    b.log.forEach(function (x, i) {
      var key = b.gid + '.' + (i + 1), j = JSON.stringify(x);
      had[x.s] = (had[x.s] | 0) + 1;
      if (had[x.s] > b.laps) bad = true;
      if (blind) self.turns[key] = 1;
      if (self.turns[key] !== 1 && self.turns[key] !== x.s + '|' + x.tp) bad = true;
      if (!self.kept[i] || (took && i === n - 1)) self.kept[i] = j; else if (self.kept[i] !== j) bad = true;
    });
    want = MW.count(b);
    for (id in want) if ((b.scores[id] | 0) !== want[id]) bad = true;
    b.log.forEach(function (x) { if (x.pts !== (x.end === 'time' || x.end === 'strikes' ? MW.turnPts(x.ms, MW.strikesIn(x.c), MW.deniedIn(x.c)) : 0) || x.ms > MW.TALK_MS) bad = true; });
    for (ck in this.calls) {
      p = ck.split('.'); e = b.log[p[1] - 1] ? b.log[p[1] - 1].c : b.turn && b.turn.key === p[0] + '.' + p[1] ? b.turn.calls : null;
      c = e && e[p[2]];
      if (!c || c[0] !== this.calls[ck][0] || c[1] !== this.calls[ck][1] || (c[4] ? 1 : 0) !== this.calls[ck][2]) bad = true;
    }
    this.off = bad ? this.off + 1 : 0;
    if (this.off >= 8) this.scoreWarn = true;
  };

  // ---------------------------------------------------------------- what the player presses ----
  // Can I press now? '' when yes, else 'phase' | 'speaker' | 'watch' | 'block' | 'early' | 'time' | 'sent'.
  K.cannotCatch = function (why) {
    var v = this.p.view(), t = this.turn(), left = this.p.msLeft();
    if (!t || v.board.phase !== 'talk') return 'phase';
    if (!v.seated) return 'watch';
    if (this.did[MW.ck(t)]) return 'sent';
    if (MW.talkLeft(left) <= 0) return 'time';
    return MW.cannotCatch(v.board, v.me, why, left);
  };
  K.caught = function (why) {
    var t = this.turn();
    if (this.cannotCatch(why)) return false;
    this.did[MW.ck(t)] = 'caught'; this.sent[MW.ck(t)] = 0; this.say('a', MW.ck(t)); this.p.send({ t: 'caught', ck: MW.ck(t), why: why });
    return true;
  };
  // I pressed as well, and someone else was faster.
  K.beaten = function () { var t = this.turn(); return !!(t && t.cur && t.cur.by !== this.p.view().me && this.did[t.cur.ck || MW.ck(t)] === 'caught'); };
  K.cannotAnswer = function () { var t = this.turn(); return !t || this.board().phase !== 'claim' || !this.isSpeaker() || !!this.did[MW.ck(t)]; };
  K.answer = function (fair) {
    var t = this.turn();
    if (this.cannotAnswer()) return false;
    this.did[MW.ck(t)] = fair ? 'agree' : 'contest'; if (fair) this.say('y', MW.ck(t)); this.p.send({ t: fair ? 'agree' : 'contest', ck: MW.ck(t) });
    return true;
  };
  // '' when I may vote, else 'phase' | 'speaker' | 'watch' | 'by' (I made the call) | 'voted' | 'time'
  K.cannotVote = function () {
    var v = this.p.view(), t = this.turn(), me = v.me;
    if (!t || v.board.phase !== 'vote') return 'phase';
    if (t.speaker === me) return 'speaker';
    if (t.cur.by === me) return 'by';
    if (!this.dealt()) return 'watch';
    if (this.votes[MW.ck(t)] || t.cur.votes.some(function (x) { return x.id === me; })) return 'voted';
    return MW.voteLeft(this.p.msLeft()) <= 0 ? 'time' : '';
  };
  K.vote = function (yes) {
    var t = this.turn(), ck, a, v = yes ? 1 : 0;
    if (this.cannotVote()) return false;
    ck = MW.ck(t); a = S.commitValue(MW.voteText(ck, this.p.view().me, v));
    this.votes[ck] = { v: v, s: a.salt, c: a.c };
    this.say('v', [ck, a.c]);
    this.p.send({ t: 'vote', ck: ck, c: a.c });
    return true;
  };
  K.myVote = function () { var t = this.turn(), m = t && this.votes[t.cur && t.cur.ck ? t.cur.ck : MW.ck(t)]; return m ? m.v : null; };
  K.go = function () { var t = this.turn(); if (t && this.isSpeaker() && this.board().phase === 'ready') this.p.send({ t: 'go', key: t.key }); };
  K.next = function () { var t = this.turn(); if (t && this.isSpeaker() && this.board().phase === 'end') this.p.send({ t: 'next', key: t.key }); };
  // For tests: this copy's own vote, and only while it is secret.
  K.mine = function () {
    var b = this.board(), t = this.turn(), m;
    if (!t || (b.phase !== 'vote' && b.phase !== 'open')) return null;
    m = this.votes[MW.ck(t)];
    return m && !this.done['op' + MW.ck(t)] ? { vote: m.v, ck: MW.ck(t) } : null;
  };
  MW.Keeper = Keeper;
})(typeof window !== 'undefined' ? window : globalThis);
