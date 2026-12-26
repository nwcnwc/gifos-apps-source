// Yellow on navy, passing.
module.exports = async (frame, page, ui) => { await frame.fill('#background', '#0b2545'); await frame.fill('#foreground', '#ffd166'); await ui.wait(500); };
