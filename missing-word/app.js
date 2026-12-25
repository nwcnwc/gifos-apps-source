// The Missing Word screens. The rules are in game.js, the votes in secret.js, the table (who plays, who keeps score,
// signed rows) in party-kit. This file only draws what the board says and sends what the person does.
//
// Shared rows this app writes (each person writes only their own):
//   table  key / intents / the board (party-kit)
//   stage  'mid:<id>' the id this person has in the meeting, so the table can ask the meeting to put the speaker
//          on the Stage
// Kept in the file (gifos.db 'save', private): the sound switch, and which topics this device had tonight.
(function () {
  'use strict';
  var MW = window.MissingWord, Party = window.Party, UI = Party.ui, T = Party.t, esc = UI.esc;
  var $ = function (id) { return document.getElementById(id); };
  var NIGHT_MS = 18 * 3600 * 1000;      // "tonight": a list older than this starts again
  var CONFETTI = ['#e2231a', '#111111', '#ffffff', '#ffd91a'];
  var party = null, keeper = null, view = null, b = null, me = null, ring = null, paintSeat = null;
  var saveDb = null, prefs = { id: 'prefs', muted: false }, seen = { id: 'seen', ids: [], at: 0 };
  var mem = { screen: '', now: '', html: {}, once: {}, tick: -1, seenSig: '', who: '', todo: '', choice: null, step: '', wKey: '', wN: 0, slam: null };
  var stage = { on: false, me: '', staged: [], want: '|', pub: '' };

  function name(id) {
    var i, ps = (view && view.players) || [];
    for (i = 0; i < ps.length; i++) if (ps[i].id === id && ps[i].name) return ps[i].name;
    return (b && b.names && b.names[id]) || T('party.someone');
  }
  // a word goes missing: a low double thud
  Party.sound.tunes.slam = [[196, 0, 0.1, 'triangle', 0.12], [98, 0.05, 0.24, 'triangle', 0.13], [330, 0.02, 0.05, 'square', 0.02]];
  function play(s) { Party.sound.play(s); }
  function once(key, fn) { if (mem.once[key]) return; mem.once[key] = 1; fn(); }
  function html(id, s) { if (mem.html[id] !== s) { mem.html[id] = s; $(id).innerHTML = s; } }
  function show(screen) {
    if (mem.screen === screen) return;
    mem.screen = screen;
    ['lobby', 'turn', 'over'].forEach(function (s) { $(s).hidden = s !== screen; });
    $('app').setAttribute('data-screen', screen);
  }
  function setNow(text) { mem.now = text || ''; if ($('now').textContent !== mem.now) $('now').textContent = mem.now; }
  function hereIds() { return ((view && view.players) || []).filter(function (p) { return p.here; }).map(function (p) { return p.id; }); }
  function dealt() { return !!(b && b.players && b.players.indexOf(me) >= 0 && view.seated); }
  function quoted(words) {
    var q = words.map(function (w) { return T('quote', { text: w }); });
    return q.length > 2 ? T('quote.or3', { a: q[0], b: q[1], c: q[2] }) : q.length > 1 ? T('quote.or', { a: q[0], b: q[1] }) : q[0] || '';
  }
  // Up to three names, or how many people it was.
  function people(ids) { return ids.length > 3 ? T('award.many', { n: ids.length }) : ids.map(name).join(', '); }
  // Seconds left to talk in this turn, as the players see them: running, stopped by a call, or what was left at the end.
  function talkShown(t) { return b.phase === 'talk' ? MW.talkLeft(party.msLeft()) : b.phase === 'end' ? MW.TALK_MS - t.ms : MW.talkLeft(t.left); }
  function button(id, cls, label, off, sub) {
    return '<button type="button" id="' + id + '" class="' + cls + '"' + (off ? ' disabled' : '') + '><span>' + esc(label) + '</span>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</button>';
  }

  // ---------------------------------------------------------------- render ----
  function render() {
    view = party.view(); b = view.board; me = view.me;
    closeOld();
    if (!party.ok) { show('lobby'); setNow(T('party.needsNewer')); $('startBtn').hidden = true; $('lapsRow').hidden = true; return; }
    if (b) { keeper.step(); keepSeen(); }
    if (!b || b.phase === 'lobby') { show('lobby'); renderLobby(); }
    else if (b.phase === 'over') { show('over'); renderOver(); }
    else { show('turn'); renderTurn(); }
    clocks();
    if (paintSeat) paintSeat();
    alarm(); stageWant();
  }
  // The clock as the players see it: it stops at 0 a moment before the scorekeeper closes the phase.
  function shownClock() {
    var left = party.msLeft();
    if (!b || !view || !(view.clockMs > 0) || b.phase === 'lobby' || b.phase === 'over') return { left: 0, of: 0 };
    if (b.phase === 'talk') return { left: MW.talkLeft(left), of: MW.TALK_MS };
    if (b.phase === 'vote') return { left: MW.voteLeft(left), of: MW.VOTE_MS };
    if ((b.phase === 'open' || b.phase === 'call') && b.turn) return { left: MW.talkLeft(b.turn.left), of: MW.TALK_MS };
    return { left: left, of: view.clockMs };
  }
  function clocks() {
    var c = shownClock(), t = b && b.turn, ph = b ? b.phase : 'lobby', stopped = ph === 'claim' || ph === 'vote' || ph === 'open' || ph === 'call';
    var sub = t ? T('bar.turn', { n: t.no, of: Math.max(t.no, turnsInAll()) }) + (stopped ? ' \u00b7 ' + T('bar.left', { n: Math.ceil(MW.talkLeft(t.left) / 1000) }) : '') : '';
    if ($('barSub').textContent !== sub) $('barSub').textContent = sub;
    ring.set(c.left, c.of);
    $('ring').classList.toggle('held', ph === 'open' || ph === 'call');
    // the strip is enough to play from: its way out is offered only where something waits on the full screen
    document.documentElement.classList.toggle('mw-noopen', !!t || !!mem.choice);
    UI.strip({ who: mem.who || T('menu.title'), todo: mem.todo || mem.now, msLeft: c.left, msTotal: c.of, choice: mem.choice || undefined });
  }
  function turnsInAll() {
    var h = hereIds(), n = b.turn.no;
    b.players.forEach(function (id) { if (h.indexOf(id) >= 0) n += Math.max(0, b.laps - (b.held[id] | 0) - (id === b.turn.speaker ? 1 : 0)); });
    return n;
  }
  function alarm() {
    var w = keeper.warn, k = w && w !== 'lost' ? w : keeper.swapped ? 'swap' : keeper.forged ? 'forged' : keeper.scoreWarn ? 'scores' : w, el = $('alarm'), txt = k && b ? T('alarm.' + k, { name: name(view.scorekeeper) }) : '';
    if (txt && el.textContent !== txt) { el.textContent = txt; play('bad'); }
    if (el.hidden !== !txt) el.hidden = !txt;
  }

  // ---------------------------------------------------------------- the table before a game ----
  function renderLobby() {
    var ps = (view && view.players) || [], here = ps.filter(function (p) { return p.here; }).length, need = MW.MIN - here, laps = b ? MW.lapsFor(here, b.cfg) : 2, stay;
    UI.chips($('lobbyChips'), ps.map(function (p) { return { id: p.id, name: p.name, me: p.me, here: p.here }; }));
    Array.prototype.forEach.call($('lapsSeg').children, function (x) {
      var on = +x.getAttribute('data-v') === laps;
      x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); x.disabled = !b || !view.seated;
    });
    $('lap2').hidden = laps !== 2;
    $('english').hidden = Party.lang().indexOf('en') === 0;
    $('startBtn').disabled = !b || !view.seated || need > 0;
    stay = here >= 2 ? party.sharerLine() : '';
    $('sharerLine').hidden = !stay; $('sharerLine').textContent = stay;
    mem.who = ''; mem.todo = ''; mem.choice = $('startBtn').disabled ? null : [{ label: T('lobby.start'), onTap: startGame }];
    if (!b) setNow(T('party.setting'));
    else if (!view.seated) setNow(T('party.youWatch'));
    else if (need > 0) setNow(T('party.needs', { n: need }));
    else setNow(T('lobby.now'));
  }

  // ---------------------------------------------------------------- one turn ----
  // Three places: the words that are missing, and when the next ones go. The newest one slams in.
  function poster(t, mine) {
    var x = MW.topic(t.topic) || { topic: '' }, all = MW.wordList(t), out = MW.out(t, talkShown(t)), forms = [];
    out.forEach(function (w) { forms = forms.concat(w.forms); });
    return '<small>' + esc(mine ? T('poster.mine') : T('poster.of', { name: name(t.speaker) })) + '</small><h2>' + esc(x.topic) + '</h2>' +
      '<div class="ban"><span class="dont">' + esc(T('poster.dont')) + '</span><p class="words">' + all.map(function (w, i) {
        return i < out.length ? '<b class="blk word' + (i && i === out.length - 1 ? ' slam' : '') + '">' + esc(w.w) + '</b>' : '<span class="later">' + esc(T('poster.later', { n: w.at / 1000 })) + '</span>';
      }).join('') + '</p></div>' + (forms.length ? '<p class="also">' + esc(T('poster.also', { words: forms.join(', ') })) + '</p>' : '');
  }
  function strikes(t) {
    var s = '', i;
    for (i = 0; i < MW.STRIKES; i++) s += '<span class="strike' + (i < t.strikes ? ' on' : '') + '">' + (i < t.strikes ? '\u2715' : '') + '</span>';
    return '<span class="boxes" role="img" aria-label="' + esc(T('strikes.label', { n: t.strikes, of: MW.STRIKES })) + '">' + s + '</span>' + pot(t);
  }
  // What the turn is worth so far: it grows with the clock and drops with a strike.
  function pot(t) {
    var ms = b.phase === 'ready' ? 0 : MW.TALK_MS - talkShown(t), n = b.phase === 'end' ? t.pts : MW.turnPts(ms, t.strikes);
    return '<span class="pot"><b>' + n + '</b><small>' + esc(T('pot', { n: n })) + '</small></span>' + meter(ms);
  }
  // A word went missing just now on this screen: a sound, a jolt, and the strip flashes.
  function newWord(t) {
    var n = MW.out(t, talkShown(t)).length, root = document.documentElement;
    if (mem.wKey !== t.key) { mem.wKey = t.key; mem.wN = n; return; }
    if (n <= mem.wN) return;
    mem.wN = n;
    play('slam');
    root.classList.add('mw-slam'); clearTimeout(mem.slam);
    mem.slam = setTimeout(function () { root.classList.remove('mw-slam'); }, 1100);
  }
  function heard(t) { var c = t.cur; return c.why === 'quiet' ? T('claim.quiet', { by: name(c.by) }) : T('claim.word', { by: name(c.by), words: quoted(MW.words(t, MW.talkLeft(t.left))) }); }
  function stageLine(t, mine) {
    var row = party.get('stage', 'mid:' + t.speaker), mid = row && row.m, up = stage.on && mid && stage.staged.indexOf(mid) >= 0;
    return T(mine ? (up ? 'stage.mineOn' : 'stage.mineOff') : (up ? 'stage.on' : 'stage.off'), { name: name(t.speaker) });
  }
  function renderTurn() {
    var t = b.turn, cur = t.cur, sp = t.speaker, mine = sp === me, who = name(sp), d = dealt(), ph = b.phase, x = MW.topic(t.topic) || { topic: '' };
    var act = '', now = '', watch = !d && !mine ? (view.seated || view.seating ? T('late.next') : T('party.youWatch')) : '', shown = talkShown(t), out = MW.words(t, shown), words = quoted(out), fresh, why, n, v, y, nx, voters, res;
    newWord(t);
    fresh = ph === 'talk' && out.length > 1 && MW.WORD_AT[out.length - 1] - shown < 3000 ? T('now.newWord', { word: T('quote', { text: out[out.length - 1] }) }) : '';
    mem.who = mine ? T('who.you', { topic: x.topic }) : T('who.speaks', { name: who, topic: x.topic });
    mem.todo = ''; mem.choice = null;
    if (ph === 'ready') {
      if (mine) {
        act = button('goBtn', 'big', T('ready.go')) + '<p class="tip">' + esc(T('ready.tip')) + '</p><p class="tip stageLine">' + esc(stageLine(t, true)) + '</p>';
        now = T('now.readyMine'); mem.todo = T('strip.no', { words: words });
        mem.choice = [{ label: T('ready.go'), onTap: go }];
        once('st' + t.key, function () { play('start'); });
      } else { act = '<p class="tip lead">' + esc(T('ready.wait', { name: who })) + '</p><p class="tip stageLine">' + esc(stageLine(t, false)) + '</p>'; now = watch || T('now.ready', { name: who }); if (!watch) mem.todo = T('strip.no', { words: words }); }
    } else if (ph === 'talk') {
      if (mine) {
        act = '<div class="live"><i class="wave" aria-hidden="true"><u></u><u></u><u></u><u></u><u></u></i><b>' + esc(T('speak.keep')) + '</b><span>' + esc(T(shown <= MW.TALK_MS - MW.DOUBLE_MS ? 'speak.double' : 'speak.keepSub')) + '</span></div>';
        now = fresh || T('now.talk'); mem.todo = T('strip.no', { words: words });
      } else {
        why = keeper.cannotCatch('word');
        now = watch || fresh || T('now.listen', { name: who });
        if (why === 'block') { n = Math.max(1, Math.ceil((party.msLeft() - t.block[me]) / 1000)); v = t.calls.filter(function (c) { return c[0] === me && !c[1]; }).pop(); now = T(v && v[2] ? 'now.rest' : 'now.block', { n: n }); }
        if (why === 'time') now = T('now.time');
        act = '<div class="press">' + button('caughtBtn', 'caught', T('press.word'), !!why, T('press.sub', { name: who })) + button('quietBtn', 'quiet', T('press.quiet'), !!keeper.cannotCatch('quiet')) + '</div>';
        mem.todo = why ? now : T('strip.no', { words: words });
        if (!why) mem.choice = [{ label: T('press.word'), onTap: function () { press('word'); } }, { label: T('strip.quiet'), onTap: function () { press('quiet'); } }];
      }
      if (t.calls.length) once('on' + MW.ck(t), function () { play('start'); });
    } else if (ph === 'claim') {
      once('cl' + MW.ck(t), function () { play('bad'); });
      act = '<div class="claim"><b>' + esc(heard(t)) + '</b></div>';
      if (mine) {
        y = keeper.cannotAnswer();
        act += '<div class="two">' + button('fairBtn', 'choice yes', T('claim.fair'), y) + button('contestBtn', 'choice no', T('claim.contest'), y) + '</div>';
        now = T('now.claimMine'); mem.todo = heard(t);
        if (!y) mem.choice = [{ label: T('claim.fair'), onTap: function () { answer(true); } }, { label: T('claim.contest'), onTap: function () { answer(false); } }];
      } else now = watch || (keeper.beaten() ? T('now.beaten', { name: name(cur.by) }) : T(cur.by === me ? 'claim.byMe' : 'claim.wait', { name: who }));
      if (!mine && !watch && !keeper.beaten()) mem.todo = heard(t);
      act += '<p class="tip">' + esc(T('claim.silent')) + '</p>';
    } else if (ph === 'vote' || ph === 'open') {
      v = keeper.myVote(); y = keeper.cannotVote();
      voters = hereIds().filter(function (id) { return b.players.indexOf(id) >= 0 && id !== sp && id !== cur.by; });
      act = '<div class="claim"><b>' + esc(heard(t)) + '</b></div>';
      if (d && !mine && cur.by !== me) {
        act += '<div class="two">' + button('yesBtn', 'choice yes' + (v === 1 ? ' my' : ''), T('vote.yes'), !!y) + button('noBtn', 'choice no' + (v === 0 ? ' my' : ''), T('vote.no'), !!y) + '</div>';
        if (!y) mem.choice = [{ label: T('vote.yes'), onTap: function () { vote(1); } }, { label: T('vote.no'), onTap: function () { vote(0); } }];
      }
      act += '<p class="tip">' + esc(T('vote.wait', { n: cur.votes.length, of: Math.max(voters.length, cur.votes.length) })) + '</p>';
      now = ph === 'open' ? T('now.count') : watch || (y === '' ? T('now.vote') : v !== null || y === 'voted' ? T('now.voted') : y === 'time' ? T('now.count') : T('now.voteWait'));
      mem.todo = mem.choice ? heard(t) : now;
    } else if (ph === 'call') {
      res = cur.res;
      act = '<div class="verdict ' + (res.ok ? 'yes' : 'no') + '"><b class="stamp">' + esc(res.ok ? T('call.strike', { n: t.strikes }) : T('call.no')) + '</b><p>' +
        esc(res.ok ? T('call.yes.' + res.how, { name: who, yes: res.yes, no: res.no }) : T('call.noStrike.' + res.how, { name: who, yes: res.yes, no: res.no })) + '</p><p class="pts">' +
        (res.ok ? '<span>' + esc(T('call.plus', { n: MW.CATCH_PTS, name: name(cur.by) })) + '</span> <span class="minus">' + esc(T('call.minus', { n: MW.STRIKE_PTS, name: who })) + '</span>' :
          esc(!res.off ? T('call.free') : cur.by === me ? T('call.offMine') : T('call.off', { name: name(cur.by) }))) + '</p></div>';
      now = t.strikes >= MW.STRIKES || MW.talkLeft(t.left) <= 0 ? T('now.call') : T(mine ? 'call.goOnMine' : 'call.goOn', { name: who });
      mem.todo = (res.ok ? T('call.strike', { n: t.strikes }) : T('call.no')) + ' ' + now;
      once('ca' + cur.ck, function () { play(res.ok ? 'close' : 'pop'); if (res.ok && cur.by === me) play('good'); });
    } else if (ph === 'end') {
      nx = MW.upNext(b, hereIds());
      act = '<div class="result"><small>' + esc(t.end === 'time' ? T('end.time') : t.end === 'strikes' ? T('end.strikes') : t.end === 'left' ? T('end.left', { name: who }) : T('end.alone')) + '</small>' +
        '<h3>' + esc(T('end.lasted', { name: who, n: Math.floor(t.ms / 1000) })) + '</h3>' + (paid(t) && t.strikes ? '<p class="sum">' + esc(T('end.sum', { a: MW.talkPts(t.ms), b: MW.STRIKE_PTS * t.strikes })) + '</p>' : '') +
        '<p class="pts">' + esc(paid(t) ? T('call.plus', { n: t.pts, name: who }) : T('end.nopts')) + '</p>' + catches(t) + '</div>' +
        (mine ? button('nextBtn', 'ghost', T('end.nextBtn')) : '');
      now = watch || (nx ? T('end.next', { name: name(nx) }) : T('now.end'));
      mem.todo = T('end.lasted', { name: who, n: Math.floor(t.ms / 1000) }) + (paid(t) ? ' ' + T('call.plus', { n: t.pts, name: who }) : '');
      if (mine) mem.choice = [{ label: T('end.nextBtn'), onTap: next }];
      once('en' + t.key, function () { play('reveal'); if (mine && t.end === 'time') Party.confetti({ colors: CONFETTI, count: 50 }); });
    }
    html('poster', poster(t, mine)); html('strikes', strikes(t)); html('act', act);
    $('turn').setAttribute('data-phase', ph); $('turn').classList.toggle('mine', mine);
    setNow(now);
    UI.chips($('chips'), MW.standing(b).map(function (r) {
      return { id: r.id, name: name(r.id), me: r.id === me, here: hereIds().indexOf(r.id) >= 0, pts: r.pts, mark: r.id === sp ? 'holder' : '' };
    }));
  }
  function paid(t) { return t.end === 'time' || t.end === 'strikes'; }
  // nine blocks of five seconds: how far the speaker came. The last three pay double.
  function meter(ms) {
    var s = '', i, n = MW.TALK_MS / MW.POINT_MS, on = Math.floor(ms / MW.POINT_MS), two;
    for (i = 0; i < n; i++) { two = i >= MW.DOUBLE_MS / MW.POINT_MS; s += '<i class="' + (i < on ? 'on' : '') + (two ? ' two' : '') + '">' + (two ? '\u00d72' : '') + '</i>'; }
    return '<span class="meter" aria-hidden="true">' + s + '</span>';
  }
  function catches(t) {
    var by = {}, k = [];
    t.calls.forEach(function (c) { if (!c[1]) return; if (!by[c[0]]) { by[c[0]] = 0; k.push(c[0]); } by[c[0]] += MW.CATCH_PTS; });
    return k.length ? '<p class="pts2">' + k.map(function (id) { return '<span>' + esc(T('call.plus', { n: by[id], name: name(id) })) + '</span>'; }).join('') + '</p>' : '';
  }

  // ---------------------------------------------------------------- the final score ----
  function renderOver() {
    var rows = MW.standing(b), top = rows.filter(function (r) { return r.rank === 1; }), aw = MW.awards(b), here = hereIds().length, s = '';
    var head = b.note === 'few' ? T('over.few') : b.note === 'ended' ? (b.endedBy ? T('over.endedBy', { name: name(b.endedBy) }) : T('over.ended')) : '';
    // a game that stopped early has nobody who won it, only somebody in front
    var one = top.length === 1, level = one && rows[1] && rows[1].pts === top[0].pts, names = top.map(function (r) { return name(r.id); }).join(', ');
    var win = !rows.length ? '' : top.length === rows.length ? T('over.all') : b.note ? T(one ? 'over.ahead' : 'over.level', { names: names }) : one ? T('over.wins', { names: names }) : T('over.tie', { names: names });
    var won = !b.note && top.some(function (r) { return r.id === me; });
    html('winner', (head ? '<p class="note">' + esc(head) + '</p>' : '') + '<small>' + esc(T(b.note ? 'over.soFar' : 'over.title')) + '</small><h2>' + esc(win) + '</h2>' + (level ? '<p class="why">' + esc(T('over.why')) + '</p>' : ''));
    html('standings', rows.map(function (r) {
      return '<li class="' + (r.id === me ? 'me' : '') + '"><span class="rank">' + r.rank + '</span><span class="nm">' + esc(name(r.id)) + '</span><b>' + r.pts + '</b></li>';
    }).join(''));
    $('standings').classList.toggle('many', rows.length > 5);
    $('standings').style.gridTemplateRows = rows.length > 5 ? 'repeat(' + Math.ceil(rows.length / 2) + ', auto)' : '';
    ['tongue', 'ears', 'alarm', 'slip'].filter(function (k) { return aw[k]; }).slice(0, 3).forEach(function (k) {
      s += '<div class="award a-' + k + '"><i aria-hidden="true"></i><div><b>' + esc(T('award.' + k)) + '</b><span>' + esc(T('award.' + k + '.line', { name: people(aw[k].ids), n: aw[k].n }) + (aw[k].topic != null && MW.topic(aw[k].topic) ? ' ' + T('quote', { text: MW.topic(aw[k].topic).topic }) : '')) + '</span></div></div>';
    });
    html('awards', s);
    $('againBtn').disabled = !view.seated || here < MW.MIN;
    mem.who = T(b.note ? 'over.soFar' : 'over.title'); mem.todo = win; mem.choice = $('againBtn').disabled ? null : [{ label: T('over.again'), onTap: startGame }];
    setNow(!view.seated ? T('party.youWatch') : here < MW.MIN ? T('party.needs', { n: MW.MIN - here }) : won ? T(one ? 'over.youWon' : 'over.youShare') : T('over.now'));
    once('ov' + b.gid, function () { if (rows.length && !b.note) { play('win'); Party.confetti({ colors: CONFETTI }); } });
  }

  // ---------------------------------------------------------------- the Stage ----
  // The meeting decides who stands on its Stage; this app may ask for the speaker, and for the next one to be ready.
  // Each copy tells the table its own meeting id, and every copy asks for the same people.
  function stagePoll() {
    var g = window.gifos;
    if (!g || !g.stage || !g.stage.state) return;
    g.stage.state().then(stageTake).catch(function () { stage.on = false; });
  }
  function stageTake(st) {
    var was = stage.on + '|' + stage.staged.join();
    stage.on = !!(st && st.on); stage.me = (st && st.me) || ''; stage.staged = (st && st.staged) || [];
    if (stage.on && stage.me && stage.pub !== stage.me && view && view.seated) { stage.pub = stage.me; party.put('stage', party.rowId('mid'), { m: stage.me }); }
    if (was !== stage.on + '|' + stage.staged.join() && b && b.phase === 'ready') render();
  }
  function stageWant() {
    var g = window.gifos, ids = [], key, t = b && b.phase !== 'lobby' && b.phase !== 'over' ? b.turn : null;
    if (t) [t.end ? null : t.speaker, MW.upNext(b, hereIds())].forEach(function (id) {
      var row = id ? party.get('stage', 'mid:' + id) : null;
      if (row && typeof row.m === 'string' && ids.indexOf(row.m) < 0) ids.push(row.m.slice(0, 80));
    });
    key = (t ? t.key : '') + '|' + ids.join();
    if (key === stage.want) return;
    stage.want = key;
    if (g && g.stage && g.stage.want) g.stage.want(ids).then(stageTake).catch(function () {});
  }

  // ---------------------------------------------------------------- saved in the file ----
  // Which topics this device had tonight, so a new table does not deal them again.
  function keepSeen() {
    var ids = seen.ids.slice(), sig;
    b.used.forEach(function (i) { if (ids.indexOf(i) < 0) ids.push(i); });
    if (ids.length >= MW.topics().length) ids = b.used.slice();      // had them all: the list starts again
    sig = ids.join(',');
    if (sig === mem.seenSig) return;
    mem.seenSig = sig;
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
      seen.at = row.at; keeper.saved = seen.ids.slice(); mem.seenSig = '';
      render();
    }).catch(function () {});
  }
  function muteBtn() { UI.muteButton($('muteBtn'), function (m) { prefs.muted = m; if (saveDb) saveDb.put(prefs).catch(function () {}); }); }

  // ---------------------------------------------------------------- what the person does ----
  function press(why) { if (keeper.caught(why)) { play('pop'); render(); } }
  function answer(fair) { if (keeper.answer(fair)) { play('tap'); render(); } }
  function vote(v) { if (keeper.vote(v)) { play('tap'); render(); } }
  function startGame() { play('start'); party.send({ t: 'start' }); }
  function go() { keeper.go(); play('tap'); }
  function next() { keeper.next(); play('tap'); }
  // A sheet belongs to the moment it was opened in: when the table moves on it closes, so it never lies over a button
  // that a clock is running on.
  function closeOld() {
    var k = b ? b.phase + '|' + b.gid + '|' + (b.turn ? MW.ck(b.turn) : '') : '';
    if (k !== mem.step) { mem.step = k; UI.closeSheet(); }
  }
  // Ending the game ends it for everyone, so it is asked once more.
  function askEnd() {
    UI.sheet({ title: T('ask.end'), body: T('ask.endText'), actions: [{ label: T('ask.yes'), id: 'endYes', onTap: function () { party.send({ t: 'end' }); } }, { label: T('ask.no'), id: 'endNo', primary: true }] });
    return false;
  }
  function menu() {
    var box = UI.el('div', 'menu'), seat = UI.el('button', 'pk-btn'), acts = [], stay = party.sharerLine();
    box.appendChild(UI.el('p', '', T('menu.rules')));
    if (view && view.scorekeeper) box.appendChild(UI.el('p', 'fine', T('menu.sk', { name: name(view.scorekeeper) })));
    if (stay) box.appendChild(UI.el('p', 'fine', stay));
    UI.seatButton(seat, party, function () { UI.closeSheet(); });
    box.appendChild(seat);
    if (b && b.phase !== 'lobby' && b.phase !== 'over' && dealt()) acts.push({ label: T('menu.end'), id: 'endBtn', onTap: askEnd });
    acts.push({ label: T('party.close'), primary: true });
    UI.sheet({ title: T('menu.title'), body: box, actions: acts });
  }
  function wire() {
    ring = UI.ring($('ring'));
    muteBtn();
    var seatA = UI.seatButton($('seatBtn'), party), seatB = UI.seatButton($('overSeat'), party);
    paintSeat = function () { seatA(); seatB(); };
    $('menuBtn').onclick = menu;
    $('startBtn').onclick = $('againBtn').onclick = startGame;
    $('lobbyBtn').onclick = function () { party.send({ t: 'lobby' }); };
    $('lapsSeg').addEventListener('click', function (e) { var x = e.target.closest('button'); if (x && !x.disabled) { play('tap'); party.send({ t: 'laps', v: +x.getAttribute('data-v') }); } });
    $('act').addEventListener('click', function (e) {
      var x = e.target.closest('button'); if (!x || x.disabled) return;
      if (x.id === 'goBtn') go();
      else if (x.id === 'nextBtn') next();
      else if (x.id === 'caughtBtn') press('word');
      else if (x.id === 'quietBtn') press('quiet');
      else if (x.id === 'fairBtn') answer(true);
      else if (x.id === 'contestBtn') answer(false);
      else if (x.id === 'yesBtn') vote(1);
      else if (x.id === 'noBtn') vote(0);
    });
    window.addEventListener('keydown', function (e) { if (e.key === 'Escape') UI.closeSheet(); });
    window.addEventListener('resize', function () { if (party) render(); });
    if (window.gifos && gifos.onBack) gifos.onBack(function () { UI.closeSheet(); });
    if (window.gifos && gifos.onLocaleChange) gifos.onLocaleChange(function () { Party.applyI18n(document); mem.html = {}; render(); });
  }
  // The buttons depend on the clock (a silence can be called after 3 s, a blocked button comes back), so a turn is
  // drawn again a few times a second. What did not change is not touched.
  function loop() {
    var s;
    if (!party || !view) return;
    keeper.step();
    view = party.view(); b = view.board;
    if (b && (b.phase === 'talk' || b.phase === 'vote')) {
      renderTurn();
      s = Math.ceil(shownClock().left / 1000);
      if (b.phase === 'talk' && s <= 3 && s > 0 && s !== mem.tick) { mem.tick = s; play('tick'); }
    }
    clocks(); alarm();
  }

  var ready = (window.gifos && gifos.i18n && gifos.i18n.load) ? gifos.i18n.load().catch(function () {}) : Promise.resolve();
  ready.then(function () {
    Party.applyI18n(document);
    party = Party.start({ game: MW.game, main: 'table', side: ['stage'], onChange: function () { if (ring) render(); }, mine: function () { return keeper ? keeper.mine() : null; } });
    keeper = new MW.Keeper(party);
    wire();
    loadSaved();
    render();
    if (party.ok) { setInterval(loop, 200); setInterval(stagePoll, 3000); stagePoll(); }
  });
})();
