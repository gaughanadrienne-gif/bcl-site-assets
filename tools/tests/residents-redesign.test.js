const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const t = require("../bcl-tools.js");
const feed = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "data", "articles.json"), "utf8"));

// Anchors that exist on the live /residents page (checked 2026-09-27).
const LIVE_ANCHORS = ["new-resident-checklist", "res-trash-recycling-and-green-waste", "res-water-and-power",
  "res-internet-and-cell", "res-schools-and-families", "res-everyday-places", "res-roads",
  "res-emergency-readiness", "res-permits-and-building"];
const PAGES = ["/directory", "/events", "/give-back", "/jobs", "/contact"];

test("five situation groups, each with at least four links", () => {
  assert.equal(t.RES_GROUPS.length, 5);
  for (const g of t.RES_GROUPS) assert.ok(g[2].length >= 4, g[1]);
});

test("every group link resolves to a live anchor, page, or published article", () => {
  for (const g of t.RES_GROUPS) for (const [label, href] of g[2]) {
    if (href.startsWith("#")) assert.ok(LIVE_ANCHORS.includes(href.slice(1)), `${label} -> ${href}`);
    else if (href.startsWith("/around-town/")) assert.ok(feed.articles[href.slice(13)], `${label} -> ${href}`);
    else assert.ok(PAGES.includes(href), `${label} -> ${href}`);
  }
});

test("help row routes emergencies to 911 and never replaces official sources", () => {
  const h = t.residentsHelpHTML();
  assert.match(h, /href="tel:911"/);
  assert.match(h, /pgealerts\.alerts\.pge\.com/);
  assert.match(h, /protect\.genasys\.com/);
  assert.match(h, /\/mountain-status/);
});

test("group copy follows the brand rules", () => {
  const all = t.residentsGroupsHTML() + t.residentsHelpHTML();
  assert.ok(!/\u2014/.test(all), "no em-dashes");
});

test("hidden newcomer section links go to the visible first-month checklist", () => {
  assert.equal(t.RES_RETARGET["#newcomer"], "#new-resident-checklist");
  assert.ok(LIVE_ANCHORS.includes(t.RES_RETARGET["#newcomer"].slice(1)));
});

test("a target that wraps its details opens the details inside it", () => {
  const details = { tagName: "DETAILS", open: false };
  const wrapper = { tagName: "DIV", closest: () => null, querySelector: (s) => (s === "details" ? details : null), scrollIntoView() {} };
  const saved = global.document;
  global.document = { getElementById: (id) => (id === "new-resident-checklist" ? wrapper : null) };
  try {
    t.openResidentsTarget("#new-resident-checklist");
    assert.equal(details.open, true);
  } finally { global.document = saved; }
});

test("a target inside a details still opens that details", () => {
  const details = { tagName: "DETAILS", open: false };
  const inner = { tagName: "DIV", closest: (s) => (s === "details" ? details : null), querySelector: () => null, scrollIntoView() {} };
  const saved = global.document;
  global.document = { getElementById: () => inner };
  try {
    t.openResidentsTarget("#res-roads");
    assert.equal(details.open, true);
  } finally { global.document = saved; }
});
