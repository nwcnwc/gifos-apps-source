// Warehouse 43, five boxes, with most of its solution played.
const DIR = { u: 'ArrowUp', d: 'ArrowDown', l: 'ArrowLeft', r: 'ArrowRight' };
module.exports = async (frame, page) => {
  const way = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'solutions.json'), 'utf8'))[42];
  const list = frame.locator('#levels'); await list.focus(); await list.selectOption({ index: 42 });   // the arrow keys must move the keeper now, not the list
  for (const c of way.slice(0, 60)) { await page.keyboard.press(DIR[c.toLowerCase()]); await page.waitForTimeout(130); }
  await page.waitForTimeout(400); const now = (await frame.evaluate(() => document.body.innerText.match(/Level \d+\s+\d+ moves/)[0])).replace(/\s+/g, ' ');
  if (now !== 'Level 43 60 moves') throw new Error('the keys did not reach the keeper: ' + now);
};
