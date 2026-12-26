// The strokes shown.
module.exports = async (frame, page, ui) => { await ui.press(/Start tracing/); await frame.click('#watchBtn'); await ui.wait(3300); };
