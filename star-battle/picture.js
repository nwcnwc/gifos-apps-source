// Among the red ships.
module.exports = async (frame, page, ui) => { await ui.press(/Start/); await ui.wait(400); for (let i = 0; i < 6; i++) await ui.keys('Space ' + (i % 2 ? 'ArrowUp' : 'ArrowDown'), 130); };
