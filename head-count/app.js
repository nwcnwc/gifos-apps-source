// Head Count screens. The rules are in game.js, the secret-keeping in secret.js, the table (who plays, who
// keeps score, signed rows) in party-kit. This file only draws what the board says and sends what the
// person does.
//
// Shared rows this app writes (each person writes only their own):
//   table  key / intents / the board (party-kit)
//   stage  'mid:<id>' the id this person has in the meeting, so the table can ask the meeting to put the
//          storyteller on the Stage
// Kept in the file (private): the sound switch, and which statements this device showed tonight.
(function () {
  'use strict';
  var HC = window.HC, Party = window.Party, UI = Party.ui, T = Party.t, esc = UI.esc;
  var $ = function (id) { return document.getElementById(id); };
  var NIGHT_MS = 18 * 3600 * 1000;
  var party = null, keeper = null, view = null, b = null, me = null, ring = null, paintSeat = null;
  var saveDb = null, prefs = { id: 'prefs', muted: false }, seen = { id: 'seen', at: {} }, saveLoaded = false;
  var mem = { screen: '', now: '', once: {}, rstage: -1, seenSent: false, html: {}, lastTick: -1, overGid: -1, step: null, menu: null, own: null, ownText: '' };
  var stage = { on: false, me: '', staged: [], want: '|', pub: '', since: 0 };

  function name(id) {
    var i, ps = (view && view.players) || [];
    for (i = 0; i < ps.length; i++) if (ps[i].id === id && ps[i].name) return ps[i].name;
    return (b && b.names && b.names[id]) || T('party.someone');
  }
  function isHere(id) {
    var i, ps = (view && view.players) || [];
    for (i = 0; i < ps.length; i++) if (ps[i].id === id) return !!ps[i].here;
    return false;
  }
  function play(s) { Party.sound.play(s); }
  function once(key, fn) { if (mem.once[key]) return; mem.once[key] = 1; fn(); }
  function send(e) { if (party) party.send(e); }
  function has(list, id) { return !!list && list.indexOf(id) >= 0; }
  function dealt() { return !!(b && keeper && keeper.dealt()); }
  function playing() { return !!b && b.phase !== 'lobby' && b.phase !== 'over'; }
  // Set a block's markup only when it changed, so a button is never replaced under a finger.
  function html(el, s) { if (mem.html[el.id] !== s) { mem.html[el.id] = s; el.innerHTML = s; return true; } return false; }

  function phoneFull() { return document.documentElement.hasAttribute('data-compact') && !UI.isStrip() && window.innerWidth < 600; }
  function names(ids) {
    var list = ids.map(name);
    try { return new Intl.ListFormat(Party.lang(), { type: 'conjunction' }).format(list); } catch (e) { return list.join(', '); }
  }
  // How many heads go in a row, so that no row holds a single straggler and the heads are as big as the room allows.
  function headCols(n) {
    var w = window.innerWidth, h = window.innerHeight;
    if (w >= 820) return n <= 4 ? 2 : n <= 9 ? 3 : 4;
    if (h >= 700) return n <= 4 ? (n === 3 ? 3 : 2) : n <= 6 ? 3 : 4;
    return n <= 6 ? Math.max(3, n) : Math.ceil(n / 2);
  }
  function rowOf(n, most) { return n <= most ? Math.max(1, n) : Math.ceil(n / Math.ceil(n / most)); }
  function setCols(el, n) { if (el.style.getPropertyValue('--hc') !== String(n)) el.style.setProperty('--hc', n); }

  // ---------------------------------------------------------------- pictures ----
  // A chalk head. kind: 'yes' (hand up, tick), 'no' (cross) or '' (plain).
  function headSvg(kind) {
    return '<svg viewBox="0 0 56 64" aria-hidden="true"><g class="chalk">' +
      (kind === 'yes' ? '<path class="arm" d="M43 40 50 12"/><circle class="hand" cx="51" cy="9" r="4"/>' : '') +
      '<circle class="face" cx="26" cy="20" r="13"/><path class="body" d="M4 62c1-17 9-23 22-23s21 6 22 23"/>' +
      (kind === 'yes' ? '<path class="mark" d="M19 20l5 5 9-11"/>' : kind === 'no' ? '<path class="mark" d="M20 14l12 12M32 14 20 26"/>' : '') +
      '</g></svg>';
  }
  // list: [{ id, kind, badge, guess, plus, cls, pts, away }]
  function headsHtml(list) {
    return list.map(function (h) {
      var cls = 'head' + (h.kind ? ' k-' + h.kind : '') + (h.id === me ? ' me' : '') + (h.away ? ' away' : '') + (h.cls ? ' ' + h.cls : '');
      return '<div class="' + cls + '" data-id="' + esc(h.id) + '">' + headSvg(h.kind) +
        '<span class="nm">' + esc(name(h.id)) + '</span>' +
        (h.id === me ? '<i class="tag">' + esc(T('party.you')) + '</i>' : h.away ? '<i class="tag">' + esc(T('party.away')) + '</i>' : '') +
        (h.badge ? '<span class="bd">' + esc(h.badge) + '</span>' : '') +
        (h.guess ? '<span class="gu">' + esc(h.guess) + (h.plus ? ' <b class="plus">' + esc(h.plus) + '</b>' : '') + '</span>' : '') +
        (h.pts != null ? '<b class="sc">' + h.pts + '</b>' : '') + '</div>';
    }).join('');
  }
  // The count as chalk tally marks: four strokes and a slash for every five.
  function tallySvg(n, label) {
    var groups = Math.max(1, Math.ceil(n / 5)), w = groups * 64 + 8, parts = [], i, g, j, x, a, c;
    if (n === 0) parts.push('<ellipse class="tm" cx="36" cy="30" rx="15" ry="22"/>');
    for (i = 0; i < n; i++) {
      g = Math.floor(i / 5); j = i % 5; x = 10 + g * 64;
      a = ((i * 37) % 5) - 2; c = ((i * 53) % 5) - 2;
      if (j < 4) parts.push('<path class="tm" d="M' + (x + 4 + j * 12 + a) + ' 5 ' + (x + 4 + j * 12 + c) + ' 55"/>');
      else parts.push('<path class="tm" d="M' + (x - 6) + ' 46 ' + (x + 48) + ' 13"/>');
    }
    return '<svg id="tally" viewBox="0 0 ' + w + ' 60" style="max-width:' + Math.round(w * 1.5) + 'px" role="img" aria-label="' + esc(label) + '"><g class="chalk">' + parts.join('') + '</g></svg>';
  }

  // ---------------------------------------------------------------- render ----
  function show(screen) {
    if (mem.screen === screen) return;
    mem.screen = screen;
    $('app').setAttribute('data-screen', screen);
    ['lobby', 'play', 'void', 'short', 'over'].forEach(function (s) { $(s).hidden = s !== screen; });
  }
  function setNow(text) {
    var el = $('now');
    mem.now = text || '';
    if (el.textContent !== mem.now) el.textContent = mem.now;
  }
  function watchLine() {
    if (!view.me) return T('party.setting');
    if (!view.seated) return view.players.length >= HC.MAX ? T('party.watching') : T('party.youWatch');
    return T('party.nextRound');
  }
  function render() {
    if (!party) return;
    view = party.view(); b = view.board; me = view.me;
    if (!party.ok) { show('lobby'); setNow(T('party.needsNewer')); $('startBtn').disabled = true; return; }
    if (keeper) keeper.step();
    $('app').setAttribute('data-phase', b ? b.phase : 'boot');
    $('app').classList.toggle('words', Party.lang() !== 'en');
    $('app').classList.toggle('some', ((view.players || []).length || 0) > 4);
    $('app').classList.toggle('many', ((view.players || []).length || 0) > 6);
    $('menuBtn').hidden = !b;
    if (!b) { show('lobby'); renderLobby(); }
    else if (b.phase === 'lobby') { show('lobby'); renderLobby(); }
    else if (b.phase === 'over') { show('over'); renderOver(); }
    else if (b.phase === 'short') { show('short'); renderShort(); }
    else if (b.phase === 'void') { show('void'); renderVoid(); }
    else { show('play'); renderPlay(); }
    renderBar(); renderAlarm(); noteSeen(); sendSeen(); stageWant();
    if (paintSeat) paintSeat();
    sheets(); mini();
  }
  function renderBar() {
    var sub = '';
    if (b && playing()) sub = T('bar.round', { n: b.round, of: b.rounds });
    else if (b && b.phase === 'over') sub = T('bar.final');
    if ($('barSub').textContent !== sub) $('barSub').textContent = sub;
  }
  function renderAlarm() {
    var w = keeper && keeper.warn, el = $('alarm'), text = w ? T('warn.' + w) : '';
    el.hidden = !w;
    if (el.textContent !== text) { el.textContent = text; if (w) play('bad'); }
  }
  function clockOn() { return !!(b && b.clock && b.phase !== 'open' && playing()); }

  // ---- the strip ----
  // On a phone in a meeting the app is a strip 137 px high under the videos, and that is where the faces can be seen.
  // So the whole game is played in it: one line that says what to do, the statement, and the buttons.
  function doBtn(what, label, cls, pressed, off) {
    return '<button type="button" data-do="' + what + '"' + (cls ? ' class="' + cls + '"' : '') + (pressed == null ? '' : ' aria-pressed="' + pressed + '"') + (off ? ' disabled' : '') + '>' + label + '</button>';
  }
  function miniGuess() {
    var max = keeper.answered(), mine = keeper.g, i, s = '', st;
    if (max <= 7) {
      for (i = 0; i <= max; i++) s += doBtn('n:' + i, String(i), 'n', mine === i);
      return '<div class="mrow">' + s + '</div>';
    }
    // more numbers than fit side by side: minus, the number, plus, and OK
    st = mem.step && mem.step.key === b.key ? mem.step : (mem.step = { key: b.key, v: mine == null ? Math.round(max / 2) : mine, moved: false });
    st.v = Math.min(st.v, max);
    return '<div class="mrow">' + doBtn('minus', '\u2212', 'n', null, st.v <= 0) + '<output class="mnum">' + st.v + '</output>' + doBtn('plus', '+', 'n', null, st.v >= max) +
      doBtn('ok', mine === st.v ? '\u2713 ' + st.v : esc(T('strip.ok')), 'ok', mine === st.v) + '</div>';
  }
  function mini() {
    var bad = !!(keeper && keeper.warn && UI.isStrip()), wl = bad ? T('strip.warn') : '';
    $('miniWarn').hidden = !bad;
    if ($('miniWarn').textContent !== wl) $('miniWarn').textContent = wl;
    if (!UI.isStrip()) { if (mem.html.miniAct) { html($('miniAct'), ''); } return; }
    var top = mem.now, say = HC.text(b), act = '', ph = b ? b.phase : 'boot', d = dealt(), quote = true, r = b && b.res, rs, up, n;
    if (!b || ph === 'lobby') {
      quote = false; say = T('lobby.pitch');
      act = '<span class="mnote">' + esc(T('strip.faces')) + '</span>' + (b && !view.seated ? doBtn('sit', esc(T('party.sit')), 'pri') : doBtn('start', esc(T('lobby.start')), 'pri', null, $('startBtn').disabled));
    } else if (ph === 'answer' && d) {
      if (keeper.a === null) top = T('strip.ask');
      act = doBtn('yes', '\u2713 ' + esc(T('ans.yes')), 'yes', keeper.a === 1) + doBtn('no', '\u2715 ' + esc(T('ans.no')), 'no', keeper.a === 0);
    } else if (ph === 'guess' && d) {
      if (keeper.g === null) top = T(keeper.taken().a === null ? 'strip.noAns' : 'strip.guess');
      act = miniGuess();
    } else if (ph === 'reveal') {
      up = reveal(); rs = up.s;
      n = rs ? r.count : up.up;
      act = '<b class="mcount">' + n + '</b><span class="mnote">' + (r.count || !rs ? esc(names(r.yes.slice(0, n))) : esc(T('rev.count', { n: 0 }))) + (rs >= 2 ? '<br>' + esc(spotOn(r)) : '') + '</span>';
    } else if (ph === 'pick' && d) {
      var c = r.yes.filter(function (id) { return has(b.players, id) && id !== me; }), my = b.votes[me];
      act = '<div class="mrow picks" style="--mc:' + (c.length <= 4 ? Math.max(1, c.length) : Math.ceil(c.length / 2)) + '">' + c.map(function (id) {
        return doBtn('p:' + esc(id), (my === id ? '\u2713 ' : '') + '<span>' + esc(name(id)) + '</span>', 'n', my === id);
      }).join('') + '</div>';
      top = my ? T('pick.done') : T('pick.ask');
    } else if (ph === 'story' && d) {
      act = b.teller === me ? doBtn('pass', esc(T('story.pass')), '') + doBtn('done', esc(T('story.done')), 'pri')
        : '<span class="mnote">' + esc(stageLine()) + '</span>' + doBtn('more', esc(b.more ? T('story.moreDone') : T('story.more')), 'pri', null, b.more);
      if (b.teller === me) top = T('story.yours');
    } else if (ph === 'void') {
      quote = false; say = b.clock ? T('void.soon') : T('void.wait');
      if (!b.clock && view.seated) act = doBtn('go', esc(T('void.go')), 'pri');
    } else if (ph === 'short') {
      quote = false; say = T('short.body');
      if (view.seated) act = doBtn('end', esc(T('short.end')), '');
    } else if (ph === 'over') {
      quote = false;
      say = Party.scores.rank(b.scores, Object.keys(b.scores)).slice(0, 4).map(function (x) { return x.rank + '. ' + name(x.id) + ' ' + x.pts; }).join('  \u00b7  ');
      act = '<span class="mnote">' + esc(T('strip.full')) + '</span>' + (view.seated ? doBtn('start', esc(T('over.again')), 'pri', null, $('againBtn').disabled) : doBtn('sit', esc(T('party.sit')), 'pri'));
    } else if (!d && (ph === 'answer' || ph === 'guess')) act = '<span class="mnote">' + esc(T('faces.late')) + '</span>';
    if ($('miniTop').firstChild.textContent !== top) $('miniTop').firstChild.textContent = top;
    var sec = clockOn() ? String(Math.ceil(party.msLeft() / 1000)) : '';
    if ($('miniSec').textContent !== sec) $('miniSec').textContent = sec;
    $('miniSec').className = sec && +sec <= 5 ? 'low' : '';
    if ($('miniSay').textContent !== say) $('miniSay').textContent = say;
    $('miniSay').className = quote && say ? 'q' : '';
    $('mini').className = (ph === 'pick' && d && c.length > 4 ? 'two' : '') + (bad ? ' bad' : '');
    html($('miniAct'), act);
  }
  function onMini(e) {
    var t = e.target.closest ? e.target.closest('button') : null, w, st = mem.step;
    if (!t || t.disabled || !b) return;
    w = t.getAttribute('data-do');
    if (w === 'yes' || w === 'no') answer(w === 'yes');
    else if (w.indexOf('n:') === 0) guess(+w.slice(2));
    else if (w === 'minus' || w === 'plus') { if (st) { st.v += w === 'plus' ? 1 : -1; st.moved = true; play('tap'); mini(); } }
    else if (w === 'ok') { if (st) guess(st.v); }
    else if (w.indexOf('p:') === 0) { play('tap'); send({ t: 'vote', k: b.key, to: w.slice(2) }); }
    else if (w === 'pass' || w === 'done' || w === 'more') { play('tap'); send({ t: w, k: b.key }); }
    else if (w === 'start') { play('start'); send({ t: 'start' }); }
    else if (w === 'go' || w === 'end') send({ t: w });
    else if (w === 'sit') party.sit();
  }

  // ---- the first screen ----
  function renderLobby() {
    var ps = view.players || [], n = ps.filter(function (p) { return p.here; }).length;
    html($('lobbyHeads'), headsHtml(ps.map(function (p) { return { id: p.id, away: !p.here }; })) +
      (ps.length < HC.MIN ? new Array(HC.MIN - ps.length + 1).join('<div class="head empty">' + headSvg('') + '<span class="nm">?</span></div>') : ''));
    setCols($('lobbyHeads'), rowOf(Math.max(HC.MIN, ps.length), window.innerHeight >= 700 ? 5 : 6));
    $('startBtn').disabled = !b || !view.seated || n < HC.MIN;
    $('startBtn').hidden = !!b && !view.seated;
    var best = $('bestLine'), eng = $('englishLine'), sh = $('sharerLine'), line = party.sharerLine();
    best.hidden = !(n >= HC.MIN && n < HC.BEST);
    if (!best.hidden) best.textContent = T('lobby.best');
    eng.hidden = Party.lang() === 'en';
    if (!eng.hidden) eng.textContent = T('lobby.english');
    n = (b && b.own ? b.own.length : 0);
    $('ownBtn').hidden = !b || !view.seated;
    $('ownLine').hidden = !n;
    if (n) $('ownLine').textContent = T('own.count', { n: n });
    n = ps.filter(function (p) { return p.here; }).length;
    sh.hidden = !line; if (line && sh.textContent !== line) sh.textContent = line;
    if (!b) setNow(T('party.setting'));
    else if (!view.seated) setNow(watchLine());
    else if (n < HC.MIN) setNow(T('party.needs', { n: HC.MIN - n }));
    else setNow(T('lobby.now'));
  }

  // ---- one round ----
  // The reveal: the hands go up one after the other while the tally is chalked (s 0), then the count stands and
  // everybody else is shown (s 1), then what each person guessed, and the points (s 2). up: hands that are up.
  function reveal() {
    var n = b.res ? b.res.count : 0, gap, t0 = 800, t1, el;
    if (b.phase !== 'reveal') return { up: n, s: 2 };
    gap = n ? Math.min(560, 3300 / n) : 0; t1 = n ? t0 + gap * (n - 1) + 500 : 1200;
    el = (view.clockMs || HC.MS.reveal) - party.msLeft();
    return { up: el < t0 ? 0 : Math.min(n, 1 + Math.floor((el - t0) / (gap || 1))), s: el >= t1 + 1000 ? 2 : el >= t1 ? 1 : 0 };
  }
  function revealSig() { var x = reveal(); return x.up + '.' + x.s; }
  function spotOn(r) {
    var ids = Object.keys(r.pts).filter(function (id) { return r.g[id] === r.count && (r.pts[id] | 0) > 0; });
    return ids.length ? T('rev.spot', { names: names(ids) }) : T('rev.spotNone');
  }
  function r0() { return b.res ? reveal() : { up: 0, s: 0 }; }
  function renderPlay() {
    var text = HC.text(b), ph = b.phase, d = dealt(), rv = r0(), rs = rv.s, r = b.res, by = b.sx && r && rs >= 1 ? T('own.by', { name: name(b.sx.by) }) : '';
    mem.rstage = r ? revealSig() : '';
    if ($('stmtBy').textContent !== by) $('stmtBy').textContent = by;
    setCols($('heads'), headCols(b.players.length));
    if ($('stmt').textContent !== text) $('stmt').textContent = text;
    // the heads: who is in, then who said Yes, then the points
    html($('heads'), headsHtml(b.players.map(function (id) {
      var h = { id: id, away: !isHere(id), pts: b.scores[id] | 0 };
      if (ph === 'answer' && b.ans[id]) h.badge = '\u2713 ' + T('head.in');
      if (ph === 'guess' && b.gs[id]) h.badge = '\u2713 ' + T('head.in');
      if (r) {
        var y = r.yes.indexOf(id);
        if (rs < 2 && ph === 'reveal') h.pts -= r.pts[id] | 0;
        if (rs >= 1 || (y >= 0 && y < rv.up)) {
          h.kind = y >= 0 ? 'yes' : has(r.no, id) ? 'no' : '';
          h.badge = has(r.bad, id) ? '! ' + T('rev.bad') : h.kind === 'yes' ? T('ans.yes') : h.kind === 'no' ? T('ans.no') : T('rev.none');
          if (has(r.bad, id) || !h.kind) h.cls = 'none';
          if (ph === 'reveal' && rs === 0 && y === rv.up - 1) h.cls = 'rise';
        }
        if (rs >= 2 && ph === 'reveal') {
          // what each person guessed: who was close, and who was wildly off
          h.guess = r.g[id] == null ? T('head.noGuess') : T('head.guess', { g: r.g[id] });
          if ((r.pts[id] | 0) > 0) h.plus = '+' + r.pts[id];
          if (h.kind) h.badge = '';
        }
        if (ph === 'story' && id === b.teller) { h.cls = 'spot'; h.badge = '\u2605 ' + T('head.floor'); }
      }
      return h;
    })));
    if (ph === 'answer') actAnswer(d);
    else if (ph === 'guess') actGuess(d);
    else if (ph === 'open') { html($('act'), '<p class="wait"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>' + esc(T('open.wait')) + '</p>'); setNow(d ? T('open.now') : watchLine()); }
    else if (ph === 'reveal') actReveal(d, rv);
    else if (ph === 'pick') actPick(d);
    else if (ph === 'story') actStory(d);
    once('start' + b.key, function () { play('start'); });
  }
  function lateNote() { return '<p class="note">' + esc(T('faces.late')) + '</p>'; }
  function lostNote() { return keeper.lost ? '<p class="note warnnote">' + esc(T('note.lost')) + '</p>' : ''; }
  function actAnswer(d) {
    var tk = keeper.taken(), mine = keeper.a, inn = tk.a !== null && tk.a === mine;
    if (!d) { html($('act'), '<p class="wait">' + esc(T('ans.others')) + '</p>' + (view.seated ? lateNote() : '')); setNow(watchLine()); return; }
    html($('act'), '<div class="yn">' +
      '<button type="button" class="ans yes" id="yesBtn" aria-pressed="' + (mine === 1) + '"><span class="g" aria-hidden="true">\u2713</span>' + esc(T('ans.yes')) + '</button>' +
      '<button type="button" class="ans no" id="noBtn" aria-pressed="' + (mine === 0) + '"><span class="g" aria-hidden="true">\u2715</span>' + esc(T('ans.no')) + '</button></div>' +
      '<p class="note" id="ansNote">' + esc(mine === null ? T('ans.secret') : inn ? T('ans.in') : T('ans.sending')) + '</p>' + (mine === null ? lostNote() : ''));
    setNow(mine === null ? T('ans.now') : T('ans.done'));
  }
  function actGuess(d) {
    var tk = keeper.taken(), mine = keeper.g, inn = tk.g !== null && tk.g === mine, i, s = '', max = keeper.answered(), size = keeper.size();
    // full screen on a phone covers the videos: say where the faces are, and that the numbers are there too
    var faces = '<p class="faces">' + esc(T(d && phoneFull() ? 'guess.facesFull' : 'guess.faces')) + '</p>';
    var of = max < size ? '<p class="note" id="ofNote">' + esc(T('guess.of', { a: max, n: size })) + '</p>' : '';
    if (!d) { html($('act'), faces + '<p class="wait">' + esc(T('guess.others')) + '</p>' + (view.seated ? lateNote() : '')); setNow(watchLine()); return; }
    for (i = 0; i <= max; i++) s += '<button type="button" class="num" data-n="' + i + '" aria-pressed="' + (mine === i) + '">' + i + '</button>';
    html($('act'), faces + '<div id="nums" role="group" aria-label="' + esc(T('guess.label')) + '" style="--nc:' + rowOf(max + 1, 7) + '">' + s + '</div>' + of +
      '<p class="note" id="gsNote">' + esc(mine !== null && !inn ? T('ans.sending') : tk.a === null ? T('guess.noAns') : mine === null ? T('guess.ask') : T('guess.in')) + '</p>' + lostNote());
    setNow(mine === null ? T('guess.now') : T('guess.done'));
  }
  function mineLine(r) {
    var g = r.g[me], p = r.pts[me] | 0;
    if (!has(Object.keys(r.pts), me)) return '';
    if (has(r.bad, me)) return T('rev.badMine');
    if (has(r.none, me)) return T(b.ans[me] ? 'rev.lostMine' : 'rev.noAnswer');
    if (g == null) return T(keeper.late() ? 'rev.lateGuess' : 'rev.noguess');
    if (g === r.count) return T('rev.exact', { g: g, p: p });
    if (p > 0) return T('rev.close', { g: g, p: p });
    return T('rev.miss', { g: g });
  }
  function actReveal(d, rv) {
    var r = b.res, rs = rv.s, label = T('rev.count', { n: r.count }), mine = mineLine(r), i, marks, num = String(rs ? r.count : rv.up);
    // the tally is put there once per round; each hand that goes up chalks one more mark
    html($('act'), '<div id="tallyBox" data-key="' + esc(b.key) + '">' + tallySvg(r.count, label) + '<div id="countNum"><b></b><span></span></div></div><p id="spotLine"></p>');
    marks = $('act').querySelectorAll('.tm');
    for (i = 0; i < marks.length; i++) marks[i].classList.toggle('on', r.count ? i < rv.up : rs >= 1);
    var cn = $('countNum'), of = rs ? T('rev.of', { a: r.a }) : '', spot = rs >= 2 ? spotOn(r) : '';
    if (cn.firstChild.textContent !== num) cn.firstChild.textContent = num;
    if (cn.lastChild.textContent !== of) cn.lastChild.textContent = of;
    if ($('tallyBox').className !== 's' + rs) $('tallyBox').className = 's' + rs;
    if ($('spotLine').textContent !== spot) $('spotLine').textContent = spot;
    setNow(rs < 1 ? (d ? T('rev.now0') : watchLine()) : rs < 2 ? label : (d ? mine || label : label));
    if (rs < 1 && rv.up) once('up' + b.key + rv.up, function () { play('pop'); });
    if (rs >= 1) once('rv1' + b.key, function () { play('reveal'); });
    if (rs >= 2) once('rv3' + b.key, function () { if (d && (r.pts[me] | 0) > 0) play('good'); });
  }
  function actPick(d) {
    var c = b.res.yes.filter(function (id) { return has(b.players, id); }), my = b.votes[me], can = d;
    html($('act'), '<p class="ask">' + esc(T('pick.ask')) + '</p><div id="cands" style="--cc:' + rowOf(c.length, window.innerWidth < 440 ? 4 : 6) + '">' + c.map(function (id) {
      var self = id === me;
      return '<button type="button" class="cand" data-id="' + esc(id) + '" aria-pressed="' + (my === id) + '"' + (!can || self ? ' disabled' : '') + '>' +
        headSvg('yes') + '<span class="nm">' + esc(name(id)) + '</span>' + (self ? '<i class="tag">' + esc(T('party.you')) + '</i>' : '') +
        (my === id ? '<span class="g" aria-hidden="true">\u2713</span>' : '') + '</button>';
    }).join('') + '</div>');
    setNow(!d ? watchLine() : my ? T('pick.done') : T('pick.now'));
  }
  function stageLine() {
    var row = party.get('stage', 'mid:' + b.teller), mid = row && row.m, nm = name(b.teller), mine = b.teller === me;
    if (stage.on && mid && has(stage.staged, mid)) return mine ? T('story.stageMineOn') : T('story.stageOn', { name: nm });
    if (stage.on && Date.now() - stage.since < 5000) return '';
    if (mine) return T('story.stageMine');
    return T(stage.on ? 'story.stageNo' : 'story.stageOff', { name: nm });
  }
  function actStory(d) {
    var mine = b.teller === me, nm = name(b.teller), n = (b.tally && b.tally[b.teller]) | 0, btns;
    if (mine) btns = '<button type="button" class="ghost" id="passBtn">' + esc(T('story.pass')) + '</button><button type="button" class="big" id="doneBtn">' + esc(T('story.done')) + '</button>';
    else if (d) btns = '<button type="button" class="big" id="moreBtn"' + (b.more ? ' disabled' : '') + '>' + esc(b.more ? T('story.moreDone') : T('story.more')) + '</button>';
    else btns = '';
    html($('act'), '<div id="floor"><div class="spotlight">' + headSvg('yes') + '</div><div class="floorText"><h2 id="tellerName">' + esc(nm) + '</h2>' +
      '<p id="floorLine">' + esc(mine ? T('story.yours') : T('story.has')) + '</p>' +
      (n > 0 ? '<p id="voteLine">' + esc(T('story.votes', { n: n })) + '</p>' : '') +
      '<p id="stageLine">' + esc(stageLine()) + '</p></div></div><div class="btns">' + btns + '</div>');
    setNow(mine ? T('story.nowMine') : d ? T('story.now', { name: nm }) : watchLine());
    once('story' + b.key + b.qi, function () { play(mine ? 'win' : 'pop'); });
  }

  // ---- next to nobody answered ----
  function renderVoid() {
    $('voidBody').textContent = b.clock ? T('void.soon') : T('void.wait');
    $('goBtn').hidden = !!b.clock || !view.seated;
    setNow(T('void.now'));
  }

  // ---- fewer than three ----
  function renderShort() {
    var ps = view.players || [];
    setCols($('shortHeads'), Math.max(2, ps.length)); html($('shortHeads'), headsHtml(ps.map(function (p) { return { id: p.id, away: !p.here, pts: b.scores[p.id] | 0 }; })));
    $('endShort').hidden = !view.seated;
    setNow(view.seated ? T('short.now') : watchLine());
  }

  // ---- the final score ----
  function renderOver() {
    var won = HC.winners(b.scores), iWon = has(won, me), line;
    var order = Object.keys(b.scores), rank = Party.scores.rank(b.scores, order), aw = b.awards || [];
    html($('awards'), aw.map(function (a) {
      return '<div class="award a-' + a.k + '"><svg viewBox="0 0 48 60" aria-hidden="true"><g class="chalk"><circle cx="24" cy="20" r="15"/><path class="rays" d="M24 1v5M24 34v5M5 20h5M38 20h5M10 6l4 4M34 30l4 4M38 6l-4 4M14 30l-4 4"/><path d="M16 36l-5 20 13-9 13 9-5-20"/>' +
        '<path class="mark" d="' + (a.k === 'mind' ? 'M16 20c3-6 13-6 16 0c-3 6-13 6-16 0zM24 18v4' : a.k === 'horse' ? 'M24 11l3 6 6 1-4 5 1 6-6-3-6 3 1-6-4-5 6-1z' : 'M17 20l5 5 10-11') + '"/></g></svg>' +
        '<div><b>' + esc(T('award.' + a.k)) + '</b><span class="nm">' + esc(name(a.id)) + '</span><i>' + esc(T('award.' + a.k + '.why', { n: a.n })) + '</i></div></div>';
    }).join(''));
    html($('moments'), HC.moments(b).map(function (m) {
      var why = m.k === 'only' ? T('moment.only', { name: name(m.id), a: m.a }) : m.k === 'story' ? T('moment.story', { name: name(m.id), n: m.v }) : T('moment.wild', { name: name(m.id), g: m.g, c: m.c });
      return '<li class="m-' + m.k + '"><b>\u201c' + esc(m.x) + '\u201d</b><span>' + esc(why) + '</span></li>';
    }).join(''));
    $('standings').style.setProperty('--rows', rank.length > 5 || (rank.length > 4 && window.innerHeight < 700) ? Math.ceil(rank.length / 2) : rank.length);
    html($('standings'), rank.map(function (r) {
      return '<li class="' + (r.rank === 1 ? 'first' : '') + (r.id === me ? ' me' : '') + '"><span class="rk">' + r.rank + '</span>' + headSvg(r.rank === 1 ? 'yes' : '') +
        '<span class="nm">' + esc(name(r.id)) + (r.id === me ? ' <i class="tag">' + esc(T('party.you')) + '</i>' : '') + '</span><b class="sc">' + r.pts + '</b></li>';
    }).join(''));
    var n = (view.players || []).filter(function (p) { return p.here; }).length;
    $('againBtn').disabled = !view.seated || n < HC.MIN;
    $('againBtn').hidden = $('lobbyBtn').hidden = !view.seated;
    // everybody on the first place reads that they won; everybody else reads who did
    line = !won.length ? T('over.nowNone') : iWon && won.length > 1 ? T('over.nowTie', { names: names(won.filter(function (id) { return id !== me; })) }) : iWon ? T('over.nowWon')
      : won.length > 1 ? T('over.nowMany', { names: names(won) }) : T('over.nowOne', { name: name(won[0]) });
    setNow(line);
    if (mem.overGid !== b.gid) {
      mem.overGid = b.gid; play(iWon ? 'win' : 'reveal');
      Party.confetti({ colors: ['#ffd866', '#f4efe2', '#ff9fb2', '#9ee6c7'], count: 70 });
    }
  }

  // ---------------------------------------------------------------- what the person does ----
  function answer(yes) {
    if (!keeper || !keeper.answer(yes)) return;
    play('tap'); render();
  }
  function guess(n) {
    if (!keeper || !keeper.guess(n)) return;
    play('tap'); render();
  }
  function onAct(e) {
    var t = e.target.closest ? e.target.closest('button') : null;
    if (!t || t.disabled || !b) return;
    if (t.id === 'yesBtn') answer(true);
    else if (t.id === 'noBtn') answer(false);
    else if (t.hasAttribute('data-n')) guess(+t.getAttribute('data-n'));
    else if (t.classList.contains('cand')) { play('tap'); send({ t: 'vote', k: b.key, to: t.getAttribute('data-id') }); }
    else if (t.id === 'passBtn') { play('tap'); send({ t: 'pass', k: b.key }); }
    else if (t.id === 'doneBtn') { play('tap'); send({ t: 'done', k: b.key }); }
    else if (t.id === 'moreBtn') { play('good'); send({ t: 'more', k: b.key }); }
  }
  function onKey(e) {
    if (e.key === 'Escape' && UI.closeSheet()) { e.preventDefault(); return; }
    if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (!b || e.ctrlKey || e.metaKey || e.altKey || !dealt()) return;
    var k = (e.key || '').toLowerCase();
    if (b.phase === 'answer' && (k === 'y' || k === 'n')) answer(k === 'y');
    else if (b.phase === 'guess' && /^[0-9]$/.test(k) && +k <= keeper.answered()) guess(+k);
  }
  // The menu lies at the bottom, over the heads, and lets every tap beside it through: it never holds up a button that a
  // clock is running on. It goes away with Escape, with a tap anywhere else, and when the game moves on.
  function sheetSig() { return b ? b.gid + ':' + b.key + ':' + b.phase + ':' + (b.qi | 0) : ''; }
  function sheets() {
    if (mem.menu && (mem.menu.sig !== sheetSig() || UI.isStrip())) mem.menu.api.close();
    if (mem.own && (!b || b.phase !== 'lobby' || UI.isStrip())) mem.own.api.close();
    if (mem.own) ownList();
  }
  function menu() {
    if (mem.menu) { mem.menu.api.close(); return; }
    var box = UI.el('div', 'menu'), row = UI.el('div', 'row'), seat, end;
    function button(id, text, on, cls) { var x = UI.el('button', 'pk-btn' + (cls ? ' ' + cls : ''), text); x.type = 'button'; x.id = id; x.onclick = on; return x; }
    box.appendChild(UI.el('p', '', T('menu.sk', { name: view.scorekeeper === me ? T('party.you') : name(view.scorekeeper) })));
    box.appendChild(UI.el('p', 'rules', T('menu.rules')));
    seat = UI.el('button', 'pk-btn'); seat.id = 'menuSeat';
    UI.seatButton(seat, party, function () { UI.closeSheet(); });
    row.appendChild(seat);
    if (playing() && view.seated) {
      end = button('endBtn', T('menu.end'), function () {
        // this ends it for everyone, so it asks first
        row.innerHTML = '';
        box.firstChild.textContent = T('menu.sure'); box.firstChild.className = 'sure';
        row.appendChild(button('endNo', T('menu.keep'), function () { UI.closeSheet(); }, 'pk-primary'));
        row.appendChild(button('endSure', T('menu.yes'), function () { send({ t: 'end' }); UI.closeSheet(); }));
      }, 'quiet');
      row.appendChild(end);
    }
    box.appendChild(row);
    mem.menu = { sig: sheetSig(), api: UI.sheet({ title: T('menu.label'), body: box, onClose: function () { mem.menu = null; } }) };
    mem.menu.api.el.parentNode.classList.add('menu-back');
  }
  function outside(e) {
    if (mem.menu && !mem.menu.api.el.contains(e.target) && !$('menuBtn').contains(e.target)) mem.menu.api.close();
  }

  // ---- the table's own statements ----
  function ownList() {
    var mine = HC.ownOf(b, me), host = $('ownMine');
    if (!host) return;
    html(host, mine.map(function (o) { return '<li><span>' + esc(o.x) + '</span><button type="button" class="pk-x" data-i="' + o.i + '" aria-label="' + esc(T('own.drop')) + '">\u2715</button></li>'; }).join(''));
    $('ownInput').disabled = $('ownAdd').disabled = mine.length >= HC.OWN_EACH;
    $('ownHint').textContent = mine.length >= HC.OWN_EACH ? T('own.full') : T('own.hint');
  }
  function ownSheet() {
    var form = UI.el('form', 'own'), input = UI.el('input'), add = UI.el('button', 'pk-btn pk-primary', T('own.add')), hint = UI.el('p', 'rules'), list = UI.el('ul');
    input.id = 'ownInput'; input.type = 'text'; input.maxLength = HC.OWN_MAX; input.placeholder = T('own.example'); input.value = mem.ownText; input.autocomplete = 'off';
    input.setAttribute('aria-label', T('own.title')); add.id = 'ownAdd'; add.type = 'submit'; hint.id = 'ownHint'; list.id = 'ownMine';
    form.appendChild(hint); form.appendChild(input); form.appendChild(add); form.appendChild(list);
    input.oninput = function () { mem.ownText = input.value; };
    form.onsubmit = function (e) {
      var x = HC.cleanOwn(input.value);
      e.preventDefault();
      if (!x) { input.focus(); return; }
      send({ t: 'own', x: x }); play('tap'); input.value = mem.ownText = ''; input.focus();
    };
    list.onclick = function (e) { var t = e.target.closest('button'); if (t) send({ t: 'unown', i: +t.getAttribute('data-i') }); };
    delete mem.html.ownMine;
    mem.own = { api: UI.sheet({ title: T('own.title'), body: form, onClose: function () { mem.own = null; } }) };
    mem.own.api.el.parentNode.classList.add('own-back');
    ownList(); input.focus();
  }

  // ---------------------------------------------------------------- the Stage ----
  // The meeting decides who stands on its Stage; this app may ask for one person. Each copy tells the
  // table its own meeting id, and every copy asks for the same person: the one with the floor.
  function stagePoll() {
    var g = window.gifos;
    if (!g || !g.stage || !g.stage.state || !party || !party.ok) return;
    g.stage.state().then(stageTake).catch(function () { stage.on = false; });
  }
  function stageTake(st) {
    var was = stage.on + '|' + stage.staged.join();
    stage.on = !!(st && st.on); stage.me = (st && st.me) || ''; stage.staged = (st && st.staged) || [];
    if (stage.on && stage.me && stage.pub !== stage.me && view && view.seated) { stage.pub = stage.me; party.put('stage', party.rowId('mid'), { m: stage.me }); }
    if (was !== stage.on + '|' + stage.staged.join() && b && b.phase === 'story') render();
  }
  function stageWant() {
    var g = window.gifos, on = !!(b && b.phase === 'story' && b.teller), row = on ? party.get('stage', 'mid:' + b.teller) : null;
    var mid = row && typeof row.m === 'string' ? row.m.slice(0, 80) : '', key = (on ? b.key + ':' + b.qi : '') + '|' + mid;
    if (key === stage.want) return;
    stage.want = key; stage.since = Date.now();
    if (!g || !g.stage || !g.stage.want) return;
    g.stage.want(mid ? [mid] : []).then(stageTake).catch(function () {});
  }

  // ---------------------------------------------------------------- statements shown tonight ----
  function noteSeen() {
    if (!b || !playing() || b.s == null || b.s < 0 || b.phase === 'short' || b.phase === 'void' || seen.at[b.s] || !saveLoaded) return;
    seen.at[b.s] = Date.now();
    if (saveDb) saveDb.put(seen).catch(function () {});
  }
  function sendSeen() {
    var m = '', i;
    if (mem.seenSent || !saveLoaded || !b || !view.seated) return;
    mem.seenSent = true;
    for (i in seen.at) m = HC.maskSet(m, +i);
    if (m && HC.maskOr(b.used, m) !== HC.maskOr(b.used, '')) send({ t: 'seen', m: m });
  }
  function loadSaved() {
    try { saveDb = window.gifos ? window.gifos.db('save') : null; } catch (e) { saveDb = null; }
    if (!saveDb) { saveLoaded = true; return; }
    saveDb.get('prefs').then(function (row) {
      if (row) { prefs = row; Party.sound.muted = !!row.muted; UI.muteButton($('muteBtn'), saveMute); }
    }).catch(function () {});
    saveDb.get('seen').then(function (row) {
      var now = Date.now(), i, n = HC.statements().length;
      if (row && row.at) for (i in row.at) if (+i >= 0 && +i < n && now - row.at[i] < NIGHT_MS && now >= row.at[i]) seen.at[i] = row.at[i];
      saveLoaded = true; render();
    }).catch(function () { saveLoaded = true; });
  }
  function saveMute(m) { prefs.muted = m; if (saveDb) saveDb.put(prefs).catch(function () {}); }

  // ---------------------------------------------------------------- the loop and the wiring ----
  function loop() {
    if (!party || !party.ok) return;
    view = party.view(); b = view.board;
    if (keeper && b) keeper.step();
    var on = clockOn(), left = party.msLeft();
    ring.set(on ? left : 0, on ? view.clockMs : 0);
    if (on && (b.phase === 'answer' || b.phase === 'guess') && left <= 3200 && left > 0) { var s = Math.ceil(left / 1000); if (s !== mem.lastTick) { mem.lastTick = s; play('tick'); } }
    // a number that was set with minus and plus but not sent counts when the time runs out
    var st = mem.step;
    if (on && b.phase === 'guess' && UI.isStrip() && st && st.key === b.key && st.moved && st.v !== keeper.g && left < 1500 && left > 0) guess(st.v);
    if (b && b.phase === 'reveal' && revealSig() !== mem.rstage) render();
    else if (keeper && !!keeper.warn !== !$('alarm').hidden) render();
    else if (b && b.phase === 'story' && mem.screen === 'play') { var sl = $('stageLine'), tx = stageLine(); if (sl && sl.textContent !== tx) render(); }
    mini();
  }
  function wire() {
    ring = UI.ring($('ring'));
    UI.muteButton($('muteBtn'), saveMute);
    var seatA = UI.seatButton($('seatBtn'), party), seatB = UI.seatButton($('overSeat'), party);
    paintSeat = function () { seatA(); seatB(); };
    $('startBtn').onclick = function () { play('start'); send({ t: 'start' }); };
    $('againBtn').onclick = function () { play('start'); send({ t: 'start' }); };
    $('lobbyBtn').onclick = function () { send({ t: 'lobby' }); };
    $('endShort').onclick = function () { send({ t: 'end' }); };
    $('goBtn').onclick = function () { send({ t: 'go' }); };
    $('ownBtn').onclick = ownSheet;
    $('menuBtn').onclick = menu;
    $('miniAct').addEventListener('click', onMini);
    document.addEventListener('pointerdown', outside, true);
    $('act').addEventListener('click', onAct);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', render);
    if (window.gifos && window.gifos.onBack) window.gifos.onBack(function () { UI.closeSheet(); });
    if (window.gifos && window.gifos.onLocaleChange) window.gifos.onLocaleChange(function () { Party.applyI18n(document); mem.html = {}; render(); });
  }

  var ready = (window.gifos && window.gifos.i18n && window.gifos.i18n.load) ? window.gifos.i18n.load().catch(function () {}) : Promise.resolve();
  ready.then(function () {
    Party.applyI18n(document);
    party = Party.start({ game: HC.game, main: 'table', side: ['stage'], onChange: function () { if (ring) render(); }, mine: function () { return keeper ? keeper.mine() : null; } });
    keeper = new HC.Keeper(party);
    wire();
    loadSaved();
    render();
    if (party.ok) { setInterval(loop, 200); setInterval(stagePoll, 3000); stagePoll(); }
  });
})();
