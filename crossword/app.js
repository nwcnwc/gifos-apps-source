/*
 * Crossword — GifOS shell around dwmkerr/crosswords-js.
 * Invite is OS chrome. Letters save in the file. A room shares the grid.
 * The phone keyboard is a real <input inputmode="text"> plus a QWERTY pad
 * that advances like a desktop keypress.
 */
(function (root) {
  'use strict';

  var puzzles = (root.CROSSWORD_PUZZLES && root.CROSSWORD_PUZZLES.length)
    ? root.CROSSWORD_PUZZLES
    : (root.CROSSWORD_PUZZLE ? [root.CROSSWORD_PUZZLE] : []);
  var api = typeof gifos !== 'undefined' ? gifos : null;
  var saveDb = null, roomDb = null;
  try {
    if (api && api.db) {
      saveDb = api.db('save');
      roomDb = api.db('room');
    }
  } catch (e) {}

  var statusEl = document.getElementById('status');
  var gridEl = document.getElementById('grid');
  var cluesEl = document.getElementById('clues');
  var keysEl = document.getElementById('keys');
  var kbEl = document.getElementById('kb');
  var puzzlesEl = document.getElementById('puzzles');
  var clueIdEl = document.getElementById('clueId');
  var clueTextEl = document.getElementById('clueText');
  var ctrl = null;
  var me = { id: 'local', name: 'You' };
  var applying = false;
  var saveTimer = 0;
  var currentId = (puzzles[0] && (puzzles[0].id || 'heart')) || 'heart';
  var byId = {};
  var i;
  for (i = 0; i < puzzles.length; i++) {
    byId[puzzles[i].id || ('p' + i)] = puzzles[i];
  }
  if (!byId.heart && puzzles[0]) currentId = puzzles[0].id || currentId;

  function puzzleOf(id) {
    return byId[id] || puzzles[0] || null;
  }

  function letterOf(c) {
    var ch;
    if (c.acrossClue && c.acrossClue.answer) {
      ch = c.acrossClue.answer.charAt(c.acrossClueLetterIndex);
      if (ch && ch.trim()) return ch.toUpperCase();
    }
    if (c.downClue && c.downClue.answer) {
      ch = c.downClue.answer.charAt(c.downClueLetterIndex);
      if (ch && ch.trim()) return ch.toUpperCase();
    }
    ch = (c.answer || '').trim();
    return ch ? ch.toUpperCase() : '';
  }

  function snapshot() {
    if (!ctrl || !ctrl.model) return {};
    var cells = {}, list = ctrl.model.lightCells || [];
    for (var n = 0; n < list.length; n++) {
      var c = list[n];
      cells[c.x + ',' + c.y] = letterOf(c);
    }
    return cells;
  }

  function setCell(cell, ch) {
    if (!ctrl || !cell || !cell.light) return;
    /* setGridCell wants the DOM node (dataset.xy), not the model cell. */
    var el = ctrl.cellElement(cell);
    if (el) ctrl.setGridCell(el, ch);
    cell.answer = ch;
  }

  function applyCells(cells) {
    if (!ctrl || !cells) return;
    applying = true;
    Object.keys(cells).forEach(function (k) {
      var p = k.split(',');
      var col = ctrl.model.cells[+p[0]];
      var cell = col && col[+p[1]];
      if (cell && cell.light) {
        var ch = cells[k];
        setCell(cell, ch && ch.trim() ? String(ch).charAt(0).toUpperCase() : ' ');
      }
    });
    applying = false;
  }

  // ---- letters: mine, the room's, the save ----
  // The room holds one row per square, so two people who type in different squares never touch each other's letters.
  // `mine` is what I put in; `shown` is what the grid held when I last looked, to find what was typed since.
  // The save is my letters, and a friend's only where I have none: a friend's change never takes a letter of mine.
  var mine = {}, shown = {}, sent = {}, roomRows = {};
  var PEOPLE = !!(api && api.people), PEOPLE_MS = 2000, SENT_MS = 8000;
  var people = [], owner = true, inRoom = false, pushedFor = '';
  var loading = false, haveRows = false;   // a puzzle on its way in; the room's rows have been read once

  function key(k) { return currentId + '|' + k; }
  function putSquare(k, ch) {
    sent[key(k)] = { ch: ch, t: Date.now() };
    roomDb.put({ id: key(k), ch: ch, by: me.id }).catch(function () {});
  }

  function persist() {
    if (applying || loading || !ctrl) return;
    var cells = snapshot(), k;
    for (k in cells) {
      if (cells[k] === (shown[k] || '')) continue;
      if (cells[k]) mine[k] = cells[k]; else delete mine[k];
      if (inRoom) putSquare(k, cells[k]);
    }
    shown = cells;
    save();
  }
  function save() {
    // a friend's grid is the owner's: a copy that only joined keeps nothing of it
    if (!saveDb || !ctrl || (inRoom && !owner)) return;
    var cells = {}, k;
    for (k in shown) cells[k] = mine[k] || shown[k];
    saveDb.put({ id: 'progress', puzzle: currentId, cells: cells }).catch(function () {});
    saveDb.put({ id: currentId, puzzle: currentId, cells: cells }).catch(function () {});
  }
  function scheduleSave() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(persist, 40);
  }

  function takeRoom() {
    if (!inRoom || loading || !ctrl) return;
    if (!owner && roomRows.puzzle && roomRows.puzzle.puzzle !== currentId && byId[roomRows.puzzle.puzzle]) { selectPuzzle(roomRows.puzzle.puzzle, {}, true); return; }
    persist();   // what I typed a moment ago is mine before the room's letters come in
    var next = {}, k, row, was, any = false;
    for (k in shown) {
      row = roomRows[key(k)]; was = sent[key(k)];
      if (!row) continue;
      if (was && (row.ch === was.ch || Date.now() - was.t > SENT_MS)) was = sent[key(k)] = null;
      if (was || (row.ch || '') === shown[k]) continue;
      next[k] = row.ch || ''; any = true;
    }
    if (!any) return;
    applyCells(next);
    shown = snapshot();
    save();
    paintClue();
  }

  // The owner's grid is the one everybody fills. It goes to the room when the owner meets somebody, or picks another puzzle.
  function pushMine() {
    if (!inRoom || !owner || loading || !haveRows || !ctrl || pushedFor === currentId) return;
    pushedFor = currentId;
    if (!roomRows.puzzle || roomRows.puzzle.puzzle !== currentId) roomDb.put({ id: 'puzzle', puzzle: currentId }).catch(function () {});
    for (var k in shown) { var row = roomRows[key(k)]; if ((row ? row.ch || '' : '') !== shown[k]) putSquare(k, shown[k]); }
  }

  function paintClue() {
    if (!ctrl || !ctrl.currentClue) {
      clueIdEl.textContent = '';
      clueTextEl.textContent = 'Tap a square, then type a letter.';
      return;
    }
    var c = ctrl.currentClue.headSegment || ctrl.currentClue;
    var dir = c.isAcross ? 'Across' : 'Down';
    clueIdEl.textContent = (c.labelText || c.headNumber || '') + ' ' + dir;
    clueTextEl.textContent = (c.clueText || '') + ' ' + (c.lengthText || '');
  }

  function focusKb() {
    if (!kbEl) return;
    try { kbEl.focus(); } catch (e) {}
  }

  /* Type a letter into the current cell and walk along the current clue.
     The pad and the phone <input> both come through here so a thumb does
     what a keyboard does: fill, then the next square lights. */
  function enterLetter(ch) {
    if (!ctrl || !ctrl.currentCell) return false;
    ch = String(ch || '');
    if (ch === 'Backspace' || ch === 'Delete' || ch === 'DEL') {
      setCell(ctrl.currentCell, ' ');
      var clueDel = ctrl.currentClue;
      var cellsDel = clueDel && clueDel.cells;
      if (cellsDel) {
        var di = cellsDel.indexOf(ctrl.currentCell);
        if (di > 0) ctrl.currentCell = cellsDel[di - 1];
      }
      scheduleSave();
      paintClue();
      return true;
    }
    ch = ch.toUpperCase();
    if (!/^[A-Z]$/.test(ch)) return false;
    var cell = ctrl.currentCell;
    setCell(cell, ch);
    var clue = ctrl.currentClue;
    var cells = clue && clue.cells;
    if (cells) {
      var idx = cells.indexOf(cell);
      if (idx >= 0 && idx < cells.length - 1) ctrl.currentCell = cells[idx + 1];
    }
    scheduleSave();
    paintClue();
    return true;
  }

  function buildKeys() {
    var rows = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
    keysEl.innerHTML = '';
    rows.forEach(function (row, ri) {
      var wrap = document.createElement('div');
      wrap.className = 'keyrow';
      row.split('').forEach(function (ch) {
        var b = document.createElement('button');
        b.type = 'button';
        b.textContent = ch;
        b.addEventListener('pointerdown', function (ev) { ev.preventDefault(); enterLetter(ch); focusKb(); });
        wrap.appendChild(b);
      });
      if (ri === 2) {
        var del = document.createElement('button');
        del.type = 'button';
        del.className = 'wide';
        del.textContent = 'DEL';
        del.addEventListener('pointerdown', function (ev) { ev.preventDefault(); enterLetter('DEL'); focusKb(); });
        wrap.appendChild(del);
      }
      keysEl.appendChild(wrap);
    });
  }

  function buildPicker() {
    puzzlesEl.innerHTML = '';
    puzzles.forEach(function (p) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = p.title || p.id;
      b.setAttribute('data-id', p.id);
      if (p.id === currentId) b.className = 'on';
      b.addEventListener('click', function () { selectPuzzle(p.id); });
      puzzlesEl.appendChild(b);
    });
  }

  function bindCtrl() {
    if (!ctrl) return;
    ctrl.addEventsListener(['clueSelected'], function () {
      paintClue();
      focusKb();
    });
    ctrl.addEventsListener(['crosswordSolved'], function () {
      statusEl.textContent = 'Filled.';
      persist();
    });
    paintClue();
  }
  gridEl.addEventListener('pointerup', focusKb);
  gridEl.addEventListener('click', focusKb);
  gridEl.addEventListener('keyup', function () { scheduleSave(); paintClue(); });
  gridEl.addEventListener('keypress', function () { scheduleSave(); paintClue(); });

  function bootController(def, cells) {
    var lib = root.crosswords;
    if (!lib || typeof lib.newCrosswordController !== 'function') {
      statusEl.textContent = 'The player did not load.';
      return null;
    }
    if (ctrl && typeof ctrl.destroy === 'function') {
      try { ctrl.destroy(); } catch (e) {}
    }
    gridEl.innerHTML = '';
    cluesEl.innerHTML = '';
    ctrl = lib.newCrosswordController(def, gridEl, cluesEl);
    if (!ctrl) {
      statusEl.textContent = 'The puzzle did not load.';
      return null;
    }
    if (cells) applyCells(cells);
    bindCtrl();
    return ctrl;
  }

  function selectPuzzle(id, cells, fromSave) {
    var def = puzzleOf(id);
    if (!def) return;
    if (inRoom && !owner && !fromSave) { statusEl.textContent = 'The owner of this grid picks the puzzle.'; return; }
    if (ctrl && !fromSave) persist();
    loading = true;
    currentId = def.id || id;
    buildPicker();
    var title = (def.source && def.source.title) || def.title || 'Crossword';
    statusEl.textContent = title;
    var go = function (saved) {
      loading = false;
      bootController(def, saved || cells || null);
      shown = snapshot(); mine = {};
      if (owner) for (var k in shown) if (shown[k]) mine[k] = shown[k];
      if (!fromSave) save();
      pushMine(); takeRoom();
    };
    if (cells) go(cells);
    else if (saveDb) {
      saveDb.get(currentId).then(function (row) {
        go(row && row.cells);
      }).catch(function () { go(null); });
    } else go(null);
  }

  document.addEventListener('touchstart', function reveal() {
    document.body.classList.add('touch');
    document.removeEventListener('touchstart', reveal);
  }, { passive: true });

  document.getElementById('check').addEventListener('click', function () {
    if (ctrl) ctrl.testCurrentClue();
  });
  document.getElementById('checkAll').addEventListener('click', function () {
    if (!ctrl) return;
    var r = ctrl.testCrossword();
    statusEl.textContent = r === 0 ? 'Filled.' : (r === 1 ? 'Something is off.' : 'Still open squares.');
  });
  document.getElementById('reveal').addEventListener('click', function () {
    if (ctrl) { ctrl.revealCurrentCell(); scheduleSave(); }
  });
  document.getElementById('reset').addEventListener('click', function () {
    if (inRoom && !owner) { statusEl.textContent = 'Only the owner of this grid can reset it.'; return; }
    if (ctrl) { ctrl.resetCrossword(); mine = {}; scheduleSave(); paintClue(); }
  });

  if (kbEl) {
    kbEl.addEventListener('input', function () {
      var v = kbEl.value || '';
      kbEl.value = '';
      var ch = v.slice(-1);
      if (ch) enterLetter(ch);
    });
    kbEl.addEventListener('keydown', function (ev) {
      if (ev.key === 'Backspace' || ev.key === 'Delete') {
        ev.preventDefault();
        enterLetter('DEL');
      }
    });
  }

  if (!puzzles.length) {
    statusEl.textContent = 'No puzzle in this file.';
    clueTextEl.textContent = 'This copy has no grid.';
    return;
  }

  buildKeys();
  buildPicker();

  if (api && api.onBack) api.onBack(function () { return true; });

  function readRoom() {
    return Promise.all([api.people(), api.info ? api.info() : {}]).then(function (r) {
      people = (r[0] || []).filter(function (p) { return p && p.id && p.here !== 'gone'; });
      var others = 0, i;
      for (i = 0; i < people.length; i++) { if (people[i].me) { me.id = people[i].id; me.name = people[i].name || 'You'; } else others++; }
      var was = inRoom, wasOwner = owner;
      owner = !(r[1] && r[1].owner === false);
      inRoom = others > 0 || !owner;
      if (inRoom && owner && !(was && wasOwner)) { pushedFor = ''; pushMine(); }
      if (inRoom && !was) takeRoom();
      if (inRoom !== was || owner !== wasOwner) statusEl.textContent = !inRoom ? 'On your own again. Your letters are saved.' : owner ? 'A friend is here. You fill the same grid.' : 'You fill your friend\u2019s grid together.';
    }, function () {});
  }

  function bootNet() {
    if (!api || !roomDb) return Promise.resolve();
    if (!PEOPLE) { statusEl.textContent = 'Crossword needs a newer GifOS to fill a grid with friends. Reload the page to update.'; return Promise.resolve(); }
    return readRoom().then(function () {
      roomDb.subscribe(function (list) {
        roomRows = {};
        (list || []).forEach(function (p) { if (p && p.id && (p.ch != null || p.puzzle && !p.cells)) roomRows[p.id] = p; });
        haveRows = true;
        pushMine();
        takeRoom();
      });
      setInterval(readRoom, PEOPLE_MS);
    });
  }
  function flush() { if (saveTimer) { clearTimeout(saveTimer); saveTimer = 0; persist(); } }
  if (root.addEventListener) root.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); });

  var load = saveDb
    ? saveDb.get('progress').then(function (row) {
      if (row && row.puzzle && puzzleOf(row.puzzle)) {
        selectPuzzle(row.puzzle, row.cells, true);
      } else if (row && row.cells && puzzleOf('sand')) {
        /* v1.0 wrote only Sand into progress, with no puzzle id. */
        selectPuzzle('sand', row.cells, true);
      } else {
        selectPuzzle(currentId);
      }
    }).catch(function () { selectPuzzle(currentId); })
    : Promise.resolve(selectPuzzle(currentId));
  load.then(bootNet);

  // For the room kit: the shared grid only.
  root.__crossword = {
    state: function () { var o = {}, k; if (roomRows.puzzle) for (k in roomRows) if (roomRows[k].ch) o[k] = roomRows[k].ch; return { grid: JSON.stringify(Object.keys(o).sort().map(function (k) { return k + o[k]; })) }; },
    people: function () { return people.map(function (p) { return p.id; }); },
    amHost: function () { return owner && inRoom; }
  };

  root.CrosswordApp = {
    puzzles: puzzles,
    snapshot: snapshot,
    applyCells: applyCells,
    enterLetter: enterLetter,
    selectPuzzle: selectPuzzle,
    puzzleOf: puzzleOf,
    get currentId() { return currentId; },
    get ctrl() { return ctrl; }
  };
})(window);
