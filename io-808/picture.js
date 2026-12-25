// A beat tapped into the step buttons.
module.exports = async (frame, page) => { const n = await frame.evaluate(() => { const b = [...document.querySelectorAll('button')].filter((x) => /^\s*(1[0-6]|[1-9])\s*$/.test(x.textContent)); for (const i of [0, 4, 8, 12, 14]) if (b[i]) b[i].click(); return b.length; }); if (n < 16) throw new Error('step buttons: ' + n); await page.waitForTimeout(600); };
