const test = require("node:test");
const assert = require("node:assert/strict");
const { fetchJSON } = require("../bcl-tools.js");
const base = "https://cdn.jsdelivr.net/gh/gaughanadrienne-gif/bcl-site-assets@main/data/";
const guide = "boulder-creek-holiday-events";
const health = "health-services-boulder-creek";
for (const [file, key, stale, safe] of [
  ["events", "events", [{start:"2026-12-24T09:00",notice:"Early bib pickup December 12"}, {start:"2026-12-20T14:00",description:"25 recipe copies"}, {title:"unrelated"}], [{title:"unrelated"}]],
  ["search-index","records", [{u:"/around-town/"+guide,s:"Checked December 9"}, {n:"Holiday Cookie Exchange Fundraiser",s:"2026-12-20 25 recipe copies"}, {n:"other"}], [{n:"other"}]],
  ["articles-meta","articles",{[guide]:{reviewedAt:"2026-12-09"},other:{}},{other:{}}],
  ["articles","articles",{[health]:{html:"bouldercreekdental.com"},other:{}},{other:{}}]
]) {
  test("recover a stale " + file + " without freezing future data", async t => {
    const url = base + file + ".json";
    const current = {[key]:safe, updated:"newer"};
    let edge = {[key]:stale}, source = current;
    const f = t.mock.method(global, "fetch", async u => {
      if (u !== url && !source) throw Error("offline");
      return {ok:true,json:async()=>u===url ? edge : source};
    });
    assert.deepEqual(await fetchJSON(url),current);
    for (source of [edge,{},null]) assert.deepEqual((await fetchJSON(url))[key],safe);
    edge = current;
    assert.deepEqual(await fetchJSON(url),current);
    assert.equal(f.mock.callCount(),9);
  });
}
