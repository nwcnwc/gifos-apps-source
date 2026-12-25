// Noise Department: what a clip is. The recording a browser gives differs from browser to browser and not every
// browser can play every kind, so a clip travels as plain sound: one channel, 16000 samples a second, four bits a
// sample (IMA ADPCM), base64 text. Three seconds are 32 KB. The first half is pure; the second half plays and
// decodes with WebAudio.
(function (root) {
  'use strict';
  var Party = root.Party, U = Party.util, ND = root.NoiseDept || (root.NoiseDept = {});
  var A = ND.sound = {};
  A.RATE = 16000; A.MAX_S = 3; A.MAX = A.RATE * A.MAX_S;
  A.MAX_TEXT = Math.ceil(A.MAX / 2 * 4 / 3) + 4;
  A.QUIET = 0.006;            // a recording that never gets louder than this is silence

  var STEP = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767];
  var MOVE = [-1, -1, -1, -1, 2, 4, 6, 8];
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function next(st, code) {
    var s = STEP[st.i], d = s >> 3;
    if (code & 4) d += s; if (code & 2) d += s >> 1; if (code & 1) d += s >> 2;
    st.p = clamp(st.p + (code & 8 ? -d : d), -32768, 32767); st.i = clamp(st.i + MOVE[code & 7], 0, 88);
    return st.p;
  }
  A.encode = function (f) {
    var st = { p: 0, i: 0 }, out = new Uint8Array(Math.ceil(f.length / 2)), k, d, s, c;
    for (k = 0; k < f.length; k++) {
      d = Math.round(clamp(f[k], -1, 1) * 32767) - st.p; s = STEP[st.i]; c = 0;
      if (d < 0) { c = 8; d = -d; }
      if (d >= s) { c |= 4; d -= s; } if (d >= s >> 1) { c |= 2; d -= s >> 1; } if (d >= s >> 2) c |= 1;
      next(st, c); out[k >> 1] |= k & 1 ? c << 4 : c;
    }
    return U.b64(out);
  };
  // Text back to sound, or null when it is not a clip.
  A.decode = function (text) {
    if (typeof text !== 'string' || !text.length || text.length > A.MAX_TEXT) return null;
    var b = U.unb64(text), st = { p: 0, i: 0 }, f, k;
    if (!b || !b.length) return null;
    f = new Float32Array(b.length * 2);
    for (k = 0; k < f.length; k++) f[k] = next(st, k & 1 ? b[k >> 1] >> 4 : b[k >> 1] & 15) / 32768;
    return f;
  };
  // A recording made ready: one channel, 16 kHz, the silence before and after cut off, three seconds at most, made
  // loud enough to hear. channels: [Float32Array]. null when there is nothing but silence.
  A.prepare = function (channels, rate) {
    var n = channels[0].length, m = new Float32Array(n), i, j, c, f, len, r = rate / A.RATE, a, e, sum, peak = 0, from, to, g, fade;
    for (c = 0; c < channels.length; c++) for (i = 0; i < n; i++) m[i] += channels[c][i] / channels.length;
    len = Math.floor(n / r); f = new Float32Array(len);
    for (i = 0; i < len; i++) {
      if (r <= 1) { a = i * r; j = Math.floor(a); f[i] = m[j] + ((j + 1 < n ? m[j + 1] : m[j]) - m[j]) * (a - j); continue; }
      a = Math.floor(i * r); e = Math.max(a + 1, Math.min(n, Math.floor((i + 1) * r))); sum = 0;
      for (j = a; j < e; j++) sum += m[j];
      f[i] = sum / (e - a);
    }
    for (i = 0; i < len; i++) if (Math.abs(f[i]) > peak) peak = Math.abs(f[i]);
    if (!(peak > A.QUIET)) return null;
    g = Math.max(A.QUIET, peak * 0.06);
    for (from = 0; from < len && Math.abs(f[from]) < g; from++);
    from = Math.max(0, from - 800);
    f = f.subarray(from, Math.min(len, from + A.MAX));
    for (to = f.length; to > 0 && Math.abs(f[to - 1]) < g; to--);
    to = Math.min(f.length, Math.max(to + 1600, 3200));
    f = new Float32Array(f.subarray(0, to)); peak = 0;
    for (i = 0; i < f.length; i++) if (Math.abs(f[i]) > peak) peak = Math.abs(f[i]);
    g = Math.min(16, 0.9 / peak); fade = Math.min(160, f.length >> 1);
    for (i = 0; i < f.length; i++) f[i] *= g * Math.min(1, i / fade, (f.length - 1 - i) / fade);
    return f;
  };
  // The outline of a clip for the drawing: n heights 0..1.
  A.peaks = function (f, n) {
    var out = [], i, j, p, w = f.length / n;
    for (i = 0; i < n; i++) { p = 0; for (j = Math.floor(i * w); j < (i + 1) * w && j < f.length; j++) if (Math.abs(f[j]) > p) p = Math.abs(f[j]); out.push(Math.round(p * 100) / 100); }
    return out;
  };

  // ---------------------------------------------------------------- in the page ----
  var ctx = null, now = null;
  function audio() {
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!ctx && AC) { try { ctx = new AC(); } catch (e) { ctx = null; } }
    return ctx;
  }
  // The bytes GifOS recorded -> { a: text, f: sound, ms }. Rejects with 'silent' or 'unreadable'.
  A.take = function (bytes) {
    var a = audio();
    if (!a) return Promise.reject(new Error('unreadable'));
    return new Promise(function (yes, no) {
      var p = a.decodeAudioData(bytes, yes, no); if (p && p.catch) p.catch(no);
    }).catch(function () { throw new Error('unreadable'); }).then(function (buf) {
      var ch = [], i, f;
      for (i = 0; i < buf.numberOfChannels; i++) ch.push(buf.getChannelData(i));
      f = A.prepare(ch, buf.sampleRate);
      if (!f) throw new Error('silent');
      return { a: A.encode(f), f: f, ms: Math.round(f.length / A.RATE * 1000) };
    });
  };
  A.stop = function () { var p = now; now = null; if (p) { try { p.src.onended = null; p.src.stop(); } catch (e) {} p.end(null); } };
  // May this device make a sound without another tap? Only after the player has tapped to play or record something here.
  A.ready = function () { return !!(ctx && ctx.state === 'running'); };
  A.plays = [];               // when the last noises began on this device, on its own clock (for tests and support)
  // Play a sound. Call it from a tap: a browser keeps silent otherwise. done(heard) is called once:
  // true when it was played, false when this device could not, null when it was stopped.
  // at: begin at this time (Date.now); when it has passed, the sound has begun already and is joined at that place.
  // tag: for A.plays.
  A.play = function (f, done, at, tag) {
    var a = audio(), me, timer, off = 0, wait = 0;
    A.stop();
    if (!a) { done(false); return; }
    function go() {
      if (now !== me) return;
      var buf, src, left;
      try {
        buf = a.createBuffer(1, f.length, A.RATE); buf.getChannelData(0).set(f);
        src = me.src = a.createBufferSource(); src.buffer = buf; src.connect(a.destination);
        src.onended = function () { me.end(true); };
        left = at ? (at - Date.now()) / 1000 : 0; wait = Math.max(0, left); off = Math.max(0, -left);      // read as late as possible
        me.t0 = a.currentTime + wait - off; me.len = buf.duration; src.start(a.currentTime + wait, off);
        A.plays.push({ tag: tag || '', at: Math.round(Date.now() + (wait - off) * 1000), ms: Math.round(buf.duration * 1000) }); if (A.plays.length > 20) A.plays.shift();
        timer = root.setTimeout(function () { me.end(true); }, (buf.duration + wait - off) * 1000 + 700);
      } catch (e) { me.end(false); }
    }
    me = now = { src: null, end: function (heard) { root.clearTimeout(timer); if (now === me) now = null; var d = done; done = null; if (d) d(heard); } };
    if (a.state === 'running') go();
    else {
      timer = root.setTimeout(function () { me.end(false); }, 2500);
      Promise.resolve(a.resume()).then(function () { root.clearTimeout(timer); go(); }, function () { me.end(false); });
    }
  };
  // How far the clip that is playing has come, 0..1; -1 when nothing plays.
  A.at = function () { return now && now.len && ctx ? clamp((ctx.currentTime - now.t0) / now.len, 0, 1) : -1; };
  A.wake = function () { var a = audio(); if (a && a.state === 'suspended') { try { a.resume(); } catch (e) {} } };
})(typeof window !== 'undefined' ? window : globalThis);
