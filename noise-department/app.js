// Noise Department screens. The rules are in game.js, the clips in sound.js, the secret-keeping in secret.js, the
// table (who plays, who keeps score, signed rows) in party-kit. This file draws what the board says and sends what
// the person does. A clip plays when this person taps it, on this device; and in the shared replay on every device
// whose player has already played that noise (or made it), at the same moment, after a countdown (together.js).
//
// Shared rows: 'table' (keys, intents, the board), 'clip' (one clip per player) and 'beat' (the shared countdown).
// Kept in the file (gifos.db 'save', private): the sound switch, and which briefs were seen tonight.
(function () {
  'use strict';
  var ND = window.NoiseDept, Party = window.Party, UI = Party.ui, T = Party.t, esc = UI.esc, SND = ND.sound;
  var $ = function (id) { return document.getElementById(id); };
  var party = null, keeper = null, beat = null, view = null, b = null, me = null, ring = null, paintSeat = null;
  var saveDb = null, prefs = { id: 'prefs', muted: false }, seen = { id: 'seen', ids: [], at: 0 };
  var mem = { screen: '', now: '', who: '', todo: '', html: {}, once: {}, tick: -1, seenSig: '', sound: {} };
  var rec = { busy: false, err: '', no: 0, at: 0 };
  var ALL = 'all';                      // what is playing: a clip's id, or this: the shared replay
  var rp = { began: {}, over: {}, tap: {} };      // the shared replays on this device, by name
  var playing = null, heard = {}, since = { key: '', at: 0 };
  var NIGHT_MS = 18 * 3600 * 1000;      // "tonight": a list older than this starts again
  var REC_S = 4;                        // recorded a little longer than a clip: the quiet start is cut off
  var ANSWER_MS = 20000;                // a recording request without an answer for this long: the button is free again
  var LATE_MS = 8000;                   // a clip that has not come by then: guess without it
  var CONFETTI = ['#c8321f', '#2f5fa8', '#e3b23c', '#fffaf0'];

  function name(id) {
    var i, ps = (view && view.players) || [];
    for (i = 0; i < ps.length; i++) if (ps[i].id === id && ps[i].name) return ps[i].name;
    return (b && b.names && b.names[id]) || T('party.someone');
  }
  function play(s) { Party.sound.play(s); }
  function once(key, fn) { if (mem.once[key]) return; mem.once[key] = 1; fn(); }
  function html(id, s) { if (mem.html[id] !== s) { mem.html[id] = s; $(id).innerHTML = s; } }
  function text(id, s) { if ($(id).textContent !== s) $(id).textContent = s; }
  function show(screen) {
    if (mem.screen === screen) return;
    mem.screen = screen;
    ['lobby', 'make', 'turn', 'vote', 'over'].forEach(function (s) { $(s).hidden = s !== screen; });
    $('app').setAttribute('data-screen', screen);
  }
  function setNow(s) { mem.now = s || ''; text('now', mem.now); }
  function hereIds() { return ((view && view.players) || []).filter(function (p) { return p.here; }).map(function (p) { return p.id; }); }
  function quote(s) { return T('quote', { text: s }); }
  function dealt() { return b.players.indexOf(me) >= 0 && view.seated; }

  // ---------------------------------------------------------------- clips ----
  // The sound of a clip: 'mine' is the take I have not handed in yet, else a player's id.
  function soundOf(id) {
    var a = id === 'mine' ? (keeper.take && keeper.take.a) : keeper.clip(id), m;
    if (!a) return null;
    m = mem.sound[id];
    if (!m || m.a !== a) { var f = SND.decode(a); m = mem.sound[id] = { a: a, f: f, bars: f ? SND.peaks(f, 34) : null }; }
    return m.f ? m : null;
  }
  // The play button: a strip of tape with the clip drawn on it.
  function tape(id, label, cls) {
    var s = soundOf(id), bars = '', i, h;
    if (s) for (i = 0; i < s.bars.length; i++) { h = Math.max(2, s.bars[i] * 36); bars += '<rect x="' + (i * 6 + 1) + '" y="' + (20 - h / 2).toFixed(1) + '" width="4" height="' + h.toFixed(1) + '" rx="1.5"/>'; }
    return '<button type="button" class="tape ' + (cls || '') + '" data-play="' + esc(id) + '"' + (s ? '' : ' disabled') + '><span class="knob" aria-hidden="true"></span>' +
      '<svg viewBox="0 0 204 40" preserveAspectRatio="none" aria-hidden="true">' + bars + '</svg><b>' + esc(s ? label : T('clip.coming')) + '</b></button>';
  }
  function paintTape() {
    var at = SND.at(), all = document.querySelectorAll('.tape'), i, on;
    for (i = 0; i < all.length; i++) {
      on = !!playing && all[i].getAttribute('data-play') === playing;
      if (all[i].classList.contains('on') !== on) { all[i].classList.toggle('on', on); all[i].setAttribute('aria-pressed', on ? 'true' : 'false'); }
      if (on) all[i].style.setProperty('--at', (Math.max(0, at) * 100).toFixed(1) + '%');
    }
    if (playing) requestAnimationFrame(paintTape);
  }
  function playClip(id) {
    var s = soundOf(id), key = b && b.turn ? b.turn.key : '', maker = b && b.turn ? b.turn.maker : '';
    if (!s) return;
    if (playing === id) { SND.stop(); return; }
    if (id === maker) keeper.hear();
    SND.play(s.f, function (ok) {
      if (playing === id) playing = null;
      if (key && maker === id) heard[key] = 1;
      if (ok === false) UI.toast(T('clip.noSound'), 'bad');
      paintTape(); render();
    });
    playing = id; paintTape(); render();
  }
  function hush() { if (playing) SND.stop(); }

  // ---------------------------------------------------------------- all together ----
  // The shared replay. A device whose player has played this noise (or made it) joins by itself; any other shows the bars
  // and a button. Tapped before the noise: it joins the others. Tapped later: it plays from the start, and the answer
  // waits for it on that device.
  function mayJoin(k) { var t = b.turn; return SND.ready() && !!(rp.tap[k] || heard[t.key] || t.maker === me || rp.over[t.key + '.1']); }
  function joinReplay() {
    var k = beat.key(), at = beat.at(), s, left, secs;
    if (!k || at === null || rp.began[k] || !mayJoin(k)) return;
    s = soundOf(b.turn.maker); left = (at - Date.now()) / 1000;
    if (!s || left > 0.7) return;
    secs = s.f.length / SND.RATE;
    if (left < 0.25 - secs && !rp.tap[k]) return;
    startReplay(k, s, rp.tap[k] && left < 0 ? 0 : at);
  }
  function startReplay(k, s, at) {
    rp.began[k] = 1;
    SND.play(s.f, function (ok) {
      if (playing === ALL) playing = null;
      if (ok) rp.over[k] = 1; else if (ok === false) { rp.began[k] = 0; rp.tap[k] = 0; }
      render();
    }, at, k);
    playing = ALL; render();
  }
  function tapReplay() { var k = beat.key(); if (!k) return; rp.tap[k] = 1; SND.wake(); joinReplay(); render(); }
  // The large bars: they stand still and grey through 3, 2, 1, then each jumps as the noise passes it.
  function paintBars() {
    var box = document.querySelector('#stage .all'), at, t, s, els, i, d, n, len, still, x;
    if (!box) { mem.raf = 0; return; }
    mem.raf = requestAnimationFrame(paintBars);
    if (b.turn && (s = soundOf(b.turn.maker))) {
      len = s.f.length / SND.RATE * 1000; at = beat.about(); t = at === null ? -1e9 : Date.now() - at;
      if (b.phase !== 'replay' && playing !== ALL) t = len;
      if (playing === ALL && t > 0) t = Math.max(0, SND.at() * len);
      n = t < 0 && t > -1e8 ? String(Math.min(3, Math.ceil(-t / ND.BEAT_MS))) : '';
      x = box.querySelector('.count');
      if (x.textContent !== n) {
        x.textContent = mem.count = n; strip(); x.classList.remove('beat'); void x.offsetWidth; x.classList.add('beat');
        if (n && SND.ready()) play('tick');
      }
      box.classList.toggle('on', t >= 0 && t < len);
      still = Party.reducedMotion(); els = box.querySelectorAll('.bars i'); d = t / len * els.length;
      for (i = 0; i < els.length; i++) {
        x = t >= 0 && t < len ? Math.max(0, 1 - Math.abs(i + 0.5 - d) / 4) : 0;
        els[i].className = d > i ? 'past' : '';
        els[i].style.transform = still || !x ? '' : 'scaleY(' + (1 + x * (0.45 + 0.35 * Math.sin(t / 28 + i))).toFixed(2) + ')';
      }
    }
  }
  function bigBars(id, foot) {
    var s = soundOf(id), out = '', i;
    if (s) for (i = 0; i < s.bars.length; i++) out += '<i style="height:' + Math.max(4, Math.round(s.bars[i] * 74)) + '%"></i>';
    return '<div class="all"><small>' + esc(T('replay.title')) + '</small><div class="barbox" aria-hidden="true"><div class="bars">' + out + '</div><b class="count"></b></div>' + foot + '</div>';
  }

  // The microphone is GifOS's: it shows its own sheet while it records and hands over the finished recording.
  function record() {
    if (rec.busy || !keeper.canMake()) return;
    if (!window.gifos || !gifos.recordAudio) { rec.err = 'none'; render(); return; }
    hush(); SND.wake();
    var gid = b.gid, no = ++rec.no;
    rec.busy = true; rec.err = ''; rec.at = performance.now(); render();
    gifos.recordAudio({ maxSeconds: REC_S }).then(function (r) { return SND.take(r.bytes); }).then(function (k) {
      var last = rec.no === no;
      if (last) rec.busy = false;
      // a late answer still counts while there is no other take; one from an earlier game does not
      if (b && b.gid === gid && (last || !keeper.take)) {
        if (keeper.setTake(k.a, k.ms)) rec.err = ''; else if (last) UI.toast(T('make.tooLate'), 'bad');
      }
      render();
    }).catch(function (e) {
      var m = String((e && e.message) || e);
      if (rec.no !== no) return;
      rec.busy = false;
      rec.err = /cancel/i.test(m) ? '' : m === 'silent' ? 'silent' : m === 'unreadable' ? 'unreadable' : 'none';
      if (rec.err) play('bad');
      render();
    });
  }
  // A request may never be answered (a permission question left open). It does not hold the button for good: not longer
  // than ANSWER_MS, and not past the recording time.
  function freeRec() {
    if (rec.busy && (!b || b.phase !== 'make' || performance.now() - rec.at > ANSWER_MS)) { rec.busy = false; if (!b || b.phase !== 'make') rec.no++; return true; }
    return false;
  }

  // ---------------------------------------------------------------- render ----
  function render() {
    view = party.view(); b = view.board; me = view.me; mem.offer = false;
    if (!party.ok) { show('lobby'); setNow(T('party.needsNewer')); $('startBtn').hidden = true; return; }
    if (!b) { show('lobby'); renderLobby(); bar(); strip(); return; }
    keeper.step(); beat.step(); keepSeen(); freeRec();
    var key = b.phase + (b.turn ? b.turn.key : '') + b.gid;
    if (since.key !== key) {
      since = { key: key, at: performance.now() };
      if (b.phase !== 'open' && !(b.phase === 'show' && playing === ALL)) hush();
      UI.closeSheet();      // a menu that was open when the game went on does not lie over the next step
    }
    joinReplay();
    if (b.phase === 'lobby') { show('lobby'); renderLobby(); }
    else if (b.phase === 'over') { show('over'); renderOver(); }
    else if (b.phase === 'deal' || b.phase === 'make') { show('make'); renderMake(); }
    else if (b.phase === 'vote' || b.phase === 'count') { show('vote'); renderVote(); }
    else { show('turn'); renderTurn(); }
    bar(); strip(); alarm();
    if (paintSeat) paintSeat();
  }
  // What this copy has to tell its player: { full, brief, key }, or null. The brief words are for the strip on a phone.
  function warning() {
    var l = keeper && keeper.late;
    if (!keeper || !b) return null;
    if (keeper.broken) return { full: T('warn.sealed', { name: name(keeper.broken) }), brief: T('strip.doubt'), key: '' };
    if (keeper.alarm) return { full: T('warn.scores', { name: name(view.scorekeeper) }), brief: T('strip.doubt'), key: '' };
    return l ? { full: T('late.' + l.k, { name: name(l.by) }), brief: T('strip.late'), key: l.k + (b.turn ? b.turn.key : '') } : null;
  }
  function alarm() {
    var w = warning();
    if (w) { text('alarm', w.full); once('al' + w.key + b.gid, function () { play('bad'); }); }
    if ($('alarm').hidden === !!w) $('alarm').hidden = !w;
  }
  function clockOn() { return !!(b && b.phase !== 'lobby' && b.phase !== 'over' && b.phase !== 'deal' && b.phase !== 'replay' && view.clockMs > 0); }
  function bar() {
    var sub = '';
    if (b && b.turn) sub = T('bar.noise', { n: b.turn.no, of: b.turn.no + ND.turnsLeft(b) });
    else if (b && b.phase === 'make') sub = T('bar.make');
    else if (b && b.phase === 'vote') sub = T('bar.vote');
    text('barSub', sub);
    ring.set(clockOn() ? party.msLeft() : 0, clockOn() ? view.clockMs : 0);
  }
  // A phone in a meeting before Full screen: one line, and the clip can be played from there.
  function strip() {
    var warn = warning(), ch = [], id = b && b.turn && b.phase === 'listen' && b.turn.maker !== me ? b.turn.maker : null;
    if (id && soundOf(id) && (keeper.cannotPick() !== 'picked')) ch.push({ label: T(playing === id ? 'clip.stop' : heard[b.turn.key] ? 'clip.again' : 'clip.play'), onTap: function () { playClip(id); } });
    if (b && b.phase === 'show' && b.turn.maker === me && playing !== ALL) ch.push({ label: T(ND.turnsLeft(b) ? 'show.next' : 'show.last'), onTap: function () { keeper.next(); } });      // showing on camera, the faces in view
    if (mem.offer) ch.push({ label: T('replay.tap'), onTap: tapReplay });
    UI.strip({ who: mem.who || 'Noise Department', todo: (warn ? warn.brief + ' ' : '') + (b && b.phase === 'replay' && mem.count ? mem.count + ' \u2026 ' : '') + (mem.todo || mem.now), msLeft: clockOn() ? party.msLeft() : 0, msTotal: clockOn() ? view.clockMs : 0, choice: ch });
  }
  function status(id) {      // what a player is doing while everyone records
    return b.clips[id] ? 'in' : b.out[id] ? 'ears' : b.deal[id] ? 'busy' : 'ears';
  }

  // ---------------------------------------------------------------- the first screen ----
  function renderLobby() {
    var ps = (view && view.players) || [], here = hereIds().length, need = ND.MIN - here, stay = here >= 2 ? party.sharerLine() : '';
    UI.chips($('lobbyChips'), ps.map(function (p) { return { id: p.id, name: p.name, me: p.me, here: p.here }; }));
    $('english').hidden = Party.lang().indexOf('en') === 0;
    $('startBtn').hidden = false; $('startBtn').disabled = !b || !view.seated || need > 0;
    $('sharerLine').hidden = !stay; text('sharerLine', stay);
    mem.who = ''; mem.todo = '';
    setNow(!b ? T('party.setting') : !view.seated ? T('party.youWatch') : need > 0 ? T('party.needs', { n: need }) : here < 4 ? T('lobby.nowFew') : T('lobby.now'));
    fit($('lobby'));
  }

  // ---------------------------------------------------------------- recording ----
  function renderMake() {
    var h = keeper.hand(), dealing = b.phase === 'deal', mine = dealt() && !!b.deal[me], pic = mine ? ND.picture(b.deal[me].pool[0]) : '', st = mine ? status(me) : 'ears', brief = '', desk = '', err = '', left;
    mem.who = T('bar.make'); mem.todo = '';
    left = b.players.filter(function (id) { return hereIds().indexOf(id) >= 0 && status(id) === 'busy'; }).length;
    if (dealing) {
      brief = '<small>' + esc(T('make.form')) + '</small><h2>\u2026</h2>'; setNow(T('make.dealing'));
    } else if (!mine) {
      brief = '<small>' + esc(T('make.form')) + '</small><h2>' + esc(T('make.lateTitle')) + '</h2><p>' + esc(T('make.late')) + '</p><p class="fine cam">' + esc(T('cam.line')) + '</p>';
      setNow(view.seated ? T('make.lateNow') : T('party.youWatch'));
    } else if (st === 'ears') {
      brief = '<small>' + esc(T('make.form')) + '</small><h2>' + esc(T(b.out[me] === 'lost' ? 'make.lost' : 'make.ears')) + '</h2><p>' + esc(T('make.earsLine')) + '</p>';
      if (b.out[me] === 'pass') desk = '<button type="button" class="ghost" id="unpassBtn">' + esc(T('make.unpass')) + '</button>';
      setNow(T('make.wait', { n: left }));
    } else {
      brief = '<small>' + esc(T('make.yours')) + '</small>' + pic + '<h2>' + esc(h ? ND.text(h.target) : '\u2026') + '</h2>' +
        (st === 'in' ? '<span class="stamp big-stamp">' + esc(T('make.handed')) + '</span>' : '<p>' + esc(T('make.with')) + '</p><span class="stamp">' + esc(T('make.secret')) + '</span>');
      if (st === 'in') {
        desk = tape(me, T('clip.listen')); setNow(T('make.wait', { n: left }));
      } else if (keeper.take) {
        desk = tape('mine', T('clip.listen')) + '<div class="btns two"><button type="button" class="ghost" id="recBtn"' + (rec.busy ? ' disabled' : '') + '>' + esc(T('make.again')) + '</button>' +
          '<button type="button" class="big" id="handBtn"' + (rec.busy ? ' disabled' : '') + '>' + esc(T('make.hand')) + '</button></div>' +
          '<button type="button" class="link" id="passBtn">' + esc(T('make.drop')) + '</button>';
        setNow(T('make.check'));
      } else {
        // while GifOS records, its box lies over the middle of the screen: the order is repeated on the button below it
        desk = '<p class="mute"><span class="i-mute" aria-hidden="true"></span>' + esc(T('make.mute')) + '</p>' +
          '<button type="button" class="big rec" id="recBtn"' + (rec.busy || !h ? ' disabled' : '') + '><i aria-hidden="true"></i>' + (rec.busy ? '<span>' + esc(T('make.recording')) + '<br>' + esc(h ? quote(ND.text(h.target)) : '') + '</span>' : esc(T('make.record'))) + '</button>' +
          '<button type="button" class="link" id="passBtn">' + esc(T('make.pass')) + '</button>';
        setNow(T('make.now'));
        mem.who = h ? quote(ND.text(h.target)) : ''; mem.todo = T('make.stripTodo');
      }
      if (rec.err && st === 'busy') err = T('mic.' + rec.err);
      once('mk' + b.gid, function () { play('start'); });
    }
    if (st === 'in') once('in' + b.gid, function () { play('good'); });
    html('brief', brief); html('desk', desk);
    $('micErr').hidden = !err; text('micErr', err);
    html('makeChips', dealing ? '' : b.players.map(function (id) {
      var s = status(id), here = hereIds().indexOf(id) >= 0;
      return '<span class="slot s-' + s + (here ? '' : ' gone') + '"><i aria-hidden="true">' + (s === 'in' ? '\u2713' : s === 'ears' ? '?' : '\u25CF') + '</i><b>' + esc(name(id)) + '</b><span>' + esc(here ? T('slot.' + s) : T('party.away')) + '</span></span>';
    }).join(''));
    fit($('make'));
  }

  // ---------------------------------------------------------------- one noise ----
  function renderTurn() {
    var t = b.turn, id = t.maker, mine = id === me, who = name(id), phase = b.phase, late = !mine && !dealt(), my = keeper.myPick(), why = keeper.cannotPick();
    var others = b.players.filter(function (x) { return x !== id && hereIds().indexOf(x) >= 0; }), clip = soundOf(id), gate = playing === ALL, again = !!t.gain && t.plays > 1, name1 = t.key + '.' + t.plays;
    if (gate && phase === 'show') phase = 'replay';      // the answer waits until the noise has ended on this device
    var lost = !clip && performance.now() - since.at > LATE_MS, open = why === '' && (heard[t.key] || lost);
    var stage = '', cards = '', under = '', now = '', i, cls, tag, picks, show4 = false, br = t.opts && t.target != null ? ND.text(t.opts[t.target]) : '', h;
    mem.who = mine ? T('turn.yours') : T('turn.of', { name: who }); mem.todo = ''; mem.offer = false;

    if (phase === 'void') {
      stage = '<div class="form void"><small>' + esc(T('void.title')) + '</small><h2>' + esc(T('void.' + (t.end || 'left'), { name: who })) + '</h2><p>' + esc(T('void.none')) + '</p></div>';
      now = T('void.none'); once('vd' + t.key, function () { play('bad'); });
    } else if (phase === 'replay') {
      mem.offer = !!clip && !gate && !rp.over[name1] && !mayJoin(name1);
      stage = bigBars(id, mem.offer ? '<button type="button" class="big" id="hearBtn">' + esc(T('replay.tap')) + '</button>' : clip ? '' : '<p class="fine strong">' + esc(T('clip.lost')) + '</p>');
      now = T(gate && SND.at() > 0 ? 'replay.on' : again ? 'replay.more' : 'replay.count');
      if (again) { mem.who = quote(br); } else if (my !== null) mem.who = T('card.yours') + ': ' + quote(ND.text(t.opts[my]));
    } else if (phase === 'show') {
      picks = Object.keys(t.opened).length; i = t.gain[id] | 0;
      stage = '<div class="form said"><small>' + esc(mine ? T('show.you') : T('show.was', { name: who })) + '</small>' + ND.picture(t.opts[t.target]) + '<h2>' + esc(br) + '</h2><p>' + esc(picks ? T('show.count', { n: i, of: picks }) : T('show.nobody')) + '</p></div>' +
        (rp.over[t.key + '.1'] && t.plays > 0 && playing !== id ? '' : tape(id, T('clip.again'), 'small'));
      if (keeper.warn === 'mine') now = T('warn.mine');
      else if (keeper.warn === 'check') now = T('warn.check');
      else now = playing ? T('show.hush') : mine ? T('show.demoYou') : T('show.demo', { name: who });
      mem.who = quote(br); mem.todo = (t.opened[me] && !playing ? T((t.gain[me] | 0) > 0 ? 'strip.right' : 'strip.wrong') + ' ' : '') + now;
      under = mine ? '<div class="btns two">' + (t.plays < ND.PLAYS ? '<button type="button" class="ghost" id="againAll">' + esc(T('show.again')) + '</button>' : '') +
        '<button type="button" class="ghost" id="nextBtn">' + esc(T(ND.turnsLeft(b) ? 'show.next' : 'show.last')) + '</button></div>' : '';
      under += '<p class="fine cam">' + esc(T('cam.show')) + '</p>';
      if (t.objected.length) under += '<p class="fine strong">' + esc(T('show.objected', { names: t.objected.map(name).join(', ') })) + '</p>';
      once('sh' + t.key, function () {
        $('turn').classList.add('fresh'); play('reveal');
        if ((t.gain[me] | 0) > 0) { play('good'); Party.confetti({ colors: CONFETTI, count: 40 }); } else if (t.opened[me]) play('bad');
      });
    } else if (mine) {
      h = keeper.hand();
      stage = '<div class="form"><small>' + esc(T('turn.yourNoise')) + '</small>' + (h ? ND.picture(h.target) : '') + '<h2>' + esc(h ? ND.text(h.target) : '\u2026') + '</h2><p>' + esc(T('turn.hush')) + '</p></div>';
      under = '<p class="tally"><b>' + t.picks.length + ' / ' + others.length + '</b> ' + esc(T('turn.guessed')) + '</p><div class="ears">' + others.map(function (x) {
        var s = t.picks.some(function (p) { return p.id === x; }) ? 'in' : t.heard.indexOf(x) >= 0 ? 'hear' : 'wait';
        return '<span class="ear s-' + s + '"><i aria-hidden="true">' + (s === 'in' ? '\u2713' : s === 'hear' ? '\u266A' : '\u2026') + '</i><b>' + esc(name(x)) + '</b><span>' + esc(T('ear.' + s)) + '</span></span>';
      }).join('') + '</div>';
      now = phase === 'open' ? T('open.wait') : T('turn.nowMaker');
    } else {
      stage = '<div class="player"><p class="mute"><span class="i-mute" aria-hidden="true"></span>' + esc(T('turn.mute')) + '</p>' + tape(id, T(heard[t.key] ? 'clip.again' : 'clip.play')) +
        (lost ? '<p class="fine strong">' + esc(T('clip.lost')) + '</p>' : '') + '</div>';
      if (late) { now = T('turn.late'); under = '<p class="fine cam">' + esc(T('cam.line')) + '</p>'; }
      else if (phase === 'open') now = T('open.wait');
      else if (why === 'picked') now = T('turn.locked', { n: Math.max(0, others.length - t.picks.length) });
      else now = open ? T('turn.guess') : T('turn.listen', { name: who });
      if (why === 'picked' && my !== null) mem.who = T('card.yours') + ': ' + quote(ND.text(t.opts[my]));
      else if (open) mem.todo = T('strip.guess');
      once('ls' + t.key, function () { play('pop'); });
    }
    if (t.opts && phase !== 'void' && (!mine || phase === 'show' || phase === 'replay')) {
      show4 = phase === 'show' || again;
      for (i = 0; i < t.opts.length; i++) {
        cls = 'card'; tag = ''; picks = '';
        if (my === i) { cls += ' mine'; tag = '<span class="tag">' + esc(T('card.yours')) + '</span>'; }
        if (show4) {
          if (i === t.target) { cls += ' right'; tag += '<span class="stamp">\u2713 ' + esc(T('card.right')) + '</span>'; }
          picks = Object.keys(t.opened).filter(function (x) { return t.opened[x].v === i; }).map(function (x) {
            return '<span class="pick' + (x === me ? ' me' : '') + (t.objected.indexOf(x) >= 0 ? ' struck' : '') + '">' + esc(name(x)) + (t.gain[x] ? ' <b>+' + t.gain[x] + '</b>' : '') + '</span>';
          }).join('');
        }
        cards += '<button type="button" class="' + cls + '" data-i="' + i + '"' + (open ? '' : ' disabled') + (my === i ? ' aria-pressed="true"' : '') + '><i class="box" aria-hidden="true">' +
          (show4 && i === t.target ? '\u2713' : my !== i ? '' : show4 ? '\u2715' : '<u></u>') + '</i><span class="txt">' + esc(ND.text(t.opts[i])) + '</span>' + tag + (picks ? '<span class="who">' + picks + '</span>' : '') + '</button>';
      }
    }
    if (phase !== 'show') $('turn').classList.remove('fresh');
    html('stage', stage); html('cards', cards); html('under', under);
    $('cards').hidden = !cards; $('turn').classList.toggle('solo', !cards);
    if (phase === 'replay' && !mem.raf) mem.raf = requestAnimationFrame(paintBars);
    $('turn').setAttribute('data-phase', phase); $('turn').classList.toggle('known', show4); $('turn').classList.toggle('shut', !open && phase === 'listen' && why === '');
    setNow(now);
    UI.chips($('chips'), ND.standing(b).map(function (r) { return { id: r.id, name: name(r.id), me: r.id === me, here: hereIds().indexOf(r.id) >= 0, pts: r.pts, mark: r.id === id ? 'holder' : '' }; }));
    fit($('turn'));
  }
  // Everything of this step on one screen, also with twelve long names: the paper gets tighter until it fits. If it still
  // does not, a shadow at the lower edge says that there is more.
  var TIGHT = ['tight0', 'tight1', 'tight2', 'tight3', 'tight4'];
  function fit(el) {
    var i;
    TIGHT.concat('more').forEach(function (c) { el.classList.remove(c); });
    function over() { return el.scrollHeight > el.clientHeight + 1; }
    for (i = 0; i < TIGHT.length && over(); i++) el.classList.add(TIGHT[i]);
    if (over()) el.classList.add('more');
  }

  // ---------------------------------------------------------------- the funniest noise ----
  function briefOf(id) { var l = (b.log || []).filter(function (x) { return x.m === id; })[0]; return l ? ND.text(l.b) : ''; }
  function renderVote() {
    var why = keeper.cannotVote(), my = keeper.myVote();
    mem.who = my ? T('vote.yours') + ': ' + quote(briefOf(my)) : T('bar.vote'); mem.todo = why ? '' : T('strip.vote');
    setNow(b.phase === 'count' ? T('open.wait') : why === 'watch' ? T('vote.watch') : why === 'picked' ? T('vote.locked') : T('vote.now'));
    html('clips', b.vote.list.map(function (id) {
      var own = id === me;
      return '<div class="entry' + (my === id ? ' mine' : '') + '"><div class="cap"><b>' + esc(briefOf(id)) + '</b><span>' + esc(T('vote.by', { name: name(id) })) + '</span></div>' + tape(id, T('clip.play'), 'small') +
        '<button type="button" class="vote" data-vote="' + esc(id) + '"' + (own || why ? ' disabled' : '') + (my === id ? ' aria-pressed="true"' : '') + '>' + esc(own ? T('vote.own') : my === id ? '\u2713 ' + T('vote.yours') : T('vote.this')) + '</button></div>';
    }).join(''));
    once('vt' + b.gid, function () { play('start'); });
  }

  // ---------------------------------------------------------------- the final score ----
  function renderOver() {
    var rows = ND.standing(b), top = rows.filter(function (r) { return r.rank === 1; }), aw = ND.awards(b), here = hereIds().length, s = '', any = rows.some(function (r) { return r.pts > 0; });
    var head = b.note ? T('over.' + b.note) : '';
    var win = !any ? T('over.nobody') : top.length === 1 ? T('over.wins', { name: name(top[0].id) }) : T('over.tie', { names: top.map(function (r) { return name(r.id); }).join(', ') });
    html('winner', '<small>' + esc(T('over.title')) + '</small><h2>' + esc(win) + '</h2>' + (head ? '<p class="note">' + esc(head) + '</p>' : ''));
    html('funny', aw.funny ? aw.funny.ids.map(function (id) {
      return '<div class="entry prize"><div class="cap"><small>' + esc(T('award.funny')) + ' +' + ND.FUNNY + '</small><b>' + esc(briefOf(id)) + '</b><span>' + esc(T('award.funny.line', { name: name(id), n: aw.funny.n })) + '</span></div>' + tape(id, T('clip.again'), 'small') + '</div>';
    }).join('') : '');
    html('standings', rows.map(function (r) { return '<li class="' + (r.id === me ? 'me' : '') + '"><span class="rank">' + r.rank + '</span><span class="nm">' + esc(name(r.id)) + '</span><b>' + r.pts + '</b></li>'; }).join(''));
    function award(k, o) { return '<p class="award"><b>' + esc(T('award.' + k)) + '</b> ' + esc(T('award.' + k + '.line', { name: name(o.id), n: o.n, of: o.of, text: o.b == null ? '' : quote(ND.text(o.b)) })) + '</p>'; }
    if (aw.ears) s += award('ears', aw.ears);
    if (aw.miss) s += '<p class="award"><b>' + esc(T('award.miss')) + '</b> ' + esc(T('award.miss.line', { name: name(aw.miss.id), n: aw.miss.n, text: quote(ND.text(aw.miss.b)), other: quote(ND.text(aw.miss.w)) })) + '</p>';
    if (aw.mystery) s += award('mystery', aw.mystery); else if (aw.clear) s += award('clear', aw.clear);
    html('awards', s);
    $('againBtn').disabled = !view.seated || here < ND.MIN;
    mem.who = win; mem.todo = b.scores[me] == null ? '' : T('strip.you', { n: b.scores[me] | 0 });
    setNow(!view.seated ? T('party.youWatch') : here < ND.MIN ? T('party.needs', { n: ND.MIN - here }) : T('over.now'));
    fit($('over'));
    once('ov' + b.gid, function () { if (any && !b.note) { play('win'); Party.confetti({ colors: CONFETTI }); } });
  }

  // ---------------------------------------------------------------- saved in the file ----
  function keepSeen() {
    if (!b || !b.used) return;
    var idle = b.phase === 'lobby' || b.phase === 'over', ids = idle ? seen.ids.slice() : [], sig;
    b.used.forEach(function (i) { if (ids.indexOf(i) < 0) ids.push(i); });
    sig = ids.join(','); if (sig === mem.seenSig) return; mem.seenSig = sig;
    if (sig === seen.ids.join(',')) return;
    seen.ids = ids; seen.at = Date.now(); keeper.saved = ids.slice();
    if (saveDb) saveDb.put(seen).catch(function () {});
  }
  function loadSaved() {
    try { saveDb = window.gifos ? gifos.db('save') : null; } catch (e) { saveDb = null; }
    if (!saveDb) return;
    saveDb.get('prefs').then(function (row) { if (row) { prefs = row; Party.sound.muted = !!row.muted; muteBtn(); } }).catch(function () {});
    saveDb.get('seen').then(function (row) {
      if (!row || !Array.isArray(row.ids) || !(Date.now() - row.at < NIGHT_MS)) return;
      row.ids.forEach(function (i) { if (seen.ids.indexOf(i) < 0) seen.ids.push(i); });
      seen.at = row.at; keeper.saved = seen.ids.slice(); mem.seenSig = ''; render();
    }).catch(function () {});
  }
  function muteBtn() { UI.muteButton($('muteBtn'), function (m) { prefs.muted = m; if (saveDb) saveDb.put(prefs).catch(function () {}); }); }

  // ---------------------------------------------------------------- what the person does ----
  function menu() {
    var box = UI.el('div', 'menu'), seat = UI.el('button', 'pk-btn'), stay = party.sharerLine(), acts = [];
    if (view && view.scorekeeper) box.appendChild(UI.el('p', '', T('menu.sk', { name: name(view.scorekeeper) })));
    if (stay) box.appendChild(UI.el('p', 'fine', stay));
    UI.seatButton(seat, party, function () { UI.closeSheet(); }); box.appendChild(seat);
    if (b && b.phase !== 'lobby' && b.phase !== 'over' && dealt()) acts.push({ label: T('menu.end'), id: 'endBtn', onTap: function () { party.send({ t: 'end' }); } });
    acts.push({ label: T('party.close'), primary: true });
    UI.sheet({ title: 'Noise Department', body: box, actions: acts });
  }
  function wire() {
    ring = UI.ring($('ring')); muteBtn();
    var seatA = UI.seatButton($('seatBtn'), party), seatB = UI.seatButton($('overSeat'), party);
    paintSeat = function () { seatA(); seatB(); };
    $('menuBtn').onclick = menu;
    $('startBtn').onclick = $('againBtn').onclick = function () { play('start'); party.send({ t: 'start' }); };
    $('lobbyBtn').onclick = function () { party.send({ t: 'lobby' }); };
    document.querySelector('main').addEventListener('click', function (e) {
      var x = e.target.closest('button'); if (!x || x.disabled) return;
      if (x.hasAttribute('data-play')) playClip(x.getAttribute('data-play'));
      else if (x.classList.contains('card')) { if (keeper.pick(+x.getAttribute('data-i'))) { play('tap'); render(); } }
      else if (x.hasAttribute('data-vote')) { if (keeper.vote(x.getAttribute('data-vote'))) { play('tap'); render(); } }
      else if (x.id === 'recBtn') record();
      else if (x.id === 'handBtn') { hush(); keeper.accept(); render(); }
      else if (x.id === 'passBtn') { rec.err = ''; hush(); keeper.pass(); play('tap'); }
      else if (x.id === 'unpassBtn') { keeper.unpass(); play('tap'); }
      else if (x.id === 'hearBtn') tapReplay();
      else if (x.id === 'againAll') { hush(); keeper.again(); play('tap'); }
      else if (x.id === 'nextBtn') { keeper.next(); play('tap'); }
    });
    window.addEventListener('resize', function () { if (party) render(); });
    window.addEventListener('keydown', function (e) { if (e.key === 'Escape') UI.closeSheet(); });
    if (window.gifos && gifos.onBack) gifos.onBack(function () { UI.closeSheet(); });
    if (window.gifos && gifos.onLocaleChange) gifos.onLocaleChange(function () { Party.applyI18n(document); mem.html = {}; render(); });
  }
  function loop() {
    if (!party || !view) return;
    var had = !!keeper.take;
    keeper.step(); beat.step();
    if (had && !keeper.take) { render(); return; }      // the last take was handed in for the player
    view = party.view(); b = view.board; bar(); strip(); alarm();
    if (!b) return;
    if (freeRec()) render();
    joinReplay();
    if (b.phase === 'replay' && mem.said !== (playing === ALL && SND.at() > 0)) { mem.said = playing === ALL && SND.at() > 0; render(); }
    // a clip that is still on its way: look again (its row may come without any change on the board)
    if (b.phase === 'listen' && !(b.turn && soundOf(b.turn.maker)) || (mem.lostKey !== (b.turn && b.turn.key) && b.phase === 'listen' && performance.now() - since.at > LATE_MS)) { mem.lostKey = b.turn && b.turn.key; render(); }
    var s = Math.ceil(party.msLeft() / 1000), wait = (b.phase === 'listen' && !keeper.cannotPick()) || (b.phase === 'make' && keeper.canMake() && !rec.busy);
    if (wait && !playing && s <= 5 && s > 0 && s !== mem.tick) { mem.tick = s; play('tick'); }
  }

  var ready = (window.gifos && gifos.i18n && gifos.i18n.load) ? gifos.i18n.load().catch(function () {}) : Promise.resolve();
  ready.then(function () {
    Party.applyI18n(document);
    party = Party.start({ game: ND.game, main: 'table', side: [ND.CLIP, ND.BEAT], onChange: function () { if (ring) render(); }, mine: function () { return keeper ? keeper.mine() : null; } });
    keeper = new ND.Keeper(party); beat = new ND.Together(party);
    window.__noise = { plays: SND.plays, ahead: function () { return beat.ahead(); } };      // for tests and support
    wire(); loadSaved(); render();
    if (party.ok) setInterval(loop, 250);
  });
})();
