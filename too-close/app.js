// Too Close screens. The rules are in game.js, the secret-keeping in secret.js, the built-in pictures in
// art.js, the table (who plays, who keeps score, signed rows) in party-kit. This file only draws what the
// board says and sends what the person does. Invite is the system's button: nothing here draws one.
//
// Shared rows this app writes (each person writes only their own):
//   table  key / intents / the board (party-kit)
//   live   'g:<id>' guesses, sealed for the owner of the picture
//   crop   'crop:<id>' the one crop on show: a small re-encoded JPEG of the current step, never the whole
//          photo until the look is over
// Kept in the file (gifos.db 'save', private): the sound switch, and which ideas and drawings were used.
// A photo never leaves this device and is never saved: it lives in memory for one game. So do the pictures of the
// others that this device was shown; they make the wall on the final screen.
(function () {
  'use strict';
  var TC = window.TC, Party = window.Party, UI = Party.ui, T = Party.t, esc = UI.esc;
  var CONTENT = window.PARTY_CONTENT || { tips: [], hints: [], objects: [] };
  var $ = function (id) { return document.getElementById(id); };
  var SRC_MAX = 2048, CROP_PX = 288, CROP_Q = 0.6, IMG_MAX = 90000, REPLAY_MS = 850;
  var party = null, keeper = null, view = null, b = null, me = null, ring = null, paintSeat = null, paintOverSeat = null;
  var saveDb = null, prefs = { id: 'prefs', muted: false, hints: [], art: [] };
  var ui = { screen: '', stage: 'pick', pic: null, sent: null, adding: false, changing: false, offers: null, hint: null,
    cropSig: '', sound: {}, nowText: '', wallSig: '', more: '', overGid: -1, warned: {}, gid: null, lists: {} };

  function name(id) {
    var i, ps = (view && view.players) || [];
    if (!id) return T('party.someone');
    for (i = 0; i < ps.length; i++) if (ps[i].id === id && ps[i].name) return ps[i].name;
    return (b && b.names && b.names[id]) || T('party.someone');
  }
  function play(s) { Party.sound.play(s); }
  function once(key, fn) { if (ui.sound[key]) return; ui.sound[key] = 1; fn(); }
  function send(e) { if (party) party.send(e); }
  function savePrefs() { if (saveDb) saveDb.put(prefs).catch(function () {}); }
  function objectOf(id) { var i; for (i = 0; i < CONTENT.objects.length; i++) if (CONTENT.objects[i].id === id) return CONTENT.objects[i]; return null; }
  function html(el, s) { if (el.__h !== s) { el.__h = s; el.innerHTML = s; } }
  function text(el, s) { if (el.textContent !== s) el.textContent = s; }
  // A picture from another device: a small JPEG as text, nothing else.
  function okImg(s) { return typeof s === 'string' && s.length <= IMG_MAX && /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(s); }
  // Things not shown before tonight, n of them; when all were shown, start again.
  function fresh(list, usedKey, n) {
    var used = prefs[usedKey] || [], left = list.filter(function (x) { return used.indexOf(x.id) < 0; }), out = [];
    if (left.length < n) { prefs[usedKey] = []; left = list.slice(); }
    while (out.length < n && left.length) out.push(left.splice(Math.floor(Math.random() * left.length), 1)[0]);
    return out;
  }
  function markUsed(usedKey, id) { if (!prefs[usedKey]) prefs[usedKey] = []; if (prefs[usedKey].indexOf(id) < 0) { prefs[usedKey].push(id); savePrefs(); } }

  // ---------------------------------------------------------------- pictures ----
  // Draw a part of my picture into a square canvas.
  function drawPic(cv, pic, part) {
    var ctx = cv.getContext('2d'), px = cv.width, w;
    if (pic.kind === 'art') { TC.paint(ctx, pic.id, part, px); return; }
    w = pic.cv.width;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, px, px);
    ctx.drawImage(pic.cv, part.x * w, part.y * w, part.w * w, part.w * w, 0, 0, px, px);
  }
  // The crop for one step: a new small picture holding only that part. This is all that leaves the device.
  function cropper(pic) {
    var fx = pic.fx, fy = pic.fy;
    return function (step) {
      var cv = document.createElement('canvas'), out;
      cv.width = cv.height = CROP_PX;
      try { drawPic(cv, pic, TC.cropRect(step, fx, fy)); out = cv.toDataURL('image/jpeg', CROP_Q); } catch (e) { return null; }
      return out && out.length <= IMG_MAX ? out : null;
    };
  }
  // How much there is to see in a part of a picture: 0 for a bare wall.
  function detail(d, W, x0, y0, w) {
    var x, y, i, n = 0, e = 0;
    for (y = y0; y < y0 + w - 1; y++) for (x = x0; x < x0 + w - 1; x++) { i = y * W + x; e += Math.abs(d[i] - d[i + 1]) + Math.abs(d[i] - d[i + W]); n++; }
    return n ? e / n : 0;
  }
  function greys(cv) {
    var W = 100, s = document.createElement('canvas'), c, d, out = [], i;
    s.width = s.height = W; c = s.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(cv, 0, 0, W, W); d = c.getImageData(0, 0, W, W).data;
    for (i = 0; i < d.length; i += 4) out.push(d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11);
    return out;
  }
  // The close-up starts where there is most to see, rather in the middle than at the edge (the player can move it).
  function busiest(cv) {
    var d = greys(cv), best = -1, at = { x: 0.5, y: 0.5 }, x, y, v, fx, fy;
    for (y = 8; y <= 74; y += 6) for (x = 8; x <= 74; x += 6) {
      fx = (x + 9) / 100; fy = (y + 9) / 100;
      v = detail(d, 100, x, y, 18) * (1 - 0.7 * Math.hypot(fx - 0.5, fy - 0.5));
      if (v > best) { best = v; at = { x: fx, y: fy }; }
    }
    return at;
  }
  // Nothing at all to see in the first two steps, although the picture has something: that is no close-up.
  function bare(pic) {
    if (pic.kind !== 'img') return false;
    var d = greys(pic.cv), r = TC.cropRect(2, pic.fx, pic.fy);
    return detail(d, 100, Math.round(r.x * 100), Math.round(r.y * 100), Math.max(4, Math.round(r.w * 100))) < 0.6 && detail(d, 100, 0, 0, 100) >= 1.5;
  }
  // A photo or file: centre square, at most SRC_MAX wide, kept in memory only.
  function takeImage(blob) {
    var rd = new FileReader();
    rd.onerror = function () { UI.toast(T('setup.badFile'), 'bad'); };
    rd.onload = function () {
      var im = new Image();
      im.onerror = function () { UI.toast(T('setup.badFile'), 'bad'); };
      im.onload = function () {
        var s = Math.min(im.naturalWidth, im.naturalHeight), w = Math.min(SRC_MAX, s), cv = document.createElement('canvas');
        if (!(s >= 32)) { UI.toast(T('setup.badFile'), 'bad'); return; }
        cv.width = cv.height = w;
        cv.getContext('2d').drawImage(im, (im.naturalWidth - s) / 2, (im.naturalHeight - s) / 2, s, s, 0, 0, w, w);
        var sp = busiest(cv);
        ui.pic = { kind: 'img', cv: cv, fx: sp.x, fy: sp.y };
        ui.stage = 'frame'; ui.frameSig = '';
        $('name1').value = ''; $('name2').value = '';
        play('pop'); render();
      };
      im.src = String(rd.result);
    };
    rd.readAsDataURL(blob);
  }
  function useCamera() {
    var g = window.gifos;
    if (!g || !g.takePhoto) { UI.toast(T('setup.noCamera'), 'bad', 6000); return; }
    g.takePhoto({ facing: 'environment' }).then(function (r) {
      if (!r || !r.bytes) throw new Error('none');
      takeImage(new Blob([r.bytes], { type: r.mime || 'image/jpeg' }));
    }).catch(function (e) {
      if (/cancel/i.test(String((e && e.message) || e))) return;
      UI.toast(T('setup.noCamera'), 'bad', 6000);
    });
  }
  function useArt(id) {
    var o = objectOf(id), sp = TC.artSpot(id);
    if (!o) return;
    ui.pic = { kind: 'art', id: id, names: [o.name].concat(o.also || []), fx: sp.x, fy: sp.y };
    ui.stage = 'frame'; ui.frameSig = '';
    play('pop'); render();
  }
  function offer(pic, names) {
    if (!keeper || !keeper.offer(names, cropper(pic), [pic.fx, pic.fy])) return false;
    ui.sent = pic; ui.pic = null; ui.stage = 'pick'; ui.adding = false; ui.changing = false; ui.thumbSig = '';
    if (pic.kind === 'art') markUsed('art', pic.id);
    if (ui.hint) markUsed('hints', ui.hint.id);
    play('good');
    return true;
  }
  // Out of time with no picture: this player gets a drawing, so the game never waits for a camera.
  function autoPick() {
    var o = fresh(CONTENT.objects, 'art', 1)[0], sp;
    if (!o) return;
    sp = TC.artSpot(o.id);
    if (offer({ kind: 'art', id: o.id, names: [o.name].concat(o.also || []), fx: sp.x, fy: sp.y }, [o.name].concat(o.also || []))) UI.toast(T('setup.auto', { name: o.name }), '', 6000);
  }
  function nextHint() {
    ui.hint = fresh(CONTENT.hints, 'hints', 1)[0] || null;
    if (ui.hint) markUsed('hints', ui.hint.id);
  }

  // ---------------------------------------------------------------- render ----
  function show(screen) {
    if (ui.screen === screen) return;
    ui.screen = screen;
    $('app').setAttribute('data-screen', screen);
    ['lobby', 'setup', 'turn', 'over'].forEach(function (s) { $(s).hidden = s !== screen; });
    if (UI.closeSheet) UI.closeSheet();
  }
  function setNow(s, cls) { ui.nowText = s || ''; text($('now'), ui.nowText); $('now').className = cls || ''; }
  function chipsOf(mark) {
    return (view.players || []).map(function (p) {
      return { id: p.id, name: p.name, me: p.me, here: p.here, pts: b && b.phase !== 'lobby' && b.phase !== 'setup' && b.scores[p.id] != null ? b.scores[p.id] : null, mark: mark ? mark(p.id) : '' };
    });
  }
  function hereCount() { return (view.players || []).filter(function (p) { return p.here; }).length; }
  function fitSquare(slot, box) {
    var w = slot.clientWidth || 0, h = slot.clientHeight || 0, s = Math.floor(Math.min(w, h || w));
    if (s < 96) s = Math.max(96, Math.min(w || 96, 240));
    if (box.style.width !== s + 'px') { box.style.width = s + 'px'; box.style.height = s + 'px'; }
  }

  function render() {
    if (!party) return;
    view = party.view(); b = view.board; me = view.me;
    if (keeper) keeper.step();
    if (!party.ok) { show('boot'); setNow(T('party.needsNewer')); return; }
    if (!b || !me) { show('boot'); setNow(T('party.setting')); ring.set(0, 0); strip(); return; }
    if (ui.gid !== b.gid) { ui.gid = b.gid; ui.pic = null; ui.sent = null; ui.stage = 'pick'; ui.adding = false; ui.changing = false; ui.offers = null; }
    var left = party.msLeft(), total = view.clockMs || 0;
    if (b.phase === 'look' && b.turn) { left += (TC.STEPS - b.turn.step) * TC.STEP_MS; total = TC.STEPS * TC.STEP_MS; }
    if (paintSeat) paintSeat(); if (paintOverSeat) paintOverSeat();
    if (keeper && keeper.warn && !ui.warned[b.turn && b.turn.key + keeper.warn]) {
      ui.warned[b.turn && b.turn.key + keeper.warn] = 1;
      UI.toast(T(keeper.warn === 'check' ? 'warn.check' : keeper.warn === 'denied' ? 'warn.denied' : keeper.warn === 'words' ? 'warn.words' : 'warn.ghost'), 'bad', 7000);
    }
    $('alarm').hidden = !keeper.alarm; if (keeper.alarm) text($('alarm'), T(keeper.alarm === 'name' ? 'warn.check' : 'warn.scores'));
    var canAdd = view.seated && (b.phase === 'look' || b.phase === 'result') && !keeper.hasPhoto() && !b.ready[me] && !(b.stats[me] && b.stats[me].had) && !(b.turn && b.turn.owner === me);
    if (ui.adding && !canAdd) ui.adding = false;
    // The clock of a picture on show is not the clock of somebody who is adding one: they see it only when it is
    // the last picture, because then the game ends with it.
    if (ui.adding && b.order.length) total = 0;
    else if (ui.adding && b.phase === 'look') { left += TC.RESULT_MS; total += TC.RESULT_MS; }
    ui.left = left; ui.total = b.clock ? total : 0;
    ring.set(ui.total ? left : 0, ui.total);
    if (b.phase !== 'over' && ui.wallSig) { ui.wallSig = ''; $('wall').innerHTML = ''; html($('awards'), ''); }   // a new game: no picture of the last one stays
    if (b.phase === 'lobby') renderLobby();
    else if (b.phase === 'setup' || ui.adding) renderSetup();
    else if (b.phase === 'over') renderOver();
    else renderTurn(canAdd);
    UI.top(ui.screen + ui.stage + b.phase + (b.turn ? b.turn.key : ''), [$('lobby'), $('setup'), $('over'), $('playCol'), $('feed')]);
    strip();
  }
  function strip() {
    var sub = $('barSub').textContent;
    stripPic();
    UI.strip({ who: $('barTitle').textContent + (sub ? ' \u00b7 ' + sub : ''), todo: ui.nowText, msLeft: ui.total ? ui.left : 0, msTotal: ui.total || 0 });
  }

  // On a phone the strip shows the close-up itself, so that people want to open the game.
  function stripPic() {
    var box = document.querySelector('.pk-strip'), im = $('stripPic'), img = $('cropImg'), on = ui.screen === 'turn' && !img.hidden;
    if (!box) return;
    if (!im) { im = document.createElement('img'); im.id = 'stripPic'; im.alt = ''; box.insertBefore(im, box.firstChild); }
    if (on && im.getAttribute('src') !== img.getAttribute('src')) im.src = img.getAttribute('src');
    im.hidden = !on;
  }

  function renderLobby() {
    var n = hereCount(), line = party.sharerLine(), lang = Party.lang();
    show('lobby'); text($('barSub'), '');
    if (!ui.demo) {
      ui.demo = 1;
      [['demo1', 1], ['demo2', 3], ['demo3', 5]].forEach(function (d) { var sp = TC.artSpot('o-key'); TC.paint($(d[0]).getContext('2d'), 'o-key', TC.cropRect(d[1], sp.x, sp.y), 192); });
    }
    UI.chips($('lobbyChips'), chipsOf());
    $('startBtn').disabled = !view.seated || n < TC.MIN;
    text($('startBtn'), n < TC.MIN ? T('party.needs', { n: TC.MIN - n }) : T('lobby.start'));
    setNow(!view.seated ? T('party.youWatch') : n < TC.MIN ? T('lobby.now.few') : T('lobby.now'));
    $('langNote').hidden = lang === 'en'; if (lang !== 'en') text($('langNote'), T('lobby.english'));
    $('sharerLine').hidden = !line; text($('sharerLine'), line);
  }

  function renderSetup() {
    var has = keeper.hasPhoto(), late = b.phase !== 'setup', stage, waitFor, i;
    show('setup');
    text($('barSub'), late ? T('setup.sub.late') : T('setup.sub'));
    $('backGame').hidden = !late;
    $('lateLine').hidden = !ui.adding;
    if (ui.adding) text($('lateLine'), b.order.length ? T('late.before', { n: b.order.length + 1 }) : T('late.last'));
    if (!view.seated) stage = 'none';
    else if (has && !ui.changing) stage = 'waiting';
    else stage = ui.stage;
    ['pick', 'artPick', 'frame', 'waiting'].forEach(function (s) { $(s).hidden = (s === 'artPick' ? 'art' : s) !== stage; });
    waitFor = (view.players || []).filter(function (p) { return p.here && b.players.indexOf(p.id) >= 0 && !b.ready[p.id]; }).length;
    UI.chips($('setupChips'), chipsOf(function (id) { return b.ready[id] ? 'good' : ''; }));
    $('setupChips').hidden = late;
    if (stage === 'none') setNow(T('setup.watch'));
    else if (stage === 'waiting') {
      setNow(late ? T('setup.now.lateIn') : T('setup.now.wait', { n: waitFor }));
      if (ui.sent && ui.thumbSig !== 'sent') { ui.thumbSig = 'sent'; drawPic($('myThumb'), ui.sent, { x: 0, y: 0, w: 1 }); }
      $('myThumb').hidden = !ui.sent;
      $('changeBtn').hidden = late;
    } else if (stage === 'pick') {
      setNow(T('setup.now.pick'));
      if (!ui.hint) nextHint();
      text($('hintText'), ui.hint ? ui.hint.text : '');
      $('idea').hidden = !ui.hint;
      if (!ui.tips) {
        ui.tips = 1;
        html($('tips'), CONTENT.tips.slice(0, 6).map(function (t) { return '<li>' + esc(t.text) + '</li>'; }).join(''));
      }
    } else if (stage === 'art') {
      setNow(T('setup.now.art'));
      if (!ui.offers) {
        ui.offers = fresh(CONTENT.objects, 'art', 6);
        $('artGrid').innerHTML = '';
        ui.offers.forEach(function (o) {
          var bt = UI.el('button', 'artcard'), cv = document.createElement('canvas'), cap = UI.el('span', '', o.name);
          bt.type = 'button'; bt.setAttribute('data-art', o.id);
          cv.width = cv.height = 160; TC.paint(cv.getContext('2d'), o.id, { x: 0, y: 0, w: 1 }, 160);
          bt.appendChild(cv); bt.appendChild(cap); $('artGrid').appendChild(bt);
        });
      }
    } else if (stage === 'frame' && ui.pic) {
      var pic = ui.pic, sig = pic.kind + (pic.id || '') + pic.fx.toFixed(3) + pic.fy.toFixed(3), part = TC.cropRect(1, pic.fx, pic.fy), box = $('focusBox');
      setNow(pic.kind === 'art' ? T('setup.now.frameArt') : T('setup.now.frame'));
      if (ui.frameSig !== sig) {
        ui.frameSig = sig;
        drawPic($('focusCv'), pic, { x: 0, y: 0, w: 1 });
        drawPic($('zoomCv'), pic, part);
        box.style.left = (part.x * 100) + '%'; box.style.top = (part.y * 100) + '%'; box.style.width = box.style.height = (part.w * 100) + '%';
      }
      $('name1').hidden = $('name2').hidden = pic.kind === 'art';
      $('called').hidden = pic.kind !== 'art';
      sameLine();
      if (pic.kind === 'art') text($('called'), T('setup.called', { name: pic.names[0] }) + (pic.names.length > 1 ? ' ' + T('setup.also', { names: pic.names.slice(1).join(', ') }) : ''));
    }
    void i;
  }

  // "cup" for a mug: what the game takes as right besides the name typed.
  function sameLine() {
    var l = ui.pic && ui.pic.kind !== 'art' ? TC.sameNames($('name1').value) : [];
    $('sameLine').hidden = !l.length; text($('sameLine'), l.length ? T('setup.also', { names: l.join(', ') }) : '');
  }
  function ladderHtml(t, look) {
    var out = '', s, mine = null;
    t.hits.forEach(function (h) { if (h.id === me) mine = h.s; });
    for (s = 1; s <= TC.STEPS; s++) {
      var cls = look ? (s < t.step ? 'past' : s === t.step ? 'now' : '') : '';
      if (mine === s) cls += ' mine';
      out += '<li class="' + cls + '"' + (look && s === t.step ? ' aria-current="step"' : '') + '><b>' + TC.PTS[s - 1] + '</b><small>' + (mine === s ? '\u2713' : look && s === t.step ? '\u25B2' : esc(T('turn.pts'))) + '</small></li>';
    }
    return out;
  }
  function renderTurn(canAdd) {
    var t = b.turn, look = b.phase === 'look', owner = t.owner, mineTurn = owner === me, c = keeper.crop(), img = $('cropImg'), why, last, lines = [], sig;
    show('turn');
    $('turn').setAttribute('data-mode', look ? 'look' : 'result');
    text($('barSub'), T('turn.sub', { name: name(owner), n: t.no, of: t.no + b.order.length }));
    fitSquare($('lensSlot'), $('lens'));
    // the crop on show
    sig = c ? t.key + ':' + c.s : '';
    if (sig !== ui.cropSig) {
      var grew = c && ui.cropKey === t.key && ui.cropStep && c.s > ui.cropStep ? TC.SCALES[c.s - 1] / TC.SCALES[ui.cropStep - 1] : 0;
      ui.cropSig = sig;
      if (c && okImg(c.img)) {
        img.src = c.img; img.hidden = false; img.setAttribute('data-step', String(c.s)); $('focusing').hidden = true;
        ui.cropKey = t.key; ui.cropStep = c.s;
        img.style.setProperty('--from', String(Math.min(6, grew || 1.25)));
        img.classList.remove('widen'); void img.offsetWidth; img.classList.add('widen');
        if (look) once('step' + sig, function () { play(c.s === 1 ? 'start' : 'pop'); });
      } else { img.hidden = true; img.removeAttribute('src'); $('focusing').hidden = false; ui.cropKey = ''; ui.cropStep = 0; }
    }
    text($('zoomTag'), look ? T('turn.step', { n: t.step, of: TC.STEPS }) : '');
    $('zoomTag').hidden = !look;
    html($('ladder'), ladderHtml(t, look));
    $('ladder').setAttribute('aria-label', T('turn.ladder'));

    // what I do now
    why = look ? keeper.cannotGuess() : 'phase';
    $('guessForm').hidden = why !== '';
    last = keeper.guesses.length ? keeper.guesses[keeper.guesses.length - 1] : null;
    var mineLine = '';
    if (look) {
      if (!mineTurn && !ownerHere(owner)) setNow(T('turn.now.asleep', { name: name(owner) }));
      else if (mineTurn) { setNow(T('turn.now.owner')); mineLine = (keeper.photo ? T('turn.yours', { name: keeper.photo.names[0] }) + ' \u00b7 ' : '') + T('own.stake', { n: TC.OWNER_PTS * t.hits.filter(function (h) { return h.s >= TC.OWNER_FROM; }).length }); }
      else if (why === 'watch') setNow(view.seated ? T('turn.now.late') : T('party.youWatch'));
      else if (why === 'got') { setNow(T('turn.now.got'), 'good'); mineLine = '\u2713 ' + T('turn.gotPts', { n: ptsOf(t, me) }); once('hit' + t.key, function () { play('good'); }); }
      else if (why === 'key') setNow(T('turn.now.key'));
      else {
        setNow(T('turn.now.guess'));
        if (keeper.queue.length) mineLine = '\u2026 ' + T('me.next', { text: keeper.queue[keeper.queue.length - 1].text });
        else if (last && last.r === 'near') mineLine = '\u2248 ' + T('me.near', { text: last.text });
        else if (last && last.r === 'no') mineLine = '\u2717 ' + T('me.no', { text: last.text });
        else if (last && !last.r) mineLine = '\u2026 ' + T('me.wait', { text: last.text });
        if (last && last.r && last.r !== 'hit') once('miss' + t.key + last.n, function () { play(last.r === 'near' ? 'close' : 'bad'); });
      }
      $('answer').hidden = true;
    } else {
      once('res' + t.key, function () { play('reveal'); });
      if (t.gone === 'left' || t.gone === 'forfeit') { setNow(T(t.gone === 'left' ? 'res.gone.left' : 'res.gone.forfeit', { name: name(owner) }), 'bad'); $('answer').hidden = true; }
      else if (t.foul) { setNow(T(t.foul === 'commit' ? 'res.foul.commit' : 'res.foul.noreveal'), 'bad'); $('answer').hidden = true; }
      else if (!t.done || !t.rv) { setNow(T('res.now.wait')); $('answer').hidden = true; }
      else {
        setNow(mineTurn && t.miss.some(function (m) { return TC.countable(t, m); }) ? T('res.now.owner') : T('res.now', { name: t.rv.names[0] }));
        $('answer').hidden = false;
        text($('answerName'), t.rv.names[0]);
        text($('answerAlso'), t.rv.names.length > 1 ? T('res.also', { names: t.rv.names.slice(1).join(', ') }) : '');
      }
    }
    text($('mine'), mineLine); $('mine').hidden = !mineLine;

    // who has it, and the wrong guesses in words
    var miss = t.miss.slice().sort(function (x, y) { return x.n - y.n; }), missed, near = [], rest = [], seen = {};
    if (!look && t.ok) {
      // the points come first: who had it, the owner, then in one line everybody who missed it
      t.hits.slice().sort(function (x, y) { return (t.pts[y.id] | 0) - (t.pts[x.id] | 0) || x.s - y.s; }).forEach(function (h) {
        lines.push('<li class="hit"><span>\u2713 ' + esc(name(h.id)) + ' <small>' + esc(T('res.step', { n: h.s })) + (h.acc ? ' \u00b7 ' + esc(T('res.counted', { text: h.text || '' })) : '') + '</small></span><b>+' + (t.pts[h.id] | 0) + '</b></li>');
      });
      lines.push('<li class="own"><span>' + esc(T('res.owner', { name: name(owner) })) + '</span><b>+' + (t.pts[owner] | 0) + '</b></li>');
      missed = TC.missed(t);
      if (missed.length) lines.push('<li class="none"><span>\u2717 ' + esc(T('res.missed', { names: missed.map(name).join(', ') })) + '</span></li>');
      (t.protest || []).forEach(function (id) { lines.push('<li class="foul">' + esc(T('res.protest', { name: name(id) })) + '</li>'); });
      (t.ghost || []).forEach(function (id) { lines.push('<li class="foul">' + esc(T('res.ghost', { name: name(id) })) + '</li>'); });
      (t.words || []).forEach(function (id) { lines.push('<li class="foul">' + esc(T('res.words', { name: name(id) })) + '</li>'); });
      // then the near misses, one for each guesser; every other guess waits behind a button
      miss.forEach(function (m) { if (m.near && !seen[m.id]) { seen[m.id] = 1; near.push(m); } else rest.push(m); });
    } else if (look && mineTurn) {
      // the owner has nothing to type, so they get the live view: who has it, who is close, who is lost
      b.players.forEach(function (id) {
        var h = null, m = null;
        if (id === owner || !view.players.some(function (p) { return p.id === id && p.here; })) return;
        t.hits.forEach(function (x) { if (x.id === id) h = x; });
        miss.forEach(function (x) { if (x.id === id) m = x; });
        lines.push(h ? '<li class="hit"><span>\u2713 ' + esc(T('feed.hit', { name: name(id) })) + ' <small>' + esc(T('res.step', { n: h.s })) + '</small></span></li>'
          : m && m.near ? '<li class="close"><span>\u2248 ' + esc(T('own.close', { name: name(id), text: m.text })) + '</span></li>'
          : m ? '<li class="miss"><span>\u2717 ' + esc(T('feed.miss', { name: name(id), text: m.text })) + '</span></li>'
          : '<li class="none"><span>\u2026 ' + esc(T('own.none', { name: name(id) })) + '</span></li>');
      });
    } else if (look) {
      t.hits.forEach(function (h) { lines.push('<li class="hit"><span>\u2713 ' + esc(T('feed.hit', { name: name(h.id) })) + '</span></li>'); });
      t.miss.slice().reverse().forEach(function (m) { lines.push('<li class="miss"><span>\u2717 ' + esc(T('feed.miss', { name: name(m.id), text: m.text })) + '</span></li>'); });
    }
    html($('feed'), lines.join(''));
    // the owner may count a miss with a tap; everyone else just reads them
    function missHtml(m) {
      return mineTurn && TC.countable(t, m)
        ? '<li><button type="button" class="count" data-to="' + esc(m.id) + '" data-n="' + m.n + '">' + esc(T('res.count', { text: m.text, name: name(m.id) })) + '</button></li>'
        : '<li class="miss">' + (m.near ? '\u2248 ' : '\u2717 ') + esc(T('feed.miss', { name: name(m.id), text: m.text })) + '</li>';
    }
    html($('near'), near.map(missHtml).join(''));
    var open = ui.more === t.key || (mineTurn && !look);      // the owner sees every guess at once: one of them may be another right word
    $('moreBtn').hidden = !rest.length || (mineTurn && !look); $('others').hidden = !rest.length || !open;
    if (rest.length) { text($('moreBtn'), open ? T('res.less') : T(mineTurn ? 'res.moreOwner' : 'res.more', { n: rest.length })); $('moreBtn').setAttribute('aria-expanded', String(open)); }
    html($('others'), open ? rest.map(missHtml).join('') : '');
    UI.chips($('chips'), chipsOf(function (id) { return id === owner ? 'holder' : t.hits.some(function (h) { return h.id === id; }) ? 'good' : ''; }));
    $('addBtn').hidden = !canAdd;
    var two = (view.players || []).filter(function (p) { return p.here && b.players.indexOf(p.id) >= 0; }).length === 2;
    if (two) once('two' + b.gid, function () { UI.toast(T('two.left'), '', 6000); });
  }
  function ownerHere(id) { return (view.players || []).some(function (p) { return p.id === id && p.here; }); }
  function ptsOf(t, id) { var n = 0; t.hits.forEach(function (h) { if (h.id === id) n = TC.ptsOf(h.s, h.acc); }); return n; }

  // ---------------------------------------------------------------- the wall ----
  // What this device was shown of a logged turn: { s: { step: picture }, at }, only pictures that may be drawn.
  function shown(e) {
    var p = keeper.pics[e.k], out = {}, s;
    for (s = 1; s <= TC.STEPS; s++) if (p && okImg(p.s[s])) out[s] = p.s[s];
    return { s: out, at: (p && p.at) || [0.5, 0.5] };
  }
  function widest(pic) { var s; for (s = TC.STEPS; s > 0; s--) if (pic.s[s]) return pic.s[s]; return ''; }
  function whyNot(e) { return e.g === 'left' ? T('wall.left', { name: name(e.o) }) : e.g === 'forfeit' ? T('wall.lost', { name: name(e.o) }) : T('wall.void'); }
  // The lines under a picture: whose it was, who had it first, the best wrong guess.
  function story(e) {
    var f = TC.first(e), out = '';
    if (e.v) out += '<span class="by">' + esc(T('res.owner', { name: name(e.o) })) + '</span><span class="first">' + (f ? '\u2713 ' + esc(T('wall.first', { name: name(f[0]), n: f[1] })) : '<em>\u2717 ' + esc(T('wall.nobody')) + '</em>') + '</span>';
    else out += '<span class="by">' + (e.g === 'left' || e.g === 'forfeit' ? '' : esc(T('res.owner', { name: name(e.o) })) + ' \u00b7 ') + esc(whyNot(e)) + '</span>';
    if (e.f) out += '<span class="fun">' + esc(T('wall.fun', { name: name(e.f[0]), text: e.f[1] })) + '</span>';
    return out;
  }
  function renderWall() {
    // a turn that broke off because too few people were left is no picture of the evening
    var log = (b.log || []).filter(function (e) { return e && (e.v || e.g !== 'cut'); }), pics = log.map(shown), sig, box = $('wall');
    sig = b.gid + Party.lang() + log.map(function (e, i) { return e.k + Object.keys(pics[i].s).join('') + story(e); }).join('|');
    if (ui.wallSig === sig) return;
    ui.wallSig = sig;
    $('wallHead').hidden = !log.length;
    box.setAttribute('data-n', String(Math.min(log.length, 9)));
    box.innerHTML = '';
    log.forEach(function (e, i) {
      var src = widest(pics[i]), bt = UI.el('button', 'tile' + (e.v ? '' : ' gone')), sh = UI.el('span', 'shot'), im;
      bt.type = 'button'; bt.setAttribute('data-k', e.k); bt.disabled = !src;
      if (src) { im = document.createElement('img'); im.alt = ''; im.src = src; sh.appendChild(im); }
      else sh.appendChild(UI.el('span', 'unseen', T('wall.unseen')));
      sh.appendChild(UI.el('b', 'what', e.n || '?'));
      bt.appendChild(sh);
      bt.insertAdjacentHTML('beforeend', '<span class="story">' + story(e) + '</span>');
      box.appendChild(bt);
    });
  }
  // One tile, large: the five steps once more. Steps this device was never shown (the look ended early, or it
  // came late) are cut from the whole picture.
  function replay(k) {
    var e = (b.log || []).filter(function (x) { return x.k === k; })[0], pic, steps = [], whole = null, body, cv, pips, timer = 0, s;
    if (!e) return;
    pic = shown(e);
    for (s = 1; s <= TC.STEPS; s++) if (pic.s[s] || pic.s[TC.STEPS]) steps.push(s);
    if (!steps.length) return;
    body = UI.el('div', 'replay'); cv = document.createElement('canvas'); cv.width = cv.height = CROP_PX * 2; cv.id = 'replayCv';
    pips = UI.el('div', 'pips'); steps.forEach(function () { pips.appendChild(UI.el('i')); });
    body.appendChild(cv); body.appendChild(pips); body.insertAdjacentHTML('beforeend', '<span class="story">' + story(e) + '</span>');
    function paint(i) {
      var st = steps[i], ctx = cv.getContext('2d'), im, r;
      ctx.imageSmoothingQuality = 'high';
      if (pic.s[st]) { im = new Image(); im.onload = function () { if (+cv.getAttribute('data-step') === st) ctx.drawImage(im, 0, 0, cv.width, cv.height); }; }
      cv.setAttribute('data-step', String(st));
      if (im) im.src = pic.s[st];
      else if (whole) { r = TC.cropRect(st, pic.at[0], pic.at[1]); ctx.drawImage(whole, r.x * whole.width, r.y * whole.height, r.w * whole.width, r.w * whole.height, 0, 0, cv.width, cv.height); }
      Array.prototype.forEach.call(pips.children, function (p, n) { p.className = n <= i ? 'on' : ''; });
    }
    function run() {
      var i = 0;
      window.clearInterval(timer); play('start'); paint(0);
      timer = window.setInterval(function () {
        if (!cv.isConnected || ++i >= steps.length) { window.clearInterval(timer); return; }
        play('pop'); paint(i);
      }, REPLAY_MS);
    }
    UI.sheet({ title: e.n || '?', body: body, actions: [{ id: 'replayBtn', label: T('wall.again'), onTap: function () { run(); return false; } }], onClose: function () { window.clearInterval(timer); } });
    if (pic.s[TC.STEPS]) { whole = new Image(); whole.onload = run; whole.src = pic.s[TC.STEPS]; } else run();
  }

  function renderOver() {
    var rank = TC.standing(b), aw = TC.awards(b), top = rank.filter(function (r) { return r.rank === 1; }), out = '';
    show('over'); text($('barSub'), '');
    setNow(b.note === 'few' ? T('over.few') : b.note === 'nophoto' ? T('over.nophoto') : T('over.now'), b.note ? '' : 'plain');
    html($('winner'), '<span class="cup" aria-hidden="true">\u25CE</span><h2>' + esc(!rank.length || !top[0].pts ? T('over.none') : top.length > 1 ? T('over.tie') : T('over.title', { name: name(top[0].id) })) + '</h2>' + (rank.length && top[0].pts ? '<p>' + esc(T('turn.gotPts', { n: top[0].pts })) + '</p>' : ''));
    renderWall();
    rank.forEach(function (r) { out += '<li class="' + (r.id === me ? 'me' : '') + '"><i>' + r.rank + '</i><span>' + esc(name(r.id)) + '</span><b>' + r.pts + '</b></li>'; });
    html($('standings'), out);
    html($('awards'), aw.map(function (a) {
      var pic = a.k === 'disguise' && (b.log || []).filter(function (e) { return e.v && e.o === a.id; })[0], src = pic ? widest(shown(pic)) : '';
      return '<div class="award">' + (src ? '<img alt="" src="' + src + '">' : '') + '<div><b>' + esc(T(a.k === 'eagle' ? 'award.eagle' : a.k === 'disguise' ? 'award.disguise' : 'award.wild')) + '</b><span>' +
        esc(T(a.k === 'eagle' ? 'award.eagle.note' : a.k === 'disguise' ? 'award.disguise.note' : 'award.wild.note', { name: (a.ids || [a.id]).map(name).join(' & '), n: a.n })) + '</span></div></div>';
    }).join(''));
    $('againBtn').disabled = !view.seated || hereCount() < TC.MIN;
    text($('againBtn'), hereCount() < TC.MIN ? T('party.needs', { n: TC.MIN - hereCount() }) : T('over.again'));
    $('lobbyBtn').disabled = !view.seated;
    if (ui.overGid !== b.gid) { ui.overGid = b.gid; if (rank.length && top[0].pts) { play('win'); Party.confetti({ colors: ['#ffd23f', '#f3f1e7', '#5ad18a', '#ff8a5c'] }); } }
  }

  // ---------------------------------------------------------------- input ----
  function wire() {
    $('startBtn').onclick = function () { play('start'); send({ t: 'start' }); };
    $('againBtn').onclick = function () { play('start'); send({ t: 'start' }); };
    $('lobbyBtn').onclick = function () { send({ t: 'lobby' }); };
    $('camBtn').onclick = useCamera;
    $('fileBtn').onclick = function () { $('fileIn').value = ''; $('fileIn').click(); };
    $('fileIn').onchange = function () { var f = $('fileIn').files && $('fileIn').files[0]; if (f) takeImage(f); };
    $('artBtn').onclick = function () { ui.stage = 'art'; play('tap'); render(); };
    $('artBack').onclick = function () { ui.stage = 'pick'; render(); };
    $('frameBack').onclick = function () { ui.stage = ui.pic && ui.pic.kind === 'art' ? 'art' : 'pick'; ui.pic = null; render(); };
    $('hintBtn').onclick = function () { nextHint(); play('tap'); render(); };
    $('changeBtn').onclick = function () { ui.changing = true; ui.stage = 'pick'; ui.offers = null; render(); };
    $('addBtn').onclick = function () { ui.adding = true; ui.stage = 'pick'; ui.offers = null; render(); };
    $('backGame').onclick = function () { ui.adding = false; render(); };
    $('artGrid').addEventListener('click', function (e) { var t = e.target.closest('[data-art]'); if (t) useArt(t.getAttribute('data-art')); });
    // tap the spot where the close-up starts
    $('focusCv').addEventListener('pointerdown', function (e) {
      var r = $('focusCv').getBoundingClientRect();
      if (!ui.pic || !r.width) return;
      ui.pic.fx = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      ui.pic.fy = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
      play('tap'); render();
    });
    $('name1').addEventListener('input', sameLine);
    $('nameForm').addEventListener('submit', function (e) {
      var names;
      e.preventDefault();
      if (!ui.pic) return;
      names = ui.pic.kind === 'art' ? ui.pic.names : TC.cleanNames([$('name1').value, $('name2').value]);
      if (!names || (ui.pic.kind !== 'art' && !TC.cleanText($('name1').value))) { UI.toast(T('setup.needName'), 'bad'); $('name1').focus(); return; }
      if (bare(ui.pic)) { UI.toast(T('setup.bare'), 'bad', 6000); return; }
      if (ui.pic.kind !== 'art') names = TC.cleanNames(names.concat(TC.sameNames(names[0])));
      if (!offer(ui.pic, names)) UI.toast(T('setup.notNow'), 'bad');
      render();
    });
    $('guessForm').addEventListener('submit', function (e) {
      var inp = $('guessIn');
      e.preventDefault();
      if (keeper.say(inp.value)) { inp.value = ''; play('tap'); }
      render();
    });
    ['near', 'others'].forEach(function (id) {
      $(id).addEventListener('click', function (e) {
        var t = e.target.closest('.count');
        if (t && keeper.accept(t.getAttribute('data-to'), parseInt(t.getAttribute('data-n'), 10))) { t.disabled = true; play('good'); }
      });
    });
    $('moreBtn').onclick = function () { var k = b && b.turn && b.turn.key; ui.more = ui.more === k ? '' : k; play('tap'); render(); };
    $('wall').addEventListener('click', function (e) { var t = e.target.closest('.tile'); if (t) replay(t.getAttribute('data-k')); });
    window.addEventListener('resize', render);
  }

  function boot() {
    Party.applyI18n(document);
    ring = UI.ring($('ring'));
    party = Party.start({ game: TC.game, main: 'table', side: [TC.LIVE, TC.CROP], onChange: function () { if (ring) render(); }, mine: function () { return keeper ? keeper.mine() : null; } });
    keeper = new TC.Keeper(party, { auto: autoPick });
    UI.muteButton($('muteBtn'), function (m) { prefs.muted = m; savePrefs(); });
    paintSeat = UI.seatButton($('seatBtn'), party, render);
    paintOverSeat = UI.seatButton($('overSeat'), party, render);
    wire();
    if (window.gifos && window.gifos.onLocaleChange) window.gifos.onLocaleChange(function () { Party.applyI18n(document); ui.offers = null; render(); });
    try { saveDb = window.gifos ? window.gifos.db('save') : null; } catch (e) { saveDb = null; }
    if (saveDb) saveDb.get('prefs').then(function (row) {
      if (!row) return;
      prefs = { id: 'prefs', muted: !!row.muted, hints: Array.isArray(row.hints) ? row.hints : [], art: Array.isArray(row.art) ? row.art : [] };
      Party.sound.muted = prefs.muted;
      UI.muteButton($('muteBtn'), function (m) { prefs.muted = m; savePrefs(); });
    }).catch(function () {});
    window.setInterval(render, 250);
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
