// The water department's duty desk: what it says and does on each day of the invented town, what a look at a street
// tap or a crew's test changes, and what closing any single pipe of the city would mean.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { cutOff } from "../src/core/backup.js";
import { checkedSite } from "../src/core/neighbours.js";
import { DIG } from "../src/core/share.js";
import { checkedWorks } from "../src/core/works.js";
import { layCity } from "../src/site/city/plan.js";
import { calmView, pipesPlan } from "../src/site/city/play.js";
import { parts, spotOn, walk } from "../src/site/city/spots.js";
import { closingPlan, deskDay, deskFacts, openDesk, pipeBefore, placeCalled, testWords } from "../src/site/desk.js";
import { waterFile, worksFile } from "../src/town/publish.mjs";
import { BUILDINGS, TOWN } from "../src/town/town.mjs";
import { LOG, WORKS } from "../src/town/works.mjs";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const city = read("../src/city/city.json");
const plan = layCity(city, read("../src/city/drawn.json"));
const address = (id) => `https://${id}.example/`;
const SITES = BUILDINGS.map((b) => checkedSite(waterFile(b, address), `${address(b.id)}water.json`));
const desk = openDesk(city, { tank: WORKS.tank, log: LOG });
const works = checkedWorks(worksFile(city, address), `${address(WORKS.id)}works.json`);
const day = (n, more) => deskDay(desk, SITES, n, more);
const job = (today, kind) => today.jobs.find((j) => j.kind === kind);
const titles = (today) => today.jobs.map((j) => j.title);
const DAYS = TOWN.days.map((d) => day(d.day));
const CLOSINGS = [...city.pipes, ...city.links].map((p) => closingPlan(desk, p.id));

/** Every text in here, wherever it stands. */
function words(value) {
  if (typeof value === "string") {
    return [value];
  }
  return value && typeof value === "object" && !(value instanceof Map) ? Object.values(value).flatMap(words) : [];
}
const spoken = ({ headline, turned, jobs = [], name, says, text = [], rows = [], table = [], marks = [] }) => words([headline, turned, name, says, text, rows, table, marks.map((m) => m.text), jobs.map(({ title, small, text: t, rows: r, tags, head, table: s, marks: m }) => [title, small, t, r, tags, head || [], s, m.map((x) => x.text)])]);

/** Every mark, line and look has its spot in the city. */
function drawable({ marks = [], bands = [], look }, what) {
  for (const m of marks) {
    const at = spotOn(plan, m.on);
    assert.ok(at && [at.x, at.y, at.z].every(Number.isFinite), `${what}: no spot for the label "${m.text}"`);
  }
  for (const b of bands) {
    const line = b.nodes ? b.nodes.map((id) => plan.node.get(id)) : b.pipe ? [parts(plan).pipe.get(b.pipe)] : walk(plan, ...b.walk);
    assert.ok(line.length && line.every(Boolean), `${what}: no place for the line ${b.key}`);
  }
  if (look && look !== "round") { // "round" alone is the view of the whole day.
    const [kind, ...rest] = look.split(":");
    for (const id of rest.join(":").split(",")) {
      assert.ok(["place", "round"].includes(kind) && plan.node.has(id) || ["pipe", "round"].includes(kind) && parts(plan).pipe.has(id), `${what}: cannot look at ${kind} "${id}"`);
    }
  }
}

// ---- the five days ----------------------------------------------------------------------------------------------

test("the desk on each of the five days", () => {
  assert.deepEqual(DAYS.map((d) => d.headline), ["No pipe is closed", "No pipe is closed", "1 leaking pipe closed", "2 leaking pipes closed", "All pipes are open again"]);
  assert.deepEqual(DAYS.map((d) => d.jobs.map((j) => j.kind)), [
    ["answers"],
    ["answers"],
    ["closed", "round", "drink", "test", "between", "asked"],
    ["answers", "closed", "round", "drink", "mended", "mended", "asked"],
    ["asked", "answers", "tank"],
  ]);
  assert.deepEqual(DAYS.map((d) => [d.shut, d.homes.dirty, d.homes.dry]), [[0, 0, 0], [0, 0, 0], [1, 2, 0], [2, 6, 46], [0, 4, 0]]);
  assert.equal(job(DAYS[2], "closed").title, "Closed: Saraswati School to Gulmohar Residency");
  assert.equal(job(DAYS[3], "answers").title, "The right pipe was closed");
  assert.equal(job(DAYS[3], "closed").title, "Closed: Lakeview Towers to Sai Krupa Society");
  assert.deepEqual(DAYS[3].jobs.filter((j) => j.kind === "mended").map((j) => j.small), ["16 m dug up, not 126", "15 m dug up, not 120"]);
  assert.equal(job(DAYS[4], "tank").title, "Green Park has to wash its own tank");
});

