const test = require("node:test");
const assert = require("node:assert/strict");
const t = require("../bcl-tools.js");
const party = {title:"Noon party",start:"2026-12-31T10:30",end:"2026-12-31T12:30"};
const concert = {title:"Evening concert",start:"2026-12-31T21:00"};
const exhibit = {title:"Exhibit",start:"2026-12-01",end:"2027-01-04",notice:"Both galleries are closed Dec. 31."};
const events = [party,concert,exhibit];
const index = events.map(e=>({t:"event",n:e.title,s:e.start.slice(0,10)+" Boulder Creek"}));
function visible(iso) {
  return t.filterCurrentSearchRecords(index,events,new Date(iso)).map(r=>r.n);
}
test("Pacific end minute retires a same-day party in search and the calendar",()=>{
  assert.equal(t.eventIsCurrentForSearch(party,new Date("2026-12-31T20:29:59Z")),true);
  assert.deepEqual(visible("2026-12-31T20:29:59Z"),["Noon party","Evening concert","Exhibit"]);
  assert.equal(t.eventIsCurrentForSearch(party,new Date("2026-12-31T20:30:00Z")),false);
  assert.deepEqual(visible("2026-12-31T20:30:00Z"),["Evening concert","Exhibit"]);
  assert.deepEqual(visible("2027-01-01T07:59:59Z"),["Evening concert","Exhibit"]);
  assert.deepEqual(visible("2027-01-01T08:00:00Z"),["Exhibit"]);
  assert.deepEqual(visible("2027-01-05T08:00:00Z"),[]);
});
test("summer uses the Pacific daylight offset and preserves date-only use",()=>{
  const event = {...party,start:"2026-07-10T10:30",end:"2026-07-10T12:30"};
  assert.equal(t.eventIsCurrentForSearch(event,new Date("2026-07-10T19:29:59Z")),true);
  assert.equal(t.eventIsCurrentForSearch(event,new Date("2026-07-10T19:30:00Z")),false);
  assert.equal(t.eventIsCurrentForSearch(event,"2026-07-10"),true);
});
test("event closure notice is tied to the exact date and title",()=>{
  assert.equal(t.eventSearchNotice(index[2],events),exhibit.notice);
  assert.equal(t.eventSearchNotice({...index[2],s:"2026-12-02 elsewhere"},events),"");
  assert.equal(t.eventSearchNotice(index[1],events),"");
  assert.equal(t.eventSearchNotice(index[2],null),"");
});
test("holiday hour label and hidden filter follow Pacific dates",()=>{
  assert.equal(t.openNowHoliday(new Date("2027-01-01T07:59:59Z")).hide,false);
  assert.equal(t.openNowHoliday(new Date("2027-01-01T08:00:00Z")).hide,true);
  const html=t.activeFilterTagsHTML({open:true,openLabel:"Within posted hours"});
  assert.match(html,/Within posted hours/);
  assert.doesNotMatch(html,/Open now/);
});
