// Three in a row.
module.exports = async (frame, page, ui) => { await ui.press(/Start game/); for (const [a, b] of [[0, 0], [1, 1], [1, 0], [-1, 0], [2, -1], [0, 2]]) { await ui.tap(600 + a * 29.5, 398 + b * 29.5); await ui.wait(1200); } };
