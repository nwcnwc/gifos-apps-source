// The Missing Word rules. Pure: no page, no platform, no clock. The scorekeeper's copy runs reduce(); every copy uses
// the same helpers to check a vote and to count the points, so they all agree.
//
//   A turn    one speaker talks for 45 s about a topic without the missing word. At 30 s left a second word goes
//             missing, at 15 s a third. In the second lap the third one is "and". The last 15 s pay double.
//   A catch   any listener stops the clock: "you said it" or "that is not talking" (silence or nonsense). The speaker
//             agrees, or contests and the others vote. An upheld catch is a strike and takes 2 points off the turn, 3
//             when the speaker denied it; three strikes end it. A call that the vote turns down costs its caller 1.
//   The votes the only secret of the game: each voter commits first and opens when everyone has voted, so nobody
//             can wait and copy.
(function (root) {
  'use strict';
  var Party = root.Party, S = Party.secrets;
  var MW = root.MissingWord = {};

  MW.MIN = 3; MW.MAX = 12;
  MW.STRIKES = 3;
  MW.TALK_MS = 45000;        // what the speaker has to fill
  MW.QUIET_MS = 3000;        // "that is not talking" (silence or nonsense) can be called after this much
  MW.BLOCK_MS = 10000;       // a wrong call switches that button off for this much talking time
  MW.READY_MS = 30000;       // the speaker steps up and reads the topic; then the clock starts by itself
  MW.ANSWER_MS = 8000;       // the speaker agrees or contests; no answer goes to the vote
  MW.VOTE_MS = 6000;
  MW.OPEN_MS = 4000;         // the voters open what they committed to
  MW.CALL_MS = 3500;         // the verdict stays on screen, then the talking goes on
  MW.END_MS = 8000;          // the result of the turn stays on screen
  // A press in the last moment needs time to travel: the screens stop at 0, the scorekeeper closes a little later.
  MW.GRACE = 1200; MW.VOTE_GRACE = 1800;
  MW.SLACK = 800;            // two devices' clocks for the same countdown may differ by this much
  MW.POINT_MS = 5000;        // the speaker gets 1 point for each of these, 2 once DOUBLE_MS have been talked
  MW.DOUBLE_MS = 30000;
  MW.CATCH_PTS = 2;
  MW.STRIKE_PTS = 2;         // what a strike takes off the turn (a turn never pays less than 0)
  MW.WORD_AT = [45000, 30000, 15000];   // time left to talk when the first, second and third word go missing
  MW.DENY_PTS = 1;           // and this much more when the speaker denied it and lost the vote
  MW.WRONG_PTS = 1;          // what a call costs that the vote turned down
  MW.WRONG_MAX = 2;          // after so many of those in one turn the caller's buttons are off until the next speaker
  MW.TOPICS_LEFT = 40;       // the players' lists of topics had tonight may never leave fewer than this to draw from
  MW.AND = 'and';            // the last word of the second lap

  MW.topics = function () { return (root.PARTY_CONTENT && root.PARTY_CONTENT.topics) || []; };
  MW.topic = function (i) { return MW.topics()[i] || null; };
  // The missing words of a turn, in the order they go: [{ w: the word, forms: other forms that count too, at }]
  MW.wordList = function (t) {
    var x = t && MW.topic(t.topic), l;
    if (!x) return [];
    l = [[x.banned].concat(x.variants), x.more[0], t.lap >= 2 ? [MW.AND] : x.more[1]];
    return l.map(function (f, i) { return { w: f[0], forms: f.slice(1), at: MW.WORD_AT[i] }; });
  };
  // Those that are out when the screens show this much time left to talk.
  MW.out = function (t, shown) { return MW.wordList(t).filter(function (x, i) { return !i || shown <= x.at; }); };
  MW.words = function (t, shown) { return MW.out(t, shown).map(function (x) { return x.w; }); };
  MW.lapsFor = function (n, cfg) { return cfg && (cfg.laps === 1 || cfg.laps === 2) ? cfg.laps : (n <= 3 ? 2 : 1); };
  // The name of one stretch of talking: the turn, and how many catches came before it. A catch names it, so a late
  // press never lands on the next stretch.
  MW.ck = function (t) { return t.key + '.' + t.calls.length; };
  // Time left to talk / to vote as the screens show it, from what is left on the table's clock.
  MW.talkLeft = function (left) { return Math.max(0, Math.min(MW.TALK_MS, left - MW.GRACE)); };
  MW.voteLeft = function (left) { return Math.max(0, left - MW.VOTE_GRACE); };
  MW.survived = function (left) { return MW.TALK_MS - MW.talkLeft(left); };
  // Why this person cannot press now ('' when they can). left: what is on the table's clock.
  MW.cannotCatch = function (b, id, why, left, slack) {
    var t = b.turn; slack = slack || 0;
    if (!t || b.phase !== 'talk') return 'phase';
    if (t.speaker === id) return 'speaker';
    if (b.players.indexOf(id) < 0) return 'watch';
    if (id in t.block && left > t.block[id] + slack) return 'block';
    if (why === 'quiet' && t.left - left < MW.QUIET_MS - slack) return 'early';
    return '';
  };

  // ---------------------------------------------------------------- votes and points ----
  // What a voter commits to: bound to the catch and to the voter, so a copied commitment opens for nobody else.
  MW.voteText = function (ck, id, v) { return ck + '|' + id + '|' + (v ? 1 : 0); };
  // A tie, and no vote at all, favour the speaker.
  MW.tally = function (cur) {
    var y = 0, n = 0, id; for (id in cur.opened) { if (cur.opened[id].v) y++; else n++; }
    return { yes: y, no: n, ok: y > n };
  };
  // Check a vote as the board shows it. Every copy can run this. Only players at the table vote, once each, and neither
  // the speaker nor the caller.
  MW.checkVote = function (ck, cur, speaker, players) {
    var bad, r = cur.res, y, seen = {};
    if (!r) return true;
    // the speaker's word upholds a call; a call that nobody judged falls, and only when there was no vote at all
    if (r.how !== 'vote') return !cur.votes.length && r.ok === (r.how === 'agree');
    if (cur.votes.some(function (x) { var twice = seen[x.id]; seen[x.id] = 1; return twice || x.id === speaker || x.id === cur.by || players.indexOf(x.id) < 0; })) return false;
    bad = Object.keys(cur.opened).some(function (id) {
      var v = cur.votes.filter(function (x) { return x.id === id; })[0], o = cur.opened[id];
      return !v || !S.checkValue(v.c, o.s, MW.voteText(ck, id, o.v));
    });
    y = MW.tally(cur);
    return !bad && y.ok === r.ok && y.yes === r.yes && y.no === r.no;
  };
  // What the talking alone is worth: 1 for every full 5 s, 2 for each of the last three. 12 at most.
  MW.talkPts = function (ms) { var n = Math.floor(ms / MW.POINT_MS); return n + Math.max(0, n - MW.DOUBLE_MS / MW.POINT_MS); };
  MW.turnPts = function (ms, strikes, denied) { return Math.max(0, MW.talkPts(ms) - MW.STRIKE_PTS * strikes - MW.DENY_PTS * (denied | 0)); };
  MW.deniedIn = function (calls) { return calls.filter(function (c) { return c[1] && c[4]; }).length; };
  // What one call brings the caller. A call that nobody judged costs nothing.
  MW.callPts = function (c) { return c[1] ? MW.CATCH_PTS : c[2] ? 0 : -MW.WRONG_PTS; };
  MW.strikesIn = function (calls) { return calls.filter(function (c) { return c[1]; }).length; };
  // The points of finished turns and of the catches in the one that is on. The scores are always exactly this.
  // log: [{ s: speaker, tp: topic, ms: survived, pts, c: calls, end }]
  // a call: [by, upheld 1|0, nobody judged it 1|0, how long the speaker had talked, upheld although the speaker denied it 1|0]
  MW.count = function (b) {
    var out = {}, add = function (id, n) { out[id] = (out[id] | 0) + n; };
    (b.players || []).forEach(function (id) { out[id] = 0; });
    (b.log || []).forEach(function (e) { add(e.s, e.pts); e.c.forEach(function (c) { add(c[0], MW.callPts(c)); }); });
    if (b.turn && !b.turn.end) b.turn.calls.forEach(function (c) { add(c[0], MW.callPts(c)); });
    return out;
  };

  // ---------------------------------------------------------------- the board ----
  var LIVE = MW.LIVE = ['ready', 'talk', 'claim', 'vote', 'open', 'call'];
  function live(b) { return LIVE.indexOf(b.phase) >= 0; }
  MW.init = function () { return { v: 1, phase: 'lobby', gid: 0, cfg: { laps: 0 }, used: [], had: [], names: {} }; };
  // The speaker holds the floor: away for 15 s ends the turn.
  MW.holders = function (b) { return b && b.turn && live(b) ? [b.turn.speaker] : []; };
  function hereIds(ctx) { return ctx.players.filter(function (p) { return p.here; }).map(function (p) { return p.id; }); }
  function dealtHere(b, ctx) { var h = hereIds(ctx); return h.filter(function (id) { return b.players.indexOf(id) >= 0; }); }
  function listeners(b, ctx) { return dealtHere(b, ctx).filter(function (id) { return id !== b.turn.speaker; }); }
  function voters(b, ctx) { return listeners(b, ctx).filter(function (id) { return id !== b.turn.cur.by; }); }
  function names(b, ctx) { ctx.players.forEach(function (p) { if (p.name) b.names[p.id] = p.name; }); }
  function clock(b, id, ms) { b.clock = { id: id, ms: ms }; }
  function voted(cur, id) { return cur.votes.some(function (v) { return v.id === id; }); }
  function str(x, min, max) { return typeof x === 'string' && x.length >= min && x.length <= max; }

  function start(b, ctx) {
    var ids = hereIds(ctx).slice(0, MW.MAX);
    if (ids.length < MW.MIN) return b;
    b.gid = (b.gid | 0) + 1;
    b.players = ids; b.held = {}; b.log = []; b.no = 0; b.note = null; b.endedBy = null; b.turn = null;
    b.laps = MW.lapsFor(ids.length, b.cfg);
    ids.forEach(function (id) { b.held[id] = 0; });
    b.scores = MW.count(b);
    names(b, ctx);
    return openTurn(b, ctx);
  }
  function over(b, note) { b.phase = 'over'; b.note = note || null; b.turn = null; b.scores = MW.count(b); delete b.clock; return b; }
  // Who speaks after this turn, as things stand now (null: nobody, the game ends).
  MW.upNext = function (b, here) {
    var held, live2, can;
    if (!b.turn || !b.players) return null;
    held = {}; b.players.forEach(function (id) { held[id] = b.held[id] | 0; });
    held[b.turn.speaker] = (held[b.turn.speaker] | 0) + 1;
    live2 = here.filter(function (id) { return b.players.indexOf(id) >= 0; });
    can = live2.filter(function (id) { return held[id] < b.laps; });
    return live2.length < MW.MIN || !can.length ? null : Party.rounds.next(held, live2, b.turn.speaker);
  };
  // A topic this table has not had. When they run out, they start again. What the players' devices had tonight at
  // other tables (had) is left out too, but only while plenty remain: whoever reports nearly everything would
  // otherwise choose the topic.
  MW.pickTopic = function (b, rnd) {
    var all = MW.topics(), free = [], open, i;
    for (i = 0; i < all.length; i++) if (b.used.indexOf(i) < 0) free.push(i);
    if (!free.length) { b.used = []; b.had = []; for (i = 0; i < all.length; i++) free.push(i); }
    open = free.filter(function (x) { return b.had.indexOf(x) < 0; });
    if (open.length < MW.TOPICS_LEFT) open = free;
    return open[Math.floor(rnd() * open.length) % open.length];
  };
  function openTurn(b, ctx) {
    var here = hereIds(ctx), last = b.turn ? b.turn.speaker : null, ids, can, sp, topic;
    // late joiners are dealt in now, level with whoever spoke least
    here.forEach(function (id) {
      if (b.players.indexOf(id) >= 0 || b.players.length >= MW.MAX) return;
      b.players.push(id); Party.rounds.catchUp(b.held, b.players, id);
    });
    names(b, ctx);
    b.scores = MW.count(b);
    ids = dealtHere(b, ctx);
    can = ids.filter(function (id) { return (b.held[id] | 0) < b.laps; });
    if (ids.length < MW.MIN) return over(b, 'few');
    if (!can.length) return over(b, null);
    sp = Party.rounds.next(b.held, ids, last);       // of all here, so the order goes on after the last speaker's seat
    topic = MW.pickTopic(b, ctx.rand); b.used.push(topic);
    b.no = (b.no | 0) + 1;
    b.turn = { no: b.no, key: b.gid + '.' + b.no, speaker: sp, lap: (b.held[sp] | 0) + 1, topic: topic, left: MW.TALK_MS + MW.GRACE, strikes: 0, block: {}, calls: [], cur: null, end: null };
    b.phase = 'ready';
    clock(b, 'ready' + b.turn.key, MW.READY_MS);
    return b;
  }
  function talk(b) {
    b.turn.cur = null; b.phase = 'talk';
    clock(b, 'talk' + MW.ck(b.turn), b.turn.left);
    return b;
  }
  // end: 'time' | 'strikes' | 'left' (the speaker went) | 'alone' (nobody left to listen) | 'ended' (the game was ended).
  // left: what was on the talking clock at that moment. Only a turn that ran its course pays the speaker; catches stand.
  function endTurn(b, end, left) {
    var t = b.turn, ms = b.phase === 'ready' ? 0 : MW.survived(left);
    t.ms = ms; t.pts = end === 'time' || end === 'strikes' ? MW.turnPts(ms, t.strikes, MW.deniedIn(t.calls)) : 0; t.end = end; t.cur = null;
    b.log.push({ s: t.speaker, tp: t.topic, ms: ms, pts: t.pts, c: t.calls, end: end });
    b.scores = MW.count(b);
    b.phase = 'end';
    clock(b, 'end' + t.key, MW.END_MS);
    return b;
  }
  function nextTurn(b, ctx) { b.held[b.turn.speaker] = (b.held[b.turn.speaker] | 0) + 1; return openTurn(b, ctx); }

  function toVote(b, ctx) {
    if (!voters(b, ctx).length) return resolve(b, false, 'novote');
    b.phase = 'vote'; clock(b, 'vote' + MW.ck(b.turn), MW.VOTE_MS + MW.VOTE_GRACE);
    return b;
  }
  function maybeOpen(b, ctx) {
    var c = b.turn.cur, v = voters(b, ctx);
    if (v.every(function (id) { return voted(c, id); })) return closeVote(b);
    return b;
  }
  function closeVote(b) {
    if (!b.turn.cur.votes.length) return resolve(b, false, 'novote');
    b.phase = 'open'; clock(b, 'open' + MW.ck(b.turn), MW.OPEN_MS);
    return b;
  }
  function maybeCount(b, ctx) {
    var c = b.turn.cur, here = hereIds(ctx);
    if (c.votes.every(function (v) { return c.opened[v.id] || here.indexOf(v.id) < 0; })) return count(b);
    return b;
  }
  function count(b) { return resolve(b, MW.tally(b.turn.cur).ok, 'vote'); }
  // how: 'agree' (the speaker), 'vote', 'novote' (contested and nobody voted)
  function resolve(b, ok, how) {
    var t = b.turn, c = t.cur, y = MW.tally(c), none = how === 'novote', off, wrong;
    // A call that nobody judged was not wrong: the first one costs nothing. From the second in the same turn the
    // button rests all the same, or one person could stop the clock for ever.
    // off: 0 the buttons stay on, 1 they rest, 2 they are off until the next speaker.
    wrong = !ok && !none ? 1 + t.calls.filter(function (x) { return x[0] === c.by && !x[1] && !x[2]; }).length : 0;
    off = ok ? 0 : wrong >= MW.WRONG_MAX ? 2 : wrong || t.calls.some(function (x) { return x[0] === c.by && x[2]; }) ? 1 : 0;
    c.res = { ok: ok, how: how, yes: y.yes, no: y.no, off: off, denied: ok && how === 'vote' && c.denied ? 1 : 0 }; c.ck = MW.ck(t);
    t.calls.push([c.by, ok ? 1 : 0, none ? 1 : 0, MW.survived(t.left), c.res.denied]);
    if (ok) t.strikes++;
    if (off) t.block[c.by] = off === 2 ? -1e6 : Math.min(c.by in t.block ? t.block[c.by] : Infinity, t.left - MW.BLOCK_MS);
    b.scores = MW.count(b);
    b.phase = 'call'; clock(b, 'call' + c.ck, MW.CALL_MS);
    return b;
  }
  function afterCall(b) {
    var t = b.turn;
    if (t.strikes >= MW.STRIKES) return endTurn(b, 'strikes', t.left);
    if (MW.talkLeft(t.left) <= 0) return endTurn(b, 'time', 0);
    return talk(b);
  }

  MW.reduce = function (b, ev, ctx) {
    var from = ev.from, idle = b.phase === 'lobby' || b.phase === 'over', t = b.turn, cur = t && t.cur, i, x, n;
    switch (ev.t) {
      case 'laps':
        if (!idle || !ctx.seated(from) || (ev.v !== 1 && ev.v !== 2)) return b;
        b.cfg.laps = ev.v;
        return b;
      case 'seen':
        // the topics this device has already had tonight (kept in its own file): see pickTopic
        if (!idle || !ctx.seated(from) || !Array.isArray(ev.ids)) return b;
        n = MW.topics().length;
        for (i = 0; i < ev.ids.length && i < 400; i++) { x = ev.ids[i]; if (x === (x | 0) && x >= 0 && x < n && b.had.indexOf(x) < 0) b.had.push(x); }
        return b;
      case 'start':
        if (!idle || !ctx.seated(from)) return b;
        return start(b, ctx);
      case 'lobby':
        if (b.phase !== 'over' || !ctx.seated(from)) return b;
        b.phase = 'lobby'; delete b.clock;
        return b;
      case 'end':
        if (idle || b.players.indexOf(from) < 0 || !ctx.seated(from)) return b;
        if (live(b)) endTurn(b, 'ended', b.phase === 'talk' ? ctx.msLeft : t.left);
        b.endedBy = from;
        return over(b, 'ended');
    }
    if (idle || !t) return b;
    if (ev.t === '@people' || ev.t === '@away') {
      names(b, ctx);
      if (!live(b)) return b;
      x = b.phase === 'talk' ? ctx.msLeft : t.left;
      if (!ctx.seated(t.speaker) || (ev.t === '@away' && ev.id === t.speaker)) return endTurn(b, 'left', x);
      if (!listeners(b, ctx).length) return endTurn(b, 'alone', x);
      if (b.phase === 'vote') return maybeOpen(b, ctx);
      if (b.phase === 'open') return maybeCount(b, ctx);
      return b;
    }
    if (ev.t === '@time') {
      switch (b.phase) {
        case 'ready': return talk(b);
        case 'talk': return endTurn(b, 'time', 0);
        case 'claim': return toVote(b, ctx);
        case 'vote': return closeVote(b);
        case 'open': return count(b);
        case 'call': return afterCall(b);
        case 'end': return nextTurn(b, ctx);
      }
      return b;
    }
    if (ev.t === 'go') return from === t.speaker && b.phase === 'ready' && ev.key === t.key ? talk(b) : b;
    if (ev.t === 'next') return from === t.speaker && b.phase === 'end' && ev.key === t.key ? nextTurn(b, ctx) : b;
    if (ev.ck !== MW.ck(t) || !ctx.seated(from) || b.players.indexOf(from) < 0) return b;
    switch (ev.t) {
      case 'caught':
        if ((ev.why !== 'word' && ev.why !== 'quiet') || MW.cannotCatch(b, from, ev.why, ctx.msLeft, MW.SLACK)) return b;
        t.left = Math.min(t.left, ctx.msLeft);
        t.cur = { by: from, why: ev.why, votes: [], opened: {}, res: null };
        b.phase = 'claim'; clock(b, 'claim' + MW.ck(t), MW.ANSWER_MS);
        return b;
      case 'agree':
        if (from !== t.speaker || b.phase !== 'claim') return b;
        return resolve(b, true, 'agree');
      case 'contest':
        if (from !== t.speaker || b.phase !== 'claim') return b;
        cur.denied = 1;
        return toVote(b, ctx);
      case 'vote':
        if (b.phase !== 'vote' || from === t.speaker || from === cur.by || voted(cur, from) || !str(ev.c, 20, 64)) return b;
        cur.votes.push({ id: from, c: ev.c });
        return maybeOpen(b, ctx);
      case 'open':
        if (b.phase !== 'open' || cur.opened[from] || (ev.v !== 0 && ev.v !== 1)) return b;
        x = cur.votes.filter(function (v) { return v.id === from; })[0];
        if (!x || !S.checkValue(x.c, ev.s, MW.voteText(ev.ck, from, ev.v))) return b;
        cur.opened[from] = { v: ev.v, s: String(ev.s) };
        return maybeCount(b, ctx);
    }
    return b;
  };

  // ---------------------------------------------------------------- the final screen ----
  // Best first. Level on points: more catches come first, then fewer strikes. Still level: they share the place.
  MW.standing = function (b) {
    var hit = {}, st = {}, rows = Party.scores.rank(b.scores || {}, b.players || []);
    (b.log || []).forEach(function (e) {
      e.c.forEach(function (c) { if (c[1]) { hit[c[0]] = (hit[c[0]] | 0) + 1; st[e.s] = (st[e.s] | 0) + 1; } });
    });
    function cmp(x, y) { return (y.pts - x.pts) || ((hit[y.id] | 0) - (hit[x.id] | 0)) || ((st[x.id] | 0) - (st[y.id] | 0)); }
    rows.forEach(function (r, i) { r.i = i; });
    rows.sort(function (x, y) { return cmp(x, y) || x.i - y.i; });
    rows.forEach(function (r, i) { r.rank = i && !cmp(rows[i - 1], r) ? rows[i - 1].rank : i + 1; });
    rows.forEach(function (r) { delete r.i; });
    return rows;
  };
  // Each award names everyone who earned it: { ids, n }. tongue: the longest talk without a strike (whole seconds).
  // ears: the most upheld catches. slip: the quickest three strikes, with the topic (never a turn that also won
  // tongue). alarm: the most calls that a vote turned down, two at least.
  MW.awards = function (b) {
    var out = {}, hit = {}, miss = {}, best = null, slip = null;
    function add(o, id) { o[id] = (o[id] | 0) + 1; }
    function put(cur, n, id, no, tp, more) {
      if (!cur || (more ? n > cur.n : n < cur.n)) return { n: n, ids: [id], no: [no], tp: tp };
      if (n === cur.n) { if (cur.ids.indexOf(id) < 0) cur.ids.push(id); cur.no.push(no); }
      return cur;
    }
    (b.log || []).forEach(function (e, no) {
      var from = 0, long = 0;
      e.c.forEach(function (c) {
        if (c[1]) { add(hit, c[0]); long = Math.max(long, c[3] - from); from = c[3]; } else if (!c[2]) add(miss, c[0]);
      });
      if (e.end !== 'time' && e.end !== 'strikes') return;
      long = Math.floor(Math.max(long, e.ms - from) / 1000);
      if (long >= 5) best = put(best, long, e.s, no, e.tp, true);
      if (e.end === 'strikes') slip = put(slip, Math.floor(e.ms / 1000), e.s, no, e.tp, false);
    });
    function top(o) {
      var n = 0, id; for (id in o) n = Math.max(n, o[id]);
      return n ? { n: n, ids: (b.players || []).concat(Object.keys(o)).filter(function (x, i, a) { return o[x] === n && a.indexOf(x) === i; }) } : null;
    }
    if (best) out.tongue = { ids: best.ids, n: best.n };
    if (top(hit)) out.ears = top(hit);
    if (slip && !slip.no.some(function (x) { return best && best.no.indexOf(x) >= 0; })) out.slip = { ids: slip.ids, n: slip.n, topic: slip.ids.length === 1 ? slip.tp : null };
    if (top(miss) && top(miss).n >= 2) out.alarm = top(miss);
    return out;
  };

  MW.game = { id: 'missing-word', init: MW.init, reduce: MW.reduce, holders: MW.holders };
})(typeof window !== 'undefined' ? window : globalThis);
