const test = require("node:test");
const assert = require("node:assert/strict");
const {buildDirectoryHTML} = require("../bcl-tools.js");
const {listings} = require("../../data/directory.json");
const {articles} = require("../../data/articles.json");

test("directory question follows the contacts and links to a published answer", () => {
  for (const row of listings) {
    const card = buildDirectoryHTML([row]);
    if (!row.ask_local) {
      assert.ok(!card.includes("bcl-dir-answer"));
      continue;
    }
    const {slug, question} = row.ask_local;
    assert.equal(articles[slug].collection, "ask-a-local");
    assert.equal(articles[slug].title, question);
    assert.equal(card.split('href="/ask-a-local/' + slug + '"').length, 2);
    assert.ok(card.indexOf("bcl-dir-answer") > card.indexOf("bcl-dir-links"));
  }
});
test("question links reject non-slug paths and escape labels", () => {
  const card = slug => buildDirectoryHTML([{name:"Shop", category:"Other", ask_local:{slug, question:"<tag>"}}]);
  assert.ok(!card("../events").includes("bcl-dir-answer"));
  assert.ok(card("local-shop").includes("&lt;tag&gt;"));
});
