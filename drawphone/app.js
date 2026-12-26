// Drawphone screens. The rules are in game.js, the secret-keeping in secret.js, the table (who plays, who
// keeps score, signed rows) in party-kit. This file only draws what the board says and sends what the
// person does. Invite is the system's button: nothing here draws one.
//
// Shared rows this app writes (each person writes only their own):
//   table  key / intents / the board (party-kit)
//   ink    'inkh:<id>' the live pad's head, 'ink:<id>:<n>' its finished strokes in small chunks,
//          'g:<id>' guesses, boxed for the drawer; 'react:<id>' the number of a reaction picture
//   art    'art:<id>:<turn>' a finished drawing for the gallery, 'tel:<id>:<step>' a Telephone drawing
//   deck   'deck:<id>' a list of our own words, once it is chosen for the table
// Kept in the file (gifos.db 'save', private): finished Telephone rounds, word lists, the sound switch.
(function () {
  'use strict';
  var DP = window.DP, GG = DP.GG, Party = window.Party, UI = Party.ui, T = Party.t, esc = UI.esc;
  var $ = function (id) { return document.getElementById(id); };
  var COLORS = ['#1d1b33', '#ff5a4e', '#ff9f1c', '#ffc93c', '#1fae78', '#4aa8ff', '#a678ff', '#8b5a2b'], PAPER = '#fffdf6';
  var SIZES = [3, 7, 15], CHUNK = 6;
  var party = null, keeper = null, view = null, b = null, me = null;
  var ring = null, pad = null, inkView = null, telPad = null;
  var saveDb = null, prefs = { id: 'prefs', muted: false }, lists = [], archive = [];
  var mem = { screen: '', key: '', feedN: 0, coverKey: '', inkKey: '', sentChunks: 0, artKey: '', sound: {}, overGid: -1, nowText: '', lastTick: -1, deckAt: 0, tel: '' };
  var telState = { chain: 0, step: 0, key: '', archive: null, auto: '' };
  var paintSeat = null;
  var unpacked = typeof WeakMap !== 'undefined' ? new WeakMap() : null;

  function name(id) {
    if (!id) return T('party.someone');
    var i, ps = (view && view.players) || [];
    for (i = 0; i < ps.length; i++) if (ps[i].id === id && ps[i].name) return ps[i].name;
    return (b && b.names && b.names[id]) || T('party.someone');
  }
  function wordLang() { var l = Party.lang(); return (DP.LANGS || ['en']).indexOf(l) >= 0 ? l : 'en'; }
  function deckOf() { return b ? GG.deck(b.cfg) : null; }
  function langKey(deck) { var l = GG.langs(deck); return l.indexOf(wordLang()) >= 0 ? wordLang() : l[0]; }
  function langName(k) { try { return new Intl.DisplayNames([Party.lang()], { type: 'language' }).of(k); } catch (e) { return k; } }
  function play(s) { Party.sound.play(s); }
  function once(key, fn) { if (mem.sound[key]) return; mem.sound[key] = 1; fn(); }
  function send(e) { if (party) party.send(e); }

  // ---------------------------------------------------------------- pads ----
  function fitSquare(slot, wrap) {
    var w = slot.clientWidth || 0, h = slot.clientHeight || 0, s = Math.floor(Math.min(w, h || w));
    if (s < 120) s = h > 0 ? Math.max(90, s) : Math.max(120, Math.min(w || 120, 260));      // (no height yet: a guess)
    if (wrap.style.width !== s + 'px') { wrap.style.width = s + 'px'; wrap.style.height = s + 'px'; return true; }
    return false;
  }
  // Colours, three sizes, undo, clear: the same tools for both games.
  function buildTools(box, getPad, extra) {
    box.innerHTML = '';
    COLORS.concat([PAPER]).forEach(function (c, i) {
      var sw = UI.el('button', 'swatch' + (i === 0 ? ' on' : '') + (c === PAPER ? ' eraser' : ''));
      sw.type = 'button'; sw.style.background = c; sw.setAttribute('data-c', c);
      sw.setAttribute('aria-label', c === PAPER ? T('pad.eraser') : T('pad.colour', { n: i + 1 }));
      box.appendChild(sw);
    });
    SIZES.forEach(function (w, i) {
      var bt = UI.el('button', 'tool' + (i === 1 ? ' on' : '')); bt.type = 'button'; bt.setAttribute('data-w', w);
      bt.setAttribute('aria-label', T(['pad.thin', 'pad.medium', 'pad.thick'][i]));
      bt.innerHTML = '<span class="dot" style="width:' + (5 + i * 6) + 'px;height:' + (5 + i * 6) + 'px"></span>';
      box.appendChild(bt);
    });
    [['undo', '\u21B6', 'pad.undo'], ['clear', '\u2715', 'pad.clear']].forEach(function (d) {
      var bt = UI.el('button', 'tool', d[1] + ' ' + T(d[2])); bt.type = 'button'; bt.setAttribute('data-act', d[0]); box.appendChild(bt);
    });
    if (extra) box.appendChild(extra);
    box.addEventListener('click', function (e) {
      var t = e.target.closest('button'), p = getPad(); if (!t || !p) return;
      if (t.hasAttribute('data-c')) {
        Array.prototype.forEach.call(box.querySelectorAll('.swatch'), function (x) { x.classList.toggle('on', x === t); });
        p.color = t.getAttribute('data-c'); play('tap');
      } else if (t.hasAttribute('data-w')) {
        Array.prototype.forEach.call(box.querySelectorAll('[data-w]'), function (x) { x.classList.toggle('on', x === t); });
        p.width = parseInt(t.getAttribute('data-w'), 10); play('tap');
      } else if (t.getAttribute('data-act') === 'undo') p.undo();
      else if (t.getAttribute('data-act') === 'clear') p.clear();
    });
  }
  function resetTools(box, p) {
    Array.prototype.forEach.call(box.querySelectorAll('.swatch'), function (x, i) { x.classList.toggle('on', i === 0); });
    Array.prototype.forEach.call(box.querySelectorAll('[data-w]'), function (x, i) { x.classList.toggle('on', i === 1); });
    p.color = COLORS[0]; p.width = SIZES[1];
  }

  // The drawer's pad goes out in small rows: finished strokes in chunks that never change again, and one
  // head row with the stroke being drawn. A late joiner reads the same rows and has the whole picture.
  function pumpInk() {
    if (!b || !b.turn || b.phase !== 'draw' || !keeper.isDrawer() || !pad || keeper.picking()) return;
    var t = b.turn, key = t.key + ':' + t.ink, strokes = pad.getStrokes(), cur = pad._cur, n = strokes.length, c, chunks = Math.ceil(n / CHUNK);
    for (c = 0; c < chunks; c++) party.put('ink', party.rowId('ink', c), { k: t.key, e: t.ink, s: GG.packStrokes(strokes.slice(c * CHUNK, c * CHUNK + CHUNK), 900) }, { fast: true });
    for (c = chunks; c < mem.sentChunks; c++) party.del('ink', party.rowId('ink', c));
    mem.sentChunks = chunks;
    party.put('ink', party.rowId('inkh'), { k: t.key, e: t.ink, n: n, live: cur && cur.p.length >= 2 ? GG.packStrokes([cur], 500)[0] : null }, { fast: true });
    void key;
  }
  function inkOf(drawer, t) {
    var head = party.get('ink', 'inkh:' + drawer), out = { done: [], live: null, n: 0 }, c, row, s;
    if (!head || head.k !== t.key || head.e !== t.ink) return out;
    for (c = 0; c < Math.ceil(head.n / CHUNK); c++) {
      row = party.get('ink', 'ink:' + drawer + ':' + c);
      if (!row || row.k !== t.key || row.e !== t.ink) break;
      s = unpacked && unpacked.get(row);
      if (!s) { s = GG.unpackStrokes(row.s); if (unpacked) unpacked.set(row, s); }
      out.done = out.done.concat(s);
    }
    out.done = out.done.slice(0, head.n); out.n = head.n;
    if (head.live && out.done.length === head.n) out.live = GG.unpackStrokes([head.live])[0] || null;
    return out;
  }
  function artOf(drawer, no, gid) {
    var row = party.get('art', 'art:' + drawer + ':' + no);
    return row && row.g === gid ? GG.unpackStrokes(row.s) : null;
  }

  // ---------------------------------------------------------------- render ----
  function show(screen) {
    if (mem.screen === screen) return;
    mem.screen = screen;
    $('app').setAttribute('data-screen', screen);
    ['lobby', 'play', 'slides', 'over', 'tel'].forEach(function (s) { $(s).hidden = s !== screen; });
    $('menuBtn').hidden = !(screen === 'play' || screen === 'tel' || screen === 'slides') || !!telState.archive;
  }
  function setNow(text, cls) {
    var el = $('now');
    mem.nowText = text || '';
    if (el.textContent !== mem.nowText) el.textContent = mem.nowText;
    el.className = cls || '';
  }
  function render() {
    if (!party) return;
    view = party.view(); b = view.board; me = view.me;
    if (keeper) keeper.step();
    var alarm = keeper && keeper.scoreFault && view.scorekeeper ? T('warn.scores', { name: view.scorekeeper === me ? T('menu.you') : name(view.scorekeeper) }) : '';
    if (!alarm && keeper && keeper.sealFault) alarm = T('warn.settled', { name: keeper.sealFault.by === me ? T('menu.you') : name(keeper.sealFault.by) });
    if ($('alarm').textContent !== alarm) $('alarm').textContent = alarm;
    $('alarm').hidden = !alarm;
    if (telState.archive) { show('tel'); renderTelResults(telState.archive, true); strip(); return; }
    if (!b) { show('lobby'); renderLobby(); strip(); return; }
    syncDeck();
    if (b.phase === 'lobby') { show('lobby'); renderLobby(); }
    else if (b.cfg.game === 'chain') { show('tel'); renderTel(); }
    else if (b.phase === 'slides') { show('slides'); renderSlides(); }
    else if (b.phase === 'over') { show('over'); renderOver(); }
    else { show('play'); renderPlay(); }
    strip();
  }
  function strip() {
    var t = b && b.turn, who = $('barTitle').textContent + ($('barSub').textContent ? ' \u00b7 ' + $('barSub').textContent : '');
    UI.strip({ who: who, todo: mem.nowText, msLeft: clockOn() ? party.msLeft() : 0, msTotal: clockOn() ? clockTotal() : 0 });
    stripInk(t);
  }
  // The strip a phone shows before Full screen: the drawing is in it too, live.
  var stripView = null;
  function stripInk(t) {
    var host = document.querySelector('.pk-strip'), c, ink, g;
    if (!host) return;
    if (!stripView) { c = UI.el('canvas'); c.id = 'stripInk'; host.insertBefore(c, host.firstChild); stripView = new window.InkView(c); }
    c = stripView.canvas; g = b && b.phase === 'slides' ? slideNow() : null;
    var on = UI.isStrip() && !!((t && (b.phase === 'draw' || b.phase === 'reveal') && b.cfg.game === 'guess') || g);
    if (c.hidden !== !on) { c.hidden = !on; stripView.sig = ''; }
    if (!on) return;
    ink = g ? { done: picture(g) || [], live: null, n: g.no } : keeper.isDrawer() && pad ? { done: pad.getStrokes(), live: null, n: 0 } : inkOf(t.drawer, t);
    stripView.set(ink.done, ink.live, ink.n);
  }
  function clockOn() {
    if (!b || !view || b.hold != null) return false;
    if (b.cfg.game === 'chain') return b.phase === 'play';
    return b.phase === 'draw' || (b.phase === 'pick' && keeper.isDrawer());
  }

  // The whole of the clock that is running: a turn's own time, or the short clock of the last guesser.
  function clockTotal() { return b.phase === 'draw' && b.turn ? (b.turn.last ? GG.LAST_MS : b.cfg.ms) : view.clockMs; }

  // ---- the lobby ----
  function renderLobby() {
    var ps = (view && view.players) || [], here = ps.filter(function (p) { return p.here; }), cfg = b ? b.cfg : GG.init().cfg, n = here.length;
    $('barTitle').textContent = 'Draw & Guess'; $('barSub').textContent = b ? T('lobby.people', { n: ps.length }) : '';
    ring.set(0, 0);
    function mark(box, k, v) {
      Array.prototype.forEach.call(box.querySelectorAll('[data-k="' + k + '"]'), function (x) { x.classList.toggle('on', String(v) === x.getAttribute('data-v')); x.setAttribute('aria-pressed', String(v) === x.getAttribute('data-v')); });
    }
    mark($('gameOpt'), 'game', cfg.game); mark($('modeSeg'), 'mode', cfg.mode); mark($('lapsSeg'), 'laps', cfg.laps); mark($('timeSeg'), 'ms', cfg.ms);
    mark($('levelSeg'), 'level', cfg.deck ? 'x' : cfg.level);
    $('listBtn').classList.toggle('on', !!cfg.deck);
    $('listBtn').textContent = cfg.deck ? (cfg.deck.name || T('level.own')) : T('level.own');
    $('guessOpts').hidden = cfg.game !== 'guess';
    var teams = cfg.game === 'guess' && cfg.mode === 'teams';
    $('teamCols').hidden = !teams; $('lobbyChips').hidden = teams;
    function chip(p) { return { id: p.id, name: p.name, me: p.me, here: p.here, team: teams && b ? b.teams[p.id] : null }; }
    if (teams) [0, 1].forEach(function (k) {
      UI.chips($('team' + k), ps.filter(function (p) { return b.teams[p.id] === k; }).map(chip));
      $('teamCols').querySelector('.join[data-team="' + k + '"]').hidden = b.teams[me] === k;
    }); else UI.chips($('lobbyChips'), ps.map(chip));
    var need = cfg.game === 'guess' && teams ? 4 : 2, balanced = !teams || Party.teams.balanced(Party.teams.assign(b.teams, here.map(function (p) { return p.id; }), 2), 2, here.map(function (p) { return p.id; }));
    var deckOk = !cfg.deck || !!DP.decks[cfg.deck.hash];
    var can = !!b && view.seated && n >= need && balanced && deckOk;
    $('startBtn').disabled = !can;
    $('startBtn').textContent = cfg.game === 'chain' ? T('lobby.startChain') : T('lobby.start');
    $('archiveBtn').hidden = !archive.length;
    var stay = ps.length >= 2 ? party.sharerLine() : '';
    $('sharerLine').hidden = !stay; $('sharerLine').textContent = stay;
    if (paintSeat) paintSeat();
    if (!party.ok) setNow(T('party.needsNewer'), 'calm');
    else if (!b) setNow(T('party.setting'), 'calm');
    else if (!view.seated) setNow(T(ps.length >= 16 ? 'party.watching' : 'party.youWatch'), 'calm');
    else if (n < 2) setNow(T('now.alone'), 'calm');
    else if (n < need) setNow(T('party.needs', { n: need - n }), 'calm');
    else if (!balanced) setNow(T('now.uneven'), 'calm');
    else if (!deckOk) setNow(T('now.listLoading'), 'calm');
    else setNow(T('now.start'), '');
  }
  function onOpt(e) {
    var t = e.target.closest('button[data-k]'); if (!t || !b) return;
    var k = t.getAttribute('data-k'), v = t.getAttribute('data-v');
    if (k !== 'game' && k !== 'mode') v = parseInt(v, 10);
    play('tap');
    send({ t: 'cfg', k: k, v: v });
  }

  // ---- a turn of Draw & guess ----
  function renderPlay() {
    var t = b.turn, drawer = t.drawer, mine = drawer === me, dealt = b.players.indexOf(me) >= 0 && keeper.stillIn(), deck = deckOf();
    var left = GG.turnsLeft(b, view.players.filter(function (p) { return p.here; }).map(function (p) { return p.id; }));
    if (t.key !== mem.key) {
      mem.key = t.key; mem.feedN = 0; mem.coverKey = ''; $('bubbles').innerHTML = ''; $('feed').innerHTML = ''; mem.sentChunks = 0;
      $('guessIn').value = '';
      if (pad) { pad.fresh(); resetTools($('tools'), pad); }
      mem.inkKey = t.key + ':' + t.ink;
      if (mine) play('start');
    }
    if (pad && mem.inkKey !== t.key + ':' + t.ink) { mem.inkKey = t.key + ':' + t.ink; pad.fresh(); }
    $('barTitle').textContent = T('bar.round', { n: t.no, of: t.no + Math.max(0, left - 1) });
    $('barSub').textContent = mine ? T('bar.youDraw') : T('bar.draws', { name: name(drawer) });
    var picking = keeper.picking(), drawing = mine && b.phase === 'draw' && !picking && keeper.stillIn();
    // the one line
    var gotIt = keeper.gotIt(), why = b.phase === 'draw' && !mine ? keeper.cannotGuess() : '';
    if (b.phase === 'deal' || b.phase === 'pick') setNow(mine ? T('now.pick') : T('now.choosing', { name: name(drawer) }), mine ? 'mine' : 'calm');
    else if (b.phase === 'draw') {
      if (picking) setNow(T('now.pick'), 'mine');
      else if (mine) setNow(t.last ? T('now.lastOther', { name: name(t.last) }) : T('now.draw'), 'mine');
      else if (b.hold != null) setNow(T('now.back', { name: name(drawer) }), 'calm');
      else if (!dealt) setNow(T(view.seated ? 'party.nextRound' : 'party.youWatch'), 'calm');
      else if (gotIt) setNow(t.last && t.last !== me ? T('now.lastOther', { name: name(t.last) }) : T('now.got'), 'good');
      else if (why === 'key') setNow(T('now.restarted', { name: name(drawer) }), 'calm');
      else if (t.last) setNow(t.last === me ? T('now.last') : T('now.lastOther', { name: name(t.last) }), t.last === me ? 'mine' : '');
      else setNow(T('now.guess', { name: name(drawer) }), '');
    } else if (b.phase === 'reveal') {
      if (t.end === 'left') setNow(T('now.left', { name: name(drawer) }), 'calm');
      else if (t.end === 'writing' || t.wrote) setNow(T('now.writing'), 'calm');
      else if (t.end === 'forfeit') setNow(T('now.forfeit', { name: name(drawer) }), 'calm');
      else if (t.end === 'nopick' || t.end === 'nodeal') setNow(T('now.nopick', { name: name(drawer) }), 'calm');
      else if (t.end === 'alone') setNow(T('now.aloneTurn'), 'calm');
      else if (t.foul) setNow(T('now.foul', { name: name(drawer) }), 'calm');
      else if (!t.done) setNow(T(t.end === 'all' ? 'now.allGot' : 'now.checking'), t.end === 'all' ? 'good' : 'calm');
      else setNow(mine ? T('now.revealMine', { n: t.hits.length }) : gotIt ? T('now.revealGot') : T('now.reveal'), gotIt || (mine && t.hits.length) ? 'good' : 'calm');
    }
    // the word: the drawer's own word, or its shape with the open letters
    var row = '', word = keeper.word();
    if (b.phase === 'draw' && mine && word && !picking) row = '<span class="word">' + esc(word) + '</span>';
    else if (b.phase === 'draw' && gotIt && keeper.answer()) row = '<span class="word mineok">\u2713 ' + esc(keeper.answer()) + '</span>';      // what I got it with
    else if (b.phase === 'draw' && t.shapes && deck) {
      // the clue: the exact shape, or only how many words, in the language of the person who started
      var lk = Object.keys(t.shapes)[0], clue = t.shapes[lk], open = (t.hints && t.hints[lk]) || [], isOpen = {}, say, i;
      var inLang = lk !== 'x' && lk !== langKey(deck) ? ' (' + esc(langName(lk)) + ')' : '';
      open.forEach(function (h) { isOpen[h[0]] = 1; });
      if (clue.charAt(0) === '~') {
        i = lk === 'zh' && clue === '~1' ? 0 : clue.slice(1) | 0;      // (Chinese has no spaces: a phrase counts as one word)
        row = new Array(i + 1).join('<span class="tile blank wide">_</span>');
        say = i ? T('gg.words', { n: i }) : T('gg.secret');
        if (open.length) say += ' \u00b7 ' + T('gg.begins', { letter: open[0][1].toUpperCase() });
        row += '<span class="count">' + esc(say) + inLang + '</span>';
      } else row = Array.from(GG.shown(clue, open)).map(function (ch, i) {
        if (ch === ' ') return '<span class="gap"></span>';
        if (ch === '-') return '<span class="dash">-</span>';
        return ch === '_' ? '<span class="tile blank">_</span>' : '<span class="tile' + (isOpen[i] ? ' open' : '') + '">' + esc(ch) + '</span>';
      }).join('') + '<span class="count">' + T('gg.letters', { n: Array.from(clue).filter(function (c) { return c === '_'; }).length }) + inLang + '</span>';
    }
    if (b.phase === 'reveal' && t.done && t.ok) row = tiles(t.word >= 0 && deck ? deck.text(t.word, langKey(deck)) : lastPicture().word, 'won');
    if ($('wordRow').__html !== row) { $('wordRow').__html = row; $('wordRow').innerHTML = row; }
    // pad or view
    $('pad').hidden = !drawing; $('view').hidden = drawing; $('tools').hidden = !drawing;
    // (it keeps its place when it goes: the drawing must not move under the pen when somebody gets it)
    $('swapBtn').style.visibility = drawing && keeper.canSwap() ? '' : 'hidden';
    $('stage').classList.toggle('mine', mine);
    var canGuess = dealt && !mine && b.phase === 'draw';
    $('guessForm').hidden = !canGuess || gotIt; $('react').hidden = !keeper.canReact();
    if (canGuess && gotIt && $('react').hidden) $('guessForm').hidden = false;
    $('guessIn').disabled = !!why; $('guessBtn').disabled = !!why;
    $('guessIn').placeholder = gotIt ? T('gg.gotIt') : T('gg.placeholder');
    renderWriting(t);
    // the reveal keeps the drawing exactly where and as large as it was: what stands under it takes the same room as before
    var foot = $('foot'), rev = b.phase === 'reveal';
    // On a narrow screen it has everyone's score too, so it takes the row of names as well.
    var narrow = window.innerWidth < 620, low = !narrow && window.innerHeight <= 480, whole = rev && t.done && t.ok && narrow, teams = b.cfg.mode === 'teams', side = $('side');
    $('result').hidden = !rev; $('bubbles').hidden = rev;     // the result says who got it: it takes the line of guesses too
    side.hidden = whole && !teams; $('chips').hidden = whole;
    var fh = rev && mem.footH && !low ? mem.footH + (whole ? mem.sideH : 0) + 'px' : '', wh = (rev || gotIt) && mem.wordH && !low ? mem.wordH + 'px' : '';
    if (foot.style.height !== fh) foot.style.height = fh;
    if ($('wordRow').style.height !== wh) $('wordRow').style.height = wh;
    if (b.phase === 'draw' && !picking) {
      mem.footH = foot.offsetHeight; if (!gotIt) mem.wordH = $('wordRow').offsetHeight;
      mem.sideH = !narrow || !side.offsetHeight ? 0 : teams ? $('chips').offsetHeight + 6 : Math.round(side.getBoundingClientRect().bottom - $('stage').getBoundingClientRect().bottom);
    }
    if (rev) renderResult(t, whole);
    renderTeams($('teamScore'));
    var resized = fitSquare($('padSlot'), $('padWrap'));
    if (drawing) { if (!pad) makePad(); pad.enabled = true; if (resized || pad.canvas.width < 10) pad.resize(); }
    else {
      if (pad) pad.enabled = false;
      var ink = mine && pad && b.phase !== 'deal' && b.phase !== 'pick' ? { done: pad.getStrokes(), live: null, n: 0 } : inkOf(drawer, t);
      if (resized) inkView.sig = '';
      inkView.set(ink.done, ink.live, ink.n);
    }
    renderCover(t, mine, picking, deck);
    renderFeed(t);
    // the table: points, who got it, who draws
    var hit = {}, soon = {}; t.hits.forEach(function (h) { hit[h.id] = 1; });
    if (!t.done && t.hits.length) { t.hits.forEach(function (h) { soon[h.id] = h.pts; }); soon[drawer] = GG.drawerPts(t.hits.length); }      // won in this turn, counted at its end
    UI.chips($('chips'), b.players.map(function (id) {
      var p = view.players.filter(function (x) { return x.id === id; })[0];
      return { id: id, name: name(id), me: id === me, here: p ? p.here : false, pts: (b.scores[id] | 0) + (soon[id] | 0), mark: hit[id] ? 'good' : id === drawer ? 'holder' : '', team: b.cfg.mode === 'teams' ? b.teams[id] : null };
    }));
    // the drawer keeps the finished picture for the gallery
    if (mine && b.phase === 'reveal' && t.ok && pad && mem.artKey !== t.key) {
      mem.artKey = t.key;
      party.put('art', party.rowId('art', t.no), { g: b.gid, no: t.no, s: GG.packStrokes(pad.getStrokes(), 1400) });
    }
    if (keeper.warn === 'check') once('warn' + t.key, function () { UI.toast(T('warn.check'), 'bad', 6000); });
  }
  // "That's writing!": for those who guess, beside the line of guesses, and while the word is shown.
  function renderWriting(t) {
    var w = keeper.writing(), bt = $('writBtn'), txt = !w ? '' : '\u270D\uFE0E ' + (w.n ? T('gg.writingN', { n: w.n, need: w.need }) : T('gg.writing'));
    bt.hidden = !w || (b.phase === 'draw' && !inkOf(t.drawer, t).n && !w.n);
    if (!w) return;
    if (bt.textContent !== txt) bt.textContent = txt;
    bt.disabled = w.mine; bt.classList.toggle('on', w.mine);
  }
  function onWriting() {
    var w = keeper.writing(); if (!w || w.mine) return;
    function yes() { if (keeper.callWriting()) { play('tap'); render(); } }
    if (w.n + 1 >= w.need) confirm(T('ask.writing', { name: name(b.turn.drawer) }), T('ask.writingText'), T('ask.writingYes'), yes); else yes();      // the voice that decides it is asked twice
  }
  function renderCover(t, mine, picking, deck) {
    var cover = $('cover'), key, html = '', cls = '';
    if (picking) {
      var offers = keeper.offers();
      key = 'pick' + offers.map(function (o) { return o.k; }).join(',') + keeper.canSwap();
      html = '<h2>' + esc(T('pick.title')) + '</h2><div class="cards">' + offers.map(function (o) { return '<button type="button" class="card" data-k="' + o.k + '">' + esc(o.text) + '</button>'; }).join('') + '</div>' +
        (keeper.canSwap() && b.phase === 'pick' ? '<button type="button" class="swap" id="otherBtn">' + esc(T('pick.other')) + '</button>' : '');
    } else if (b.phase === 'deal' || b.phase === 'pick') {
      key = 'wait' + mine;
      html = '<div class="pencil" aria-hidden="true">\u270F\uFE0F</div><h2>' + esc(mine ? T('pick.dealing') : T('now.choosing', { name: name(t.drawer) })) + '</h2>';
    } else if (b.phase === 'reveal' && t.done && !t.ok) {
      cls = 'stop';
      key = 'rev' + t.key + (t.foul || '');
      if (t.foul) html = '<h2 class="foul">' + esc(T('foul.title')) + '</h2><p>' + esc(T(t.foul === 'noreveal' ? 'foul.noreveal' : 'foul.bad', { name: name(t.drawer) })) + '</p>';
      else html = '<h2>' + esc(T('void.title')) + '</h2><p>' + esc(mem.nowText) + '</p>';
    } else key = '';
    if (key === mem.coverKey) return;
    mem.coverKey = key;
    cover.hidden = !key; cover.className = cls; cover.innerHTML = html;
    if (cls === 'stop') play('bad');
  }
  // A word in letters on paper: the shape of the one to guess, or the one that was drawn.
  function tiles(word, cls) {
    var n = Array.from(word || '?').length, size = n > 18 ? ' tiny' : n > 12 ? ' small' : '';
    return String(word || '?').split(/\s+/).map(function (part) {     // a word is never broken over two lines
      return '<span class="wgrp">' + Array.from(part).map(function (ch) { return ch === '-' ? '<span class="dash">-</span>' : '<span class="tile ' + cls + size + '">' + esc(ch) + '</span>'; }).join('') + '</span>';
    }).join('<span class="gap"></span>');
  }
  function lastPicture() { return (b.gallery || [])[b.gallery.length - 1] || {}; }
  function thought(w) { return w ? T('gg.thought', { name: name(w.id), text: w.t }) : ''; }
  // Under the finished drawing: who got it and for how much, and the best wrong guess. Nothing lies on the drawing.
  function renderResult(t, whole) {
    var html = '', w, box = $('result'), plus = {};
    if (t.done && t.ok) {
      t.hits.forEach(function (h) { plus[h.id] = h.pts; }); if (t.hits.length) plus[t.drawer] = t.drawerPts | 0;
      if (whole) html = '<ul class="got all">' + Party.scores.rank(b.scores, b.players).map(function (x) {
        return '<li class="' + (x.id === me ? 'me ' : '') + (x.id === t.drawer ? 'dr' : '') + '"><i>' + x.rank + '</i><span>' + (x.id === t.drawer ? '\u270E ' : '') + esc(name(x.id)) + '</span>' + (plus[x.id] ? '<em>+' + plus[x.id] + '</em>' : '') + '<b>' + x.pts + '</b></li>';
      }).join('') + '</ul>' + (t.hits.length || t.wrote ? '' : '<p>' + esc(T('gg.nobody')) + '</p>');
      else if (!t.wrote) html = t.hits.length ? '<ul class="got">' + t.hits.map(function (h) { return '<li><span>' + esc(name(h.id)) + '</span><b>+' + h.pts + '</b></li>'; }).join('') + '<li class="dr"><span>\u270E ' + esc(name(t.drawer)) + '</span><b>+' + (t.drawerPts | 0) + '</b></li></ul>'
        : '<p>' + esc(T('gg.nobody')) + '</p>';
      w = thought(t.wrong);
      if (w) html += '<p class="thought">' + esc(w) + '</p>';
      w = keeper.refused(t);
      if (w.length) html += '<p class="foul">' + esc(T('gg.protest', { names: w.map(name).join(', ') })) + '</p>';
      if (t.struck.length) html += '<p class="foul">' + t.struck.filter(function (id, i) { return t.struck.indexOf(id) === i; }).map(function (id) { return esc(T('gg.out', { name: name(id) })); }).join('<br>') + '</p>';
      once('rev' + t.key, function () { play('reveal'); });
    }
    if (box.__html !== html) { box.__html = html; box.innerHTML = html; }
    // too many for the room there is: the leader and I come first
    box.classList.toggle('tight', !!whole && (box.classList.contains('tight') || box.scrollHeight > box.clientHeight + 2));
    if (whole) box.scrollTop = 0;
  }
  // Reactions float up beside the drawing on every screen, also in the strip.
  function floats() {
    keeper.reactions().forEach(function (x) {
      var small = UI.isStrip(), q = small ? { left: 0, width: window.innerWidth, bottom: window.innerHeight, height: window.innerHeight } : $('padWrap').getBoundingClientRect();
      var el = UI.el('span', '', GG.PICTURES[x.e]), side = mem.side = !mem.side;
      el.style.left = Math.round(q.left + (small ? 92 + Math.random() * 20 : side ? 6 + Math.random() * 18 : q.width - 46 - Math.random() * 18)) + 'px';
      el.style.top = Math.round(q.bottom - 52) + 'px'; el.style.setProperty('--up', -Math.round(Math.min(q.height * 0.6, 260)) + 'px');
      $('floats').appendChild(el); play('pop');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 2200);
    });
  }
  // Two teams: their scores, all through the game. A team's score is the average of its players.
  function renderTeams(box) {
    var on = b.cfg.mode === 'teams', html = '';
    if (on) html = GG.standing(b).teams.slice().sort(function (x, y) { return x.team - y.team; }).map(function (r) {
      return '<span class="ts team' + r.team + '"><b>' + esc(T('team.' + r.team)) + '</b> <i>' + r.pts + '</i></span>';
    }).join('') + '<small>' + esc(T('team.how')) + '</small>';
    box.hidden = !on;
    if (box.__html !== html) { box.__html = html; box.innerHTML = html; }
  }

  // ---- every drawing once more ----
  function slideNow() { var sl = b && b.slide; return sl ? (b.gallery || []).filter(function (g) { return g.no === sl.list[sl.at]; })[0] : null; }
  function pictureWord(g) { var deck = deckOf(); return g.word || (deck && g.i >= 0 ? deck.text(g.i, langKey(deck)) : ''); }
  function renderSlides() {
    var g = slideNow(), html; if (!g) return;
    $('barTitle').textContent = T('slides.title', { n: b.slide.at + 1, of: b.slide.list.length }); $('barSub').textContent = '';
    var own = g.drawer === me, mine = (b.favs || {})[me], voter = keeper.stillIn();
    setNow(own ? T('slides.own') : voter ? T('slides.now') : T('party.youWatch'), own || !voter ? 'calm' : '');
    html = tiles(pictureWord(g), 'won');
    if ($('slideWord').__html !== html) { $('slideWord').__html = html; $('slideWord').innerHTML = html; mem.slideKey = ''; play('pop'); }
    html = '<b>\u270E ' + esc(name(g.drawer)) + '</b> \u00b7 ' + esc(T('over.guessed', { n: g.hits.length })) + (g.wrong ? '<br><span class="thought">' + esc(thought(g.wrong)) + '</span>' : '');
    if ($('slideBy').__html !== html) { $('slideBy').__html = html; $('slideBy').innerHTML = html; }
    var fav = $('favBtn'), label = mine === g.no ? '\u2665 ' + T('slides.chosen') : '\u2661 ' + T('slides.choose');
    fav.disabled = own || !voter; fav.setAttribute('data-no', g.no); fav.setAttribute('aria-pressed', mine === g.no ? 'true' : 'false');
    fav.classList.toggle('chosen', mine === g.no); if (fav.textContent !== label) fav.textContent = label;
    html = b.slide.list.map(function (no, i) { return '<i class="' + (i === b.slide.at ? 'on' : i < b.slide.at ? 'was' : '') + (no === mine ? ' fav' : '') + '"></i>'; }).join('');
    if ($('slideDots').__html !== html) { $('slideDots').__html = html; $('slideDots').innerHTML = html; }
    if (fitSquare($('slideSlot'), $('slidePaper'))) mem.slideKey = '';
    runSlide();
  }
  // The drawing grows again in 2.5 s. How far it is follows the shared clock, so every screen is at the same place.
  var still = null; try { still = window.matchMedia('(prefers-reduced-motion: reduce)'); } catch (e) {}
  function runSlide() {
    if (!mem.slideRaf) mem.slideRaf = requestAnimationFrame(function () {
      mem.slideRaf = 0;
      if (!b || b.phase !== 'slides' || mem.screen !== 'slides') return;
      var g = slideNow(), s = g && picture(g), f = still && still.matches ? 1 : Math.min(1, (view.clockMs - party.msLeft()) / 2500), key = g && s ? g.no + ':' + Math.round(f * 200) + ':' + s.length : '';
      if (key !== mem.slideKey) { mem.slideKey = key; window.paintCanvas($('slideInk'), s ? window.strokePart(s, f) : []); }
      if (f < 1 || !s) runSlide();
    });
  }
  // The strokes of a finished drawing, or null while they have not arrived.
  function picture(g) {
    if (g.drawer === me && pad && g === lastPicture() && mem.artKey === b.gid + '.' + g.no) return pad.getStrokes();
    return artOf(g.drawer, g.no, b.gid);
  }
  // One line under the drawing: the latest guess of the others on the left, my own on the right.
  function bubble(who, text, cls) {
    var box = $('bubbles'), side = / ?\bme\b/.test(cls || '') ? 'me' : 'they', el = UI.el('div', 'bubble ' + side + (cls ? ' ' + cls : ''));
    if (who) el.appendChild(UI.el('b', '', who));
    el.appendChild(document.createTextNode(text));
    Array.prototype.forEach.call(box.querySelectorAll('.' + side), function (x) { box.removeChild(x); });
    if (side === 'me') box.appendChild(el); else box.insertBefore(el, box.firstChild);
    setTimeout(function () { el.classList.add('out'); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 520); }, 5200);
    return el;
  }
  function feedLine(html, cls) {
    var li = UI.el('li', cls || ''); li.innerHTML = html;
    $('feed').appendChild(li); $('feed').scrollTop = 1e6;
  }
  function renderFeed(t) {
    for (; mem.feedN < t.feed.length; mem.feedN++) {
      var f = t.feed[mem.feedN];
      if (f.k === 'no') {
        if (f.id !== me) { bubble(name(f.id), f.t, ''); play('pop'); }
        feedLine('<b>' + esc(name(f.id)) + '</b>' + esc(f.t));
      } else if (f.k === 'hit') {
        var txt = f.id === me ? T('gg.youGot', { n: f.pts }) : T('gg.someoneGot', { name: name(f.id), n: f.pts });
        bubble('', txt, 'hit' + (f.id === me ? ' me' : ''));
        feedLine(esc(txt), 'hit');
        if (f.id === me) once('hit' + t.key, function () { play('good'); }); else play('pop');
      } else if (f.k === 'writ') {
        if (f.id !== me) { bubble('', T('gg.writ', { name: name(f.id) }), 'writ'); play('pop'); }
        feedLine(esc(T('gg.writ', { name: name(f.id) })), 'sys');
      } else if (f.k === 'out') feedLine(esc(T('gg.out', { name: name(f.id) })), 'sys');
      else if (f.k === 'protest') feedLine(esc(T('gg.protest', { names: name(f.id) })), 'sys');
    }
    // my own guesses answer faster than the board: show "close" and "got it" as soon as the drawer says so
    keeper.guesses.forEach(function (g) {
      if (!g.el || g.shown === g.r) return;
      g.shown = g.r;
      if (g.r === 'many') { g.el.className = 'bubble me close'; g.el.textContent = T('gg.many'); play('close'); }
      else if (g.r === 'again') { g.el.className = 'bubble me close'; g.el.textContent = T('gg.again'); play('close'); }
      else if (g.r === 'close') { g.el.className = 'bubble me close'; g.el.textContent = T('gg.close', { text: g.text }); play('close'); }
      else if (g.r === 'hit') { g.el.className = 'bubble me hit'; once('hit' + t.key, function () { play('good'); }); }
    });
  }
  function onGuess(e) {
    e.preventDefault();
    var v = $('guessIn').value;
    if (!keeper.guess(v)) return;
    var g = keeper.guesses[keeper.guesses.length - 1];
    g.el = bubble('', g.text, 'me');
    if (keeper.waiting() > 2) UI.toast(T('gg.slow', { n: keeper.waiting() }));
    $('guessIn').value = ''; $('guessIn').focus();
    play('tap');
  }
  function makePad() {
    pad = new window.DrawPad($('pad'));
    pad.onChange = function () { pumpInk(); };
    resetTools($('tools'), pad);
  }

  // ---- the final score ----
  function renderOver() {
    var st = GG.standing(b), teams = st.teams, key = 'over' + b.gid + view.players.length + (b.gallery || []).length;
    $('barTitle').textContent = T('over.title'); $('barSub').textContent = '';
    ring.set(0, 0);
    setNow(b.note === 'few' ? T('over.few') : b.note === 'ended' ? T('over.ended') : T('now.over'), 'calm');
    var here = view.players.filter(function (p) { return p.here; }).length;
    $('againBtn').disabled = !view.seated || here < (b.cfg.mode === 'teams' ? 4 : 2);
    if (paintSeat) paintSeat();
    if (!view.seated) setNow(T('party.youWatch'), 'calm');
    if (mem.overKey === key) { paintGallery(); return; }
    mem.overKey = key;
    var top = st.players.filter(function (r) { return r.rank === 1; }), win;
    if (teams) win = teams[0].pts === teams[1].pts ? T('over.tie') : T('over.teamWins', { team: T('team.' + teams[0].team) });
    else win = !top.length ? '' : top.length > 1 ? T('over.tieNames', { names: top.map(function (r) { return name(r.id); }).join(' & ') }) : top[0].id === me ? T('over.youWin') : T('over.wins', { name: name(top[0].id) });
    var pics = (b.gallery || []).filter(function (g) { return !g.blank; }), crown = GG.crown(b);
    $('winner').innerHTML = '<div class="cup" aria-hidden="true">\uD83C\uDFC6</div><h2>' + esc(win) + '</h2><p>' + esc(T('over.drawings', { n: pics.length })) + '</p>';
    $('crown').hidden = !crown;
    $('crown').innerHTML = crown ? '<h3>' + (crown.votes ? '\uD83D\uDC51 ' + esc(T('over.crown')) : esc(T('over.mostGot'))) + '</h3>' + card(crown.g, crown.votes) : '';
    $('standings').innerHTML = (teams ? teams.map(function (r) {
      return '<li class="teamrow"><span class="rk">' + r.rank + '</span><span class="nm">' + esc(T('team.' + r.team)) + '</span><span class="pt">' + r.pts + '</span></li>';
    }).join('') + '<li class="how">' + esc(T('team.how')) + '</li>' : '') + st.players.map(function (r) {
      return '<li class="' + (r.id === me ? 'me' : '') + '"><span class="rk">' + r.rank + '</span><span class="nm">' + esc(name(r.id)) + '</span><span class="pt">' + r.pts + '</span></li>';
    }).join('');
    $('standings').classList.toggle('many', st.players.length > 4);
    $('gallery').innerHTML = pics.filter(function (g) { return !crown || g !== crown.g; }).map(function (g) { return card(g, 0); }).join('');
    mem.galleryDone = {};
    paintGallery();
    if (mem.overGid !== b.gid && !b.note) { mem.overGid = b.gid; play('win'); Party.confetti({ colors: COLORS.slice(1, 7) }); }
  }
  function card(g, votes) {
    return '<figure class="polaroid" data-no="' + g.no + '"><canvas width="300" height="300"></canvas><b>' + esc(pictureWord(g)) + '</b><small>\u270E ' + esc(name(g.drawer)) + ' \u00b7 ' + esc(votes ? T('over.votes', { n: votes }) : T('over.guessed', { n: g.hits.length })) + '</small>' +
      (g.wrong ? '<small class="thought">' + esc(thought(g.wrong)) + '</small>' : '') + '</figure>';
  }
  // A drawing that has not arrived has no card yet: never an empty one.
  function paintGallery() {
    Array.prototype.forEach.call($('over').querySelectorAll('.polaroid'), function (fig) {
      var no = +fig.getAttribute('data-no'), g = (b.gallery || []).filter(function (x) { return x.no === no; })[0], s;
      if (!g || mem.galleryDone[no]) return;
      s = picture(g); fig.hidden = !s;
      if (!s) return;
      mem.galleryDone[no] = 1;
      window.paintCanvas(fig.querySelector('canvas'), s);
    });
    if (!$('crown').hidden || $('crown').querySelector('.polaroid')) { var c = $('crown').querySelector('.polaroid'); $('crown').hidden = !c || c.hidden; }
  }
  // Something that ends it for everybody is asked twice.
  function confirm(title, text, yes, fn) {
    UI.sheet({ title: title, body: UI.el('p', '', text), actions: [{ label: T('ask.no') }, { label: yes, primary: true, id: 'yesBtn', onTap: fn }] });
  }

  // ---- a list of our own words ----
  function syncDeck() {
    var d = b.cfg.deck, now = Date.now(); if (!d) return;
    var rows = party.list('deck', 'deck:'), have = false, i, r;
    for (i = 0; i < rows.length; i++) {
      r = rows[i].data;
      if (!r || r.hash !== d.hash || !Array.isArray(r.words)) continue;
      if (!DP.decks[d.hash] && r.words.length <= GG.LIST_MAX && GG.listHash(r.words) === d.hash) DP.decks[d.hash] = r.words.map(String);
      have = true;
    }
    // whoever holds the list keeps it on the table, so it outlives the person who brought it
    if (have) { mem.deckAt = 0; return; }
    if (!DP.decks[d.hash]) return;
    if (!mem.deckAt) mem.deckAt = now + (d.by === me ? 0 : 1500 + 700 * Math.max(0, view.players.map(function (p) { return p.id; }).indexOf(me)));
    if (now >= mem.deckAt) { mem.deckAt = now + 5000; party.put('deck', party.rowId('deck'), { hash: d.hash, name: d.name, words: DP.decks[d.hash] }); }
  }
  function openLists() {
    var box = UI.el('div', 'listsheet');
    box.innerHTML = '<p>' + esc(T('list.how')) + '</p><div class="saved" id="savedLists"></div>' +
      '<input id="listName" type="text" maxlength="30" autocomplete="off" placeholder="' + esc(T('list.name')) + '">' +
      '<textarea id="listText" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="' + esc(T('list.placeholder')) + '"></textarea><p id="listInfo"></p>';
    var parsed = null;
    var sheet = UI.sheet({
      title: T('list.title'), body: box, wide: true,
      actions: [{ label: T('list.builtin'), onTap: function () { send({ t: 'cfg', k: 'level', v: 0 }); } },
        { label: T('list.use'), primary: true, id: 'listUse', onTap: function () {
          if (!parsed || !parsed.ok) { check(); return false; }
          var nm = box.querySelector('#listName').value.replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '').slice(0, 30) || T('level.own');
          var hash = GG.listHash(parsed.words);
          DP.decks[hash] = parsed.words;
          lists = lists.filter(function (l) { return l.name !== nm; }); lists.unshift({ name: nm, words: parsed.words }); lists = lists.slice(0, 12);
          saveLists();
          party.put('deck', party.rowId('deck'), { hash: hash, name: nm, words: parsed.words });
          send({ t: 'cfg', k: 'deck', v: { hash: hash, n: parsed.words.length, name: nm } });
        } }]
    });
    function check() {
      parsed = GG.parseList(box.querySelector('#listText').value);
      var info = box.querySelector('#listInfo'), parts = [];
      parts.push(parsed.ok ? T('list.count', { n: parsed.words.length }) : T('list.few', { n: parsed.words.length, min: GG.LIST_MIN }));
      if (parsed.dups.length) parts.push(T('list.dups', { n: parsed.dups.length, words: parsed.dups.slice(0, 6).join(', ') }));
      if (parsed.bad.length) parts.push(T('list.bad', { n: parsed.bad.length, words: parsed.bad.slice(0, 4).join(', ') }));
      info.textContent = parts.join(' '); info.className = parsed.ok && !parsed.dups.length && !parsed.bad.length ? 'fine' : parsed.ok ? '' : 'warn';
    }
    box.querySelector('#listText').addEventListener('input', check);
    var saved = box.querySelector('#savedLists');
    lists.forEach(function (l) {
      var bt = UI.el('button', '', l.name + ' (' + l.words.length + ')'); bt.type = 'button';
      bt.onclick = function () { box.querySelector('#listName').value = l.name; box.querySelector('#listText').value = l.words.join('\n'); check(); };
      saved.appendChild(bt);
    });
    void sheet;
  }
  function saveLists() { if (saveDb) saveDb.put({ id: 'lists', lists: lists }).catch(function () {}); }

  // ---------------------------------------------------------------- Telephone ----
  function linkWord(L) { return L && L.wi != null && L.wi >= 0 && DP.PACK[L.wi] ? (DP.PACK[L.wi][(DP.LANGS || []).indexOf(wordLang())] || DP.PACK[L.wi][0]) : (L && L.word) || ''; }
  function linkArt(L, gid) {
    if (!L) return [];
    if (L.strokes) return L.strokes;
    var seq = L.ref ? String(L.ref).split('.')[1] : null, row = seq ? party.get('art', 'tel:' + L.by + ':' + seq) : null;
    return row && L.ref === row.g + '.' + seq ? GG.unpackStrokes(row.s) : null;
    void gid;
  }
  function telShow(o) {
    ['telFrom', 'telPrompt', 'telWrap', 'telPad', 'telArt', 'telTools', 'telForm', 'telDraw', 'telWait', 'telResults'].forEach(function (id) { $(id).hidden = !o[id]; });
    $('telSlot').hidden = !o.telWrap;
    $('app').classList.toggle('plain', !o.telWrap);
  }
  function renderTel() {
    var c = b.chain;
    $('barSub').textContent = '';
    if (b.phase === 'results') { ring.set(0, 0); renderTelResults(c, false); return; }
    var inRound = c.order.indexOf(me) >= 0, prompt = inRound ? DP.promptFor(c, me) : null, sent = !!b.sub[me] || mem.tel === 'sent' + b.gid + '.' + c.seq;
    $('barTitle').textContent = T('chain.turn', { i: c.turn + 1, k: c.turns });
    var key = [b.gid, c.seq, sent ? 1 : 0, inRound ? 1 : 0].join('|');
    if (prompt && !sent) {
      // somebody before me sent nothing: I go on from what there was before that
      var last = prompt.last, gap = '', chainNow = c.chains[prompt.chain].links, li = chainNow.length - 1;
      if (last && last.skip) { while (li > 0 && chainNow[li].skip) li--; gap = name(last.by); last = chainNow[li].skip ? null : chainNow[li]; }
      if (prompt.kind === 'word') setNow(T(last && last.type === 'draw' ? 'chain.whatIsThis' : last ? 'chain.sayAgain' : 'chain.whatToDraw'), 'mine'); else setNow(T(last && last.type === 'draw' ? 'chain.drawAgain' : 'chain.pleaseDraw'), 'mine');
      if (telState.key === key) { if (fitSquare($('telSlot'), $('telWrap')) && telPad && !$('telPad').hidden) telPad.resize(); return; }
      // (a screen that turned, or a keyboard that went, draws this step again: what was drawn or typed stays)
      var begins = telState.step0 !== key; telState.step0 = key;
      telState.key = key;
      var from = gap && last ? T(last.type === 'draw' ? 'chain.leftArt' : 'chain.left', { name: gap }) : last && last.by ? (last.type === 'draw' ? T('chain.drewThis', { name: name(last.by) }) : T('chain.wroteThat', { name: name(last.by) })) : '';
      $('telFrom').textContent = from;
      if (prompt.kind === 'word') {
        var art = last && last.type === 'draw';
        telShow({ telFrom: !!from, telPrompt: !!last && !art, telWrap: art, telArt: art, telForm: true });
        if (last && !art) $('telPrompt').textContent = linkWord(last);
        if (begins) $('telIn').value = '';
        if (art) setTimeout(function () { fitSquare($('telSlot'), $('telWrap')); window.paintCanvas($('telArt'), linkArt(last) || []); }, 30);
      } else {
        telShow({ telFrom: !!from, telPrompt: true, telWrap: true, telPad: true, telTools: true, telDraw: true });
        var seen = last && last.type === 'draw';      // a guess is missing: the drawing before it goes on, small, above the pad
        $('telPrompt').textContent = seen ? '' : last ? linkWord(last) : T('chain.anything');
        if (seen) { var small = UI.el('canvas'); small.width = small.height = 300; small.id = 'telSmall'; $('telPrompt').appendChild(small); window.paintCanvas(small, linkArt(last) || []); }
        if (!telPad) telPad = new window.DrawPad($('telPad'));
        if (begins) { telPad.fresh(); resetTools($('telTools'), telPad); }
        telPad.enabled = true;
        setTimeout(function () { fitSquare($('telSlot'), $('telWrap')); telPad.resize(); }, 30);
      }
      return;
    }
    telState.key = key;
    var waitIds = DP.actors(c).filter(function (id) { return !b.sub[id] && !(id === me && sent); });
    setNow(inRound ? T('chain.waiting') : T('party.nextRound'), 'calm');
    // while the others work, my own work stays in front of me
    var word = '', art = null, seq = c.seq;
    if (prompt) {
      if (prompt.kind === 'draw') { art = linkArt({ type: 'draw', by: me, ref: b.gid + '.' + seq }); if ((!art || !art.length) && telPad && mem.tel === 'sent' + b.gid + '.' + seq) art = telPad.getStrokes(); word = prompt.last && !prompt.last.skip ? linkWord(prompt.last) : ''; }
      else { word = (b.sub[me] && b.sub[me].word) || mem.telWord || ''; art = prompt.last && prompt.last.type === 'draw' && !prompt.last.skip ? linkArt(prompt.last) : null; }
      if (art && !art.length) art = null;
    }
    telShow({ telFrom: !!(word || art), telPrompt: !!word, telWrap: !!art, telArt: !!art, telWait: true });
    $('telFrom').textContent = prompt && prompt.kind === 'draw' ? T('chain.yourDrawing') : T('chain.youWrote');
    $('telPrompt').textContent = word;
    if (art) { if (fitSquare($('telSlot'), $('telWrap')) || telState.painted !== key + art.length) { telState.painted = key + art.length; window.paintCanvas($('telArt'), art); } }
    $('telWait').textContent = waitIds.length ? T('chain.stillWaiting', { names: waitIds.map(name).join(', ') }) : T('chain.allIn');
  }
  function telSubmit(auto) {
    if (!b || b.cfg.game !== 'chain' || b.phase !== 'play') return;
    var c = b.chain, prompt = DP.promptFor(c, me); if (!prompt || b.sub[me]) return;
    if (prompt.kind === 'word') {
      var w = $('telIn').value.replace(/^\s+|\s+$/g, '').slice(0, 80);
      if (!w) { if (!auto) UI.toast(T('chain.writeFirst')); return; }
      send({ t: 'tw', seq: c.seq, word: w }); mem.telWord = w;
    } else {
      if (!telPad || telPad.blank()) { if (!auto) UI.toast(T('chain.drawFirst')); return; }
      party.put('art', party.rowId('tel', c.seq), { g: b.gid, s: GG.packStrokes(telPad.getStrokes(), 1400) });
      send({ t: 'td', seq: c.seq });
    }
    mem.tel = 'sent' + b.gid + '.' + c.seq; play('tap');
    render();
  }
  function renderTelResults(c, old) {
    $('barTitle').textContent = old ? T('archive.one') : T('chain.results');
    setNow(old ? '' : T('chain.resultsNow'), 'calm');
    if (!old) rememberRound(c);
    // a round just played is told on every screen at once (board.show); an old one from the file is this person's own
    var at = old ? { c: telState.chain, s: telState.step, m: 99 } : b.show || { c: 0, s: 0, m: 0 };
    var chains = c.chains || [], idx = Math.min(at.c, Math.max(0, chains.length - 1)), chain = chains[idx];
    var links = (chain && chain.links) || [], shown = Math.max(0, Math.min(at.s, links.length)), here = view ? view.players.filter(function (p) { return p.here; }).length : 0;
    var key = ['res', old ? 'o' : b.gid, idx, shown, here].join('|');
    telShow({ telResults: true });
    var allIn = shown >= links.length, nxt = $('revealNext');
    nxt.hidden = allIn && idx >= chains.length - 1;
    var told = old || GG.allShown(b), stepKey = idx + '.' + shown;
    if (mem.stepKey !== stepKey) { mem.stepKey = stepKey; mem.stepAt = Date.now(); if (!old) setTimeout(render, 720); }      // everybody may tap: one step a second
    nxt.textContent = !allIn ? (shown === 0 ? T('chain.showFirst') : links[shown].type === 'draw' ? T('chain.showDrawing') : T('chain.showGuess')) : T('chain.nextChain');
    $('telAgain').className = nxt.hidden ? 'big' : 'ghost';     // one main button at a time
    $('telAgain').hidden = $('telLobby').hidden = old || !told;      // only when every chain has been told: before that the menu has it
    $('archiveBack').hidden = !old;
    nxt.disabled = !old && (!view.seated || Date.now() - mem.stepAt < 700);
    $('telAgain').disabled = here < DP.MIN || !view.seated;
    if (telState.key === key) return;
    telState.key = key;
    function who(id) { return (c.names && c.names[id]) || name(id); }
    $('chainNav').innerHTML = chains.map(function (ch, i) {
      return '<button type="button" class="' + (i === idx ? 'on' : '') + '" data-i="' + i + '"' + (i > at.m || (!old && !view.seated) ? ' disabled' : '') + '>' + esc((i + 1) + '. ' + who(ch.owner)) + '</button>';
    }).join('');
    var box = $('chainView'); box.innerHTML = '';
    var pair = null, arts = [];      // a drawing and the guess it got belong together
    links.slice(0, shown).forEach(function (L, i) {
      if (!pair || L.type === 'draw') { pair = UI.el('div', 'pair'); box.appendChild(pair); }
      var step = UI.el('div', 'step'), h = L.seed ? T('chain.firstWord') : L.skip ? T('chain.skipped', { name: who(L.by) }) : L.type === 'draw' ? T('chain.drew', { name: who(L.by) }) : i === 0 ? T('chain.wanted', { name: who(L.by) }) : T('chain.thought', { name: who(L.by) });
      step.appendChild(UI.el('h4', '', h));
      if (L.skip) { /* a line, no content */ }
      else if (L.type === 'word') step.appendChild(UI.el('p', 'word', linkWord(L)));
      else { var cv = UI.el('canvas'); cv.width = 300; cv.height = 300; step.className = 'step pic'; step.appendChild(cv); arts.push([cv, L]); }
      pair.appendChild(step);
    });
    if (allIn && links.length) box.appendChild(UI.el('div', 'step end', T('chain.fromTo', { a: linkWord(links[0]) || '?', b: DP.lastWord(chain) || '?' })));
    fitChain(box, arts.map(function (x) { return x[0]; }));
    arts.forEach(function (x) { window.paintCanvas(x[0], linkArt(x[1]) || []); });
    box.scrollTop = 1e6;
  }
  // As large as fits: the last drawing with its heading, the guess it got and the closing line are seen together.
  function fitChain(box, arts) {
    if (!arts.length) return;
    var pair = arts[arts.length - 1].parentNode.parentNode, beside = getComputedStyle(pair).flexDirection === 'row', H = box.clientHeight, i, over;
    var size = Math.min(300, Math.max(90, H - (beside ? 92 : 164)));
    for (i = 0; i < 4; i++) {
      arts.forEach(function (c) { c.style.width = size + 'px'; });
      over = box.lastChild.offsetTop + box.lastChild.offsetHeight - pair.offsetTop - H;      // (offsets: the steps are still growing in)
      if (over <= 0 || size <= 60) return;
      size = Math.max(60, size - over);
    }
  }
  // Finished rounds live in the file: the drawings are copied in, so they stay when the table is gone.
  function rememberRound(c) {
    var at = b.gid + ':' + (c.at || 0) + ':' + c.order.join(',');
    if (archive.some(function (r) { return r.key === at; }) || mem.remembered === at) return;
    var chains = Party.util.clone(c.chains), missing = false;
    chains.forEach(function (ch) { ch.links.forEach(function (L) { if (L.type === 'draw' && !L.skip && L.ref) { var s = linkArt(L); if (s) { L.strokes = s; delete L.ref; } else missing = true; } }); });
    if (missing) return;   // a drawing has not arrived yet: try again on the next change
    mem.remembered = at;
    archive.unshift({ key: at, at: Date.now(), names: c.names || {}, chains: chains, order: c.order });
    archive = archive.slice(0, 8);
    if (saveDb) saveDb.put({ id: 'archive', rounds: archive }).catch(function () {});
  }
  function openArchive() {
    var ul = UI.el('ul', 'plist');
    archive.forEach(function (r, i) {
      var bits = (r.chains || []).slice(0, 2).map(function (c) { return (linkWord(c.links && c.links[0]) || '?') + ' \u2192 ' + (DP.lastWord(c) || '?'); });
      var when = ''; try { when = r.at ? new Date(r.at).toLocaleString(Party.lang()) : ''; } catch (e) {}
      var li = UI.el('li'), bt = UI.el('button'); bt.type = 'button';
      bt.appendChild(document.createTextNode(bits.join(', ') + ((r.chains || []).length > 2 ? ' \u2026' : '')));
      bt.appendChild(UI.el('small', '', when));
      bt.onclick = function () { UI.closeSheet(); telState = { chain: 0, step: 0, key: '', archive: { chains: r.chains, names: r.names, order: r.order || [] } }; mem.screen = ''; render(); };
      li.appendChild(bt); ul.appendChild(li); void i;
    });
    UI.sheet({ title: T('archive.title'), body: ul });
  }

  // ---------------------------------------------------------------- the loop and the wiring ----
  function loop() {
    if (!party || !party.ok) return;
    view = party.view(); b = view.board;
    if (keeper && b) { var before = keeper.picking(); keeper.step(); if (keeper.picking() !== before) render(); }
    var on = clockOn(), left = party.msLeft();
    ring.set(on ? left : 0, on ? clockTotal() : 0);
    if (keeper && b && b.phase === 'draw') floats();
    if (on && b.phase === 'draw' && left <= 5200 && left > 0) { var s = Math.ceil(left / 1000); if (s !== mem.lastTick) { mem.lastTick = s; play('tick'); } }
    pumpInk();
    // the pad is a square that fills its slot; the slot changes with the phase, the keyboard and the window
    if (mem.screen === 'play' && fitSquare($('padSlot'), $('padWrap'))) { if (pad && !$('pad').hidden) pad.resize(); inkView.sig = ''; }
    if (mem.screen === 'tel' && !$('telWrap').hidden && fitSquare($('telSlot'), $('telWrap')) && telPad && !$('telPad').hidden) telPad.resize();
    if (b && b.turn && b.phase === 'draw' && !keeper.isDrawer() && mem.screen === 'play') { var ink = inkOf(b.turn.drawer, b.turn); inkView.set(ink.done, ink.live, ink.n); }
    if (b && b.turn && mem.screen === 'play') { renderFeed(b.turn); renderWriting(b.turn); }
    if (b && b.phase === 'over' && mem.screen === 'over') paintGallery();
    // Telephone: out of time, send what is there
    if (b && b.cfg.game === 'chain' && b.phase === 'play' && left > 0 && left + (b.cut | 0) <= 2700) {
      var k = b.gid + '.' + b.chain.seq;
      if (telState.auto !== k) { telState.auto = k; telSubmit(true); }
    }
    strip();
    if (b && b.phase === 'slides' && mem.screen === 'slides') { if (fitSquare($('slideSlot'), $('slidePaper'))) mem.slideKey = ''; runSlide(); }
  }
  function leaveChains(ev) { if (GG.allShown(b)) send(ev); else confirm(T('ask.unseen'), T('ask.unseenText'), T('ask.unseenYes'), function () { ev.sure = 1; send(ev); }); }
  function menu() {
    var box = UI.el('div', 'menu');
    box.appendChild(UI.el('p', '', T('menu.sk', { name: view.scorekeeper === me ? T('menu.you') : name(view.scorekeeper) })));
    var end = UI.el('button', 'pk-btn', T('menu.end')); end.type = 'button'; end.id = 'endBtn';
    end.onclick = function () { confirm(T('ask.end'), T('ask.endText'), T('menu.end'), function () { send({ t: 'end' }); }); };
    if (b && b.phase === 'results') { end.textContent = T('over.lobby'); end.onclick = function () { UI.closeSheet(); leaveChains({ t: 'lobby' }); }; }
    if (b && (b.players || []).indexOf(me) >= 0 && view.seated) box.appendChild(end);
    var seat = UI.el('button', 'pk-btn'); seat.id = 'menuSeat';
    UI.seatButton(seat, party, function () { UI.closeSheet(); });
    box.appendChild(seat);
    UI.sheet({ title: T('menu.label'), body: box });
  }
  // A tap on a tool within a third of a second after a quick line: the browser takes the line for a swipe and makes no click
  // of the tap. The finger did go down and up on the button, so it counts, once.
  function quickTaps() {
    var down = null, last = null;
    function tool(e) { return e.target.closest ? e.target.closest('#tools button, #telTools button, #telDraw') : null; }
    function count(d) { if (d && !d.done && d.b.isConnected && !d.b.disabled) { d.done = Date.now(); d.b.click(); } }
    // (the next line may start before the wait is over: the tap comes first)
    document.addEventListener('pointerdown', function (e) { count(last); down = e.pointerType === 'touch' && e.isPrimary ? { b: tool(e) } : null; }, true);
    document.addEventListener('pointerup', function (e) {
      var d = down; down = null;
      if (!d || !d.b || tool({ target: document.elementFromPoint(e.clientX, e.clientY) || {} }) !== d.b) return;
      last = d;
      setTimeout(function () { count(d); }, 90);
    }, true);
    document.addEventListener('click', function (e) {
      if (!last || !e.isTrusted || tool(e) !== last.b) return;
      if (last.done && Date.now() - last.done < 500) { e.preventDefault(); e.stopImmediatePropagation(); } else last.done = 1;
    }, true);
  }
  function wire() {
    quickTaps();
    ring = UI.ring($('ring'));
    inkView = new window.InkView($('view'));
    var swap = UI.el('button', 'tool', T('pick.other')); swap.type = 'button'; swap.id = 'swapBtn';
    swap.onclick = function () { if (keeper.swap()) { play('tap'); render(); } };
    buildTools($('tools'), function () { return pad; }, swap);
    buildTools($('telTools'), function () { return telPad; });
    GG.PICTURES.forEach(function (c, i) { var bt = UI.el('button', '', c); bt.type = 'button'; bt.setAttribute('data-i18n-label', 'react.' + i); bt.setAttribute('aria-label', T('react.' + i)); bt.onclick = function () { keeper.react(i); floats(); }; $('react').appendChild(bt); });
    UI.muteButton($('muteBtn'), function (m) { prefs.muted = m; if (saveDb) saveDb.put(prefs).catch(function () {}); });
    ['gameOpt', 'modeSeg', 'lapsSeg', 'levelSeg', 'timeSeg'].forEach(function (id) { $(id).addEventListener('click', onOpt); });
    $('listBtn').onclick = openLists;
    var seatA = UI.seatButton($('seatBtn'), party), seatB = UI.seatButton($('overSeat'), party);
    paintSeat = function () { seatA(); seatB(); };
    $('teamCols').addEventListener('click', function (e) { var t = e.target.closest('.join'); if (t) { play('tap'); send({ t: 'team', team: +t.getAttribute('data-team') }); } });
    $('startBtn').onclick = function () { play('start'); send({ t: 'start', lang: wordLang() }); };
    $('againBtn').onclick = function () { play('start'); send({ t: 'start', lang: wordLang() }); };
    $('lobbyBtn').onclick = function () { send({ t: 'lobby' }); };
    $('telLobby').onclick = function () { leaveChains({ t: 'lobby' }); };
    $('telAgain').onclick = function () { leaveChains({ t: 'start' }); };
    $('favBtn').onclick = function () { var no = +$('favBtn').getAttribute('data-no'); if (b && b.phase === 'slides') { play('good'); keeper.fav(no); } };
    $('archiveBtn').onclick = openArchive;
    $('archiveBack').onclick = function () { telState = { chain: 0, step: 0, key: '', archive: null, auto: '' }; mem.screen = ''; render(); };
    $('menuBtn').onclick = menu;
    $('writBtn').onclick = onWriting;
    $('telIn').addEventListener('input', function () { if ($('telIn').value.length >= 80) once('full' + telState.key, function () { UI.toast(T('chain.full')); }); });
    $('guessForm').addEventListener('submit', onGuess);
    $('cover').addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t) return;
      if (t.id === 'otherBtn') { if (keeper.swap()) { play('tap'); render(); } }
      else if (t.hasAttribute('data-k')) { if (keeper.choose(+t.getAttribute('data-k'))) { play('start'); if (pad) pad.fresh(); render(); } }
    });
    $('telForm').addEventListener('submit', function (e) { e.preventDefault(); telSubmit(false); });
    $('telDraw').onclick = function () { telSubmit(false); };
    $('chainNav').addEventListener('click', function (e) { var t = e.target.closest('button'); if (!t) return; var i = +t.getAttribute('data-i'); if (telState.archive) { telState.chain = i; telState.step = 0; render(); } else { play('tap'); send({ t: 'goto', c: i }); } });
    $('revealNext').onclick = function () {
      if (!telState.archive) { if (b && b.show) { play('pop'); send({ t: 'next', c: b.show.c, s: b.show.s }); } return; }
      var c = telState.archive;
      var n = ((c.chains[telState.chain] || {}).links || []).length;
      if (telState.step < n) telState.step += 1; else if (telState.chain < c.chains.length - 1) { telState.chain += 1; telState.step = 0; }
      play('pop'); render();
    };
    window.addEventListener('resize', function () { mem.coverKey = mem.coverKey + ' '; if (inkView) inkView.sig = ''; if (mem.screen === 'tel') telState.key += ' '; render(); if (pad && !$('pad').hidden) pad.resize(); if (telPad && !$('telPad').hidden) telPad.resize(); });
    if (window.gifos && gifos.onBack) gifos.onBack(function () { if (UI.closeSheet()) return; if (telState.archive) $('archiveBack').click(); });
    if (window.gifos && gifos.onLocaleChange) gifos.onLocaleChange(function () { Party.applyI18n(document); mem.coverKey = ''; mem.overKey = ''; telState.key = ''; $('wordRow').__html = null; render(); });
  }
  function loadSaved() {
    try { saveDb = window.gifos ? gifos.db('save') : null; } catch (e) { saveDb = null; }
    if (!saveDb) return;
    saveDb.get('archive').then(function (row) { archive = (row && row.rounds) || []; render(); }).catch(function () {});
    saveDb.get('lists').then(function (row) { lists = (row && row.lists) || []; }).catch(function () {});
    saveDb.get('prefs').then(function (row) { if (row) { prefs = row; Party.sound.muted = !!row.muted; UI.muteButton($('muteBtn'), function (m) { prefs.muted = m; saveDb.put(prefs).catch(function () {}); }); } }).catch(function () {});
    // rows of the version before this one lived in 'room'; nothing reads them now
    try { var old = gifos.db('room'); old.getAll().then(function (rows) { (rows || []).forEach(function (r) { if (r && r.id) old.delete(r.id).catch(function () {}); }); }).catch(function () {}); } catch (e) {}
  }

  var ready = (window.gifos && gifos.i18n && gifos.i18n.load) ? gifos.i18n.load().catch(function () {}) : Promise.resolve();
  ready.then(function () {
    Party.applyI18n(document);
    party = Party.start({ game: DP.game, main: 'table', side: ['ink', 'art', 'deck'], onChange: function () { if (ring) render(); }, mine: function () { return keeper ? keeper.mine() : null; } });
    keeper = new GG.Keeper(party, { lang: wordLang });
    keeper.inkCount = function () { return pad ? pad.getStrokes().length : 0; };
    wire();
    loadSaved();
    render();
    if (party.ok) setInterval(loop, 200);
  });
})();
