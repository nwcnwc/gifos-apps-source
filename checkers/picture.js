// A few moves in.
module.exports = async (frame, page, ui) => { await ui.press(/Start game/); const at = (c, r) => [376 + (c + .5) * 44.6, 147 + (r + .5) * 44.9]; for (const [a, b, c, d] of [[1, 6, 2, 5], [5, 6, 4, 5], [7, 6, 8, 5], [3, 6, 4, 5]]) { await ui.tap(...at(a, b)); await ui.tap(...at(c, d)); await ui.wait(1700); } };
