// Three Poses screens. The rules are in game.js, the secret-keeping in secret.js, the table (who plays, who keeps
// score, signed rows) in party-kit. This file only draws what the board says and sends what the person does.
// Invite is the system's button: nothing here draws one.
//
// Shared rows: the kit's own collection 'table' (keys, intents, the board) and
//   stage  'mid:<id>'  the id this person has in the meeting, so the table can ask the meeting to put the actor on its Stage
// Kept in the file (gifos.db 'save', private): the sound switch, and which words and boards were played tonight.
(function () {
  'use strict';
  var TP = window.ThreePoses, ART = window.ThreePosesArt, Party = window.Party, UI = Party.ui, T = Party.t, esc = UI.esc;
  var $ = function (id) { return document.getElementById(id); };
  var party = null, keeper = null, view = null, b = null, me = null, ring = null, paintSeat = null;
  var saveDb = null, prefs = { id: 'prefs', muted: false }, seen = { id: 'seen', w: [], b: [], at: 0 };
  var mem = { screen: '', now: '', who: '', todo: '', html: {}, once: {}, tick: '', seenSig: '' };
  var stage = { on: false, me: '', staged: [], want: null, pub: '' };
  var NIGHT_MS = 18 * 3600 * 1000;      // "tonight": a list older than this starts again
  var CONFETTI = ['#1d3fd1', '#ff7a2f', '#ffc62e', '#2e9e6b', '#ff9db5'];
  var STEPS = { ready: 0, look: 0, move: 1, hold: 1, last: 1, open: 1, show: 1, void: 0 };

  function name(id) {
    var i, ps = (view && view.players) || [];
    for (i = 0; i < ps.length; i++) if (ps[i].id === id && ps[i].name) return ps[i].name;
    return (b && b.names && b.names[id]) || T('party.someone');
  }
  function play(s) { Party.sound.play(s); }
  function once(key, fn) { if (mem.once[key]) return; mem.once[key] = 1; fn(); }
  function html(id, s) { if (mem.html[id] !== s) { mem.html[id] = s; $(id).innerHTML = s; } }
  function text(el, s) { if (el.textContent !== s) el.textContent = s; }
  function show(screen) {
    if (mem.screen === screen) return;
    mem.screen = screen;
    ['lobby', 'turn', 'over'].forEach(function (s) { $(s).hidden = s !== screen; });
    $('app').setAttribute('data-screen', screen);
  }
  function setNow(s) { mem.now = s || ''; text($('now'), mem.now); }
  function hereIds() { return ((view && view.players) || []).filter(function (p) { return p.here; }).map(function (p) { return p.id; }); }
  function has(a, x) { return a.indexOf(x) >= 0; }
  // A phone with the game opened full: it covers the faces.
  function covers() { return window.innerWidth <= 600 && window.innerHeight > 640; }

  // ---------------------------------------------------------------- render ----
  function render() {
    view = party.view(); b = view.board; me = view.me;
    if (!party.ok) { show('lobby'); setNow(T('party.needsNewer')); $('startBtn').hidden = true; return; }
    if (!b) { show('lobby'); renderLobby(); bar(); strip(); return; }
    keeper.step();
    UI.top((b.phase === 'lobby' || b.phase === 'over' ? b.phase : b.phase + (b.turn ? b.turn.key : '')) + b.gid, [$('lobby'), $('turn'), $('over')]);
    // the menu never stays open into the next step: it would lie over what the clock is running on
    var at = b.phase + '|' + (b.turn ? b.turn.key + b.turn.k : '');
    if (mem.at !== at) { if (mem.at) UI.closeSheet(); mem.at = at; }
    keepSeen(); stageWant();
    if (b.phase === 'lobby') { show('lobby'); renderLobby(); }
    else if (b.phase === 'over') { show('over'); renderOver(); }
    else { show('turn'); renderTurn(); }
    bar(); strip();
    if (paintSeat) paintSeat();
    audit();
  }
  // This device's own count of the points disagrees with the board: say so, and say whose device keeps the score.
  // Something else is wrong with this turn: say it at once and keep it in view until the next turn.
  function audit() {
    var on = !!(keeper && keeper.scoreWarn), el = $('audit'), t = b && b.turn, now;
    if (keeper && keeper.alarm.n !== (mem.alarm | 0)) { mem.alarm = keeper.alarm.n; play('bad'); UI.toast(T('warn.' + keeper.alarm.kind), 'bad', 6000); }
    if (!on && keeper && keeper.warn && t && keeper.warnKey === t.key && b.phase !== 'show') {
      now = T('warn.' + keeper.warn); text(el, now); el.hidden = false; return;
    }
    if (on) { var s = T('warn.scores', { name: name(view.scorekeeper) }); text(el, s); once('aud' + (b ? b.gid : 0), function () { play('bad'); UI.toast(s, 'bad', 6000); }); }
    if (el.hidden === on) el.hidden = !on;
  }
  function clockOn() { return !!(b && b.phase !== 'lobby' && b.phase !== 'over' && view.clockMs > 0); }
  function bar() {
    var t = b && b.turn, sub = t && b.phase !== 'over' && b.phase !== 'lobby' ? T('bar.turn', { n: t.no, name: name(t.actor) }) : '';
    text($('barSub'), sub);
    ring.set(clockOn() ? party.msLeft() : 0, clockOn() ? view.clockMs : 0);
  }
  // The strip (a phone in a meeting, before Full screen). From the moment the board is read until the taps close, a
  // guesser's strip is the twelve words, so they watch the actor and tap without covering the faces. The thin bar on
  // top is the time, cut into the three poses. Everything else gets the kit's summary.
  function stripWords() {
    var t = b && b.turn;
    return !!(UI.isStrip() && t && t.actor !== me && has(['look', 'move', 'hold', 'last'], b.phase) && keeper.dealt());
  }
  function strip() {
    var on = stripWords(), i, w;
    document.body.classList.toggle('tp-strip-words', on);
    if (on) for (i = 1; i <= TP.POSES; i++) {
      w = TP.window(b); w = i < w ? 1 : i > w ? 0 : b.phase === 'hold' ? 1 - Math.min(1, party.msLeft() / TP.HOLD_MS) : 1;
      if ($('tb' + i)) $('tb' + i).style.width = Math.round(w * 100) + '%';
    }
    // "Open full screen" only where that helps: it covers the faces, so not while a guesser has nothing to do but look
    var t = b && b.turn, ready = t && b.phase === 'ready' && t.actor === me && $('goBtn') && !$('goBtn').disabled;
    document.body.classList.toggle('tp-strip-look', !!(t && b.phase !== 'over') || !!(b && b.phase === 'lobby' && $('startBtn').disabled));
    UI.strip({ choice: ready ? [{ label: T('ready.go'), onTap: function () { keeper.go(); play('tap'); } }] : null, who: mem.who || T('app.name'), todo: mem.todo || mem.now, msLeft: clockOn() ? party.msLeft() : 0, msTotal: clockOn() ? view.clockMs : 0, open: false });
  }

  // ---------------------------------------------------------------- the table before a game ----
  function hero() {
    var s = '<div class="frames">', i, set = ART.SETS[0];
    for (i = 0; i < 3; i++) s += '<span class="frame f' + (i + 1) + ' on"><i class="pts">' + esc(T('frame.pts', { n: 3 - i })) + '</i>' + ART.svg(set[i]) + '</span>';
    s += '</div><div class="demo"><span>' + esc(T('lobby.ex1')) + '</span><span class="yes">\u2713 ' + esc(T('lobby.ex2')) + '</span><span>' + esc(T('lobby.ex3')) + '</span></div>';
    html('heroArt', s);
  }
  function renderLobby() {
    var ps = (view && view.players) || [], here = hereIds().length, need = TP.MIN - here, laps = b ? TP.lapsFor(here, b.cfg) : 2;
    hero();
    UI.chips($('lobbyChips'), ps.map(function (p) { return { id: p.id, name: p.name, me: p.me, here: p.here }; }));
    Array.prototype.forEach.call($('lapsSeg').children, function (x) {
      var on = +x.getAttribute('data-v') === laps;
      x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $('lapsRow').hidden = !b || !view.seated;
    $('faces').hidden = !b; $('stageAsk').hidden = small || !stage.on;
    $('english').hidden = Party.lang().indexOf('en') === 0;
    $('startBtn').hidden = false;
    $('startBtn').disabled = !b || !view.seated || need > 0;
    var stay = here >= 2 ? party.sharerLine() : '';
    $('sharerLine').hidden = !stay; text($('sharerLine'), stay);
    mem.who = ''; mem.todo = '';
    if (!b) setNow(T('party.setting'));
    else if (!view.seated) setNow(T('party.youWatch'));
    else if (need > 0) setNow(T('party.needs', { n: need }));
    else setNow(T('lobby.now'));
  }

  // ---------------------------------------------------------------- one turn ----
  // The three frames: which pose is on, what a right word is worth there.
  function frames(t, mine) {
    var s = '', i, ph = b.phase, w = TP.window(b), cls, tag;
    for (i = 1; i <= TP.POSES; i++) {
      cls = 'frame f' + i; tag = '';
      if (i < t.k || (i === t.k && ph !== 'move')) cls += ' on';
      if (i === t.k && ph === 'move') cls += ' next';
      if (i === t.k && ph === 'hold') { cls += ' live'; tag = T('frame.hold'); }
      else if (i === t.k && ph === 'move') tag = T('frame.next');
      else if (!mine && i === w) tag = T('frame.tap');
      s += '<div class="' + cls + '"><i class="pts">' + esc(T('frame.pts', { n: TP.worth(i) })) + '</i><span class="no" aria-hidden="true">' + i + '</span><b>' + esc(T('frame.pose', { n: i })) + (tag ? '<em>' + esc(tag) + '</em>' : '') + '</b></div>';
    }
    return s;
  }
  // Full screen on a phone hides the faces, and the game is about a face: say so, and how to see it.
  function blind(who) { return '<div class="card blind"><h2>' + esc(T('phone.blind', { name: who })) + '</h2><p>' + esc(T('phone.shrink')) + '</p></div>'; }
  function words(t, my) {
    var out = '', list = TP.words(t.board), can = !keeper.cannotTap(), i, cls, off;
    for (i = 0; i < list.length; i++) {
      off = has(t.out, i); cls = 'w' + (off ? ' played' : '') + (my === i ? ' mine' : '');
      out += '<button type="button" class="' + cls + '" data-i="' + i + '"' + (can && !off ? '' : ' disabled') + ' aria-pressed="' + (my === i) + '"' + (off ? ' aria-label="' + esc(T('words.played', { word: list[i] })) + '"' : '') + '>' + (my === i ? '<i>\u2713' + (keeper.isSure() ? '\u2713' : '') + ' ' + TP.worth(keeper.since()) + '</i>' : '') + '<span>' + esc(list[i]) + '</span></button>';
    }
    return '<div class="tbar" aria-hidden="true"><i><u id="tb1"></u></i><i><u id="tb2"></u></i><i><u id="tb3"></u></i></div>' + out;
  }
  function renderTurn() {
    var t = b.turn, ph = b.phase, act = t.actor, mine = act === me, who = name(act), late = !mine && !keeper.dealt(), here = hereIds();
    var guessers = b.players.filter(function (id) { return id !== act && has(here, id); });
    var word = mine ? keeper.word() : null, my = mine || late ? null : keeper.choice(), list = t.board === null ? [] : TP.words(t.board);
    var st = '', under = '', now = '', grid = '', win = TP.window(b), acting = has(['look', 'move', 'hold', 'last', 'open'], ph), n;
    var cover = !mine && covers() && has(['ready', 'look', 'move', 'hold', 'last'], ph);
    mem.who = mine ? T('who.you') : T('who.poses', { name: who }); mem.todo = '';

    if (ph === 'ready') {
      if (mine) {
        n = TP.dealDone(t, guessers);
        st = '<div class="card go"><h2>' + esc(T('ready.yours')) + '</h2><ol class="steps"><li>' + esc(T(stage.on ? 'ready.stage' : 'ready.noStage')) + '</li><li>' + esc(T('ready.back')) + '</li><li>' + esc(T('ready.hush')) + '</li></ol>' +
          '<button class="big" id="goBtn" type="button"' + (n ? '' : ' disabled') + '>' + esc(T(n ? 'ready.go' : 'ready.dealing')) + '</button></div>';
        now = T('now.readyMine');
        once('st' + t.key, function () { play('start'); });
      } else {
        st = cover ? blind(who) : '<div class="card next">' + ART.svg('wave') + '<div><small>' + esc(T('ready.next')) + '</small><h2>' + esc(who) + '</h2><p id="stageLine">' + esc(stageLine()) + '</p></div></div>';
        now = late ? lateLine() : T('now.ready', { name: who });
        if (!late) mem.todo = T('strip.ready', { name: who });
      }
    } else if (ph === 'void') {
      now = T('void.' + (t.end || 'left'), { name: who });
      st = '<div class="card void"><h2>' + esc(now) + '</h2><p>' + esc(T('void.none')) + '</p></div>';
      once('vd' + t.key, function () { play('bad'); });
    } else if (mine && acting) {
      n = guessers.filter(function (id) { return t.picks[id]; }).length;
      var say = ph === 'look' ? T('act.look') : ph === 'move' ? T('act.move', { n: t.k }) : ph === 'hold' ? T('act.hold') : ph === 'last' ? T('act.last') : T('open.wait');
      st = '<div class="card word ph-' + ph + '"><small>' + esc(T('act.word', { cat: TP.boards()[t.board].cat })) + '</small><h2>' + esc(word ? word.text : '\u2026') + '</h2><strong>' + esc(say) + '</strong></div>';
      under = '<p class="fine">' + esc(T('act.tapped', { n: n, of: guessers.length })) + '</p>';
      now = T(ph === 'look' ? 'now.look' : ph === 'move' ? 'now.move' : ph === 'hold' ? 'now.hold' : ph === 'last' ? 'now.relax' : 'open.wait', { n: t.k });
      // in the strip the actor reads the word and what to do with it
      if (word) { mem.who = say; mem.todo = T('act.strip', { word: word.text }); }
    } else if (acting) {
      grid = words(t, my);
      if (cover) st = blind(who);
      n = keeper.since();
      if (late) now = lateLine();
      else if (ph === 'look') now = T('now.read', { name: who });
      else if (ph === 'open') now = T('open.wait');
      else if (!win) now = T('now.watch', { name: who });
      else if (my !== null && slow()) now = T('now.sending');
      else if (my !== null) now = T(keeper.isSure() ? 'now.sure' : 'now.kept', { word: list[my], n: TP.worth(n) });
      else if (keeper.lostTaps()) now = T('now.again');
      else now = T(ph === 'last' ? 'now.lastCall' : 'now.tap', { n: TP.worth(win) });
    } else if (ph === 'show') {
      var got = t.gain && t.gain[me] != null ? t.gain[me] : null, right = guessersRight(t), said = list[t.target] || '';
      st = '<div class="card said"><small>' + esc(mine ? T('show.youWere') : T('show.was', { name: who })) + '</small><h2>' + esc(said) + '</h2><p>' +
        esc(T('show.actor', { name: who, n: t.gain ? t.gain[act] | 0 : 0 })) + (t.early ? ' <em>' + esc(T('show.early')) + '</em>' : '') + '</p></div>' + results(t, list);
      if (keeper.warn === 'mine') now = T('warn.mine');
      else if (keeper.warn) now = T('warn.' + keeper.warn);
      else if (mine) now = right ? T('show.mine', { n: right }) + ' +' + (got | 0) : T('show.mineNone');
      else if (late) now = lateLine();
      else if (got === null && keeper.choice() !== null) now = T('show.late', { word: said });
      else if (got === null) now = T('show.none', { word: said });
      else if (got > 0) now = T('show.right', { n: got });
      else now = T(has(TP.line(t.opened[me]).v, t.target) ? 'show.dropped' : 'show.wrong', { word: said });
      if (mine) under = '<button class="ghost" id="nextBtn" type="button">' + esc(T('show.next')) + '</button>';
      if (t.objected.length) under += '<p class="fine warn">' + esc(T('show.objected', { names: t.objected.map(name).join(', ') })) + '</p>';
      mem.who = mine ? T('strip.youWere', { word: said }) : T('strip.was', { name: who, word: said });
      if (got === 0 && !mine && !keeper.warn) mem.todo = T('strip.yours', { word: list[TP.line(t.opened[me]).final], n: 0 });
      once('sh' + t.key, function () {
        play('reveal');
        if (got > 0) { play('good'); if (got === 3 || (mine && t.early)) Party.confetti({ colors: CONFETTI, count: 45 }); } else if (got === 0 && !mine) play('bad');
      });
    }
    // whoever comes late reads what the others read on the first screen
    if (late) under += '<p class="fine" id="facesLate">' + esc(T('faces.late')) + '</p>';
    // sounds the actor can follow without looking at the screen
    if (ph === 'move') once('mv' + t.key + t.k, function () { play(t.k === 1 ? 'pop' : 'close'); });
    if (ph === 'hold') once('hd' + t.key + t.k, function () { play('start'); });
    if (ph === 'last') once('ls' + t.key, function () { play('close'); });

    html('frames', STEPS[ph] || ph === 'look' ? frames(t, mine) : '');
    $('frames').hidden = !(STEPS[ph] || ph === 'look') || ph === 'show' || cover;
    html('stage', st); html('words', grid); html('under', under);
    $('wordsWrap').hidden = !grid;
    text($('cat'), grid ? TP.boards()[t.board].cat : '');
    $('turn').setAttribute('data-phase', ph); $('turn').setAttribute('data-pose', t.k); $('turn').classList.toggle('actor', mine);
    setNow(now);
    UI.chips($('chips'), TP.standing(b).map(function (r) {
      return { id: r.id, name: name(r.id), me: r.id === me, here: has(here, r.id), pts: r.pts, mark: r.id === act ? 'holder' : '' };
    }));
  }
  // A newcomer plays from the next turn; somebody who chose to watch does not.
  function lateLine() { return view.seated || view.seating ? T('late.next') : T('party.youWatch'); }
  // My last tap has been on its way for more than two seconds (a slow line, or a page that was just reloaded).
  function slow() {
    if (keeper.heard()) { mem.sent = 0; return false; }
    if (!mem.sent) mem.sent = Date.now();
    return Date.now() - mem.sent > 2000;
  }
  function guessersRight(t) { return Object.keys(t.gain || {}).filter(function (id) { return id !== t.actor && t.gain[id] > 0; }).length; }
  // Who had it at which pose: three marks, the word they ended on, the points.
  function results(t, list) {
    var ids = b.players.filter(function (id) { return t.opened[id]; });
    if (!ids.length) return '<p class="fine">' + esc(T('show.nobody')) + '</p>';
    ids.sort(function (x, y) { return (t.gain[x] | 0) - (t.gain[y] | 0); });      // the wrong guesses first: they are the fun
    return '<ul class="res"><li class="hd" aria-hidden="true"><span></span><span class="marks"><i>1</i><i>2</i><i>3</i></span><span></span><b></b></li>' + ids.map(function (id) {
      var l = TP.line(t.opened[id]), struck = has(t.objected, id);
      return '<li class="' + (id === me ? 'me' : '') + (struck ? ' struck' : '') + '"><span class="nm">' + esc(name(id)) + '</span><span class="marks">' + l.v.map(function (v) {
        var k = v === null ? 'none' : v === t.target ? 'yes' : 'no';
        return '<i class="' + k + '" aria-label="' + esc(T('mark.' + k)) + '">' + (k === 'yes' ? '\u2713' : k === 'no' ? '\u2715' : '\u2013') + '</i>';
      }).join('') + '</span><span class="end">' + esc(list[l.final] || '') + '</span><b>' + (struck ? '\u2013' : '+' + (t.gain[id] | 0)) + '</b></li>';
    }).join('') + '</ul>';
  }

  // ---------------------------------------------------------------- the final score ----
  function renderOver() {
    var rows = TP.standing(b), top = rows.filter(function (r) { return r.rank === 1; }), here = hereIds().length;
    var head = b.note === 'few' ? T('over.few') : b.note === 'ended' ? (b.endedBy ? T('over.endedBy', { name: name(b.endedBy) }) : T('over.ended')) : '';
    var mineTop = top.some(function (r) { return r.id === me; }) && top[0] && top[0].pts > 0, mo = TP.moments(b);
    var win = !rows.length ? '' : top.length === 1 ? T('over.wins', { name: name(top[0].id) }) : T('over.tie', { names: top.map(function (r) { return name(r.id); }).join(', ') });
    html('winner', ART.svg('cheer') + '<div>' + (head ? '<p class="note">' + esc(head) + '</p>' : '') + '<small>' + esc(T('over.title')) + '</small><h2>' + esc(win) + '</h2></div>');
    html('standings', rows.map(function (r) {
      return '<li class="' + (r.id === me ? 'me' : '') + '"><span class="rank">' + r.rank + '</span><span class="nm">' + esc(name(r.id)) + '</span><b>' + r.pts + '</b></li>';
    }).join(''));
    var pic = { early: 'point', reader: 'point', statue: 'strong', second: 'think', modern: 'shy' };
    html('awards', TP.awards(b).map(function (a, i) {
      return '<div class="award f' + (i + 1) + '">' + ART.svg(pic[a.k]) + '<div><b>' + esc(T('award.' + a.k)) + '</b><span>' + esc(T('award.' + a.k + '.line', { name: name(a.id), n: a.n, of: a.of || 0 })) + '</span></div></div>';
    }).join(''));
    function moment(k, pic, title, line) { return '<div class="award moment f' + k + '">' + ART.svg(pic) + '<div><b>' + esc(title) + '</b><span>' + esc(line) + '</span></div></div>'; }
    html('moments', (mo.best ? moment(3, 'cheer', T('moment.best'), T('moment.best.line', { name: name(mo.best.a), word: TP.wordAt(mo.best.w), n: mo.best.r, of: mo.best.of })) : '') +
      (mo.miss ? moment(1, 'shy', T('moment.miss'), T('moment.miss.line', { who: name(mo.miss.by), name: name(mo.miss.a), word: TP.wordAt(mo.miss.w), wrong: TP.wordAt(mo.miss.m) })) : ''));
    $('over').classList.toggle('many', rows.length > 5);
    $('againBtn').disabled = !view.seated || here < TP.MIN;
    mem.who = win; mem.todo = rows.slice(0, 5).map(function (r) { return name(r.id) + ' ' + r.pts; }).join(' \u00b7 ');
    setNow(!view.seated ? T('party.youWatch') : here < TP.MIN ? T('party.needs', { n: TP.MIN - here }) : mineTop && !b.note ? T(top.length > 1 ? 'over.youTie' : 'over.youWin') : T('over.now'));
    once('ov' + b.gid, function () { if (rows.length && !b.note) { play('win'); Party.confetti({ colors: CONFETTI }); } });
  }

  // ---------------------------------------------------------------- the Stage ----
  // The meeting decides who stands on its Stage; this app may ask for one person. Each copy tells the table its own
  // meeting id, and every copy asks for the same person: the actor, until the taps are closed. Not on a phone: the Stage is
  // no larger there than the picture among the others, and the meeting's question would lie over the words.
  var small = Math.min(screen.width, screen.height) < 600;
  function stageMid() { var r = b && b.turn && TP.holders(b).length ? party.get('stage', 'mid:' + b.turn.actor) : null; return r && typeof r.m === 'string' ? r.m.slice(0, 80) : ''; }
  function stageLine() {
    var mid = stageMid();
    return stage.on && mid && has(stage.staged, mid) ? T('ready.onStage', { name: name(b.turn.actor) }) : T('ready.find', { name: name(b.turn.actor) });
  }
  function stagePoll() {
    var g = window.gifos;
    if (small || !g || !g.stage || !g.stage.state || !party.ok) return;
    g.stage.state().then(stageTake).catch(function () { stage.on = false; });
  }
  function stageTake(st) {
    var was = stage.on + '|' + stage.staged.join();
    stage.on = !!(st && st.on); stage.me = (st && st.me) || ''; stage.staged = (st && st.staged) || [];
    if (stage.on && stage.me && stage.pub !== stage.me && view && view.seated) { stage.pub = stage.me; party.put('stage', party.rowId('mid'), { m: stage.me }); }
    if (was !== stage.on + '|' + stage.staged.join() && b && b.phase === 'ready') render();
  }
  function stageWant() {
    if (small) return;
    var g = window.gifos, mid = stageMid(), key = (mid && b.turn ? b.turn.key : '') + '|' + mid;
    // The meeting asks each person once whether this app may put them on the Stage, at the app's first request. So the
    // first request is an empty one, on the first screen: asked in the middle of a turn, it would cover the words.
    if (key === stage.want || (stage.want === null && !view.seated)) return;
    stage.want = key;
    if (!g || !g.stage || !g.stage.want) return;
    g.stage.want(mid ? [mid] : []).then(stageTake).catch(function () {});
  }

  // ---------------------------------------------------------------- saved in the file ----
  // What was played tonight, so a new table does not show it again.
  function keepSeen() {
    var i, n, sig;
    if (!b || !b.used) return;
    b.used.forEach(function (x) { if (!has(seen.w, x)) seen.w.push(x); });
    for (i = 0; i < TP.boards().length; i++) { n = b.shown[i] | 0; seen.b[i] = Math.max(seen.b[i] | 0, n); }
    sig = seen.w.length + ':' + seen.b.join();
    if (sig === mem.seenSig) return;
    mem.seenSig = sig; seen.at = Date.now();
    keeper.saved = { w: seen.w.slice(), b: seen.b.slice() };
    if (saveDb && seen.w.length + b.gid > 0) saveDb.put(seen).catch(function () {});
  }
  function loadSaved() {
    try { saveDb = window.gifos ? gifos.db('save') : null; } catch (e) { saveDb = null; }
    if (!saveDb) return;
    saveDb.get('prefs').then(function (row) { if (row) { prefs = row; Party.sound.muted = !!row.muted; muteBtn(); } }).catch(function () {});
    saveDb.get('seen').then(function (row) {
      if (!row || !Array.isArray(row.w) || !Array.isArray(row.b) || !(Date.now() - row.at < NIGHT_MS)) return;
      row.w.forEach(function (x) { if (!has(seen.w, x)) seen.w.push(x); });
      row.b.forEach(function (n, i) { seen.b[i] = Math.max(seen.b[i] | 0, n | 0); });
      keeper.saved = { w: seen.w.slice(), b: seen.b.slice() }; mem.seenSig = '';
      render();
    }).catch(function () {});
  }
  function muteBtn() { UI.muteButton($('muteBtn'), function (m) { prefs.muted = m; if (saveDb) saveDb.put(prefs).catch(function () {}); }); }

  // ---------------------------------------------------------------- what the person does ----
  function menu() {
    var box = UI.el('div', 'menu'), seat = UI.el('button', 'pk-btn'), stay = party.sharerLine(), acts = [];
    if (view && view.scorekeeper) box.appendChild(UI.el('p', '', T('menu.sk', { name: name(view.scorekeeper) })));
    if (stay) box.appendChild(UI.el('p', '', stay));
    UI.seatButton(seat, party, function () { UI.closeSheet(); });
    box.appendChild(seat);
    if (b && b.phase !== 'lobby' && b.phase !== 'over' && keeper.dealt()) acts.push({ label: T('menu.end'), id: 'endBtn', onTap: function () { askEnd(); return false; } });
    acts.push({ label: T('party.close'), primary: true });
    UI.sheet({ title: T('app.name'), body: box, actions: acts });
  }
  // It ends for everybody, so one stray tap must not do it.
  function askEnd() {
    UI.sheet({ title: T('menu.end'), body: T('menu.endAsk'), actions: [
      { label: T('menu.endYes'), id: 'endYes', onTap: function () { party.send({ t: 'end' }); } },
      { label: T('menu.endNo'), id: 'endNo', primary: true }] });
  }
  function wire() {
    ring = UI.ring($('ring'));
    muteBtn();
    var seatA = UI.seatButton($('seatBtn'), party), seatB = UI.seatButton($('overSeat'), party);
    paintSeat = function () { seatA(); seatB(); };
    $('menuBtn').onclick = menu;
    $('startBtn').onclick = $('againBtn').onclick = function () { play('start'); party.send({ t: 'start' }); };
    $('lobbyBtn').onclick = function () { party.send({ t: 'lobby' }); };
    $('lapsSeg').addEventListener('click', function (e) { var x = e.target.closest('button'); if (x) { play('tap'); party.send({ t: 'laps', v: +x.getAttribute('data-v') }); } });
    $('words').addEventListener('click', function (e) {
      var x = e.target.closest('.w');
      if ((!x || x.disabled) && b && b.phase !== 'open' && keeper.cannotTap() === 'phase' && keeper.dealt()) UI.toast(T('words.wait'));
      if (!x || x.disabled) return;
      if (keeper.tap(+x.getAttribute('data-i'))) { mem.tapAt = Date.now(); play('tap'); render(); }
      // the same word again: sure. A double tap by accident is not.
      else if (+x.getAttribute('data-i') === keeper.choice() && Date.now() - mem.tapAt > 800 && keeper.sure()) { play('good'); render(); }
    });
    $('turn').addEventListener('click', function (e) {
      var x = e.target.closest('button'); if (!x) return;
      if (x.id === 'goBtn') { keeper.go(); play('tap'); } else if (x.id === 'nextBtn') { keeper.next(); play('tap'); }
    });
    window.addEventListener('resize', function () { if (party) render(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') UI.closeSheet(); });
    if (window.gifos && gifos.onBack) gifos.onBack(function () { UI.closeSheet(); });
    if (window.gifos && gifos.onLocaleChange) gifos.onLocaleChange(function () { Party.applyI18n(document); mem.html = {}; render(); });
  }
  function loop() {
    if (!party || !view) return;
    keeper.step();
    view = party.view(); b = view.board;
    bar(); strip(); audit();
    if (b && mem.slow !== slow()) { mem.slow = slow(); render(); }
    // three ticks before each pose and before each pose may end, for the actor, who is not reading the screen
    if (b && b.turn && b.turn.actor === me && (b.phase === 'move' || b.phase === 'hold' || b.phase === 'look')) {
      var s = Math.ceil(party.msLeft() / 1000), k = b.phase + b.turn.k + s;
      if (s <= 3 && s > 0 && k !== mem.tick) { mem.tick = k; play('tick'); }
    }
  }

  var ready = (window.gifos && gifos.i18n && gifos.i18n.load) ? gifos.i18n.load().catch(function () {}) : Promise.resolve();
  ready.then(function () {
    Party.applyI18n(document);
    party = Party.start({ game: TP.game, main: 'table', side: ['stage'], onChange: function () { if (ring) render(); }, mine: function () { return keeper ? keeper.mine() : null; } });
    keeper = new TP.Keeper(party);
    wire();
    loadSaved();
    render();
    if (party.ok) { setInterval(loop, 200); setInterval(stagePoll, 3000); stagePoll(); }
  });
})();
