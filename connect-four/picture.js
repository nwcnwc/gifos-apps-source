// Mid-game against the computer.
module.exports = async (frame, page, ui) => { await ui.press(/Start game/); for (const c of [3, 3, 2, 4, 1]) { await ui.tap(428 + c * 43, 400); await ui.wait(1500); } };
