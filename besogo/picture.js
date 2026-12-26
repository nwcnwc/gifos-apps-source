// An opening, stones in the corners.
module.exports = async (frame, page, ui) => { await ui.press(/Start game/); for (const [a, b] of [[6, -6], [-6, 6], [6, 6], [-6, -6], [3, -7], [-7, 3], [7, 0], [0, 6]]) { await ui.tap(599 + a * 23, 416 + b * 23); await ui.wait(350); } };
