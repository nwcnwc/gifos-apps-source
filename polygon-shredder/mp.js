/*
 * Share the shred — one set of knobs, everyone looking at it.
 * App owner hosts the knobs (else lowest id). Who is here is gifos.people().
 * Invite is OS chrome.
 */
(function (root) {
  'use strict';

  var NEEDS_NEWER = 'Polygon Shredder needs a newer GifOS to play with friends. Reload the page to update. Solo works on this device.';
  var PEOPLE_MS = 250;
  var PEOPLE = !!(root.gifos && root.gifos.people);
  var api = null;
  var room = null;
  var me = { id: null, name: 'You' };
  var on = false;
  var subscribed = false;
  var declined = false;
  var round = 1;
  var usedRound = 0;
  var usedKey = '';
  var lastList = [];
  var lastPub = 0;
  var roomPeople = [];
  var roomKey = '';
  var owner = false;
  var roomRead = false;
  var $ = function (id) { return document.getElementById(id); };
  var now = function () { return Date.now(); };
  var esc = function (s) {
    return String(s).replace(/[&<>]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c];
    });
  };

  function keyOf(p) {
    return [p.factor, p.evolution, p.rotation, p.radius, p.scale, p.pulsate ? 1 : 0].join(',');
  }

  function peopleNames() {
    var m = {}, i, p;
    for (i = 0; i < roomPeople.length; i++) {
      p = roomPeople[i];
      if (p && p.id && p.here !== 'gone') m[p.id] = p.name || 'Friend';
    }
    return m;
  }

  // A meeting starts with the owner's saved work. Until that has been read the
  // screen shows only the sample, so enter() waits for it.
  var entering = false;
  function ready() { return Promise.resolve(root.PSApp && root.PSApp.saved); }

  /*
   * The room keeps its rows from one meeting to the next. Every row carries the
   * mark of the meeting it was written in, the owner's row says which one this
   * is, and the rest is from another day.
   */
  var meeting = '';
  function thisMeeting(players) {
    if (!owner) players.forEach(function (p) { if (p.host && p.m) meeting = p.m; });
    return meeting ? players.filter(function (p) { return p.m === meeting; }) : players;
  }

  function live(list) {
    var names = peopleNames(), out = [];
    (list || []).forEach(function (p) {
      if (!p || !p.id) return;
      if (!Object.prototype.hasOwnProperty.call(names, p.id)) return;
      out.push(Object.assign({}, p, { name: names[p.id] || p.name || 'Friend' }));
    });
    return out;
  }

  function adopted(list) {
    var players = thisMeeting(live(list));
    if (!players.length) return null;
    var maxR = 0;
    players.forEach(function (p) { if ((p.round || 1) > maxR) maxR = p.round || 1; });
    var cand = players.filter(function (p) { return (p.round || 1) === maxR && p.st; });
    if (!cand.length) return null;
    var i, a = null;
    if (owner && me.id) {
      for (i = 0; i < cand.length; i++) if (cand[i].id === me.id) { a = cand[i]; break; }
    }
    // Only the owner's own copy knows it is the owner; it says so in its row.
    for (i = 0; !a && i < cand.length; i++) if (cand[i].host) a = cand[i];
    if (!a) {
      cand.sort(function (a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; });
      a = cand[0];
    }
    return { round: maxR, st: a.st, by: a.id };
  }

  function snapshot() {
    return { id: me.id, host: owner ? 1 : 0, m: meeting, round: round, st: root.PolygonShredder.getParams() };
  }
  function publish() {
    if (!on || !room || !me.id || !PEOPLE) return;
    var t = now();
    if (t - lastPub < 80) return;
    lastPub = t;
    room.put(snapshot()).catch(function () {});
  }

  function applyWorld(ad) {
    usedRound = ad.round;
    usedKey = keyOf(ad.st);
    round = ad.round;
    root.PolygonShredder.setParams(ad.st);
    if (root.PSApp) root.PSApp.paintSliders();
    lastPub = 0;
    publish();
  }

  function renderMp() {
    if (!on) return;
    var players = live(lastList);
    var status = $('friend-status');
    var scores = $('friend-scores');
    var html = '';
    players.sort(function (a, b) { return (a.name || '').localeCompare(b.name || ''); });
    players.forEach(function (p) {
      var mine = p.id === me.id;
      html += '<li class="' + (mine ? 'me' : '') + '"><span class="name">' +
        (mine ? 'You' : esc(p.name || 'Friend')) + '</span><span class="meta">in the shred</span></li>';
    });
    if (scores) scores.innerHTML = html || '<li><span class="name">Just you so far</span></li>';
    var others = players.filter(function (p) { return p.id !== me.id; });
    if (!status) return;
    if (!others.length) status.textContent = 'Waiting for a friend… Invite sends the link.';
    else if (others.length === 1) status.textContent = (others[0].name || 'Friend') + ' is looking. Turn a knob — they see it.';
    else status.textContent = others.length + ' friends in the shred.';
  }

  function onRoom(list) {
    lastList = list || [];
    if (!on) return;
    var ad = adopted(lastList);
    if (ad && (ad.round !== usedRound || keyOf(ad.st) !== usedKey)) applyWorld(ad);
    renderMp();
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
      var handed = !owner && !!info.owner && roomRead;
      owner = !!info.owner;
      roomRead = true;
      var mine = null, i;
      for (i = 0; i < ppl.length; i++) if (ppl[i].me) mine = ppl[i];
      if (mine) { me.id = mine.id; me.name = mine.name || 'You'; }
      if (handed && !on && !declined) {
        var n = 0, id, names = peopleNames();
        for (id in names) if (id !== me.id) n++;
        if (n > 0) enter();
      } else if (key !== roomKey) {
        roomKey = key;
        if (on) onRoom(lastList);
        else maybeEnterFromPeople();
      }
    }, function () {});
  }

  function maybeEnterFromPeople() {
    if (on || declined || !PEOPLE) return;
    var names = peopleNames(), id, n = 0;
    for (id in names) { if (id !== me.id) n++; }
    if (n > 0) enter();
  }

  function watch() {
    api = root.gifos;
    if (!api || !api.db || !PEOPLE) return;
    room = room || api.db('room');
    readRoom().then(function () {
      if (subscribed) return;
      subscribed = true;
      room.subscribe(function (list) {
        lastList = list || [];
        if (on) { onRoom(lastList); return; }
        if (declined) return;
        maybeEnterFromPeople();
      });
      setInterval(readRoom, PEOPLE_MS);
      maybeEnterFromPeople();
    }).catch(function () {});
  }

  function enter() {
    api = root.gifos;
    if (!api || !api.db) {
      $('friend-bar').hidden = false;
      $('friend-status').textContent = 'Play together needs a GifOS room.';
      return true;
    }
    if (!PEOPLE) {
      $('friend-bar').hidden = false;
      $('friend-status').textContent = NEEDS_NEWER;
      return true;
    }
    if (on || entering) return true;
    entering = true;
    declined = false;
    room = room || api.db('room');
    ready().then(readRoom).then(function () {
      entering = false;
      if (!me.id || on || declined) return;
      on = true;
      // The owner starts a meeting afresh, with what is on their screen now.
      if (owner && !meeting) meeting = Math.random().toString(36).slice(2, 12);
      document.body.classList.add('friend');
      $('friend-bar').hidden = false;
      $('shareBtn').hidden = true;
      round = 1; usedRound = 0; usedKey = '';
      if (!subscribed) {
        subscribed = true;
        room.subscribe(onRoom);
      } else {
        onRoom(lastList);
      }
      lastPub = 0; publish();
    }).catch(function () { entering = false; });
    return true;
  }

  function leave() {
    on = false;
    declined = true;
    document.body.classList.remove('friend');
    $('friend-bar').hidden = true;
    $('shareBtn').hidden = false;
    if (room && me.id) room.delete(me.id).catch(function () {});
  }

  $('shareBtn').addEventListener('click', function (e) { e.preventDefault(); enter(); });
  $('leaveBtn').addEventListener('click', function (e) { e.preventDefault(); leave(); });

  root.PSMp = {
    busy: function () { return on; },
    leave: leave,
    onParams: function (p) {
      if (!on) return false;
      root.PolygonShredder.setParams(p);
      round += 1;
      lastPub = 0;
      publish();
      if (root.PSApp) root.PSApp.persist();
      return true;
    }
  };

  root['__polygon-shredder'] = {
    state: function () {
      var ad = adopted(lastList);
      if (ad) return { round: ad.round | 0 };
      return on ? { round: (usedRound || round || 0) | 0 } : null;
    },
    people: function () {
      if (api && PEOPLE) readRoom();
      var names = peopleNames(), out = [], id;
      for (id in names) out.push(id);
      return out;
    },
    amHost: function () {
      if (api && PEOPLE) readRoom();
      var n = 0, i, p;
      for (i = 0; i < roomPeople.length; i++) {
        p = roomPeople[i];
        if (p && p.id && p.here !== 'gone') n++;
      }
      return PEOPLE && owner && n > 1;
    }
  };

  if (!PEOPLE && typeof document !== 'undefined' && typeof document.createElement === 'function') {
    var _n = document.createElement('p');
    _n.id = 'ps-needs';
    _n.textContent = NEEDS_NEWER;
    if (document.body) document.body.appendChild(_n);
    else document.addEventListener('DOMContentLoaded', function () { document.body.appendChild(_n); });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch);
    else watch();
  }
})(window);
