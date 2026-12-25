// A small landscape, painted stroke by stroke with the app's own brushes and colours.
module.exports = async (frame, page) => {
  const q = await frame.locator('#paper').boundingBox(), at = (x, y) => [q.x + q.width * x, q.y + q.height * y];
  const pick = async (kind, color, w) => { await frame.locator('[data-kind="' + kind + '"], [data-k="' + kind + '"]').first().click().catch(() => {}); await frame.click('#swatches button[data-color="' + color + '"]'); await frame.evaluate((w) => { const e = document.getElementById('width'); e.value = w; e.dispatchEvent(new Event('input', { bubbles: true })); }, w); };
  const line = async (pts) => { await page.mouse.move(...at(...pts[0])); await page.mouse.down(); for (const p of pts.slice(1)) await page.mouse.move(...at(...p), { steps: 6 }); await page.mouse.up(); };
  const curve = (f, a, b, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const x = a + (b - a) * i / n; return [x, f(x)]; });
  await pick('rainbow', '#FF6363', 26); await line(curve((x) => 0.5 - 0.36 * Math.sin(Math.PI * (x - 0.2) / 0.6), 0.2, 0.8));
  await pick('basic', '#F4C430', 30); for (const r of [0.012, 0.03, 0.045]) await line(Array.from({ length: 25 }, (_, i) => [0.87 + r * Math.cos(i / 4), 0.17 + 1.6 * r * Math.sin(i / 4)]));
  await pick('crayon', '#65CC8A', 32); for (const d of [0, 0.05, 0.1, 0.15, 0.2, 0.25]) await line(curve((x) => 0.66 + d + 0.05 * Math.sin(x * 9 + d * 8), 0.04, 0.96));
  await pick('basic', '#9B59B6', 14); for (const x of [0.16, 0.3, 0.62, 0.78]) await line([[x, 0.82], [x + 0.005, 0.66]]);
  await pick('stars', '#FF69B4', 24); for (const x of [0.16, 0.3, 0.62, 0.78]) await line(Array.from({ length: 13 }, (_, i) => [x + 0.03 * Math.cos(i / 2), 0.62 + 0.045 * Math.sin(i / 2)]));
  await pick('basic', '#3A59D1', 10); for (const [x, y] of [[0.4, 0.28], [0.5, 0.36], [0.57, 0.27]]) await line([[x - 0.03, y - 0.02], [x, y + 0.02], [x + 0.03, y - 0.02]]);
};