test("the backup supply is one click: the button says what it does, and the click changes only that", () => {
  const before = deskDay(openDesk(city, { tank: WORKS.tank, log: { ...LOG, approved: {} } }), SITES, 3);
  assert.deepEqual(before.start, { homes: 118, by: "greenpark", into: "gulmohar" });
  assert.deepEqual([before.jobs[0].kind, before.jobs[0].small, before.level], ["start", "118 homes wait for one click", "alarm"]);
  assert.deepEqual([before.shut, before.approved, before.homes.dry], [1, undefined, 118], "the valves have closed without it");
  assert.equal(job(before, "round"), undefined);
  assert.doesNotMatch(job(before, "drink").text.join(" "), /No backup pipe reaches/);
  drawable(before, "before the click");
  before.jobs.forEach((j) => drawable(j, j.title));
  spoken(before).forEach((text) => assert.doesNotMatch(text, /undefined|NaN|null/, text));
  const after = DAYS[2];
  assert.deepEqual([after.start, after.approved, after.homes.dry], [null, "06:18", 0]);
  assert.match(job(after, "round").text[0], /started it at 06:18 with one click/);
  assert.deepEqual(DAYS.map((d) => d.start), [null, null, null, null, null], "nothing else ever waits for a click");
});

test("the desk shows how each website came to its answer, and who has not pressed yet", () => {
  const { small, table } = job(DAYS[2], "asked");
  assert.equal(small, "Its website asked the other 7, and 6 have answered");
  const say = Object.fromEntries(table.map(([name, how]) => [name, how]));
  assert.equal(say["Shanti Kunj"], "Clean, its homes answered yesterday");
  assert.equal(say["Lakeview Towers"], "Dirty, secretary asked at 06:10, pressed at 06:14");
  assert.equal(say["Gulmohar Residency"], "Dirty, a home reported it at 06:10");
  assert.equal(say["Saraswati School"], "Nothing yet, closed until 08:00, so nobody can look");
  const open = SITES.map((s) => (["lakeview", "palm"].includes(s.id) ? { ...s, days: s.days.map((d) => (d.day === 3 ? { ...d, dirty: 0, clean: 0, pipeTap: undefined, looked: undefined } : d)) } : s));
  const waiting = deskDay(desk, open, 3);
  assert.deepEqual([waiting.shut, waiting.jobs[0].kind, waiting.jobs[0].small], [0, "asked", "2 of 7 websites still wait for a secretary"]);
  assert.match(job(DAYS[4], "asked").title, /^Green Park reported bad water at 06:19/);
});

