// Harmonics stacking up.
module.exports = async (frame, page, ui) => { for (let i = 0; i < 6; i++) { await frame.click('#nextBtn'); await ui.wait(350); } };
