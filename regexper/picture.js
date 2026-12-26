// A longer expression, drawn.
module.exports = async (frame, page, ui) => { await frame.fill('#regexp-input', '^(https?):\\/\\/([a-z0-9.-]+)(:\\d{2,5})?(\\/[^?#]*)?$'); await ui.press(/Display/); await ui.wait(1200); };
