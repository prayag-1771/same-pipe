// The list "what happened by itself", on the recorded days and while it happens.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { checkedSite } from "../src/core/neighbours.js";
import { stepsOf } from "../src/core/steps.js";
import { follow, onDay, placeFor } from "../src/core/story.js";
import { checkedWorks, withWorks } from "../src/core/works.js";
import { morningFile, waterFile, worksFile } from "../src/town/publish.mjs";
import { BUILDINGS } from "../src/town/town.mjs";

const at = (id) => `https://${id}.example/`;
const CITY = JSON.parse(await readFile(new URL("../src/city/city.json", import.meta.url), "utf8"));
const WORKS = checkedWorks(worksFile(CITY, at), "https://waterworks.example/works.json");
const story = () => BUILDINGS.map((b) => checkedSite(waterFile(b, at), `${at(b.id)}water.json`));
/** The third morning, with some buildings' day filled in. */
const morning = (days) => BUILDINGS.map((b) => {
  const site = checkedSite(morningFile(b, 3, at), `${at(b.id)}water.json`);
  return { ...site, days: site.days.map((d) => (d.day === 3 && days[b.id] ? { ...d, ...days[b.id] } : d)) };
});
function steps(sites, me, day, works = null) {
  const town = withWorks(sites, works);
  const { trace, buildings } = follow(town, day);
  const facts = Object.fromEntries(town.map((s) => [s.id, onDay(s, day)]));
  return stepsOf({ sites: town, me, day, trace, works, place: placeFor(me, trace, facts), message: buildings[me].message });
}
const kinds = (list) => list.map((s) => s.kind);
const NOTHING = checkedWorks({ version: 1, id: "waterworks", days: [{ day: 3 }] }, "https://waterworks.example/works.json");

test("Day 3 at Gulmohar Residency: one report, five answers from records, two secretaries, one closed pipe, one click", () => {
  const list = steps(story(), "gulmohar", 3, WORKS);
  assert.deepEqual(kinds(list), ["counted", "asked", "records", "people", "found", "closed", "started", "ready"]);
  const [counted, asked, records, people, found, closed, started] = list;
  assert.deepEqual([counted.dirty, counted.at, asked.n, records.n, records.dirty.length], [1, "06:10", 7, 5, 0]);
  assert.deepEqual(people.list.map((q) => [q.id, q.says, q.looked]), [["lakeview", "dirty", "06:14"], ["palm", "clean", "06:12"]]);
  assert.deepEqual([found.from, found.to, closed.at, started.at], ["vidyalaya", "gulmohar", "06:15", "06:18"]);
  assert.ok(started.here > "06:18" && started.wash > 0);
  assert.ok(!list.some((s) => s.open === true), "on a day that is over nobody is waited for");
});

test("A building that reported nothing has no list, and on day 4 the second pipe is the one that is named", () => {
  assert.deepEqual(steps(story(), "lakeview", 3, WORKS), []);
  assert.deepEqual(steps(story(), "gulmohar", 2, WORKS), []);
  const list = steps(story(), "ashirwad", 4, WORKS);
  assert.deepEqual([list.find((s) => s.kind === "found").from, list.find((s) => s.kind === "found").to], ["lakeview", "saikrupa"]);
  assert.ok(kinds(list).includes("dry"));
});

test("While it happens: who is still asked, who has answered, and nothing is claimed too early", () => {
  const report = { dirty: 1, reported: "06:10" };
  const first = steps(morning({ gulmohar: report }), "gulmohar", 3, NOTHING);
  assert.deepEqual(kinds(first), ["counted", "asked", "records", "people", "ready"]);
  assert.deepEqual(first.find((s) => s.kind === "people").list, [{ id: "lakeview" }, { id: "palm" }]);
  const question = { by: "gulmohar", at: "06:10" };
  const asked = steps(morning({ gulmohar: report, lakeview: { question }, palm: { question, clean: 1, pipeTap: "clean", looked: "06:12" } }), "gulmohar", 3, NOTHING);
  assert.equal(asked.find((s) => s.kind === "people").open, 1);
  assert.deepEqual(asked.find((s) => s.kind === "people").list.map((q) => q.says), [undefined, "clean"]);
  assert.ok(!asked.some((s) => ["gate", "few", "found"].includes(s.kind)));
});

test("If everybody else says clear, the page asks for a look at its own gate, and then names the own tank or waits for more", () => {
  const question = { by: "gulmohar", at: "06:10" };
  const clear = { question, clean: 1, pipeTap: "clean", looked: "06:12" };
  const day = (own) => steps(morning({ gulmohar: { dirty: 1, reported: "06:10", ...own }, lakeview: clear, palm: clear }), "gulmohar", 3, NOTHING);
  assert.equal(day({}).find((s) => s.kind === "gate").open, true);
  assert.equal(day({ pipeTap: "clean" }).find((s) => s.kind === "tank").at, "gulmohar");
  assert.equal(day({ pipeTap: "dirty" }).find((s) => s.kind === "few").n, 1);
});

test("Without a water department the page still says where it enters and writes the letter, and one building alone says that it is alone", () => {
  const question = { by: "gulmohar", at: "06:10" };
  const list = steps(morning({ gulmohar: { dirty: 1, reported: "06:10" }, lakeview: { question, dirty: 1, pipeTap: "dirty", looked: "06:12" }, palm: { question } }), "gulmohar", 3);
  const found = list.find((s) => s.kind === "found");
  assert.deepEqual([found.from, found.to], [undefined, "gulmohar"]);
  assert.equal(list[list.indexOf(found) + 1].kind, "letter");
  assert.equal(list.find((s) => s.kind === "people").all, false);
  const two = steps(morning({ gulmohar: { dirty: 1, reported: "06:10" } }).filter((s) => ["gulmohar", "lakeview"].includes(s.id)), "gulmohar", 3);
  assert.equal(two.find((s) => s.kind === "people").all, true, "nobody had an answer from the last two days");
  const one = morning({ gulmohar: { dirty: 3, reported: "06:10" } }).filter((s) => s.id === "gulmohar");
  assert.deepEqual(kinds(steps(one, "gulmohar", 3)).filter((k) => !["counted", "ready"].includes(k)), ["alone"]);
});
