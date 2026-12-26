// The first cubes pushed down.
module.exports = async (frame, page, ui) => { await ui.press(/^Medium/); await ui.wait(700); await ui.keys('ArrowRight ArrowUp ArrowLeft ArrowDown', 350); await ui.wait(500); };
