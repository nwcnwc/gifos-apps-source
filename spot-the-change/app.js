// Spot the Change screens. The rules are in game.js, the secret-keeping in secret.js, the table (who plays,
// who keeps score, signed rows) in party-kit. This file only draws what the board says and sends what the
// person does. Invite is the system's button: nothing here draws one.
//
// Shared rows this app writes (each person writes only their own):
//   table  key / intents / the board (party-kit)
//   taps   'g:<id>' a guesser's taps, boxed for the Changer
// Kept in the file (gifos.db 'save', private): the sound switch and the ideas this device showed tonight.
(function () {
  'use strict';
  var SC = window.SpotChange, Party = window.Party, UI = Party.ui, T = Party.t, esc = UI.esc;
  var $ = function (id) { return document.getElementById(id); };
  var NIGHT_MS = 12 * 3600 * 1000;
  var party = null, keeper = null, view = null, b = null, me = null, ring = null, paintSeat = null;
  var saveDb = null, prefs = { id: 'prefs', muted: false }, seen = { id: 'seen', at: 0, ids: [] };
  var mem = { screen: '', key: '', phase: '', nowText: '', sound: {}, usedN: -1, seenSent: false, said: '', saidV: '', picSig: '', dots: null, warned: '', overGid: -1, lines: {} };

  function name(id) {
    if (!id) return T('party.someone');
    var i, ps = (view && view.players) || [];
    for (i = 0; i < ps.length; i++) if (ps[i].id === id && ps[i].name) return ps[i].name;
    return (b && b.names && b.names[id]) || T('party.someone');
  }
  function zoneName(z) { var x = SC.zone(z); return x ? T('zone.' + x.k) : ''; }
  function zoneNames(list) { return list.map(zoneName).join(' + '); }
  function play(s) { Party.sound.play(s); }
  function once(key, fn) { if (mem.sound[key]) return; mem.sound[key] = 1; fn(); }
  function send(e) { if (party) party.send(e); }
  function clockNow() { return (window.performance && performance.now) ? performance.now() : 0; }
  function hereIds() { return ((view && view.players) || []).filter(function (p) { return p.here; }).map(function (p) { return p.id; }); }

  // ---------------------------------------------------------------- pictures, drawn here ----
  // One person in a video tile, in cut-paper shapes. o.hat adds the two things that changed: a hat, and a mug in the hand.
  function personSvg(o) {
    o = o || {};
    return '<svg viewBox="0 0 200 200" class="scene" aria-hidden="true" focusable="false">' +
      '<rect width="200" height="200" rx="14" fill="#2c2570"/>' +
      '<rect x="0" y="150" width="200" height="50" fill="#221b5c"/>' +
      '<g class="s-shot"><rect x="14" y="24" width="42" height="32" rx="3" fill="#fff6e0"/><path d="M18 52l10-14 8 9 6-6 10 11z" fill="#58e0b4"/><circle cx="46" cy="33" r="4" fill="#ffb81f"/>' +
      '<path d="M26 150h22l-3 26H29z" fill="#ff6b5e"/><path d="M37 150c-2-22-16-28-20-40 12 2 20 12 20 24 0-18 6-30 18-36-2 16-8 22-12 52z" fill="#58e0b4"/></g>' +
      '<g class="s-top"><path d="M84 148c0-34 14-54 40-54s40 20 40 54z" fill="#58e0b4"/><path d="M112 94l12 16 12-16z" fill="#fff6e0"/></g>' +
      '<g class="s-hands"><path d="M82 146c-6 16 0 30 14 34l34-8-4-14-26 2-2-16z" fill="#3fc79b"/><path d="M166 146c6 16 0 30-14 34l-34-8 4-14 26 2 2-16z" fill="#3fc79b"/><circle cx="130" cy="165" r="9" fill="#ffd9a8"/><circle cx="118" cy="165" r="9" fill="#ffd9a8"/></g>' +
      '<g class="s-face"><rect x="116" y="82" width="16" height="16" fill="#ffd9a8"/><circle cx="124" cy="64" r="24" fill="#ffd9a8"/><circle cx="115" cy="62" r="2.6" fill="#17123a"/><circle cx="133" cy="62" r="2.6" fill="#17123a"/><path d="M115 73c5 5 13 5 18 0" fill="none" stroke="#17123a" stroke-width="2.6" stroke-linecap="round"/></g>' +
      '<g class="s-hair"><path d="M99 62c-3-22 9-34 25-34s28 12 25 34c-5-12-13-17-25-17s-20 5-25 17z" fill="#17123a"/></g>' +
      (o.hat ? '<g class="s-hat"><path d="M96 46c2-20 14-28 28-28s26 8 28 28z" fill="#ffb81f"/><rect x="88" y="42" width="72" height="9" rx="4.5" fill="#ff6b5e"/></g>' +
        '<g class="s-mug"><path d="M150 138h26v32a5 5 0 0 1-5 5h-16a5 5 0 0 1-5-5z" fill="#ffb81f"/><path d="M150 146c-13-1-13 20 0 19" fill="none" stroke="#ffb81f" stroke-width="5"/><rect x="150" y="146" width="26" height="6" fill="#ff6b5e"/></g>' : '') +
      '</svg>';
  }
  function heroSvg() {
    return '<div class="tile">' + personSvg() + '</div>' +
      '<div class="mid"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M6 24c8 9 28 9 36 0" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path d="M12 31l-3 5M24 34v6M36 31l3 5" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg></div>' +
      '<div class="tile after">' + personSvg({ hat: true }) + '<span class="lens"></span><span class="lens two"></span></div>';
  }
  // The part of the picture a zone is about, for the cards that say what was changed.
  var CROP = { hair: '78 12 92 74', face: '88 38 72 58', top: '72 90 104 84', hands: '66 126 128 74', shot: '2 60 106 140' };
  function crop(k) { return personSvg().replace('0 0 200 200', CROP[k]); }
  function whatText(w) { var x = SC.idea(w); return x ? x.t : T('what.own'); }
  // What was changed in this turn, one card for each change: where, what, who found it and who did not.
  function whatHtml(t, small) {
    var ws = SC.whats(t.zone, t.what), here = hereIds(), among = t.cnt || t.guessers.filter(function (id) { return here.indexOf(id) >= 0; });
    return SC.split(t.zone).map(function (z, i) {
      var f = SC.foundBy(t, i, among), say = [];
      if (f.yes.length) say.push('<span class="y">\u2713 ' + esc(T('what.found', { names: f.yes.map(name).join(', ') })) + '</span>');
      if (f.no.length) say.push('<span class="n">\u2715 ' + esc(T('what.missed', { names: f.no.map(name).join(', ') })) + '</span>');
      return '<li>' + (small ? '' : crop(SC.zone(z).k)) + '<div><small>' + esc(zoneName(z)) + '</small> <b>' + esc(whatText(ws[i])) + '</b><p>' + say.join(' ') + '</p></div></li>';
    }).join('');
  }
  // Is this the last turn? Someone who sat down since is still to come.
  function lastTurn() {
    var here = hereIds();
    if (b.players.length < SC.CAP && here.some(function (id) { return b.players.indexOf(id) < 0; })) return false;
    return SC.turnsLeft(b, here) === 0 || here.length < 2;
  }
  function next() { return T(lastTurn() ? 'tally.last' : 'tally.now'); }
  var GLYPH = { hair: '\u2191', face: '\u263A', top: '\u25BC', hands: '\u270B', shot: '\u25A3' };
  function zoneButton(z, cls) {
    return '<button type="button" class="zone z-' + z.k + (cls || '') + '" data-zone="' + z.id + '"><i aria-hidden="true">' + GLYPH[z.k] + '</i><span>' + esc(T('zone.' + z.k)) + '</span><em></em></button>';
  }
  function buildPic() {
    $('pic').innerHTML = personSvg() + SC.ZONES.map(function (z) { return zoneButton(z); }).join('') +
      '<span class="corner tl"></span><span class="corner tr"></span><span class="corner bl"></span><span class="corner br"></span>';
    $('zonePick').innerHTML = SC.ZONES.map(function (z) { return zoneButton(z); }).join('');
    $('stripZones').innerHTML = $('zonePick').innerHTML + '<button type="button" class="big" id="stripDone"></button>';
    $('lookList').innerHTML = SC.ZONES.map(function (z) { return '<li><i aria-hidden="true">' + GLYPH[z.k] + '</i>' + esc(T('zone.' + z.k)) + '</li>'; }).join('');
    mem.picSig = '';
  }
  // The picture is a square that takes what room the phase leaves.
  function fitPic() {
    var box = $('picBox'), pic = $('pic'); if (box.hidden) return;
    var other = 0, i, c, side = window.getComputedStyle(box).display === 'grid';       // a phone held sideways: the words stand beside the picture
    if (!side) for (i = 0; i < box.children.length; i++) { c = box.children[i]; if (c !== pic && !c.hidden) other += c.offsetHeight + 8; }
    var col = $('stageCol'), room = col.clientHeight - $('phaseWord').offsetHeight - other - 10;
    var s = Math.floor(Math.max(side ? 220 : $('hunt').hidden ? 236 : 200, Math.min(box.clientWidth, room, 460)));
    if (pic.style.width !== s + 'px') { pic.style.width = s + 'px'; pic.style.height = s + 'px'; }
  }

  // ---------------------------------------------------------------- render ----
  function show(screen) {
    if (mem.screen === screen) return;
    mem.screen = screen;
    $('app').setAttribute('data-screen', screen);
    ['lobby', 'turn', 'over'].forEach(function (s) { $(s).hidden = s !== screen; });
  }
  function setNow(text, cls) {
    var el = $('now');
    mem.nowText = text || '';
    if (el.textContent !== mem.nowText) el.textContent = mem.nowText;
    el.className = cls || '';
  }
  function setText(el, text) { if (el.textContent !== text) el.textContent = text; }
  function setHtml(el, html) { if (el.__h !== html) { el.__h = html; el.innerHTML = html; } }
  function render() {
    if (!party) return;
    view = party.view(); b = view.board; me = view.me;
    if (keeper) keeper.step();
    syncSeen();
    if (!b || b.phase === 'lobby') { show('lobby'); renderLobby(); }
    else if (b.phase === 'over') { show('over'); renderOver(); }
    else { show('turn'); renderTurn(); }
    $('app').setAttribute('data-phase', b ? b.phase : 'boot');
    renderWarn();
    strip();
  }
  function renderWarn() {
    var w = keeper && keeper.warn, el = $('warn');
    el.hidden = !w;
    $('stripWarn').hidden = !(w && UI.isStrip());
    document.body.classList.toggle('sc-strip-warn', !$('stripWarn').hidden);
    if (!w) return;
    setText(el, T('warn.' + w));
    setText($('stripWarn'), T(SC.inDoubt(w) ? 'strip.doubt' : 'strip.object'));
    if (mem.warned !== w + (b ? b.gid : '')) { mem.warned = w + (b ? b.gid : ''); play('bad'); }
  }
  function clockOn() { return !!(b && b.turn && (b.phase === 'ready' || b.phase === 'look' || b.phase === 'away' || b.phase === 'find' || b.phase === 'show')); }
  // A phone in a meeting shows the game as a low strip under the videos, or full screen over them. Everyone needs the
  // videos in this game, so a whole turn is played in the strip: the eyes-down numbers, the Changer's ideas and zones,
  // the hunt, and the vote (the kit's two buttons). Full screen is for the table before a game and the score after it.
  function phoneFull() { return document.documentElement.hasAttribute('data-compact') && !UI.isStrip() && window.innerWidth < 600; }
  function strip() {
    var tn = b && b.turn, ph = b && b.phase, on = !!(tn && UI.isStrip() && view.seated), mine = !!(tn && tn.changer === me), dealt = !!(tn && tn.guessers.indexOf(me) >= 0);
    var ideas = on && mine && (ph === 'ready' || ph === 'look'), pick = on && mine && ph === 'away', dots = on && dealt && ph === 'away', find = on && dealt && ph === 'find';
    var open = !!(tn && UI.isStrip() && ((ph === 'show' && tn.ok) || ph === 'tally'));
    $('stripPlay').hidden = !(ideas || pick || dots || find || open);
    $('stripShow').hidden = !open;
    if (open) stripShow(tn, ph, dealt);
    $('stripIdeas').hidden = !ideas; $('stripDots').hidden = !dots; $('stripZones').hidden = !(pick || find); $('stripDone').hidden = !pick;
    document.body.classList.toggle('sc-strip-look', !!tn);
    if (!$('stripPlay').hidden) {
      setText($('stripTop').firstChild, ideas ? T('look.plan') : ph === 'tally' && !tn.gone && view.seated && b.scores[me] != null ? T('tally.you', { n: (tn.pts || {})[me] | 0, s: b.scores[me] | 0 }) : mem.nowText);
      setText($('stripTop').lastChild, ph === 'tally' ? '' : String(Math.ceil(party.msLeft() / 1000)));
      $('stripTop').className = $('now').className;
    }
    var t = b && b.turn, who = $('barTitle').textContent + ($('barSub').textContent ? ' \u00b7 ' + $('barSub').textContent : '');
    var todo = mem.nowText;
    if (t && b.phase === 'ready' && dealt) todo += ' ' + T('look.faces');
    if (ph === 'over') { who = winners(SC.standing(b)); todo = SC.standing(b).map(function (r) { return r.rank + '. ' + name(r.id) + ' ' + r.pts; }).join(' \u00b7 '); }
    UI.strip({ who: who, todo: todo, msLeft: clockOn() ? party.msLeft() : 0, msTotal: clockOn() ? view.clockMs : 0 });
  }
  // SHOW IT and POINTS in the small view: what was changed, who found it, and beside it the vote or the points.
  function stripShow(t, ph, dealt) {
    var vote = ph === 'show' && dealt, mineV = t.see[me] || (mem.said === t.key ? mem.saidV : ''), rows;
    setHtml($('stripWhat'), t.gone ? '<li class="note">' + esc(T('gone.' + t.gone, { name: name(t.changer) })) + '</li>' : whatHtml(t, true));
    $('stripVote').hidden = !vote; $('stripPts').hidden = ph !== 'tally';
    if (vote) Array.prototype.forEach.call($('stripVote').children, function (el) {
      var on = mineV === el.getAttribute('data-v');
      el.disabled = !!mineV; el.className = on ? 'on' : ''; el.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (ph !== 'tally') return;
    rows = SC.standing(b).map(function (r) { return { id: r.id, n: t.gone ? r.pts : (t.pts || {})[r.id] | 0 }; });
    if (!t.gone) rows = rows.filter(function (r) { return r.n > 0; }).sort(function (x, y) { return y.n - x.n; });
    setHtml($('stripPts'), rows.slice(0, 5).map(function (r) { return '<li' + (r.id === me ? ' class="me"' : '') + '><span>' + esc(name(r.id)) + '</span><b>' + (t.gone ? '' : '+') + r.n + '</b></li>'; }).join(''));
  }
  function winners(rank) {
    var top = rank.filter(function (r) { return r.rank === 1; });
    return top.length === 1 ? T('over.winner', { name: name(top[0].id) }) : T('over.tie') + ' ' + top.map(function (r) { return name(r.id); }).join(', ');
  }

  // ---- the table before a game ----
  function renderLobby() {
    var ps = (view && view.players) || [], n = hereIds().length, cfg = b ? b.cfg : { laps: 0 }, notes = [];
    setText($('barTitle'), T('app.name')); setText($('barSub'), b ? T('lobby.people', { n: ps.length }) : '');
    ring.set(0, 0);
    Array.prototype.forEach.call($('lapsSeg').children, function (x) {
      var on = String(cfg.laps) === x.getAttribute('data-v');
      x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false');
      x.disabled = !b || !view.seated;                // no table yet, or only watching: a tap would do nothing
    });
    UI.chips($('lobbyChips'), ps.map(function (p) { return { id: p.id, name: p.name, me: p.me, here: p.here }; }));
    if (n === 3) notes.push(T('lobby.best'));
    if (Party.lang() !== 'en') notes.push(T('lobby.english'));
    $('lobbyNote').hidden = !notes.length; setText($('lobbyNote'), notes.join(' '));
    var can = !!b && view.seated && n >= SC.MIN;
    $('startBtn').disabled = !can;
    var stay = ps.length >= 2 ? party.sharerLine() : '';
    $('sharerLine').hidden = !stay; setText($('sharerLine'), stay);
    if (paintSeat) paintSeat();
    if (!party.ok) setNow(T('party.needsNewer'), 'calm');
    else if (!b) setNow(T('party.setting'), 'calm');
    else if (!view.seated) setNow(T(ps.length >= SC.CAP ? 'party.watching' : 'party.youWatch'), 'calm');
    else if (n < SC.MIN) setNow(n < 2 ? T('now.alone') : T('party.needs', { n: SC.MIN - n }), 'calm');
    else setNow(T('now.start'), '');
  }

  // ---- one turn ----
  function renderTurn() {
    var t = b.turn, ch = t.changer, mine = ch === me, dealt = t.guessers.indexOf(me) >= 0 && view.seated, ph = b.phase;
    var here = hereIds(), left = SC.turnsLeft(b, here), nm = name(ch);
    if (t.key !== mem.key) { mem.key = t.key; mem.said = ''; mem.dots = null; mem.picSig = ''; mem.lines = {}; }
    if (mem.phase !== t.key + ph) {
      mem.phase = t.key + ph;
      if (ph === 'ready') play(mine ? 'start' : 'pop');
      else if (ph === 'look') play('pop');
      else if (ph === 'away') play('close');
      else if (ph === 'find') play('start');
      else if (ph === 'show') play('reveal');
      else if (ph === 'tally' && !t.gone && t.pts && t.pts[me]) play('good');
    }
    setText($('barTitle'), T('bar.turn', { n: t.no, of: t.no + Math.max(0, left) }));
    setText($('barSub'), mine ? T('bar.youChanger') : T('bar.changer', { name: nm }));
    ring.set(clockOn() ? party.msLeft() : 0, clockOn() ? view.clockMs : 0);
    setText($('phaseWord'), ph === 'ready' ? T('ready.word') : ph === 'look' ? T('look.word') : ph === 'away' ? T('away.word') : ph === 'find' ? T('find.word') : ph === 'show' ? T('show.word') : T('tally.word'));
    var late = view.seated && !mine && !dealt, watcher = !view.seated;
    var tail = late ? ' ' + T('party.nextRound') : watcher ? ' ' + T('party.youWatch') : '';

    $('lookBox').hidden = !(ph === 'ready' || ph === 'look');
    $('dotsBox').hidden = !(ph === 'away' && !mine);
    $('changeBox').hidden = !(ph === 'away' && mine);
    $('picBox').hidden = !(ph === 'find' || ph === 'show');
    $('tallyBox').hidden = ph !== 'tally';
    if (!(ph === 'look' || ph === 'ready') || !mine) { setHtml($('planList'), ''); setHtml($('stripIdeas'), ''); } else setHtml($('stripIdeas'), keeper.offers().map(ideaLine).join(''));
    if (!(ph === 'away' && mine)) { setHtml($('ideas'), ''); }      // the ideas are for the Changer's eyes, and only while they are needed

    if (ph === 'ready' || ph === 'look') {
      setText($('lookHint'), mine ? T('look.stage') : phoneFull() ? T('look.phone') : ph === 'ready' ? T('look.pin') : T('look.list'));
      $('lookList').hidden = mine || ph !== 'look';
      $('plan').hidden = !mine;
      if (mine) setHtml($('planList'), keeper.offers().map(ideaLine).join(''));
      setText($('lookBlur'), mine ? T('look.blur') : T('look.faces'));
      setNow((mine ? T(ph === 'ready' ? 'ready.you' : 'look.you') : T(ph === 'ready' ? 'ready.them' : 'look.them', { name: nm })) + tail, mine ? 'mine' : '');
    } else if (ph === 'away') {
      if (mine) { renderChange(t); setNow(t.set ? T('away.sit') : t.last && !keeper.picked().length ? T('away.last') : T('away.you'), t.last && !keeper.picked().length ? 'bad' : 'mine'); }
      else { renderDots(t); setNow((t.set ? T('away.soon') : T('away.now')) + tail, t.set ? 'good' : ''); }
    } else if (ph === 'find' || ph === 'show') {
      renderPic(t, mine, dealt, nm, tail);
    } else renderTally(t, nm);

    // who is at the table, who has found it
    UI.chips($('chips'), view.players.filter(function (p) { return b.players.indexOf(p.id) >= 0 || p.me; }).map(function (p) {
      var hit = (ph === 'find' || ph === 'show' || ph === 'tally') && SC.foundAll(t, p.id);
      return { id: p.id, name: p.name, me: p.me, here: p.here, pts: b.scores[p.id] | 0, mark: p.id === ch ? 'holder' : hit ? 'good' : '' };
    }));
    var line = [];
    if (ph === 'find' || ph === 'show') line.push(T('find.found', { n: t.fin.length }));
    if (!t.done && here.indexOf(ch) < 0) line.push(T('line.away', { name: nm }));
    if (late && ph !== 'ready' && ph !== 'look') line.push(T('look.faces'));
    Object.keys(t.denied || {}).forEach(function (id) { line.push(T('line.denied', { name: name(id) })); });
    Object.keys(t.ghost || {}).forEach(function (id) { line.push(T('line.ghost', { name: name(id) })); });
    if (here.filter(function (id) { return b.players.indexOf(id) >= 0; }).length === 2) line.push(T('two.left'));
    setText($('sideLine'), line.join(' '));
    fitPic();
  }
  function ideaLine(x) { return '<li><span>' + esc(x.t) + '</span> <small>' + esc(zoneName(x.zone)) + '</small></li>'; }
  // The Changer, while everyone looks away: three ideas, five zones, Done.
  function renderChange(t) {
    var offers = keeper.offers(), picked = keeper.picked(), can = keeper.canChoose(), n = picked.length;
    setHtml($('ideas'), offers.map(function (x) {
      var on = keeper.what(x.zone) === x.id;
      return '<button type="button" class="idea' + (on ? ' on' : '') + '" data-idea="' + esc(x.id) + '" data-zone="' + x.zone + '" aria-pressed="' + on + '"' + (can ? '' : ' disabled') + '><span>' + esc(x.t) + '</span><small>' + esc(zoneName(x.zone)) + '</small></button>';
    }).join(''));
    Array.prototype.forEach.call(document.querySelectorAll('#zonePick .zone, #stripZones .zone'), function (el) {
      var z = el.getAttribute('data-zone'), on = picked.indexOf(z) >= 0;
      el.className = 'zone z-' + SC.zone(z).k + (on ? ' it' : ''); el.setAttribute('aria-pressed', on ? 'true' : 'false'); el.setAttribute('aria-label', zoneName(z)); el.disabled = !can;
      el.querySelector('em').textContent = on ? '\u2713' : '';
      // the small view has no list of ideas: the picked place says which idea it stands for
      if (el.parentNode.id === 'stripZones') setText(el.querySelector('span'), on ? whatText(keeper.what(z)) : zoneName(z));
    });
    mem.picSig = '';
    setText($('pickState'), n === 0 ? T('away.tapZone') : (n < SC.CHANGES ? T('away.setOne', { zone: zoneNames(picked) }) : '\u2713 ' + T('away.set', { zone: zoneNames(picked) })));
    $('pickState').className = 'hint' + (n === SC.CHANGES ? ' good' : ' caution');
    [$('doneBtn'), $('stripDone')].forEach(function (el) { setText(el, n ? T('away.done', { n: n }) : T('away.doneNone')); el.disabled = !can || !n; });
    var tip = SC.TIPS.length ? SC.TIPS[t.no % SC.TIPS.length] : null;
    setText($('tipLine'), tip ? T('tip.' + tip.id.replace(/^tip-/, '')) : '');
  }
  function onPick(zone, ideaId) {
    if (!keeper.choose(zone, { idea: ideaId })) return;
    play('tap'); render();
  }
  // In the small view a place with an idea on offer goes: that idea, an idea of their own, not picked.
  function onStripPick(zone) {
    var offer = keeper.offers().filter(function (x) { return x.zone === zone; })[0], now = keeper.what(zone);
    onPick(zone, !offer ? undefined : now === null ? offer.id : now === offer.id ? '' : undefined);
  }
  function onDone() { if (keeper.finish()) { play('close'); render(); } }
  // Everyone else, eyes down: tap 1 to 12 in order. Nothing is sent; it only keeps eyes off the video.
  function newDots(t) {
    var cells = [], i, j, x;
    for (i = 0; i < 12; i++) cells.push(i);
    for (i = 11; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); x = cells[i]; cells[i] = cells[j]; cells[j] = x; }
    mem.dots = { key: t.key, cells: cells, next: 1, rounds: mem.dots && mem.dots.key === t.key ? mem.dots.rounds : 0, sig: '' };
  }
  function renderDots(t) {
    if (!mem.dots || mem.dots.key !== t.key) newDots(t);
    var d = mem.dots, sig = d.cells.join(',') + '|' + d.next, html = '', i, n;
    if (d.sig !== sig) {
      d.sig = sig;
      for (i = 0; i < 12; i++) { n = d.cells[i] + 1; html += '<button type="button" class="dot' + (n < d.next ? ' done' : '') + '" data-n="' + n + '"' + (n < d.next ? ' disabled' : '') + '>' + (n < d.next ? '\u2713' : n) + '</button>'; }
      $('dots').innerHTML = html; $('stripDots').innerHTML = html;
    }
    setText($('dotsCount'), d.rounds ? T('away.rounds', { n: d.rounds }) : T('away.why'));
  }
  function onDot(el) {
    var d = mem.dots, n = +el.getAttribute('data-n'); if (!d) return;
    if (n !== d.next) { el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); play('bad'); return; }
    d.next += 1; play('tap');
    if (d.next > 12) { d.rounds += 1; play('good'); newDots(b.turn); }
    render();
  }
  // FIND IT and SHOW IT share the picture.
  function renderPic(t, mine, dealt, nm, tail) {
    var ph = b.phase, why = ph === 'find' && !mine ? keeper.cannotTap() : '', misses = mine ? [] : keeper.misses(), wait = mine ? null : keeper.waiting();
    var own = mine ? keeper.picked() : [], lock = Math.ceil(keeper.lockMs() / 1000), got = !mine && keeper.gotAll(), hits = mine ? [] : keeper.found(), opened = ph === 'show' && t.ok ? SC.split(t.zone) : [];
    var first = got && SC.first(t) === me, left = keeper.tapsLeft();
    var sig = [ph, why, misses.join(), wait, own.join(), opened.join(), got, hits.join()].join('|');
    if (sig !== mem.picSig) {
      mem.picSig = sig;
      Array.prototype.forEach.call(document.querySelectorAll('#pic .zone, #stripZones .zone'), function (el) {
        var z = el.getAttribute('data-zone'), no = misses.indexOf(z) >= 0, it = opened.indexOf(z) >= 0 || own.indexOf(z) >= 0 || (ph === 'find' && hits.indexOf(z) >= 0), w = wait === z;
        el.className = 'zone z-' + SC.zone(z).k + (no ? ' no' : '') + (it ? ' it' : '') + (w ? ' wait' : '');
        el.disabled = ph !== 'find' || mine || !!why || no || it;
        setText(el.querySelector('span'), zoneName(z));
        el.removeAttribute('aria-pressed');
        el.querySelector('em').textContent = it ? '\u2713' : no ? '\u2715' : w ? '\u2026' : '';
        el.setAttribute('aria-label', T('zone.' + SC.zone(z).k) + (no ? ': ' + T('find.notThere') : it ? ': \u2713' : ''));
      });
      $('pic').className = 'pic' + (ph === 'show' ? ' shown' : '') + (mine ? ' mine' : '') + (got || why === 'out' ? ' got' : '') + (why === 'locked' ? ' locked' : '');
    }
    var state = '', now = '', cls = '', hunt = T('find.now', { n: t.n });
    if (ph === 'find') {
      if (mine) { state = own.length ? T('find.yours', { zone: zoneNames(own) }) : ''; now = T('find.you'); cls = 'mine'; }
      else if (why === 'watch') { state = ''; now = T('find.watch', { name: nm }) + tail; }
      else if (got) { state = T('find.hush'); now = T(first ? 'find.gotFirst' : 'find.got'); cls = 'good'; once('got' + t.key, function () { play('good'); }); }
      else if (why === 'out') { state = T('find.hush'); now = T('find.out'); cls = 'calm'; once('miss' + t.key + misses.length, function () { play('bad'); }); }
      else if (why === 'locked') { state = T('find.locked', { n: lock }); now = state; cls = 'bad'; once('miss' + t.key + misses.length, function () { play('bad'); }); }
      else if (why === 'wait') { state = T('find.wait'); now = hunt; }
      else if (why === 'key') { state = T('find.key', { name: nm }); now = state; }
      else {
        if (hits.length) once('hit' + t.key + hits.length, function () { play('good'); });
        now = (hits.length ? T('find.more') : hunt) + ' ' + T('find.left', { n: left });
        state = misses.length ? T('find.again') : phoneFull() ? T('find.phone') : T('find.sure');
      }
    } else {
      var voted = !!t.see[me] || mem.said === t.key;
      if (!t.ok) { state = T('show.wait'); now = mine ? T('show.you') : T('show.them', { name: nm }) + tail; }
      else {
        if (mine) { now = T('show.you'); cls = 'mine'; }
        else if (dealt && !voted) now = T('show.ask', { name: nm, n: t.n });
        else now = T('show.them', { name: nm }) + tail;
      }
      $('seeBtns').hidden = !(t.ok && dealt && !mine && !voted);
    }
    if (ph === 'find') $('seeBtns').hidden = true;
    $('reveal').hidden = !opened.length;
    setHtml($('reveal'), opened.length ? whatHtml(t) : '');
    // whoever has nothing left to tap sees how the others are doing: never where, only how many
    var idle = ph === 'find' && (mine || got || why === 'out' || why === 'watch');
    $('hunt').hidden = !idle;
    if (idle) setHtml($('hunt'), t.guessers.filter(function (id) { return id !== me; }).map(function (id) {
      var g = t.got[id] | 0, m = t.miss[id] | 0, n = SC.tapsLeft(t, id), i, dots = '';
      for (i = 0; i < g; i++) dots += '<i class="y">\u2713</i>'; for (i = 0; i < m; i++) dots += '<i class="n">\u2715</i>'; for (i = 0; i < n; i++) dots += '<i>\u25CB</i>';
      return '<li><b>' + esc(name(id)) + '</b><span class="tapdots" aria-hidden="true">' + dots + '</span><span>' + esc(SC.foundAll(t, id) ? T('hunt.all') : n ? T('hunt.looking') : T('hunt.out')) + '</span></li>';
    }).join(''));
    setText($('picState'), state); $('picState').className = 'hint ' + cls;
    setNow(now, cls);
  }
  function say(v) {
    var t = b && b.turn; if (!t || b.phase !== 'show' || !t.ok || mem.said === t.key) return;
    mem.said = t.key; mem.saidV = v; play('tap');
    send({ t: 'see', key: t.key, v: v });
    render();
  }
  function onZone(z) {
    if (!b || b.phase !== 'find') return;
    if (keeper.tap(z)) { play('tap'); render(); }
  }
  function renderTally(t, nm) {
    var rows = [], pts = t.pts || {}, cnt = t.cnt || [];
    $('tallyWhat').hidden = !!t.gone; $('tallyLead').hidden = !t.gone;
    setHtml($('tallyWhat'), t.gone ? '' : whatHtml(t));
    if (t.gone) {
      setText($('tallyLead'), T('gone.' + t.gone, { name: nm })); setText($('tallyNote'), T('gone.so'));
      setHtml($('tallyList'), SC.standing(b).map(function (r) { return '<li class="so' + (r.id === me ? ' me' : '') + '"><i>' + r.rank + '</i><b>' + esc(name(r.id)) + '</b><span></span><strong>' + r.pts + '</strong></li>'; }).join(''));
      setNow(next(), 'calm');
      return;
    }
    var first = SC.first(t);
    cnt.forEach(function (id) {
      var g = t.got[id] | 0, m = t.miss[id] | 0, what = id === first ? T('tally.first') : T('tally.found', { g: g, n: t.n });
      rows.push({ id: id, what: what + (m ? ' \u00b7 ' + T('tally.wrong', { n: m }) : ''), pts: pts[id] | 0, mark: SC.foundAll(t, id) ? '\u2713' : g ? '\u00bd' : '\u2715' });
    });
    var missed = cnt.filter(function (id) { return !SC.foundAll(t, id); }).length;
    rows.push({ id: t.changer, what: T('tally.changer', { n: missed }), pts: pts[t.changer] | 0, mark: '\u270E' });
    setHtml($('tallyList'), rows.map(function (r) {
      return '<li class="' + (r.pts ? 'plus' : '') + (r.id === me ? ' me' : '') + '"><i aria-hidden="true">' + r.mark + '</i><b>' + esc(name(r.id)) + '</b><span>' + esc(r.what) + '</span><strong>+' + r.pts + '</strong></li>';
    }).join(''));
    setText($('tallyNote'), t.left ? T('gone.left', { name: nm }) : SC.unseen(t) ? T('tally.unseen', { name: nm }) : (missed === 0 && cnt.length) ? T('tally.all', { name: nm }) : '');
    setNow(next(), 'calm');
  }

  // ---- the final score ----
  function renderOver() {
    var rank = SC.standing(b), top = rank.filter(function (r) { return r.rank === 1; }), aw = SC.awards(b);
    setText($('barTitle'), T('app.name')); setText($('barSub'), T('over.title'));
    ring.set(0, 0);
    setHtml($('winner'), '<span class="cup" aria-hidden="true">\u2605</span><b>' + esc(winners(rank)) + '</b>' + (b.note === 'few' ? '<small>' + esc(T('over.few')) + '</small>' : ''));
    setHtml($('awards'), aw.map(function (a) {
      return '<div class="award a-' + a.k + '"><i aria-hidden="true">' + (a.k === 'eagle' ? '\u25C9' : a.k === 'disguise' ? '\u2666' : '\u2715') + '</i><b>' + esc(T('award.' + a.k)) + '</b><span>' + esc(a.ids.map(name).join(', ')) + ' \u00b7 ' + esc(T('award.' + a.k + '.note', { n: a.n })) + '</span></div>';
    }).join(''));
    var best = (b.best && b.best.list) || [];
    $('best').hidden = !best.length;
    setHtml($('best'), best.length ? '<h3>' + esc(T('over.hidden')) + '</h3><ul class="whats">' + best.map(function (x) {
      return '<li>' + crop(x.k) + '<div><small>' + esc(T('zone.' + x.k)) + '</small> <b>' + esc(whatText(x.w)) + '</b><p>' + esc(T('over.hidden.note', { name: name(x.c), m: x.m, of: x.of })) + '</p></div></li>';
    }).join('') + '</ul>' : '');
    setHtml($('standings'), rank.map(function (r) {
      return '<li class="' + (r.id === me ? 'me' : '') + '"><i>' + r.rank + '</i><b>' + esc(name(r.id)) + '</b><strong>' + esc(T('pts', { n: r.pts })) + '</strong></li>';
    }).join(''));
    var can = view.seated && hereIds().length >= SC.MIN;
    $('againBtn').disabled = !can;
    if (paintSeat) paintSeat();
    setNow(!view.seated ? T('party.youWatch') : can ? T('over.now') : T('party.needs', { n: Math.max(1, SC.MIN - hereIds().length) }), 'calm');
    if (mem.overGid !== b.gid) { mem.overGid = b.gid; play('win'); if (top.some(function (r) { return r.id === me; })) Party.confetti({ colors: ['#ffb81f', '#58e0b4', '#ff6b5e', '#fff6e0'] }); }
  }

  // ---- ideas already shown tonight: kept in the file, and told to the table once ----
  function syncSeen() {
    if (!b) return;
    var used = b.used || [], add = false;
    if (used.length !== mem.usedN) {
      mem.usedN = used.length;
      used.forEach(function (id) { if (seen.ids.indexOf(id) < 0) { seen.ids.push(id); add = true; } });
      if (seen.ids.length >= SC.IDEAS.length) { seen.ids = used.slice(); add = true; }
      if (add && saveDb) { seen.at = Date.now(); saveDb.put(seen).catch(function () {}); }
    }
    if (!mem.seenSent && mem.loaded && b.phase === 'lobby' && view.seated) {
      mem.seenSent = true;
      var missing = seen.ids.filter(function (id) { return used.indexOf(id) < 0; });
      if (missing.length) send({ t: 'seen', ids: missing });
    }
  }

  function loop() {
    if (!b || !view) return;
    if (clockOn()) ring.set(party.msLeft(), view.clockMs);
    if (b.phase === 'find' || b.phase === 'show' || b.phase === 'away' || b.phase === 'ready' || b.phase === 'look') render(); else { if (keeper) keeper.step(); strip(); renderWarn(); }
  }
  function menu() {
    var box = UI.el('div', 'menu'), ol = UI.el('ol', 'how');
    ['how.1', 'how.2', 'how.3', 'how.4', 'how.5', 'how.6'].forEach(function (k) { ol.appendChild(UI.el('li', '', T(k))); });
    box.appendChild(ol);
    var seat = UI.el('button', 'pk-btn'); seat.id = 'menuSeat';
    UI.seatButton(seat, party, function () { UI.closeSheet(); });
    box.appendChild(seat);
    UI.sheet({ title: T('menu.how'), body: box });
  }
  function wire() {
    ring = UI.ring($('ring'));
    $('heroArt').innerHTML = heroSvg();
    buildPic();
    UI.muteButton($('muteBtn'), function (m) { prefs.muted = m; if (saveDb) saveDb.put(prefs).catch(function () {}); });
    var seatA = UI.seatButton($('seatBtn'), party), seatB = UI.seatButton($('overSeat'), party);
    paintSeat = function () { seatA(); seatB(); };
    $('lapsSeg').addEventListener('click', function (e) { var t = e.target.closest('button[data-v]'); if (!t || !b) return; play('tap'); send({ t: 'cfg', k: 'laps', v: +t.getAttribute('data-v') }); });
    $('startBtn').onclick = function () { play('start'); send({ t: 'start' }); };
    $('againBtn').onclick = function () { play('start'); send({ t: 'start' }); };
    $('lobbyBtn').onclick = function () { send({ t: 'lobby' }); };
    $('menuBtn').onclick = menu;
    $('ideas').addEventListener('click', function (e) { var t = e.target.closest('.idea'); if (t) onPick(t.getAttribute('data-zone'), t.getAttribute('data-idea')); });
    $('zonePick').addEventListener('click', function (e) { var t = e.target.closest('.zone'); if (t) onPick(t.getAttribute('data-zone')); });
    $('doneBtn').onclick = onDone;
    $('pic').addEventListener('click', function (e) { var t = e.target.closest('.zone'); if (t && !t.disabled) onZone(t.getAttribute('data-zone')); });
    $('stripZones').addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t || t.disabled) return;
      if (t.id === 'stripDone') onDone(); else if (b && b.phase === 'away') onStripPick(t.getAttribute('data-zone')); else onZone(t.getAttribute('data-zone'));
    });
    ['dots', 'stripDots'].forEach(function (id) { $(id).addEventListener('click', function (e) { var t = e.target.closest('.dot'); if (t && !t.disabled) onDot(t); }); });
    $('stripVote').addEventListener('click', function (e) { var t = e.target.closest('button'); if (t && !t.disabled) say(t.getAttribute('data-v')); });
    $('fairBtn').onclick = function () { say('fair'); };
    $('cantBtn').onclick = function () { say('cant'); };
    window.addEventListener('resize', function () { render(); });
    if (window.gifos && gifos.onBack) gifos.onBack(function () { UI.closeSheet(); });
    if (window.gifos && gifos.onLocaleChange) gifos.onLocaleChange(function () { Party.applyI18n(document); buildPic(); ['ideas', 'reveal', 'tallyWhat', 'best', 'stripWhat', 'stripPts'].forEach(function (id) { $(id).__h = null; }); $('tallyList').__h = null; $('standings').__h = null; $('awards').__h = null; $('winner').__h = null; render(); });
  }
  function loadSaved() {
    try { saveDb = window.gifos ? gifos.db('save') : null; } catch (e) { saveDb = null; }
    if (!saveDb) { mem.loaded = true; return; }
    saveDb.get('prefs').then(function (row) { if (row) { prefs = row; Party.sound.muted = !!row.muted; UI.muteButton($('muteBtn'), function (m) { prefs.muted = m; saveDb.put(prefs).catch(function () {}); }); } }).catch(function () {});
    saveDb.get('seen').then(function (row) {
      if (row && Array.isArray(row.ids) && Date.now() - (row.at || 0) < NIGHT_MS) seen = { id: 'seen', at: row.at, ids: row.ids.filter(function (id) { return !!SC.idea(id); }) };
      mem.loaded = true; mem.usedN = -1; render();
    }).catch(function () { mem.loaded = true; });
  }

  var ready = (window.gifos && gifos.i18n && gifos.i18n.load) ? gifos.i18n.load().catch(function () {}) : Promise.resolve();
  ready.then(function () {
    Party.applyI18n(document);
    party = Party.start({ game: SC.game, main: 'table', side: [SC.TAPS], onChange: function () { if (ring) render(); }, mine: function () { return keeper ? keeper.mine() : null; } });
    keeper = new SC.Keeper(party, { now: clockNow, seen: function () { return seen.ids; } });
    wire();
    loadSaved();
    render();
    if (party.ok) setInterval(loop, 200);
  });
})();
