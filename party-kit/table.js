// party-kit table: one copy's view of the shared table. Pure: no DOM, no gifos, node-testable.
//
// It is fed the room (who sits, who is here), the shared rows, and a clock tick. It decides who the
// scorekeeper is, checks every row it reads, folds players' intents into the board when this copy
// keeps score, and hands the game one plain view. See README.md for the rules it enforces.
(function (root) {
  'use strict';
  var Party = root.Party, U = Party.util, S = Party.secrets, nacl = root.nacl;
  var AWAY_SK = 8000;       // a scorekeeper away this long (on this copy's clock) is replaced
  var AWAY_HOLDER = 15000;  // a secret-holder away this long ends the turn
  var CLAIM_MS = 3000;      // a changed key waits this long for the old key to object
  var FIRST_HOLD = 1200;    // a first key waits this long for a second key under the same name to show up
  var GAP = 3000;           // no tick for this long: this copy was asleep and must read the table before it acts
  var SETTLE = 1500;        // a new copy reads the table this long before it may set one up
  var HEAL = 1200;          // my row was replaced by someone else: put it back after this long
  var WAIT_SK = 8000;       // the expected scorekeeper did nothing for this long: the next one is asked
  var WAIT_ACK = 30000;     // a table is left in the store and someone seated here has not answered me yet: wait this long
  var YOUNG = 120000;       // a table this young gives way to an older one that turns up
  var PATIENCE = 15000;     // an older one gives way too, but only after it has seen the other for this long
  var LONG_GAP = 10000;     // no tick for this long: this copy slept, and others may have begun another game
  var WOKE = 60000;         // for this long after waking it follows the table the others are at
  var SLEPT = 20000;        // ... if that table has been in play for this long
  var KEEP_INTENT = 10000;  // an applied intent stays in my row this long, for a successor

  function Table(o) {
    this.app = o.app; this.game = o.game; this.io = o.io;
    // A clock that never goes back: performance.now where there is one. The wall clock can be set by the
    // person or by a time sync in the middle of a round.
    this.now = o.now || (root.performance && root.performance.now ? function () { return root.performance.now(); } : function () { return Date.now(); });
    this.off = 0; this.lastRaw = null; this.lastTick = 0; this.catchUp = 0; this.revAt = 0; this.termAt = 0; this.skAt = 0;
    this.wrote = {}; this.cands = {}; this.bad = {}; this.sawTerm = 0; this.noBoardSince = 0; this.lost = {}; this.counter = 0;
    this.rand = o.rand || Math.random;
    this.main = o.main || 'table';
    this.onLine = o.onLine || function () {};
    this.onChange = o.onChange || function () {};
    this.ident = S.identity();
    this.me = null; this.myName = ''; this.role = 'watcher';
    this.seats = []; this.people = [];
    this.ctr = 0;
    this.raw = {}; this.cache = {}; this.mine = {}; this.swept = {};
    this.keys = {}; this.kraw = {}; this.claims = {}; this.dh = {};
    this.board = null; this.deadline = 0; this.clockId = null;
    this.awaySince = {}; this.skip = {}; this.waiting = null;
    this.out = []; this.held = []; this.myN = 0;
    this.bootAt = 0; this.gotRows = false;
    this.keyJson = ''; this.inJson = ''; this.peersDirty = false; this.retagAt = 0;
    this.readyAt = 0; this.tbBorn = 0; this.others = {}; this.wokeAt = 0;
    this.lastWrite = 0; this.said = {}; this.changed = false; this.stopped = false;
  }
  var P = Table.prototype;
  P.clk = function () {
    var raw = this.now();
    if (this.lastRaw !== null && raw < this.lastRaw) this.off += this.lastRaw - raw;   // the clock was set back: carry on from where we were
    this.lastRaw = raw;
    return raw + this.off;
  };

  // ---------------------------------------------------------------- inputs ----
  P.onRoom = function (st) {
    var t = this.clk(), self = this, seen = {};
    st = st || {};
    if (st.me && st.me.id) { this.me = st.me.id; this.myName = st.me.name || ''; this.role = st.me.role || 'watcher'; }
    this.seats = [];
    (st.seats || []).forEach(function (x) {
      if (!x || !x.id) return;
      self.seats.push({ id: x.id, name: x.name || '', here: x.here === 'here', seat: x.seat });
      seen[x.id] = 1;
      if (x.here === 'here') delete self.awaySince[x.id]; else if (!self.awaySince[x.id]) self.awaySince[x.id] = t;
    });
    Object.keys(this.awaySince).forEach(function (id) { if (!seen[id]) delete self.awaySince[id]; });
    this.people = (st.people || []).filter(function (p) { return p && p.id; });
    if (!this.bootAt && this.me) this.bootAt = t;
    this.changed = true;
    this.tick();
  };
  P.onRows = function (col, list) {
    var idx = {}, i, r, c = this.cache[col] || (this.cache[col] = {});
    for (i = 0; i < (list || []).length; i++) { r = list[i]; if (r && typeof r.id === 'string') idx[r.id] = r; }
    this.raw[col] = idx;
    for (i in c) if (!idx[i]) { c[i].gone = true; c[i].data = null; }
    if (col === this.main) this.gotRows = true;
    this.changed = true;
    this.tick();
  };

  // ---------------------------------------------------------------- people ----
  P.seat = function (id) { for (var i = 0; i < this.seats.length; i++) if (this.seats[i].id === id) return this.seats[i]; return null; };
  P.seatIndex = function (id) { for (var i = 0; i < this.seats.length; i++) if (this.seats[i].id === id) return i; return -1; };
  P.isHere = function (id) { var s = this.seat(id); return !!(s && s.here); };
  P.awayMs = function (id) { return this.awaySince[id] ? this.clk() - this.awaySince[id] : 0; };
  P.nameOf = function (id) {
    var s = this.seat(id), i;
    if (s && s.name) return s.name;
    for (i = 0; i < this.people.length; i++) if (this.people[i].id === id && this.people[i].name) return this.people[i].name;
    return '';
  };
  P.roomIds = function () {
    var ids = this.seats.map(function (s) { return s.id; });
    this.people.forEach(function (p) { if (ids.indexOf(p.id) < 0) ids.push(p.id); });
    return ids;
  };
  P.line = function (kind, id) {
    var k = kind + ':' + id, t = this.clk();
    if (this.said[k] && t - this.said[k] < 10000) return;
    this.said[k] = t;
    try { this.onLine({ t: kind, id: id, name: this.nameOf(id) }); } catch (e) {}
  };

  // ---------------------------------------------------------------- keys ----
  // A key is pinned for a person once its row echoes this copy's own session nonce: whoever holds that
  // key is here now, so a row left behind by an earlier sitting can never be taken for a person.
  P.scanKeys = function () {
    var rows = this.raw[this.main] || {}, id, row, d, pid, cur, k, c, t = this.clk();
    this.kraw = {};
    // A page that was loaded again has a new key, and the store may go on showing the one of the page before. What stood
    // under my name before I wrote anything is my own earlier page, not another device.
    row = this.me && !this.keyJson && rows['key:' + this.me];
    if (row && row.p === this.me && this.keyRowKind(row) === 'foreign') this.formerly(JSON.parse(row.d).sign);
    for (id in rows) {
      if (id.lastIndexOf('key:', 0) !== 0) continue;
      row = rows[id]; pid = row.p;
      if (id !== 'key:' + pid || pid === this.me) continue;
      c = this.cache['@key'] || (this.cache['@key'] = {});
      k = c[pid];
      if (!k || k.s !== row.s) {
        k = { s: row.s, ok: false };
        try { d = JSON.parse(row.d); } catch (e) { d = null; }
        if (d && typeof d.sign === 'string' && typeof d.box === 'string' && S.verifyRow(this.app, this.main, row, d.sign)) {
          k.ok = true; k.sign = d.sign; k.box = d.box; k.boot = String(d.boot || ''); k.t = d.t | 0; k.tb = String(d.tb || ''); k.n = row.n; k.pins = d.pins && typeof d.pins === 'object' ? d.pins : {};
          k.live = !!(d.seen && d.seen[this.me] === this.ident.boot);
        }
        c[pid] = k;
      }
      if (!k.ok) continue;
      if (k.t > this.sawTerm && k.t < 1e9) this.sawTerm = k.t;
      this.kraw[pid] = k;
      // the same when the others still hold a key for me that is not mine, in my first seconds here
      if (this.bootAt && t - this.bootAt < 10000 && typeof k.pins[this.me] === 'string') this.formerly(k.pins[this.me]);
      cur = this.keys[pid];
      if (!cur) { if (k.live) { c = this.cands[pid] || (this.cands[pid] = {}); if (!c[k.sign]) c[k.sign] = { k: k, since: t }; else c[k.sign].k = k; } continue; }
      if (cur.sign === k.sign) {
        if (k.n >= cur.n) {
          cur.n = k.n; cur.t = k.t; cur.tb = k.tb; cur.pins = k.pins;
          if (this.claims[pid] && k.n > this.claims[pid].n0) { delete this.claims[pid]; this.line('impostor', pid); }
        }
      } else if (k.live) {
        if (!this.claims[pid] || this.claims[pid].k.sign !== k.sign) this.claims[pid] = { k: k, since: t, n0: cur.n };
        else this.claims[pid].k = k;
      }
    }
    // A FIRST key is held for the claim time. One key seen: pinned. Two live keys under one name: neither is
    // pinned until more of the people already pinned vouch for one of them than for any other.
    for (pid in this.cands) {
      if (this.keys[pid]) { delete this.cands[pid]; continue; }
      var list = Object.keys(this.cands[pid]), first = Infinity, best = null, bestN = 0, tie = false, self = this;
      list.forEach(function (sg) { first = Math.min(first, self.cands[pid][sg].since); });
      if (t - first < FIRST_HOLD) continue;
      // what the others say: every live key row names the key it holds for this person
      var votes = {}, w, kw, fp;
      for (w in this.kraw) {
        kw = this.kraw[w]; fp = kw.pins && kw.pins[pid];
        if (w === pid || !fp || !(this.keys[w] ? this.keys[w].sign === kw.sign : kw.live)) continue;
        votes[fp] = (votes[fp] | 0) + 1;
      }
      list.forEach(function (sg) {
        var mine = votes[sg.slice(0, 12)] | 0, against = 0, f;
        for (f in votes) if (f !== sg.slice(0, 12) && votes[f] > against) against = votes[f];
        if ((against === 0 && list.length === 1) || mine > against) { if (!best || mine > bestN) { best = sg; bestN = mine; } }
      });
      if (best) { this.pin(pid, this.cands[pid][best].k, 0); delete this.cands[pid]; }
      else this.line('twokeys', pid);
    }
    for (pid in this.claims) {
      if (t - this.claims[pid].since < CLAIM_MS) continue;
      this.pin(pid, this.claims[pid].k, this.keys[pid].epoch + 1);
      delete this.claims[pid];
      this.line('restart', pid);
    }
  };
  // The keys of my earlier pages, by their first letters.
  P.formerly = function (sign) { var f = String(sign).slice(0, 12); if (f && f !== this.ident.signPk.slice(0, 12)) (this.former || (this.former = {}))[f] = 1; };
  P.anyPinned = function () { for (var k in this.keys) return true; return false; };
  // A person whose key changed gets no secret until the game says so (see trust()).
  P.pin = function (pid, k, epoch) {
    this.keys[pid] = { sign: k.sign, box: k.box, boot: k.boot, t: k.t, tb: k.tb, n: k.n, epoch: epoch, pins: k.pins || {}, trusted: epoch === 0, at: this.clk() };
    var col, id, c;
    for (col in this.cache) { if (col.charAt(0) === '@') continue; c = this.cache[col]; for (id in c) if (c[id].p === pid) delete c[id]; }
    this.peersDirty = true; this.changed = true;
  };
  // How many times this person's key changed (0: the first one). A game that gave a secret under an
  // older number must not give that turn's secrets to the new key.
  P.keyEpoch = function (id) { return id === this.me ? 0 : (this.keys[id] ? this.keys[id].epoch : -1); };
  P.hasKey = function (id) { return id === this.me || !!this.keys[id]; };
  // After a key change the kit seals nothing for that person. A game calls trust(id) when its player has
  // confirmed on screen, or trust() for everyone when a new game starts.
  P.trusted = function (id) { return id === this.me || !!(this.keys[id] && this.keys[id].trusted); };
  P.trust = function (id) { var k; if (id) { if (this.keys[id]) this.keys[id].trusted = true; } else for (k in this.keys) this.keys[k].trusted = true; };
  P.keyRowKind = function (r) {
    var c = this.cache['@mykey'] || (this.cache['@mykey'] = {}), d;
    if (c.s === r.s && c.n === r.n) return c.kind;
    c.s = r.s; c.n = r.n; c.kind = 'damage';
    try { d = JSON.parse(r.d); } catch (e) { d = null; }
    if (d && d.sign === this.ident.signPk) { if (S.verifyRow(this.app, this.main, r, this.ident.signPk)) c.kind = 'own'; }
    else if (d && typeof d.sign === 'string' && S.verifyRow(this.app, this.main, r, d.sign)) c.kind = 'foreign';
    return c.kind;
  };
  P.myKeyRow = function () {
    var seen = {}, pins = {}, self = this;
    this.roomIds().forEach(function (pid) {
      if (self.kraw[pid]) seen[pid] = self.kraw[pid].boot;
      if (self.keys[pid]) pins[pid] = self.keys[pid].sign.slice(0, 12);
    });
    var d = JSON.stringify({ sign: this.ident.signPk, box: this.ident.boxPk, boot: this.ident.boot, seen: seen, pins: pins, t: this.board ? this.board.term : 0, tb: this.board ? this.board.tb : '' });
    if (d === this.keyJson) return;
    // when several people sit down together the row would change many times in a few seconds: write it at
    // most every 700 ms, except when the term changes (a take-over must be announced at once)
    var t = this.clk(), term = this.board ? this.board.term : 0;
    if (this.keyAt && t - this.keyAt < 700 && term === this.keyTerm) return;
    this.keyAt = t; this.keyTerm = term;
    this.keyJson = d;
    this.write(this.main, 'key:' + this.me, d, false);
  };

  // ---------------------------------------------------------------- rows ----
  function ownerOk(id, p) { var a = id.split(':'); return a.length >= 2 && a[1] === p; }
  P.mac = function (pid, col, row) {
    var k = this.keys[pid]; if (!k) return null;
    var key = this.dh[k.box];
    if (!key) { var pk = U.unb64(k.box); if (!pk || pk.length !== 32) return null; key = this.dh[k.box] = nacl.box.before(pk, this.ident.box.secretKey); }
    return U.b64(U.hash('party-kit tag v1', key, this.app, col, row.id, row.p, String(row.n), row.d).subarray(0, 16));
  };
  P.write = function (col, id, d, fast) {
    var row = { id: id, p: this.me, n: ++this.ctr, d: d }, pid;
    if (fast) { row.m = {}; for (pid in this.keys) row.m[pid] = this.mac(pid, col, row); }
    else S.signRow(this.ident, this.app, col, row);
    (this.mine[col] || (this.mine[col] = {}))[id] = { row: row, at: this.clk(), fast: !!fast };
    // remember what I wrote lately: an older version of my own row that the store still shows is not an attack
    var w = this.wrote[col + '|' + id] || (this.wrote[col + '|' + id] = []);
    w.push(row.s || row.n); if (w.length > 12) w.shift();
    this.io.put(col, row);
    return row;
  };
  // Put one of MY rows. id is '<kind>:<my id>' or '<kind>:<my id>:<part>'. Signed by default; { fast: true }
  // tags it for each person instead (cheap, for rows that change many times a second).
  P.put = function (col, id, data, o) {
    if (!this.me || !ownerOk(id, this.me)) throw new Error('party-kit: a row id is "<kind>:<your id>[:part]", got ' + id);
    var d = JSON.stringify(data), m = this.mine[col] && this.mine[col][id];
    if (m && m.row.d === d) return;
    this.write(col, id, d, !!(o && o.fast));
  };
  // Delete one of my rows. What is stored is a signed "nothing" with a higher count, so an older version
  // that somebody writes back is still older.
  P.del = function (col, id) {
    var m = this.mine[col] && this.mine[col][id];
    if (!this.me || !ownerOk(id, this.me)) return;
    if (m && m.row.d === 'null') return;
    if (!m && !(this.raw[col] && this.raw[col][id])) return;
    this.write(col, id, 'null', false);
  };
  // Read one row, checked. Returns its data, or null when it is missing, forged, replayed or from an unknown key.
  P.get = function (col, id) {
    var m = this.mine[col] && this.mine[col][id];
    if (m) { if (m.data === undefined) m.data = JSON.parse(m.row.d); return m.data; }
    var row = this.raw[col] && this.raw[col][id]; if (!row) return null;
    var c = this.cache[col] || (this.cache[col] = {}), e = c[id], sig = row.s || (row.m && row.m[this.me]) || '';
    if (e && e.sig === sig && e.n === row.n && !e.gone) return e.data;
    var pid = row.p, k = this.keys[pid];
    if (!k || typeof pid !== 'string' || !ownerOk(id, pid) || pid === this.me) return null;
    if (e && e.key === k.sign && row.n < e.n) return e.gone ? null : e.data;   // an older copy put back: ignored
    var bk = col + '|' + id;
    if (this.bad[bk] === sig + '|' + k.sign) return e && !e.gone && e.key === k.sign ? e.data : null;   // failed before: not checked again
    var ok = row.m ? (typeof row.d === 'string' && typeof row.n === 'number' && !!sig && sig === this.mac(pid, col, row))
      : S.verifyRow(this.app, col, row, k.sign);
    var data = null;
    if (ok) { try { data = JSON.parse(row.d); } catch (x) { ok = false; } }
    if (!ok) { this.bad[bk] = sig + '|' + k.sign; return e && !e.gone && e.key === k.sign ? e.data : null; }
    c[id] = { sig: sig, n: row.n, data: data, p: pid, key: k.sign };
    return data;
  };
  // Every checked row of a kind: [{ id, from, data }], e.g. list('ink', 'ink:').
  P.list = function (col, prefix) {
    var rows = this.raw[col] || {}, out = [], id, d, seen = {}, m = this.mine[col] || {};
    for (id in m) if (id.lastIndexOf(prefix, 0) === 0) { seen[id] = 1; d = this.get(col, id); if (d !== null) out.push({ id: id, from: this.me, data: d }); }
    for (id in rows) {
      if (seen[id] || id.lastIndexOf(prefix, 0) !== 0) continue;
      d = this.get(col, id);
      if (d) out.push({ id: id, from: rows[id].p, data: d });
    }
    return out;
  };
  P.heal = function () {
    var t = this.clk(), col, id, m, r, rows, self = this;
    if (this.peersDirty && t - this.retagAt > 400) {
      this.peersDirty = false; this.retagAt = t;
      for (col in this.mine) for (id in this.mine[col]) { m = this.mine[col][id]; if (m.fast) this.write(col, id, m.row.d, true); }
    }
    for (col in this.mine) {
      rows = this.raw[col]; if (!rows) continue;
      for (id in this.mine[col]) {
        m = this.mine[col][id]; r = rows[id];
        if (r && r.n === m.row.n && r.p === m.row.p && (r.s || '') === (m.row.s || '')) { m.echoed = true; m.healed = false; continue; }
        // a row the store already showed and that was then replaced goes back at once; after that about once a second
        var own = r && r.p === this.me && (this.wrote[col + '|' + id] || []).indexOf(r.s || r.n) >= 0;
        if (own && !m.echoed && t - m.at < 5000) continue;          // my own earlier write, still on its way round
        if (t - m.at < (m.echoed && !m.healed ? 0 : HEAL)) continue;
        m.healed = true;
        // another key under my own name: say so, and announce mine again with a higher count
        if (r && id === 'key:' + this.me) {
          // What is under my name? Decided by signature, never by a list of what I remember writing:
          // my own key: an older row of mine (late echo, or put back by someone): no alarm, put the new one back
          // another valid key: somebody else claims my seat: say so and announce mine again
          // no valid signature: damage: put mine back without alarm
          var kind = this.keyRowKind(r);
          if (kind === 'own' && !m.echoed && t - m.at < 5000) continue;
          if (kind === 'foreign') { if (!(this.former || {})[JSON.parse(r.d).sign.slice(0, 12)]) this.line('foreign', this.me); this.keyJson = ''; this.keyAt = 0; m.at = t; continue; }
        }
        m.at = t; this.io.put(col, m.row);
      }
    }
    // rows an earlier copy of me left behind cannot be checked by anyone: clear them away once
    if (this.me && t - this.bootAt > 2000) for (col in this.raw) {
      if (this.swept[col]) continue; this.swept[col] = 1;
      Object.keys(this.raw[col]).forEach(function (rid) {
        var x = self.raw[col][rid];
        if (x.p === self.me && ownerOk(rid, self.me) && !(self.mine[col] && self.mine[col][rid])) { delete self.raw[col][rid]; self.io.del(col, rid); }
      });
    }
  };
  // A secret for one person (null if their key is not known yet). pad: every secret of a kind gets one length.
  P.seal = function (toId, obj, pad) { var k = this.keys[toId]; return k && k.trusted ? S.seal(this.ident, k.box, obj, pad) : null; };
  P.open = function (fromId, sealed) { var k = this.keys[fromId]; return k ? S.open(this.ident, k.box, sealed) : null; };

  // ---------------------------------------------------------------- the board ----
  P.holds = function (id) {
    if (!this.board) return false;
    return id === this.me ? true : !!(this.keys[id] && this.keys[id].t === this.board.term && this.keys[id].tb === this.board.tb);
  };
  P.setClock = function (c) {
    var t = this.clk();
    if (!c) { this.deadline = 0; this.clockId = null; }
    else if (c.id !== this.clockId) { this.clockId = c.id; this.deadline = t + c.left; }
    else this.deadline = Math.min(this.deadline, t + c.left);
  };
  P.msLeft = function () { return this.deadline ? Math.max(0, this.deadline - this.clk()) : 0; };
  P.scanBoard = function () {
    var self = this, row = this.raw[this.main] && this.raw[this.main].board, cur = this.board, env, k, c, take = false;
    if (!row || row.p === this.me || typeof row.p !== 'string') return;
    k = this.keys[row.p];
    if (!k || this.seatIndex(row.p) < 0) return;
    c = this.cache['@board'];
    if (!c || c.s !== row.s || c.key !== k.sign) {
      c = this.cache['@board'] = { s: row.s, key: k.sign, env: null };
      if (row.id === 'board' && S.verifyRow(this.app, this.main, row, k.sign)) {
        try { env = JSON.parse(row.d); } catch (e) { env = null; }
        if (env && env.term > 0 && env.rev > 0 && env.g && env.applied && typeof env.applied === 'object') { env.sk = row.p; env.tb = String(env.tb || ''); env.from = Math.max(1, env.from | 0); env.age = Math.max(0, +env.age || 0); c.env = env; }
      }
    }
    env = c.env; if (!env) return;
    // a new scorekeeper's own key row must carry the term it signed: a board dropped in by a copy that does
    // not follow the rule is not taken
    if ((!cur || cur.sk !== row.p || cur.term !== env.term) && k.t !== env.term) return;
    var t = this.clk(), asleep = t < this.catchUp || this.resigned;
    if (!cur) take = true;
    else if (env.tb !== cur.tb) take = this.otherTable(env, cur, t);
    else if (env.term < cur.term) take = false;
    else if (env.term === cur.term) {
      if (row.p === cur.sk) take = env.rev > cur.rev;
      else {
        // two copies took over at once: the earlier seat wins. Only while the term is young; later the
        // scorekeeper of a term is settled and a second board in it is not taken.
        var mine = this.seatIndex(cur.sk);
        take = this.isHere(row.p) && (mine < 0 || this.seatIndex(row.p) < mine) && (asleep || t - this.termAt < WAIT_SK) && row.p !== this.prevSk;
      }
    } else if (cur.sk === this.me) {
      // I keep score and somebody wrote a higher term. I stand down if I was asleep, if I am no longer seated,
      // or if another player here already follows the new term. Otherwise the table is mine and I put it back.
      var mineFollow = this.followers(cur.term, null, true);
      if (!this.rival || this.rival.p !== row.p) this.rival = { p: row.p, since: t };
      take = asleep || this.seatIndex(this.me) < 0 || this.followers(env.term, row.p) > 0 || (mineFollow === 0 && t - this.rival.since > WAIT_SK);
      // not taken, and other players follow my board: answer with a higher term, so they settle it at once
      if (!take && mineFollow > 0) this.counter = Math.max(this.counter | 0, env.term);
      if (take) { this.rival = null; if (!asleep) this.lost[row.p] = t; }
    } else take = asleep || !(this.isHere(cur.sk) && this.holds(cur.sk));
    if (!take) return;
    if (cur && cur.sk !== env.sk) { this.line('sk', env.sk); this.skAt = t; }
    if (!cur || cur.tb !== env.tb) this.tbBorn = t - env.age;
    if (cur && cur.tb !== env.tb) {
      // what I asked for at the other table and nobody has done yet is asked here, with numbers this table has not seen
      this.myN = Math.max(this.myN, env.applied[this.me] || 0);
      this.out = this.out.filter(function (x) { return !x.done; }); this.out.forEach(function (x) { x.n = ++self.myN; });
    }
    if (!cur || cur.term !== env.term) { this.termAt = t; this.prevSk = cur ? cur.sk : null; }
    this.board = U.clone(env);
    this.revAt = t;
    this.setClock(env.clock);
    delete this.skip[env.sk];
    if (this.mine[this.main]) delete this.mine[this.main].board;
    this.changed = true;
  };
  // ANOTHER TABLE. Every table gets a name (`tb`) when it is set up, and keeps it through every take-over. A board with
  // another name knows nothing of the game this copy holds, whatever its term says: a device that restarted and heard
  // nobody has set up a table of its own. While a copy that holds the game is awake and seated, that game stays.
  //   - `from` is the term a table began with. A new table begins above every term it saw, so the lower one is the
  //     older table. People at a young table go over to the older one as soon as it turns up.
  //   - The scorekeeper of the older table does not follow. Its board goes back into the store, where the others see it.
  //   - Two tables that began at the same term: the one kept by the earlier seat stays. At the very first table that
  //     counts for 8 s only, as for two copies that take over at once.
  //   - Both long in play (the room was split in two): the older one stays too, after a while.
  //   - A copy that slept, or that has no seat, follows what the others play by now.
  P.otherTable = function (env, cur, t) {
    var older = env.from < cur.from || (env.from === cur.from && this.seatIndex(env.sk) < this.seatIndex(cur.sk) && (cur.from > 1 || t - this.tbBorn < WAIT_SK));
    if (!this.others[env.tb]) this.others[env.tb] = t;      // since when I know of that table
    if (this.seatIndex(this.me) < 0) return !(this.isHere(cur.sk) && this.holds(cur.sk));
    if (this.wokeAt && t - this.wokeAt < WOKE && this.others[env.tb] >= this.wokeAt && env.age >= SLEPT) return true;
    return older && (t - this.tbBorn < YOUNG || t - this.others[env.tb] > PATIENCE);
  };
  // How many players here, other than X, say in their key row that they follow term `term` or a later one.
  P.followers = function (term, x, exact) {
    var n = 0, i, id, k;
    for (i = 0; i < this.seats.length; i++) {
      id = this.seats[i].id; k = this.keys[id];
      if (id !== this.me && id !== x && this.seats[i].here && k && (exact ? k.t === term : k.t >= term)) n++;
    }
    return n;
  };
  // Is there a board in the store that this copy cannot check, while somebody seated might hold it?
  P.unreadBoard = function () {
    var row = this.raw[this.main] && this.raw[this.main].board, i, id, t = this.clk(), env;
    if (!row || (this.cache['@board'] && this.cache['@board'].s === row.s && this.cache['@board'].env)) return false;
    try { env = JSON.parse(row.d); if (env && env.term > this.sawTerm && env.term < 1e9) this.sawTerm = env.term; } catch (e) {}
    if (row.p === this.me) {
      // my own earlier copy wrote it (this device restarted): someone seated whose key I do not have yet may
      // hold it, so wait for them for as long as the room keeps their seat
      for (i = 0; i < this.seats.length; i++) { id = this.seats[i].id; if (id !== this.me && !this.keys[id]) return true; }
      return false;
    }
    // somebody else's: wait while it shows signs of life, WAIT_SK at most without a change
    if (this.unreadSig !== row.s) { this.unreadSig = row.s; this.unreadAt = t; }
    if (t - Math.max(this.unreadAt, this.readyAt) < WAIT_SK) return true;
    // somebody sits here who has not answered my key row yet: they may well know that board
    if (t - this.readyAt < WAIT_ACK) for (i = 0; i < this.seats.length; i++) {
      id = this.seats[i].id; if (id !== this.me && this.seats[i].here && !(this.kraw[id] && this.kraw[id].live)) return true;
    }
    return false;
  };
  // FIXED RULE. The scorekeeper stays while the room shows them here. When they are gone, or away for
  // 8 s on this copy's clock, the next one is the first person here, in seat order, who holds the board.
  P.expected = function () {
    var t = this.clk(), i, s, id, b = this.board, k;
    if (t < this.catchUp) return b ? b.sk : null;       // just woke up: read the table first
    if (this.resigned) return b && b.sk !== this.me ? b.sk : this.nextHolder(this.me);
    if (b) {
      s = this.seat(b.sk);
      // (a scorekeeper I just lost a contest with is not challenged again for five minutes on "away" alone: the
      // two of us see the room differently. If it really stopped, the rule about its work passes it over.)
      if (s && this.holds(b.sk) && !this.skip[b.sk] && (s.here || t - (this.awaySince[b.sk] || t) < AWAY_SK || t - (this.lost[b.sk] || -1e9) < 300000)) return b.sk;
      // I took this scorekeeper's board a moment ago: give them time before taking over from them (two copies
      // that see different people here would otherwise pass the board back and forth)
      if (s && b.sk !== this.me && t - this.skAt < WAIT_SK) return b.sk;
      // (a person whose key row already names a later term is taking over right now: their board is on its way)
      for (i = 0; i < this.seats.length; i++) { id = this.seats[i].id; if (this.seats[i].here && !this.skip[id] && (this.holds(id) || (id !== this.me && this.keys[id] && this.keys[id].t > b.term && this.keys[id].tb === b.tb))) return id; }
      return null;
    }
    if (!this.gotRows || !this.bootAt || t - this.bootAt < SETTLE + FIRST_HOLD) return null;
    // Nobody can answer a copy that nobody has heard. All waiting counts from the moment this copy has a seat and the
    // store shows its key row; before that it sets up nothing, however long it takes.
    if (!this.readyAt) return null;
    // somebody seated says they hold a board: wait for it (they or their scorekeeper will write it), but not
    // for ever: 2 x WAIT_SK from when this copy first knew that person's key
    for (i = 0; i < this.seats.length; i++) {
      id = this.seats[i].id; k = this.keys[id];
      if (id !== this.me && k && k.t > 0 && t - k.at < 2 * WAIT_SK) return null;
      if (id !== this.me && !k && this.kraw[id] && this.kraw[id].live && this.kraw[id].t > 0) return null;
    }
    if (this.unreadBoard()) return null;
    for (i = 0; i < this.seats.length; i++) { id = this.seats[i].id; if (this.seats[i].here && (id === this.me || (this.keys[id] && !this.skip[id]))) return id; }
    return null;
  };
  P.nextHolder = function (not) {
    for (var i = 0; i < this.seats.length; i++) { var id = this.seats[i].id; if (id !== not && this.seats[i].here && this.holds(id)) return id; }
    return null;
  };
  // "Watch instead" by the scorekeeper: stop keeping score now, so the next seat takes over cleanly.
  P.resign = function (on) { this.resigned = on !== false; this.changed = true; };
  P.ctx = function () {
    var self = this;
    return {
      players: this.seats.map(function (s) { return { id: s.id, name: s.name, here: s.here }; }),
      here: function (id) { return self.isHere(id); },
      seated: function (id) { return self.seatIndex(id) >= 0; },
      name: function (id) { return self.nameOf(id); },
      msLeft: this.msLeft(), rand: this.rand, scorekeeper: this.me
    };
  };
  P.scorekeep = function () {
    var t = this.clk(), exp = this.expected(), b = this.board, force = false, id;
    for (id in this.skip) if (t - this.skip[id] > 60000) delete this.skip[id];
    // The scorekeeper is judged by its work: if my intent has waited, or the clock has been over, for WAIT_SK
    // and no new board came in that time, it is passed over (a page can be shown "here" and still be stopped).
    if (b && exp === b.sk && exp !== this.me && t - this.revAt > WAIT_SK && t >= this.catchUp) {
      var late = (this.deadline && t - this.deadline > WAIT_SK) || this.out.some(function (x) { return !x.done && t - x.at > WAIT_SK; }) || this.held.length > 0 && t - this.heldAt > WAIT_SK;
      if (late && this.seatIndex(this.me) >= 0) { this.skip[b.sk] = t; exp = this.expected(); }
    }
    if (exp !== this.me) {
      if (exp && (!b || b.sk !== exp)) {
        if (!this.waiting || this.waiting.id !== exp) this.waiting = { id: exp, since: t };
        else if (t - this.waiting.since > WAIT_SK) { this.skip[exp] = t; this.waiting = null; }
      } else this.waiting = null;
      return;
    }
    this.waiting = null;
    if (!b) {
      // a new table starts above every term any key row has named, so it can never be mistaken for an older one
      b = this.board = { tb: U.randId(6), from: this.sawTerm + 1, term: this.sawTerm + 1, rev: 0, sk: this.me, applied: {}, clock: null, ppl: '', g: this.game.init(this.ctx()) };
      this.termAt = t; this.revAt = t; this.tbBorn = t;
      this.gclock(b); force = true;
    } else if (b.sk !== this.me) {
      this.prevSk = b.sk;
      b.term = Math.max(b.term, this.sawTerm) + 1; b.rev = 0; b.sk = this.me; b.ppl = ''; this.termAt = t; this.revAt = t;
      if (b.clock) b.clock.left = this.msLeft();
      force = true;
      this.line('sk', this.me);
    }
    if (b.sk === this.me && this.counter >= b.term) { b.term = this.counter + 1; b.rev = 0; this.termAt = t; force = true; }
    this.fold(force);
  };
  P.gclock = function (b) {
    var gc = b.g && b.g.clock;
    if (!gc || !(gc.ms > 0)) { b.clock = null; this.deadline = 0; this.clockId = null; }
    else if (!b.clock || b.clock.id !== String(gc.id)) {
      b.clock = { id: String(gc.id), left: gc.ms, of: gc.ms };
      this.clockId = b.clock.id; this.deadline = this.clk() + gc.ms;
    }
  };
  P.fold = function (changed) {
    var b = this.board, self = this, t = this.clk(), budget = 60;
    function apply(ev) {
      var before = JSON.stringify(b.g), ng = null;
      try { ng = self.game.reduce(U.clone(b.g), ev, self.ctx()); } catch (e) { if (root.console) root.console.error('party-kit: reduce threw on', ev && ev.t, e); }
      if (ng && JSON.stringify(ng) !== before) { b.g = ng; changed = true; self.gclock(b); }
    }
    var sig = this.seats.map(function (s) { return s.id + (s.here ? '+' : '-'); }).join(',');
    if (sig !== b.ppl) { b.ppl = sig; changed = true; apply({ t: '@people' }); }
    var holders = this.game.holders ? (this.game.holders(b.g) || []) : [];
    holders.forEach(function (id) {
      var s = self.seat(id);
      if (s && !s.here && self.awayMs(id) >= AWAY_HOLDER) apply({ t: '@away', id: id });
    });
    var ids = this.seats.map(function (s) { return s.id; });      // only seated people's intents reach the game
    ids.forEach(function (pid) {
      var list = pid === self.me ? self.out : ((self.get(self.main, 'in:' + pid) || {}).list || []);
      var done = b.applied[pid] || 0;
      list.slice().sort(function (x, y) { return x.n - y.n; }).forEach(function (it) {
        if (!it || !(it.n > done) || budget-- <= 0) return;
        done = it.n; b.applied[pid] = done; changed = true;
        if (!it.e || typeof it.e !== 'object' || typeof it.e.t !== 'string' || it.e.t.charAt(0) === '@') return;
        var ev = U.clone(it.e); ev.from = pid;
        apply(ev);
      });
    });
    if (b.clock && this.msLeft() <= 0) {
      var id0 = b.clock.id;
      apply({ t: '@time' });
      if (b.clock && b.clock.id === id0) { b.clock = null; if (b.g.clock) delete b.g.clock; this.deadline = 0; this.clockId = null; changed = true; }
    }
    if (b.clock && (this.restate || t - this.lastWrite > 10000)) changed = true;
    this.restate = false;
    if (!changed) return;
    b.rev += 1;
    if (b.clock) b.clock.left = this.msLeft();
    this.lastWrite = t;
    this.write(this.main, 'board', JSON.stringify({ tb: b.tb, from: b.from, age: Math.round(t - this.tbBorn), term: b.term, rev: b.rev, applied: b.applied, clock: b.clock, ppl: b.ppl, g: b.g }), false);
    this.changed = true;
  };

  // ---------------------------------------------------------------- intents ----
  // Ask the scorekeeper for something: e is { t: 'kind', ... }. It reaches the game's reduce() once, as
  // { t, ..., from: <your id> }, whoever keeps score by then.
  P.send = function (e) {
    if (!e || typeof e.t !== 'string') throw new Error('party-kit: an intent is { t: "kind", ... }');
    if (!this.held.length) this.heldAt = this.clk();
    this.held.push(U.clone(e));
    if (!this.hold) this.tick();
  };
  P.intents = function () {
    var b = this.board, t = this.clk(), ap;
    if (!b || !this.me) return;
    ap = b.applied[this.me] || 0;
    if (this.myN < ap) this.myN = ap;
    while (this.held.length) this.out.push({ n: ++this.myN, e: this.held.shift(), at: t });
    this.out.forEach(function (x) { if (x.n <= ap) { if (!x.done) x.done = t; } else x.done = 0; });
    this.out = this.out.filter(function (x) { return !x.done || t - x.done < KEEP_INTENT; });
    if (this.out.length > 24) this.out = this.out.slice(-24);
    var d = JSON.stringify({ list: this.out.map(function (x) { return { n: x.n, e: x.e }; }) });
    if (d === this.inJson) return;
    this.inJson = d;
    this.write(this.main, 'in:' + this.me, d, false);
  };
  // Another player's intents the scorekeeper has not folded in yet (checked): a copy may show the result early.
  P.pending = function (pid) {
    var b = this.board, done = b ? (b.applied[pid] || 0) : 0;
    var list = pid === this.me ? this.out : ((this.get(this.main, 'in:' + pid) || {}).list || []);
    return list.filter(function (x) { return x && x.n > done && x.e; }).map(function (x) { return x.e; });
  };

  // Everything in a player's intent row right now (checked), folded in or not: [{ t, ... }]. A game uses it
  // for answers addressed to one person, which that person wants to see without waiting for the board.
  P.recent = function (pid) {
    var list = pid === this.me ? this.out : ((this.get(this.main, 'in:' + pid) || {}).list || []);
    return list.filter(function (x) { return x && x.e; }).map(function (x) { return x.e; });
  };

  // ---------------------------------------------------------------- the loop ----
  P.tick = function () {
    if (!this.me || this.stopped || this.busy) return;
    this.busy = true;
    try {
      var term0 = this.board ? this.board.term : 0, n0 = Object.keys(this.keys).length, now = this.clk();
      // this copy was not running (a sleeping phone, a throttled tab): it reads the table before it acts
      if (this.lastTick && now - this.lastTick > GAP) this.catchUp = now + SETTLE;
      if (this.lastTick && now - this.lastTick > LONG_GAP) this.wokeAt = now;
      this.lastTick = now;
      this.ready(now);
      this.scanKeys();
      this.scanBoard();
      if (Object.keys(this.keys).length !== n0) this.restate = true;
      this.scorekeep();
      this.intents();
      if (this.board && this.board.sk === this.me && this.out.some(function (x) { return !x.done; })) this.fold(false);
      this.myKeyRow();
      this.heal();
      if ((this.board ? this.board.term : 0) !== term0) this.changed = true;
    } finally { this.busy = false; }
    if (this.changed) { this.changed = false; try { this.onChange(); } catch (e) { if (root.console) root.console.error(e); } }
  };
  // From when can the others know that I am here? I have a seat and the store shows my key row as I wrote it.
  P.ready = function (t) {
    var m = this.mine[this.main] && this.mine[this.main]['key:' + this.me], r = this.raw[this.main] && this.raw[this.main]['key:' + this.me];
    if (this.seatIndex(this.me) < 0) this.readyAt = 0;
    else if (!this.readyAt && m && r && r.p === this.me && r.s === m.row.s) this.readyAt = t;
  };
  P.stop = function () { this.stopped = true; };

  // What the game draws from.
  P.view = function () {
    var self = this, b = this.board, seated = {};
    var players = this.seats.map(function (s) { seated[s.id] = 1; return { id: s.id, name: s.name, here: s.here, me: s.id === self.me }; });
    var watchers = this.people.filter(function (p) { return !seated[p.id]; }).map(function (p) { return { id: p.id, name: p.name || '', me: p.id === self.me }; });
    return {
      ready: !!b, me: this.me, name: this.myName, seated: !!seated[this.me],
      players: players, watchers: watchers,
      scorekeeper: b ? b.sk : null, amScorekeeper: !!b && b.sk === this.me,
      term: b ? b.term : 0, rev: b ? b.rev : 0,
      board: b ? b.g : null, msLeft: this.msLeft(), clockMs: b && b.clock ? b.clock.of : 0
    };
  };

  Party.Table = Table;
  Party.RULES = { AWAY_SK: AWAY_SK, AWAY_HOLDER: AWAY_HOLDER, CLAIM_MS: CLAIM_MS, SETTLE: SETTLE, WAIT_SK: WAIT_SK, FIRST_HOLD: FIRST_HOLD };
})(typeof window !== 'undefined' ? window : globalThis);
