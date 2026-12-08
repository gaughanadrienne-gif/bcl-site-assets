const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const t = require("../bcl-tools.js");

const data = JSON.parse(fs.readFileSync(path.join(__dirname, "../../data/on-this-day.json"), "utf8"));

test("day slugs round-trip for every calendar day, including Feb 29", () => {
  const keys = t.otdAllKeys();
  assert.strictEqual(keys.length, 366);
  assert.ok(keys.includes("02-29"));
  keys.forEach((k) => assert.strictEqual(t.otdParseSlug(t.otdSlug(k)), k));
  assert.strictEqual(t.otdSlug("12-07"), "december-7");
  assert.strictEqual(t.otdParseSlug("feb-29"), null);
  assert.strictEqual(t.otdParseSlug("february-29"), "02-29");
  assert.strictEqual(t.otdParseSlug("December 7"), "12-07");
  assert.strictEqual(t.otdParseSlug("12-07"), "12-07");
});

test("invalid days are rejected", () => {
  ["february-30", "april-31", "smarch-1", "13-01", "00-10", "", null, "december-0", "<script>"].forEach((s) =>
    assert.strictEqual(t.otdParseSlug(s), null, String(s)));
});

test("labels, links and years ago", () => {
  assert.strictEqual(t.otdLabel("01-05"), "January 5");
  assert.strictEqual(t.otdHref("07-04"), "/on-this-day?day=july-4");
  assert.strictEqual(t.otdYearsAgo(1922, "2026-12-07"), 104);
  assert.strictEqual(t.otdYearsAgoText(2025, "2026-01-01"), "1 year ago");
  assert.strictEqual(t.otdYearsAgoText(2026, "2026-01-01"), "");
  assert.strictEqual(t.otdKeyFromDay("2026-12-07"), "12-07");
});

test("shift wraps the year and can skip empty days", () => {
  assert.strictEqual(t.otdShift("12-31", 1), "01-01");
  assert.strictEqual(t.otdShift("01-01", -1), "12-31");
  const days = { "03-01": {}, "12-30": {} };
  assert.strictEqual(t.otdShift("12-31", 1, days), "03-01");
  assert.strictEqual(t.otdShift("03-01", -1, days), "12-30");
});

test("today panel falls forward to the next day with an entry", () => {
  const d = { days: { "12-09": { y: 1900, t: "A thing & more.", s: "Src", k: "ev" } } };
  const html = t.otdTodayHTML(d, "2026-12-07");
  assert.match(html, /On December 9 in 1900/);
  assert.match(html, /More from December 9/);
  assert.doesNotMatch(html, /On this day in/);
  assert.match(html, /A thing &amp; more\./);
  assert.match(html, /\/on-this-day\?day=december-9/);
  assert.strictEqual(t.otdTodayHTML({ days: {} }, "2026-12-07"), "");
});

test("date view escapes text and names the day", () => {
  const d = { days: { "07-04": { y: 1921, t: "<b>Crowds</b>", s: "Paper", k: "pub", u: "https://example.org/x" } } };
  const html = t.otdDayHTML(d, "07-04", "2026-12-07");
  assert.match(html, /July 4 in Boulder Creek history/);
  assert.match(html, /&lt;b&gt;Crowds&lt;\/b&gt;/);
  assert.match(html, /Reported on this day/);
  assert.match(t.otdDayHTML(d, "07-05", "2026-12-07"), /Nothing checked for July 5 yet/);
});

test("data file is well formed", () => {
  const keys = Object.keys(data.days);
  assert.ok(keys.length > 300);
  keys.forEach((k) => {
    const e = data.days[k];
    assert.ok(t.otdValidKey(k), k);
    assert.ok(Number.isInteger(e.y) && e.y > 1700 && e.y <= 2026, k);
    assert.ok(typeof e.t === "string" && e.t.length > 10, k);
    assert.ok(typeof e.s === "string" && e.s.length > 3, k);
    assert.ok(e.k === "ev" || e.k === "pub", k);
    if (e.u) assert.match(e.u, /^https:\/\//, k);
    if (e.a) assert.match(e.a[1], /^\/around-town\/[a-z0-9-]+$/, k);
    assert.ok(!/[—–]/.test(e.t + e.s), "dash in " + k);
  });
});
