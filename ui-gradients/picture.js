// One of the gradients.
module.exports = async (frame, page, ui) => { for (let i = 0; i < 4; i++) await frame.click('#nextBtn'); await ui.wait(700); };
