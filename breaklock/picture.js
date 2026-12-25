// A practice lock with three tries drawn on the dots.
module.exports = async (frame, page) => { await frame.click('#startBtn'); await page.waitForTimeout(900);
  for (const t of [[0, 1, 2, 5], [6, 4, 1, 0], [3, 4, 5, 8]]) { const f = await frame.frameElement(), o = await f.boundingBox(), d = await frame.evaluate(() => [...document.querySelectorAll('#lockMount .lock-flashdots > *')].map((e) => { const q = e.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; }));
    const at = (i) => [o.x + d[i][0], o.y + d[i][1]]; await page.mouse.move(...at(t[0])); await page.mouse.down(); for (const i of t.slice(1)) await page.mouse.move(...at(i), { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(1300); } };
