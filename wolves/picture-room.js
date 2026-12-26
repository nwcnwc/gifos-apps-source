// The night: one player may peek or swap.
module.exports = { people: ['Ada', 'Ben', 'Mia', 'Tom'], play: async (s, wait) => { await s[0].press(/^Deal/); await wait(2500); for (const x of s) if (/Peek at one|Swap two|Steal someone/.test(await x.frame.evaluate(() => document.body.innerText))) return x; return s[0]; } };
