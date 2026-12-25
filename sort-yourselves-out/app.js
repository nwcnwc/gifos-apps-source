// Sort Yourselves Out: the screens. The rules are in game.js, the hidden steps in secret.js, the table (who
// plays, who keeps score, signed rows) in party-kit. This file only draws what the board says and sends what
// the person does. Invite is the system's button: nothing here draws one.
//
// Shared rows: only party-kit's own, in 'table' (keys, intents, the board).
// Kept on this device (gifos.db 'save', private): the sound switch, and the items shown tonight so they do
// not come up again.
(function () {
  'use strict';
  var SYO = window.SYO, Party = window.Party, UI = Party.ui, T = Party.t, esc = UI.esc;
  var $ = function (id) { return document.getElementById(id); };
  var NIGHT_MS = 12 * 3600 * 1000;
  var party = null, keeper = null, view = null, b = null, me = null, ring = null, paintSeat = null;
  var saveDb = null, prefs = { id: 'prefs', muted: false }, seen = { id: 'seen', at: 0, v: 0, items: [] };
  var mem = { screen: '', nowText: '', ladder: '', hand: '', over: '', sound: {}, told: {}, shown: -1, usedN: -1, warn: null, chips: '', phase: '', drawn: '', sortAt: 0, sorting: false, held: '' };
  var drag = null;
  var SORT_MS = 2000;       // the things slide into the true order
  var HOLD_MS = 1500, HOLD_PX = 24;
  // aim: the thing I moved last and the rung I sent it to. hold: the arrow tapped last and where on the screen. rep: a
  // repeated tap at that place, while it is down. flip: where the rungs stood before the ladder was put in the true order.
  // pick: a thing chosen with a tap; the next tap on a rung hangs it there.
  var pick = null, PICK_MS = 8000;
  var aim = null, hold = null, rep = null, lastDown = null, swallow = 0, flip = null;

  function name(id) {
    if (!id) return T('party.someone');
    var i, ps = (view && view.players) || [];
    for (i = 0; i < ps.length; i++) if (ps[i].id === id && ps[i].name) return ps[i].name;
    return (b && b.names && b.names[id]) || T('party.someone');
  }
  function here(id) { var i, ps = (view && view.players) || []; for (i = 0; i < ps.length; i++) if (ps[i].id === id) return !!ps[i].here; return false; }
  function play(s) { Party.sound.play(s); }
  function once(key, fn) { if (mem.sound[key]) return; mem.sound[key] = 1; fn(); }
  function send(e) { if (party) party.send(e); }
  function mT(m, part) { var k = 'm.' + m + '.' + part, v = T(k), d = SYO.measure(m); return v && v !== k ? v : (d ? d[part === 'title' ? 'title' : part] : ''); }
  function list(ids) { return ids.map(name).join(', '); }

  function show(screen) {
    if (mem.screen === screen) return;
    mem.screen = screen;
    $('app').setAttribute('data-screen', screen);
    ['lobby', 'play', 'over'].forEach(function (s) { $(s).hidden = s !== screen; });
    $('menuBtn').hidden = screen !== 'play';
  }
  function setNow(text, kind) {
    var el = $('now');
    mem.nowText = text || '';
    if (el.textContent !== mem.nowText) el.textContent = mem.nowText;
    el.className = kind || '';
  }

  // The table as it is now. A seat the room lost for a few seconds does not take the buttons away.
  function look() {
    view = party.view(); b = view.board; me = view.me;
    if (keeper && party.ok) { keeper.step(); view.seated = keeper.sits(view); }
  }
  function render() {
    if (!party) return;
    look(); mem.sits = view.seated;
    // a drag ends with the talk: the ladder is then drawn as the board has it
    if (drag && !(b && b.round && b.round.key === drag.key && (b.phase === 'say' || b.phase === 'talk'))) endDrag(false);
    if (!party.ok) { show('lobby'); setNow(T('party.needsNewer'), 'calm'); $('startBtn').disabled = true; strip(); return; }
    if (!b || b.phase === 'lobby') { show('lobby'); renderLobby(); }
    else if (b.phase === 'over') { show('over'); renderOver(); }
    else { show('play'); renderPlay(); }
    // the menu goes away by itself when the game moves on under it
    var at = b ? b.phase + (b.round ? b.round.key : '') : '';
    if (at !== mem.phase) { mem.phase = at; UI.closeSheet(); }
    renderAlarm();
    remember();
    if (paintSeat) paintSeat();
    strip();
  }
  function clockOn() { return !!(b && b.clock && view.clockMs > 0); }
  function thing(c) { var it = SYO.item(c.it); return it ? it.name : ''; }
  // The strip: on a phone it is all a player sees beside the faces. It says what the question is about, and offers the
  // main move of a phase where one or two buttons can hold it.
  function stripInfo() {
    var ph = b && b.phase, r = b && b.round, todo = mem.nowText, choice = [], cards, own, s, at, it;
    if (!party.ok || !b || !me) return { todo: todo };
    if (ph === 'lobby' && !$('startBtn').disabled && view.seated) choice.push({ label: T('lobby.start'), onTap: startGame });
    if (ph === 'over') todo = b.max ? T('strip.over', { n: b.team, max: b.max, rate: T('rate.' + SYO.rating(b.team, b.max)) }) : todo;
    if (!r || !view.seated || r.dealt.indexOf(me) < 0) return { todo: todo, choice: choice };
    cards = myCards() || [];
    if (ph === 'say' && cards.length) {
      if (r.speakers[r.say] === me) {
        todo = T('strip.sayNow', { things: cards.map(thing).join(', ') });
        if (r.open[me]) choice.push({ label: T('say.done'), onTap: saidIt });
      } else if (!r.open[me]) todo += ' ' + T('strip.yours', { things: cards.map(thing).join(', ') });
    } else if (ph === 'talk') {
      own = r.order.filter(function (x) { return r.slots[x].o === me; });
      if (own.length && !r.ready[me]) todo = T('strip.talk', { things: own.map(function (x) { return T('strip.rung', { thing: thing(r.slots[x]), n: r.order.indexOf(x) + 1, of: r.order.length }); }).join(', ') });
      if (own.length === 1 && !r.ready[me]) {
        s = own[0]; at = r.order.indexOf(s);
        if (at + 1 < r.order.length) choice.push({ label: '\u25B2 ' + T('strip.up'), onTap: function () { moveBy(s, 1); } });
        if (at > 0) choice.push({ label: '\u25BC ' + T('strip.down'), onTap: function () { moveBy(s, -1); } });
      } else choice.push({ label: T(r.ready[me] ? 'talk.unready' : 'talk.ready'), onTap: readyTap });
    } else if (ph === 'reveal' && r.shown > 0) {
      it = SYO.item(r.slots[r.order[r.shown - 1]].it);
      if (it) todo = T('strip.reveal', { n: r.shown, thing: it.name, shown: it.shown });
    }
    return { todo: todo, choice: choice };
  }
  function strip() {
    var i = stripInfo(), on = clockOn() && b.phase !== 'reveal', who = $('barTitle').textContent + ($('barSub').textContent ? ' \u00b7 ' + $('barSub').textContent : '');
    UI.strip({ who: who, todo: i.todo, choice: i.choice, msLeft: on ? party.msLeft() : 0, msTotal: on ? view.clockMs : 0 });
  }
  function renderAlarm() {
    var w = keeper && keeper.warn, el = $('alarm'), text = w === 'score' ? T('warn.score') : w === 'card' ? T('warn.card') : w === 'board' ? T('warn.board') : '';
    el.hidden = !text; if (el.textContent !== text) el.textContent = text;
    // a phone's strip covers the game: there one short line of its own says it, and no box lies over the buttons
    var sw = $('stripWarn'), low = !!w && UI.isStrip();
    sw.hidden = !low; if (w && !sw.textContent) sw.textContent = T('strip.warn');
    document.body.classList.toggle('strip-warn', low);
    if (w && mem.warn !== w) { mem.warn = w; if (!low) UI.toast(text, 'bad', 6000); play('bad'); }
    if (!w) mem.warn = null;
  }

  // ---------------------------------------------------------------- the first screen ----
  function renderLobby() {
    var ps = view.players || [], n = ps.filter(function (p) { return p.here; }).length;
    var ready = b ? ps.filter(function (p) { return p.here && b.commits[p.id]; }).length : 0;
    $('barTitle').textContent = T('app.name'); $('barSub').textContent = '';
    ring.set(0, 0);
    UI.chips($('lobbyChips'), ps.map(function (p) { return { id: p.id, name: p.name, me: p.me, here: p.here }; }));
    $('startBtn').disabled = !b || !view.seated || ready < SYO.MIN;
    var stay = n >= 2 ? party.sharerLine() : '';
    $('sharerLine').hidden = !stay; $('sharerLine').textContent = stay;
    var en = T('lobby.english'); if (en === 'lobby.english') en = '';
    $('english').hidden = !en; $('english').textContent = en;
    if (!b) setNow(T('party.setting'), 'calm');
    else if (!view.seated) setNow(T(ps.length >= 12 ? 'party.watching' : 'party.youWatch'), 'calm');
    else if (n < SYO.MIN) setNow(T('party.needs', { n: SYO.MIN - n }), 'calm');
    else if (ready < SYO.MIN) setNow(T('party.setting'), 'calm');
    else setNow(T(n > SYO.MAX ? 'lobby.nowMany' : 'lobby.now', { n: SYO.MAX }), '');
  }

  // ---------------------------------------------------------------- a round ----
  // My copy found that the draw is not the one it took part in, and keeps out of this round.
  function refused(r) { return !!(keeper && r && keeper.refused[r.key]); }
  function myCards() { return keeper ? keeper.cards() : null; }
  function itemText(it) { return it.name + (it.hint ? ' (' + it.hint + ')' : ''); }
  function renderPlay() {
    var r = b.round, ph = b.phase, dealt = r.dealt.indexOf(me) >= 0, no = refused(r);
    var speaker = ph === 'say' ? r.speakers[r.say] : null, cards = myCards(), secret = cards && !r.open[me];
    $('barTitle').textContent = mT(r.m, 'title');
    $('barSub').textContent = T('bar.round', { n: r.no, of: SYO.ROUNDS }) + ' \u00b7 ' + T('bar.team', { n: b.team });
    $('endHigh').textContent = '\u25B2 ' + mT(r.m, 'high'); $('endLow').textContent = '\u25BC ' + mT(r.m, 'low');
    ring.set(clockOn() ? party.msLeft() : 0, clockOn() && ph !== 'reveal' ? view.clockMs : 0);

    // what you do now
    if (!view.seated) setNow(T('party.youWatch'), 'calm');
    else if (!dealt) setNow(T('party.nextRound'), 'calm');
    else if (ph === 'deal') setNow(T('deal.now'), 'calm');
    else if (ph === 'say') {
      if (no) setNow(T('out.me.other'), 'calm');
      else if (speaker === me) setNow(cards && cards.length ? T(cards.length > 1 ? 'say.youMany' : 'say.you') : T('deal.now'), 'mine');
      else if (r.out[me]) setNow(T('say.lost', { name: name(speaker) }), 'calm');
      else setNow(T(secret ? 'say.listenKeep' : 'say.listen', { name: name(speaker) }), '');
    } else if (ph === 'talk') {
      if (r.ready[me]) {
        var wait = r.dealt.filter(function (id) { return !r.ready[id] && here(id); });
        setNow(T('talk.waiting', { names: list(wait) }), 'calm');
      } else {
        var own = r.order.filter(function (s) { return r.slots[s].o === me; }).length;
        if (picked(r) >= 0) setNow(T('talk.pick', { thing: thing(r.slots[pick.s]) }), '');
        else setNow(T(!own ? 'talk.nowNone' : own > 1 ? 'talk.nowMany' : 'talk.now'), '');
      }
    } else if (ph === 'reveal') setNow(T('reveal.now'), 'calm');
    if (aim && (aim.key !== r.key || r.order.indexOf(aim.s) === aim.to)) aim.there = true;

    renderLadder(r, ph);
    if (ph === 'score') {
      if (r.void) setNow(T('score.void'), 'calm');
      else if (sorting(r)) setNow(T('score.sorting'), 'calm');
      else if (r.perfect) setNow(T('score.perfect', { n: r.pts }), 'good');
      else setNow(T('score.stars', { stars: r.off.filter(isZero).length, n: r.off.length, pts: r.pts, max: r.off.length * 2 }), r.pts ? 'good' : 'calm');
    }
    renderHand(r, ph, cards, speaker);
    renderAsk(r, ph);

    // the people
    var sig = JSON.stringify([view.players, r.ready, speaker, r.out, ph]);
    if (sig !== mem.chips) {
      mem.chips = sig;
      UI.chips($('chips'), (view.players || []).filter(function (p) { return r.dealt.indexOf(p.id) >= 0 || b.players.indexOf(p.id) < 0; }).map(function (p) {
        return { id: p.id, name: p.name, me: p.me, here: p.here, mark: ph === 'say' && speaker === p.id ? 'holder' : ph === 'talk' && r.ready[p.id] ? 'good' : '' };
      }));
    }
    $('saidBtn').hidden = !(ph === 'say' && speaker === me && r.open[me] && !no);
    $('readyBtn').hidden = !(ph === 'talk' && dealt && view.seated);
    $('readyBtn').textContent = T(r.ready[me] ? 'talk.unready' : 'talk.ready');
    $('readyBtn').classList.toggle('on', !!r.ready[me]);
    $('nextBtn').hidden = !(ph === 'score' && view.seated && b.players.indexOf(me) >= 0);
    $('nextBtn').textContent = T(r.no >= SYO.ROUNDS ? 'score.final' : 'score.next');
    $('nextBtn').classList.toggle('wait', sorting(r));
    slide();

    tell(r, ph, speaker);
  }
  function isZero(x) { return x === 0; }
  // While the things slide into the true order.
  function sorting(r) { return mem.sorted === r.key && Date.now() - mem.sortAt < SORT_MS; }
  // Lines and sounds for things that happen once.
  function tell(r, ph, speaker) {
    var id, k;
    for (id in r.out) {
      k = 'out' + r.key + id;
      if (mem.told[k]) continue; mem.told[k] = 1;
      if (id === me) UI.toast(T('out.me.' + (refused(r) ? 'other' : r.out[id] === 'restart' ? 'restart' : r.out[id] === 'late' ? 'late' : 'other')), 'bad', 5000);
      else UI.toast(T('out.' + (r.out[id] === 'bad' ? 'bad' : r.out[id] === 'left' ? 'left' : 'late'), { name: name(id) }), r.out[id] === 'bad' ? 'bad' : '');
    }
    if (ph === 'say' || ph === 'talk') r.order.forEach(function (s) {
      var o = r.slots[s].o;
      if (o !== me && !here(o)) once('gone' + r.key + o, function () { UI.toast(T('gone.free', { name: name(o) }), '', 5000); });
    });
    if (ph === 'say' && speaker === me) once('say' + r.key, function () { play('start'); });
    if (ph === 'talk') once('talk' + r.key, function () { play('pop'); });
    if (ph === 'reveal' || ph === 'score') {
      var n = ph === 'score' ? r.order.length : r.shown;
      if (mem.shown !== r.key + n) {
        mem.shown = r.key + n;
        if (ph === 'reveal' && n > 0) {
          play(n === 1 ? 'pop' : odd(r, n - 1) ? 'bad' : 'good');
        }
      }
    }
    if (ph === 'score' && !r.void && !sorting(r)) once('score' + r.key, function () {
      if (r.perfect) { play('win'); Party.confetti({ colors: ['#ff6b3d', '#ffd166', '#f6e7c8', '#7fd1ae'] }); } else play('reveal');
    });
  }
  function value(r, i) { var it = SYO.item(r.slots[r.order[i]].it); return it ? it.value : null; }
  // Is this rung out of order with one below it? The tag then hangs crooked while the numbers come up.
  function odd(r, i) { for (var k = 0; k < i; k++) if (value(r, k) > value(r, i)) return true; return false; }
  function offText(d) { return d === 0 ? T('off.right') : T(d > 0 ? 'off.high' : 'off.low', { n: Math.abs(d) }); }

  // The ladder, top rung first. Things not said yet wait above it. When the round is counted the rungs stand in the true
  // order, and each says how far its thing had to move.
  function renderLadder(r, ph) {
    if (drag) return;                       // the ladder is not redrawn under a finger; everything else is
    var truth = ph === 'score' && !r.void, order = truth ? SYO.trueOrder(r) : r.order, held = heldNow(r) >= 0 ? heldNow(r) : picked(r);
    var shown = ph === 'score' ? r.order.length : ph === 'reveal' ? r.shown : 0, canMove = (ph === 'say' || ph === 'talk') && view.seated && r.dealt.indexOf(me) >= 0;
    var sig = JSON.stringify([r.key, ph, r.order, shown, r.slots.map(function (s) { return s.x ? 1 : 0; }), canMove, me, (view.players || []).map(function (p) { return p.here ? 1 : 0; }), truth ? r.off : 0, held]);
    if (sig === mem.ladder) return;
    mem.ladder = sig;
    // this copy saw the numbers come up: the things slide from where they hung. A copy that comes later sees the result.
    if (truth && mem.drawn === 'reveal' + r.key) {
      flip = {}; mem.sorted = r.key; mem.sortAt = Date.now();
      Array.prototype.forEach.call($('ladder').querySelectorAll('.rung'), function (x) { flip[x.getAttribute('data-s')] = x.getBoundingClientRect().top; });
    }
    mem.drawn = ph + r.key;
    var had = document.activeElement && document.activeElement.closest ? document.activeElement.closest('#ladder button') : null;
    if (had) had = '.rung[data-s="' + had.closest('.rung').getAttribute('data-s') + '"] .' + had.className;
    var html = '', i, s, sl, it, mineIt, free, revealed, off, bent;
    // waiting slots: one line, so the ladder does not jump
    var pend = [];
    r.slots.forEach(function (x, j) { if (!x.x && x.it == null) pend.push(j); });
    for (i = order.length - 1; i >= 0; i--) {
      s = order[i]; sl = r.slots[s]; it = SYO.item(sl.it); if (!it) continue;
      mineIt = sl.o === me; free = !mineIt && !here(sl.o); revealed = i < shown;
      off = truth ? r.off[r.order.indexOf(s)] : null; bent = ph === 'reveal' && revealed && odd(r, i);
      html += '<li class="rung' + (mineIt ? ' mine' : '') + (free ? ' free' : '') + (revealed ? ' shown' : '') + (canMove && (mineIt || free) ? ' movable' : '') + (bent ? ' odd' : '') + (truth ? off === 0 ? ' star' : ' miss' : '') + (held === s ? ' held' : '') + '" data-s="' + s + '" data-at="' + i + '">' +
        '<span class="tag"><span class="' + (canMove && (mineIt || free) ? 'grip' : 'hole') + '" aria-hidden="true"></span>' +
        '<span class="txt"><b class="nm">' + esc(it.name) + '</b>' + (it.hint ? ' <small class="hint">' + esc(it.hint) + '</small>' : '') + (free && !revealed ? ' <small class="freeNote">' + esc(T('ladder.free')) + '</small>' : '') + '</span>' +
        (revealed ? '<span class="val">' + esc(it.shown) + '</span>' : '<i class="who">' + (mineIt ? esc(T('ladder.yours')) : esc(name(sl.o)) + (free ? ' \u00b7 ' + esc(T('ladder.free')) : '')) + '</i>') +
        (truth ? '<span class="off">' + (off === 0 ? '\u2605 ' : off > 0 ? '\u25B2 ' : '\u25BC ') + '<span class="long">' + esc(offText(off)) + '</span><span class="short">' + esc(off === 0 ? T('off.right') : T(off > 0 ? 'off.highShort' : 'off.lowShort', { n: Math.abs(off) })) + '</span></span>' : '') +
        '</span>' +
        (canMove && (mineIt || free) ?
          '<span class="mv"><button type="button" class="up" data-dir="1"' + (i === r.order.length - 1 ? ' disabled' : '') + ' aria-label="' + esc(T('ladder.up', { name: it.name })) + '">\u25B2</button>' +
          '<button type="button" class="down" data-dir="-1"' + (i === 0 ? ' disabled' : '') + ' aria-label="' + esc(T('ladder.down', { name: it.name })) + '">\u25BC</button></span>' : '') +
        '</li>';
    }
    if (pend.length && (ph === 'deal' || ph === 'say')) {
      var owners = [];
      pend.forEach(function (j) { var o = r.slots[j].o; if (owners.indexOf(o) < 0) owners.push(o); });
      html = '<li class="pending"><span>' + esc(T('ladder.pending', { n: pend.length })) + '</span><small>' + esc(list(owners)) + '</small></li>' + html;
    }
    $('ladder').innerHTML = html;
    $('ladder').setAttribute('data-n', String(r.order.length + (pend.length && (ph === 'deal' || ph === 'say') ? 1 : 0)));
    $('ladderWrap').className = ph + (sorting(r) ? ' sorting' : '');
    if (had && (had = $('ladder').querySelector(had)) && !had.disabled) had.focus();
  }
  // Every rung starts where its thing hung and slides to its place.
  function slide() {
    var f = flip, r = b.round; flip = null;
    $('ladderWrap').classList.toggle('sorting', sorting(r));
    if (!f || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    var li = Array.prototype.slice.call($('ladder').querySelectorAll('.rung')), dy = li.map(function (x) { var y = f[x.getAttribute('data-s')]; return y == null ? 0 : y - x.getBoundingClientRect().top; });
    li.forEach(function (x, i) { x.style.transform = 'translateY(' + dy[i] + 'px)'; });
    void $('ladder').offsetHeight;
    li.forEach(function (x) { x.style.transition = 'transform ' + (SORT_MS - 200) + 'ms cubic-bezier(.5,0,.2,1)'; x.style.transform = ''; });
  }
  // Something to ask while people talk, where the screen has room beside the ladder. The same for everyone, and picked
  // without a look at the true numbers.
  function renderAsk(r, ph) {
    var el = $('ask'), n = r.order.length, h, i, x, y, text = '';
    if (ph === 'talk' && n >= 2) {
      h = r.key + '.' + Math.floor(party.msLeft() / 12000);
      i = Party.util.pick(Party.util.hash('ask pair', h), n - 1); x = r.slots[r.order[i + 1]]; y = r.slots[r.order[i]];
      text = T('ask.' + (1 + Party.util.pick(Party.util.hash('ask kind', h), 3)), { name: name(x.o), thing: thing(x), other: thing(y) });
    }
    el.hidden = !text;
    if (el.__t !== text) { el.__t = text; el.innerHTML = text ? '<b>' + esc(T('ask.title')) + '</b><span>' + esc(text) + '</span>' : ''; }
  }
  // My own things, while they are still secret; the points when the round is counted.
  function renderHand(r, ph, cards, speaker) {
    var secret = cards && cards.length && !r.open[me] && (ph === 'say'), html = '', sig;
    if (secret) {
      html = '<span class="lab">' + esc(T(cards.length > 1 ? 'hand.titleMany' : 'hand.title')) + '</span>' +
        cards.map(function (c) { return '<span class="card"><b>' + esc(c.item.name) + '</b>' + (c.item.hint ? '<small>' + esc(c.item.hint) + '</small>' : '') + '</span>'; }).join('') +
        '<span class="note">' + esc(T(speaker === me ? 'hand.sayNow' : 'hand.keep')) + '</span>';
    } else if (ph === 'say' && speaker === me && r.open[me] && !refused(r)) {
      html = '<span class="note">' + esc(T('hand.onLadder')) + '</span>';
    }
    sig = html + (speaker === me ? '!' : '');
    if (sig !== mem.hand) { mem.hand = sig; $('hand').innerHTML = html; $('hand').hidden = !html; $('hand').classList.toggle('turn', speaker === me); }
    var res = '', c;
    if (ph === 'score') {
      if (r.void) res = '<p class="sum"><b class="pts">0</b><span>' + esc(T('score.void')) + '</span></p>';
      else {
        c = SYO.calls(r);
        res = '<p class="sum"><b class="pts">+' + r.pts + '</b><span>' + esc(r.perfect ? T('score.perfectShort') : T('score.of', { max: r.off.length * 2 })) + '</span></p>' +
          (c.best && !r.perfect ? '<p class="call best"><b>\u2605 ' + esc(T('call.best')) + '</b> ' + esc(bestText(c.best)) + '</p>' : '') +
          (c.worst ? '<p class="call worst"><b>' + (c.worst.off > 0 ? '\u25B2 ' : '\u25BC ') + esc(T('call.worst')) + '</b> ' + esc(worstText(c.worst)) + '</p>' : '');
      }
    }
    if ($('result').__h !== res) { $('result').__h = res; $('result').innerHTML = res; $('result').hidden = !res; $('result').classList.toggle('perfect', !!r.perfect); }
    $('result').classList.toggle('wait', sorting(r));
  }
  function bestText(c) {
    var lo = SYO.item(c.lo), hi = SYO.item(c.hi), v = { thing: thing(c), name: name(c.o), lo: lo ? lo.name : '', hi: hi ? hi.name : '' };
    return T(lo && hi ? 'call.between' : hi ? 'call.below' : 'call.above', v);
  }
  function worstText(c) { return T('call.miss', { thing: thing(c), name: name(c.o), off: offText(c.off) }); }

  // ---------------------------------------------------------------- moving a thing ----
  // One rung up or down. Taps that come faster than the table answers count on from the rung already asked for.
  function moveBy(s, dir) {
    var r = b && b.round, at, to; if (!r) return;
    at = r.order.indexOf(s); if (at < 0) return;
    to = (aim && aim.s === s && aim.key === r.key && !aim.there && Date.now() - aim.t < 3000 ? aim.to : at) + dir;
    if (to < 0 || to >= r.order.length) return;
    aim = { s: s, key: r.key, to: to, there: false, t: Date.now() };
    play('tap');
    send({ t: 'move', key: r.key, s: s, to: to });
  }
  // The arrows travel with their thing, so after one tap another thing's arrow, or none, lies under the finger. Taps that
  // go on at the same place within HOLD_MS therefore go on moving the thing they began with; it is marked meanwhile.
  function heldNow(r) { return hold && hold.key === r.key && Date.now() - hold.t < HOLD_MS && (b.phase === 'say' || b.phase === 'talk') ? hold.s : -1; }
  function atHold(e) { return b && b.round && heldNow(b.round) >= 0 && Math.abs(e.clientX - hold.x) <= HOLD_PX && Math.abs(e.clientY - hold.y) <= HOLD_PX; }
  // The way without a drag: tap your thing, then tap the rung where it belongs. Another tap on the thing lets go of it.
  function picked(r) { return pick && r && pick.key === r.key && Date.now() - pick.t < PICK_MS && (b.phase === 'say' || b.phase === 'talk') ? pick.s : -1; }
  function tapRung(s, own) {
    var r = b && b.round, p = picked(r), to;
    pick = null;
    if (p >= 0 && p !== s) {
      to = r.order.indexOf(s);
      if (to >= 0 && r.order.indexOf(p) >= 0) { aim = { s: p, key: r.key, to: to, there: false, t: Date.now() }; play('pop'); send({ t: 'move', key: r.key, s: p, to: to }); }
    } else if (p < 0 && own) { pick = { s: s, key: r.key, t: Date.now() }; play('tap'); }
  }
  function onLadderClick(e) {
    if (swallow && Date.now() - swallow < 400) { swallow = 0; return; }
    var btn = e.target.closest('button'), li = e.target.closest('.rung'), s, dir;
    if (li && !btn && b && b.round && picked(b.round) >= 0 && !li.classList.contains('movable')) { tapRung(+li.getAttribute('data-s'), false); render(); return; }
    if (!btn || !li || btn.disabled || !b || !b.round) return;
    pick = null;
    s = +li.getAttribute('data-s'); dir = +btn.getAttribute('data-dir');
    if (lastDown && Date.now() - lastDown.t < 1000) hold = { s: s, dir: dir, x: lastDown.x, y: lastDown.y, t: Date.now(), key: b.round.key };
    moveBy(s, dir);
    render();
  }
  // Dragging: the tag follows the finger; on release it lands on the rung it was dropped at.
  // A mouse button can be let go where this page does not hear it, for example over a bar the meeting shows on top of
  // the game. Then the tag lands where it was last seen: when the mouse comes back with no button down, or after
  // LOST_MS without any news of it.
  var LOST_MS = 3000;
  function onDown(e) {
    swallow = 0; lastDown = { x: e.clientX, y: e.clientY, t: Date.now() };
    if (!drag && !(e.button > 0) && atHold(e)) { rep = { id: e.pointerId }; hold.t = Date.now(); return; }
    hold = null;
    var li = e.target.closest('.rung.movable');
    if (!li || e.target.closest('button') || (e.button != null && e.button > 0)) return;
    if (drag) { if (drag.mouse) endDrag(true); return; }
    var rungs = Array.prototype.slice.call($('ladder').querySelectorAll('.rung')), mids = rungs.map(function (x) { var q = x.getBoundingClientRect(); return { at: +x.getAttribute('data-at'), mid: q.top + q.height / 2 }; });
    drag = { li: li, s: +li.getAttribute('data-s'), at: +li.getAttribute('data-at'), y0: e.clientY, mids: mids, to: +li.getAttribute('data-at'), id: e.pointerId, moved: false, mouse: e.pointerType === 'mouse', key: b.round.key, last: Date.now() };
    try { li.setPointerCapture(e.pointerId); } catch (x) {}
    li.classList.add('drag');
    e.preventDefault();
  }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.mouse && !(e.buttons & 1)) { endDrag(true); return; }
    drag.last = Date.now();
    var dy = e.clientY - drag.y0, best = drag.at, bd = 1e9;
    if (Math.abs(dy) > 6 && !drag.moved) { drag.moved = true; pick = null; }
    drag.li.style.transform = 'translateY(' + dy + 'px)';
    drag.mids.forEach(function (m) { var d = Math.abs(m.mid - e.clientY); if (d < bd) { bd = d; best = m.at; } });
    if (best !== drag.to) {
      drag.to = best;
      Array.prototype.forEach.call($('ladder').querySelectorAll('.rung'), function (x) { x.classList.toggle('target', +x.getAttribute('data-at') === best && x !== drag.li); });
    }
  }
  function onUp(e) {
    if (rep && rep.id === e.pointerId) {
      rep = null;
      if (e.type !== 'pointercancel' && atHold(e)) { swallow = Date.now(); hold.t = Date.now(); moveBy(hold.s, hold.dir); render(); }
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && e.type !== 'pointercancel') tapRung(drag.s, true);
    endDrag(e.type !== 'pointercancel');
  }
  // Let go of the tag. land: put it on the rung it is over, wherever the others have moved it from meanwhile.
  function endDrag(land) {
    var d = drag, r = b && b.round, at; drag = null;
    if (!d) return;
    d.li.style.transform = ''; d.li.classList.remove('drag');
    Array.prototype.forEach.call($('ladder').querySelectorAll('.target'), function (x) { x.classList.remove('target'); });
    at = r && r.key === d.key ? r.order.indexOf(d.s) : -1;
    if (land && d.moved && at >= 0 && d.to !== d.at && d.to !== at && d.to < r.order.length) { play('pop'); send({ t: 'move', key: r.key, s: d.s, to: d.to }); }
    mem.ladder = '';
    render();
  }

  // ---------------------------------------------------------------- the final score ----
  function top(map, ids) {
    var best = null, n = 0, tie = false;
    ids.forEach(function (id) { var v = (map && map[id]) | 0; if (v > n) { best = id; n = v; tie = false; } else if (v === n && v > 0) tie = true; });
    return best && !tie ? { id: best, n: n } : null;
  }
  function renderOver() {
    var sig = JSON.stringify([b.gid, b.team, b.max, b.hist, b.moves, b.spot, b.note, b.by, b.names, Party.lang()]);
    $('barTitle').textContent = T('app.name'); $('barSub').textContent = T('over.sub');
    ring.set(0, 0);
    setNow(b.note === 'few' ? T('over.few') : b.note === 'ended' ? T('over.ended', { name: name(b.by) }) : T('over.now'), 'calm');
    $('againBtn').disabled = !view.seated || (view.players || []).filter(function (p) { return p.here && b.commits[p.id]; }).length < SYO.MIN;
    if (sig === mem.over) return;
    mem.over = sig;
    var rate = SYO.rating(b.team, b.max), ids = b.players || [], html = '', aw = [], a, best = null, worst = null, share = -1;
    // no ladder was finished: there is nothing to judge
    $('rating').innerHTML = !b.max ? '<h2>' + esc(T('over.none')) + '</h2>' :
      '<span class="stars" role="img" aria-label="' + esc(T('over.stars', { n: rate + 1 })) + '">' + '\u2605\u2605\u2605\u2605\u2605'.slice(0, rate + 1) + '<i>' + '\u2606\u2606\u2606\u2606\u2606'.slice(0, 4 - rate) + '</i></span>' +
      '<h2>' + esc(T('rate.' + rate)) + '</h2><p><b>' + b.team + '</b> ' + esc(T('over.of', { max: b.max })) + '</p>';
    $('rating').setAttribute('data-rate', b.max ? String(rate) : '');
    (b.hist || []).forEach(function (h, i) {
      html += '<li><span class="n">' + (i + 1) + '</span><span class="m">' + esc(mT(h.m, 'title')) + '</span>' +
        '<small>' + esc(h.void ? T('over.void') : h.perfect ? T('over.perfect') : T('over.stars1', { stars: h.stars, n: h.n })) + '</small><b>' + (h.void ? '\u2013' : h.pts + '<i>/' + h.of + '</i>') + '</b></li>';
      if (h.best && h.stars / h.n > share) { share = h.stars / h.n; best = h.best; }
      if (h.worst && (!worst || Math.abs(h.worst.off) > Math.abs(worst.off))) worst = h.worst;
    });
    $('rounds').innerHTML = html;
    function award(title, text) { aw.push('<p class="award"><b>' + esc(title) + '</b> ' + esc(text) + '</p>'); }
    if (best) award(T('call.best'), T('over.best', { thing: thing(best), name: name(best.o) }));
    if (worst) award(T('call.worst'), worstText(worst));
    a = top(b.spot, ids); if (a && a.n >= 2) award(T('award.spot.title'), T('award.spot', { name: name(a.id), n: a.n }));
    var still = ids.filter(function (id) { return !((b.moves || {})[id] | 0) && ((b.hung || {})[id] | 0) >= 2; });
    if (still.length === 1) award(T('award.still.title'), T(rate >= 3 ? 'award.still' : 'award.stillLow', { name: name(still[0]) }));
    else { a = top(b.moves, ids); if (a && a.n >= 3) award(T('award.moves.title'), T('award.moves', { name: name(a.id), n: a.n })); }
    $('awards').innerHTML = aw.join('');
    if (b.max && rate >= 3) once('over' + b.gid, function () { play('win'); Party.confetti({ colors: ['#ff6b3d', '#ffd166', '#f6e7c8', '#7fd1ae'] }); });
  }

  // ---------------------------------------------------------------- saved on this device ----
  // The items shown tonight. A later game at a new table starts with them, so they are not dealt again.
  function remember() {
    if (!b || !saveDb || !b.used || b.used.length === mem.usedN) return;
    mem.usedN = b.used.length;
    var had = {}, add = 0;
    seen.items.forEach(function (x) { had[x] = 1; });
    b.used.forEach(function (x) { if (!had[x]) { had[x] = 1; seen.items.push(x); add++; } });
    if (!add) return;
    if (seen.items.length > SYO.SEEN_MAX) seen.items = seen.items.slice(-SYO.SEEN_MAX);
    if (!seen.at) seen.at = Date.now();
    seen.v = SYO.content.version | 0;
    saveDb.put(seen).catch(function () {});
  }
  function startGame() {
    var e = { t: 'start' };
    if (b && !b.used.length && seen.items.length) e.seen = seen.items.slice(-SYO.SEEN_MAX);
    play('start'); send(e);
  }
  function loadSaved() {
    try { saveDb = window.gifos ? gifos.db('save') : null; } catch (e) { saveDb = null; }
    if (!saveDb) return;
    saveDb.get('prefs').then(function (row) { if (row) { prefs = row; Party.sound.muted = !!row.muted; mute(); } }).catch(function () {});
    saveDb.get('seen').then(function (row) {
      if (row && Array.isArray(row.items) && row.v === (SYO.content.version | 0) && Date.now() - row.at < NIGHT_MS) seen = row;
    }).catch(function () {});
  }
  function mute() { UI.muteButton($('muteBtn'), function (m) { prefs.muted = m; if (saveDb) saveDb.put(prefs).catch(function () {}); }); }

  function menu() {
    var box = UI.el('div', 'menu');
    box.appendChild(UI.el('p', '', view.scorekeeper === me ? T('menu.skMe') : T('menu.sk', { name: name(view.scorekeeper) })));
    box.appendChild(UI.el('p', 'small', T('menu.truth')));
    var seat = UI.el('button', 'pk-btn'); seat.id = 'menuSeat';
    UI.seatButton(seat, party, function () { UI.closeSheet(); });
    box.appendChild(seat);
    var end = UI.el('button', 'pk-btn quiet', T('menu.end')); end.type = 'button'; end.id = 'endBtn';
    end.onclick = askEnd;
    if (b && (b.players || []).indexOf(me) >= 0 && view.seated) box.appendChild(end);
    UI.sheet({ title: T('menu.label'), body: box });
  }
  // Ending is for the whole table, so it takes a second, different tap.
  // (Not the second half of a double tap: the button wakes after half a second.)
  function askEnd() {
    UI.sheet({ title: T('end.title'), body: T('end.text'), actions: [
      { id: 'endNo', label: T('end.no'), primary: true },
      { id: 'endYes', label: T('end.yes'), onTap: function () { send({ t: 'end' }); } }
    ] });
    var yes = $('endYes'); yes.disabled = true;
    setTimeout(function () { yes.disabled = false; }, 500);
  }
  function saidIt() { var r = b && b.round; if (r) { play('tap'); send({ t: 'said', key: r.key, i: r.say }); } }
  function readyTap() { var r = b && b.round; if (r) { play('tap'); send({ t: 'ready', key: r.key, on: !r.ready[me] }); } }
  function loop() {
    if (!party || !party.ok) return;
    look();
    if (drag && drag.mouse && Date.now() - drag.last > LOST_MS) endDrag(true);
    var on = clockOn(), left = on ? party.msLeft() : 0;
    if (b && b.phase !== 'lobby' && b.phase !== 'over') ring.set(left, on && b.phase !== 'reveal' ? view.clockMs : 0);
    if (on && b.phase === 'talk' && left > 0 && left <= 5000) { var s = Math.ceil(left / 1000); once('tick' + b.round.key + s, function () { play('tick'); }); }
    var held = b && b.round ? heldNow(b.round) + ' ' + picked(b.round) : '', sl = !!(b && b.round && sorting(b.round));
    if ((keeper && keeper.warn !== mem.warn) || view.seated !== mem.sits || held !== mem.held || sl !== mem.sorting) { mem.held = held; mem.sorting = sl; render(); }
    else if (b && b.phase === 'talk') renderAsk(b.round, 'talk');
    strip();
  }
  function wire() {
    ring = UI.ring($('ring'));
    mute();
    var seatA = UI.seatButton($('seatBtn'), party), seatB = UI.seatButton($('overSeat'), party);
    paintSeat = function () { seatA(); seatB(); };
    $('startBtn').onclick = startGame;
    $('againBtn').onclick = startGame;
    $('lobbyBtn').onclick = function () { send({ t: 'lobby' }); };
    $('menuBtn').onclick = menu;
    $('saidBtn').onclick = saidIt;
    $('readyBtn').onclick = readyTap;
    $('nextBtn').onclick = function () { var r = b && b.round; if (r) { play('tap'); send({ t: 'next', key: r.key }); } };
    var lad = $('ladder');
    lad.addEventListener('click', onLadderClick);
    lad.addEventListener('pointerdown', onDown);
    lad.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    // a mouse that moved on and came back means a new choice
    window.addEventListener('pointermove', function (e) { if (hold && !rep && e.pointerType === 'mouse' && !atHold(e)) hold = null; });
    window.addEventListener('keydown', function (e) { if (e.key === 'Escape') UI.closeSheet(); });
    window.addEventListener('resize', function () { mem.ladder = ''; render(); });
    if (window.gifos && gifos.onBack) gifos.onBack(function () { UI.closeSheet(); });
    if (window.gifos && gifos.onLocaleChange) gifos.onLocaleChange(function () { Party.applyI18n(document); mem.ladder = ''; mem.hand = ''; mem.over = ''; mem.chips = ''; $('stripWarn').textContent = ''; render(); });
  }

  var ready = (window.gifos && gifos.i18n && gifos.i18n.load) ? gifos.i18n.load().catch(function () {}) : Promise.resolve();
  ready.then(function () {
    Party.applyI18n(document);
    party = Party.start({ game: SYO.game, main: 'table', onChange: function () { if (ring) render(); }, mine: function () { return keeper ? keeper.mine() : null; } });
    keeper = new SYO.Keeper(party);
    wire();
    loadSaved();
    render();
    if (party.ok) setInterval(loop, 200);
  });
})();
