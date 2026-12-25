// Load the pure part of party-kit under node, for a game's test.js:
//   const Party = require('../party-kit/node.js');
// Party.sim(game, names) gives a small simulated table (several copies, one shared store, a clock you move).
globalThis.nacl = require('./nacl-fast.js');
require('./core.js');
require('./table.js');
require('./play.js');
const Party = globalThis.Party;

// A simulated room: every copy is a real Party.Table; rows cross a shared store after `lag` ms.
Party.sim = function (game, names, o) {
  o = o || {};
  const sim = { t: 1000, lag: o.lag == null ? 100 : o.lag, cols: {}, queue: [], tables: {}, seats: [], lines: [], wire: [] };
  const colsOf = [o.main || 'table'].concat(o.side || ['ink']);
  function roomFor(id) {
    return { me: { id, name: id, role: (sim.watching || []).includes(id) ? 'watcher' : 'player' }, seats: sim.seats.map((s) => ({ seat: s.id, id: s.id, name: s.id, here: s.here })),
      people: sim.seats.map((s) => ({ id: s.id, name: s.id })).concat((sim.watching || []).map((w) => ({ id: w, name: w }))) };
  }
  sim.pushRoom = function () { for (const id in sim.tables) if (!sim.tables[id].frozen) sim.tables[id].onRoom(roomFor(id)); };
  sim.deliver = function () {
    for (const id in sim.tables) {
      const tb = sim.tables[id]; if (tb.frozen) continue;
      for (const c of colsOf) if ((tb.seenV[c] || 0) !== (sim.ver[c] || 0)) { tb.seenV[c] = sim.ver[c] || 0; tb.onRows(c, Object.values(sim.cols[c] || {}).map((r) => JSON.parse(JSON.stringify(r)))); }
    }
  };
  sim.ver = {};
  sim.raw = function (col, row) { sim.queue.push({ at: sim.t + sim.lag, col, row, del: null }); };          // a write by anyone, unchecked
  sim.rawDel = function (col, id) { sim.queue.push({ at: sim.t + sim.lag, col, row: null, del: id }); };
  sim.join = function (id) {
    if (!sim.seats.some((s) => s.id === id)) sim.seats.push({ id, here: 'here' });
    const tb = new Party.Table({
      app: game.id, game, main: o.main || 'table', now: () => sim.t, rand: o.rand || Math.random,
      io: { put: (col, row) => { sim.wire.push({ by: id, col, row }); sim.raw(col, JSON.parse(JSON.stringify(row))); }, del: (col, rid) => sim.rawDel(col, rid) },
      onLine: (l) => sim.lines.push(Object.assign({ at: id }, l))
    });
    tb.seenV = {}; sim.tables[id] = tb;
    sim.pushRoom();
    return tb;
  };
  // 'Watch instead': the seat is given up, the copy stays. sit(): back at the end of the seats.
  sim.watch = function (id) { if (sim.tables[id]) sim.tables[id].resign(true); sim.seats = sim.seats.filter((s) => s.id !== id); sim.watching = (sim.watching || []).concat([id]); sim.pushRoom(); };
  sim.sit = function (id) { if (sim.tables[id]) sim.tables[id].resign(false); sim.watching = (sim.watching || []).filter((x) => x !== id); sim.seats.push({ id, here: 'here' }); sim.pushRoom(); };
  sim.leave = function (id) { sim.seats = sim.seats.filter((s) => s.id !== id); if (sim.tables[id]) sim.tables[id].stop(); delete sim.tables[id]; sim.pushRoom(); };
  sim.freeze = function (id) { sim.tables[id].frozen = true; sim.seats.find((s) => s.id === id).here = 'away'; sim.pushRoom(); };
  sim.thaw = function (id) { sim.tables[id].frozen = false; sim.seats.find((s) => s.id === id).here = 'here'; sim.tables[id].seenV = {}; sim.pushRoom(); };
  sim.reload = function (id) { sim.tables[id].stop(); delete sim.tables[id]; return sim.join(id); };
  // move the clock on by ms, in steps, delivering rows and ticking every copy
  sim.run = function (ms, step) {
    step = step || 50;
    for (let end = sim.t + ms; sim.t < end;) {
      sim.t += step;
      const due = sim.queue.filter((q) => q.at <= sim.t); sim.queue = sim.queue.filter((q) => q.at > sim.t);
      for (const q of due) { const c = sim.cols[q.col] || (sim.cols[q.col] = {}); if (q.del) delete c[q.del]; else c[q.row.id] = q.row; sim.ver[q.col] = (sim.ver[q.col] || 0) + 1; }
      sim.deliver();
      for (const id in sim.tables) if (!sim.tables[id].frozen) sim.tables[id].tick();
    }
    return sim;
  };
  sim.p = (id) => sim.tables[id];
  sim.board = (id) => sim.tables[id].view().board;
  (names || []).forEach((n) => sim.join(n));
  return sim;
};
module.exports = Party;
