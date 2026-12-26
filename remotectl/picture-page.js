module.exports = async ({ open, base, wait }) => { const p = await open('Ada'); await p.goto(base + '/remotectl.html'); await wait(3000); return p; };
