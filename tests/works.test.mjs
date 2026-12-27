// The water department and the buildings' websites together, over the five days of the invented town: which pipe the
// department closes from the homes' answers alone, which way the water goes round, and what every building is told.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { waterToday, withUsualTimes } from "../src/core/arrival.js";
import { traceFacts } from "../src/core/facts.js";
import { departmentLetter, homesMessage, reasonFor } from "../src/core/messages.js";
import { checkedSite } from "../src/core/neighbours.js";
import { follow, onDay, whereItEnters } from "../src/core/story.js";
import { caretakerMessage, valveFor, valvePlan } from "../src/core/valve.js";
import { areaOf, checkedWorks, newsFor, withWorks, worksDays } from "../src/core/works.js";
import { layTown, leaking, shutValves } from "../src/site/town/plan.js";
import { modelView } from "../src/site/town/view.js";
import { WORDS } from "../src/site/words.js";
import { waterFile, worksFile } from "../src/town/publish.mjs";
import { BUILDINGS } from "../src/town/town.mjs";
import { LOG, WORKS } from "../src/town/works.mjs";

const city = JSON.parse(readFileSync(new URL("../src/city/city.json", import.meta.url), "utf8"));
const address = (id) => `https://${id}.example/`;
const RAW = BUILDINGS.map((b) => checkedSite(waterFile(b, address), `${address(b.id)}water.json`));
const net = areaOf(city, WORKS.tank);
const file = worksFile(city, address);
const works = checkedWorks(file, `${address(WORKS.id)}works.json`);
const SITES = withWorks(RAW, works);
const on = (day) => works.days.find((d) => d.day === day);
const homesOf = (id) => BUILDINGS.find((b) => b.id === id).homes;
const nameOf = (id) => { const b = BUILDINGS.find((x) => x.id === id); return { en: b?.name ?? id, hi: b?.nameHi ?? id }; };
/** Everything one building's page works out on a day. */
const pageOf = (id, day) => {
  const town = withUsualTimes(SITES, day);
  const { trace, buildings } = follow(town, day);
  const place = whereItEnters(trace);
  const news = newsFor(id, works, day);
  const water = waterToday({ sites: town, day, id, feeders: trace.feeders });
  const facts = Object.fromEntries(town.map((s) => [s.id, onDay(s, day)]));
  const plan = valvePlan({ town, place, buildings });
  return { town, trace, buildings, place, news, water, facts, plan, valve: valveFor(id, plan, buildings[id], { news, water }) };
};
const kinds = (id, day) => newsFor(id, works, day).map((n) => n.kind);

test("the department closes nothing until several buildings say dirty, and first asks for a look at the street tap", () => {
  assert.deepEqual(on(1).closed, []);
  assert.deepEqual(on(2).closed, []);
  assert.deepEqual(on(2).buildings, { gulmohar: { look: true } });
});

test("day 3: the pipe before Gulmohar is closed, and the water comes round by Green Park", () => {
  const { closed, buildings, early } = on(3);
  assert.deepEqual(closed.map((p) => [p.from, p.to, p.metres]), [["vidyalaya", "gulmohar", 126]]);
  assert.ok(closed[0].sure > 0.95, `only ${closed[0].sure} sure`);
  assert.equal(early, true, "the valves turned before the morning water reached Gulmohar");
  for (const id of ["gulmohar", "lakeview", "saikrupa", "ashirwad"]) {
    const { water } = buildings[id];
    assert.deepEqual([water.by, water.into, water.later, water.wash], ["greenpark", "gulmohar", 8, 60], id);
  }
  for (const id of ["shanti", "vidyalaya", "palm", "greenpark"]) {
    assert.equal(buildings[id]?.water, undefined, `${id} keeps its usual water`);
  }
  assert.deepEqual(buildings.greenpark.through, ["gulmohar", "lakeview", "saikrupa", "ashirwad"]);
});

