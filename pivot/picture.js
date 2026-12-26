// The sample as a heat map.
module.exports = async (frame, page, ui) => { await frame.locator('.pvtRenderer').selectOption({ label: 'Heatmap' }); await ui.wait(700); };
