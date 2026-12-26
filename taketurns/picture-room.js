// Four people in a round, the third turn.
module.exports = { people: ['Ada', 'Ben', 'Mia', 'Tom'], play: async (s, wait) => { await wait(1500); await s[0].press(/^Next/); await s[0].press(/^Next/); await wait(1500); return s[0]; } };
