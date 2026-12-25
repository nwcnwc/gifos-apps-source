// A small town, put down tile by tile with the mouse.
module.exports = async (frame, page) => {
  const top = (await (await page.$('#appmount iframe')).boundingBox()).y, map = await frame.locator('#fg').boundingBox(), tools = await frame.evaluate(() => [...document.querySelectorAll('#tools > *')].length);
  const cx = map.x + map.width / 2, cy = map.y + map.height / 2; let k = 3;
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const street = i % 3 === 0 || j % 3 === 0; if (street && (i + j) % 2) continue; const id = street ? 2 : 24 + (k = (k * 7 + 5) % Math.max(1, tools - 25)); await frame.evaluate((n) => { const t = document.querySelectorAll('#tools > *')[n]; if (t) t.click(); }, id); await page.mouse.click(cx + (i - j) * 32.5, cy + (i + j) * 16.2); await page.waitForTimeout(40); }
  await page.mouse.move(5, top + 5); await page.waitForTimeout(400);
};
