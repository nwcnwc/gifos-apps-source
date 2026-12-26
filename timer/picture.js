// The stopwatch runs, three laps taken.
module.exports = async (f, page, ui) => { await f.locator('#go').click(); for (const t of [2100, 1800, 2400]) { await ui.wait(t); await f.locator('#lap').click(); } await ui.wait(1300); };
