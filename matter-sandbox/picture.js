// A ragdoll and a few toys on the pile, the sling pulled and let go.
module.exports = async (frame, page) => { const box = await (await frame.waitForSelector('#world')).boundingBox(); const at = (x, y) => [box.x + x * box.width / 800, box.y + y * box.height / 600];
  const tap = async (tool, x, y) => { await frame.click(`[data-tool="${tool}"]`); await page.mouse.click(...at(x, y)); await page.waitForTimeout(250); };
  await tap('ragdoll', 300, 120); await tap('ball', 380, 90); await tap('ball', 700, 60); await tap('box', 340, 60); await tap('ragdoll', 690, 120); await page.waitForTimeout(700); };
