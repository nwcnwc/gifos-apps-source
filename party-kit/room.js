// party-kit room: joins a Party.Table to GifOS (gifos.room for the people, gifos.db for the rows).
// This is the only kit file a game calls to get going:  var party = Party.start({ game, onChange }).
(function (root) {
  'use strict';
  var Party = root.Party;

  // ---- words on screen: the game's catalogs carry the kit's lines too (the build merges them) ----
  function plain(msg, p) {
    p = p || {};
    return String(msg).replace(/\{(\w+), plural,((?:[^{}]|\{[^{}]*\})*)\}/g, function (m, k, body) {
      var n = +p[k], exact = new RegExp('=' + n + ' \\{([^{}]*)\\}').exec(body), one = /one \{([^{}]*)\}/.exec(body), other = /other \{([^{}]*)\}/.exec(body);
      return (exact ? exact[1] : (n === 1 && one) ? one[1] : (other ? other[1] : '')).replace(/#/g, String(n));
    }).replace(/\{(\w+)\}/g, function (m, k) { return p[k] == null ? m : String(p[k]); });
  }
  Party.t = function (key, params) {
    var v = key;
    // "You are watching. Sit down again to play." is for a person who chose to watch, or found no seat. Someone who has
    // just opened the game is still being seated: they read that they play from the next round.
    // Someone the room has put in line reads that the table is full.
    if (key === 'party.youWatch' && Party.seating) v = key = Party.seating() || key;
    try { if (root.gifos && root.gifos.i18n) v = root.gifos.i18n.t(key, params); } catch (e) {}
    if ((v === key || !v) && Party.EN && Party.EN[key] != null) v = plain(Party.EN[key], params);
    return v;
  };
  Party.lang = function () {
    try { if (root.gifos && root.gifos.locale) return String(root.gifos.locale().language || 'en').toLowerCase(); } catch (e) {}
    return String((root.navigator && root.navigator.language) || 'en').split('-')[0].toLowerCase();
  };
  // Fill every [data-i18n] (text), [data-i18n-placeholder] and [data-i18n-label] (aria-label) under el.
  Party.applyI18n = function (el) {
    el = el || root.document;
    function each(attr, fn) {
      Array.prototype.forEach.call(el.querySelectorAll('[' + attr + ']'), function (e) {
        var k = e.getAttribute(attr), v = Party.t(k); if (v && v !== k) fn(e, v);
      });
    }
    each('data-i18n', function (e, v) { e.textContent = v; });
    each('data-i18n-placeholder', function (e, v) { e.setAttribute('placeholder', v); });
    each('data-i18n-label', function (e, v) { e.setAttribute('aria-label', v); });
  };

  // Party.start({ game, onChange, main, side, mine })
  //   game      { id, init(ctx) -> board, reduce(board, event, ctx) -> board, holders(board) -> [ids] }
  //   onChange  called (at most once a frame) whenever anything the game draws from changed
  //   main      the shared collection for keys, intents and the board (default 'table')
  //   side      more shared collections for the game's own rows, e.g. ['ink']
  //   mine      () -> this copy's own secrets, shown to tests under state().mine
  Party.start = function (o) {
    var g = root.gifos, main = o.main || 'table', cols = [main].concat(o.side || []), dbs = {}, queued = false;
    var h = { ok: !!(g && g.room && g.room.subscribe && g.db), table: null };
    if (!h.ok) {
      h.view = function () { return { ready: false, me: null, players: [], watchers: [], board: null, msLeft: 0 }; };
      h.send = h.put = h.del = function () {}; h.get = function () { return null; }; h.list = function () { return []; };
      h.msLeft = function () { return 0; }; h.watch = h.sit = function () {}; h.sharerLine = function () { return ''; };
      return h;
    }
    var lastErr = 0;
    function refused(e) {
      var t = Date.now(); if (t - lastErr < 4000) return; lastErr = t;
      if (Party.ui) Party.ui.toast(String((e && e.message) || e), 'bad');
    }
    function changed() {
      if (queued) return; queued = true;
      root.setTimeout(function () { queued = false; try { if (o.onChange) o.onChange(tb.view()); } catch (e) { if (root.console) root.console.error(e); } }, 16);
    }
    var tb = new Party.Table({
      app: o.game.id, game: o.game, main: main,
      io: {
        put: function (col, row) { try { dbs[col].put(row).catch(refused); } catch (e) { refused(e); } },
        del: function (col, id) { try { dbs[col].delete(id).catch(function () {}); } catch (e) {} }
      },
      onChange: changed,
      onLine: function (l) {
        var name = l.name || Party.t('party.someone');
        if (o.onLine && o.onLine(l) === false) return;
        if (!Party.ui) return;
        if (l.t === 'sk') { if (l.id !== tb.me) Party.ui.toast(Party.t('party.line.sk', { name: name })); else Party.ui.toast(Party.t('party.line.skMe')); }
        else if (l.t === 'restart') Party.ui.toast(Party.t('party.line.restart', { name: name }));
        else if (l.t === 'impostor') Party.ui.toast(Party.t('party.line.impostor', { name: name }), 'bad');
        else if (l.t === 'twokeys') Party.ui.toast(Party.t('party.line.twokeys', { name: name }), 'bad');
        else if (l.t === 'foreign') Party.ui.toast(Party.t('party.line.foreign'), 'bad');
      }
    });
    h.table = tb;
    // WANTING A SEAT IS NOT HAVING ONE. Opening the game is asking to play. The room then seats the person, puts them
    // in line (every seat taken: the first free one is theirs), or asks the host. A seat can also be lost without the
    // person's doing: after a reload the room may let the page's earlier connection go, and the seat with it. So as
    // long as the person wants to play and the room shows them as a mere watcher, the kit asks again: one request at a
    // time, 3 s apart. "Watch instead" ends the wanting, and so does a host who turned the person down.
    var ASK_MS = 3000, ANSWER_MS = 20000, SEATING_MS = 10000;
    var wants = true, role = null, since = 0, asking = 0, nextAsk = 0;
    function askSeat(tell) {
      var no = asking = now() + ANSWER_MS;
      function answered() { if (asking === no) asking = 0; nextAsk = now() + ASK_MS; if (!wants) return leaveSeat(); }
      return g.room.join().then(answered, function (e) { answered(); if (tell) refused(e); });
    }
    function leaveSeat() { return g.room.leave().catch(refused); }
    function now() { return root.performance && root.performance.now ? root.performance.now() : Date.now(); }
    function wantSeat() {
      if (!wants || role !== 'watcher' || now() < nextAsk || (asking && now() < asking)) return;
      askSeat(false);
    }
    function newRole(r) {
      if (!r || r === role) return;
      if (role === 'asking' && r === 'watcher') wants = false;      // the host said no: the person may ask again with "Sit down again"
      role = r; since = now(); changed();
      if (r === 'watcher') root.setTimeout(changed, SEATING_MS + 50);
    }
    // what stands in for "You are watching": the catalog key, or '' when that line is right
    Party.seating = function () { return role === 'waiting' ? 'party.watching' : wants && (role === null || (role === 'watcher' && now() - since < SEATING_MS)) ? 'party.nextRound' : ''; };
    cols.forEach(function (c) {
      if (c === '__room') throw new Error('party-kit: __room is the platform\'s');
      dbs[c] = g.db(c);
      dbs[c].subscribe(function (list) { tb.onRows(c, list || []); });
    });
    g.room.subscribe(function (st) {
      newRole(st && st.me && st.me.role);
      wantSeat();
      askSharer();
      tb.onRoom(st);
    });
    root.setInterval(function () { wantSeat(); tb.tick(); }, 250);

    // Is this the device the game was shared from? true / false, or null while it is not known.
    var sharer = null;
    function askSharer() {
      if (!g.info) return;
      g.info().then(function (i) { var o = !!(i && i.owner); if (o !== sharer) { sharer = o; changed(); } }).catch(function () {});
    }
    askSharer();
    h.view = function () { var v = tb.view(); v.sharer = sharer; v.seating = !v.seated && Party.seating() === 'party.nextRound'; return v; };
    // "Watch instead": give up my seat and keep seeing the game. sit(): ask for a seat again.
    h.watch = function () { wants = false; tb.resign(true); changed(); return leaveSeat(); };
    h.sit = function () { wants = true; tb.resign(false); return askSeat(true); };
    // In a meeting a shared game closes for everyone when the person who shared it leaves. The line to show
    // on the first screen: to the sharer, or to everyone while a copy cannot tell. '' for everyone else.
    h.sharerLine = function () { return sharer === true ? Party.t('party.sharerStay') : sharer === null ? Party.t('party.sharerMust') : ''; };
    // several intents sent in one go leave as one signed row
    var flush = false;
    h.send = function (e) {
      tb.hold = true;
      try { tb.send(e); } finally { tb.hold = false; }
      if (!flush) { flush = true; root.setTimeout(function () { flush = false; tb.tick(); }, 0); }
    };
    h.put = function (col, id, data, opt) { tb.put(col, id, data, opt); };
    h.del = function (col, id) { tb.del(col, id); };
    h.get = function (col, id) { return tb.get(col, id); };
    h.list = function (col, prefix) { return tb.list(col, prefix); };
    h.seal = function (to, obj, pad) { return tb.seal(to, obj, pad); };
    h.open = function (from, sealed) { return tb.open(from, sealed); };
    h.pending = function (id) { return tb.pending(id); };
    h.recent = function (id) { return tb.recent(id); };
    h.hasKey = function (id) { return tb.hasKey(id); };
    h.keyEpoch = function (id) { return tb.keyEpoch(id); };
    h.trusted = function (id) { return tb.trusted(id); };
    h.trust = function (id) { tb.trust(id); };
    h.msLeft = function () { return tb.msLeft(); };
    h.rowId = function (kind, part) { return kind + ':' + tb.me + (part == null ? '' : ':' + part); };

    // For tests and support: the shared game as this copy sees it. Never a secret, except this copy's own under `mine`.
    root.__party = {
      state: function () {
        var v = tb.view(), b = v.board || {}, out = {
          me: v.me, scorekeeper: v.scorekeeper, term: v.term, rev: v.rev, phase: b.phase || null, round: b.round == null ? null : b.round,
          players: v.players, watchers: v.watchers, scores: b.scores || {}, msLeft: v.msLeft, board: v.board
        };
        if (o.mine) { try { var m = o.mine(); if (m) out.mine = m; } catch (e) {} }
        return JSON.parse(JSON.stringify(out));
      }
    };
    return h;
  };
})(typeof window !== 'undefined' ? window : globalThis);
