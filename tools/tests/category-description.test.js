const test = require('node:test');
const assert = require('node:assert/strict');
const {setCategoryDescription} = require('../bcl-tools.js');
function page(...tags) {
  return {tags, createElement: () => ({}), head: {
    querySelector: () => tags[0], appendChild: element => tags.push(element)
  }};
}
test('all ten category pages fill their blank description exactly once', () => {
  const distinct = new Set();
  for (const name of ['Mountain Living', 'Business Spotlights', 'Community Life',
    'Local News', 'Events', 'Local Guides', 'Outdoors', 'Business Overviews', 'Town & History', 'Food']) {
    const doc = page({content:' '});
    const path = '/around-town/category/' + encodeURIComponent(name);
    setCategoryDescription(doc, path.replace(/%20/g, '+'));
    const value = doc.tags[0].content;
    assert.ok(value.includes('Boulder Creek'), name);
    distinct.add(value);
    const missing = page();
    setCategoryDescription(missing, path + '/');
    setCategoryDescription(missing, path);
    assert.deepEqual(missing.tags, [{name:'description',content:value}]);
  }
  assert.equal(distinct.size, 10);
});
test('preserve native settings, other pages and malformed paths', () => {
  const existing = page({content:'Editor-approved summary'});
  setCategoryDescription(existing, '/around-town/category/Food');
  assert.equal(existing.tags[0].content, 'Editor-approved summary');
  const other = page();
  for (const path of ['/', '/around-town', '/around-town/category/constructor',
    '/around-town/category/%zz', '/around-town/category/unlisted', '/ask-a-local/category/Food']) {
    setCategoryDescription(other, path);
  }
  assert.equal(other.tags.length, 0);
});
