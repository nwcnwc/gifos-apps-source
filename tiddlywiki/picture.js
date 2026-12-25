// A small notebook in use: three notes a person wrote, linked and tagged.
module.exports = async (frame, page) => { await frame.waitForFunction(() => window.$tw && $tw.rootWidget && $tw.wiki); await frame.evaluate(() => {
  const n = (title, text, tags) => $tw.wiki.addTiddler(new $tw.Tiddler($tw.wiki.getCreationFields(), { title, text, tags }, $tw.wiki.getModificationFields()));
  n('Garden plan', '!! Spring\n\n* Tomatoes by the south wall, see [[Seeds to order]]\n* Beans up the old ladder\n* Move the mint //before// it takes over\n\n|!Bed |!Now |!In May |\n|North |empty |kale |\n|South |onions |tomatoes |', ['garden']);
  n('Seeds to order', 'Tomato, kale, runner beans, sunflowers. Ask Ana what grew well: [[Garden plan]].', ['garden', 'shopping']);
  $tw.wiki.addTiddler({ title: '$:/StoryList', text: '', list: ['Garden plan', 'Seeds to order'] }); }); await page.waitForTimeout(1500); };