test("the desk shows the pipes that the taps cannot tell apart, and what an assistant's answer did to them", () => {
  const told = job(DAYS[2], "between");
  assert.equal(told.title, "Saraswati School's assistant told what happened in the street");
  assert.equal(told.small, "55% sure before, 94% after");
  assert.deepEqual(told.rows, [["Saraswati School", "Day 1: a drain broke, on the side of Gulmohar Residency"]]);
  assert.deepEqual(told.table, [["Saraswati School to Gulmohar Residency", "55%, now 94%", true], ["Shanti Kunj to Saraswati School", "43%, now 6%", false]]);
  assert.match(job(DAYS[2], "closed").text[0], /The taps alone left 55% for it, and what Saraswati School's assistant told settled it/);
  const quiet = SITES.map((s) => ({ ...s, days: s.days.map(({ told: _, ...d }) => d) }));
  const before = deskDay(desk, quiet, 3);
  assert.deepEqual([before.shut, before.level, before.headline], [0, "care", "Two pipes are possible, so no valve moves yet"]);
  assert.deepEqual([before.jobs[0].kind, before.jobs[0].small], ["between", "55% and 43%. A valve needs 90%"]);
  assert.match(before.jobs[0].text[0], /The books at Saraswati School and Shanti Kunj may tell/);
  assert.deepEqual(before.marks.map((m) => m.text), ["55%", "43%"]);
  drawable(before, "two pipes");
  before.jobs.forEach((j) => drawable(j, j.title));
  spoken(before).forEach((text) => assert.doesNotMatch(text, /undefined|NaN|null/, text));
});

test("the desk says the same as the file the department publishes", () => {
  for (const d of DAYS) {
    const published = works.days.find((x) => x.day === d.day);
    assert.equal(d.shut, published.closed.length, `day ${d.day}`);
    assert.equal(d.turned, published.turned, `day ${d.day}`);
    assert.equal(d.approved, published.approved, `day ${d.day}`);
    assert.deepEqual(d.jobs.filter((j) => j.kind === "drink").flatMap((j) => j.table.map(([name]) => name)).sort(), Object.entries(published.buildings).filter(([, b]) => b.from?.length || b.tanker).map(([id]) => BUILDINGS.find((b) => b.id === id).name).sort(), `day ${d.day}: who gets drinking water`);
    assert.deepEqual(d.jobs.filter((j) => j.kind === "mended").map((j) => j.pipe), published.repaired.map((p) => `${p.from}>${p.to}`), `day ${d.day}: what was replaced`);
  }
});

test("every number is finished and every label, line and look has its spot", () => {
  for (const d of DAYS) {
    drawable(d, `day ${d.day}`);
    d.jobs.forEach((j) => drawable(j, `day ${d.day}, ${j.title}`));
    assert.equal(new Set(d.jobs.map((j) => j.id)).size, d.jobs.length, `day ${d.day}: two jobs with one id`);
  }
  CLOSINGS.forEach((c) => drawable(c, c.name));
  for (const text of [...DAYS, ...CLOSINGS].flatMap(spoken)) {
    assert.doesNotMatch(text, /undefined|NaN|null|Infinity|\[object|^\s*$|\b1 (homes|metres|minutes|buildings)\b|—/, text);
  }
});

// ---- what somebody writes down ------------------------------------------------------------------------------------

/** Two mornings on which mostly the homes of Gulmohar say dirty, and nobody has looked at a tap at the gate. */
const TWO = {
  1: { shanti: [0, 2], vidyalaya: [0, 2], gulmohar: [1, 2], lakeview: [0, 1], palm: [0, 1], greenpark: [0, 1] },
  2: { shanti: [0, 3], vidyalaya: [0, 3], gulmohar: [3, 1], lakeview: [1, 1], saikrupa: [0, 1], palm: [0, 2], greenpark: [0, 2] },
};
const only = SITES.map((s) => ({ ...s, days: s.days.map((d) => { const [dirty, clean] = TWO[d.day]?.[s.id] ?? [0, 0]; return { day: d.day, dirty, clean }; }) }));
const second = (taps = {}) => deskDay(openDesk(city, { tank: WORKS.tank, log: { ...LOG, approved: {} } }), only, 2, { taps });

test("two dirty street taps close the pipe, and one alone does not", () => {
  assert.equal(job(second(), "look").ask, "gulmohar");
  const first = second({ gulmohar: "dirty" });
  assert.equal(first.shut, 0);
  assert.equal(job(first, "look").ask, "lakeview");
  assert.deepEqual(titles(second({ gulmohar: "dirty", lakeview: "dirty" })).slice(0, 2), ["Water can come round by Green Park", "Closed: Saraswati School to Gulmohar Residency"]);
});

test("a clean street tap means the building's own tank, and no valve moves", () => {
  const today = second({ gulmohar: "clean" });
  assert.equal(today.shut, 0);
  assert.ok(titles(today).includes("Gulmohar Residency has to wash its own tank"));
  assert.equal(job(today, "look"), undefined);
});

test("each test halves what is left of the closed pipe, until it can be dug up", () => {
  const pipe = "vidyalaya>gulmohar";
  const seen = [[], [true], [true, true], [true, true, false]].map((results) => job(day(3, { tests: { [pipe]: results } }), "test").test);
  assert.deepEqual(seen.map((t) => t.next && Math.round(t.next)), [63, 32, 16, null]);
  assert.deepEqual([seen[3].from, seen[3].to].map(Math.round), [16, 32]);
  assert.equal(job(day(3, { tests: { [pipe]: [true, true, false] } }), "test").title, "Crew: dig up 16 m, not 126");
  // Whatever the crew sees, a leak between the two last tests is never missed, and what is left is short.
  for (let k = 0; k < 8; k += 1) {
    const results = [0, 1, 2].map((bit) => Boolean(k & (1 << bit)));
    const t = job(day(3, { tests: { [pipe]: results } }), "test").test;
    assert.ok(t.to - t.from <= DIG && t.to > t.from, `${results}: ${t.from} to ${t.to}`);
  }
});

// ---- when a website is silent ----------------------------------------------------------------------------------------

test("without any one building's file the desk still works, and closes no wrong pipe", () => {
  for (const missing of SITES) {
    for (const { day: n } of TOWN.days) {
      const today = deskDay(desk, SITES.filter((s) => s !== missing), n);
      for (const text of spoken(today)) {
        assert.doesNotMatch(text, /undefined|NaN|null/, `without ${missing.id}, day ${n}: ${text}`);
      }
      for (const j of today.jobs.filter((x) => x.kind === "closed")) {
        const [before, after] = j.pipe.split(">");
        // The leak itself, or the two pipes around the silent building, which nobody can tell apart.
        assert.ok(["vidyalaya>gulmohar", "lakeview>saikrupa"].includes(j.pipe) || [before, after].includes(missing.id), `without ${missing.id}, day ${n}: closed ${j.pipe}`);
      }
    }
  }
  const alone = deskDay(desk, [], 3);
  assert.equal(alone.shut, 0);
  assert.deepEqual(titles(alone), ["No pipe is closed"]);
});

// ---- closing one pipe for work ----------------------------------------------------------------------------------------------

test("the plan for closing any pipe says how many homes stay dry, as the calculation does", () => {
  for (const p of city.pipes) {
    const c = CLOSINGS.find((x) => x.pipe === p.id);
    const cut = cutOff(desk.all, p.id);
    const homes = (ids) => ids.reduce((n, id) => n + desk.all.at.get(id).homes, 0);
    assert.equal(c.without, homes(cut.dry), c.name);
    assert.equal(c.homes, homes(cut.piece.places) + cut.groups.reduce((n, g) => n + homes(g.places), 0), c.name);
    assert.equal(c.level, c.without ? "careful" : "none");
  }
  const all = CLOSINGS.filter((c) => !c.spare);
  assert.equal(all.filter((c) => !c.without).length, pipesPlan(desk.all, city.better).can, "as many pipes can be closed as the page says");
  assert.equal(all.find((c) => c.pipe === "shanti>palm").says, "All 36 homes behind it still get water");
});

test("a building's name in somebody's words finds the building and the pipe before it", () => {
  assert.equal(placeCalled(desk, "palm grove").id, "palm");
  assert.equal(placeCalled(desk, "the Gulmohar Residency building").id, "gulmohar");
  assert.equal(placeCalled(desk, "Gulmohar").id, "gulmohar");
  assert.equal(placeCalled(desk, "nowhere house"), null);
  assert.equal(placeCalled(desk, "  "), null);
  assert.equal(pipeBefore(desk, "palm"), "shanti>palm");
  assert.equal(pipeBefore(desk, "tankroad"), null);
});

// ---- new pipes ------------------------------------------------------------------------------------------------------------------

test("money buys the new pipes and valves in the order that helps most, and never costs more than there is", () => {
  const paying = (more) => pipesPlan(desk.all, city.better, { price: 2500, valve: 40000, ...more });
  const all = paying({ built: 99 });
  assert.equal(all.can, city.pipes.length, "with all of them any one pipe can be closed");
  assert.equal(all.cost, city.better.reduce((n, p) => n + p.metres * 2500 + 80000, 0) + 9 * 40000);
  let last = -1;
  for (const money of [0, 200000, 1000000, 2000000, 4000000, 1e8]) {
    const some = paying({ money });
    assert.ok(some.cost <= money || !money, `${some.cost} of ${money}`);
    assert.ok(some.can >= last);
    last = some.can;
  }
  assert.equal(calmView(desk.all).red.length, 0);
});

test("the assistant reads finished sentences, short enough for one answer", () => {
  for (const d of DAYS) {
    const facts = deskFacts(d, { silent: ["Palm Grove"] });
    assert.equal(facts.buildingsSay.length, 8);
    assert.deepEqual(facts.didNotAnswer, ["Palm Grove"]);
    assert.ok(JSON.stringify(facts).length < 6000, `day ${d.day}: ${JSON.stringify(facts).length} characters`);
    assert.match(facts.note, /simulated.*cannot say that water is safe/);
  }
});

test("After a pipe test the assistant gets finished sentences, and never both outcomes", () => {
  const at = { start: "Saraswati School", metres: 126, from: 0, to: 63, next: 32, tests: [{ at: 63, dirty: true }] };
  assert.deepEqual(testWords(at), { written: "The water 63 m after Saraswati School is dirty, so the leak lies before that spot.", next: "The next test is 32 m after Saraswati School. 63 m are left to search." });
  assert.match(testWords({ ...at, tests: [{ at: 63, dirty: false }] }).written, /clean, so the leak lies after that spot/);
  assert.equal(testWords({ ...at, from: 47, to: 63, next: null }).next, "Dig between 47 and 63 m after Saraswati School. The leak lies there.");
  assert.ok(!("written" in testWords({ ...at, tests: [] })));
});

test("The assistant is told in one sentence which buildings get the tanker, and how much each", () => {
  const { why } = deskFacts(DAYS[2]).onTheDesk.find((j) => j.what.startsWith("Drinking water"));
  assert.match(why, /^A tanker brings 1,280 litres to Lakeview Towers for 32 homes, 720 litres to Sai Krupa Society for 18 homes and 1,120 litres to Ashirwad Apartments for 28 homes\. No other building needs one\./);
});
