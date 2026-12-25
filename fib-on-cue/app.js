// Fib on Cue screens. The rules are in game.js, the secret-keeping in secret.js, the table (who plays, who
// keeps score, signed rows) in party-kit. This file only draws what the board says and sends what the
// person does. Invite is the system's button: nothing here draws one.
//
// Shared rows: only party-kit's table (keys, intents, the board). Kept in the file (gifos.db 'save',
// private): the sound switch and the questions already asked tonight.
(function () {
  'use strict';
  var FC = window.FibOnCue, Party = window.Party, UI = Party.ui, T = Party.t, esc = UI.esc;
  var $ = function (id) { return document.getElementById(id); };
  var NIGHT = 18 * 3600 * 1000;     // questions asked this long ago may come round again
  var party = null, keeper = null, view = null, b = null, me = null, ring = null, paintSeat = null;
  var saveDb = null, prefs = { id: 'prefs', muted: false }, asked = { id: 'asked', ids: [], at: 0 };
  var mem = { screen: '', now: '', once: {}, warnN: 0, usedGid: -1, savedN: -1, heroLang: '' };

  // ---------------------------------------------------------------- small things ----
  var ARROW = {
    truth: '<svg class="ic" viewBox="0 0 48 24" aria-hidden="true"><path d="M4 12h36"/><path d="M32 5l9 7-9 7"/></svg>',
    fib: '<svg class="ic" viewBox="0 0 48 24" aria-hidden="true"><path d="M4 12c3-9 6-9 9 0s6 9 9 0 6-9 9 0 5 4 9 0"/><path d="M34 6l7 6-7 6"/></svg>'
  };
  function kind(o) { return o === FC.FIB ? 'fib' : 'truth'; }
  function word(o) { return T(o === FC.FIB ? 'card.fib' : 'card.truth'); }
  function name(id) {
    if (!id) return T('party.someone');
    var i, ps = (view && view.players) || [];
    for (i = 0; i < ps.length; i++) if (ps[i].id === id && ps[i].name) return ps[i].name;
    return (b && b.names && b.names[id]) || T('party.someone');
  }
  function initial(id) { var n = name(id); return Array.from(n.replace(/^\s+/, ''))[0] || '?'; }
  function play(s) { Party.sound.play(s); }
  function once(key, fn) { if (mem.once[key]) return; mem.once[key] = 1; fn(); }
  function send(e) { if (party) party.send(e); }
  function paint(el, html) { if (el.__h !== html) { el.__h = html; el.innerHTML = html; return true; } return false; }
  function text(el, s) { if (el.textContent !== s) el.textContent = s; }
  // the room can drop a seat for a few seconds: the player's buttons stay (view.seating)
  function sits() { return !!(view.seated || view.seating); }
  function dealt() { return !!(b && sits() && (b.players || []).indexOf(me) >= 0); }
  function hereCount() { return view.players.filter(function (p) { return p.here; }).length; }
  // The card as everyone sees it: face up (a kind), or face down.
  function cardHtml(o, cls, mine) {
    if (o == null) return '<div class="cue back ' + (cls || '') + '"><span class="holes"></span><b>?</b><small>' + esc(T('cue.back')) + '</small></div>';
    var k = kind(o);
    return '<div class="cue ' + k + ' ' + (cls || '') + '" data-card="' + k + '"><span class="holes"></span>' +
      (mine ? '<small>' + esc(T('cue.label')) + '</small>' : '') + '<b>' + esc(word(o)) + '</b>' + ARROW[k] +
      (mine ? '<em>' + esc(T(k === 'fib' ? 'cue.fib.do' : 'cue.truth.do')) + '</em><i>' + esc(T('cue.only')) + '</i>' : '') + '</div>';
  }
  function voteButtons(mine, on) {
    function one(o) {
      var k = kind(o), picked = mine === o;
      return '<button type="button" class="vote ' + k + (picked ? ' picked' : '') + '" id="vote' + (o === FC.FIB ? 'Fib' : 'Truth') + '"' + (on ? '' : ' disabled') +
        (picked ? ' aria-pressed="true"' : '') + '>' + ARROW[k] + '<b>' + esc(word(o)) + '</b>' + (picked ? '<small>\u2713 ' + esc(T('vote.mine')) + '</small>' : '') + '</button>';
    }
    return '<div class="votes">' + one(FC.TRUTH) + one(FC.FIB) + '</div>';
  }

  // ---------------------------------------------------------------- render ----
  function show(screen) {
    if (mem.screen === screen) return;
    mem.screen = screen;
    $('app').setAttribute('data-screen', screen);
    ['lobby', 'play', 'over'].forEach(function (s) { $(s).hidden = s !== screen; });
    $('menuBtn').hidden = screen !== 'play';
  }
  function setNow(s) { mem.now = s || ''; text($('now'), mem.now); }
  function render() {
    if (!party) return;
    view = party.view(); b = view.board; me = view.me;
    if (keeper) keeper.step();
    if (!party.ok) { show('lobby'); setNow(T('party.needsNewer')); $('startBtn').hidden = true; $('tableBox').hidden = true; $('seatBtn').hidden = true; return; }
    if (!b) { show('lobby'); renderLobby(); strip(); return; }
    // the menu never lies over a button that a clock is running on, or over the final score
    if (mem.sheet && ((tapNow() && tapNow() !== mem.mine) || (b.phase === 'over' && mem.sheet !== b.gid + 'over'))) UI.closeSheet();
    syncAsked();
    if (b.phase === 'lobby') { show('lobby'); renderLobby(); }
    else if (b.phase === 'over') { show('over'); renderOver(); }
    else { show('play'); renderPlay(); }
    renderWarn();
    if (paintSeat) paintSeat();
    strip();
  }
  function clockOn() { return !!(b && b.turn && b.phase !== 'lobby' && b.phase !== 'over' && view.clockMs > 0 && !(b.phase === 'seat' && b.turn.hot !== me)); }
  // THE STRIP: on a phone in a meeting the faces are above the game, so a whole game is played from here. While
  // someone thinks, answers and is voted on, the question is the main text; the line above it says what to do. At most
  // one button for the hot seat (Ready, Done, Next), the two votes for everyone else.
  function strip() {
    var t = b && b.turn, seated = !!(party.ok && b && sits()), who = $('barTitle').textContent, todo = mem.now, choice = null, c, hn, iAm, r, q, enough = seated && hereCount() >= FC.MIN;
    function one(label, fn) { choice = [{ label: label, onTap: fn }]; }
    if (t && keeper) {
      iAm = t.hot === me; hn = name(t.hot); c = keeper.card(); r = t.res; q = t.qi >= 0 && FC.Q[t.qi] ? FC.Q[t.qi].text : '';
      if (b.phase === 'seat') {
        who = iAm ? T('seat.you') : T('strip.hot', { name: hn });
        if (iAm && !t.ready) one(T('seat.ready'), ready);
      } else if (b.phase === 'reveal') {
        who = r && r.ok ? word(r.o) : iAm ? T('seat.you') : T('strip.hot', { name: hn });
        if (r && r.ok) {
          c = T(r.o === FC.FIB ? 'reveal.fib' : 'reveal.truth', { name: hn });
          todo = mem.now === c ? c : iAm ? mem.now : c + ' ' + mem.now;
          if (iAm && !t.end) one(T(t.q >= FC.PER_SEAT - 1 ? 'reveal.nextSeat' : 'reveal.next'), next);
        }
      } else {
        who = mem.now; todo = q;
        if (iAm && c != null && (b.phase === 'think' || b.phase === 'answer')) who = T('strip.card', { card: word(c) }) + ' ' + mem.now;
        if (iAm && b.phase === 'answer') one(T('answer.done'), done);
        if (b.phase === 'vote' && !keeper.cannotVote()) choice = [{ label: word(FC.TRUTH), onTap: function () { vote(FC.TRUTH); } }, { label: word(FC.FIB), onTap: function () { vote(FC.FIB); } }];
      }
    } else if (seated && b.phase === 'lobby') {
      // the first screen in the strip says what everyone needs before Start: to see each other
      todo = T('faces.how');
      if (enough) one(T('lobby.start'), start);
    } else if (seated && b.phase === 'over') {
      who = $('winner').querySelector('h2') ? $('winner').querySelector('h2').textContent : who;
      if (enough) one(T('over.again'), start);
    }
    // who sits at the table can do everything here; "Open full screen" is for sitting down, and for a table still waiting
    document.body.classList.toggle('strip-all', !!(seated && (t || enough)));
    document.body.classList.toggle('strip-question', !!(t && b.phase !== 'seat' && b.phase !== 'reveal'));
    document.body.classList.toggle('strip-card', !!(t && b.phase === 'reveal' && t.res && t.res.ok));
    UI.strip({ who: who, todo: todo, msLeft: clockOn() ? party.msLeft() : 0, msTotal: clockOn() ? view.clockMs : 0, choice: choice });
  }
  function renderWarn() {
    var w = keeper && keeper.warn, el = $('warn'), s = '';
    if (w && w.k === 'scores') s = T('warn.scores', { list: w.list.map(function (x) { return T('warn.item', { name: name(x.id), board: x.board, mine: x.mine }); }).join('; ') });
    else if (w && w.k === 'check') s = T('warn.check');
    else if (w && w.k === 'vote') s = T('warn.vote');
    else if (w) s = T('warn.' + w.k);
    el.hidden = !s; text(el, s);
    // in the strip one short line stays for as long as the warning does; the whole text is in full screen
    $('stripWarn').hidden = !s; text($('stripWarn'), s ? '\u26A0 ' + T('strip.warn') : ''); document.body.classList.toggle('strip-warn', !!s);
    if (keeper && keeper.warnN !== mem.warnN) { mem.warnN = keeper.warnN; if (s) { UI.toast(s, 'bad', 6000); play('bad'); } }
  }

  function hero() {
    // the one picture: a face in the spotlight, the secret card that could be either, and the voters
    return '<svg viewBox="0 0 360 150" role="img">' +
      '<path class="beam" d="M180 -6 L92 150 L268 150 Z"/>' +
      '<g class="face"><circle cx="180" cy="74" r="34"/><circle class="eye" cx="168" cy="68" r="4"/><circle class="eye" cx="192" cy="68" r="4"/><path class="mouth" d="M166 86q14 12 28 0"/></g>' +
      '<g transform="rotate(-9 62 78)"><rect class="c truth" x="18" y="46" width="88" height="62" rx="8"/><text x="62" y="76">' + esc(T('card.truth')) + '</text><path class="l truth" d="M38 92h40m-9-7 9 7-9 7"/></g>' +
      '<g transform="rotate(8 298 78)"><rect class="c fib" x="254" y="46" width="88" height="62" rx="8"/><text x="298" y="76">' + esc(T('card.fib')) + '</text><path class="l fib" d="M277 92c3-8 6-8 9 0s6 8 9 0 6-8 9 0 4 4 8 0m-7-7 8 7-8 7"/></g>' +
      '<g class="crowd"><circle cx="150" cy="134" r="9"/><circle cx="180" cy="138" r="9"/><circle cx="210" cy="134" r="9"/></g>' +
      '<text class="q" x="180" y="30">?</text>' +
      '</svg>';
  }
  function renderLobby() {
    var lang = Party.lang();
    if (mem.heroLang !== lang + T('card.fib')) { mem.heroLang = lang + T('card.fib'); $('hero').innerHTML = hero(); }
    $('barSub').textContent = '';
    ring.set(0, 0);
    UI.chips($('lobbyChips'), view.players.map(function (p) { return { id: p.id, name: p.name, me: p.me, here: p.here }; }));
    var n = hereCount(), laps = b ? b.cfg.laps : 1, eng = T('lobby.english');
    Array.prototype.forEach.call($('lapsSeg').querySelectorAll('button'), function (x) {
      var on = +x.getAttribute('data-laps') === laps; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); x.disabled = !view.seated || !b;
    });
    $('startBtn').hidden = false; $('tableBox').hidden = false;
    $('startBtn').disabled = !b || !view.seated || n < FC.MIN;
    $('english').hidden = !eng || eng === 'lobby.english'; text($('english'), eng === 'lobby.english' ? '' : eng);
    var line = party.sharerLine(); $('sharerLine').hidden = !line; text($('sharerLine'), line);
    if (!b) setNow(T('party.setting'));
    else if (!view.seated) setNow(T(view.players.length >= 12 ? 'party.watching' : 'party.youWatch'));
    else if (n < FC.MIN) setNow(T('party.needs', { n: FC.MIN - n }));
    else setNow(T('lobby.now'));
  }

  function scoreList() {
    var t = b.turn, st = FC.standing(b), here = {};
    view.players.forEach(function (p) { here[p.id] = p.here; });
    return st.map(function (r) {
      var hot = t && t.hot === r.id, voted = t && (b.phase === 'vote' || b.phase === 'open') && t.vc[r.id];
      return '<li class="' + (hot ? 'hot ' : '') + (r.id === me ? 'me ' : '') + (here[r.id] ? '' : 'away') + '" data-id="' + esc(r.id) + '">' +
        '<span class="nm">' + esc(name(r.id)) + '</span>' +
        (hot ? '<i class="tag">\u2605 ' + esc(T('score.hot')) + '</i>' : '') + (r.id === me ? '<i>' + esc(T('party.you')) + '</i>' : '') +
        (here[r.id] ? '' : '<i>' + esc(T('party.away')) + '</i>') + (voted ? '<i class="ok">\u2713</i>' : '') +
        '<b>' + r.pts + '</b></li>';
    }).join('');
  }
  function resultHtml(t) {
    var r = t.res, hot = name(t.hot), rows;
    if (!r.ok) return '<div class="void" data-why="' + esc(r.why) + '"><b>\u2715</b><p>' + esc(T('void.' + r.why, { name: hot })) + '</p></div>';
    rows = t.voters.map(function (id) {
      var v = t.vo[id], has = v && (v.v === 0 || v.v === 1), good = has && v.v === r.o;
      return '<li class="' + (has ? (good ? 'right' : 'wrong') : 'none') + (id === me ? ' me' : '') + '"><span class="nm">' + esc(name(id)) + '</span>' +
        (has ? '<span class="v ' + kind(v.v) + '">' + ARROW[kind(v.v)] + esc(word(v.v)) + '</span><b>' + (good ? '\u2713 +1' : '\u2715') + '</b>' : '<span class="v">' + esc(T('reveal.novote')) + '</span><b>\u2013</b>') + '</li>';
    }).join('');
    return cardHtml(r.o, 'flip') + '<p class="said">' + esc(T(r.o === FC.FIB ? 'reveal.fib' : 'reveal.truth', { name: hot })) + '</p>' +
      '<ul class="tally' + (t.voters.length > 4 ? ' two' : '') + '">' + rows + '</ul>' +
      '<p class="hotpts"><span class="nm">' + esc(hot) + '</span> ' + esc(T('reveal.fooled', { n: r.wrong.length })) + (r.wrong.length ? ' <b>+' + r.wrong.length + '</b>' : '') + '</p>';
  }
  function renderPlay() {
    var t = b.turn, hot = t.hot, iAm = hot === me, hn = name(hot), ph = b.phase, c = keeper.card(), mine = keeper.myVote(), voter = t.voters.indexOf(me) >= 0 && sits();
    var of = b.seatNo + FC.seatsLeft(b, view.players.filter(function (p) { return p.here; }).map(function (p) { return p.id; }));
    var z = '', cnt = '', now = '', q = t.qi >= 0 && ph !== 'seat' ? FC.Q[t.qi] : null, votedN = t.voters.filter(function (id) { return t.vc[id]; }).length;
    text($('barSub'), T('bar.seat', { n: b.seatNo, of: Math.max(of, b.seatNo) }));
    ring.set(clockOn() ? party.msLeft() : 0, clockOn() ? view.clockMs : 0);
    paint($('who'), '<span class="spot' + (iAm ? ' me' : '') + '">' + esc(initial(hot)) + '</span><span class="lbl"><b>' + esc(iAm ? T('seat.you') : hn) + '</b>' +
      '<span class="dots" role="img" aria-label="' + esc(T('bar.q', { n: t.q + 1, of: FC.PER_SEAT })) + '">' + [0, 1, 2].map(function (i) { return '<i class="' + (ph !== 'seat' && i < t.q ? 'done' : ph !== 'seat' && i === t.q ? 'cur' : '') + '"></i>'; }).join('') + '</span></span>');
    $('question').hidden = !q; if (q) text($('question'), q.text);
    $('stage').setAttribute('data-phase', ph); $('stage').setAttribute('data-role', iAm ? 'hot' : voter ? 'voter' : 'watch');

    if (ph === 'seat') {
      if (iAm) {
        z = '<p class="hint">' + esc(T('seat.stage')) + '</p>' + (t.ready ? '<p class="wait">' + esc(T('seat.dealing')) + '</p>' : '<button type="button" class="big" id="readyBtn">' + esc(T('seat.ready')) + '</button>');
        now = t.ready ? T('seat.dealing') : T('seat.youNow');
      } else {
        z = '<p class="kicker">' + esc(T('seat.next')) + '</p><p class="hint">' + esc(T('seat.explain', { name: hn })) + '</p>' + cardHtml(null, 'small');
        now = T('seat.other', { name: hn });
      }
    } else if (ph === 'think' || ph === 'answer') {
      if (iAm) {
        z = cardHtml(c, 'mine', true) + '<div class="acts">' + (ph === 'answer' ? '<button type="button" class="big" id="doneBtn">' + esc(T('answer.done')) + '</button>' : '') +
          (t.skipped ? '' : '<button type="button" class="ghost" id="skipBtn">' + esc(T('answer.skip')) + '</button>') + '</div>';
        now = ph === 'think' ? T('think.you') : T(c === FC.FIB ? 'answer.you.fib' : 'answer.you.truth');
      } else {
        z = cardHtml(null, 'small') + (voter ? voteButtons(null, false) + '<p class="hint">' + esc(T('vote.soon', { name: hn })) + '</p>' : '');
        now = ph === 'think' ? T('think.other', { name: hn }) : T('answer.other', { name: hn });
      }
    } else if (ph === 'vote' || ph === 'open') {
      cnt = T('vote.count', { n: votedN, of: t.voters.length });     // its own line: a vote that comes in must not redraw the vote buttons
      if (iAm) { z = cardHtml(c, 'mine small', true); now = ph === 'vote' ? T('vote.hot') : T('open.now'); }
      else if (voter) {
        z = voteButtons(mine, ph === 'vote' && mine == null);
        now = ph === 'open' ? T('open.now') : mine == null ? T('vote.now') : T('vote.locked', { card: word(mine) });
      } else { z = cardHtml(null, 'small'); now = ph === 'open' ? T('open.now') : T('answer.other', { name: hn }); }
    } else if (ph === 'reveal') {
      var r = t.res || { ok: false, why: 'left' };
      z = resultHtml(t) + (iAm && r.ok && !t.end ? '<div class="acts"><button type="button" class="big" id="nextBtn">' + esc(T(t.q >= FC.PER_SEAT - 1 ? 'reveal.nextSeat' : 'reveal.next')) + '</button></div>' : '');
      if (!r.ok) now = T('void.' + r.why, { name: hn });
      else if (iAm) now = T('reveal.hot', { n: r.wrong.length });
      else if (r.right.indexOf(me) >= 0) now = T('reveal.right');
      else if (r.wrong.indexOf(me) >= 0) now = T('reveal.wrong');
      else if (voter) now = T('reveal.none');
      else now = T(r.o === FC.FIB ? 'reveal.fib' : 'reveal.truth', { name: hn });
    }
    if (!sits()) now = T('party.youWatch');
    else if (!dealt() || (!iAm && !voter && ph !== 'seat' && ph !== 'reveal')) now = T('late.wait') + ' ' + T('faces.late');
    paint($('zone'), z);
    $('count').hidden = !cnt; text($('count'), cnt);
    paint($('scores'), scoreList());
    setNow(now);
    sounds(t, ph, iAm);
  }
  function sounds(t, ph, iAm) {
    var k = t.key + '.' + t.q + '.' + t.qi;
    if (ph === 'think') once('th' + k, function () { play(iAm ? 'start' : 'pop'); });
    if (ph === 'answer') once('an' + k, function () { play('start'); });
    if (ph === 'vote') once('vo' + k, function () { play(iAm ? 'tick' : 'close'); });
    if (ph === 'reveal') once('rv' + k, function () {
      var r = t.res;
      if (!r || !r.ok) { play('bad'); return; }
      play('reveal');
      var good = iAm ? r.wrong.length > 0 : r.right.indexOf(me) >= 0, bad = iAm ? false : r.wrong.indexOf(me) >= 0;
      if (good || bad) setTimeout(function () { play(good ? 'good' : 'bad'); }, 520);
    });
  }

  function renderOver() {
    var st = FC.standing(b), top = st.filter(function (r) { return r.rank === 1; }), aw = FC.awards(b);
    $('barSub').textContent = ''; ring.set(0, 0);
    paint($('winner'), '<span class="spot big">' + esc(top.length === 1 ? initial(top[0].id) : '=') + '</span><h2>' +
      esc(top.length === 1 ? T('over.winner', { name: name(top[0].id) }) : T('over.tie', { names: top.map(function (r) { return name(r.id); }).join(', ') })) + '</h2>');
    var note = b.note === 'few' ? T('over.few') : b.note === 'ended' ? T('over.ended') : '';
    $('overNote').hidden = !note; text($('overNote'), note);
    $('standings').classList.toggle('two', st.length > 5);
    paint($('standings'), st.map(function (r) {
      return '<li class="' + (r.rank === 1 ? 'top ' : '') + (r.id === me ? 'me' : '') + '"><span class="rk">' + r.rank + '</span><span class="nm">' + esc(name(r.id)) + '</span>' +
        (r.id === me ? '<i>' + esc(T('party.you')) + '</i>' : '') + '<b>' + (st.length > 5 ? r.pts : esc(T('over.pts', { n: r.pts }))) + '</b></li>';
    }).join(''));
    paint($('awards'), aw.map(function (a) {
      return '<div class="award ' + a.k + '"><small>' + esc(T('award.' + a.k)) + '</small><b>' + esc(a.ids.map(name).join(', ')) + '</b><span>' + esc(T('award.' + a.k + '.note', { n: a.n })) + '</span></div>';
    }).join(''));
    var n = hereCount();
    $('againBtn').disabled = !view.seated || n < FC.MIN; $('lobbyBtn').disabled = !view.seated;
    setNow(!view.seated ? T('party.youWatch') : n < FC.MIN ? T('party.needs', { n: FC.MIN - n }) : T('over.now'));
    once('over' + b.gid, function () {
      play('win');
      if (top.some(function (r) { return r.id === me; })) Party.confetti({ colors: ['#ffd166', '#ff7a4d', '#37d6c0', '#fff4dc'] });
    });
  }

  // ---------------------------------------------------------------- questions already asked tonight ----
  function syncAsked() {
    var ids = (b.used || []).map(function (i) { return FC.Q[i] && FC.Q[i].id; }).filter(Boolean), now = Date.now(), fresh = asked.at && now - asked.at < NIGHT, i, add = 0;
    // a new game: tell the table which questions this device has shown before tonight
    if (b.phase !== 'lobby' && b.phase !== 'over' && mem.usedGid !== b.gid && mem.savedN >= 0 && dealt()) {
      mem.usedGid = b.gid;
      var old = fresh ? asked.ids.map(function (id) { for (var j = 0; j < FC.Q.length; j++) if (FC.Q[j].id === id) return j; return -1; }).filter(function (j) { return j >= 0 && b.used.indexOf(j) < 0; }) : [];
      if (old.length) send({ t: 'used', ids: old });
    }
    if (mem.savedN < 0 || !saveDb) return;
    if (!fresh) { asked.ids = []; }
    for (i = 0; i < ids.length; i++) if (asked.ids.indexOf(ids[i]) < 0) { asked.ids.push(ids[i]); add++; }
    if (asked.ids.length >= FC.Q.length) asked.ids = ids.slice();
    if (add) { asked.at = now; saveDb.put(asked).catch(function () {}); }
  }

  // ---------------------------------------------------------------- what the person does ----
  function vote(o) {
    if (!keeper || !keeper.vote(o)) return;
    play('pop'); render();
  }
  function start() { play('start'); send({ t: 'start' }); }
  function ready() { var t = b && b.turn; if (t) { play('start'); send({ t: 'ready', key: t.key }); } }
  function done() { var t = b && b.turn; if (t) { play('tap'); send({ t: 'done', key: t.key, q: t.q }); } }
  function next() { var t = b && b.turn; if (t) { play('tap'); send({ t: 'next', key: t.key, q: t.q }); } }
  function onZone(e) {
    var bt = e.target.closest('button'), t = b && b.turn; if (!bt || !t || bt.disabled) return;
    if (bt.id === 'voteTruth') vote(FC.TRUTH);
    else if (bt.id === 'voteFib') vote(FC.FIB);
    else if (bt.id === 'readyBtn') ready();
    else if (bt.id === 'doneBtn') done();
    else if (bt.id === 'skipBtn') { play('tap'); send({ t: 'skip', key: t.key, q: t.q }); }
    else if (bt.id === 'nextBtn') next();
  }
  function sheet(title, body, actions) {
    UI.sheet({ title: title, body: body, actions: actions, onClose: function () { mem.sheet = null; } });
    mem.sheet = b ? b.gid + b.phase : 'none'; mem.mine = tapNow();      // after the sheet before this one has closed
  }
  // what waits for a tap of this player right now; '' when nothing does
  function tapNow() {
    var t = b && b.turn, hot = t && t.hot === me;
    if (!t) return '';
    if (hot) return b.phase === 'vote' || b.phase === 'open' ? '' : t.key + '.' + t.q + b.phase;
    return b.phase === 'vote' && keeper && !keeper.cannotVote() ? t.key + '.' + t.q + 'vote' : '';
  }
  function menu() {
    var box = UI.el('div', 'menu'), t = b && b.turn;
    box.appendChild(UI.el('p', '', view.scorekeeper === me ? T('menu.skMe') : T('menu.sk', { name: name(view.scorekeeper) })));
    if (t && dealt()) {
      var end = UI.el('button', 'pk-btn', T('menu.end')); end.type = 'button'; end.id = 'endBtn';
      end.onclick = askEnd;
      box.appendChild(end);
    }
    var seat = UI.el('button', 'pk-btn'); seat.id = 'menuSeat';
    UI.seatButton(seat, party, function () { UI.closeSheet(); });
    box.appendChild(seat);
    sheet(T('menu.label'), box);
  }
  // it ends the game for everyone, so one tap is not enough
  function askEnd() {
    var gid = b && b.gid;
    sheet(T('end.ask'), T('end.what'), [
      { id: 'endNo', label: T('end.no') },
      { id: 'endYes', label: T('end.yes'), primary: true, onTap: function () { if (b && b.turn && b.gid === gid) send({ t: 'end', gid: gid }); } }
    ]);
  }
  function loop() {
    if (!party || !view) return;
    var left = party.msLeft(), on = clockOn(), s = Math.ceil(left / 1000);
    if (keeper) keeper.step();
    ring.set(on ? left : 0, on ? view.clockMs : 0);
    if (on && b && (b.phase === 'answer' || b.phase === 'vote') && s <= 3 && s > 0 && mem.tick !== b.phase + s) { mem.tick = b.phase + s; play('tick'); }
    if (keeper && keeper.warnN !== mem.warnN) render(); else strip();
  }
  function wire() {
    ring = UI.ring($('ring'));
    UI.muteButton($('muteBtn'), function (m) { prefs.muted = m; if (saveDb) saveDb.put(prefs).catch(function () {}); });
    var seatA = UI.seatButton($('seatBtn'), party), seatB = UI.seatButton($('overSeat'), party);
    paintSeat = function () { seatA(); seatB(); };
    $('lapsSeg').addEventListener('click', function (e) { var x = e.target.closest('button'); if (x && !x.disabled) { play('tap'); send({ t: 'cfg', laps: +x.getAttribute('data-laps') }); } });
    $('startBtn').onclick = $('againBtn').onclick = start;
    $('lobbyBtn').onclick = function () { send({ t: 'lobby' }); };
    $('zone').addEventListener('click', onZone);
    $('menuBtn').onclick = menu;
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') UI.closeSheet(); });
    if (window.gifos && gifos.onBack) gifos.onBack(function () { UI.closeSheet(); });
    if (window.gifos && gifos.onLocaleChange) gifos.onLocaleChange(function () {
      Party.applyI18n(document); mem.heroLang = '';
      ['who', 'zone', 'scores', 'winner', 'standings', 'awards'].forEach(function (id) { $(id).__h = null; });
      render();
    });
  }
  function loadSaved() {
    try { saveDb = window.gifos ? gifos.db('save') : null; } catch (e) { saveDb = null; }
    if (!saveDb) { mem.savedN = 0; return; }
    saveDb.get('prefs').then(function (row) {
      if (row) { prefs = row; Party.sound.muted = !!row.muted; UI.muteButton($('muteBtn'), function (m) { prefs.muted = m; saveDb.put(prefs).catch(function () {}); }); }
    }).catch(function () {});
    saveDb.get('asked').then(function (row) {
      if (row && Array.isArray(row.ids)) asked = { id: 'asked', ids: row.ids.filter(function (x) { return typeof x === 'string'; }).slice(0, 400), at: +row.at || 0 };
      mem.savedN = asked.ids.length; render();
    }).catch(function () { mem.savedN = 0; });
  }

  var words = (window.gifos && gifos.i18n && gifos.i18n.load) ? gifos.i18n.load().catch(function () {}) : Promise.resolve();
  words.then(function () {
    Party.applyI18n(document);
    party = Party.start({ game: FC.game, main: 'table', onChange: function () { if (ring) render(); }, mine: function () { return keeper ? keeper.mine() : null; } });
    keeper = new FC.Keeper(party);
    wire();
    loadSaved();
    render();
    if (party.ok) setInterval(loop, 200);
  });
})();
