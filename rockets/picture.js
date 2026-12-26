// Collecting stars.
module.exports = async (frame, page, ui) => { await ui.press(/^Play/); for (let i = 0; i < 9; i++) { await ui.move(300 + (i * 173) % 640, 160 + (i * 131) % 420); await ui.wait(450); } };
