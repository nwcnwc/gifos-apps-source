// Lips Only screens. The rules are in game.js, the secret-keeping in secret.js, the table (who plays, who keeps
// score, signed rows) in party-kit. This file only draws what the board says and sends what the person does.
// Invite is the system's button: nothing here draws one.
//
// Shared rows: only the kit's own collection 'table' (keys, intents, the board).
// Kept in the file (gifos.db 'save', private): the sound switch, and which sets were played tonight.
(function () {
  'use strict';
  var LO = window.LipsOnly, Party = window.Party, UI = Party.ui, T = Party.t, esc = UI.esc;
  var $ = function (id) { return document.getElementById(id); };
  var party = null, keeper = null, view = null, b = null, me = null, ring = null, paintSeat = null;
  var saveDb = null, prefs = { id: 'prefs', muted: false }, seen = { id: 'seen', ids: [], at: 0 };
  var mem = { screen: '', now: '', who: '', todo: '', choice: null, html: {}, once: {}, tick: -1, seenSig: '', phase: '', typePk: '' };
  var NIGHT_MS = 18 * 3600 * 1000;      // "tonight": a list older than this starts again
  var DRAFT_MS = 2500;                  // words not sent yet go out by themselves this long before the time is up
  var CONFETTI = ['#e8455f', '#f4ead5', '#c9a227', '#ffffff'];

  function name(id) {
    var i, ps = (view && view.players) || [];
    for (i = 0; i < ps.length; i++) if (ps[i].id === id && ps[i].name) return ps[i].name;
    return (b && b.names && b.names[id]) || T('party.someone');
  }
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
  function quote(s) { return T('quote', { text: s }); }

  // ---------------------------------------------------------------- render ----
  function render() {
    view = party.view(); b = view.board; me = view.me;
    // a menu left open never lies over the next step
    var ph = b ? b.phase + (b.turn ? b.turn.key + b.turn.k : '') : '';
    if (ph !== mem.phase) { mem.phase = ph; UI.closeSheet(); }
    if (!party.ok) { show('lobby'); setNow(T('party.needsNewer')); $('startBtn').hidden = true; return; }
    if (!b) { show('lobby'); renderLobby(); bar(); strip(); return; }
    keeper.step();
    keepSeen();
    if (b.phase === 'lobby') { show('lobby'); renderLobby(); }
    else if (b.phase === 'over') { show('over'); renderOver(); }
    else { show('turn'); renderTurn(); }
    UI.top(ph, [$('lobby'), $('turn'), $('over')]);
    bar(); strip();
    if (paintSeat) paintSeat();
    audit();
  }
  // This device's own count of the points, or something sealed that it remembers, disagrees with the board, or the board says
  // its player did what they did not: say so, and say whose device keeps the score.
  function audit() {
    var why = !keeper ? '' : keeper.sealWarn ? 'sealed' : keeper.dealWarn ? 'deal' : keeper.nameWarn || (keeper.scoreWarn ? 'scores' : ''), on = !!why, el = $('audit');
    if (on) { var txt = T('warn.' + why, { name: name(view.scorekeeper) }); if (el.textContent !== txt) el.textContent = txt; once('aud' + why + (b ? b.gid : 0), function () { play('bad'); UI.toast(txt, 'bad', 6000); }); }
    if (el.hidden === on) el.hidden = !on;
  }
  function clockOn() { return !!(b && b.phase !== 'lobby' && b.phase !== 'over' && view.clockMs > 0 && !closing()); }
  // The time is up on every screen, and the last taps are still coming in.
  function closing() { return !!(b && b.phase === 'last' && b.turn && b.turn.cur && b.turn.cur.shut); }
  function bar() {
    var sub = '', t = b && b.turn;
    if (t && b.phase !== 'over' && b.phase !== 'lobby') sub = T('bar.turn', { n: t.no }) + (t.cur ? ' \u00b7 ' + T('bar.phrase', { n: t.k + 1, of: LO.PHRASES }) : '');
    if ($('barSub').textContent !== sub) $('barSub').textContent = sub;
    ring.set(clockOn() ? party.msLeft() : 0, clockOn() ? view.clockMs : 0);
  }
  // The strip (a phone in a meeting, before Full screen). It is where a phone player sees the faces, so the whole
  // game can be played in it: the cards two by two, the typing line, the misreadings, and one or two buttons.
  // stripMode: 'cards' | 'type' (the game's own rows) or '' (the kit's summary with mem.choice as its buttons).
  function stripMode() {
    var t = b && b.turn, cur = t && t.cur;
    if (!UI.isStrip() || !cur) return '';
    if (typing()) return 'type';
    if (b.phase === 'laugh' || (b.phase === 'show' && cur.free)) return LO.misreadings(cur).length ? 'cards' : '';
    return !cur.free && t.speaker !== me && ['read', 'mouth', 'last', 'open', 'show'].indexOf(b.phase) >= 0 ? 'cards' : '';
  }
  // The typing line is there for a reader who has not sent anything yet in the round without cards.
  function typing() {
    var t = b && b.turn, cur = t && t.cur;
    return !!(cur && cur.free && t.speaker !== me && keeper.dealt() && ['read', 'mouth', 'last'].indexOf(b.phase) >= 0 && !closing() && keeper.cannotPick() !== 'picked');
  }
  function strip() {
    var mode = stripMode(), cl = document.body.classList;
    cl.toggle('lo-strip-cards', !!mode);
    cl.toggle('lo-strip-play', mem.screen !== 'lobby');            // only the first screen points to the full game (its rules)
    cl.toggle('lo-strip-say', !!mem.say);
    if (mode) {
      var s = clockOn() ? Math.ceil(party.msLeft() / 1000) : 0;
      html('stripTop', '<b>' + esc(mem.top || mem.now) + '</b>' + (s > 0 && b.phase !== 'show' ? '<i aria-label="' + esc(T('party.secondsLeft', { n: s })) + '">' + s + '</i>' : ''));
    }
    UI.strip({ who: mem.who || $('barTitle').textContent, todo: mem.todo || mem.now, choice: mem.choice || [], msLeft: clockOn() ? party.msLeft() : 0, msTotal: clockOn() ? view.clockMs : 0, open: false });      // (the faces are here: nothing asks to leave them)
  }
  function resetStrip(who) { mem.who = who || ''; mem.todo = ''; mem.top = ''; mem.choice = null; mem.say = false; }
  function sitChoice() { return !view.seated && !view.seating ? [{ label: T('party.sit'), onTap: function () { party.sit(); } }] : null; }

  // ---------------------------------------------------------------- the table before a game ----
  function renderLobby() {
    var ps = (view && view.players) || [], here = ps.filter(function (p) { return p.here; }).length, need = LO.MIN - here;
    UI.chips($('lobbyChips'), ps.map(function (p) { return { id: p.id, name: p.name, me: p.me, here: p.here }; }));
    var laps = b ? LO.lapsFor(here, b.cfg) : 2;
    Array.prototype.forEach.call($('lapsSeg').children, function (x) {
      var on = +x.getAttribute('data-v') === laps;
      x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $('lapsRow').hidden = !b || !view.seated;
    $('english').hidden = Party.lang().indexOf('en') === 0;
    $('startBtn').hidden = false;
    $('startBtn').disabled = !b || !view.seated || need > 0;
    var stay = here >= 2 ? party.sharerLine() : '';
    $('sharerLine').hidden = !stay; $('sharerLine').textContent = stay;
    resetStrip();
    if (b && view.seated) {
      mem.todo = need > 0 ? T('party.needs', { n: need }) + ' ' + T('faces.how') : T('faces.how');
      if (need <= 0) mem.choice = [{ label: T('lobby.start'), onTap: startGame }];
    }
    if (!b) setNow(T('party.setting'));
    else if (!view.seated) setNow(T('party.youWatch'));
    else if (need > 0) setNow(T('party.needs', { n: need }));
    else setNow(T('lobby.now'));
  }

  // ---------------------------------------------------------------- one turn ----
  function pips(n, of) {
    var s = '', i;
    for (i = 0; i < of; i++) s += '<span class="pip' + (i < n ? ' on' : '') + '">' + (i < n ? '\u25CF' : '\u25CB') + '</span>';
    return '<span class="pips" aria-label="' + esc(T('pass.count', { n: n, of: of })) + '">' + s + '</span>';
  }
  function names(ids) { return ids.map(name).join(', '); }
  function facesHidden() { return document.documentElement.hasAttribute('data-compact') && !UI.isStrip() && Math.min(window.innerWidth, window.innerHeight) < 500; }
  function renderTurn() {
    var t = b.turn, cur = t.cur, sp = t.speaker, mine = sp === me, who = name(sp);
    var dealt = b.players.indexOf(me) >= 0 && view.seated, late = !mine && !dealt;
    // somebody who has just come in plays from the next turn; somebody who gave the seat up only watches
    var lateLine = view.seated ? T('late.next') : T('party.youWatch');
    var opts = LO.options(cur), ph = mine ? keeper.phrase() : null, my = keeper.myPick();
    var readers = b.players.filter(function (id) { return id !== sp && hereIds().indexOf(id) >= 0; });
    var stage = '', under = '', cards = '', now = '', i, canPick = !keeper.cannotPick();
    var phase = closing() ? 'open' : b.phase, pk = cur ? LO.pkey(t) : t.key, free = !!(cur && cur.free), sent = my != null || keeper.cannotPick() === 'picked';
    resetStrip(mine ? T('who.you') : T('who.speaks', { name: who }));

    if (phase === 'ready') {
      if (mine) {
        var dealOk = t.commits && readers.length && readers.every(function (id) { return t.seeds[id]; });
        stage = '<div class="title-card ready"><small>' + esc(T('ready.yours')) + '</small><ol class="steps">' +
          '<li><span class="ico i-cam" aria-hidden="true"></span>' + esc(T('ready.cam')) + '</li>' +
          '<li><span class="ico i-close" aria-hidden="true"></span>' + esc(T('ready.mouth')) + '</li>' +
          '<li><span class="ico i-mute" aria-hidden="true"></span>' + esc(T('ready.mute')) + '</li></ol>' +
          '<button class="big" id="goBtn" type="button"' + (dealOk ? '' : ' disabled') + '>' + esc(T(dealOk ? 'ready.go' : 'ready.dealing')) + '</button>' +
          (facesHidden() ? '<p class="fine">' + esc(T('faces.fullMine')) + '</p>' : '') + '<button class="link" id="passBtn" type="button">' + esc(T('ready.skip')) + '</button></div>';
        now = T('now.readyMine');
        mem.todo = T('strip.readyMine');
        mem.choice = (dealOk ? [{ label: T('ready.go'), onTap: function () { keeper.go(); play('tap'); } }] : []).concat([{ label: T('ready.skip'), onTap: function () { keeper.pass(); } }]);
        once('st' + t.key, function () { play('start'); });
      } else {
        stage = '<div class="title-card next"><small>' + esc(T('ready.next')) + '</small><h2>' + esc(who) + '</h2><p>' + esc(T('ready.find', { name: who })) + '</p></div>';
        now = late ? lateLine : T('now.ready', { name: who });
      }
    } else if (phase === 'void') {
      stage = '<div class="title-card void"><small>' + esc(T('void.title')) + '</small><h2>' + esc(T('void.' + (t.end || 'left'), { name: who })) + '</h2><p>' + esc(T('void.none')) + '</p></div>';
      now = T('void.' + (t.end || 'left'), { name: who });
      once('vd' + t.key, function () { play('bad'); });
    } else if (cur) {
      var live = phase === 'read' || phase === 'mouth' || phase === 'last';
      if (mine && (live || phase === 'open')) {
        stage = '<div class="title-card phrase' + (phase === 'read' ? ' wait' : '') + '"><small>' + esc(T(phase === 'read' ? 'speak.get' : live ? 'speak.label' : 'speak.done')) + '</small><h2>' + esc(ph ? quote(ph.text) : '\u2026') + '</h2>' +
          '<p>' + esc(T(phase === 'read' ? (free ? 'speak.free' : 'speak.soon') : phase === 'mouth' ? 'speak.how' : phase === 'last' ? 'speak.stop' : free ? 'free.open' : 'open.wait')) + '</p></div>';
        under = '<div class="passrow">' + pips(cur.said, LO.PASSES) +
          '<button class="ghost" id="saidBtn" type="button"' + (phase === 'mouth' && cur.said < LO.PASSES ? '' : ' disabled') + '>' + esc(T('speak.said')) + (cur.said ? ' \u2713 ' + cur.said : '') + '</button>' +
          '<span class="count">' + esc(T('speak.tapped', { n: cur.picks.length, of: readers.length })) + '</span></div>';
        now = T(phase === 'read' ? 'now.getSet' : phase === 'mouth' ? 'now.mouth' : phase === 'last' ? 'now.stop' : free ? 'free.open' : 'open.wait');
        if (phase === 'mouth') once('go' + pk, function () { play('start'); });
        // in the strip the speaker reads the phrase itself, large
        if (live && phase !== 'last' && ph) {
          mem.who = T(phase === 'read' ? 'speak.get' : 'speak.label'); mem.todo = quote(ph.text); mem.say = true;
          if (phase === 'mouth' && cur.said < LO.PASSES) mem.choice = [{ label: T('speak.said'), onTap: function () { keeper.said(); play('pop'); } }];
        }
      } else if (phase !== 'show' && phase !== 'laugh') {
        stage = '<div class="watch"><span class="eye" aria-hidden="true"></span><b>' + esc(T(phase === 'read' ? (free ? 'free.soon' : 'watch.soon') : phase === 'open' ? (free ? 'free.open' : 'open.wait') : phase === 'last' ? 'watch.last' : 'watch.now', { name: who })) + '</b>' +
          (live ? pips(cur.said, LO.PASSES) : '') + '</div>';
        if (free && typeof my === 'string') stage += '<div class="title-card sent"><small>' + esc(T('free.sent')) + '</small><h2>' + esc(quote(my)) + '</h2></div>';
        if (late) now = lateLine;
        else if (phase === 'open') now = T(free ? 'free.open' : 'open.wait');
        else if (sent) now = T('now.locked');
        else if (phase === 'read') now = T(free ? 'free.read' : 'now.read', { name: who });
        else now = T((free ? 'free.' : 'now.') + (phase === 'last' ? 'last' : 'watch'), { name: who });
        if (free && typeof my === 'string') mem.todo = T('free.sent') + ' ' + quote(my);
        if (phase === 'last' && !sent && dealt) once('lc' + pk, function () { play('close'); });
      }
      if (phase === 'laugh') {
        stage = saidCard(mine, who, cur, '');
        cards = misCards(cur, mine);
        now = mine ? T('laugh.mine') : late ? lateLine : T('laugh.other', { name: who });
        mem.top = T(mine ? 'laugh.stripMine' : 'laugh.strip', { text: quote(LO.saidText(cur)), name: who });
        if (mine) under = '<div class="passrow"><button class="ghost" id="skipBtn" type="button">' + esc(T('laugh.skip')) + '</button></div>';
        once('la' + pk, function () { play('reveal'); });
      }
      if (phase === 'show') {
        var right = cur.gain ? cur.gain[sp] | 0 : 0, of = cur.of, silent = of - cur.picks.filter(function (p) { return cur.opened[p.id]; }).length;
        var said = quote(LO.saidText(cur)), got = cur.gain && cur.gain[me] != null ? cur.gain[me] : null, mineOpen = cur.opened[me];
        var gotIt = free ? LO.answers(cur).filter(function (a) { return a.right; })[0] : null;
        stage = saidCard(mine, who, cur, (gotIt ? '<p class="gotit">\u2713 ' + esc(T('show.readers', { names: names(gotIt.ids) })) + '</p>' : '') +
          '<p>' + esc(silent >= of ? T('show.nobody') : T('show.count', { n: right, of: of }) + (silent > 0 ? ' \u00b7 ' + T('show.silent', { n: silent }) : '')) + '</p>');
        if (keeper.warn === 'mine') now = T('warn.mine');
        else if (keeper.warn) now = T('warn.' + keeper.warn, { name: name(view.scorekeeper) });
        else if (mine) now = T('show.mine', { n: right, of: of });
        else if (mineOpen && free && got === 2) now = T('show.freeRight');
        else if (mineOpen && free && got === 1) now = T('show.crown');
        else if (mineOpen && got === 2) now = T('show.first');
        else if (mineOpen && got === 1) now = T('show.right');
        else if (mineOpen) now = T('show.wrong', { text: said });
        else now = late ? lateLine : T(keeper.tooLate() ? 'show.late' : 'show.none', { text: said });
        if (late) mem.top = T('show.none', { text: said });
        once('sh' + pk, function () {
          if (!free || !cur.crown) play('reveal');
          if ((mineOpen && got > 0) || (mine && right > 0)) { play('good'); if (got === 2 || (free && got === 1)) Party.confetti({ colors: CONFETTI, count: 40 }); }
          else if (mineOpen) play('bad');
        });
        if (mine) {
          under = '<div class="passrow"><button class="ghost" id="nextBtn" type="button">' + esc(T(t.k + 1 >= LO.PHRASES ? 'show.endTurn' : 'show.next')) + '</button></div>';
          mem.choice = [{ label: T(t.k + 1 >= LO.PHRASES ? 'show.endTurn' : 'show.next'), onTap: function () { keeper.next(); play('tap'); } }];
        }
        if (cur.objected.length) under += '<p class="fine warn">' + esc(T('show.objected', { names: names(cur.objected) })) + '</p>';
        if (free) cards = misCards(cur, false);
      }
      // the four cards: for the readers while the lips move, for everyone at the reveal
      if (!free && (!mine || phase === 'show')) for (i = 0; i < opts.length; i++) cards += optCard(i, opts[i], cur, phase, my, mine, canPick);
    }
    if (!mem.choice) mem.choice = sitChoice();
    // full screen on a phone covers the faces, and on its side they are tiny: say where the game is better, while there are lips to read
    if (!mine && !late && ['ready', 'read', 'mouth', 'last'].indexOf(phase) >= 0 && facesHidden()) stage = '<p class="faces-off">' + esc(T(window.innerWidth > window.innerHeight ? 'faces.side' : 'faces.full')) + '</p>' + stage;
    html('stage', stage); html('cards', cards); html('under', under);
    $('cards').hidden = !cards; $('cards').classList.toggle('mis', free); $('cards').classList.toggle('many', free && LO.misreadings(cur).length > 4); $('cards').setAttribute('data-n', cards ? $('cards').children.length : 0);
    $('turn').setAttribute('data-phase', phase); $('turn').classList.toggle('speaker', mine);
    typeBox(pk);
    $('turnSeat').hidden = view.seated || !!view.seating || !me;
    setNow(now);
    // only people who are in the game now: somebody who left or only watches is on the final list, not in the way here
    var at = ((view && view.players) || []).map(function (p) { return p.id; });
    UI.chips($('chips'), LO.standing(b).filter(function (r) { return at.indexOf(r.id) >= 0; }).map(function (r) {
      return { id: r.id, name: name(r.id), me: r.id === me, here: hereIds().indexOf(r.id) >= 0, pts: r.pts, mark: r.id === sp ? 'holder' : '' };
    }));
  }
  function saidCard(mine, who, cur, rest) {
    return '<div class="title-card said"><small>' + esc(mine ? T('show.youSaid') : T(cur.free ? 'laugh.really' : 'show.said', { name: who })) + '</small><h2>' + esc(quote(LO.saidText(cur))) + '</h2>' + rest + '</div>';
  }
  function optCard(i, text, cur, phase, my, mine, canPick) {
    var cls = 'card', tag = '', chips = '', line = '', by;
    if (my === i && !mine) { cls += ' mine'; tag = '<span class="tag">' + esc(T('card.yours')) + '</span>'; }
    if (phase === 'show') {
      if (i === cur.target) { cls += ' right'; tag += '<span class="stamp">\u2713 ' + esc(T('card.said')) + '</span>'; }
      by = cur.picks.filter(function (p) { return cur.opened[p.id] && cur.opened[p.id].v === i; });
      chips = by.map(function (p) {
        var struck = cur.objected.indexOf(p.id) >= 0;
        return '<span class="pick' + (p.id === me ? ' me' : '') + (struck ? ' struck' : '') + '">' + (p.id === cur.first ? '\u2605 ' : '') + esc(name(p.id)) +
          (cur.gain && cur.gain[p.id] ? ' <b>+' + cur.gain[p.id] + '</b>' : '') + '</span>';
      }).join('');
      line = (i === cur.target ? '\u2713 ' : '') + by.map(function (p) { return (p.id === cur.first ? '\u2605' : '') + name(p.id); }).join(', ');
    } else if (my != null && my !== i) cls += ' dim';
    return '<button type="button" class="' + cls + '" data-i="' + i + '"' + (canPick ? '' : ' disabled') + (my === i ? ' aria-pressed="true"' : '') + '>' +
      '<span class="txt">' + esc(text) + '</span>' + tag + (chips ? '<span class="who">' + chips + '</span>' : '') + (line ? '<span class="line">' + esc(line) + '</span>' : '') + '</button>';
  }
  // What everybody thought they saw, large. Whose it was is shown once the speaker has chosen.
  function misCards(cur, choose) {
    var open = b.phase === 'show';
    return LO.misreadings(cur).map(function (a) {
      var won = cur.crown === a.key, own = a.ids.indexOf(me) >= 0, by = names(a.ids);
      return '<button type="button" class="card' + (won ? ' right' : '') + (own ? ' own' : '') + '" data-w="' + esc(a.key) + '"' + (choose ? '' : ' disabled') + '>' +
        '<span class="txt">' + esc(quote(a.text)) + '</span>' + (won ? '<span class="stamp">\u2605 ' + esc(T('show.crowned')) + '</span>' : '') +
        (open ? '<span class="who"><span class="pick">' + esc(by) + '</span></span><span class="line">' + (won ? '\u2605 ' : '') + esc(by) + '</span>' : a.ids.length > 1 ? '<span class="who"><span class="pick">\u00d7 ' + a.ids.length + '</span></span>' : '') + '</button>';
    }).join('');
  }
  // The typing line stays the same element while the round runs, so words being typed survive every redraw.
  function typeBox(pk) {
    var on = typing(), box = $('typeBox'), inp = $('typeIn');
    if (mem.typePk !== pk) { mem.typePk = pk; inp.value = ''; }
    if (box.hidden === on) { box.hidden = !on; if (!on && document.activeElement === inp) inp.blur(); }
    if (on) typeBtn();
  }
  function typeBtn() { var off = !!keeper.cannotPick() || !LO.norm($('typeIn').value); if ($('typeBtn').disabled !== off) $('typeBtn').disabled = off; }
  function sendTyped() { if (keeper.type($('typeIn').value)) { play('tap'); $('typeIn').blur(); render(); return true; } return false; }

  // ---------------------------------------------------------------- the final score ----
  function renderOver() {
    var rows = LO.standing(b), top = rows.filter(function (r) { return r.rank === 1; }), aw = LO.awards(b), here = hereIds().length, s = '';
    var head = b.note === 'few' ? T('over.few') : b.note === 'ended' ? T('over.ended') : '';
    var win = !rows.length ? '' : top.length === 1 ? T('over.wins', { name: name(top[0].id) }) : T('over.tie', { names: names(top.map(function (r) { return r.id; })) });
    html('winner', (head ? '<p class="note">' + esc(head) + '</p>' : '') + '<small>' + esc(T('over.title')) + '</small><h2>' + esc(win) + '</h2>');
    // the best of this very game: what people saw, and what was really said
    var best = (b.best || []).slice(-3);
    html('moments', best.length ? '<small>' + esc(T('over.moments')) + '</small>' + best.map(function (m) {
      return '<p><b>' + esc(quote(m.saw)) + '</b><span>' + esc(T('over.really', { by: names(m.ids), name: name(m.by), text: quote(LO.free()[m.said] || '') })) + '</span></p>';
    }).join('') : '');
    $('moments').hidden = !best.length;
    $('standings').classList.toggle('two', rows.length > 4);
    html('standings', rows.map(function (r) {
      return '<li class="' + (r.id === me ? 'me' : '') + '"><span class="rank">' + r.rank + '</span><span class="nm">' + esc(name(r.id)) + '</span><b>' + r.pts + '</b></li>';
    }).join(''));
    function award(k, o) { return '<div class="award a-' + k + '"><span class="medal" aria-hidden="true"></span><div><b>' + esc(T('award.' + k)) + '</b><span>' + esc(T('award.' + k + '.line', { name: name(o.id), n: o.n, of: o.of })) + '</span></div></div>'; }
    ['fun', 'eyes', 'lips', 'mystery'].filter(function (k) { return aw[k]; }).slice(0, 3).forEach(function (k) { s += award(k, aw[k]); });
    html('awards', s);
    $('againBtn').disabled = !view.seated || here < LO.MIN;
    resetStrip(win || T('over.title'));
    mem.todo = rows.map(function (r) { return name(r.id) + ' ' + r.pts; }).join(' \u00b7 ');
    mem.choice = view.seated && here >= LO.MIN ? [{ label: T('over.again'), onTap: startGame }] : sitChoice();
    setNow(!view.seated ? T('party.youWatch') : here < LO.MIN ? T('party.needs', { n: LO.MIN - here }) : '');
    once('ov' + b.gid, function () { if (rows.length && !b.note) { play('win'); Party.confetti({ colors: CONFETTI }); } });
  }

  // ---------------------------------------------------------------- saved in the file ----
  // Which sets were played tonight, so a new table does not deal them again.
  function keepSeen() {
    if (!b || !b.used) return;
    var ids = keeper.remember(seen.ids), sig = ids.join(',');
    if (sig === mem.seenSig) return;
    mem.seenSig = sig;
    if (sig === seen.ids.join(',')) return;
    seen.ids = ids; seen.at = Date.now();
    keeper.saved = ids.slice();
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
  function startGame() { play('start'); party.send({ t: 'start' }); }
  function howTo() {
    var box = UI.el('ol', 'how');
    ['how.1', 'how.2', 'how.3', 'how.4'].forEach(function (k) { box.appendChild(UI.el('li', '', T(k))); });
    var wrap = UI.el('div', 'menu'); wrap.appendChild(box); wrap.appendChild(UI.el('p', 'fine', T('faces.how')));
    UI.sheet({ title: T('menu.how'), body: wrap, actions: [{ label: T('party.close'), primary: true }] });
  }
  function menu() {
    var how = UI.el('button', 'pk-btn', T('menu.how')); how.type = 'button'; how.id = 'howBtn'; how.onclick = howTo;
    var box = UI.el('div', 'menu'), p = UI.el('p', '', view && view.scorekeeper ? T('menu.sk', { name: name(view.scorekeeper) }) : ''), seat = UI.el('button', 'pk-btn');
    box.appendChild(p);
    var stay = party.sharerLine(); if (stay) box.appendChild(UI.el('p', 'fine', stay));
    UI.seatButton(seat, party, function () { UI.closeSheet(); });
    box.appendChild(how); box.appendChild(seat);
    var acts = [];
    if (b && b.phase !== 'lobby' && b.phase !== 'over' && view.seated && b.players.indexOf(me) >= 0) acts.push({ label: T('menu.end'), id: 'endBtn', onTap: function () { party.send({ t: 'end' }); } });
    acts.push({ label: T('party.close'), primary: true });
    UI.sheet({ title: T('menu.title'), body: box, actions: acts });
  }
  function wire() {
    ring = UI.ring($('ring'));
    muteBtn();
    var seatA = UI.seatButton($('seatBtn'), party), seatB = UI.seatButton($('overSeat'), party), sitting = $('turnSeat');
    paintSeat = function () { seatA(); seatB(); var x = T('party.sit'); if (sitting.textContent !== x) sitting.textContent = x; };
    sitting.onclick = function () { party.sit(); };
    $('menuBtn').onclick = menu;
    $('startBtn').onclick = $('againBtn').onclick = startGame;
    $('lobbyBtn').onclick = function () { party.send({ t: 'lobby' }); };
    $('lapsSeg').addEventListener('click', function (e) { var x = e.target.closest('button'); if (x) { play('tap'); party.send({ t: 'laps', v: +x.getAttribute('data-v') }); } });
    $('cards').addEventListener('click', function (e) {
      var x = e.target.closest('.card'); if (!x || x.disabled) return;
      if (x.hasAttribute('data-w')) { keeper.crown(x.getAttribute('data-w')); play('good'); return; }
      if (keeper.pick(+x.getAttribute('data-i'))) { play('tap'); render(); }
    });
    $('turn').addEventListener('click', function (e) {
      var x = e.target.closest('button'); if (!x) return;
      if (x.id === 'goBtn') { keeper.go(); play('tap'); }
      else if (x.id === 'saidBtn') { keeper.said(); play('pop'); }
      else if (x.id === 'passBtn') { keeper.pass(); play('tap'); }
      else if (x.id === 'skipBtn') { keeper.next(); play('tap'); }
      else if (x.id === 'nextBtn') { keeper.next(); play('tap'); }
    });
    $('typeBox').addEventListener('submit', function (e) { e.preventDefault(); sendTyped(); });
    $('typeIn').addEventListener('input', function () { typeBtn(); if ($('typeIn').value.length >= LO.TEXT_MAX) once('full' + mem.typePk, function () { UI.toast(T('free.full')); }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') UI.closeSheet(); });
    window.addEventListener('resize', function () { if (party) render(); });
    if (window.gifos && gifos.onBack) gifos.onBack(function () { UI.closeSheet(); });
    if (window.gifos && gifos.onLocaleChange) gifos.onLocaleChange(function () { Party.applyI18n(document); mem.html = {}; render(); });
  }
  function loop() {
    if (!party || !view) return;
    keeper.step();
    view = party.view(); b = view.board;
    bar(); strip(); audit();
    if (typing()) {
      typeBtn();
      if (b.phase === 'last' && party.msLeft() < DRAFT_MS) sendTyped();        // what is typed by now counts
    }
    // a quiet tick for the last three seconds of the lips, for a reader who has not tapped
    if (b && (b.phase === 'mouth' || b.phase === 'last') && b.turn && b.turn.speaker !== me && !keeper.cannotPick()) {
      var s = Math.ceil(party.msLeft() / 1000);
      if (s <= 3 && s > 0 && s !== mem.tick) { mem.tick = s; play('tick'); }
    }
  }

  var ready = (window.gifos && gifos.i18n && gifos.i18n.load) ? gifos.i18n.load().catch(function () {}) : Promise.resolve();
  ready.then(function () {
    Party.applyI18n(document);
    party = Party.start({ game: LO.game, main: 'table', onChange: function () { if (ring) render(); }, mine: function () { return keeper ? keeper.mine() : null; } });
    keeper = new LO.Keeper(party);
    wire();
    loadSaved();
    render();
    if (party.ok) setInterval(loop, 200);
  });
})();
