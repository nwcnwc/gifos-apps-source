/*
 * Tower Game — GifOS wrap.
 *
 * Upstream is a solo tap-to-stack game. Everything multiplayer is here: a
 * shared RNG seed so the crane's opening angles match, each player publishing
 * floors + score + hearts on their own row, and a tallest-wins race. Nobody
 * writes anybody else's row. Invite chrome is the OS's, not ours. Solo is
 * the original game.
 *
 * A subscriber re-downloads the whole collection on every change, so we
 * publish slowly (~4 Hz) with small numbers. Who is here is gifos.people().
 * The app owner hosts the seed (else lowest id). No heartbeat.
 */
(function (root) {
  'use strict';

  var PUBLISH_HZ = 4;
  var PEOPLE_MS = 2000;
  var PEOPLE = !!(root.gifos && root.gifos.people);
  var NEEDS_NEWER = 'Tower Game needs a newer GifOS to play with friends. Reload the page to update. Solo works on this device.';

  var api = null;
  var room = null;
  var me = { id: null, name: 'You' };
  var subscribed = false;
  var lastPublished = 0;
  var lastPubSig = '';
  var mySeed = 0;
  var usedSeed = null;
  var round = 1;
  var usedRound = 0;
  var played = 0;       // the round my floors belong to; 0 before my first Start
  var lastList = [];
  var roomPeople = [];
  var roomKey = '';
  var owner = false;
  var roundOver = false;
  var origRandom = Math.random;

  var $ = function (id) { return document.getElementById(id); };

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function newSeed() { return (Math.random() * 0x100000000) >>> 0 || 1; }

  function applyRng(seed) {
    if (!seed) { Math.random = origRandom; return; }
    var r = mulberry32(seed >>> 0);
    Math.random = function () { return r(); };
  }

  function now() { return Date.now(); }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
    });
  }

  function peopleNames() {
    var m = {}, i, p;
    for (i = 0; i < roomPeople.length; i++) {
      p = roomPeople[i];
      if (p && p.id && p.here !== 'gone') m[p.id] = p.name || 'Player';
    }
    return m;
  }

  function peopleCount() {
    var n = 0, id, names = peopleNames();
    for (id in names) n++;
    return n;
  }

  function live(list) {
    var names = peopleNames(), out = [];
    (list || []).forEach(function (p) {
      if (!p || !p.id) return;
      if (!Object.prototype.hasOwnProperty.call(names, p.id)) return;
      out.push(Object.assign({}, p, { name: names[p.id] || p.name || 'Player' }));
    });
    return out;
  }

  // Authority for (round, seed): highest round, then the app owner on that
  // round (else lowest id). Deterministic; never needs a shared row.
  function adopted(list) {
    var players = live(list);
    if (!players.length) return null;
    var maxR = 0;
    players.forEach(function (p) { if ((p.round || 1) > maxR) maxR = p.round || 1; });
    var cand = players.filter(function (p) { return (p.round || 1) === maxR && p.seed != null; });
    if (!cand.length) return null;
    var i, a = null;
    if (owner && me.id) {
      for (i = 0; i < cand.length; i++) if (cand[i].id === me.id) { a = cand[i]; break; }
    }
    // Only the owner's own copy knows it is the owner; it says so in its row, or everybody else would go by another one.
    for (i = 0; !a && i < cand.length; i++) if (cand[i].host) a = cand[i];
    if (!a) {
      cand.sort(function (a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; });
      a = cand[0];
    }
    return { round: maxR, seed: a.seed, by: a.id };
  }

  function snap() {
    var g = root.Tower && root.Tower.game;
    var floors = g ? (g.getVariable('SUCCESS_COUNT') || 0) : 0;
    var score = g ? (g.getVariable('GAME_SCORE') || 0) : 0;
    var failed = g ? (g.getVariable('FAILED_COUNT') || 0) : 0;
    return {
      id: me.id,
      host: owner ? 1 : 0,
      seed: mySeed,
      round: played,
      floors: floors | 0,
      score: score | 0,
      failed: failed | 0,
      over: failed >= 3   // the engine calls us with the third miss before it stops playing, so that is no sign
    };
  }

  function racing() {
    return live(lastList).length >= 2;
  }

  // Who plays the newest round. Somebody who has not pressed Start or Replay since is not in it (yet).
  function inRound(players) {
    var max = 1;
    players.forEach(function (p) { if ((p.round || 0) > max) max = p.round; });
    return players.filter(function (p) { return (p.round || 0) === max; });
  }

  function publish(force) {
    if (!room || !me.id || !PEOPLE) return;
    var t = now();
    if (!force && t - lastPublished < 1000 / PUBLISH_HZ) return;
    var row = snap();
    var sig = JSON.stringify(row);
    if (!force && sig === lastPubSig) return;
    lastPubSig = sig;
    lastPublished = t;
    row.t = t;
    try { room.put(row).catch(function () {}); } catch (e) {}
  }

  function pickSeed() {
    var ad = adopted(lastList);
    // Never adopt an older round — Play again already incremented ours and
    // lastList still has the previous seed until we publish.
    if (ad && ad.round >= round) {
      mySeed = ad.seed >>> 0;
      round = ad.round;
      usedSeed = mySeed;
      usedRound = round;
      return mySeed;
    }
    if (!mySeed) mySeed = newSeed();
    usedSeed = mySeed;
    usedRound = round;
    return mySeed;
  }

  function verdict(players) {
    if (players.length < 2) return null;
    if (!players.every(function (p) { return p.over; })) return null;
    var ranked = players.slice().sort(function (a, b) {
      if ((b.floors || 0) !== (a.floors || 0)) return (b.floors || 0) - (a.floors || 0);
      return (b.score || 0) - (a.score || 0);
    });
    if (ranked[0].floors === ranked[1].floors && ranked[0].score === ranked[1].score) {
      return { kind: 'tie', a: ranked[0], b: ranked[1] };
    }
    return { kind: 'height', winner: ranked[0] };
  }

  function paintHud() {
    var bar = $('racebar');
    if (!bar) return;
    var all = live(lastList);
    if (all.length < 2) { bar.hidden = true; bar.textContent = ''; return; }
    bar.hidden = false;
    var players = inRound(all);
    players.sort(function (a, b) {
      if ((b.floors || 0) !== (a.floors || 0)) return (b.floors || 0) - (a.floors || 0);
      return (b.score || 0) - (a.score || 0);
    });
    var bits = [];
    for (var i = 0; i < players.length; i++) {
      var p = players[i];
      var mine = p.id === me.id;
      var label = mine ? 'You' : (p.name || 'Player');
      var cls = 'who' + (p.over ? ' dead' : '') + (i === 0 ? ' lead' : '');
      bits.push('<span class="' + cls + '">' + esc(label) + ' ' + (p.floors | 0) + 'f' +
        (p.over ? ' out' : '') + '</span>');
    }
    all.forEach(function (p) {
      if (players.indexOf(p) < 0) bits.push('<span class="who">' + esc(p.id === me.id ? 'You' : (p.name || 'Player')) + ' …</span>');
    });
    var v = verdict(players);
    var line = bits.join(' · ');
    var meRow = players.filter(function (p) { return p.id === me.id; })[0];
    if (v) {
      roundOver = true;
      if (v.kind === 'tie') {
        line += '<span class="note">Tie at ' + (v.a.floors | 0) + ' floors.</span>';
      } else {
        var mineWin = v.winner.id === me.id;
        line += '<span class="note">' + (mineWin ? 'You win' : esc(v.winner.name || 'They') + ' wins') +
          ' — tallest tower</span>';
      }
    } else {
      roundOver = false;
      var others = players.filter(function (p) { return p.id !== me.id; });
      if (meRow && meRow.over && others.length) {
        line += '<span class="note">You’re out. Waiting to see who stacks higher.</span>';
      } else if (others.length && others[0].floors > ((meRow && meRow.floors) || 0)) {
        line += '<span class="note">they are ahead</span>';
      }
    }
    bar.innerHTML = line;

    var sub = document.querySelector('#landing .hint.sub');
    if (sub) {
      sub.innerHTML = 'You each build your own tower. Tallest when the hearts run out wins.';
    }

    var again = $('again');
    var tip = $('overTip');
    if (meRow && meRow.over && !canRetry()) {
      if (again) again.hidden = true;
      if (tip) tip.textContent = 'Waiting for the others…';
    } else if (v) {
      if (again) again.hidden = false;
      if (tip) tip.textContent = 'Play again — new round.';
    } else if (again) {
      again.hidden = false;
    }
  }

  // Out of hearts, I wait while somebody else is still building in the same round.
  function canRetry() {
    if (!snap().over || roundOver) return true;
    var cur = inRound(live(lastList)), mine = cur.filter(function (p) { return p.id === me.id; })[0];
    return !mine || !cur.some(function (p) { return p.id !== me.id && !p.over; });
  }

  function onRoom(list) {
    lastList = list || [];
    var ad = adopted(lastList);
    if (ad && (ad.seed !== usedSeed || ad.round !== usedRound)) {
      if (ad.by !== me.id) mySeed = ad.seed;
      usedSeed = ad.seed;
      usedRound = ad.round;
      round = ad.round;
    }
    paintHud();
  }

  function readRoom() {
    if (!PEOPLE || !api) return Promise.resolve();
    return Promise.all([
      api.people(),
      api.info ? api.info() : Promise.resolve({})
    ]).then(function (r) {
      var ppl = (r[0] || []).filter(function (p) { return p && p.id; });
      var info = r[1] || {};
      var key = JSON.stringify(ppl.map(function (p) { return [p.id, p.name, p.here]; })) + (info.owner ? '|o' : '');
      roomPeople = ppl;
      owner = !!info.owner;
      var mine = null, i;
      for (i = 0; i < ppl.length; i++) if (ppl[i].me) mine = ppl[i];
      if (mine) { me.id = mine.id; me.name = mine.name || 'You'; }
      if (key !== roomKey) {
        roomKey = key;
        if (subscribed) onRoom(lastList);
      }
    }, function () {});
  }

  function init() {
    api = root.gifos || null;
    if (!api || !api.db || !PEOPLE) return;
    try { room = api.db('room'); } catch (e) { return; }
    readRoom().then(function () {
      if (!me.id) return;
      if (!mySeed) mySeed = newSeed();
      if (!subscribed) {
        subscribed = true;
        room.subscribe(onRoom);
      }
      publish(true);
      setInterval(readRoom, PEOPLE_MS);
    }).catch(function () {});
  }

  root.TowerMp = {
    racing: racing,
    roundOver: function () { return roundOver; },
    onBegin: function () {
      var seed = pickSeed();
      played = round;
      applyRng(seed);
      publish(true);
    },
    onRetry: function () {
      if (racing() && roundOver) {
        mySeed = newSeed();
        round = (usedRound || round || 1) + 1;
        roundOver = false;
      }
      var seed = pickSeed();
      played = round;
      applyRng(seed);
      publish(true);
    },
    onOver: function () {
      publish(true);
      paintHud();
    },
    publish: publish,
    canRetry: canRetry
  };

  root['__tower-game'] = {
    state: function () {
      var ad = adopted(lastList);
      if (ad) return { round: ad.round | 0, seed: ad.seed | 0 };
      return PEOPLE && me.id ? { round: (usedRound || round || 0) | 0, seed: (usedSeed || mySeed || 0) | 0 } : null;
    },
    people: function () { return live(lastList).map(function (p) { return p.id; }); },
    amHost: function () {
      return PEOPLE && owner && peopleCount() > 1;
    }
  };

  if (!PEOPLE && typeof document !== 'undefined' && typeof document.createElement === 'function') {
    var _n = document.createElement('p');
    _n.id = 'tg-needs';
    _n.textContent = NEEDS_NEWER;
    if (document.body) document.body.appendChild(_n);
    else document.addEventListener('DOMContentLoaded', function () { document.body.appendChild(_n); });
  }

  init();
})(window);
