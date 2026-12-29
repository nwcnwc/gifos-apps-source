// node clock/test.js : the sums behind the shared timer, the stopwatch and the alarms.
const fs = require('fs'), path = require('path'), vm = require('vm');
process.env.TZ = 'America/Los_Angeles';
const box = { Date, Math, isFinite }; box.window = box; vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'logic.js'), 'utf8'), box);
const L = box.ClockLogic;
let bad = 0;
const check = (name, ok, got) => { if (!ok) bad++; console.log((ok ? 'PASS' : 'FAIL') + ' — ' + name + (ok ? '' : '   got ' + JSON.stringify(got))); };

// Two devices whose clocks are 9 minutes apart, with a slow line.
const OFF = 540000;
{
  const owner = L.follower('timer'), pal = L.follower('timer');
  const r = { rev: 'a', run: true, left: 60000, total: 60000 };
  let t = 1e12;
  owner.record(r, t, { mine: true, owner: true });
  pal.record(r, t + OFF + 80, {});
  check('a friend sees the same time left, though the clocks differ by 9 minutes', Math.abs(owner.ms(t + 5000) - pal.ms(t + OFF + 5000)) <= 100, [owner.ms(t + 5000), pal.ms(t + OFF + 5000)]);
  check('it is over for both at the same moment', owner.ms(t + 60000) === 0 && Math.abs(pal.ms(t + OFF + 60000)) <= 100);

  // Somebody comes 40 s later: what was stored says 60 s left.
  const late = L.follower('timer');
  late.beat(owner.makeBeat(t, 'timer', 1), t + OFF + 40000, { first: true });
  late.record(r, t + OFF + 40000, { first: true });
  check('who comes late does not trust an old number', late.sure() === false);
  late.beat(owner.makeBeat(t + 41000, 'timer', 2), t + OFF + 41050, {});
  check('and has the right one at the next beat', late.sure() && Math.abs(late.ms(t + OFF + 41050) - 19000) <= 100, late.ms(t + OFF + 41050));
  const before = late.ms(t + OFF + 44000);
  late.beat(owner.makeBeat(t + 43900, 'timer', 3), t + OFF + 44000, {});
  check('a beat that agrees does not make the digits jump', late.ms(t + OFF + 44000) === before);

  // The friend pauses.
  const left = L.clampLeft(late.ms(t + OFF + 45000)), p = { rev: 'b', run: false, left, total: 60000 };
  late.record(p, t + OFF + 45000, { mine: true }); owner.record(p, t + 45100, { owner: true });
  check('a friend may pause it, and both show the same', owner.ms(t + 99000) === late.ms(t + OFF + 99000) && !owner.running(), [owner.ms(t), left]);
  late.beat(owner.makeBeat(t + 44900, 'timer', 4), t + OFF + 45050, {});
  check('a beat of the time before the pause changes nothing', late.ms(t + OFF + 45050) === left);

  // The owner closes the app and opens it 20 s later.
  const b = owner; b.record({ rev: 'c', run: true, left: 90000, total: 90000 }, t, { mine: true, owner: true });
  const kept = b.makeBeat(t, 'timer', 5), again = L.follower('timer');
  again.beat(kept, t + 20000, { first: true, owner: true }); again.record({ rev: 'c', run: true, left: 90000, total: 90000 }, t + 20000, { first: true, owner: true });
  check('the owner opens it again and it has gone on', again.sure() && again.ms(t + 20000) === 70000, again.ms(t + 20000));
  const again2 = L.follower('timer');
  again2.record({ rev: 'c', run: true, left: 90000, total: 90000 }, t + 20000, { first: true, owner: true }); again2.beat(kept, t + 20000, { first: true, owner: true });
  check('in whichever order the two are read', again2.ms(t + 20000) === 70000, again2.ms(t + 20000));
}
{
  const o = L.follower('sw'), f = L.follower('sw'), t = 1e12, r = { rev: 'x', run: true, elapsed: 1000, laps: [] };
  o.record(r, t, { mine: true, owner: true }); f.record(r, t + OFF, {});
  check('the stopwatch counts up from what it had', o.ms(t + 2500) === 3500 && f.ms(t + OFF + 2500) === 3500);
  f.record({ rev: 'x', run: true, elapsed: 1000, laps: [900] }, t + OFF + 5000, {});
  check('a lap does not move the time', f.ms(t + OFF + 5000) === 6000 && f.rec().laps.length === 1);
}
{
  const f = L.follower('timer'), t = 1e12, r = { rev: 'x', run: true, left: 60000, total: 60000 };
  f.record({ rev: '0', run: false, left: 60000, total: 60000 }, t, { first: true }); f.record(r, t, {});
  f.record({ rev: 'y', run: false, left: 50000, total: 60000 }, t + 10000, { mine: true }); f.record(r, t + 10200, {});
  check('a press the host refuses: the timer goes on as if it had never been', f.running() && f.ms(t + 20000) === 40000, f.ms(t + 20000));
}
// A slow line: every beat takes a different time to arrive. A late one can only make a friend's timer lag, so the best heard so far counts.
for (const kind of ['timer', 'sw']) {
  const o = L.follower(kind), f = L.follower(kind), t = 1e12, r = { rev: 'l', run: true, left: 120000, total: 120000, elapsed: 0, laps: [] };
  o.record(r, t, { mine: true, owner: true }); f.record(r, t + 2900, {});
  const off = [];
  [2800, 1500, 90, 2900, 2500, 1900].forEach((late, i) => { const sent = t + 3000 * (i + 1), b = o.makeBeat(sent, kind, i + 1); f.beat(b, sent + late, {}); off.push(Math.round(Math.abs(f.ms(sent + late) - o.ms(sent + late)))); });
  check(kind + ': one quick beat sets it right, and slow ones after it do not undo that', off[2] <= 150 && off[3] <= 150 && off[5] <= 150, off);
  // This device's own clock was put 60 s forward: every beat now says it is ahead. It comes back.
  let last; for (let i = 7; i < 13; i++) { const sent = t + 3000 * i; f.beat(o.makeBeat(sent, kind, i), sent + 60000 + 80, {}); last = Math.abs(f.ms(sent + 60080) - o.ms(sent + 80)); }
  check(kind + ': a device whose own clock was moved comes back in step', last <= 150, last);
}
{
  const at = (s) => new Date(s).getTime(), show = (ms) => new Date(ms).toString().slice(0, 21);
  const next = (a, s) => show(L.nextRing(a, at(s)));
  check('today, if the time is still to come', next({ h: 7, m: 30, days: [] }, '2026-12-29T07:29:59') === 'Tue Dec 29 2026 07:30', next({ h: 7, m: 30, days: [] }, '2026-12-29T07:29:59'));
  check('tomorrow, if it has just rung', next({ h: 7, m: 30, days: [] }, '2026-12-29T07:30:00') === 'Wed Dec 30 2026 07:30');
  check('weekdays only: Friday evening goes to Monday', next({ h: 7, m: 0, days: [1, 2, 3, 4, 5] }, '2027-01-01T20:00:00') === 'Mon Jan 04 2027 07:00');
  check('one day a week, just rung: a week on', next({ h: 7, m: 0, days: [2] }, '2026-12-29T07:00:00') === 'Tue Jan 05 2027 07:00');
  check('the night the clocks go forward it still rings at 7', next({ h: 7, m: 0, days: [] }, '2027-03-13T22:00:00') === 'Sun Mar 14 2027 07:00');
}
check('timer digits', L.fmtTimer(60000) === '1:00' && L.fmtTimer(59001) === '1:00' && L.fmtTimer(-5) === '0:00' && L.fmtTimer(3661000) === '1:01:01', L.fmtTimer(59001));
check('stopwatch digits', L.fmtSw(61230) === '01:01.23' && L.fmtSw(3600000) === '1:00:00.00', L.fmtSw(3600000));
check('nothing longer than 99:59:59, nothing below zero', L.clampLeft(1e12) === 359999000 && L.clampLeft(-1) === 0 && L.clampLeft('x') === 0);

console.log(bad ? '\n' + bad + ' failed' : '\nall pass');
process.exit(bad ? 1 : 0);
