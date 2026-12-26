// Bingo — host calls numbers. Cards on each device. Invite is the room.
// The Node / Mongo hall is gone. Each player writes ONLY their own row.
// Invite is OS chrome.
(function () {
  'use strict';
  var BG = window.BG;
  var $ = function (id) { return document.getElementById(id); };
  var nowMs = function () { return Date.now ? Date.now() : 0; };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>]/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[ch];
    });
  };
  // Peers write their own rows, so an id lands in an attribute quote-escaped.
  var escAttr = function (s) { return esc(s).replace(/"/g, '&quot;'); };

  var NEEDS_NEWER = 'Bingo needs a newer GifOS to play with friends. Reload the page to update. Solo works on this device.';
  var PEOPLE_MS = 2000;
  var PEOPLE = !!(window.gifos && gifos.people);
  var roomPeople = [];
  var roomKey = '';
  var AUTO_MS = 5000;
  var view = 'home';
  var lastStamp = null;
  var lastCallShown = null;
  var cardDb = null, roomDb = null;
  try {
    if (window.gifos) {
      cardDb = gifos.db('card');
      roomDb = gifos.db('room');
    }
  } catch (e) {}

  function setChip(cls, text) {
    $('chip').className = 'engine-chip' + (cls ? ' ' + cls : '');
    $('chipText').textContent = text;
  }
  function show(id) {
    view = id;
    ['home', 'lobby', 'play'].forEach(function (k) {
      $(k).hidden = k !== id;
    });
    document.body.classList.toggle('play-on', id === 'play');
    if (id !== 'play') {
      document.body.classList.remove('solo', 'caller', 'player', 'waiting', 'cover');
    }
  }
  function patternName(p) {
    if (!p) return 'a line';
    if (p.kind === 'row') return 'a row';
    if (p.kind === 'col') return 'a column';
    if (p.kind === 'diag') return 'a diagonal';
    if (p.kind === 'corners') return 'the four corners';
    return 'a line';
  }
  // ---- voice-first reveal ---------------------------------------------------
  // NOBODY — the caller included — sees a call until the voice has finished
  // saying it. The called list is still the truth (claims, round end); the
  // screen paints only the first `revealedN` calls, and the pump below speaks
  // each pending call in order, bumping revealedN when the utterance ends.
  // Ears first, eyes second — like a hall, where the ball goes up on the
  // board only after the caller has announced it.
  var revealedN = 0;   // calls the voice on THIS device has finished announcing
  var revealEpoch = 0; // bumped on any round switch; abandons in-flight speech
  var revealBusy = false;

  function snapReveal(n) {
    revealEpoch++;
    revealBusy = false;
    revealedN = n;
    if (window.speechSynthesis) { try { speechSynthesis.cancel(); } catch (e) {} }
  }

  function speakThenReveal(n, done) {
    if (!window.speechSynthesis) { setTimeout(done, 0); return; }
    var fired = false;
    var finish = function () { if (!fired) { fired = true; done(); } };
    try {
      var u = new SpeechSynthesisUtterance(BG.letter(n) + ', ' + n);
      u.rate = 0.92;
      var started = false;
      u.onstart = function () { started = true; };
      u.onend = finish;
      u.onerror = finish;
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
      // A blocked or voiceless engine must not freeze the game: no 'start'
      // after 900ms means it is not coming — reveal. And browsers do lose
      // 'end' events, so a started utterance still reveals after 8s.
      setTimeout(function () { if (!started) finish(); }, 900);
      setTimeout(finish, 8000);
    } catch (e) { finish(); }
  }

  function pumpReveal() {
    if (revealBusy) return;
    var called = currentCalled();
    if (currentEnded()) {
      // The round is over — no suspense left to keep. Show the whole board.
      if (revealedN < called.length) {
        revealedN = called.length;
        if (view === 'play') renderPlay();
      }
      return;
    }
    if (revealedN >= called.length) return;
    var epoch = revealEpoch;
    revealBusy = true;
    speakThenReveal(called[revealedN], function () {
      if (epoch !== revealEpoch) return; // a new round started mid-utterance
      revealBusy = false;
      revealedN++;
      if (view === 'play') renderPlay();
      else pumpReveal();
    });
  }

  // Fireworks on EVERY screen when a verified bingo lands. Pure canvas,
  // removes itself when the last spark dies.
  function celebrate() {
    var cv = document.createElement('canvas');
    cv.className = 'fireworks';
    document.body.appendChild(cv);
    var ctx = cv.getContext('2d');
    if (!ctx) { document.body.removeChild(cv); return; }
    var W = cv.width = window.innerWidth;
    var H = cv.height = window.innerHeight;
    var COLORS = ['#ff5a62', '#ffd24a', '#6dce7a', '#5aa0ff', '#ff9a3a', '#f4ece0'];
    var parts = [], bursts = 6, next = 0, t0 = nowMs();
    function burst(x, y) {
      var i, a, v;
      for (i = 0; i < 46; i++) {
        a = Math.random() * Math.PI * 2;
        v = 2 + Math.random() * 4.2;
        parts.push({
          x: x, y: y,
          vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.2,
          life: 60 + Math.random() * 30,
          c: COLORS[(Math.random() * COLORS.length) | 0]
        });
      }
    }
    function tick() {
      var t = nowMs() - t0, i, p;
      if (next < bursts && t > next * 380) {
        burst(W * (0.15 + Math.random() * 0.7), H * (0.12 + Math.random() * 0.45));
        next++;
      }
      ctx.clearRect(0, 0, W, H);
      for (i = parts.length - 1; i >= 0; i--) {
        p = parts[i];
        p.x += p.vx; p.y += p.vy; p.vy += 0.055; p.vx *= 0.985; p.life--;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        ctx.globalAlpha = Math.min(1, p.life / 30);
        ctx.fillStyle = p.c;
        ctx.fillRect(p.x, p.y, 3, 3);
      }
      ctx.globalAlpha = 1;
      if (next < bursts || parts.length) requestAnimationFrame(tick);
      else if (cv.parentNode) cv.parentNode.removeChild(cv);
    }
    requestAnimationFrame(tick);
  }
  var cheered = null; // seed:winnerId of the bingo already celebrated

  // ---- local (this device) ----
  var localPlay = null;
  var autoTimer = 0;

  function freshSeed() {
    return nowMs().toString(36) + '-' + Math.floor(Math.random() * 1e9).toString(36);
  }
  function emptyMarks() {
    var m = {};
    m[BG.key(2, 2)] = true;
    return m;
  }
  // The solo game under way is kept in the file until it ends or is left.
  var keptSolo = null;
  function saveSolo() {
    if (!cardDb) return;
    if (!localPlay || localPlay.ended) { cardDb.delete('solo').catch(function () {}); return; }
    cardDb.put({ id: 'solo', seed: localPlay.seed, called: localPlay.called, marked: BG.markedList(localPlay.marked) }).catch(function () {});
  }
  function leaveLocal() {
    localPlay = null;
    saveSolo();
    show('home');
    setChip('', 'Ready');
  }
  function startLocal() {
    var kept = keptSolo;
    var seed = kept ? kept.seed : freshSeed();
    keptSolo = null;
    $('soloBtn').textContent = 'Play on this device';
    localPlay = {
      seed: seed,
      bag: BG.bag(seed),
      card: BG.card(seed, 'local'),
      called: (kept && kept.called) || [],
      marked: emptyMarks(),
      auto: false,
      ended: false,
      bingo: null
    };
    if (kept) (kept.marked || []).forEach(function (k) { localPlay.marked[k] = true; });
    mp.on = false;
    lastStamp = null;
    lastCallShown = null;
    snapReveal(localPlay.called.length);
    stopAuto();
    openPlay();
  }
  $('soloBtn').onclick = startLocal;
  if (cardDb) cardDb.get('solo').then(function (row) {
    if (!row || !row.seed || localPlay) return;
    keptSolo = row;
    $('soloBtn').textContent = 'Continue your game';
  }).catch(function () {});

  function stopAuto() {
    if (autoTimer) { clearInterval(autoTimer); autoTimer = 0; }
  }
  function startAuto() {
    stopAuto();
    autoTimer = setInterval(function () {
      if (view !== 'play') return;
      doCall();
    }, AUTO_MS);
  }

  function doCall() {
    var n = null;
    // One ball at a time: while a call is still being spoken, the caller
    // cannot draw the next — a hall announces before it draws again.
    if (revealedN < currentCalled().length) return;
    if (localPlay) {
      if (localPlay.ended) return;
      if (localPlay.called.length >= localPlay.bag.length) {
        localPlay.ended = true;
        saveSolo();
        renderPlay();
        return;
      }
      n = localPlay.bag[localPlay.called.length];
      localPlay.called = localPlay.called.concat([n]);
      saveSolo();
      renderPlay(); // paints nothing new — the reveal pump speaks first
      return;
    }
    if (!mp.on || !mp.adopted) return;
    var people = livePeople(_items);
    if (!isHost(people)) return;
    if (mp.adopted.phase === 'ended') return;
    var b = BG.bag(mp.adopted.seed);
    var called = (mp.adopted.called || []).slice();
    if (called.length >= b.length) {
      putMe({ phase: 'ended' });
      return;
    }
    n = b[called.length];
    called.push(n);
    putMe({ called: called, phase: 'play' }); // the echo drives the reveal pump
  }

  $('callBtn').onclick = function () { doCall(); };
  $('callBall').onclick = function () {
    if ($('callBtn').hidden || $('callBtn').disabled) return;
    doCall();
  };
  $('autoBtn').onclick = function () {
    if (localPlay) {
      if (localPlay.ended) return;
      localPlay.auto = !localPlay.auto;
      if (localPlay.auto) startAuto(); else stopAuto();
      renderPlay();
      return;
    }
    if (!mp.on || !mp.adopted) return;
    var people = livePeople(_items);
    if (!isHost(people)) return;
    if (mp.adopted.phase === 'ended') return;
    mp.auto = !mp.auto;
    if (mp.auto) startAuto(); else stopAuto();
    renderPlay();
  };

  $('bingoBtn').onclick = function () {
    shoutBingo();
  };

  $('bingoCard').addEventListener('click', function (e) {
    var el = e.target;
    while (el && el !== this) {
      if (el.getAttribute && el.getAttribute('data-c') != null) break;
      el = el.parentNode;
    }
    if (!el || el === this) return;
    var c = parseInt(el.getAttribute('data-c'), 10);
    var r = parseInt(el.getAttribute('data-r'), 10);
    if (isNaN(c) || isNaN(r)) return;
    daub(c, r);
  });

  function currentCard() {
    if (localPlay) return localPlay.card;
    if (mp.on && mp.adopted) return BG.card(mp.adopted.seed, mp.id);
    return null;
  }
  function currentCalled() {
    if (localPlay) return localPlay.called;
    if (mp.on && mp.adopted) return mp.adopted.called || [];
    return [];
  }
  function currentMarked() {
    if (localPlay) return localPlay.marked;
    return mp.marked;
  }
  function currentEnded() {
    if (localPlay) return !!localPlay.ended;
    return !!(mp.adopted && mp.adopted.phase === 'ended');
  }

  // No hints, no guard rails: any number daubs, called or not — mishearing
  // is part of bingo. The claim check is where a wrong daub catches up.
  function daub(c, r) {
    if (currentEnded()) return;
    var grid = currentCard();
    if (!grid) return;
    var n = grid[c][r];
    var k = BG.key(c, r);
    if (n === 0) return;
    if (localPlay) {
      if (localPlay.marked[k]) {
        delete localPlay.marked[k];
        lastStamp = null;
      } else {
        localPlay.marked[k] = true;
        lastStamp = k;
      }
      saveSolo();
      renderPlay();
      return;
    }
    if (!mp.on) return;
    if (mp.marked[k]) {
      delete mp.marked[k];
      lastStamp = null;
    } else {
      mp.marked[k] = true;
      lastStamp = k;
    }
    putMe({ marked: BG.markedList(mp.marked) }); // my own row brings them back after a reload
    renderPlay();
  }

  function shoutBingo() {
    if (currentEnded()) return;
    var grid = currentCard();
    var marked = currentMarked();
    var called = currentCalled();
    if (!BG.hasWin(grid, marked)) {
      $('playStatus').textContent = 'Daub a full line first.';
      $('playStatus').className = 'statusline warn';
      return;
    }
    var win = BG.validClaim(grid, marked, called);
    if (!win) {
      $('playStatus').textContent = 'Not bingo — that line holds a number that was never called.';
      $('playStatus').className = 'statusline warn';
      return;
    }
    if (localPlay) {
      localPlay.ended = true;
      localPlay.bingo = { id: 'local', name: 'You', pattern: win };
      saveSolo();
      stopAuto();
      renderPlay();
      return;
    }
    if (!mp.on || !mp.id) return;
    putMe({
      bingo: true,
      pattern: win.kind,
      marked: BG.markedList(marked)
    });
  }

  // ---- multiplayer ----
  var mp = {
    on: false, id: null, name: 'You', row: null, people: [], hb: 0, sub: false,
    adopted: null, marked: emptyMarks(), auto: false,
    // autoIn: entered together once (mp.auto is the caller's auto-draw).
    autoIn: false, read: false,
    // Am I the app owner — the person whose link this is? A lone player owns
    // their own room, so a runtime that cannot say defaults to yes.
    owner: true
  };
  var _items = [];

  function peopleNames() {
    var m = {}, i, p;
    for (i = 0; i < roomPeople.length; i++) {
      p = roomPeople[i];
      if (p && p.id && p.here !== 'gone') m[p.id] = p.name || 'Player';
    }
    return m;
  }

  function readRoom() {
    if (!PEOPLE || !window.gifos) return Promise.resolve();
    return Promise.all([
      gifos.people(),
      gifos.info ? gifos.info() : Promise.resolve({})
    ]).then(function (r) {
      var ppl = (r[0] || []).filter(function (p) { return p && p.id; });
      var info = r[1] || {};
      var key = JSON.stringify(ppl.map(function (p) { return [p.id, p.name, p.here]; })) + (info.owner ? '|o' : '');
      roomPeople = ppl;
      // Handed the app (owner left): this copy must host with the others.
      var handed = !mp.owner && !!info.owner && mp.read;
      mp.owner = !!info.owner;
      mp.read = true;
      var mine = null, i;
      for (i = 0; i < ppl.length; i++) if (ppl[i].me) mine = ppl[i];
      if (mine) {
        mp.id = mine.id;
        mp.name = mine.name || 'You';
      }
      // Opened with others, or handed the app: join without hunting for a button.
      if ((handed || (!mp.autoIn && !localPlay)) && !mp.on && ppl.length > 1) {
        mp.autoIn = true;
        mpEnter();
      } else if (key !== roomKey) {
        roomKey = key;
        if (mp.on) mpRefresh();
      } else {
        roomKey = key;
      }
    }, function () {});
  }

  function livePeople(items) {
    var names = peopleNames(), out = [], i, it, row;
    for (i = 0; i < (items || []).length; i++) {
      it = items[i];
      if (!it || !it.id) continue;
      if (!Object.prototype.hasOwnProperty.call(names, it.id)) continue;
      row = Object.assign({}, it);
      row.name = names[it.id] || it.name || 'Player';
      out.push(row);
    }
    return out;
  }
  // WHO CALLS. The room belongs to whoever sent the link, so the app OWNER
  // calls. This used to be "the lowest id in the room", and an id is a random
  // string minted once per browser and left in localStorage — so the ball fell
  // to whichever of you happened to sort first, it was never the person who
  // invited anybody, and it never changed its mind: the same guest took the
  // ball off the same host every single round.
  //
  // The owner may hand the ball to anyone standing in the lobby. That choice
  // rides in the OWNER'S OWN ROW (`caller`), because a row is the only thing
  // its writer can be trusted for — a guest cannot deal itself the ball by
  // writing its own row, the way it could if any row could name the caller.
  function callerId(people) {
    var i, p, own = null;
    for (i = 0; i < people.length; i++) {
      p = people[i];
      if (p && p.own && (!own || p.id < own.id)) own = p;
    }
    if (own) {
      // A handover only stands while the person it named is still here;
      // otherwise the ball falls back to the owner rather than to nobody.
      if (own.caller && own.caller !== own.id) {
        for (i = 0; i < people.length; i++) {
          if (people[i].id === own.caller) return own.caller;
        }
      }
      return own.id;
    }
    // Nobody claims the room (a copy of the app older than this rule, or a
    // runtime that would not say): the old lowest-id rule, so a mixed room
    // still agrees on ONE caller instead of two people drawing balls.
    var m = people.length ? people[0].id : null;
    for (i = 1; i < people.length; i++) if (people[i].id < m) m = people[i].id;
    return m;
  }
  function isHost(people) {
    if (!people.length) return true;
    var c = callerId(people);
    return c == null || mp.id === c;
  }
  function adoptedRound(people) {
    var maxR = 0, i, p, cand = [];
    for (i = 0; i < people.length; i++) {
      p = people[i];
      if (p.seed && (p.round || 0) > maxR) maxR = p.round || 0;
    }
    if (!maxR) return null;
    for (i = 0; i < people.length; i++) {
      p = people[i];
      if ((p.round || 0) === maxR && p.seed) cand.push(p);
    }
    if (!cand.length) return null;
    cand.sort(function (a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; });
    var src = {
      id: cand[0].id,
      round: cand[0].round,
      seed: cand[0].seed,
      called: (cand[0].called || []).slice(),
      phase: cand[0].phase || 'play'
    };
    for (i = 0; i < people.length; i++) {
      p = people[i];
      if ((p.round || 0) !== maxR) continue;
      if ((p.called || []).length > src.called.length) src.called = p.called.slice();
      if (p.phase === 'ended') src.phase = 'ended';
    }
    return src;
  }
  function verifiedWinner(people, ad) {
    if (!ad || !ad.seed) return null;
    var i, p, grid, win, marked;
    for (i = 0; i < people.length; i++) {
      p = people[i];
      if ((p.round || 0) !== ad.round) continue;
      if (!p.bingo) continue;
      grid = BG.card(ad.seed, p.id);
      marked = p.marked || emptyMarks();
      win = BG.validClaim(grid, marked, ad.called || []);
      if (win) return { id: p.id, name: p.name || 'Player', pattern: win };
    }
    return null;
  }

  function putMe(extra) {
    if (!roomDb || !mp.id || !PEOPLE) return;
    var row = {
      id: mp.id,
      ready: true,
      own: !!mp.owner,   // "this is my room" — only the owner's row says so
      bingo: false,
      pattern: null,
      marked: null
    };
    if (mp.row) {
      ['round', 'seed', 'called', 'phase', 'bingo', 'pattern', 'marked', 'caller'].forEach(function (k) {
        if (mp.row[k] !== undefined) row[k] = mp.row[k];
      });
    }
    if (extra) {
      Object.keys(extra).forEach(function (k) { row[k] = extra[k]; });
    }
    mp.row = row;
    roomDb.put(row).catch(function () {});
  }

  $('friendBtn').onclick = mpEnter;
  function mpEnter() {
    if (!roomDb) {
      $('lobbyStatus').textContent = 'Play with friends needs a GifOS room.';
      show('lobby');
      setChip('', 'No room');
      return;
    }
    if (!PEOPLE) {
      $('lobbyStatus').textContent = NEEDS_NEWER;
      show('lobby');
      setChip('', 'Needs newer GifOS');
      return;
    }
    if (mp.on || mp.entering) return; // GifOS joins by itself and the button joins too: once is enough
    mp.entering = true;
    readRoom().then(function () {
      if (!mp.id) return;
      // My own row from before a reload: it holds my daubs of the game under way.
      return roomDb.get(mp.id).catch(function () {}).then(function (k) { mp.kept = k || null; });
    }).then(function () {
      if (!mp.id) return;
      mp.on = true;
      mp.entering = false;
      mp.row = null;
      mp.adopted = null;
      mp.marked = emptyMarks();
      mp.auto = false;
      localPlay = null;
      lastStamp = null;
      snapReveal(0);
      stopAuto();
      show('lobby');
      setChip('ready', 'A room');
      // First my empty row, then the others': the game I find there is taken up on top of it.
      putMe({ phase: 'lobby', round: 0, seed: null, called: [], bingo: false, pattern: null, marked: null });
      if (!mp.sub) {
        mp.sub = true;
        roomDb.subscribe(function (items) { _items = items || []; mpRefresh(); });
      }
      mpRefresh();
    }).catch(function () {}).then(function () { mp.entering = false; });
  }
  function mpLeave() {
    mp.on = false;
    mp.auto = false;
    stopAuto();
    if (roomDb && mp.id) roomDb.delete(mp.id).catch(function () {});
    show('home');
    setChip('', 'Ready');
  }
  $('lobbyLeave').onclick = mpLeave;
  $('playLeave').onclick = function () {
    stopAuto();
    snapReveal(0); // silence any half-spoken call on the way out
    if (mp.on) mpLeave();
    else leaveLocal();
  };

  $('dealBtn').onclick = function () {
    if (!mp.on) return;
    var people = livePeople(_items);
    if (!people.some(function (p) { return p.id === mp.id; })) {
      people.push(mp.row || { id: mp.id, name: mp.name, at: nowMs() });
    }
    if (!isHost(people)) return;
    if (people.length < 2) return;
    var ad = adoptedRound(people);
    var round = ((ad && ad.round) || 0) + 1;
    var seed = freshSeed();
    mp.marked = emptyMarks();
    mp.auto = false;
    lastStamp = null;
    lastCallShown = null;
    stopAuto();
    putMe({
      round: round,
      seed: seed,
      called: [],
      phase: 'play',
      bingo: false,
      pattern: null,
      marked: null
    });
  };

  function mpRefresh() {
    if (!mp.on) return;
    var people = livePeople(_items);
    if (!people.some(function (p) { return p.id === mp.id; })) {
      people.push(mp.row || { id: mp.id, name: mp.name, at: nowMs() });
    }
    mp.people = people;
    var ad = adoptedRound(people);
    if (ad && (!mp.adopted || mp.adopted.round !== ad.round || mp.adopted.seed !== ad.seed)) {
      mp.marked = emptyMarks();
      if (mp.kept && mp.kept.seed === ad.seed) (mp.kept.marked || []).forEach(function (k) { mp.marked[k] = true; });
      mp.kept = null;
      mp.auto = false;
      lastStamp = null;
      lastCallShown = null;
      snapReveal((ad.called || []).length); // the backlog is old news — show it silently
      stopAuto();
      if (!mp.row || mp.row.round !== ad.round || mp.row.seed !== ad.seed) {
        putMe({
          round: ad.round,
          seed: ad.seed,
          called: ad.called || [],
          phase: ad.phase || 'play',
          bingo: false,
          pattern: null,
          marked: BG.markedList(mp.marked)
        });
      }
    }
    if (ad && mp.row && ad.round === mp.row.round) {
      var extra = {};
      if ((ad.called || []).length > (mp.row.called || []).length) extra.called = ad.called;
      if (ad.phase && mp.row.phase !== ad.phase) extra.phase = ad.phase;
      if (extra.called || extra.phase) putMe(extra);
    }
    var winner = ad ? verifiedWinner(people, ad) : null;
    if (winner && ad && ad.phase !== 'ended') {
      if (mp.row && mp.row.phase !== 'ended' && mp.row.round === ad.round) {
        putMe({ phase: 'ended' });
      }
      ad.phase = 'ended';
      stopAuto();
    }
    mp.adopted = ad;
    if (ad && (ad.phase === 'play' || ad.phase === 'ended')) {
      if (view !== 'play') openPlay();
      else renderPlay();
    } else {
      renderLobby(people);
      if (view !== 'lobby' && view !== 'home') show('lobby');
    }
  }

  function renderLobby(people) {
    var html = '', i, p, mine, calls;
    var cid = callerId(people), host = cid == null || cid === mp.id;
    var callerName = 'The host';
    people.sort(function (a, b) { return a.id < b.id ? -1 : 1; });
    for (i = 0; i < people.length; i++) {
      p = people[i];
      mine = p.id === mp.id;
      calls = p.id === cid;
      if (calls && !mine) callerName = p.name || 'Player';
      html += '<li class="' + (mine ? 'me' : '') + '"><span class="name">' +
        esc(mine ? 'You' : (p.name || 'Player')) + '</span>';
      if (calls) html += '<span class="meta">calls</span>';
      // Only the owner may move the ball, and only their row is believed —
      // so nobody else is offered a button that would do nothing.
      else if (mp.owner) {
        html += '<button class="pass" type="button" data-pass="' + escAttr(p.id) + '">' +
          (mine ? 'take the ball back' : 'give the ball') + '</button>';
      }
      html += '</li>';
    }
    $('lobbyList').innerHTML = html || '<li><span class="name">Just you so far</span></li>';
    $('dealBtn').hidden = !host;
    $('dealBtn').disabled = people.length < 2;
    if (people.length < 2) {
      $('lobbyStatus').textContent = 'Waiting for friends… press Invite in the GifOS menu to send the link.';
    } else if (host) {
      $('lobbyStatus').textContent = people.length + ' here. Start calling when you are ready.';
    } else {
      $('lobbyStatus').textContent = people.length + ' here. ' + callerName + ' calls.';
    }
    setChip('ready', people.length + ' here');
  }

  // Handing the ball over. The owner writes it into their own row; every
  // device reads the same row, so the change needs no agreement round.
  $('lobbyList').addEventListener('click', function (e) {
    var el = e.target, id;
    while (el && el !== this) {
      if (el.getAttribute && el.getAttribute('data-pass')) break;
      el = el.parentNode;
    }
    if (!el || el === this) return;
    id = el.getAttribute('data-pass');
    if (!mp.on || !mp.owner || !id) return;
    putMe({ caller: id === mp.id ? null : id });
    mpRefresh();
  });

  function openPlay() {
    show('play');
    renderPlay();
  }

  function renderFlashboard(called, last) {
    var board = $('flashboard');
    var on = {}, i, c, n, html = '', cls;
    for (i = 0; i < called.length; i++) on[called[i] | 0] = 1;
    for (c = 0; c < 5; c++) {
      html += '<div class="fl-row"><span class="fl-l ' + BG.LETTERS[c].toLowerCase() + '">' +
        BG.LETTERS[c] + '</span>';
      for (n = BG.RANGES[c][0]; n <= BG.RANGES[c][1]; n++) {
        cls = 'fl-n';
        if (n === last) cls += ' last on';
        else if (on[n]) cls += ' on';
        html += '<span class="' + cls + '">' + n + '</span>';
      }
      html += '</div>';
    }
    board.innerHTML = html;
  }

  function renderPlay() {
    var grid = currentCard();
    var called = currentCalled();
    var marked = currentMarked();
    var ended = currentEnded();
    var host = true;
    var winner = null;
    // `called` is the truth (claims, round end). `shown` is what the screen
    // may paint: only calls whose voice has finished on THIS device — the
    // caller's own ball included.
    var shown = revealedN < called.length ? called.slice(0, revealedN) : called;
    var last = shown.length ? shown[shown.length - 1] : null;
    var role = 'solo';

    if (localPlay) {
      $('playLeave').textContent = '←';
      $('playTitle').textContent = 'You call · you daub';
      winner = localPlay.bingo;
      host = true;
      role = 'solo';
    } else if (mp.on && mp.adopted) {
      $('playLeave').textContent = '←';
      host = isHost(mp.people);
      role = host ? 'caller' : 'player';
      $('playTitle').textContent = host
        ? ('You call · round ' + (mp.adopted.round || 1))
        : ('The host calls · you daub');
      winner = verifiedWinner(mp.people, mp.adopted);
    } else {
      return;
    }

    document.body.classList.toggle('solo', role === 'solo');
    document.body.classList.toggle('caller', role === 'caller');
    document.body.classList.toggle('player', role === 'player');
    document.body.classList.toggle('waiting', !last && !ended);

    var ball = $('callBall');
    if (last) {
      $('callLetter').textContent = BG.letter(last);
      $('callNum').textContent = String(last);
      ball.className = 'call-ball ' + BG.letter(last).toLowerCase() + (last !== lastCallShown ? ' fresh' : '');
      lastCallShown = last;
      $('callHint').textContent = BG.callName(last) + ' · ' + shown.length + ' of 75';
    } else {
      $('callLetter').textContent = '';
      $('callNum').textContent = host ? 'CALL' : '…';
      ball.className = 'call-ball empty';
      lastCallShown = null;
      $('callHint').textContent = host ? 'Tap the ball to draw.' : 'Waiting for the host.';
    }

    var strip = '', i, n, from;
    from = Math.max(0, shown.length - 8);
    for (i = from; i < shown.length; i++) {
      n = shown[i];
      strip += '<span class="' + (i === shown.length - 1 ? 'last' : '') + '">' +
        esc(BG.callName(n)) + '</span>';
    }
    $('calledStrip').innerHTML = strip;

    var html = '', c, r, cell, k, cls, label;
    for (c = 0; c < 5; c++) {
      html += '<div class="ch ' + BG.LETTERS[c].toLowerCase() + '">' + BG.LETTERS[c] + '</div>';
    }
    for (r = 0; r < 5; r++) {
      for (c = 0; c < 5; c++) {
        cell = grid[c][r];
        k = BG.key(c, r);
        cls = 'cell';
        // Deliberately NO called-number highlight: spotting your own numbers
        // is the game. The card only ever shows what YOU daubed.
        if (cell === 0) { cls += ' free daubed'; label = 'FREE'; }
        else {
          label = String(cell);
          if (marked[k]) {
            cls += ' daubed';
            if (lastStamp === k) cls += ' just';
          }
        }
        html += '<button type="button" class="' + cls + '" data-c="' + c + '" data-r="' + r + '"' +
          (cell === 0 || ended ? ' disabled' : '') + '><span class="n">' + label + '</span></button>';
      }
    }
    $('bingoCard').innerHTML = html;
    $('bingoCard').className = 'bingo-card' + (winner ? ' won' : '');

    renderFlashboard(shown, last);
    $('flashboard').hidden = false;

    // The button wakes only once YOU have daubed a full pattern — nothing
    // announces it, and the claim is still checked against the real calls.
    $('bingoBtn').disabled = ended || !BG.hasWin(grid, marked);
    var speaking = revealedN < called.length && !ended;
    $('callBtn').hidden = !host;
    $('callBtn').disabled = ended || speaking || called.length >= 75;
    $('callBall').disabled = !host || ended || speaking || called.length >= 75;
    $('autoBtn').hidden = !host;
    $('autoBtn').disabled = ended;
    var autoOn = localPlay ? localPlay.auto : mp.auto;
    $('autoBtn').className = 'ghost tiny auto' + (autoOn ? ' on' : '');
    $('autoBtn').textContent = autoOn ? 'Stop' : 'Auto';

    var peopleHtml = '';
    if (mp.on && mp.people) {
      var people = mp.people.slice();
      people.sort(function (a, b) { return a.id < b.id ? -1 : 1; });
      for (i = 0; i < people.length; i++) {
        var p = people[i];
        var tag = (host && p.id === mp.id) ? 'calls' : '';
        if (winner && winner.id === p.id) tag = 'bingo';
        peopleHtml += '<li class="' + (p.id === mp.id ? 'me' : '') +
          (winner && winner.id === p.id ? ' win' : '') +
          '"><span class="name">' + esc(p.id === mp.id ? 'You' : (p.name || 'Player')) +
          '</span>' + (tag ? '<span class="meta">' + tag + '</span>' : '') + '</li>';
      }
    }
    $('peopleList').innerHTML = peopleHtml;

    var status = $('playStatus');
    var rev = $('reveal');
    if (ended && winner) {
      var ckey = (localPlay ? localPlay.seed : (mp.adopted && mp.adopted.seed)) + ':' + winner.id;
      if (cheered !== ckey) { cheered = ckey; celebrate(); }
      status.className = 'statusline good';
      status.textContent = (winner.id === (localPlay ? 'local' : mp.id) ? 'You' : (winner.name || 'They')) +
        ' — bingo on ' + patternName(winner.pattern) + '.';
      rev.hidden = false;
      rev.innerHTML = '<h3 class="win">Bingo!</h3><p>' +
        esc(winner.id === (localPlay ? 'local' : mp.id) ? 'You have' : ((winner.name || 'They') + ' has')) +
        ' ' + patternName(winner.pattern) + '.</p>';
      setChip('win', 'Bingo');
    } else if (ended) {
      status.className = 'statusline';
      status.textContent = called.length >= 75 ? 'The bag is empty.' : 'Round over.';
      rev.hidden = true;
      setChip('ready', 'Round over');
    } else {
      // No coaching while the round runs: nothing says whether a call is on
      // your card, and nothing announces that you have a line. Pay attention.
      status.className = 'statusline';
      status.textContent = last
        ? ''
        : (host ? 'You call. Everyone finds their own numbers.' : 'The host calls. Find each number yourself.');
      rev.hidden = true;
      setChip('play', shown.length ? BG.callName(last) : 'Calling');
    }
    pumpReveal(); // speak (then show) anything the screen is still owed
  }

  if (window.gifos && gifos.onBack) {
    gifos.onBack(function () {
      if (view === 'play') {
        stopAuto();
        if (mp.on) { show('lobby'); mpRefresh(); }
        else { snapReveal(0); leaveLocal(); }
        return true;
      }
      if (view === 'lobby') {
        if (mp.on) mpLeave();
        else { show('home'); setChip('', 'Ready'); }
        return true;
      }
      return false;
    });
  }

  window.Bingo = {
    coverShot: function () {
      var seed = 'cover-shot';
      var bag = BG.bag(seed);
      var card = BG.card(seed, 'local');
      var called = bag.slice(0, 18);
      var marked = emptyMarks();
      var hits = [], c, r, n, k;
      for (c = 0; c < 5; c++) for (r = 0; r < 5; r++) {
        n = card[c][r];
        k = BG.key(c, r);
        if (n && BG.inCall(called, n)) hits.push(k);
      }
      for (c = 2; c < hits.length; c++) marked[hits[c]] = true;
      localPlay = {
        seed: seed, bag: bag, card: card, called: called,
        marked: marked, auto: false, ended: false, bingo: null
      };
      mp.on = false;
      lastStamp = hits[hits.length - 1] || null;
      lastCallShown = null;
      snapReveal(called.length); // the cover is a still — no voice, all revealed
      stopAuto();
      document.body.classList.add('cover');
      openPlay();
    }
  };

  setChip('', 'Ready');

  if (!PEOPLE) {
    var _n = document.createElement('p');
    _n.id = 'bingo-needs';
    _n.textContent = NEEDS_NEWER;
    if (document.body) document.body.appendChild(_n);
    else document.addEventListener('DOMContentLoaded', function () { document.body.appendChild(_n); });
  } else {
    readRoom();
    setInterval(readRoom, PEOPLE_MS);
  }

  window['__bingo'] = {
    state: function () {
      // Shared round from the room rows so a late joiner agrees before local adopt.
      var ad = adoptedRound(livePeople(_items)) || (mp.on ? mp.adopted : null);
      return ad ? { round: ad.round | 0, phase: ad.phase || 'lobby', called: (ad.called || []).length | 0 } : null;
    },
    people: function () {
      return livePeople(_items).map(function (p) { return p.id; });
    },
    amHost: function () {
      var n = 0, i, p;
      for (i = 0; i < roomPeople.length; i++) {
        p = roomPeople[i];
        if (p && p.id && p.here !== 'gone') n++;
      }
      return !!mp.owner && n > 1;
    }
  };

})();
