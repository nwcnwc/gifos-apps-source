// Dye stirred by hand.
module.exports = async (frame, page, ui) => { for (let i = 0; i < 5; i++) await ui.drag(150 + i * 90, 600 - i * 80, 420 + i * 60, 160 + i * 70, 700 - i * 60, 420, 300 + i * 40, 250); await ui.wait(60); };
