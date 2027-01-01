const test = require('node:test');
const assert = require('node:assert/strict');
const tools = require('../bcl-tools.js');

test('home cards fill three spaces without promoting retired holiday stories or the spotlight', () => {
  const slugs = ['one', 'two', 'three', 'four', 'boulder-creek-holiday-events',
    'christmas-tree-farms-near-boulder-creek', 'shop-local-holiday-gift-guide-boulder-creek',
    'boulder-creek-stocking-stuffers-2026', 'spotlight'];
  const records = slugs.map((urlId, publishOn) => ({urlId, publishOn}));
  const get = skip => tools.homeRecentArticles(records, skip).map(x => x.urlId);
  assert.deepEqual(get(''), ['spotlight', 'four', 'three']);
  assert.deepEqual(get('spotlight'), ['four','three','two']);
  assert.deepEqual(records.map(x => x.urlId), slugs);
  assert.equal(tools.homeRecentArticles(records.slice(4,8), '').length,0);
});

test('homepage carries the same escaped closure notice as calendar search', () => {
  const row={start:'2026-12-01',end:'2027-01-05',title:'Gallery', notice:'Closed Dec. 31 & Jan. 1.'};
  assert.match(tools.homeEventRow(row,'2026-12-31'), /Closed Dec\. 31 &amp; Jan\. 1/);
  assert.doesNotMatch(tools.homeEventRow({...row,notice:'$20 admission'}),/admission/);
});
