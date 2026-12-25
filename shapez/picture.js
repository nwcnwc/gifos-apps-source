// A first line running: extractors on the grey circles and the red dots, belts into the hub. Placed with the mouse.
module.exports = async (frame, page) => {
  await frame.evaluate(() => { const p = SZGame.prototype, t = p.tick; p.tick = function () { window.pictureGame = this; return t.apply(this, arguments); }; }); await frame.waitForFunction(() => window.pictureGame);
  const o = await (await frame.frameElement()).boundingBox();
  const at = (x, y) => frame.evaluate(([x, y]) => { const g = window.pictureGame, r = document.getElementById('map').getBoundingClientRect(), q = g.screenPoint(x + 0.5, y + 0.5, r.width, r.height); return [r.left + q.x, r.top + q.y]; }, [x, y]).then((q) => [o.x + q[0], o.y + q[1]]);
  const plan = await frame.evaluate(() => { const g = window.pictureGame, C = []; for (let y = -9; y < 9; y++) for (let x = -9; x < 0; x++) if (g.resourceAt(x, y) === 'C') C.push([x, y]); let hub = 0; while (SZConst.isHub(hub - 1, 0)) hub--; return { C, hub, right: SZConst.DX.indexOf(1), rows: [...new Set(C.map((c) => c[1]))].filter((y) => SZConst.isHub(hub, y)) }; });
  const last = Math.max(...plan.C.map((c) => c[0])), tool = (t) => frame.click('#tools button[data-id="' + t + '"]');
  const place = async (x, y) => { const q = await at(x, y); await page.mouse.move(...q); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(80); };
  await tool('miner'); for (let i = 0; i < 4 && (await frame.evaluate(() => window.pictureGame.rot)) !== plan.right; i++) await page.keyboard.press('r');
  const mid = plan.rows; for (const y of mid) await place(last, y);
  await tool('belt'); for (const y of mid) { await page.mouse.move(...await at(last + 1, y)); await page.mouse.down(); await page.mouse.move(...await at(plan.hub, y), { steps: 24 }); await page.mouse.up(); }
  // the red dots come in from above
  const red = await frame.evaluate(() => { const g = window.pictureGame, R = []; for (let y = -9; y < 0; y++) for (let x = -3; x < 4; x++) if (g.resourceAt(x, y) === 'r' && SZConst.isHub(x, 0)) R.push([x, y]); const low = Math.max(...R.map((c) => c[1])); let top = 0; while (SZConst.isHub(0, top - 1)) top--; return { xs: R.filter((c) => c[1] === low).map((c) => c[0]), low, top, down: SZConst.DY.indexOf(1) }; });
  await tool('miner'); for (let i = 0; i < 4 && (await frame.evaluate(() => window.pictureGame.rot)) !== red.down; i++) await page.keyboard.press('r');
  for (const x of red.xs) await place(x, red.low);
  await tool('belt'); for (const x of red.xs) { await page.mouse.move(...await at(x, red.low + 1)); await page.mouse.down(); await page.mouse.move(...await at(x, red.top - 1), { steps: 24 }); await page.mouse.up(); }
  await tool('hand'); await frame.click('#btn-zoom-in'); await frame.click('#btn-zoom-in'); await page.mouse.move(o.x + 300, o.y + 560); await page.waitForTimeout(24000);
};
