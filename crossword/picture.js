// The Heart square, three words in and a fourth begun.
module.exports = async (frame, page) => { await frame.waitForFunction(() => window.CrosswordApp && CrosswordApp.ctrl && CrosswordApp.ctrl.model);
  await frame.evaluate(async () => { const c = CrosswordApp.ctrl, l = c.model.lightCells, w = 'HEARTEMBERABUSERE'; for (let i = 0; i < w.length; i++) { c.currentCell = l[i]; CrosswordApp.enterLetter(w[i]); await new Promise((r) => setTimeout(r, 40)); } }); await page.waitForTimeout(700); };
