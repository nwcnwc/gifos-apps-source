// Floors going up.
module.exports = async (frame, page, ui) => { await ui.wait(1500); await ui.tap(600, 632); await ui.wait(2500); for (let i = 0; i < 3; i++) { await ui.tap(600, 400); await ui.wait(2300); } };
