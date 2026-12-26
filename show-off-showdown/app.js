// Show-Off Showdown screens. The rules are in game.js, the sealed vote in secret.js, the table (who plays,
// who keeps score, signed rows) in party-kit. This file only draws what the board says and sends what the
// person does. Cameras and the Stage belong to the meeting: the game asks people to use them and cannot
// see whether they did.
//
// Shared rows: 'table' only (keys, intents and the board, all written by party-kit).
// Kept on the device (gifos.db 'save', private): the sound switch and the briefs already met.
(function () {
  'use strict';
  var G = window.SOS, Party = window.Party, UI = Party.ui, T = Party.t, esc = UI.esc;
  var $ = function (id) { return document.getElementById(id); };
  var GOLD = ['#ffc93c', '#ff4f7b', '#19c2b5', '#fff4d6'];
  var party = null, keeper = null, view = null, b = null, me = null, ring = null, paintSeat = null;
  var saveDb = null, prefs = { id: 'prefs', muted: false }, seen = { id: 'seen', h: '' }, seenReady = false;
  var mem = { screen: '', now: '', once: {}, tick: -1, seenAt: 0, seenTries: 0, warn: '', html: {} };

  function name(id) {
    var i, ps = (view && view.players) || [];
    if (!id) return T('party.someone');
    for (i = 0; i < ps.length; i++) if (ps[i].id === id && ps[i].name) return ps[i].name;
    return (b && b.names && b.names[id]) || T('party.someone');
  }
  function names(ids) { return ids.map(name).join(', '); }
  function calls(ids, n) { return ids.map(function (id) { return name(id) + (n[id] ? ' (' + n[id] + ')' : ''); }).join(', '); }
  function play(s) { Party.sound.play(s); }
  function once(key, fn) { if (mem.once[key]) return; mem.once[key] = 1; fn(); }
  function send(e) { if (party) party.send(e); }
  function setText(el, text) { text = text == null ? '' : String(text); if (el.textContent !== text) el.textContent = text; }
  function setHtml(el, html) { if (mem.html[el.id] !== html) { mem.html[el.id] = html; el.innerHTML = html; } }
  function hide(el, on) { if (el.hidden !== !!on) el.hidden = !!on; }
  function show(screen) {
    if (mem.screen === screen) return;
    mem.screen = screen;
    $('app').setAttribute('data-screen', screen);
    ['lobby', 'round', 'over'].forEach(function (id) { $(id).hidden = id !== screen; });
  }
  function setNow(text, cls) {
    var el = $('now');
    mem.now = text || '';
    setText(el, mem.now);
    if (el.className !== (cls || '')) el.className = cls || '';
  }
  function hereCount() { return ((view && view.players) || []).filter(function (p) { return p.here; }).length; }
  function dealtIn() { return !!(b && view.seated && b.players.indexOf(me) >= 0); }
  // the line for someone who is not in this round: a watcher, or a late joiner
  function outsider() { return !view.seated ? T('party.youWatch') : T('party.nextRound'); }
  function briefText(i) { var br = G.briefs()[i]; return br ? br.text : ''; }

  // ---------------------------------------------------------------- screens ----
  function render() {
    if (!party) return;
    if (!party.ok) { show('lobby'); setNow(T('party.needsNewer')); hide($('startBtn'), true); return; }
    view = party.view(); b = view.board; me = view.me;
    keeper.step();
    view.seated = keeper.sits(view);      // a seat the room lost for a few seconds does not take the buttons away
    paintSeat();
    if (!b) { show('lobby'); renderLobby(); strip(); return; }
    remember();
    if (b.phase === 'lobby') { show('lobby'); renderLobby(); }
    else if (b.phase === 'over') { show('over'); renderOver(); }
    else { show('round'); renderRound(); }
    UI.top(b.phase + (b.turn ? b.turn.key + b.turn.n : ''), [document.querySelector('main')]);
    hide($('smallLine'), !(phoneFull() && b.turn && ['show', 'call', 'lineup', 'plead', 'vote'].indexOf(b.phase) >= 0));
    renderScores();
    renderWarn();
    strip();
  }
  // Opened full on a phone, the game covers the pictures it is about.
  function phoneFull() { return document.documentElement.hasAttribute('data-compact') && !UI.isStrip() && Math.min(window.innerWidth, window.innerHeight) < 500; }
  function renderLobby() {
    var n = hereCount(), can = !!b && view.seated && n >= G.MIN, line;
    setText($('barSub'), '');
    UI.chips($('lobbyChips'), ((view && view.players) || []).map(function (p) { return { id: p.id, name: p.name, me: p.me, here: p.here }; }));
    $('startBtn').disabled = !can;
    hide($('englishLine'), Party.lang() === 'en');
    line = party.sharerLine();
    setText($('sharerLine'), line); hide($('sharerLine'), !line);
    if (!b) setNow(T('party.setting'));
    else if (!view.seated) setNow(T('party.youWatch'));
    else if (n <= 1) setNow(T('now.alone'));
    else if (n < G.MIN) setNow(T('party.needs', { n: G.MIN - n }));
    else setNow(T('now.start'));
  }
  function plate(el, id, tag, on) {
    setText(el.querySelector('.who'), name(id) + (id === me ? ' (' + T('party.you') + ')' : ''));
    setText(el.querySelector('.tag'), tag);
    el.classList.toggle('on', !!on);
  }
  function renderRound() {
    var t = b.turn, ph = b.phase, dealt = dealtIn(), up = ph === 'lineup' || ph === 'plead', mine, late, d, sp, speaker, other, voters, e, n;
    setText($('barSub'), T('bar.round', { n: b.round, of: G.ROUNDS }));
    setText($('brief'), briefText(t.brief));
    setText($('cardTop'), T('fetch.brief'));
    hide($('armLine'), ph !== 'fetch');
    $('card').classList.toggle('small', ph !== 'fetch');
    hide($('fetchBox'), ph !== 'fetch'); hide($('showBox'), ph !== 'show');
    hide($('callBox'), ph !== 'call'); hide($('camLine'), dealt || !view.seated);
    hide($('duelBox'), !up && ph !== 'vote' && ph !== 'open'); hide($('resultBox'), ph !== 'result');
    late = keeper.missed();
    mine = late === 'got' ? null : keeper.answer();
    if (late) once('late' + late + t.key, function () { UI.toast(T('now.late')); });

    if (ph === 'fetch') {
      once('f' + t.key, function () { play('start'); });
      hide($('gotBtn'), !dealt || !!mine); hide($('tellBtn').parentNode, !dealt || !!mine);
      hide($('mineBadge'), !mine);
      if (mine) setText($('mineBadge'), '\u2713 ' + T(mine === 'thing' ? 'fetch.badgeThing' : mine === 'tell' ? 'fetch.badgeTell' : 'fetch.badgeNone'));
      setText($('readyLine'), T('fetch.count', { n: t.got.length, of: b.players.length }));
      if (!dealt) setNow(outsider(), 'quiet');
      else if (!mine) setNow(T('now.fetch'));
      else setNow(T(mine === 'thing' ? 'now.fetched' : mine === 'tell' ? 'now.fetchedTell' : 'now.fetchedNone'));
    } else if (ph === 'show') {
      paintCount();
      if (!dealt) setNow(outsider(), 'quiet');
      else setNow(T(mine === 'thing' ? 'now.fetched' : mine === 'tell' ? 'now.holdTell' : 'now.holdNone'));
    } else if (ph === 'call') {
      renderCall(t, mine, dealt);
    } else if (up || ph === 'vote' || ph === 'open') {
      d = t.duel; sp = ph === 'lineup' ? -1 : t.sp; speaker = d[sp]; other = d[1 - sp];
      n = G.called({ c: t.calls, f: t.got.filter(function (g) { return g.how !== 'none'; }).map(function (g) { return g.id; }) });
      [$('plateA'), $('plateB')].forEach(function (el, i) {
        plate(el, d[i], ph !== 'plead' ? '' : T(sp === i ? 'plead.onair' : t.said[i] ? 'plead.said' : 'plead.next'), ph === 'plead' ? sp === i : ph === 'lineup');
        setText(el.querySelector('.by'), t.sub && t.sub.id === d[i] ? T('plate.sub', { name: name(t.sub.of) }) : t.why[i] === 'turn' ? T('plate.turn') + (n[d[i]] ? ' \u00b7 ' + T('plate.room', { n: n[d[i]] }) : '') : n[d[i]] ? T('plate.room', { n: n[d[i]] }) : '');
      });
      other = others(t, d, n);
      hide($('alsoUp'), !up || !other); setText($('alsoUp'), other);
      other = d[1 - sp];
      if (t.sub) once('sub' + t.key + t.sub.id, function () { UI.toast(T('toast.sub', { name: name(t.sub.id), other: name(t.sub.of) })); play('pop'); });
      hide($('doneBtn'), !(ph === 'plead' && speaker === me && view.seated));
      hide($('stageLine'), !(up && (d[0] === me || d[1] === me)));
      hide($('voteBox'), !(ph === 'vote' && !keeper.cannotVote()));
      hide($('versus'), ph === 'vote' && !keeper.cannotVote());
      setText($('voteA').querySelector('b'), name(d[0])); setText($('voteB').querySelector('b'), name(d[1]));
      $('voteA').setAttribute('aria-label', T('vote.for', { name: name(d[0]) })); $('voteB').setAttribute('aria-label', T('vote.for', { name: name(d[1]) }));
      hide($('sealed'), keeper.choice() === null || up || late === 'vote');
      if (keeper.choice() !== null) setText($('sealed'), '\u2713 ' + T('vote.sealed', { name: name(d[keeper.choice()]) }));
      voters = b.players.filter(function (id) { return id !== d[0] && id !== d[1]; });
      hide($('voteLine'), up);
      setText($('voteLine'), T('vote.in', { n: Object.keys(t.commits).length, of: voters.length }));
      if (ph === 'lineup') {
        once('l' + t.key, function () { play('reveal'); });
        if (d[0] === me || d[1] === me) setNow(T('now.upMe'), 'loud');
        else if (!dealt) setNow(outsider(), 'quiet');
        else if (late === 'call') setNow(T('now.late'));
        else setNow(T('now.up', { a: name(d[0]), b: name(d[1]) }));
      } else if (ph === 'plead') {
        once('p' + t.key + t.n, function () { play('pop'); });
        if (speaker === me) setNow(T('now.pleadMe'), 'loud');
        else if (other === me) setNow(T(t.said[1 - sp] ? 'now.pleadWait' : 'now.pleadNext', { name: name(speaker) }));
        else if (!dealt) setNow(outsider(), 'quiet');
        else setNow(T('now.pleadListen', { name: name(speaker) }));
      } else if (ph === 'vote') {
        once('v' + t.key, function () { play('pop'); if (!keeper.cannotVote()) UI.closeSheet(); });
        if (!keeper.cannotVote()) setNow(T(voters.length === 1 ? 'now.judge' : 'now.vote'), 'loud');
        else if (d[0] === me || d[1] === me) setNow(T('now.voteDuel'));
        else if (!dealt) setNow(outsider(), 'quiet');
        else setNow(T('now.voted'));
      } else setNow(T(late === 'vote' ? 'now.late' : 'now.open'));
    } else if (ph === 'result') {
      e = b.log[b.log.length - 1];
      renderResult(t, e);
    }
  }
  // the others who have a thing, with how often each was called: a good thing is named even without a showdown
  function others(t, duel, n) {
    var ids = t.got.filter(function (g) { return g.how !== 'none' && duel.indexOf(g.id) < 0; }).map(function (g) { return g.id; }), c = ids.filter(function (id) { return n[id]; });
    c.sort(function (x, y) { return n[y] - n[x]; });
    return c.length ? T('call.also', { names: calls(c, n) }) : ids.length ? T('call.others', { names: names(ids) }) : '';
  }
  // hold it up, and one tap: whom do you want to hear from?
  function renderCall(t, mine, dealt) {
    var ids = keeper.canCall(), callee = keeper.callee(), has = mine === 'thing', all = keeper.others(), can;
    once('c' + t.key, function () { play('reveal'); if (ids.length) UI.closeSheet(); });
    setHtml($('callGrid'), ids.map(function (id) {
      var tell = t.got.some(function (g) { return g.id === id && g.how === 'tell'; });
      return '<button type="button" class="call" data-call="' + esc(id) + '" aria-label="' + esc(T('call.for', { name: name(id) })) + '"><b>' + esc(name(id)) + '</b>' + (tell ? '<small>' + esc(T('call.tell')) + '</small>' : '') + '</button>';
    }).join(''));
    hide($('callGrid'), !ids.length);
    $('callGrid').classList.toggle('many', ids.length > 6);
    hide($('callHold'), !!ids.length || !has);
    hide($('callMine'), !callee);
    if (callee) setText($('callMine'), '\u2713 ' + T('call.mine', { name: name(callee) }));
    can = b.players.filter(function (id) { return (view.players || []).some(function (p) { return p.id === id; }); });
    setText($('callLine'), t.pick ? T('call.in', { n: Object.keys(t.calls).length, of: can.length }) : T('call.two', { names: names(all.concat(mine && mine !== 'none' ? [me] : [])) }));
    if (!dealt) setNow(outsider(), 'quiet');
    else if (ids.length) setNow(T(has ? 'now.call' : 'now.callNone'), 'loud');
    else if (has) setNow(T('now.hold'));
    else setNow(T(callee ? 'now.called' : 'now.holdNone'));
  }
  function paintCount() {
    var txt = String(Math.min(3, Math.max(1, Math.ceil(party.msLeft() / 1000))));
    if ($('count').textContent !== txt) { setText($('count'), txt); play('tick'); }
    setText($('countSub'), T('now.count'));
  }
  function renderResult(t, e) {
    var w = G.winner(e), n, cn = G.called(e), also, btn = T(b.round >= G.ROUNDS ? 'result.final' : 'result.next'), pts = G.points(e), ids, odd = [], silent, sides = [[], []], id, mineP;
    if (e.k === 'duel') {
      n = G.count(e);
      setText($('headline'), w === null ? T('result.novote') : w === -1 ? T('result.tie') : T('result.win', { name: name(e.d[w]) }));
      $('headline').classList.toggle('long', $('headline').textContent.length > 18);
      setText($('headNote'), w === null ? T('result.novoteNote') : '');
      for (id in e.v) sides[e.v[id]].push(id);
      [0, 1].forEach(function (i) {
        var bar = $('bars').children[i];
        setText(bar.querySelector('.n'), (i === 0 ? '\u25C6 ' : '\u25CF ') + name(e.d[i]) + ' \u00b7 ' + T('result.votes', { n: n[i] }));
        setText(bar.querySelector('.names'), names(sides[i]));
        bar.classList.toggle('won', w === i);
        bar.style.flexGrow = String(1 + n[i]);
      });
    } else if (e.k === 'walk') {
      setText($('headline'), T('result.walk', { name: name(e.w) })); setText($('headNote'), T('result.walkNote'));
    } else { setText($('headline'), T('result.none')); setText($('headNote'), T('result.noneNote')); }
    hide($('bars'), e.k !== 'duel');
    ids = Object.keys(pts).sort(function (x, y) { return (pts[y] - pts[x]) || (b.players.indexOf(x) - b.players.indexOf(y)); });
    setHtml($('gains'), ids.map(function (i) { return '<li' + (i === me ? ' class="me"' : '') + '><b>+' + pts[i] + '</b> ' + esc(name(i)) + (cn[i] ? ' <small>' + esc(T('call.n', { n: cn[i] })) + '</small>' : '') + '</li>'; }).join(''));
    also = e.k === 'duel' ? others(t, e.d, cn) : '';
    setText($('alsoLine'), also); hide($('alsoLine'), !also);
    if (t.bad && t.bad.length) odd.push(T('result.bad', { names: names(t.bad) }));
    silent = Object.keys(t.commits).filter(function (i) { return !t.open[i] && t.bad.indexOf(i) < 0; });
    if (e.k === 'duel' && silent.length) odd.push(T('result.silent', { names: names(silent) }));
    if (t.protest && t.protest.length) odd.push(T('result.protest', { names: names(t.protest) }));
    setText($('oddLine'), odd.join(' ')); hide($('oddLine'), !odd.length);
    setText($('nextBtn'), btn);
    hide($('nextBtn'), !view.seated);
    mineP = pts[me] | 0;
    once('r' + t.key, function () {
      play(won(e) === me ? 'win' : mineP ? 'good' : 'reveal');
      if (won(e) === me) Party.confetti({ colors: GOLD, count: 50 });
    });
    if (!view.seated) setNow(T('party.youWatch'), 'quiet');
    else setNow((mineP ? T('result.pts', { n: mineP }) + ' ' : '') + T('now.result', { btn: btn }));
  }
  // the winner of a showdown, or null
  function won(e) { var w = G.winner(e); return w === 0 || w === 1 ? e.d[w] : null; }
  // The final ranking: those who were there at the end, then those who had left before it.
  function ranking() {
    var order = (view.players || []).map(function (p) { return p.id; }), sc = {}, gone = b.left || [], here, top, line;
    Object.keys(b.scores).concat(b.players).forEach(function (id) { if (order.indexOf(id) < 0) order.push(id); });
    order = order.filter(function (id) { return b.scores[id] != null || b.players.indexOf(id) >= 0; });
    order.forEach(function (id) { sc[id] = b.scores[id] | 0; });
    here = Party.scores.rank(sc, order.filter(function (id) { return gone.indexOf(id) < 0; }));
    top = here.filter(function (r) { return r.rank === 1; });
    if (b.note === 'few') line = T('over.stopped');
    else if (!top.length || !b.log.length) line = T('over.title');
    else if (top.length > 3) line = T('over.tieMany', { n: top.length });
    else if (top.length > 1) line = T('over.tieNames', { names: names(top.map(function (r) { return r.id; })) });
    else line = top[0].id === me ? T('over.youWin') : T('over.wins', { name: name(top[0].id) });
    return { order: order, here: here, gone: Party.scores.rank(sc, order.filter(function (id) { return gone.indexOf(id) >= 0; })), line: line };
  }
  function renderOver() {
    var rk = ranking(), order = rk.order, aw, n = hereCount();
    function row(r, left) {
      return '<li class="' + (r.id === me ? 'me' : '') + (left ? ' left' : '') + '"><i>' + (left ? '\u2013' : r.rank) + '</i><span>' + esc(name(r.id)) + (left ? ' <small>' + esc(T('over.left')) + '</small>' : '') + '</span><b>' + esc(order.length > 5 ? String(r.pts) : T('over.pts', { n: r.pts })) + '</b></li>';
    }
    setText($('barSub'), T('over.title'));
    setText($('winner'), rk.line); $('winner').classList.toggle('long', rk.line.length > 18);
    hide($('overNote'), b.note !== 'few'); setText($('overNote'), b.note === 'few' ? T('over.few') : '');
    setHtml($('standings'), rk.here.map(function (r) { return row(r); }).concat(rk.gone.map(function (r) { return row(r, true); })).join(''));
    $('standings').classList.toggle('two', order.length > 5);
    aw = G.awards(b.log, order);
    setHtml($('awards'), aw.map(function (a) {
      return '<div class="award ' + a.k + '"><i aria-hidden="true">' + ({ tongue: '\u2605', wanted: '\u2691', chair: '\u265C', legs: '\u279C', crowd: '\u2665' }[a.k] || '\u2605') + '</i><div><b>' +
        esc(T('award.' + a.k)) + '</b><span>' + esc(name(a.id)) + ' \u00b7 ' + esc(T('award.' + a.k + '.note', { n: a.n })) + '</span></div></div>';
    }).join(''));
    $('againBtn').disabled = !(view.seated && n >= G.MIN);
    hide($('againBtn'), !view.seated);
    once('o' + b.gid + '.' + b.round, function () { if (b.log.length) { play('win'); Party.confetti({ colors: GOLD }); } });
    if (!view.seated) setNow(T('party.youWatch'), 'quiet');
    else if (n < G.MIN) setNow(T('party.needs', { n: G.MIN - n }));
    else setNow(T('now.over'));
  }
  // the score strip under a round: everyone at the table, with a tick for who is ready
  function renderScores() {
    var t = b && b.turn, on = !!(b && b.phase !== 'lobby' && b.phase !== 'over');
    hide($('scores'), !on);
    if (!on) return;
    UI.chips($('scores'), (view.players || []).map(function (p) {
      var got = t && t.got.filter(function (g) { return g.id === p.id; })[0], mark = '', side = '';
      if (b.phase === 'fetch' || b.phase === 'show') mark = got && got.how !== 'none' ? 'good' : '';
      else if (b.phase === 'call') mark = t.calls[p.id] ? 'good' : '';
      else if (b.phase === 'vote') mark = t.commits[p.id] ? 'good' : '';
      if (t && t.duel) side = t.duel[0] === p.id ? '\u25C6 ' : t.duel[1] === p.id ? '\u25CF ' : '';   // the same two shapes as on their plates
      return { id: p.id, name: side + p.name, me: p.me, here: p.here, pts: b.scores[p.id] | 0, mark: mark };
    }));
  }
  function renderWarn() {
    var w = keeper.warn, el = $('warn');
    hide(el, !w);
    if (!w) { mem.warn = ''; return; }
    setText(el, '\u26A0 ' + T(w === 'mine' ? 'warn.mine' : w === 'history' ? 'warn.history' : w === 'votes' ? 'warn.votes' : w === 'swap' ? 'warn.swap' : w === 'jump' ? 'warn.jump' : w === 'rules' ? 'warn.rules' : 'warn.scores'));
    if (mem.warn !== w) { mem.warn = w; play('bad'); }
  }
  // In a strip (a phone in a meeting before Full screen) the kit shows this instead of the game.
  function strip() {
    var t = b && b.turn, ph = b && b.phase, on = !!(b && view.clockMs > 0), choice = null, pickers = null, title = T('title'), todo = mem.now, e, n, rk, r;
    var round = b ? T('bar.round', { n: b.round, of: G.ROUNDS }) : '';
    if (t) title = round + ' \u00b7 ' + briefText(t.brief);
    if (t && ph === 'fetch' && dealtIn() && !keeper.answer()) {
      // the brief is what this person must know, so it gets the lines of the strip
      title = T('lobby.step1') + ' \u00b7 ' + round; todo = briefText(t.brief);
      choice = [{ label: T('fetch.got'), onTap: function () { answer('thing'); } }, { label: T('fetch.tellShort'), onTap: function () { answer('tell'); } }];
    } else if (t && ph === 'call' && keeper.canCall().length) {
      r = keeper.canCall();
      if (r.length <= 2) { title = T('strip.call'); todo = briefText(t.brief); choice = r.map(function (id) { return { label: name(id), onTap: function () { call(id); } }; }); }
      else pickers = r;
    } else if (t && ph === 'plead' && t.duel[t.sp] === me && view.seated) {
      choice = [{ label: T('plead.done'), onTap: done }];
    } else if (t && ph === 'vote' && !keeper.cannotVote()) {
      title = T('strip.vote'); todo = briefText(t.brief);
      choice = [{ label: '\u25C6 ' + name(t.duel[0]), onTap: function () { vote(0); } }, { label: '\u25CF ' + name(t.duel[1]), onTap: function () { vote(1); } }];
    } else if (t && ph === 'result') {
      e = b.log[b.log.length - 1]; n = e.k === 'duel' ? G.count(e) : null;
      title = $('headline').textContent + (n && (n[0] || n[1]) ? ' ' + Math.max(n[0], n[1]) + ':' + Math.min(n[0], n[1]) : '');
      r = G.points(e)[me] | 0; todo = r ? T('result.pts', { n: r }) : round;
      if (view.seated) choice = [{ label: T(b.round >= G.ROUNDS ? 'result.final' : 'result.next'), onTap: next }];
    } else if (ph === 'over') {
      rk = ranking(); title = rk.line;
      r = rk.here.filter(function (x) { return x.id === me; })[0];
      todo = (rk.here[0] && b.note !== 'few' ? T('strip.top', { pts: T('over.pts', { n: rk.here[0].pts }) }) + ' ' : '') + (r ? T('strip.mine', { pts: T('over.pts', { n: r.pts }) }) : '');
      if (view.seated && hereCount() >= G.MIN) choice = [{ label: T('over.again'), onTap: start }];
    } else if (ph === 'lobby' && view.seated && hereCount() >= G.MIN) choice = [{ label: T('lobby.start'), onTap: start }];
    document.documentElement.classList.toggle('strip-choice', !!choice);
    UI.strip({ who: title, todo: todo, msLeft: on ? party.msLeft() : 0, msTotal: on ? view.clockMs : 0, choice: choice, open: false });
    // more than two to choose from: the strip is all names, so nobody has to leave the faces
    pickers = UI.isStrip() ? pickers : null;
    document.body.classList.toggle('sos-calls', !!pickers);
    if (pickers) {
      setText($('scAsk'), T('strip.call')); setText($('scSec'), on ? String(Math.ceil(party.msLeft() / 1000)) : '');
      $('scGrid').style.setProperty('--n', pickers.length <= 4 ? pickers.length : Math.ceil(pickers.length / 2));
      setHtml($('scGrid'), pickers.map(function (id) { return '<button type="button" data-call="' + esc(id) + '"><span>' + esc(name(id)) + '</span></button>'; }).join(''));
    }
  }

  // ---------------------------------------------------------------- what the person does ----
  function answer(how) { if (keeper.got(how)) { play(how === 'none' ? 'tap' : 'good'); render(); } }
  function call(id) { if (keeper.call(id)) { play('good'); render(); } }
  function start() { play('start'); send({ t: 'start' }); }
  function done() { var t = b && b.turn; if (t && b.phase === 'plead') { play('tap'); send({ t: 'done', key: t.key, n: t.n }); } }
  function next() { var t = b && b.turn; if (t && b.phase === 'result') { play('tap'); send({ t: 'next', key: t.key }); } }
  function vote(choice) { if (keeper.vote(choice)) { play('good'); render(); } }
  function menu() {
    var box = UI.el('div', 'menu');
    if (view && view.scorekeeper) box.appendChild(UI.el('p', '', T('menu.sk', { name: view.scorekeeper === me ? T('menu.you') : name(view.scorekeeper) })));
    box.appendChild(UI.el('p', '', T('menu.cam')));
    var seat = UI.el('button', 'pk-btn'); seat.id = 'menuSeat';
    UI.seatButton(seat, party, function () { UI.closeSheet(); });
    box.appendChild(seat);
    UI.sheet({ title: T('menu.label'), body: box });
  }

  // ---------------------------------------------------------------- briefs already met ----
  // Every brief this device has shown is remembered, and told to the table before a game, so no brief
  // comes twice in one night even when the table is set up again.
  function remember() {
    var n = G.briefs().length, t = b.turn, now = Date.now();
    if (!seenReady) return;
    if (t && !G.bitHas(seen.h, t.brief)) {
      if (G.bitCount(seen.h, n) >= n - G.FREE) seen.h = '';
      seen.h = G.bitSet(seen.h, t.brief, n);
      if (saveDb) saveDb.put(seen).catch(function () {});
    }
    if ((b.phase === 'lobby' || b.phase === 'over') && view.seated && seen.h && mem.seenTries < 3 && now - mem.seenAt > 5000 && G.bitOr(b.used, seen.h, n) !== G.bitOr(b.used, '', n)) {
      mem.seenAt = now; mem.seenTries += 1;
      send({ t: 'seen', h: seen.h });
    }
  }

  // a few times a second: the clock, the countdown, the last seconds
  function loop() {
    if (!party || !party.ok || !view) return;
    var on = !!(b && view.clockMs > 0), left = on ? party.msLeft() : 0, s;
    ring.set(left, on ? view.clockMs : 0);
    keeper.step();
    if (b && b.phase === 'show' && mem.screen === 'round') paintCount();
    if (on && b.phase === 'fetch' && left <= 5200 && left > 0) { s = Math.ceil(left / 1000); if (s !== mem.tick) { mem.tick = s; play('tick'); } }
    if (keeper.warn !== mem.warn) renderWarn();
    if (view.seated !== keeper.sits(party.view())) render();
    strip();
  }
  function wire() {
    ring = UI.ring($('ring'));
    UI.muteButton($('muteBtn'), saveMute);
    var seatA = UI.seatButton($('seatBtn'), party), seatB = UI.seatButton($('overSeat'), party);
    paintSeat = function () { seatA(); seatB(); };
    $('startBtn').onclick = $('againBtn').onclick = start;
    $('gotBtn').onclick = function () { answer('thing'); };
    $('tellBtn').onclick = function () { answer('tell'); };
    $('noneBtn').onclick = function () { answer('none'); };
    $('doneBtn').onclick = done;
    $('voteA').onclick = function () { vote(0); };
    $('voteB').onclick = function () { vote(1); };
    $('nextBtn').onclick = next;
    $('scGrid').onclick = $('callGrid').onclick = function (e) { var c = e.target.closest ? e.target.closest('[data-call]') : null; if (c) call(c.getAttribute('data-call')); };
    $('menuBtn').onclick = menu;
    window.addEventListener('resize', render);
    window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && UI.closeSheet()) { e.preventDefault(); $('menuBtn').focus(); } });
    if (window.gifos && gifos.onBack) gifos.onBack(function () { UI.closeSheet(); });
    if (window.gifos && gifos.onLocaleChange) gifos.onLocaleChange(function () { Party.applyI18n(document); mem.html = {}; render(); });
  }
  function saveMute(m) { prefs.muted = m; if (saveDb) saveDb.put(prefs).catch(function () {}); }
  function loadSaved() {
    try { saveDb = window.gifos ? gifos.db('save') : null; } catch (e) { saveDb = null; }
    if (!saveDb) { seenReady = true; return; }
    saveDb.get('prefs').then(function (row) { if (row) { prefs = row; Party.sound.muted = !!row.muted; UI.muteButton($('muteBtn'), saveMute); } }).catch(function () {});
    saveDb.get('seen').then(function (row) { if (row && typeof row.h === 'string') seen = row; seenReady = true; render(); }).catch(function () { seenReady = true; });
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
