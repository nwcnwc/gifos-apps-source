// Two suits, a few moves by the hint, one more row dealt.
module.exports = async (f, page, ui) => { await ui.press('2 suits'); await ui.wait(900); for (let i = 0; i < 2; i++) { await f.locator('#stock').click(); await ui.wait(900); } await ui.press('Hint'); await ui.wait(500); };
