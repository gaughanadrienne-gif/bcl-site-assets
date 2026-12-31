const test = require("node:test");
const assert = require("node:assert/strict");
const t = require("../bcl-tools.js");
const now = Date.parse("2026-12-31T23:30:00Z");
const iso = minutes => new Date(now + minutes*60000).toISOString();
const feed = { type: "FeatureCollection", updated: iso(-2), features: [] };
const alert = { status: "Actual", event: "Flood Watch", messageType: "Update", expires: iso(30) };

test("only a recent, complete NWS response can report an empty list", () => {
  assert.deepEqual(t.checkedAlerts(feed, now), []);
  for (const d of [{}, {features:[]}, {...feed, updated:iso(-60)}, {...feed, updated:iso(15)},
    {...feed,features:[{}]}, {...feed,features:[{properties:{...alert,expires:iso(-1)}}]}]) {
    assert.throws(() => t.checkedAlerts(d,now));
  }
  assert.equal(t.checkedAlerts({...feed, features:[{properties:alert}]}, now)[0].properties.event, "Flood Watch");
  assert.match(t.statusVerdictHTML(["Flood Watch"], undefined), /Flood Watch/);
});

test("district feed without verifiable times and activity flags cannot imply an open highway", () => {
  const lcs = {recordTimestamp:{recordEpoch:String(now/1000)},location:{begin:{beginCounty:"Santa Cruz",beginRoute:"SR-9"}},
    closure:{code1097:{isCode1097:"true"},code1098:{isCode1098:"false"}}};
  const d = {data:[{lcs}]};
  assert.equal(t.checkedRoads(d,now),iso(0));
  assert.throws(()=>t.checkedRoads(d,now+3600000));
  for (const invalid of [{data:[]},{data:[{}]},{data:[{lcs:{...lcs,closure:{}}}]}]) {
    assert.throws(()=>t.checkedRoads(invalid,now));
  }
});

test("air model time is Pacific and invalid readings cannot be classified as good", () => {
  const d = {utc_offset_seconds:-28800,current:{us_aqi:0,time:"2026-12-31T15:00"}};
  assert.equal(t.checkedAir(d,now).at,iso(-30));
  assert.throws(()=>t.checkedAir(d,now+7200000));
  for (const us_aqi of [null, "", -1, false]) {
    assert.throws(()=>t.checkedAir({...d,current:{...d.current,us_aqi}},now));
  }
});

test("rain rejects mismatched dates, stations and partial totals", () => {
  const d = {current:{wy:2027,through:"2026-10-01",day_index:1,cumulative:[1],to_date:1,
    gaps:[],missing_days:0,normal_to_date:0}, updated:"2026-10-02",generated_at:"2026-10-02T06:50:00-07:00",
    station:{id:"USC00040673"},totals:{},band:{p50:Array(365).fill(0)}};
  assert.equal(t.checkedRain(d,d.updated),d);
  assert.throws(()=>t.checkedRain(d,"2026-09-30"));
  assert.throws(()=>t.checkedRain({...d,station:{id:"other"}},d.updated));
  for (const change of [{to_date:0},{to_date:null},{day_index:2},{wy:2026},{through:"2026-02-31"}]) {
    assert.throws(()=>t.checkedRain({...d,current:{...d.current,...change}},d.updated));
  }
});

test("new daily readings stay separate and missing reports never become zero", () => {
  const day = "2026-12-31", record = value => ({meta:{uid:2629},data:[[day,value]]});
  assert.equal(t.newerDaily(record("1.14"),day),"1.14 in");
  assert.equal(t.newerDaily(record("T"),day),"a trace of rain");
  for (const value of ["M", "S", "", null, "-1"]) assert.equal(t.newerDaily(record(value),day),"");
  assert.equal(t.newerDaily(record("1.14"),"2027-01-01"),"");
  assert.equal(t.newerDaily({...record("1.14"),meta:{uid:1}},day),"");
});

test("partial month chart and table compare the same dates and retain storm uncertainty", () => {
  const series = Array(91).fill(25.16), median = Array(365).fill(19);
  median[90] = 16.12;
  const data = {band:{p50:median,p10:median,p25:median,p75:median,p90:median},
    current:{cumulative:series,through:"2026-12-30",storms:[{start:"2026-12-29",end:"2026-12-30",
      inches:7.48,days:2,wettest_day:5.4,incomplete:true}],missing_days:0}};
  assert.match(t.rainMonthTable(data), /Through Dec 30, 2026.*?16.12 in/);
  assert.match(t.rainSeasonChart(data), /Through Dec 30, 2026: season total 25.16 in, median 16.12 in/);
  assert.match(t.rainStormsHTML(data), /may continue/);
  data.current.missing_days=1;
  assert.match(t.rainStormsHTML(data), /total incomplete/);
});