test("day 4: clean water passes Lakeview, so a second leak shows behind it, and that pipe is closed too", () => {
  const { closed, buildings } = on(4);
  assert.deepEqual(closed.map((p) => [p.from, p.to, p.since]), [["vidyalaya", "gulmohar", 3], ["lakeview", "saikrupa", 4]]);
  assert.equal(buildings.saikrupa.none, true);
  assert.equal(buildings.ashirwad.none, true);
  assert.equal(buildings.gulmohar.water.by, "greenpark");
  assert.deepEqual(on(4).repaired.map((p) => [p.from, p.to, p.tests]), [["vidyalaya", "gulmohar", 3], ["lakeview", "saikrupa", 3]]);
  for (const p of on(4).repaired) {
    assert.ok(p.dug <= 16, `${p.dug} metres are dug up, of ${p.metres}`);
  }
});

test("day 5: both pipes are open again, and Green Park is told to wash its own tank instead of closing a pipe", () => {
  assert.deepEqual(on(5).closed, []);
  assert.deepEqual(on(5).buildings, { greenpark: { tank: true } });
});

test("shared water: only from buildings whose homes say clean, never more than a building has, and a tanker for the rest", () => {
  for (const day of [3, 4]) {
    const { buildings } = on(day);
    for (const [id, b] of Object.entries(buildings)) {
      const given = (b.from ?? []).reduce((n, g) => n + g.homes, 0) + (b.tanker ?? 0);
      if (b.from || b.tanker) {
        assert.equal(given, homesOf(id), `${id} on day ${day}: every home gets drinking water`);
      }
      for (const g of b.from ?? []) {
        const { dirty, clean } = onDay(RAW.find((s) => s.id === g.id), day);
        assert.ok(clean > 0 && !dirty, `${g.id} gives water on day ${day}, and its homes do not all say clean`);
        assert.deepEqual(buildings[g.id].gives.find((x) => x.id === id), { id, homes: g.homes, metres: g.metres });
      }
    }
  }
});

test("each morning is worked out without knowing the later ones", () => {
  for (let day = 1; day <= 5; day += 1) {
    const upTo = RAW.map((s) => ({ ...s, days: s.days.filter((d) => d.day <= day) }));
    assert.deepEqual(worksDays(net, upTo, day, LOG), file.days.slice(0, day), `day ${day}`);
  }
});

test("one lying building cannot close anybody's pipe", () => {
  for (const id of BUILDINGS.map((b) => b.id)) {
    const quiet = RAW.map((s) => ({ ...s, days: s.days.map((d) => ({ ...d, pipeTap: undefined, chlorine: undefined, ...(s.id === id ? { dirty: s.homes, clean: 0 } : { dirty: 0, clean: 4 }) })) }));
    assert.deepEqual(worksDays(net, quiet, 5).flatMap((d) => d.closed), [], id);
  }
});

test("the town's picture: the closed pipe stays where it was, empty, and the water runs through the backup pipe", () => {
  const drawn = (day) => {
    const { town, trace, buildings, facts, place } = pageOf("gulmohar", day);
    const view = modelView({ town, trace, buildings, facts, place, day, me: "gulmohar", name: "Motipura", words: WORDS.en, nameOf: (id) => id, usual: null, works: on(day), links: works.backup });
    return { view, plan: layTown(view.buildings, view.feeders, view) };
  };
  const pipes = (list) => list.map((p) => `${p.from} ${p.id}`).sort();
  const [two, three, four, five] = [2, 3, 4, 5].map(drawn);
  assert.deepEqual(works.backup, [{ from: "greenpark", to: "gulmohar", metres: 171 }]);
  assert.deepEqual(pipes(two.plan.still), ["greenpark gulmohar"], "the backup pipe waits");
  assert.deepEqual(pipes(three.plan.still), ["vidyalaya gulmohar"]);
  assert.ok(pipes(three.plan.pipes).includes("greenpark gulmohar"));
  assert.equal(leaking(three.plan, three.view), three.plan.still[0], "the mark stands on the closed pipe");
  const leak = leaking(four.plan, four.view);
  assert.deepEqual([leak.from, leak.id, leak.shut], ["lakeview", "saikrupa", true]);
  assert.equal(shutValves(four.plan).length, 4, "two closed pipes, two valves each");
  assert.deepEqual(four.view.buildings.filter((b) => b.dry).map((b) => b.id), ["saikrupa", "ashirwad"]);
  assert.deepEqual([shutValves(five.plan).length, pipes(five.plan.still)], [0, ["greenpark gulmohar"]]);
  // Yesterday's dirt still stands in the pipes when the clean water comes round.
  const { chance, was } = three.view.buildings.find((b) => b.id === "lakeview");
  assert.ok(chance === 0 && was > 0.9);
  for (const { plan } of [two, three, four, five]) {
    assert.deepEqual(pipes([...plan.pipes, ...plan.still]), pipes([...two.plan.pipes, ...two.plan.still]), "no street appears or goes away");
  }
});

