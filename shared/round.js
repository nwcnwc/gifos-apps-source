// The round under way, kept through a reload. One file for every app: build.mjs packs it as round.js.
//
//   GifosRound.keep(mark, state)   after every move: what I need to go on. state null = nothing to keep any more.
//   GifosRound.take(mark)          on joining: a promise of the state kept under this mark, or null.
//
// mark names the game (its seed, or round number); a state kept under another mark is never handed out.
// It lives in the PRIVATE collection "round" (manifest: "round": { "visibility": "private" }): nobody else can read
// it, so a hand of cards or a fleet may go in. The app's owner has it in the file. A friend has it for as long as
// GifOS keeps a friend's private store: on an older page a reload ends that, take() answers null and the app starts
// afresh, as it always did.
(function (root) {
  'use strict';

  var FRESH_MS = 3600000;   // left longer ago than this it was no reload: the same people may well start a new game
  var WRITE_MS = 250;       // moves in quick succession are one write
  var db = null, old = null, cur = null, timer = 0;
  try { if (root.gifos && root.gifos.db) db = root.gifos.db('round'); } catch (e) {}

  // Read once, before anything is written: the first keep() of a fresh game must not wipe what take() is about to ask for.
  var loaded = db ? db.get('round').then(function (r) { old = r || null; }, function () {}) : Promise.resolve();

  function write() {
    timer = 0;
    if (!db || !cur) return;
    if (cur.state === null) { db.delete('round').catch(function () {}); return; }
    db.put({ id: 'round', mark: cur.mark, state: cur.state, at: Date.now() }).catch(function () {});
  }
  function flush() {
    if (!timer && !(cur && cur.state !== null)) return;
    clearTimeout(timer);
    write();                // also without a new move: "at" says when the page was left
  }

  root.GifosRound = {
    keep: function (mark, state) {
      cur = { mark: String(mark), state: state === undefined ? null : JSON.parse(JSON.stringify(state)) };
      loaded.then(function () { if (!timer) timer = setTimeout(write, WRITE_MS); });
    },
    take: function (mark) {
      return loaded.then(function () {
        var r = old;
        if (!r || r.mark !== String(mark) || !(Date.now() - r.at < FRESH_MS)) return null;
        old = null;         // once: a second round under the same mark starts fresh
        return r.state;
      });
    }
  };

  root.addEventListener('pagehide', flush);
  root.document.addEventListener('visibilitychange', function () { if (root.document.visibilityState === 'hidden') flush(); });
})(window);
