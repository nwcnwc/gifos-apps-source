// party-kit play: teams, turn rotation and scores. Pure helpers on plain objects that live on the board.
(function (root) {
  'use strict';
  var Party = root.Party;

  // ---- teams: { personId: teamNumber }, teams numbered 0..k-1 ----
  var T = Party.teams = {};
  T.sizes = function (teams, k, ids) {
    var n = [], i; for (i = 0; i < k; i++) n.push(0);
    (ids || Object.keys(teams)).forEach(function (id) { if (teams[id] >= 0 && teams[id] < k) n[teams[id]]++; });
    return n;
  };
  T.members = function (teams, team, ids) { return (ids || Object.keys(teams)).filter(function (id) { return teams[id] === team; }); };
  function smallest(n) { var best = 0, i; for (i = 1; i < n.length; i++) if (n[i] < n[best]) best = i; return best; }
  // Everyone in `ids` gets a team; people who already have one keep it. New people join the smallest team.
  T.assign = function (teams, ids, k) {
    var out = {}, n;
    ids.forEach(function (id) { if (teams && teams[id] >= 0 && teams[id] < k) out[id] = teams[id]; });
    ids.forEach(function (id) { if (out[id] == null) { n = T.sizes(out, k); out[id] = smallest(n); } });
    return out;
  };
  // A person moves themselves. Always allowed; call balanced() to decide whether a game may start.
  T.move = function (teams, id, team, k) {
    var out = {}, i; for (i in teams) out[i] = teams[i];
    if (team >= 0 && team < k) out[id] = team;
    return out;
  };
  T.balanced = function (teams, k, ids) {
    var n = T.sizes(teams, k, ids), lo = Math.min.apply(null, n), hi = Math.max.apply(null, n);
    return lo >= 1 && hi - lo <= 1;
  };
  // After people left: keep only `ids`, and while team sizes differ by two or more move the person who
  // sits last in the biggest team to the smallest. Returns { teams, moved: [ids] } so the game can say so.
  T.rebalance = function (teams, ids, k) {
    var out = T.assign(teams, ids, k), moved = [], n, big, small, i, m, guard = 0;
    for (;;) {
      n = T.sizes(out, k); big = 0; small = 0;
      for (i = 1; i < k; i++) { if (n[i] > n[big]) big = i; if (n[i] < n[small]) small = i; }
      if (n[big] - n[small] < 2 || guard++ > 50) break;
      m = T.members(out, big, ids);
      out[m[m.length - 1]] = small; moved.push(m[m.length - 1]);
    }
    return { teams: out, moved: moved };
  };

  // ---- rotation: who holds the next turn. Fair with leavers and late joiners. ----
  var R = Party.rounds = {};
  // held: { id: turns held so far }. ids: who may hold now, in seat order. last: who held the last turn.
  // The next holder has held least; ties go to the first one after `last` in seat order.
  R.next = function (held, ids, last) {
    if (!ids.length) return null;
    var at = ids.indexOf(last), best = null, bestN = 0, i, id, n;
    for (i = 1; i <= ids.length; i++) {
      id = ids[(at + i + ids.length) % ids.length]; n = (held && held[id]) | 0;
      if (best === null || n < bestN) { best = id; bestN = n; }
    }
    return best;
  };
  // With teams: the teams take turns (team after lastTeam that has someone here), and inside a team the
  // member who held least goes.
  R.nextInTeams = function (held, ids, teams, k, lastTeam, last) {
    var i, team, m;
    for (i = 1; i <= k; i++) {
      team = (((lastTeam == null ? -1 : lastTeam) + i) % k + k) % k;
      m = ids.filter(function (id) { return teams[id] === team; });
      if (m.length) return R.next(held, m, last);
    }
    return null;
  };
  // A late joiner starts level with the person who held least, so they do not hold three turns in a row.
  R.catchUp = function (held, ids, newId) {
    var lo = null;
    ids.forEach(function (id) { if (id !== newId) { var n = (held[id] | 0); if (lo === null || n < lo) lo = n; } });
    held[newId] = lo === null ? 0 : lo;
    return held;
  };

  // ---- scores: { id: points } ----
  var C = Party.scores = {};
  C.add = function (scores, id, pts) { scores[id] = (scores[id] | 0) + (pts | 0); return scores; };
  // Best first, ties share a rank: [{ id, pts, rank }]. order: ids in seat order, to break ties the same way everywhere.
  C.rank = function (scores, order) {
    var ids = (order || Object.keys(scores)).filter(function (id) { return scores[id] != null; });
    var rows = ids.map(function (id, i) { return { id: id, pts: scores[id] | 0, i: i }; });
    rows.sort(function (a, b) { return (b.pts - a.pts) || (a.i - b.i); });
    rows.forEach(function (r, i) { r.rank = i > 0 && rows[i - 1].pts === r.pts ? rows[i - 1].rank : i + 1; delete r.i; });
    return rows;
  };
  // Team totals as the average of the members' points (teams of unequal size stay comparable).
  C.teams = function (scores, teams, k) {
    var out = [], i, m;
    for (i = 0; i < k; i++) {
      m = Object.keys(teams).filter(function (id) { return teams[id] === i; });
      out.push({ team: i, members: m, pts: m.length ? Math.round(m.reduce(function (s, id) { return s + (scores[id] | 0); }, 0) / m.length) : 0 });
    }
    out.sort(function (a, b) { return (b.pts - a.pts) || (a.team - b.team); });
    out.forEach(function (r, j) { r.rank = j > 0 && out[j - 1].pts === r.pts ? out[j - 1].rank : j + 1; });
    return out;
  };
})(typeof window !== 'undefined' ? window : globalThis);
