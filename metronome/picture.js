// Ticking at 120.
module.exports = async (frame, page, ui) => { await frame.click('#playBtn'); await ui.wait(1300); };
