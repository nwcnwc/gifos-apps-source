// A signature in blue ink, written with the mouse.
module.exports = async (frame, page) => { await frame.click('.ink[data-ink="blue"]'); const q = await frame.locator('#pad').boundingBox();
  const go = async (n, f) => { for (let i = 0; i <= n; i++) { const [x, y] = f(i / n); await page.mouse.move(q.x + q.width * x, q.y + q.height * y); if (!i) await page.mouse.down(); await page.waitForTimeout(9); } await page.mouse.up(); };
  await go(60, (t) => [0.2 + 0.07 * Math.sin(t * 7.2), 0.28 + 0.36 * t - 0.04 * Math.cos(t * 7)]);
  await go(170, (t) => [0.27 + 0.42 * t + 0.022 * Math.sin(t * 50), 0.55 - 0.085 * Math.cos(t * 50) * (1 - 0.45 * t) - 0.03 * t]);
  await go(60, (t) => [0.2 + 0.6 * t, 0.74 - 0.1 * t + 0.03 * Math.sin(t * 6)]); };
