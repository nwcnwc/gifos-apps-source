// Some moves in.
module.exports = async (frame, page, ui) => { await ui.press(/Start game/); await ui.wait(600); let n = 0; for (const [c, r] of [[2, 3], [5, 4], [3, 2], [4, 5], [2, 2], [5, 5], [2, 4], [5, 3], [2, 5], [5, 2], [1, 3], [6, 4], [3, 6], [4, 1]]) { await ui.tap(360 + (c + .5) * 61, 140 + (r + .5) * 62); await ui.wait(1300); if (++n > 7) break; } };
