// The sums behind Clock: no page, no storage, so test.js can run them.
//
// One timer and one stopwatch are shared by everybody on the invite. Two devices never agree on the time of day, so
// no time of day is ever compared between them:
//   shared/timer = { rev, run, left, total }    shared/sw = { rev, run, elapsed, laps }   what was pressed, by anybody
//   beat/timer   = { rev, ms, at, n }           beat/sw   = the same                      only the owner writes it
// "ms" is how much was left (or had gone by) when the owner wrote the beat. A friend counts on from the moment it
// arrives. "at" is the owner's own time of day, and only the owner reads it back, after a reload.
(function (root) {
  'use strict';
  var DAY = 86400000, NEAR = 120, MAX_LEFT = 359999000;   // 99:59:59
  var SILENT_AFTER = 60000;   // found over for longer than this: say so, without the noise

  function num(x) { x = +x; return isFinite(x) ? x : 0; }
  function pad2(n) { n = Math.floor(n); return (n < 10 ? '0' : '') + n; }

  // A follower of one shared record. kind 'timer' counts down, 'sw' counts up. All times are this device's.
  function follower(kind) {
    var rec = null, beat = null, a = null;      // a: { rev, ms, t } = "ms" was true at t
    var behind = [];                            // how far behind me the last beats in a row were
    var known = [];                             // the last few of those: a press that was refused, or arrives twice, goes back to its own
    function set(x) { a = x; known = known.filter(function (k) { return k.rev !== x.rev; }).slice(-5); known.push(x); }
    var start = function (r) { return kind === 'timer' ? num(r.left) : num(r.elapsed); };
    var sign = kind === 'timer' ? -1 : 1;
    function at(now) { return a.ms + sign * (now - a.t); }
    return {
      // mine: I pressed it just now. owner: this is the owner's computer. first: this is what I found on opening.
      record: function (r, now, o) {
        o = o || {};
        if (!r) { rec = null; a = null; return; }
        var fresh = !rec || rec.rev !== r.rev;
        rec = r;
        if (!fresh) return;
        behind = [];
        var had = known.filter(function (k) { return k.rev === r.rev; })[0];
        if (had) { a = had; return; }
        set({ rev: r.rev, ms: start(r), t: now, sure: !r.run || !o.first || !!o.mine });
        if (beat && beat.rev === r.rev) this.beat(beat, now, o);
      },
      beat: function (b, now, o) {
        o = o || {};
        if (!b) return;
        var again = beat && beat.rev === b.rev && beat.n === b.n;
        beat = b;
        if (!rec || !rec.run || !a || b.rev !== rec.rev) return;
        if (o.owner) { if (o.first) set({ rev: b.rev, ms: num(b.ms) + sign * Math.max(0, now - num(b.at)), t: now, sure: true }); return; }
        if (again) return;
        // What was stored before I came may be old. A timer that was over then is over now; anything else waits for the next beat.
        if (o.first) { set({ rev: b.rev, ms: num(b.ms), t: now, sure: kind === 'timer' && num(b.ms) <= 0 }); return; }
        // A beat is as old as the line is slow, so it can only be behind the truth. One that is further on than I am is the better
        // one. One that is behind me was slow, unless they all are: then I am wrong (my clock was moved), and I take the best of them.
        var on = sign * (num(b.ms) - at(now));
        if (!a.sure || on > NEAR) { behind = []; set({ rev: b.rev, ms: num(b.ms), t: now, sure: true }); }
        else if (on >= -NEAR) behind = [];
        else { behind.push(on); if (behind.length >= 4) { var best = Math.max.apply(null, behind); behind = []; set({ rev: b.rev, ms: at(now) + sign * best, t: now, sure: true }); } }
      },
      ms: function (now) { return !rec || !a ? 0 : rec.run ? at(now) : a.ms; },
      sure: function () { return !rec || !rec.run || !!(a && a.sure); },
      trust: function () { if (a) a.sure = true; },
      running: function () { return !!(rec && rec.run); },
      rec: function () { return rec; },
      makeBeat: function (now, id, n) { return { id: id, rev: rec.rev, ms: Math.round(this.ms(now)), at: now, n: n }; }
    };
  }

  // ---- alarms: { id, h, m, days: [0..6] (0 = Sunday; none = once), label, on, at }
  // The next time it rings after "from", in this computer's own day (a clock change moves the ring with it).
  function nextRing(alarm, from) {
    var d = new Date(from), best = 0;
    for (var i = 0; i <= 7; i++) {
      var t = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i, alarm.h, alarm.m, 0, 0);
      if (t.getTime() <= from) continue;
      if (alarm.days && alarm.days.length && alarm.days.indexOf(t.getDay()) < 0) continue;
      best = t.getTime(); break;
    }
    return best;
  }

  function parts(ms) {
    var s = Math.floor(ms / 1000);
    return { h: Math.floor(s / 3600), m: Math.floor(s / 60) % 60, s: s % 60 };
  }
  function fmtTimer(ms) {
    var p = parts(Math.ceil(Math.max(0, ms) / 1000) * 1000);
    return (p.h ? p.h + ':' + pad2(p.m) : p.m) + ':' + pad2(p.s);
  }
  function fmtSw(ms) {
    ms = Math.max(0, Math.floor(ms));
    var p = parts(ms);
    return (p.h ? p.h + ':' : '') + pad2(p.m) + ':' + pad2(p.s) + '.' + pad2(Math.floor(ms / 10) % 100);
  }
  function clampLeft(ms) { return Math.max(0, Math.min(MAX_LEFT, Math.round(num(ms)))); }
  function sum(l) { var s = 0; for (var i = 0; i < (l || []).length; i++) s += num(l[i]); return s; }

  root.ClockLogic = { follower: follower, nextRing: nextRing, parts: parts, fmtTimer: fmtTimer, fmtSw: fmtSw, clampLeft: clampLeft, sum: sum, pad2: pad2, DAY: DAY, SILENT_AFTER: SILENT_AFTER };
})(typeof window !== 'undefined' ? window : globalThis);
