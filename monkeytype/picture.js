// A quote, half typed.
module.exports = async (frame, page, ui) => { await frame.locator('#mQuote').click(); await ui.press('medium'); await ui.wait(600); const w = await frame.evaluate(() => [...document.querySelectorAll('#words .word')].slice(0, 16).map((x) => x.textContent).join(' ')); await frame.locator('#wordsInput').focus(); await ui.type(w); await ui.wait(400); };
