// After a spin.
module.exports = async (frame, page, ui) => { await frame.click('#spin'); await ui.wait(4500); };
