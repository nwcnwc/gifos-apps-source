// A few cards turned.
module.exports = async (frame, page, ui) => { for (let i = 0; i < 3; i++) { await ui.tap(77 * 3.5, 130); await ui.wait(400); } await ui.press(/^Hint/); await ui.wait(500); };
