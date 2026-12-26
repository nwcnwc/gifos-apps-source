// Three curves at once.
module.exports = async (f, page, ui) => { for (const t of ['y = 3cos(x)', 'y = x^2/6 - 4', 'x^2 + y^2 = 25']) { await ui.press('+ expression'); await f.locator('input.ex').last().click(); await ui.type(t); await ui.wait(700); } await ui.wait(800); };
