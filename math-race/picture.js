// A practice race, a few sums in; the answers are typed on the pad.
module.exports = async (frame, page) => {
  await frame.getByRole('button', { name: 'Practice' }).click(); await page.waitForTimeout(800);
  for (let i = 0; i < 6; i++) { const t = await frame.evaluate(() => document.body.innerText.match(/(-?\d+)\s*([+\u2212×x*-])\s*(-?\d+)/)); if (!t) break; const a = +t[1], b = +t[3], v = t[2] === '+' ? a + b : /[×x*]/.test(t[2]) ? a * b : a - b;
    for (const ch of String(v).replace('-', '\u2212')) { await frame.locator('#pad button[data-k="' + ch + '"]').click(); await page.waitForTimeout(90); } await page.waitForTimeout(500); }
};