test("a real building never gets anything from the invented department", () => {
  const live = { ...RAW[2], live: true };
  assert.equal(withWorks([live], works)[0], live);
});

test("the department's file is read field by field, and anything strange is left out", () => {
  assert.deepEqual(works.days, file.days.map((d) => ({ turned: undefined, early: false, ...d })));
  assert.equal(checkedWorks(null, "https://x.example/works.json"), null);
  assert.equal(checkedWorks({ version: 2, id: "waterworks" }, "https://x.example/works.json"), null);
  const odd = checkedWorks({
    version: 1, id: "waterworks", name: "A\u0000B".repeat(60), page: "javascript:alert(1)",
    days: [{ day: 3, turned: "25:99", closed: [{ from: "<b>", to: "x" }, { from: "a", to: "b", metres: -3, sure: 7 }], buildings: { "<img>": { none: true }, a: { water: { by: "b" }, from: [{ id: "b", homes: "many" }], tanker: 1e9 } } }],
  }, "https://x.example/works.json");
  assert.ok(odd.name.length <= 60 && !/\p{C}/u.test(odd.name));
  assert.equal(odd.page, null);
  assert.deepEqual(odd.days[0], { day: 3, turned: undefined, early: false, closed: [{ from: "a", to: "b", metres: 0, sure: 1, since: 0 }], repaired: [], buildings: { a: { tanker: 5000 } } });
});

test("every building is told what the department did, the most urgent first", () => {
  assert.deepEqual(kinds("gulmohar", 2), ["look"]);
  assert.deepEqual(kinds("gulmohar", 3), ["drink", "round"]);
  assert.deepEqual(kinds("saikrupa", 4), ["drink", "dry"]);
  assert.deepEqual(kinds("lakeview", 4), ["round", "give"]);
  assert.deepEqual(kinds("vidyalaya", 4), ["dig"]);
  assert.deepEqual(kinds("ashirwad", 5), ["repaired"]);
  assert.deepEqual(kinds("greenpark", 5), ["wash"]);
  assert.deepEqual(kinds("shanti", 5), []);
  assert.deepEqual(newsFor("gulmohar", null, 3), [], "without the department's file the page says nothing about it");
});

test("the four buildings behind the closed pipe expect today's water later, by the new way", () => {
  assert.deepEqual(["gulmohar", "lakeview", "saikrupa", "ashirwad"].map((id) => pageOf(id, 3).water).map((w) => [w.usual, w.about, w.late, w.seen.id]), [
    ["06:08", "06:16", 8, "palm"], ["06:12", "06:20", 8, "palm"], ["06:16", "06:24", 8, "palm"], ["06:21", "06:29", 8, "palm"],
  ]);
});

