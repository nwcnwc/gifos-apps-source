// A question with three choices.
module.exports = async (frame, page, ui) => { await frame.fill('.qtext', 'Which day works for the lake?'); await ui.press(/Add choice/); const i = frame.locator('input[placeholder^="Choice"]'); for (const [n, t] of ['Friday evening', 'Saturday morning', 'Sunday after lunch'].entries()) await i.nth(n).fill(t); await ui.wait(400); };
