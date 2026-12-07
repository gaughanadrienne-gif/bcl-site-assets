const test = require("node:test");
const assert = require("node:assert/strict");
const t = require("../bcl-tools.js");

/* Batch D (Dec 7, 2026): one house style for times, phones and hours. */
test("clock times read as a.m., p.m., noon and midnight", () => {
  assert.equal(t.clockWords(9, 0), "9 a.m.");
  assert.equal(t.clockWords(17, 30), "5:30 p.m.");
  assert.equal(t.clockWords(12, 0), "noon");
  assert.equal(t.clockWords(0, 0), "midnight");
});

test("phones read as (831) 338-7008", () => {
  assert.equal(t.fmtPhone("831-338-0417"), "(831) 338-0417");
  assert.equal(t.fmtPhone("831.338.7008"), "(831) 338-7008");
  assert.equal(t.fmtPhone("See website"), "See website");
});

test("hours use 'to' and a.m./p.m.", () => {
  assert.equal(t.fmtHours("Daily 10am-2am"), "Daily 10 a.m. to 2 a.m.");
  assert.equal(t.fmtHours("Monday-Friday 8:00 AM-5:00 PM"), "Monday to Friday 8 a.m. to 5 p.m.");
  assert.equal(t.fmtHours("Wednesdays 12:30-5:00 p.m."), "Wednesdays 12:30 to 5 p.m.");
  assert.equal(t.fmtHours("By appointment"), "By appointment");
});

test("fmtHours never leaves a placeholder behind", () => {
  const t = require("../bcl-tools.js");
  for (const s of ["Monday to Thursday 3-9 p.m.", "Saturday 12-6 p.m.", "Sunday 1:00-6:00 p.m.", "12:30-5:00 p.m."]) {
    assert.ok(!/[{}|]/.test(t.fmtHours(s)), t.fmtHours(s));
  }
  assert.equal(t.fmtHours("Saturday 12-6 p.m."), "Saturday noon to 6 p.m.");
});
