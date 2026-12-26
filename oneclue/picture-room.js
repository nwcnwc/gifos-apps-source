// Three clues are in, Ada is guessing: the screen of a friend who judges the guess.
module.exports = { people: ['Ada', 'Ben', 'Mia', 'Tom'], play: async (s, wait) => { await s[0].press(/^Start/); await wait(1500); const c = ['curved', 'returns', 'throw']; for (let i = 1; i < 4; i++) { await s[i].fill('#inp', c[i - 1]); await s[i].press('Lock it in'); } await wait(2000); return s[1]; } };
