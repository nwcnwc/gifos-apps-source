// Boot Paint Board: private save, New picture, and the room hooks.
//
// Solo writes the strokes into gifos.db('save'). In a meeting the owner's
// own strokes go into that row too; a friend's strokes and a shared wipe never do.
(function (root) {
  'use strict';

  var saveDb = null;
  var saved = null;
  var timer = 0;
  try { if (root.gifos && root.gifos.db) saveDb = root.gifos.db('save'); } catch (e) {}

  var $ = function (id) { return document.getElementById(id); };

  // `saved` is this person's own picture. In a meeting it takes in the owner's own strokes and never a friend's.
  function put() {
    if (timer) clearTimeout(timer);
    timer = setTimeout(flush, 250);
  }
  function flush() {
    if (!timer) return;   // nothing of this person's waits to be saved
    clearTimeout(timer); timer = 0;
    if (saveDb) saveDb.put({ id: 'canvas', strokes: saved, at: Date.now() }).catch(function () {});
  }
  function persist() {
    if (!saveDb || root.PaintBoard.mp || !root.PaintBoard.pack) return;
    saved = root.PaintBoard.pack();
    put();
  }

  function applySaved(strokes) {
    if (!strokes || !root.PaintBoard || !root.PaintBoard.replace) return;
    root.PaintBoard.replace(strokes);
  }

  root.PaintBoard = root.PaintBoard || {};

  root.PaintBoard.onChanged = function (strokes) {
    if (root.PaintBoard.Mp && root.PaintBoard.Mp.isOn()) return;
    persist();
  };

  root.PaintBoard.onStroke = function (stroke) {
    if (root.PaintBoard.Mp && root.PaintBoard.Mp.isOn()) {
      root.PaintBoard.Mp.onStroke(stroke);
    }
  };

  root.PaintBoard.flushSave = flush;
  root.PaintBoard.keepOwn = function (stroke) {
    if (!saveDb) return;
    saved = (saved || []).concat([stroke]);
    put();
  };

  root.PaintBoard.restoreSave = function () {
    if (saved) applySaved(saved);
    else if (root.PaintBoard.empty) root.PaintBoard.empty();
  };

  function load() {
    if (!saveDb) return Promise.resolve();
    return saveDb.getAll().then(function (rows) {
      (rows || []).forEach(function (r) {
        if (r && r.id === 'canvas' && r.strokes && r.strokes.length) saved = r.strokes;
      });
      if (saved && root.PaintBoard.replace) applySaved(saved);
    }).catch(function () {});
  }

  $('newBtn').addEventListener('click', function (e) {
    e.preventDefault();
    if (root.PaintBoard.Mp && root.PaintBoard.Mp.isOn()) {
      root.PaintBoard.Mp.wipe();
      return;
    }
    if (root.PaintBoard.empty) root.PaintBoard.empty();
    saved = root.PaintBoard.pack ? root.PaintBoard.pack() : null;
    persist();
  });

  if (root.gifos && root.gifos.onBack) {
    root.gifos.onBack(function () {
      if (root.PaintBoard.Mp && root.PaintBoard.Mp.isOn()) root.PaintBoard.Mp.leave();
    });
  }

  root.addEventListener('pagehide', function () {
    flush();
  });

  root.PaintBoard.ready = load();
})(window);
