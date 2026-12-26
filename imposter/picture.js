// One phone, four names, the words dealt, the first person peeks at theirs.
module.exports = async (frame, page, ui) => {
  await ui.press('One phone');
  for (const n of ['Maya', 'Leo', 'Priya', 'Sam']) { await frame.locator('#nm').click(); await ui.type(n); await ui.keys('Enter'); }
  await ui.press('Deal the words'); await ui.wait(500);
};
