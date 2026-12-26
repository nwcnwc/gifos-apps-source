// Play a friend — a race on the same song, not a shared neck.
//
// Shared (round, song, string, bpm, mode, seed) so both people play the same
// chart. Each player publishes score + hits on THEIR row. Nobody writes
// anybody else's. Highest score when the song ends wins. Who is here is
// gifos.people(); the app owner hosts the chart. Invite is OS chrome.
(function (root) {
  'use strict';

  var NEEDS_NEWER = 'Guitar Bro needs a newer GifOS to play with friends. Reload the page to update. Solo works on this device.';
  var PEOPLE_MS = 2000;
  var PEOPLE = !!(root.gifos && root.gifos.people);
  var roomPeople = [];
  var roomKey = '';
  var owner = false;
  var roomRead = false;

  var api = null;
  var room = null;
  var me = { id: null, name: 'You' };
  var on = false;
  var subscribed = false;
  var peopleTimer = 0;
  var round = 1;
  var used = null;
  var lastList = [];
  var roundOver = false;
  var declined = false;
  var lastPub = 0;

  var $ = function (id) { return document.getElementById(id); };
  var now = function () { return Date.now(); };
  var esc = function (s) {
    return String(s).replace(/[&<>]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c];
    });
  };

  function peopleNames() {
    var m = {}, i, p;
    for (i = 0; i < roomPeople.length; i++) {
      p = roomPeople[i];
      if (p && p.id && p.here !== 'gone') m[p.id] = p.name || 'Player';
    }
    return m;
  }

  function peopleCount() {
    var n = 0, i, p;
    for (i = 0; i < roomPeople.length; i++) {
      p = roomPeople[i];
      if (p && p.id && p.here !== 'gone') n++;
    }
    return n;
  }

  function live(list) {
    var names = peopleNames(), out = [];
    (list || []).forEach(function (p) {
      if (!p || !p.id) return;
      if (!Object.prototype.hasOwnProperty.call(names, p.id)) return;
      out.push(p);
    });
    return out;
  }

  function adopted(list) {
    var players = live(list);
    if (!players.length) return null;
    var maxR = 0;
    players.forEach(function (p) { if ((p.round || 1) > maxR) maxR = p.round || 1; });
    var cand = players.filter(function (p) { return (p.round || 1) === maxR && p.songName; });
    if (!cand.length) return null;
    var i, p = null;
    if (owner && me.id) {
      for (i = 0; i < cand.length; i++) if (cand[i].id === me.id) { p = cand[i]; break; }
    }
    // Only the owner's own copy knows it is the owner; it says so in its row, or everybody else would go by another one.
    for (i = 0; !p && i < cand.length; i++) if (cand[i].host) p = cand[i];
    if (!p) {
      cand.sort(function (a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; });
      p = cand[0];
    }
    return {
      round: maxR,
      songName: p.songName,
      stringId: p.stringId,
      bpm: p.bpm,
      mode: p.mode,
      seed: p.seed,
      by: p.id
    };
  }

  function chartOf(g) {
    return {
      songName: g.songName,
      stringId: g.stringId,
      bpm: g.bpm,
      mode: g.mode,
      seed: g.seed
    };
  }

  function sameChart(a, b) {
    return a && b && a.songName === b.songName && String(a.stringId) === String(b.stringId) &&
      +a.bpm === +b.bpm && a.mode === b.mode && +a.seed === +b.seed;
  }

  function snapshot() {
    var g = root.GB;
    var s = g ? g.snapshot() : {};
    s.id = me.id;
    s.host = owner ? 1 : 0;
    s.round = round;
    s.t = now();
    return s;
  }

  function publish(force) {
    if (!PEOPLE || !on || !room || !me.id) return;
    var t = now();
    // Idle join/adopt: at most one put per 2s. Real score hits use force.
    if (!force && t - lastPub < 2000) return;
    if (force && t - lastPub < 80 && !(root.GB && root.GB.done)) return;
    lastPub = t;
    room.put(snapshot()).catch(function () {});
  }

  // What this song has told the room so far. Every song starts at nothing, or the end of a second one would never be told.
  var lastHitsPub = 0;
  var publishedDone = false;

  function applyChart(ch, r, mine) {
    lastHitsPub = 0;
    publishedDone = false;
    used = {
      round: r,
      songName: ch.songName,
      stringId: ch.stringId,
      bpm: ch.bpm,
      mode: ch.mode,
      seed: ch.seed,
      by: ch.by
    };
    round = r;
    roundOver = false;
    if (root.GB) {
      root.GB.start({
        songName: ch.songName,
        stringId: ch.stringId,
        bpm: ch.bpm,
        mode: ch.mode,
        seed: ch.seed,
        race: true,
        loop: false
      });
    }
    if (root.GBApp && root.GBApp.syncMenu) root.GBApp.syncMenu(ch);
    if (root.GBApp && root.GBApp.hideMenu) root.GBApp.hideMenu();
    if (root.GBApp && root.GBApp.setRace) root.GBApp.setRace(true);
  }

  function verdict(players) {
    var finished = players.filter(function (p) { return p.done; });
    if (!finished.length) return null;
    var others = players.filter(function (p) { return p.id !== me.id; });
    if (!others.length) return null;
    var allDone = players.every(function (p) { return p.done; });
    if (!allDone && finished.length < 2) return null;
    var ranked = players.slice().sort(function (a, b) {
      return (b.score || 0) - (a.score || 0) || String(a.id).localeCompare(String(b.id));
    });
    return { winner: ranked[0], allDone: allDone };
  }

  function render() {
    if (!on) return;
    var players = live(lastList);
    var names = peopleNames();
    var v = verdict(players);
    var status = $('friend-status');
    var scores = $('friend-scores');
    var again = $('againBtn');
    var html = '';
    players.sort(function (a, b) {
      return (b.score || 0) - (a.score || 0);
    });
    players.forEach(function (p) {
      var mine = p.id === me.id;
      var tag = (p.score || 0) + ' · ' + (p.hits || 0) + ' hit' + ((p.hits || 0) === 1 ? '' : 's');
      if (p.died) tag += ' · out';
      else if (p.done) tag += ' · done';
      var nm = names[p.id] || p.name || 'Player';
      html += '<li class="' + (mine ? 'me' : '') + (v && v.winner && v.winner.id === p.id ? ' win' : '') + '">' +
        '<span class="name">' + (mine ? 'You' : esc(nm)) + '</span>' +
        '<span class="meta">' + tag + '</span></li>';
    });
    scores.innerHTML = html || '<li><span class="name">Just you so far</span></li>';

    var others = players.filter(function (p) { return p.id !== me.id; });
    if (v && v.allDone) {
      roundOver = true;
      var mineWin = v.winner.id === me.id;
      var who = mineWin ? 'You' : (names[v.winner.id] || v.winner.name || 'They');
      status.textContent = who + ' won with ' + (v.winner.score || 0) + '.';
      again.hidden = false;
    } else {
      roundOver = false;
      again.hidden = true;
      if (!others.length) {
        status.textContent = 'Waiting for a friend… press Invite (GifOS menu) to send the link. You can play in the meantime — they get the same song.';
      } else if (root.GB && root.GB.done) {
        status.textContent = 'You finished. Waiting for the others.';
      } else {
        status.textContent = others.length === 1
          ? ((names[others[0].id] || others[0].name || 'Friend') + ' is on ' + (others[0].score || 0) + '.')
          : (others.length + ' playing. Highest score wins.');
      }
    }
  }

  function onRoom(list) {
    lastList = list || [];
    if (!on) return;
    var ad = adopted(lastList);
    if (ad && (!used || ad.round !== used.round || !sameChart(ad, used))) {
      applyChart(ad, ad.round, ad.by === me.id);
    }
    render();
  }

  // Reloaded in the middle of a song? Then my own row has the chart and my score. Read before I write a new one over it.
  var entering = false;
  function startRace() {
    if (on || entering) return;
    entering = true;
    (room || api.db('players')).get(me.id).catch(function () { return null; }).then(function (was) {
      entering = false;
      if (!on) begin(was && was.songName && now() - (was.t || 0) < 3600000 ? was : null);
    });
  }
  function begin(was) {
    on = true;
    document.body.classList.add('friend');
    $('friend-bar').hidden = false;
    $('friendBtn').hidden = true;
    roundOver = false;
    var g = root.GB;
    var ch = was ? chartOf(was) : (root.GBApp && root.GBApp.chart) ? root.GBApp.chart() : (g ? chartOf(g) : null);
    if (!ch) ch = { songName: 'Random notes', stringId: '1', bpm: 30, mode: 'survival', seed: 1 };
    if (!ch.seed) ch.seed = (Math.random() * 0x100000000) >>> 0;
    round = was ? was.round || 1 : 1;
    used = null;
    applyChart(ch, round, true);
    if (was && g) { lastHitsPub = was.hits || 0; publishedDone = !!was.done; g.load(was); lastPub = 0; publish(true); }
    // Guests never join-put. Owner puts the chart once so everyone adopts (K3: one write in settle before w1).
    if (owner) { lastPub = 0; publish(); }
    onRoom(lastList);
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
      var handed = !owner && !!info.owner && roomRead;
      roomPeople = ppl;
      owner = !!info.owner;
      roomRead = true;
      var mine = null, i;
      for (i = 0; i < ppl.length; i++) if (ppl[i].me) mine = ppl[i];
      if (mine) { me.id = mine.id; me.name = mine.name || 'You'; }
      if (handed && !declined) {
        // New owner must host the race after hand-off (P2).
        if (!on) startRace(true);
      } else if (key !== roomKey) {
        roomKey = key;
        if (on) onRoom(lastList);
        else maybeEnterFromPeople();
      }
    }, function () {});
  }

  function maybeEnterFromPeople() {
    if (on || declined || !PEOPLE) return;
    if (peopleCount() > 1) startRace(false);
  }

  function enter() {
    api = root.gifos;
    if (!api || !api.db) {
      $('friend-bar').hidden = false;
      $('friend-status').textContent = 'Play a friend needs a GifOS room.';
      return;
    }
    if (!PEOPLE) {
      $('friend-bar').hidden = false;
      $('friend-status').textContent = NEEDS_NEWER;
      return;
    }
    room = room || api.db('players');
    declined = false;
    readRoom().then(function () {
      watch();
      startRace(true);
    }).catch(function () {});
  }

  function watch() {
    api = root.gifos;
    if (!api || !api.db || !PEOPLE) return;
    room = room || api.db('players');
    readRoom().then(function () {
      if (subscribed) return;
      subscribed = true;
      room.subscribe(function (list) {
        lastList = list || [];
        if (!on) {
          if (declined) return;
          maybeEnterFromPeople();
        } else {
          onRoom(lastList);
        }
      });
      if (peopleTimer) clearInterval(peopleTimer);
      peopleTimer = setInterval(readRoom, PEOPLE_MS);
      maybeEnterFromPeople();
    }).catch(function () {});
  }

  function leave() {
    on = false;
    declined = true;
    roundOver = false;
    document.body.classList.remove('friend');
    $('friend-bar').hidden = true;
    $('friendBtn').hidden = false;
    $('againBtn').hidden = true;
    if (room && me.id) room.delete(me.id).catch(function () {});
    if (root.GB) root.GB.stop();
    if (root.GBApp && root.GBApp.setRace) root.GBApp.setRace(false);
    if (root.GBApp && root.GBApp.showMenu) root.GBApp.showMenu();
  }

  function playAgain() {
    if (!on || !roundOver) return;
    var g = root.GB;
    var ch = g ? chartOf(g) : used;
    ch.seed = (Math.random() * 0x100000000) >>> 0;
    round = (used && used.round ? used.round : round) + 1;
    applyChart(ch, round, true);
    lastPub = 0;
    publish();
  }

  function onPlayed() {
    if (!on) return;
    var g = root.GB;
    var hits = g ? (g.hits | 0) : 0;
    var done = !!(g && g.done);
    // game.onChange fires often; only room-put on a real hit or song end (K3).
    // The end counts without a single hit too: the others wait for it.
    if (hits > lastHitsPub) {
      lastHitsPub = hits;
      if (done) publishedDone = true;
      publish(true);
    } else if (done && !publishedDone) {
      publishedDone = true;
      publish(true);
    }
    render();
  }

  root.GBMp = {
    enter: enter,
    leave: leave,
    playAgain: playAgain,
    onPlayed: onPlayed,
    watch: watch,
    get on() { return on; }
  };

  root['__guitar-bro'] = {
    state: function () {
      // Room-adopted chart only — local on/round races before any put (K8).
      var ad = adopted(lastList);
      if (!ad) return null;
      return { round: ad.round | 0 };
    },
    people: function () {
      return live(lastList).map(function (p) { return p.id; });
    },
    amHost: function () {
      return PEOPLE && owner && peopleCount() > 1;
    }
  };

  $('friendBtn').addEventListener('click', function (e) { e.preventDefault(); enter(); });
  $('leaveBtn').addEventListener('click', function (e) { e.preventDefault(); leave(); });
  $('againBtn').addEventListener('click', function (e) { e.preventDefault(); playAgain(); });

  watch();
  if (!PEOPLE) {
    var _n = document.createElement('p');
    _n.id = 'gb-needs';
    _n.textContent = NEEDS_NEWER;
    if (document.body) document.body.appendChild(_n);
    else document.addEventListener('DOMContentLoaded', function () { document.body.appendChild(_n); });
  }
})(window);
