// party-kit ui: small accessible building blocks. Looks come from CSS variables (see party.css), so every
// game keeps its own face. Nothing here knows any game's rules.
(function (root) {
  'use strict';
  var Party = root.Party, doc = root.document, UI = Party.ui = {};
  function el(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  UI.el = el;
  UI.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };

  // A PRESS SURVIVES A REDRAW, AND NEVER LANDS ON ANOTHER CHOICE. A game redraws whenever anyone does anything. When a
  // redraw rebuilds a button while a player is pressing it, a mouse press makes no click at all, and a touch may click
  // whatever stands in that place now. So, when the pressed button is gone at release:
  //   - the same button in its place gets one click. "The same": tag, id, data- attributes, label and words, and enabled;
  //   - any other button in its place gets none, also not from the browser.
  // A button that is still there is left to the browser.
  function pressable(e) { return e && e.closest ? e.closest('button, [role="button"], a[href], summary') : null; }
  function sameness(b) {
    var out = [], i, a;
    for (i = 0; i < b.attributes.length; i++) { a = b.attributes[i]; if (a.name === 'aria-label' || a.name.indexOf('data-') === 0) out.push(a.name + '=' + a.value); }
    return [b.tagName, b.id, b.textContent].concat(out.sort()).join('\n');
  }
  if (doc && root.addEventListener) (function () {
    var press = null, own = false;
    root.addEventListener('pointerdown', function (e) {
      var b = e.isPrimary !== false && !e.button ? pressable(e.target) : null;
      press = b ? { el: b, was: sameness(b), id: e.pointerId, clicked: false, up: false } : null;
    }, true);
    root.addEventListener('pointercancel', function () { press = null; }, true);
    root.addEventListener('pointerup', function (e) {
      var p = press; if (!p || p.id !== e.pointerId) return;
      p.up = true; if (p.el.isConnected) return;
      p.gone = true;
      var now = pressable(doc.elementFromPoint(e.clientX, e.clientY));
      if (now && !now.disabled && sameness(now) === p.was) root.setTimeout(function () {
        if (press !== p || p.clicked || !now.isConnected || now.disabled || sameness(now) !== p.was) return;
        p.clicked = true; own = true; try { now.click(); } finally { own = false; }
      }, 0);
    }, true);
    // the browser's own click after such a press (a touch makes one): let one through, on the same button only
    root.addEventListener('click', function (e) {
      var p = press; if (own || !p || !p.up || !p.gone || !e.isTrusted || !e.detail) return;
      var b = pressable(e.target); if (!b) return;
      if (p.clicked || sameness(b) !== p.was) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      p.clicked = true;
    }, true);
  })();

  // A SECOND TAP NEVER DECIDES SOMETHING ON THE NEXT SCREEN. A quick double tap, or a tap a moment late, lands on whatever
  // stands there now. For half a second after a tap, another button that came to the same spot takes none.
  if (doc && root.addEventListener) (function () {
    var last = null, NEAR = 28, SLEEP = 500;
    root.addEventListener('click', function (e) {
      if (!e.isTrusted || !e.detail) return;      // (the keyboard, or the game itself)
      var b = pressable(e.target), t = Date.now(), p = last;
      if (b && p && t - p.at < SLEEP && b !== p.el && !(b.id && b.id === p.id) && sameness(b) !== p.was && Math.abs(e.clientX - p.x) < NEAR && Math.abs(e.clientY - p.y) < NEAR) {
        e.preventDefault(); e.stopImmediatePropagation(); return;
      }
      last = b ? { el: b, id: b.id, was: sameness(b), x: e.clientX, y: e.clientY, at: t } : null;
    }, true);
    // Until the first tap in the game the meeting's own bar may lie over the lower edge: html.pk-fresh lets a game keep its
    // controls above it. It goes a moment after that tap, so nothing moves under the finger.
    doc.documentElement.classList.toggle('pk-fresh', true);
    root.addEventListener('pointerup', function () { root.setTimeout(function () { doc.documentElement.classList.toggle('pk-fresh', false); root.dispatchEvent(new Event('resize')); }, 350); }, { capture: true, once: true });
  })();

  // A NEW STEP BEGINS AT ITS TOP. A page scrolled down in one step would hide the head of the next one. Call it on every
  // render with a name for the step on the screen; `boxes` are the elements that scroll.
  var step = null;
  UI.top = function (name, boxes) {
    if (step === name) return false;
    step = name;
    (boxes || []).forEach(function (b) { if (b && b.scrollTop) b.scrollTop = 0; });
    return true;
  };

  // A short line everyone can read without stopping the game. kind: '' | 'good' | 'bad'.
  var toastBox = null;
  UI.toast = function (text, kind, ms) {
    if (!doc || !text) return;
    if (!toastBox) { toastBox = el('div', 'pk-toasts'); toastBox.setAttribute('role', 'status'); toastBox.setAttribute('aria-live', 'polite'); doc.body.appendChild(toastBox); }
    var t = el('div', 'pk-toast' + (kind ? ' pk-' + kind : ''), text);
    toastBox.appendChild(t);
    while (toastBox.children.length > 3) toastBox.removeChild(toastBox.firstChild);
    root.setTimeout(function () { t.classList.add('pk-out'); root.setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 300); }, ms || 3600);
  };

  // A sheet: from the bottom on a phone, a centred card on a desktop. Returns { el, body, close }.
  // o: { title, body: element or text, actions: [{ label, primary, onTap }], onClose, wide }
  var openSheet = null;
  UI.sheet = function (o) {
    if (openSheet) openSheet.close();
    var back = el('div', 'pk-sheet-back'), card = el('div', 'pk-sheet' + (o.wide ? ' pk-wide' : ''));
    card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true');
    var head = el('div', 'pk-sheet-head'), ttl = el('h2', '', o.title || ''), x = el('button', 'pk-x', '\u2715');
    x.type = 'button'; x.setAttribute('aria-label', Party.t('party.close'));
    head.appendChild(ttl); head.appendChild(x); card.appendChild(head);
    var body = el('div', 'pk-sheet-body');
    if (o.body && o.body.nodeType) body.appendChild(o.body); else if (o.body) body.textContent = o.body;
    card.appendChild(body);
    var api = { el: card, body: body, close: function () { if (!back.parentNode) return; back.parentNode.removeChild(back); if (openSheet === api) openSheet = null; if (o.onClose) o.onClose(); } };
    if (o.actions && o.actions.length) {
      var row = el('div', 'pk-sheet-actions');
      o.actions.forEach(function (a) {
        var b = el('button', 'pk-btn' + (a.primary ? ' pk-primary' : ''), a.label); b.type = 'button';
        if (a.id) b.id = a.id;
        b.onclick = function () { if (!a.onTap || a.onTap(api) !== false) api.close(); };
        row.appendChild(b);
      });
      card.appendChild(row);
    }
    x.onclick = api.close;
    back.addEventListener('pointerdown', function (e) { if (e.target === back) api.close(); });
    back.appendChild(card); doc.body.appendChild(back);
    openSheet = api;
    return api;
  };
  UI.closeSheet = function () { if (openSheet) { openSheet.close(); return true; } return false; };

  // A round timer: a ring that empties, the seconds in the middle. ring.set(msLeft, msTotal).
  UI.ring = function (host) {
    host.classList.add('pk-ring');
    host.setAttribute('role', 'timer');
    host.innerHTML = '<svg viewBox="0 0 44 44" aria-hidden="true"><circle class="pk-ring-bg" cx="22" cy="22" r="19"/><circle class="pk-ring-fg" cx="22" cy="22" r="19" transform="rotate(-90 22 22)"/></svg><b></b>';
    var fg = host.querySelector('.pk-ring-fg'), num = host.querySelector('b'), C = 2 * Math.PI * 19, last = -1;
    fg.style.strokeDasharray = C;
    return {
      set: function (left, total) {
        var s = Math.ceil(Math.max(0, left) / 1000), f = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0;
        fg.style.strokeDashoffset = C * (1 - f);
        if (s !== last) { last = s; num.textContent = total > 0 ? String(s) : ''; host.setAttribute('aria-label', Party.t('party.secondsLeft', { n: s })); }
        host.classList.toggle('pk-low', total > 0 && left <= 10000);
        host.classList.toggle('pk-off', !(total > 0));
      }
    };
  };

  // Player chips. people: [{ id, name, me, here, pts, mark, team }]. mark: 'good' | 'holder' | '' (shown with a glyph too).
  UI.chips = function (host, people) {
    host.classList.add('pk-chips');
    var html = people.map(function (p) {
      var cls = 'pk-chip' + (p.me ? ' pk-me' : '') + (p.here === false ? ' pk-away' : '') + (p.mark ? ' pk-' + p.mark : '') + (p.team != null ? ' pk-team' + p.team : '');
      var glyph = p.mark === 'good' ? '\u2713 ' : p.mark === 'holder' ? '\u270E ' : '';
      return '<span class="' + cls + '" data-id="' + UI.esc(p.id) + '">' + glyph + '<span class="pk-name">' + UI.esc(p.name || Party.t('party.someone')) + '</span>' +
        (p.me ? ' <i>' + UI.esc(Party.t('party.you')) + '</i>' : '') + (p.here === false ? ' <i>' + UI.esc(Party.t('party.away')) + '</i>' : '') +
        (p.pts != null ? ' <b>' + p.pts + '</b>' : '') + '</span>';
    }).join('');
    if (host.__pk !== html) { host.__pk = html; host.innerHTML = html; }
  };

  // A mute button for Party.sound. Remembers nothing by itself: pass onChange to save the choice.
  UI.muteButton = function (btn, onChange) {
    function paint() {
      var m = Party.sound.muted;
      btn.textContent = m ? '\uD83D\uDD07' : '\uD83D\uDD0A';
      btn.setAttribute('aria-pressed', m ? 'true' : 'false');
      btn.setAttribute('aria-label', Party.t(m ? 'party.soundOff' : 'party.soundOn'));
      btn.title = btn.getAttribute('aria-label');
    }
    btn.classList.add('pk-mute'); btn.type = 'button';
    btn.onclick = function () { Party.sound.muted = !Party.sound.muted; paint(); if (!Party.sound.muted) Party.sound.play('tap'); if (onChange) onChange(Party.sound.muted); };
    paint();
    return paint;
  };

  // "Watch instead" / "Sit down again": one button for both. Call paint() (the returned function) on every render.
  UI.seatButton = function (btn, party, after) {
    btn.type = 'button';
    function paint() {
      var v = party.view(), txt = Party.t(v.seated ? 'party.watch' : 'party.sit');
      if (btn.textContent !== txt) btn.textContent = txt;
      btn.hidden = !v.me;
    }
    btn.onclick = function () { var v = party.view(); if (v.seated) party.watch(); else party.sit(); if (after) after(); };
    paint();
    return paint;
  };

  // THE STRIP. In a meeting on a phone a shared app first shows as a strip about 137 px high. The game cannot be
  // played in that, so the kit covers it with one plain summary: whose turn, the time left, the one thing this
  // player has to do, and how to get the whole game. The game itself stays underneath, untouched, so nothing
  // typed or drawn is lost when the person opens it full screen. Call UI.strip(...) on every render:
  //   UI.strip({ who: 'Ada is drawing', todo: 'Guess what it is', msLeft: 31000, msTotal: 60000,
  //              choice: [{ label: 'Yes', onTap }, { label: 'No', onTap }] })      // choice is optional, two buttons at most
  //   open: false   leaves out the line about full screen: for a game that is played in the strip, beside the faces
  var strip = null, stripRing = null, stripSig = '';
  UI.isStrip = function () { return (root.innerHeight || 999) <= 200; };
  function stripLayout() { if (doc && doc.documentElement) doc.documentElement.classList.toggle('pk-strip-on', UI.isStrip()); }
  if (root.addEventListener && doc) { root.addEventListener('resize', stripLayout); stripLayout(); }
  UI.strip = function (o) {
    if (!doc || !doc.body) return;
    o = o || {};
    if (!strip) {
      strip = el('div', 'pk-strip'); strip.setAttribute('role', 'region');
      strip.innerHTML = '<span class="pk-strip-ring"></span><div class="pk-strip-text"><b class="pk-strip-who"></b><span class="pk-strip-todo"></span><i class="pk-strip-open"></i></div><div class="pk-strip-choice"></div>';
      doc.body.appendChild(strip);
      stripRing = UI.ring(strip.querySelector('.pk-strip-ring'));
    }
    stripLayout();
    stripRing.set(o.msLeft || 0, o.msTotal || 0);
    var sig = [o.open === false, o.who, o.todo, (o.choice || []).map(function (c) { return c.label; }).join('|')].join('\n');
    if (sig === stripSig) { strip.__choice = o.choice; return; }
    stripSig = sig;
    strip.querySelector('.pk-strip-who').textContent = o.who || '';
    strip.querySelector('.pk-strip-todo').textContent = o.todo || '';
    strip.querySelector('.pk-strip-open').textContent = o.open === false ? '' : Party.t('party.openFull');
    var box = strip.querySelector('.pk-strip-choice'); box.innerHTML = ''; strip.__choice = o.choice;
    (o.choice || []).slice(0, 2).forEach(function (c, i) {
      var b = el('button', 'pk-btn' + (i === 0 ? ' pk-primary' : ''), c.label); b.type = 'button';
      b.onclick = function () { var cur = strip.__choice && strip.__choice[i]; if (cur && cur.onTap) cur.onTap(); };
      box.appendChild(b);
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
