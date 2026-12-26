// The sample, redrawn in triangles.
module.exports = async (frame, page, ui) => { await ui.press(/Try a sample/); await ui.wait(700); await frame.click('#startBtn'); await ui.wait(16000); };
