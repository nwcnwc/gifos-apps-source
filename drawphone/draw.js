// Touch drawing pad and the viewer for everyone else. Strokes are {c,w,p} with interleaved 0-999 coords.
// Finger or mouse. Quadratic smoothing + coalesced points so a finger does not look like a polygon.
// Completed strokes bake to a layer so the live stroke stays cheap. The viewer plays ink that arrives in
// batches as one moving line, so a drawing grows on every screen the way it was drawn.
(function (root) {
  'use strict';

  var PAPER = '#fffdf6';

  function fillPaper(ctx, w, h) {
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, w, h);
  }

  function paintOne(ctx, s, sx, sy, lwScale) {
    var p = s && s.p;
    if (!p || p.length < 2) return;
    var n = p.length;
    var w = Math.max(1.2, (s.w || 5) * lwScale);
    ctx.strokeStyle = s.c || '#111111';
    ctx.fillStyle = s.c || '#111111';
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (n < 4) {
      ctx.beginPath();
      ctx.arc(p[0] * sx, p[1] * sy, w / 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(p[0] * sx, p[1] * sy);
    var i, x, y, nx, ny;
    for (i = 2; i + 3 < n; i += 2) {
      x = p[i] * sx;
      y = p[i + 1] * sy;
      nx = p[i + 2] * sx;
      ny = p[i + 3] * sy;
      ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
    }
    ctx.lineTo(p[n - 2] * sx, p[n - 1] * sy);
    ctx.stroke();
  }

  function paintStrokes(ctx, strokes, w, h) {
    if (!ctx) return;
    ctx.save();
    fillPaper(ctx, w, h);
    var sx = w / 999, sy = h / 999, lw = w / 400;
    var i;
    for (i = 0; i < (strokes || []).length; i++) paintOne(ctx, strokes[i], sx, sy, lw);
    ctx.restore();
  }

  function DrawPad(canvas) {
    var self = this;
    this.canvas = canvas;
    this.strokes = [];
    this.before = [];      // what Undo goes back to: one entry for each finished stroke and each Clear
    this.color = '#111111';
    this.width = 7;
    this._cur = null;
    this._last = null;
    this.enabled = true;
    this._bound = [];
    this._layer = document.createElement('canvas');
    this._raf = 0;
    this._dirty = false;
    canvas.style.touchAction = 'none';
    canvas.style.msTouchAction = 'none';

    function on(el, type, fn, opts) {
      el.addEventListener(type, fn, opts || false);
      self._bound.push([el, type, fn, opts]);
    }
    function pt(t, r) {
      var x = (t.clientX - r.left) / (r.width || 1);
      var y = (t.clientY - r.top) / (r.height || 1);
      if (x < 0) x = 0; if (x > 1) x = 1;
      if (y < 0) y = 0; if (y > 1) y = 1;
      return { x: Math.round(x * 999), y: Math.round(y * 999) };
    }
    function pushPt(p) {
      if (!self._cur) return;
      var last = self._last;
      if (last) {
        var dx = p.x - last.x, dy = p.y - last.y;
        if (dx * dx + dy * dy < 4) return;
      }
      self._cur.p.push(p.x, p.y);
      self._last = p;
      self._dirty = true;
    }
    function start(ev) {
      if (!self.enabled || self._cur) return;
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      ev.preventDefault();
      try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
      var r = canvas.getBoundingClientRect();
      var p = pt(ev, r);
      // the eraser is wider than the pen of the same size: a line retraced with it leaves no outline on any screen
      self._cur = { c: self.color, w: self.width + (self.color === PAPER ? 6 + self.width / 2 : 0) | 0, p: [p.x, p.y] };
      self._last = p;
      self._dirty = true;
      self.redraw();
    }
    function move(ev) {
      if (!self._cur) return;
      ev.preventDefault();
      var r = canvas.getBoundingClientRect();
      var list = ev.getCoalescedEvents ? ev.getCoalescedEvents() : null;
      var i;
      if (list && list.length) {
        for (i = 0; i < list.length; i++) pushPt(pt(list[i], r));
      } else {
        pushPt(pt(ev, r));
      }
      if (self._dirty && !self._raf) {
        self._raf = requestAnimationFrame(function () {
          self._raf = 0;
          self.redrawLive();
        });
      }
    }
    function end(ev) {
      if (!self._cur) return;
      if (ev) ev.preventDefault();
      var r = canvas.getBoundingClientRect();
      var p = ev ? pt(ev.changedTouches && ev.changedTouches[0] ? ev.changedTouches[0] : ev, r) : self._last;
      if (p) {
        self._cur.p.push(p.x, p.y);
      }
      if (self._cur.p.length >= 2) { self.remember(); self.strokes.push(self._cur); }
      self._cur = null;
      self._last = null;
      self.bake();
      self.redraw();
      if (self.onChange) self.onChange();
    }
    on(canvas, 'pointerdown', start, { passive: false });
    on(canvas, 'pointermove', move, { passive: false });
    on(canvas, 'pointerup', end, { passive: false });
    on(canvas, 'pointercancel', end, { passive: false });
    on(canvas, 'lostpointercapture', function () { if (self._cur) end(null); });
    this.resize();
  }

  DrawPad.prototype.bake = function () {
    var layer = this._layer;
    var canvas = this.canvas;
    if (layer.width !== canvas.width || layer.height !== canvas.height) {
      layer.width = canvas.width;
      layer.height = canvas.height;
    }
    var ctx = layer.getContext('2d');
    var dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var w = canvas.clientWidth || 360, h = canvas.clientHeight || w;
    fillPaper(ctx, w, h);
    var sx = w / 999, sy = h / 999, lw = w / 400, i;
    for (i = 0; i < this.strokes.length; i++) paintOne(ctx, this.strokes[i], sx, sy, lw);
  };

  DrawPad.prototype.redrawLive = function () {
    if (!this._cur) { this.redraw(); return; }
    var canvas = this.canvas;
    var ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(this._layer, 0, 0);
    var dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var w = canvas.clientWidth || 360, h = canvas.clientHeight || w;
    paintOne(ctx, this._cur, w / 999, h / 999, w / 400);
    this._dirty = false;
  };

  DrawPad.prototype.resize = function () {
    var canvas = this.canvas;
    var cssW = canvas.clientWidth || 360;
    var cssH = canvas.clientHeight || cssW;
    var dpr = window.devicePixelRatio || 1;
    var w = Math.round(cssW * dpr), h = Math.round(cssH * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    this.bake();
    this.redraw();
  };

  DrawPad.prototype.redraw = function () {
    if (this._raf) { cancelAnimationFrame(this._raf); this._raf = 0; }
    this.bake();
    var canvas = this.canvas;
    var ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(this._layer, 0, 0);
    if (this._cur) {
      var dpr = window.devicePixelRatio || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var w = canvas.clientWidth || 360, h = canvas.clientHeight || w;
      paintOne(ctx, this._cur, w / 999, h / 999, w / 400);
    }
    this._dirty = false;
  };

  DrawPad.prototype.remember = function () { this.before.push(this.strokes.slice()); if (this.before.length > 200) this.before.shift(); };

  // The person taps Clear: Undo brings the drawing back.
  DrawPad.prototype.clear = function () {
    if (!this.strokes.length && !this._cur) return;
    if (this.strokes.length) this.remember();
    this.strokes = [];
    this._cur = null; this._last = null;
    this.redraw();
    if (this.onChange) this.onChange();
  };

  // A new sheet of paper (another turn, another word): nothing to go back to.
  DrawPad.prototype.fresh = function () {
    this.strokes = []; this.before = []; this._cur = null; this._last = null;
    this.redraw();
    if (this.onChange) this.onChange();
  };

  DrawPad.prototype.undo = function () {
    if (this._cur) { this._cur = null; this._last = null; this.redraw(); return; }
    if (!this.before.length) return;
    this.strokes = this.before.pop();
    this.redraw();
    if (this.onChange) this.onChange();
  };

  DrawPad.prototype.blank = function () {
    return this.strokes.length === 0 && !this._cur;
  };

  DrawPad.prototype.getStrokes = function () {
    return this.strokes.slice();
  };

  DrawPad.prototype.load = function (strokes, enabled) {
    this.strokes = (strokes || []).slice();
    this.before = [];
    this._cur = null;
    this.enabled = enabled !== false;
    this.redraw();
  };

  DrawPad.prototype.destroy = function () {
    var i, b;
    if (this._raf) { cancelAnimationFrame(this._raf); this._raf = 0; }
    for (i = 0; i < this._bound.length; i++) {
      b = this._bound[i];
      b[0].removeEventListener(b[1], b[2], b[3] || false);
    }
    this._bound = [];
  };

  // The viewer. set(strokes, live): the finished strokes and the one being drawn. New points of the live
  // stroke are played out over the next few frames instead of jumping in.
  function InkView(canvas) {
    this.canvas = canvas; this.done = []; this.live = null; this.shown = 0; this.sig = ''; this._raf = 0;
    this._layer = document.createElement('canvas');
  }
  InkView.prototype.size = function () {
    var c = this.canvas, w = c.clientWidth || 300, h = c.clientHeight || w, dpr = window.devicePixelRatio || 1;
    var W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; this.sig = ''; }
    if (this._layer.width !== W || this._layer.height !== H) { this._layer.width = W; this._layer.height = H; }
    return { w: w, h: h, dpr: dpr };
  };
  InkView.prototype.set = function (done, live, liveId) {
    var sig = done.length + ':' + (done.length ? done[done.length - 1].p.length : 0) + ':' + this.canvas.clientWidth;
    var z = this.size();
    if (sig !== this.sig) {
      // a stroke that was live and is now finished keeps its place on screen: no flash, no replay
      this.sig = sig; this.done = done;
      var ctx = this._layer.getContext('2d'); ctx.setTransform(z.dpr, 0, 0, z.dpr, 0, 0);
      paintStrokes(ctx, done, z.w, z.h);
    }
    if (liveId !== this.liveId) { this.liveId = liveId; this.shown = 0; }
    this.live = live || null;
    this.frame();
  };
  InkView.prototype.frame = function () {
    var self = this, z = this.size(), ctx = this.canvas.getContext('2d'), live = this.live;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this._layer, 0, 0);
    if (!live) return;
    var total = live.p.length, left = total - this.shown;
    if (left > 0) this.shown += Math.max(2, Math.ceil(left / 8 / 2) * 2);
    if (this.shown > total) this.shown = total;
    ctx.setTransform(z.dpr, 0, 0, z.dpr, 0, 0);
    paintOne(ctx, { c: live.c, w: live.w, p: live.p.slice(0, Math.max(2, this.shown)) }, z.w / 999, z.h / 999, z.w / 400);
    if (this.shown < total && !this._raf) this._raf = requestAnimationFrame(function () { self._raf = 0; self.frame(); });
  };
  // A finished drawing on any canvas, at its own size.
  function paintCanvas(canvas, strokes) {
    var w = canvas.clientWidth || canvas.width || 300, dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(w * dpr);
    var ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintStrokes(ctx, strokes || [], w, w);
  }

  // The first part of a drawing, 0..1, in the order it was drawn: a slide show grows each picture again.
  function strokePart(strokes, f) {
    if (f >= 1) return strokes;
    var total = 0, out = [], i, n;
    for (i = 0; i < strokes.length; i++) total += strokes[i].p.length + 6;
    total *= Math.max(0, f);
    for (i = 0; i < strokes.length && total > 0; i++) {
      n = strokes[i].p.length;
      if (total >= n) out.push(strokes[i]);
      else out.push({ c: strokes[i].c, w: strokes[i].w, p: strokes[i].p.slice(0, Math.max(2, Math.floor(total / 2) * 2)) });
      total -= n + 6;
    }
    return out;
  }
  root.strokePart = strokePart;
  root.InkView = InkView;
  root.paintCanvas = paintCanvas;
  root.DrawPad = DrawPad;
  root.paintStrokes = paintStrokes;
})(typeof window !== 'undefined' ? window : this);
