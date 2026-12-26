// Through the first pipe.
module.exports = async (frame, page, ui) => { for (let i = 0; i < 9; i++) { await ui.tap(600, 360); await ui.wait(430); } };
