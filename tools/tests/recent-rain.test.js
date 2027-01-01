const test = require("node:test");
const assert = require("node:assert/strict");
const {alertHeadlineHTML, recentRainHTML} = require("../bcl-tools.js");
const name = "Flood Watch";
const alert = headline => alertHeadlineHTML({event:name,headline});
test("NWS headline keeps source spelling and issue and expiry text exactly once", () => {
 const tail=" issued December 31 at 2:08PM PST until January 2 at 4:00AM PST by NWS San Francisco CA";
 assert.equal(alert(name+tail),"<strong>Flood Watch</strong>"+tail);
 assert.equal(alert(" FLOOD WATCH: active "),"<strong>FLOOD WATCH</strong>: active");
 assert.equal(alert(name),"<strong>Flood Watch</strong>");
 assert.equal(alert(null),"<strong>Flood Watch</strong>");
});
test("nonmatching alert titles, partial matches and escaped text are preserved", () => {
 assert.equal(alert("Flood Watcher"),"<strong>Flood Watch</strong> Flood Watcher");
 assert.equal(alert("New details"),"<strong>Flood Watch</strong> New details");
 assert.equal(alert("Flood Watch <img> & text"),"<strong>Flood Watch</strong> &lt;img&gt; &amp; text");
 assert.equal(alertHeadlineHTML({event:"<label>"}),"<strong>&lt;label&gt;</strong>");
});
test("recent rain links point to the county and two rolling observation maps, without a fixed date", () => {
 const html=recentRainHTML();
 assert.deepEqual(Array.from(html.matchAll(/href="([^"]+)"/g),m=>m[1].replaceAll("&amp;","&")),[
   "https://santacruz.onerain.com/rain/",
   "https://www.cnrfc.noaa.gov/precipMaps.php?group=sf&hour=6&synoptic=0",
   "https://www.cnrfc.noaa.gov/precipMaps.php?group=sf&hour=24&synoptic=0"
 ]);
 assert.match(html,/Check the observation time/);
});

test("a confirmed Highway 9 closure is prominent with or without weather data", () => {
 const {statusVerdictHTML} = require("../bcl-tools.js");
 for (const alerts of [null, [], ["Flood Watch"]]) {
   const html=statusVerdictHTML(alerts, 3, 1);
   assert.match(html,/is-alert/);
   assert.match(html,/Highway 9: 1 full closure reported by Caltrans/);
   if (alerts === null) assert.match(html,/could not be checked/);
 }
 assert.doesNotMatch(statusVerdictHTML([], null, 1),/full closure/);
});
