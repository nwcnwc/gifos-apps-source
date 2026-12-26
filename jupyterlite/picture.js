// The welcome notebook, run.
module.exports = async (frame, page, ui) => { await frame.click('#runall'); await ui.wait(45000); };
