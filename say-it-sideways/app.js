// Say It Sideways screens. The rules are in game.js, the secret-keeping in secret.js, the table (who plays,
// who keeps score, signed rows) in party-kit. This file only draws what the board says and sends what the
// person does. Invite is the system's button: nothing here draws one.
//
// Shared rows this app writes: only the kit's own, in 'table' (keys, each player's intents, the board).
// Kept in the file (gifos.db 'save', private): the sound switch, and which lines and manners this device
// has shown tonight, so they do not come twice.
(function () {
  'use strict';
  var G = window.SIS, Party = window.Party, UI = Party.ui, T = Party.t, esc = UI.esc;
  var $ = function (id) { return document.getElementById(id); };
  var LETTERS = 'ABCDEF', NIGHT = 18 * 3600 * 1000;
  var party = null, keeper = null, view = null, b = null, me = null, ring = null, paintSeat = null;
  var saveDb = null, prefs = { id: 'prefs', muted: false }, seen = { id: 'seen', l: {}, m: {} };
  var mem = { screen: '', nowText: '', sound: {}, seenKey: '', sig: {}, tick: -1, overGid: -1, overAt: 0, sheet: '', sheetDuty: false };

  function name(id) {
    if (!id) return T('party.someone');
    var i, ps = (view && view.players) || [];
    for (i = 0; i < ps.length; i++) if (ps[i].id === id && ps[i].name) return ps[i].name;
    return (b && b.names && b.names[id]) || T('party.someone');
  }
  function names(ids) {
    var list = ids.map(name);
    return list.length === 2 ? T('and', { a: list[0], b: list[1] }) : list.join(', ');
  }
  function play(s) { Party.sound.play(s); }
  function once(key, fn) { if (mem.sound[key]) return; mem.sound[key] = 1; fn(); }
  function send(e) { if (party) party.send(e); }
  // write into an element only when it changed, so nothing flickers and a finger keeps its button
  function html(el, s) { if (el.__h !== s) { el.__h = s; el.innerHTML = s; } }
  function text(el, s) { s = s || ''; if (el.textContent !== s) el.textContent = s; }
  function show(screen) {
    if (mem.screen === screen) return;
    mem.screen = screen;
    $('app').setAttribute('data-screen', screen);
    ['lobby', 'play', 'over'].forEach(function (s) { $(s).hidden = s !== screen; });
    $('menuBtn').hidden = screen !== 'play';
  }
  function setNow(s, cls) {
    mem.nowText = s || '';
    text($('now'), mem.nowText);
    $('now').className = cls || '';
  }

  // ---------------------------------------------------------------- what this device has shown tonight ----
  function noteSeen() {
    if (!b || !b.turn || b.line < 0 || !G.lines[b.line]) return;
    var k = b.gid + '.' + b.round + '.' + b.heat + '.' + b.board.join(), now = Date.now(), id;
    if (mem.seenKey === k) return;
    mem.seenKey = k;
    seen.l[G.lines[b.line].id] = now;
    b.board.forEach(function (m) { if (G.manners[m]) seen.m[G.manners[m].id] = now; });
    for (id in seen.l) if (now - seen.l[id] > NIGHT) delete seen.l[id];
    for (id in seen.m) if (now - seen.m[id] > NIGHT) delete seen.m[id];
    if (saveDb) saveDb.put(seen).catch(function () {});
  }
  function seenLists() {
    var now = Date.now(), out = { seenL: [], seenM: [] };
    G.lines.forEach(function (l, i) { if (seen.l[l.id] && now - seen.l[l.id] < NIGHT) out.seenL.push(i); });
    G.manners.forEach(function (m, i) { if (seen.m[m.id] && now - seen.m[m.id] < NIGHT) out.seenM.push(i); });
    return out;
  }

  // ---------------------------------------------------------------- render ----
  function render() {
    if (!party) return;
    view = party.view(); b = view.board; me = view.me;
    if (keeper) keeper.step();
    if (!b || b.phase === 'lobby') { show('lobby'); renderLobby(); }
    else if (b.phase === 'over') { show('over'); renderOver(); }
    else { show('play'); renderPlay(); }
    UI.top(mem.screen + (b ? b.phase + (b.turn ? b.turn.key : '') : ''), [document.querySelector('main')]);
    renderAlarm();
    tidySheet();
    strip();
  }
  function clockOn() { return !!(b && b.turn && (b.phase === 'best' || (b.phase === 'encore' && b.best.on) || (!b.turn.done && (b.phase === 'ready' || b.phase === 'speak' || b.phase === 'vote')))); }
  // Is there something this player has to do now, against a clock?
  function duty() {
    if (!b || !b.turn) return false;
    if (b.phase === 'encore') return b.best.on && b.best.win.indexOf(me) >= 0;
    if (b.turn.sp === me && !b.turn.done) return b.phase === 'ready' || b.phase === 'speak';
    return !keeper.cannotVote() || !keeper.cannotBest();
  }
  // An open menu never lies over the game: it closes when the phase changes, the question about ending the game
  // when it is this player's turn to do something.
  function sheetKey() { return b ? b.phase + (b.turn ? b.turn.key : '') : ''; }
  function tidySheet() {
    if (!mem.sheet) return;
    if (mem.sheet !== 'ask' ? mem.sheet !== sheetKey() : duty() || !b || b.phase === 'over' || b.phase === 'lobby') UI.closeSheet();
  }
  // the time the ring shows: for the picks it ends a little before the scorekeeper closes them (see game.js)
  function shownLeft() { return b.phase === 'vote' || b.phase === 'best' ? keeper.voteLeft() : party.msLeft(); }
  function shownTotal() { return b.phase === 'vote' ? G.MS.vote : b.phase === 'best' ? G.MS.best : view.clockMs; }
  // The strip (a phone in a meeting before Full screen, where the faces are). The whole game can be played in it:
  // a listener gets the cards themselves (class sis-cards, see style.css), everybody else one line and one button.
  function quote() { return G.lines[b.line] ? G.lines[b.line].t : ''; }
  function said() { if (keeper.said()) { play('tap'); render(); } }
  function strip() {
    var on = clockOn(), sub = $('barSub').textContent, t = b && b.turn, ph = b && b.phase, who = $('barTitle').textContent + (sub ? ' \u00b7 ' + sub : ''), todo = mem.nowText, choice = null, m, cards = false;
    var done = { label: T('play.said'), onTap: said };
    if (mem.screen === 'lobby') {
      if (b && !$('startBtn').disabled) { todo = T('mic.on'); choice = [{ label: T('lobby.start'), onTap: start }]; }
    } else if (ph === 'over') {
      who = $('winner').textContent || who;
      todo = Party.scores.rank(b.scores, Object.keys(b.scores)).map(function (r) { return r.rank + '. ' + name(r.id) + ' ' + r.pts; }).join(' \u00b7 ');
      if (!$('againBtn').disabled) choice = [{ label: T('over.again'), onTap: again }];
    } else if (t && ph === 'best') cards = true;
    else if (t && ph === 'encore') {
      if (b.best.on) who = T(allTied(b.best) ? 'encore.all' : b.best.win.length > 1 ? 'encore.tie' : 'encore.who', { names: names(b.best.win) });
      if (duty()) { todo = T('strip.encore', { line: quote(), manner: G.manners[freeManners()[0]].t }); if (keeper.canSay()) choice = [done]; }
    } else if (t && !t.done && t.sp === me) {
      m = keeper.manner();
      if (m >= 0 && (ph === 'ready' || ph === 'speak')) {
        if (ph === 'ready') who = T('mic.ask');
        todo = T('strip.like', { line: quote(), manner: G.manners[m].t });
        if (ph === 'ready') choice = [{ label: T('play.go'), onTap: go }]; else if (keeper.canSay()) choice = [done];
      }
    } else if (t && t.done && t.end === 'ok') todo = T('strip.was', { name: name(t.sp), manner: G.manners[t.m].t }) + ' ' + stripResult(t);
    else if (t && !t.done && ph !== 'few') cards = true;
    document.body.classList.toggle('sis-cards', cards);
    document.body.classList.toggle('sis-play', mem.screen === 'play' && ph !== 'few');
    UI.strip({ who: who, todo: todo, msLeft: on ? shownLeft() : 0, msTotal: on ? shownTotal() : 0, choice: choice, open: false });
  }
  // the end of a turn in words: there is no marked card in the strip
  function stripResult(t) {
    if (t.sp === me || t.right.indexOf(me) >= 0 || keeper.lostPick()) return mem.nowText;
    return t.open[me] ? T('strip.wrong', { manner: G.manners[t.open[me].m].t }) : t.ls.indexOf(me) >= 0 ? T('strip.none') : '';
  }
  function allTied(e) { return e.win.length > 1 && e.win.length === e.cards.length; }      // as many votes for everybody: no points
  function freeManners() { return b.board.filter(function (m) { return b.gone.indexOf(m) < 0; }); }
  function renderAlarm() {
    var w = keeper ? keeper.warn : '', el = $('alarm'), s = '';
    if (w === 'score' || w === 'log') s = T('warn.score', { name: name(view.scorekeeper) });
    else if (w === 'check') s = T('warn.check');
    else if (w === 'vote') s = T('warn.vote');
    else if (w === 'swap') s = T('warn.swap', { name: name(view.scorekeeper) });
    else if (w === 'redo') s = T('warn.redo', { name: name(view.scorekeeper) });
    else if (w === 'seed') s = T('warn.seed');
    el.hidden = !s;
    if (s) { text(el, '\u26A0 ' + s); once('warn' + w + (b ? b.gid : ''), function () { play('bad'); }); }
  }

  // ---- the table before a game ----
  function renderLobby() {
    var ps = (view && view.players) || [], here = ps.filter(function (p) { return p.here; }), n = here.length, cfg = b ? b.cfg : G.init().cfg;
    text($('barTitle'), T('app.title')); text($('barSub'), b ? T('lobby.people', { n: ps.length }) : '');
    ring.set(0, 0);
    Array.prototype.forEach.call($('roundSeg').querySelectorAll('button'), function (x) {
      var on = String(cfg.rounds) === x.getAttribute('data-v');
      x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false');
      x.disabled = !(b && view.seated);      // no live button before the table is read: a tap would do nothing
    });
    UI.chips($('lobbyChips'), ps.map(function (p) { return { id: p.id, name: p.name, me: p.me, here: p.here }; }));
    var best = n >= 6 ? T('lobby.heats', { n: Math.min(n, G.MAX) }) : n === G.MIN ? T('lobby.best') : '';
    $('bestWith').hidden = !best; text($('bestWith'), best);
    var foreign = Party.lang() !== 'en';
    $('english').hidden = !foreign; text($('english'), foreign ? T('lobby.english') : '');
    $('startBtn').disabled = !(b && view.seated && n >= G.MIN);
    var stay = ps.length >= 2 ? party.sharerLine() : '';
    $('sharerLine').hidden = !stay; text($('sharerLine'), stay);
    if (paintSeat) paintSeat();
    if (!party.ok) setNow(T('party.needsNewer'), 'calm');
    else if (!b) setNow(T('party.setting'), 'calm');
    else if (!view.seated) setNow(T(ps.length >= G.MAX ? 'party.watching' : 'party.youWatch'), 'calm');
    else if (n < G.MIN) setNow(T('party.needs', { n: G.MIN - n }), 'calm');
    else setNow(T('now.start'), '');
  }

  // ---- a turn ----
  function renderPlay() {
    var t = b.turn, two = (b.heats || []).length === 2;
    text($('barTitle'), two ? T('bar.heat', { n: b.round, of: b.total, h: b.heat + 1 }) : T('bar.round', { n: b.round, of: b.total }));
    var line = G.lines[b.line];
    text($('line'), line ? line.t : '');
    $('few').hidden = b.phase !== 'few';
    $('lineBox').hidden = b.phase === 'few';
    renderScores();
    $('best').hidden = true; $('encore').hidden = true; $('lateNote').hidden = true;
    if (b.phase === 'few' || !t) {
      text($('barSub'), '');
      $('secret').hidden = true; $('board').hidden = true; $('order').hidden = true;
      $('finishBtn').hidden = !(view.seated && b.players.indexOf(me) >= 0);
      if (paintSeat) paintSeat();
      $('fewSeat').hidden = view.seated || !me;      // a watcher can be the third player
      setNow(T('now.few'), 'calm');
      return;
    }
    noteSeen();
    if (b.best) { renderBest(b.best); return; }
    var sp = t.sp, mine = sp === me, listening = t.ls.indexOf(me) >= 0 && view.seated, ph = b.phase, who = name(sp);
    text($('barSub'), mine ? T('bar.youSpeak') : T('bar.speaks', { name: who }));
    renderOrder(t);
    // the speaker's own card
    var lost = keeper.lost(), secret = mine && !t.done && !lost, manner = secret ? keeper.manner() : -1;
    $('secret').hidden = !secret;
    $('secret').className = ph === 'speak' ? 'live' : '';
    if (secret) {
      text($('saidBtn'), T(keeper.canSay() ? 'play.said' : 'play.saying'));
      text($('manner'), manner >= 0 ? G.manners[manner].t : T('play.wait'));
      $('goBtn').hidden = ph !== 'ready' || manner < 0;
      $('saidBtn').hidden = ph !== 'speak';
      $('saidBtn').disabled = !keeper.canSay();       // it stands where "I am ready" stood: not for a double tap
      $('micAsk').hidden = !(ph === 'deal' || ph === 'ready');
      $('tip').hidden = !(ph === 'deal' || ph === 'ready');
    }
    $('board').hidden = secret;
    $('order').hidden = false;
    $('lateNote').hidden = mine || listening || !view.seated;
    if (!secret) renderBoard(t, listening);
    $('play').className = 'ph-' + ph + (mine ? ' mine' : '') + (secret ? ' solo' : '') + (b.players.length > 5 ? ' crowd' : '') + (t.done ? ' done' : '');

    // the one line, and the sounds
    var small = UI.isStrip(), voted = keeper.myVote() >= 0, nv = Object.keys(t.votes).length;
    if (lost || (mine && t.end === 'forfeit')) setNow(T('now.lost'), 'calm');
    else if (t.done) {
      if (t.end !== 'ok') setNow(T('now.end.' + t.end, { name: who }), 'calm');
      else if (mine) { setNow(T('now.show.me', { n: t.right.length }), t.right.length ? 'good' : 'calm'); once('rs' + t.key, function () { play(t.right.length ? 'good' : 'reveal'); }); }
      else if (t.right.indexOf(me) >= 0) { setNow(T(t.right[0] === me ? 'now.show.first' : 'now.show.right'), 'good'); once('rs' + t.key, function () { play('good'); }); }
      else if (t.open[me]) { setNow(T('now.show.wrong'), 'bad'); once('rs' + t.key, function () { play('bad'); }); }
      else { setNow(keeper.lostPick() ? T('now.lostPick') : listening ? T('now.show.none', { name: who }) : T('now.show.other', { name: who }), 'calm'); once('rs' + t.key, function () { play('reveal'); }); }
    } else if (mine) {
      if (ph === 'deal') setNow(T('now.deal.me'), 'mine');
      else if (ph === 'ready') { setNow(T('now.ready.me'), 'mine'); once('rd' + t.key, function () { play('start'); }); }
      else if (ph === 'speak') { setNow(T('now.speak.me'), 'mine'); once('sp' + t.key, function () { play('pop'); }); }
      else if (ph === 'vote') setNow(T('now.vote.me', { n: nv, of: t.ls.length }), 'calm');
      else setNow(T('now.open'), 'calm');
    } else if (!listening) {
      if (ph === 'vote') setNow(view.seated ? T('now.late') : T('now.vote.wait'), 'calm');
      else setNow(view.seated ? T('now.late') : T('party.youWatch'), 'calm');
    } else if (ph === 'deal') setNow(T('now.deal', { name: who }), 'calm');
    else if (ph === 'ready') setNow(T('now.ready', { name: who }), 'calm');
    else if (ph === 'speak') { setNow(T('now.speak', { name: who }), 'listen'); once('sp' + t.key, function () { play('pop'); }); }
    else if (ph === 'vote') { if (keeper.lostPick()) setNow(T('now.lostPick'), 'calm'); else if (voted || t.votes[me]) setNow(T('now.voted'), 'calm'); else if (keeper.cannotVote() === 'time') setNow(T('now.open'), 'calm'); else { setNow(T(small ? 'strip.vote' : 'now.vote', { name: who }), ''); once('vt' + t.key, function () { play('start'); }); } }
    else setNow(T('now.open'), 'calm');
  }
  // ---- after the last speaker: who said it best? then the encore ----
  function renderBest(e) {
    var enc = b.phase === 'encore', can = !keeper.cannotBest(), my = keeper.myBest(), j = enc ? G.judgeBest(e) : null, won = enc && e.win.indexOf(me) >= 0;
    text($('barSub'), T(enc ? 'encore.title' : 'best.label'));
    $('secret').hidden = true; $('board').hidden = true; $('order').hidden = true; $('best').hidden = false;
    $('play').className = 'ph-' + b.phase + (b.players.length > 5 ? ' crowd' : '');
    $('best').className = (can ? 'open' : 'shut') + (enc ? ' counted' : '') + ' n' + e.cards.length;
    html($('best'), e.cards.map(function (c) {
      var id = c[0], mine = id === me, star = enc && e.win.indexOf(id) >= 0, tags = '', cls = 'perf' + (star ? ' star' : '') + (my === id ? ' mine' : '');
      if (mine) tags += '<span class="tagline">' + esc(T('best.you')) + '</span>';
      if (my === id) tags += '<span class="tagline"><span aria-hidden="true">\u2714</span> ' + esc(T('best.yours')) + '</span>';
      if (enc) tags += '<span class="tagline votes">' + (star ? '<span aria-hidden="true">\u2605</span> ' : '') + esc(T('best.votes', { n: j.by[id].length })) + '</span>';
      return '<button type="button" class="' + cls + '" data-w="' + esc(id) + '"' + (!can || mine ? ' aria-disabled="true"' : '') + (my === id ? ' aria-pressed="true"' : '') + '><b class="pn">' + esc(name(id)) + '</b><span class="mn">' + esc(G.manners[c[1]].t) + '</span>' + tags + '</button>';
    }).join(''));
    if (!enc) {
      if (can) { setNow(T('now.best'), ''); once('be' + e.key, function () { play('start'); }); }
      else if (my) setNow(T('now.voted'), 'calm');
      else if (b.phase === 'best' && e.ls.indexOf(me) < 0) setNow(T('now.best.wait'), 'calm');
      else setNow(T('now.best.count'), 'calm');
      return;
    }
    var who = names(e.win);
    $('encore').hidden = !e.on;
    if (e.on) {
      $('encore').className = won ? 'live' : '';
      text($('encoreWho'), T(allTied(e) ? 'encore.all' : e.win.length > 1 ? 'encore.tie' : 'encore.who', { names: who }));
      $('encoreHow').hidden = $('encoreList').hidden = $('encoreBtn').hidden = !won;
      $('encoreBtn').disabled = !keeper.canSay(); text($('encoreBtn'), T(e.said.indexOf(me) >= 0 || keeper.canSay() ? 'play.said' : 'play.saying'));
      text($('encoreList'), T('encore.ideas', { list: freeManners().slice(0, 3).map(function (m) { return G.manners[m].t; }).join('; ') }));
    }
    if (!e.win.length) setNow(T('now.best.none'), 'calm');
    else if (!e.on) setNow(T('now.best.gone', { names: who }), 'calm');
    else if (won) setNow(T(e.said.indexOf(me) >= 0 ? 'now.encore.done' : e.win.length > 1 ? 'now.encore.us' : 'now.encore.me'), 'mine');
    else setNow(T('now.encore', { names: who }), 'listen');
    if (e.win.length) once('en' + e.key, function () { play(won ? 'win' : 'reveal'); if (e.on) Party.confetti({ colors: ['#ff7a3c', '#53e0b4', '#ffd451', '#ff4f8b', '#fff4dc'], count: 40 }); });
  }
  function renderOrder(t) {
    var order = b.heats[b.heat] || [], out = order.map(function (id, i) {
      var st = i < b.at || (i === b.at && t.done) ? 'done' : i === b.at ? 'now' : 'next';
      var glyph = st === 'done' ? '\u2713' : st === 'now' ? '\u25B6' : String(i + 1);
      return '<span role="listitem" class="sp ' + st + (id === me ? ' me' : '') + '"><i aria-hidden="true">' + glyph + '</i> ' + esc(name(id)) + (id === me ? ' <small>' + esc(T('party.you')) + '</small>' : '') + '</span>';
    }).join('');
    html($('order'), out);
  }
  function renderBoard(t, listening) {
    var can = listening && !keeper.cannotVote(), pick = keeper.myVote(), shown = t.done && t.end === 'ok', who = name(t.sp), told = {};
    (b.told || []).forEach(function (x) { told[x[1]] = x[0]; });
    var out = b.board.map(function (m, i) {
      var mn = G.manners[m], isTrue = shown && t.m === m, gone = !isTrue && told[m] != null, cls = 'card', tags = '', pickers = [];
      if (gone) { cls += ' gone'; tags += '<span class="tagline"><span aria-hidden="true">\u2715</span> ' + esc(T('card.gone', { name: name(told[m]) })) + '</span>'; }
      if (isTrue) { cls += ' true'; tags += '<span class="tagline star"><span aria-hidden="true">\u2605</span> ' + esc(T('card.true', { name: who })) + '</span>'; }
      if (pick === m && !gone) { cls += ' mine'; if (!shown) tags += '<span class="tagline"><span aria-hidden="true">\u2714</span> ' + esc(T('card.yours')) + '</span>'; }
      if (shown) t.ls.forEach(function (id) { if (t.open[id] && t.open[id].m === m) pickers.push(id); });
      if (pickers.length) tags += '<span class="who">' + pickers.map(function (id) {
        return '<span class="pk' + (isTrue ? ' ok' : ' no') + (id === me ? ' me' : '') + '"><span aria-hidden="true">' + (isTrue ? '\u2713' : '\u2717') + '</span> ' + esc(name(id)) + (isTrue && id === t.right[0] ? ' <b>' + esc(T('card.first')) + '</b>' : '') + '</span>';
      }).join('') + '</span>';
      var off = !can || gone;
      return '<button type="button" class="' + cls + '" data-m="' + m + '"' + (off ? ' aria-disabled="true"' : '') + (pick === m ? ' aria-pressed="true"' : '') +
        ' aria-label="' + esc(T('card.pick', { letter: LETTERS.charAt(i), manner: mn.t })) + '"><span class="ltr" aria-hidden="true">' + LETTERS.charAt(i) + '</span><span class="txt"><span class="mn">' + esc(mn.t) + '</span>' + tags + '</span></button>';
    }).join('');
    $('board').className = (can ? 'open' : 'shut') + (shown ? ' shown' : '') + ' n' + b.board.length;
    html($('board'), out);
  }
  function renderScores(host) {
    var ids = b.players.slice();
    UI.chips(host || $('scores'), ids.map(function (id) {
      var p = (view.players || []).filter(function (x) { return x.id === id; })[0];
      return { id: id, name: name(id), me: id === me, here: p ? p.here : false, pts: b.scores[id] || 0 };
    }));
  }

  // ---- the final score ----
  function renderOver() {
    var ids = b.players.slice(), k;
    for (k in b.scores) if (ids.indexOf(k) < 0) ids.push(k);
    var rank = Party.scores.rank(b.scores, ids), top = rank.filter(function (r) { return r.rank === 1; }).map(function (r) { return r.id; });
    text($('barTitle'), T('bar.final')); text($('barSub'), '');
    ring.set(0, 0);
    text($('winner'), !rank.length ? '' : top.length === 1 ? T('over.wins', { name: name(top[0]) }) : T('over.tie', { names: names(top) }));
    $('standings').className = rank.length > 4 ? 'many' : '';
    $('standings').style.setProperty('--rows', Math.ceil(rank.length / 2));
    html($('standings'), rank.map(function (r) {
      return '<li class="' + (r.rank === 1 ? 'first' : '') + (r.id === me ? ' me' : '') + '"><span class="rk">' + r.rank + '.</span><span class="nm">' + esc(name(r.id)) + (r.id === me ? ' <small>' + esc(T('party.you')) + '</small>' : '') +
        '</span><b>' + esc(T('over.pts', { n: r.pts })) + '</b></li>';
    }).join(''));
    var aw = G.awards(b), out = '', perf = [];
    function award(icon, title, note) { out += '<div class="award"><span class="ic" aria-hidden="true">' + icon + '</span><div><b>' + esc(title) + '</b><span>' + esc(note) + '</span></div></div>'; }
    aw.best.forEach(function (h) { h.cards.forEach(function (c) { perf.push([h, c]); }); });
    if (perf.length) {
      out += '<div class="award top"><span class="ic" aria-hidden="true">\uD83C\uDFA4</span><div><b>' + esc(T('award.best')) + ' <small>' + esc(T('best.votes', { n: perf[0][0].n })) + '</small></b>' +
        perf.slice(0, 2).map(function (x) { return '<span>' + esc(T('award.best.note', { name: name(x[1][0]), line: G.lines[x[0].line].t, manner: G.manners[x[1][1]].t })) + '</span>'; }).join('') +
        (perf.length > 2 ? '<span>' + esc(T('award.best.more', { n: perf.length - 2 })) + '</span>' : '') + '</div></div>';
    }
    if (aw.ear) award('\uD83D\uDC42', T('award.ear'), T('award.ear.note', { names: names(aw.ear.ids), n: aw.ear.n }));
    if (aw.mystery) award('\uD83C\uDFAD', T('award.mystery'), T(aw.mystery.got ? 'award.mystery.note' : 'award.mystery.zero', { names: names(aw.mystery.ids), got: aw.mystery.got, of: aw.mystery.of }));
    else if (aw.book) award('\uD83D\uDCD6', T('award.book'), T('award.book.note', { names: names(aw.book.ids), got: aw.book.got, of: aw.book.of }));
    html($('awards'), out);
    $('againBtn').disabled = !(view.seated && view.players.filter(function (p) { return p.here; }).length >= G.MIN);
    if (paintSeat) paintSeat();
    setNow(view.seated ? T('now.over') : T('party.youWatch'), 'calm');
    if (mem.overGid !== b.gid) { mem.overGid = b.gid; mem.overAt = Date.now(); play('win'); Party.confetti({ colors: ['#ff7a3c', '#53e0b4', '#ffd451', '#ff4f8b', '#fff4dc'] }); }
  }

  // ---------------------------------------------------------------- the loop and the wiring ----
  function loop() {
    if (!party || !party.ok) return;
    view = party.view(); b = view.board;
    var before = mem.did;
    keeper.step();
    mem.did = keeper.manner() + '|' + keeper.warn + '|' + keeper.cannotVote() + '|' + keeper.canSay() + '|' + keeper.lost() + '|' + keeper.cannotBest();
    if (mem.did !== before) render();
    var on = clockOn(), left = on ? shownLeft() : 0;
    ring.set(left, on ? shownTotal() : 0);
    // the last three seconds of the speaker's own time tick quietly
    if (on && b.phase === 'speak' && b.turn.sp === view.me && left <= 3200 && left > 0) { var s = Math.ceil(left / 1000); if (s !== mem.tick) { mem.tick = s; play('tick'); } }
    strip();
  }
  function sheet(kind, o) { UI.sheet(Object.assign({ onClose: function () { mem.sheet = ''; } }, o)); mem.sheet = kind; }
  function menu() {
    var box = UI.el('div', 'menu');
    box.appendChild(UI.el('p', '', view.scorekeeper === me ? T('menu.skMe') : T('menu.sk', { name: name(view.scorekeeper) })));
    if (b && b.players.length && b.phase !== 'over') { var sc = UI.el('div'); renderScores(sc); box.appendChild(sc); }
    var seat = UI.el('button', 'pk-btn'); seat.id = 'menuSeat';
    UI.seatButton(seat, party, function () { UI.closeSheet(); });
    box.appendChild(seat);
    if (b && b.phase !== 'over' && (b.players || []).indexOf(me) >= 0 && view.seated) {
      var end = UI.el('button', 'pk-btn apart', T('menu.end')); end.type = 'button'; end.id = 'endBtn';
      end.onclick = function () {
        sheet('ask', { title: T('end.ask'), body: T('end.note'), actions: [
          { label: T('end.no'), primary: true, id: 'endNo' },
          { label: T('end.yes'), id: 'endYes', onTap: function () { send({ t: 'end' }); } }] });
      };
      box.appendChild(end);
    }
    sheet(sheetKey(), { title: T('menu.label'), body: box });
  }
  // the final screen may come up under a finger that was still tapping: the first moment does not start a new game
  function again() { if (Date.now() - mem.overAt > 1000) start(); }
  function go() { play('tap'); keeper.go(); }
  function start() { play('start'); send(Object.assign({ t: 'start' }, seenLists())); }
  function savePrefs(m) { prefs.muted = m; if (saveDb) saveDb.put(prefs).catch(function () {}); }
  function wire() {
    ring = UI.ring($('ring'));
    UI.muteButton($('muteBtn'), savePrefs);
    $('roundSeg').addEventListener('click', function (e) {
      var t = e.target.closest('button[data-v]'); if (!t || !b) return;
      play('tap'); send({ t: 'cfg', k: 'rounds', v: parseInt(t.getAttribute('data-v'), 10) });
    });
    var seatA = UI.seatButton($('seatBtn'), party), seatB = UI.seatButton($('overSeat'), party), seatC = UI.seatButton($('fewSeat'), party);
    paintSeat = function () { seatA(); seatB(); seatC(); };
    $('startBtn').onclick = start;
    $('againBtn').onclick = again;
    $('lobbyBtn').onclick = function () { send({ t: 'lobby' }); };
    $('finishBtn').onclick = function () { send({ t: 'end' }); };
    $('menuBtn').onclick = menu;
    $('goBtn').onclick = go;
    $('saidBtn').onclick = said;
    $('encoreBtn').onclick = said;
    $('best').addEventListener('click', function (e) {
      var t = e.target.closest('button.perf'); if (!t || t.getAttribute('aria-disabled') === 'true') return;
      if (keeper.voteBest(t.getAttribute('data-w'))) { play('tap'); render(); }
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') UI.closeSheet(); });
    $('board').addEventListener('click', function (e) {
      var t = e.target.closest('button.card'); if (!t || t.getAttribute('aria-disabled') === 'true') return;
      if (keeper.vote(parseInt(t.getAttribute('data-m'), 10))) { play('tap'); render(); }
    });
    window.addEventListener('resize', render);
    if (window.gifos && gifos.onBack) gifos.onBack(function () { UI.closeSheet(); });
    if (window.gifos && gifos.onLocaleChange) gifos.onLocaleChange(function () { Party.applyI18n(document); $('board').__h = null; $('best').__h = null; $('order').__h = null; $('standings').__h = null; $('awards').__h = null; render(); });
  }
  function loadSaved() {
    try { saveDb = window.gifos ? gifos.db('save') : null; } catch (e) { saveDb = null; }
    if (!saveDb) return;
    saveDb.get('prefs').then(function (row) { if (row) { prefs = row; Party.sound.muted = !!row.muted; UI.muteButton($('muteBtn'), savePrefs); } }).catch(function () {});
    saveDb.get('seen').then(function (row) { if (row && row.l && row.m) { var k; for (k in row.l) if (!seen.l[k]) seen.l[k] = row.l[k]; for (k in row.m) if (!seen.m[k]) seen.m[k] = row.m[k]; } }).catch(function () {});
  }

  var ready = (window.gifos && gifos.i18n && gifos.i18n.load) ? gifos.i18n.load().catch(function () {}) : Promise.resolve();
  ready.then(function () {
    Party.applyI18n(document);
    party = Party.start({ game: G, main: 'table', onChange: function () { if (ring) render(); }, mine: function () { return keeper ? keeper.mine() : null; } });
    keeper = new G.Keeper(party);
    wire();
    loadSaved();
    render();
    if (party.ok) setInterval(loop, 200);
  });
})();
