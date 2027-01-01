const test = require('node:test');
const assert = require('node:assert/strict');
const { fetchJSON } = require('../bcl-tools.js');
const base = 'https://cdn.jsdelivr.net/gh/gaughanadrienne-gif/bcl-site-assets@main/data/';
const basin = 'is-big-basin-open';
const storm = 'boulder-creek-winter-storm-checklist';
for (const file of ['articles-meta', 'articles', 'search-index']) {
  test(file + ' recovers pre-review data and preserves unrelated updates', async t => {
    const url = base + file + '.json';
    const search = file === 'search-index';
    const current = { reviewedAt: '2027-01-04' };
    const unrelated = {u: '/jobs', n: 'Jobs'};
    const stale = search ? {records: [
      {u: '/around-town/'+basin, n:"Is Big Basin Open? What's Accessible in 2026"},
      {u: '/around-town/'+storm}, unrelated
    ]} : {articles: {[basin]: {reviewedAt:'2026-07-18'}, [storm]: {}, other: current, 'auto-services-boulder-creek':current}};
    const latest = search ? {records:[{u:'/around-town/'+basin,n:'Next title'},unrelated]} : {articles:{[basin]:current,[storm]:current}};
    let source = latest, edge = stale;
    const f = t.mock.method(global, 'fetch', async u => {
      if (u !== url && !source) throw Error('offline');
      return {ok:true,json: async () => u === url ? edge : source};
    });
    assert.deepEqual(await fetchJSON(url),latest);
    for (source of [stale, {}, null]) {
      const result = await fetchJSON(url);
      if (search) assert.deepEqual(result, {records:[unrelated], count:1});
      else assert.deepEqual(result.articles, {other:current, 'auto-services-boulder-creek':current});
    }
    edge = latest;
    assert.deepEqual(await fetchJSON(url),latest);
    assert.equal(f.mock.callCount(),9);
  });
}
