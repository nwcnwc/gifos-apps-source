// Lips Only rules. Pure: no page, no platform, no clock. The scorekeeper's copy runs reduce(); every copy uses
// the same helpers to check a reveal and to count the points, so they all agree.
//
//   A turn     one speaker, four phrases, each harder to read than the one before. Three come with four cards to
//              tap; the last has NO cards: every reader types what they think they saw, and the speaker crowns
//              the funniest misreading.
//   The secret which phrase the speaker mouths. It is a PRIVATE FAIR DRAW (party-kit): the speaker locks four
//              commitments before anyone adds randomness, so only the speaker's device can work the phrase out
//              and the speaker cannot choose it.
//   The answers  each reader commits to one tap or one typed line (the first is final) and opens it after the lips
//              have closed. The commitment names the player and the phrase, so a copy of a neighbour's is worth nothing
//              under another name, and nobody can change their mind.
(function (root) {
  'use strict';
  var Party = root.Party, S = Party.secrets, U = Party.util;
  var LO = root.LipsOnly = {};

  LO.MIN = 3; LO.MAX = 12;
  LO.PHRASES = 4;            // phrases in a turn: three with cards, then a free one
  LO.CARDS = 4;              // cards on show in a round with cards
  LO.TEXT_MAX = 40;          // letters in a typed answer
  LO.FREE_ID = 1000;         // free phrases are listed among the used ones from this number on
  LO.PASSES = 3;             // the speaker may say it this many times
  LO.READY_MS = 20000;       // the speaker checks that the mouth is in the picture, and mutes
  LO.READ_MS = 5000;         // readers look at the four cards before the lips move: at least this, longer for long ones
  LO.READ_MAX_MS = 7000;
  LO.MOUTH_MS = 15000;       // the speaker mouths the phrase
  LO.LAST_MS = 6000;         // last call for readers who have not tapped yet
  LO.GRACE_MS = 2000;        // then nobody can tap any more, but a tap already on its way still counts
  LO.TYPE_MS = 20000;        // the same in the round without cards: time to type
  LO.LAUGH_MS = 20000;       // the speaker reads the misreadings out and crowns one; 2 s more for each beyond three
  LO.OPEN_MS = 5000;         // the speaker and the readers open what they committed to
  LO.WAIT_MS = 30000;        // ... and this much longer when somebody has just left: a device that got the game through
                             // the one that left may hear nothing for up to half a minute, and nothing is lost by waiting
  LO.SHOW_MS = 6000;         // the reveal stays on screen
  LO.VOID_MS = 4000;         // "nobody scores" stays on screen
  LO.SETS_LEFT = 5;          // what players say they have played leaves at least this many sets of every level ...
  // ... and half of the free list. No more than that half is ever kept out of the draw, so the list never narrows to a few.
  LO.freeOut = function () { return Math.floor(LO.free().length / 2); };

  LO.sets = function () { return (root.PARTY_CONTENT && root.PARTY_CONTENT.sets) || []; };
  LO.set = function (i) { return LO.sets()[i] || null; };
  // The four phrases of a phrase round, in the order shown on every screen.
  LO.options = function (cur) {
    var s = cur && !cur.free ? LO.set(cur.set) : null;
    return s && cur.order ? cur.order.map(function (j) { return s.p[j]; }) : [];
  };
  LO.pkey = function (t) { return t.key + '.' + t.k; };
  // Which card the speaker mouths: only a device that holds the nonce can work this out before the reveal.
  LO.target = function (nonce, pub) { return S.draw(nonce, pub, LO.CARDS, 1)[0]; };
  // The same for the round on the table: one of its four cards, or one phrase of the free list (never one of `skip`).
  LO.free = function () { return (root.PARTY_CONTENT && root.PARTY_CONTENT.free) || []; };
  LO.targetOf = function (nonce, pub, cur) { return cur.free ? S.draw(nonce, pub, LO.free().length, 1, cur.skip)[0] : LO.target(nonce, pub); };
  // What was said in a round that has been opened, as words.
  LO.saidText = function (cur) { return cur.target == null ? '' : (cur.free ? LO.free()[cur.target] : LO.options(cur)[cur.target]) || ''; };
  // Longer cards get more reading time.
  LO.readMs = function (cur) {
    var n = LO.options(cur).join('').length;
    return Math.max(LO.READ_MS, Math.min(LO.READ_MAX_MS, 3000 + 40 * n));
  };
  // The level of each round of a turn. The second one gets harder in the second half of the game.
  LO.level = function (k, no, left) { return k === 0 ? 1 : k === 1 ? (no * 2 <= no - 1 + left ? 2 : 3) : k === 2 ? 4 : 0; };
  // The name of one deal: the four commitments together. A reader's randomness names it.
  LO.dealId = function (commits) { return U.hashId.apply(null, ['lips-only deal v1'].concat(commits)); };
  LO.lapsFor = function (n, cfg) { return cfg && (cfg.laps === 1 || cfg.laps === 2) ? cfg.laps : 1; };      // (four people, one turn each: ten minutes)

  // ---------------------------------------------------------------- typed answers ----
  // Case, punctuation, a/an/the, small numbers in digits, spacing and a slip of the finger do not matter. A letter
  // that stands for another sound does: "Pack the mat" is a misreading of "Pack the bat", not a typing mistake.
  var NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  var ALIKE = { mom: 'mum', moms: 'mums', mustache: 'moustache', pajamas: 'pyjamas', favorite: 'favourite', yogurt: 'yoghurt', ok: 'okay', neighbor: 'neighbour' };
  LO.norm = function (text) {
    return String(text == null ? '' : text).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .replace(/60/g, 'sixty').replace(/30/g, 'thirty')
      .replace(/\d+/g, function (d) { return ' ' + (NUM[+d] || d) + ' '; }).replace(/&/g, ' and ').replace(/['\u2019`]/g, '')
      .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
      .replace(/\bi am\b/g, 'im').replace(/\b(that|there|it) is\b/g, '$1s').replace(/\bdo not\b/g, 'dont')
      .split(' ').filter(function (w) { return w && w !== 'a' && w !== 'an' && w !== 'the'; }).map(function (w) { return ALIKE[w] || w; }).join(' ');
  };
  function single(w) { return w.replace(/(.)\1+/g, '$1'); }
  function slip(a, b) {
    var i, x;
    if (a === b || single(a) === single(b)) return true;
    if (a[0] !== b[0]) return false;
    if (a.length === b.length) {                                             // two neighbours swapped
      if (a.length < 5) return false;
      for (i = 0; i < a.length && a[i] === b[i];) i++;
      return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
    }
    if (a.length > b.length) { x = a; a = b; b = x; }                         // one letter left out of a long word
    if (a.length < 7 || b.length !== a.length + 1) return false;
    for (i = 0; i < a.length && a[i] === b[i];) i++;
    return a.slice(i) === b.slice(i + 1);
  }
  LO.sameText = function (typed, phrase) {
    var a = LO.norm(typed), b = LO.norm(phrase), x, y;
    if (!a || !b) return false;
    if (a === b || a.replace(/ /g, '') === b.replace(/ /g, '')) return true;
    x = a.split(' '); y = b.split(' ');
    return x.length === y.length && x.every(function (w, i) { return slip(w, y[i]); });
  };
  // An answer on its way to the board: sealed under the name of its player and the phrase it is for.
  LO.seal = function (pk, id, v) { return S.commitValue([pk, id, v]); };
  LO.checkSeal = function (c, salt, pk, id, v) { return S.checkValue(c, salt, [pk, id, v]); };
  LO.isRight = function (cur, v) { return cur.free ? LO.sameText(v, LO.free()[cur.target]) : v === cur.target; };
  // The typed answers of a round that has been opened, the same words together, in the order they came:
  // [{ key, text, ids, right }]. An answer its own player objected to is left out.
  LO.answers = function (cur) {
    var out = [], at = {};
    if (!cur || !cur.free || cur.target == null) return out;
    cur.picks.forEach(function (p) {
      var o = cur.opened[p.id], right, key;
      if (!o || (cur.objected || []).indexOf(p.id) >= 0) return;
      right = LO.isRight(cur, o.v); key = right ? '=' : LO.norm(o.v) || String(o.v);
      if (!at[key]) out.push(at[key] = { key: key, text: right ? LO.free()[cur.target] : String(o.v), ids: [], right: right });
      at[key].ids.push(p.id);
    });
    return out;
  };
  LO.misreadings = function (cur) { return LO.answers(cur).filter(function (a) { return !a.right; }); };

  // ---------------------------------------------------------------- points ----
  // With cards: a right pick 1, the first right pick 1 more, the speaker 1 for every reader who got it.
  // Without cards: the right words 2, the misreading the speaker crowned 1, the speaker 1 for every reader who got it.
  // picks: [{ id, c }] in the order they arrived. opened: { id: { v } }. Returns { gain: { id: pts }, first, right: [ids] }.
  LO.points = function (speaker, cur) {
    var gain = {}, right = [], first = null, picks = cur.picks || [], opened = cur.opened || {}, laugh;
    picks.forEach(function (p) {
      var o = opened[p.id];
      if (!o || p.id === speaker) return;
      gain[p.id] = 0;
      if (!LO.isRight(cur, o.v)) return;
      right.push(p.id); gain[p.id] = cur.free ? 2 : 1;
      if (!cur.free && first === null) { first = p.id; gain[p.id] = 2; }
    });
    // an answer its own player objected to is struck; the bonus for the first right tap is not handed on
    (cur.objected || []).forEach(function (id) {
      if (!(id in gain)) return;
      delete gain[id];
      if (right.indexOf(id) >= 0) right.splice(right.indexOf(id), 1);
      if (first === id) first = null;
    });
    laugh = cur.free && cur.crown ? LO.misreadings(cur).filter(function (a) { return a.key === cur.crown; })[0] : null;
    if (laugh) laugh.ids.forEach(function (id) { gain[id] = 1; });
    gain[speaker] = right.length;
    return { gain: gain, first: first, right: right, laugh: laugh ? laugh.ids : [] };
  };
  // Check the speaker's reveal and every opened pick against what the board holds. Every copy can run this.
  LO.check = function (t, cur) {
    if (!cur || !cur.rv) return { ok: false, why: 'none' };
    if (!S.checkCommit(t.commits[cur.k], cur.rv.salt, cur.rv.nonce)) return { ok: false, why: 'commit' };
    if (cur.free && (cur.skip || []).length > LO.freeOut()) return { ok: false, why: 'list' };
    if (t.pub !== S.publicValue(t.seeds || {})) return { ok: false, why: 'draw' };
    if (LO.targetOf(cur.rv.nonce, t.pub, cur) !== cur.target) return { ok: false, why: 'card' };
    var bad = (cur.picks || []).filter(function (p) { var o = cur.opened[p.id]; return o && !LO.checkSeal(p.c, o.s, LO.pkey(t), p.id, o.v); });
    if (bad.length) return { ok: false, why: 'pick' };
    var pts = LO.points(t.speaker, cur);
    if (!LO.sameGain(pts.gain, cur.gain || {})) return { ok: false, why: 'points' };
    return { ok: true };
  };
  LO.sameGain = function (a, b) { return JSON.stringify(sorted(a)) === JSON.stringify(sorted(b)); };
  function sorted(o) { var out = {}; Object.keys(o).sort().forEach(function (k) { out[k] = o[k]; }); return out; }

  // ---------------------------------------------------------------- the board ----
  LO.init = function () { return { v: 1, phase: 'lobby', gid: 0, cfg: { laps: 0 }, used: [], told: [], names: {} }; };
  LO.holders = function (b) {
    if (!b || !b.turn) return [];
    return ['ready', 'read', 'mouth', 'last', 'open'].indexOf(b.phase) >= 0 ? [b.turn.speaker] : [];
  };
  function hereIds(ctx) { return ctx.players.filter(function (p) { return p.here; }).map(function (p) { return p.id; }); }
  function dealtHere(b, ctx) { var h = hereIds(ctx); return (b.players || []).filter(function (id) { return h.indexOf(id) >= 0; }); }
  function readers(b, ctx) { return dealtHere(b, ctx).filter(function (id) { return id !== b.turn.speaker; }); }
  // Somebody who was here is not any more: remember at which phrase (turn and phrase as one number).
  function place(b) { return b.turn ? b.turn.no * LO.PHRASES + b.turn.k : 0; }
  function seen(b, ctx) {
    var now = hereIds(ctx);
    if ((b.here || []).some(function (id) { return now.indexOf(id) < 0; })) b.left = place(b);
    b.here = now;
  }
  // Commitments on the board that a device still here could open: the speaker's, or a reader's.
  function unopened(b, ctx) {
    var cur = b.turn.cur, here = hereIds(ctx);
    return (!cur.rv && here.indexOf(b.turn.speaker) >= 0) || cur.picks.some(function (p) { return waited(cur, p, here); });
  }
  function waited(cur, p, here) { return !cur.opened[p.id] && here.indexOf(p.id) >= 0 && (cur.lost || []).indexOf(p.id) < 0; }
  function names(b, ctx) { ctx.players.forEach(function (p) { if (p.name) b.names[p.id] = p.name; }); }
  function clock(b, id, ms) { b.clock = { id: id, ms: ms }; }
  function stat(b, id) { return b.stats[id] || (b.stats[id] = { right: 0, first: 0, wrong: 0, read: 0, asked: 0, fun: 0 }); }
  function picked(cur, id) { return cur.picks.some(function (p) { return p.id === id; }); }

  function start(b, ctx) {
    var ids = hereIds(ctx).slice(0, LO.MAX);
    if (ids.length < LO.MIN) return b;
    b.gid = (b.gid | 0) + 1;
    b.players = ids; b.scores = {}; b.held = {}; b.stats = {}; b.no = 0; b.note = null; b.turn = null; b.best = []; b.prev = null; b.here = ids; b.left = 0;
    b.laps = LO.lapsFor(ids.length, b.cfg);
    ids.forEach(function (id) { b.scores[id] = 0; b.held[id] = 0; stat(b, id); });
    names(b, ctx);
    return openTurn(b, ctx);
  }
  // How many turns are still to come, the one now included.
  LO.turnsLeft = function (b, here) {
    var n = 0;
    (b.players || []).forEach(function (id) { if (!here || here.indexOf(id) >= 0) n += Math.max(0, (b.laps | 0) - (b.held[id] | 0)); });
    return n;
  };
  function over(b, note) { b.phase = 'over'; b.note = note || null; b.turn = null; delete b.clock; return b; }
  function openTurn(b, ctx) {
    var here = hereIds(ctx), last = b.turn ? b.turn.speaker : null, live, can, speaker;
    // late joiners are dealt in now, level with whoever spoke least
    ctx.players.forEach(function (p) {
      if (b.players.indexOf(p.id) >= 0 || b.players.length >= LO.MAX || here.indexOf(p.id) < 0) return;
      b.players.push(p.id); b.scores[p.id] = 0; stat(b, p.id); Party.rounds.catchUp(b.held, b.players, p.id);
    });
    names(b, ctx);
    live = dealtHere(b, ctx);
    can = live.filter(function (id) { return (b.held[id] | 0) < b.laps; });
    if (live.length < LO.MIN) return over(b, 'few');
    if (!can.length) return over(b, null);
    speaker = Party.rounds.next(b.held, can, last);
    b.no = (b.no | 0) + 1;
    b.turn = { no: b.no, key: b.gid + '.' + b.no, speaker: speaker, commits: null, cid: null, seeds: {}, pub: null, k: 0, cur: null, done: [], end: null };
    b.phase = 'ready';
    clock(b, 'ready' + b.turn.key, LO.READY_MS);
    return b;
  }
  function nextTurn(b, ctx) {
    b.held[b.turn.speaker] = (b.held[b.turn.speaker] | 0) + 1;
    return openTurn(b, ctx);
  }
  // The turn ends here and the phrase on the table scores nothing: the speaker left, gave up or did not reveal.
  function voidTurn(b, why) {
    b.turn.end = why; b.phase = 'void';
    clock(b, 'void' + b.turn.key, LO.VOID_MS);
    return b;
  }
  function dealDone(b, ctx) {
    var t = b.turn, r = readers(b, ctx);
    return !!t.commits && r.length > 0 && r.every(function (id) { return t.seeds[id]; });
  }
  // b.used: what is not dealt again tonight, the latest last. b.told: the part of it that players only said they had played.
  function use(b, x) {
    var not = function (y) { return y !== x; };
    b.used = b.used.filter(not); b.told = b.told.filter(not); b.used.push(x);
  }
  // The list an entry belongs to: a level of the sets, or the free phrases (0). -1: no such entry.
  function listOf(x) {
    if (typeof x !== 'number' || x !== (x | 0) || x < 0) return -1;
    if (x >= LO.FREE_ID) return x < LO.FREE_ID + LO.free().length ? 0 : -1;
    return LO.set(x) ? LO.set(x).lv : -1;
  }
  // What a player says was played tonight, the latest first in line. Nobody can check it, so it never empties a list:
  // otherwise one player could leave a single phrase to be drawn and know it before the start.
  function tell(b, ids) {
    var room = { 0: LO.freeOut() }, add = [], i, l;
    LO.sets().forEach(function (s) { room[s.lv] = (room[s.lv] == null ? -LO.SETS_LEFT : room[s.lv]) + 1; });
    b.used.forEach(function (x) { room[listOf(x)]--; });
    for (i = ids.length - 1; i >= 0 && i >= ids.length - 200; i--) {
      l = listOf(ids[i]);
      if (l < 0 || !(room[l] > 0) || b.used.indexOf(ids[i]) >= 0 || add.indexOf(ids[i]) >= 0) continue;
      room[l]--; add.unshift(ids[i]);
    }
    b.used = b.used.concat(add); b.told = b.told.concat(add);
    return b;
  }
  // A set of this level that was not used tonight. When a level runs dry it starts again.
  function pickSet(b, level, rnd) {
    var all = LO.sets(), free = [], i, used = {};
    b.used.forEach(function (x) { used[x] = 1; });
    for (i = 0; i < all.length; i++) if (all[i].lv === level && !used[i]) free.push(i);
    if (!free.length) {
      b.used = b.used.filter(function (x) { return !all[x] || all[x].lv !== level; });
      for (i = 0; i < all.length; i++) if (all[i].lv === level) free.push(i);
    }
    if (!free.length) for (i = 0; i < all.length; i++) free.push(i);
    return free[Math.floor(rnd() * free.length) % free.length];
  }
  function shuffle4(rnd) {
    var a = [0, 1, 2, 3], i, j, x;
    for (i = 3; i > 0; i--) { j = Math.floor(rnd() * (i + 1)) % (i + 1); x = a[i]; a[i] = a[j]; a[j] = x; }
    return a;
  }
  function openPhrase(b, ctx) {
    var t = b.turn, lv = LO.level(t.k, b.no, LO.turnsLeft(b, hereIds(ctx))), set = null;
    if (!t.pub) t.pub = S.publicValue(t.seeds);
    t.cur = { k: t.k, set: null, order: null, free: !lv, skip: null, picks: [], opened: {}, said: 0, rv: null, target: null, gain: null, first: null, objected: [], crown: null, of: 0, shut: false, lost: [], wait: false };
    if (lv) {
      set = pickSet(b, lv, ctx.rand); use(b, set);
      t.cur.set = set; t.cur.order = shuffle4(ctx.rand);
    } else t.cur.skip = LO.usedFree(b);
    b.phase = 'read';
    clock(b, 'read' + LO.pkey(t), LO.readMs(t.cur));
    return b;
  }
  // The free phrases kept out of the draw: the latest ones said tonight, never more than half the list.
  LO.usedFree = function (b) {
    var out = b.used.filter(function (x) { return x >= LO.FREE_ID; }).map(function (x) { return x - LO.FREE_ID; });
    return out.slice(-LO.freeOut());
  };
  function toOpen(b) {
    b.phase = 'open';
    clock(b, 'open' + LO.pkey(b.turn), LO.OPEN_MS);
    return b;
  }
  function allPicked(b, ctx) {
    var r = readers(b, ctx), cur = b.turn.cur;
    return r.length > 0 && r.every(function (id) { return picked(cur, id); });
  }
  // Points and counts of the round on the table, put on the board (sign 1) or taken off again (sign -1).
  function book(b, sign) {
    var t = b.turn, cur = t.cur, pts = LO.points(t.speaker, cur), id, s;
    cur.gain = pts.gain; cur.first = pts.first;
    for (id in pts.gain) Party.scores.add(b.scores, id, sign * pts.gain[id]);
    cur.picks.forEach(function (p) {
      if (!cur.opened[p.id] || cur.objected.indexOf(p.id) >= 0) return;
      stat(b, p.id)[LO.isRight(cur, cur.opened[p.id].v) ? 'right' : 'wrong'] += sign;
    });
    if (pts.first) stat(b, pts.first).first += sign;
    pts.laugh.forEach(function (x) { stat(b, x).fun += sign; });
    s = stat(b, t.speaker); s.read += sign * pts.right.length; s.asked += sign * cur.of;
    return pts;
  }
  function toShow(b) {
    b.phase = 'show';
    clock(b, 'show' + LO.pkey(b.turn), LO.SHOW_MS);
    return b;
  }
  function score(b, ctx) {
    var cur = b.turn.cur, asked = readers(b, ctx), n;
    // everyone who could have answered counts, also those who did not
    cur.picks.forEach(function (p) { if (cur.opened[p.id] && asked.indexOf(p.id) < 0) asked.push(p.id); });
    cur.of = asked.length;
    if (cur.free) use(b, LO.FREE_ID + cur.target);
    book(b, 1);
    n = LO.misreadings(cur).length;
    if (!n || !ctx.here(b.turn.speaker)) return toShow(b);
    b.phase = 'laugh';
    clock(b, 'laugh' + LO.pkey(b.turn), LO.LAUGH_MS + 2000 * Math.max(0, n - 3));
    return b;
  }
  function maybeScore(b, ctx) {
    var cur = b.turn.cur, here = hereIds(ctx);
    if (!cur.rv) return b;
    if (!cur.picks.some(function (p) { return waited(cur, p, here); })) return score(b, ctx);
    return b;
  }
  function advance(b, ctx) {
    var t = b.turn, cur = t.cur;
    t.done.push({ set: cur.set, target: cur.target, right: cur.gain ? cur.gain[t.speaker] | 0 : 0, of: cur.of });
    b.prev = { pk: LO.pkey(t), gain: cur.gain };     // so a copy that missed this reveal can still count along
    if (t.k + 1 >= LO.PHRASES || !ctx.here(t.speaker) || !readers(b, ctx).length) { t.cur = null; return nextTurn(b, ctx); }
    t.k += 1;
    return openPhrase(b, ctx);
  }
  function str(x, min, max) { return typeof x === 'string' && x.length >= min && x.length <= max; }

  LO.reduce = function (b, ev, ctx) {
    var from = ev.from, idle = b.phase === 'lobby' || b.phase === 'over', t = b.turn, cur = t && t.cur, o, s;
    switch (ev.t) {
      case 'laps':
        if (!idle || !ctx.seated(from) || (ev.v !== 0 && ev.v !== 1 && ev.v !== 2)) return b;
        b.cfg.laps = ev.v;
        return b;
      case 'seen':
        // the sets this device has already played tonight (kept in its own file): not dealt again
        if (!idle || !ctx.seated(from) || !Array.isArray(ev.ids)) return b;
        return tell(b, ev.ids);
      case 'start':
        if (!idle || !ctx.seated(from)) return b;
        return start(b, ctx);
      case 'lobby':
        if (b.phase !== 'over' || !ctx.seated(from)) return b;
        b.phase = 'lobby'; b.turn = null; delete b.clock;
        return b;
      case 'end':
        if (idle || (b.players || []).indexOf(from) < 0 || !ctx.seated(from)) return b;
        return over(b, 'ended');
    }
    if (idle || !t) return b;
    if (ev.t === '@people' || ev.t === '@away') {
      names(b, ctx); seen(b, ctx);
      var gone = !ctx.seated(t.speaker) || (ev.t === '@away' && ev.id === t.speaker);
      if (gone && LO.holders(b).length) return voidTurn(b, 'left');
      if ((b.phase === 'ready' || b.phase === 'read' || b.phase === 'mouth' || b.phase === 'last') && !readers(b, ctx).length) return voidTurn(b, 'alone');
      if ((b.phase === 'mouth' || b.phase === 'last') && allPicked(b, ctx)) return toOpen(b);
      if (b.phase === 'open') return maybeScore(b, ctx);
      if (b.phase === 'laugh' && !ctx.seated(t.speaker)) return toShow(b);      // nobody left to crown one
      return b;
    }
    if (ev.t === '@time') {
      if ((b.phase === 'ready' || b.phase === 'read' || b.phase === 'mouth' || b.phase === 'last') && !readers(b, ctx).length) return voidTurn(b, 'alone');
      switch (b.phase) {
        case 'ready':
          if (t.commits && Object.keys(t.seeds).length) return openPhrase(b, ctx);
          return voidTurn(b, 'nodeal');
        case 'read': b.phase = 'mouth'; clock(b, 'mouth' + LO.pkey(t), LO.MOUTH_MS); return b;
        case 'mouth':
          if (allPicked(b, ctx)) return toOpen(b);
          b.phase = 'last'; clock(b, 'last' + LO.pkey(t), cur.free ? LO.TYPE_MS : LO.LAST_MS); return b;
        case 'last':
          // players' clocks run a little behind the board's: what they tapped in time may still be on its way
          if (cur.shut) return toOpen(b);
          cur.shut = true; clock(b, 'shut' + LO.pkey(t), LO.GRACE_MS); return b;
        case 'open':
          if (!cur.wait && b.left && place(b) - b.left <= 1 && unopened(b, ctx)) { cur.wait = true; clock(b, 'wait' + LO.pkey(t), LO.WAIT_MS); return b; }
          if (cur.rv) return score(b, ctx);
          return voidTurn(b, 'noreveal');
        case 'laugh': return toShow(b);
        case 'show': return advance(b, ctx);
        case 'void': return nextTurn(b, ctx);
      }
      return b;
    }
    if (ev.key !== undefined && ev.key !== t.key) return b;
    if (ev.pk !== undefined && ev.pk !== LO.pkey(t)) return b;
    switch (ev.t) {
      case 'commit':
        if (from !== t.speaker || b.phase !== 'ready' || t.commits || ev.key !== t.key) return b;
        if (!Array.isArray(ev.cs) || ev.cs.length !== LO.PHRASES || !ev.cs.every(function (c) { return str(c, 20, 64); })) return b;
        t.commits = ev.cs.slice(); t.cid = LO.dealId(t.commits); t.seeds = {};
        return b;
      case 'seed':
        if (b.phase !== 'ready' || !t.commits || ev.c !== t.cid || from === t.speaker || b.players.indexOf(from) < 0 || ev.key !== t.key) return b;
        if (!str(ev.r, 20, 64) || t.seeds[from]) return b;
        t.seeds[from] = ev.r;
        return b;
      case 'go':
        if (from !== t.speaker || b.phase !== 'ready' || ev.key !== t.key || !dealDone(b, ctx)) return b;
        return openPhrase(b, ctx);
      case 'pass':
        // the speaker would rather not: their turn is skipped before anything was shown
        if (from !== t.speaker || b.phase !== 'ready' || ev.key !== t.key) return b;
        return voidTurn(b, 'pass');
      case 'forfeit':
        if (from !== t.speaker || ev.key !== t.key || !LO.holders(b).length) return b;
        return voidTurn(b, 'forfeit');
      case 'said':
        if (from !== t.speaker || b.phase !== 'mouth' || ev.pk === undefined) return b;
        cur.said = Math.min(LO.PASSES, (cur.said | 0) + 1);
        return b;
      case 'pick':
        if ((b.phase !== 'mouth' && b.phase !== 'last') || ev.pk === undefined) return b;
        if (from === t.speaker || b.players.indexOf(from) < 0 || !ctx.seated(from) || picked(cur, from) || !str(ev.c, 20, 64)) return b;
        cur.picks.push({ id: from, c: ev.c });
        if (allPicked(b, ctx)) return toOpen(b);
        return b;
      case 'rv':
        if (from !== t.speaker || b.phase !== 'open' || cur.rv || ev.pk === undefined) return b;
        if (!S.checkCommit(t.commits[cur.k], ev.salt, ev.nonce)) { cur.foul = 'commit'; return voidTurn(b, 'badreveal'); }
        cur.rv = { salt: String(ev.salt), nonce: String(ev.nonce) };
        cur.target = LO.targetOf(cur.rv.nonce, t.pub, cur);
        return maybeScore(b, ctx);
      case 'open':
        if (b.phase !== 'open' || ev.pk === undefined || cur.opened[from]) return b;
        s = null; cur.picks.forEach(function (p) { if (p.id === from) s = p; });
        if (!s || !(cur.free ? str(ev.v, 1, LO.TEXT_MAX) : ev.v === (ev.v | 0) && ev.v >= 0 && ev.v < LO.CARDS) || !LO.checkSeal(s.c, ev.s, ev.pk, from, ev.v)) return b;
        cur.opened[from] = { v: ev.v, s: String(ev.s) };
        return maybeScore(b, ctx);
      case 'lost':
        // "The answer under my name was sealed by this page before it was reloaded": nobody has to wait for its opening
        if (ev.pk === undefined || !picked(cur, from) || cur.opened[from] || cur.lost.indexOf(from) >= 0) return b;
        cur.lost.push(from);
        return b.phase === 'open' ? maybeScore(b, ctx) : b;
      case 'object':
        // "The answer shown under my name is not the one I made." That answer is struck: its points go back, and
        // so does the speaker's point for it. Everyone sees who objected.
        if ((b.phase !== 'show' && b.phase !== 'laugh') || ev.pk === undefined || !cur.gain || from === t.speaker || cur.objected.indexOf(from) >= 0 || !cur.opened[from]) return b;
        book(b, -1);
        cur.objected.push(from);
        if (!book(b, 1).laugh.length && cur.crown) { cur.crown = null; b.best = b.best.filter(function (x) { return x.pk !== ev.pk; }); }
        return b;
      case 'crown':
        // the speaker picks the misreading that made them laugh most
        if (from !== t.speaker || b.phase !== 'laugh' || ev.pk === undefined || cur.crown) return b;
        o = LO.misreadings(cur).filter(function (a) { return a.key === ev.w; })[0];
        if (!o) return b;
        book(b, -1); cur.crown = o.key; book(b, 1);
        b.best.push({ pk: ev.pk, said: cur.target, saw: o.text, ids: o.ids, by: t.speaker });
        return toShow(b);
      case 'next':
        if (from !== t.speaker || ev.pk === undefined) return b;
        if (b.phase === 'laugh') return toShow(b);
        return b.phase === 'show' ? advance(b, ctx) : b;
    }
    return b;
  };

  // ---------------------------------------------------------------- the final screen ----
  LO.standing = function (b) { return Party.scores.rank(b.scores || {}, b.players || []); };
  // The awards. eyes: the most right answers. fun: the most crowned misreadings. lips: the speaker who was read best. mystery: the speaker nobody
  // could read (only when that is somebody else than the best-read one). Ties go to the earlier seat.
  LO.awards = function (b) {
    var out = {}, best = 0, ids = b.players || [], st = b.stats || {}, hi = -1, lo = 2, loId = null, fun = 0;
    ids.forEach(function (id) { var s = st[id]; if (s && s.fun > fun) { fun = s.fun; out.fun = { id: id, n: s.fun }; } });
    ids.forEach(function (id) { var s = st[id]; if (s && s.right > best) { best = s.right; out.eyes = { id: id, n: s.right }; } });
    ids.forEach(function (id) {
      var s = st[id], r; if (!s || !s.asked) return;
      r = s.read / s.asked;
      if (r > hi && s.read > 0) { hi = r; out.lips = { id: id, n: s.read, of: s.asked }; }
      if (r < lo) { lo = r; loId = id; }
    });
    if (loId && lo < 0.5 && (!out.lips || out.lips.id !== loId)) out.mystery = { id: loId, n: st[loId].read, of: st[loId].asked };
    return out;
  };

  LO.game = { id: 'lips-only', init: LO.init, reduce: LO.reduce, holders: LO.holders };
})(typeof window !== 'undefined' ? window : globalThis);
