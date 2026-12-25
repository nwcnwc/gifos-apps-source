// party-kit fx: short quiet sounds (WebAudio, nothing loaded) and confetti. Both honour the mute button
// and "reduce motion".
(function (root) {
  'use strict';
  var Party = root.Party, ctx = null;
  // name -> notes: [frequency Hz, start s, length s, wave, loudness]
  var TUNES = {
    tap: [[520, 0, 0.05, 'sine', 0.05]],
    pop: [[420, 0, 0.06, 'sine', 0.07], [760, 0.04, 0.07, 'sine', 0.06]],
    good: [[523, 0, 0.09, 'triangle', 0.08], [659, 0.08, 0.09, 'triangle', 0.08], [784, 0.16, 0.16, 'triangle', 0.08]],
    bad: [[220, 0, 0.14, 'sine', 0.07], [174, 0.1, 0.2, 'sine', 0.07]],
    close: [[587, 0, 0.07, 'sine', 0.06], [554, 0.07, 0.1, 'sine', 0.06]],
    tick: [[880, 0, 0.03, 'square', 0.025]],
    start: [[392, 0, 0.08, 'triangle', 0.07], [523, 0.09, 0.14, 'triangle', 0.07]],
    reveal: [[330, 0, 0.1, 'triangle', 0.07], [440, 0.1, 0.1, 'triangle', 0.07], [554, 0.2, 0.1, 'triangle', 0.07], [659, 0.3, 0.22, 'triangle', 0.08]],
    win: [[523, 0, 0.1, 'triangle', 0.08], [659, 0.1, 0.1, 'triangle', 0.08], [784, 0.2, 0.1, 'triangle', 0.08], [1047, 0.3, 0.3, 'triangle', 0.09]]
  };
  var sound = Party.sound = { muted: false, tunes: TUNES };
  function audio() {
    if (ctx) return ctx;
    var AC = root.AudioContext || root.webkitAudioContext; if (!AC) return null;
    try { ctx = new AC(); } catch (e) { ctx = null; }
    return ctx;
  }
  // Browsers only let sound start after a tap or key: wake the audio on the first one.
  if (root.addEventListener) ['pointerdown', 'keydown'].forEach(function (ev) {
    root.addEventListener(ev, function () { var a = audio(); if (a && a.state === 'suspended') { try { a.resume(); } catch (e) {} } }, { passive: true });
  });
  sound.play = function (name) {
    if (sound.muted) return;
    var notes = TUNES[name], a = ctx; if (!notes || !a || a.state !== 'running') return;
    try {
      var t0 = a.currentTime + 0.01;
      notes.forEach(function (n) {
        var o = a.createOscillator(), g = a.createGain();
        o.type = n[3]; o.frequency.value = n[0];
        g.gain.setValueAtTime(0.0001, t0 + n[1]);
        g.gain.exponentialRampToValueAtTime(n[4], t0 + n[1] + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + n[1] + n[2]);
        o.connect(g); g.connect(a.destination);
        o.start(t0 + n[1]); o.stop(t0 + n[1] + n[2] + 0.03);
      });
    } catch (e) {}
  };

  Party.reducedMotion = function () {
    try { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  };
  // Confetti over the whole app for about two seconds. o: { colors: [...], count }
  Party.confetti = function (o) {
    var doc = root.document; if (!doc || Party.reducedMotion()) return;
    o = o || {};
    var colors = o.colors || ['#ff5d5d', '#ffc94a', '#4ad6a7', '#4aa8ff', '#b07cff'], n = o.count || 90;
    var c = doc.createElement('canvas'); c.className = 'pk-confetti'; c.setAttribute('aria-hidden', 'true');
    var W = c.width = root.innerWidth, H = c.height = root.innerHeight, g = c.getContext('2d'), parts = [], i, t0 = Date.now();
    doc.body.appendChild(c);
    for (i = 0; i < n; i++) parts.push({ x: W / 2 + (Math.random() - 0.5) * W * 0.5, y: H * 0.35, vx: (Math.random() - 0.5) * 9, vy: -Math.random() * 9 - 2, s: 5 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: colors[i % colors.length] });
    (function frame() {
      var t = Date.now() - t0;
      g.clearRect(0, 0, W, H);
      parts.forEach(function (p) {
        p.vy += 0.22; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.vx *= 0.99;
        g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.globalAlpha = Math.max(0, 1 - t / 2200);
        g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.66); g.restore();
      });
      if (t < 2200) root.requestAnimationFrame(frame); else if (c.parentNode) c.parentNode.removeChild(c);
    })();
  };
})(typeof window !== 'undefined' ? window : globalThis);