test("a way round is not mistaken for a late supply, nor for a new usual time", () => {
  assert.deepEqual([pageOf("palm", 4).water.about, pageOf("palm", 4).water.late], ["06:15", 9], "the whole supply is nine minutes late");
  assert.deepEqual([pageOf("gulmohar", 4).water.about, pageOf("gulmohar", 4).water.late], ["06:25", 17], "nine, and eight for the longer way");
  for (const day of [3, 4, 5]) {
    assert.deepEqual(withUsualTimes(SITES, day).map((s) => s.arrives), RAW.map((s) => s.arrives), `day ${day}`);
  }
});

test("the tank waits while the new water washes the pipes, and while no water comes", () => {
  const wash = pageOf("gulmohar", 3).valve;
  assert.deepEqual(wash, { act: "wash", by: "greenpark", wash: 60, about: "06:16", until: "07:16" });
  const dry = pageOf("ashirwad", 4).valve;
  assert.deepEqual(dry, { act: "dry", mended: true });
  assert.equal(pageOf("gulmohar", 4).valve.act, "open");
  const said = (valve, id) => ["en", "hi"].map((language) => caretakerMessage(valve, { me: id, nameOf, language }));
  for (const words of said(wash, "gulmohar")) {
    assert.ok(words.includes("07:16"));
  }
  assert.ok(said(wash, "gulmohar")[0].includes("Green Park") && said(wash, "gulmohar")[1].includes("ग्रीन पार्क"));
  assert.ok(said(dry, "ashirwad")[0].includes("no other pipe reaches us"));
});

test("a case closes only where the homes say clean, even after the department says resolved", () => {
  const four = follow(SITES, 4).buildings;
  assert.deepEqual(["gulmohar", "lakeview", "saikrupa", "ashirwad"].map((id) => four[id].case), ["closed", "closed", "reopened", "reopened"]);
  assert.equal(four.saikrupa.message, "strong");
  const five = follow(SITES, 5).buildings;
  for (const id of ["gulmohar", "lakeview", "saikrupa", "ashirwad"]) {
    assert.deepEqual(five[id], { case: "closed", message: "none" }, id);
  }
  assert.deepEqual(follow(SITES, 5).history.map((h) => h.buildings.saikrupa.case), ["none", "none", "open", "reopened", "closed"]);
});

test("the pages find the second leak themselves, on the street the department closes", () => {
  const { place } = pageOf("saikrupa", 4);
  assert.deepEqual([place.kind, place.before, place.roads[0].from], ["pipe", "saikrupa", "lakeview"]);
  assert.ok(place.sure > 0.95);
});

test("the homes read where to get drinking water, and the letter knows what is closed", () => {
  const { news, buildings, facts, place } = pageOf("gulmohar", 3);
  const why = reasonFor({ me: "gulmohar", place, facts: facts.gulmohar, level: "strong", caseState: buildings.gulmohar.case, nameOf, news });
  const [en, hi] = ["en", "hi"].map((language) => homesMessage("strong", why, language, { news, nameOf }));
  assert.match(en, /Saraswati School, 126 m away/);
  assert.match(hi, /सरस्वती विद्यालय, 126 मीटर दूर/);
  const shut = { ...on(3).closed[0], turned: on(3).turned };
  const letter = departmentLetter({ place, rows: [], roads: [], notes: [], names: (id) => nameOf(id).en, day: 3, town: "Motipura", closed: 4, shut });
  assert.match(letter, /Saraswati School to Gulmohar Residency was closed at 06:02 today/);
  assert.doesNotMatch(letter, /by tanker/);
});

test("the assistant hears what the department did, and is not told to close tanks as well", () => {
  const { town, facts, buildings, place, plan } = pageOf("gulmohar", 3);
  const all = { day: 3, town, facts, buildings, place, nameOf: (id) => nameOf(id).en, silent: [], valves: plan.list };
  assert.ok(traceFacts(all).closeTankValveBefore);
  const told = traceFacts({ ...all, department: ["Closed the pipe."] });
  assert.deepEqual([told.waterDepartment, told.closeTankValveBefore], [["Closed the pipe."], undefined]);
});
