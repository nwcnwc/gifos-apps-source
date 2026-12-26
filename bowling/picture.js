// The ball on the lane.
module.exports = async (frame, page, ui) => { await ui.press(/Two on this/); await frame.click('#throwBtn'); await ui.wait(900); };
