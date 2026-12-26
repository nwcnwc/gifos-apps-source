// A weekday-morning line in plain words.
module.exports = async (frame, page, ui) => { await frame.fill('#expr', '30 8 * * 1-5'); await ui.wait(600); };
