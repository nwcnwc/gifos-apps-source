// Boot Pixel Paint: private save, New picture, and the room hooks.
//
// Solo writes the 32×32 into gifos.db('save'). In a meeting the owner's
// own strokes go into that row too; a friend's strokes and a shared wipe never do.
(function (root) {
  'use strict';

  var saveDb = null;
  var saved = null;
  var timer = 0;
  var ready = false;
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
    if (saveDb) saveDb.put({ id: 'canvas', pixels: saved, at: Date.now() }).catch(function () {});
  }
  function persist() {
    if (!saveDb || root.PixelPaint.mp || !root.PixelPaint.pack) return;
    saved = root.PixelPaint.pack();
    put();
  }

  function applySaved(pixels) {
    if (!pixels || !root.PixelPaint || !root.PixelPaint.replace) return;
    root.PixelPaint.replace(pixels);
    // Undo starts from the saved picture. Below the first change lay the empty grid of the start: one Undo too many wiped the sprite.
    HISTORY_STATES.array = [root.PixelPaint.pack()];
    HISTORY_STATES.ptr = 0;
  }

  root.PixelPaint = root.PixelPaint || {};

  root.PixelPaint.onChanged = function (pixels) {
    if (root.PixelPaint.Mp && root.PixelPaint.Mp.isOn()) {
      root.PixelPaint.Mp.onChanged(pixels);
      return;
    }
    persist();
  };

  root.PixelPaint.flushSave = flush;
  root.PixelPaint.keepOwn = function (changes) {
    if (!saveDb || !changes.length) return;
    saved = saved ? saved.slice() : root.PixelPaint.pack().map(function () { return 'transparent'; });
    changes.forEach(function (s) { saved[s.i] = s.c; });
    put();
  };

  root.PixelPaint.restoreSave = function () {
    if (saved) applySaved(saved);
    else if (root.PixelPaint.empty) root.PixelPaint.empty();
  };

  root.PixelPaint.onReady = function () {
    ready = true;
    if (saved) applySaved(saved);
  };
  if (root.PixelPaint.pack) ready = true;

  function load() {
    if (!saveDb) return Promise.resolve();
    return saveDb.getAll().then(function (rows) {
      (rows || []).forEach(function (r) {
        if (r && r.id === 'canvas' && r.pixels && r.pixels.length) saved = r.pixels;
      });
      if (saved && root.PixelPaint.replace) applySaved(saved);
    }).catch(function () {});
  }

  $('newBtn').addEventListener('click', function (e) {
    e.preventDefault();
    if (root.PixelPaint.Mp && root.PixelPaint.Mp.isOn()) {
      root.PixelPaint.Mp.wipe();
      return;
    }
    if (root.PixelPaint.empty) root.PixelPaint.empty();
    if (typeof Save_Canvas_State === 'function') Save_Canvas_State();
    saved = root.PixelPaint.pack ? root.PixelPaint.pack() : null;
    persist();
  });

  if (root.gifos && root.gifos.onBack) {
    root.gifos.onBack(function () {
      if (root.PixelPaint.Mp && root.PixelPaint.Mp.isOn()) root.PixelPaint.Mp.leave();
    });
  }

  root.addEventListener('pagehide', function () {
    flush();
  });

  root.PixelPaint.ready = load();
})(window);
