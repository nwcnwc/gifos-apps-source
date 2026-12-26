// Drawing a loop around them.
module.exports = async (frame, page, ui) => { await ui.press(/Start Game/i); await ui.wait(1500); for (let t = 0; t < 34; t++) { await ui.move(600 + 170 * Math.cos(t / 4), 370 + 130 * Math.sin(t / 4)); await ui.wait(35); } };
