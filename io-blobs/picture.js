// Grown a little.
module.exports = async (frame, page, ui) => { for (let i = 0; i < 12; i++) { await ui.move(300 + (i * 211) % 700, 150 + (i * 137) % 450); await ui.wait(450); } };
