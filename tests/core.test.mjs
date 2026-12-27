import assert from "node:assert/strict";
import test from "node:test";
import { readAnswer } from "../src/core/answers.js";
import { usualMinutes, waterToday, withUsualTimes } from "../src/core/arrival.js";
import { departmentLetter, homesMessage, reasonFor } from "../src/core/messages.js";
import { askAround, checkedSite, webAddress } from "../src/core/neighbours.js";
import { likelyFeeders, traceDirt } from "../src/core/pipe.js";
import { caseAfterRepair, circle, follow, onDay, placeFor, whereItEnters } from "../src/core/story.js";
import { colourAt, readStrip } from "../src/core/strip.js";
import { dirtyBelow, trials } from "../src/core/trial.js";
import { caretakerMessage, minutesLeft, valveFor, valvePlan } from "../src/core/valve.js";
import { stripPhoto } from "../src/site/strip-photo.js";
import { tryPresses } from "./sim_presses.mjs";
import { trySome } from "./sim_strip.mjs";
import { FEEDS } from "../src/town/town.mjs";
import { checkedNotes, nearBy } from "../src/core/notes.js";
import { ownFacts, stillToAsk, traceFacts } from "../src/core/facts.js";
import { WORDS } from "../src/site/words.js";
import { notesFile, waterFile } from "../src/town/publish.mjs";
import { BUILDINGS } from "../src/town/town.mjs";

const address = (id) => `https://${id}.example/`;
const FILES = Object.fromEntries(BUILDINGS.map((b) => [`${address(b.id)}water.json`, waterFile(b, address)]));
const site = (id) => checkedSite(FILES[`${address(id)}water.json`], `${address(id)}water.json`);
const TOWN_SITES = BUILDINGS.map((b) => site(b.id));
/** The town after some neighbours' assistants told what happened near them. */
const askedOf = (...ids) => TOWN_SITES.map((s) => (ids.includes(s.id) ? { ...s, asked: true, notes: checkedNotes(notesFile(BUILDINGS.find((b) => b.id === s.id)).notes) } : s));
const read = async (a) => {
  if (!FILES[a]) throw new Error("no such site");
  return structuredClone(FILES[a]);
};

test("reads Hindi, Roman Hindi and English", () => {
  const cases = [
    ["पानी पीला है और बदबू आ रही है", "dirty", "yellow", true],
    ["paani bhura aa raha hai, badbu bhi hai", "dirty", "brown", true],
    ["The water is brown and smells", "dirty", "brown", true],
    ["पानी साफ़ है", "clean", null, false],
    ["paani bilkul saaf hai, badbu nahi hai", "clean", null, false],
    ["paani saaf nahi hai", "dirty", null, false],
    ["badbu nahi hai lekin peela hai", "dirty", "yellow", false],
    ["पानी गंदा है", "dirty", null, false],
    ["no smell, clear water", "clean", null, false],
  ];
  for (const [text, water, colour, smell] of cases) {
    const got = readAnswer(text);
    assert.deepEqual([got.water, got.colour, got.smell], [water, colour, smell], text);
  }
});

test("asks instead of guessing", () => {
  for (const text of ["", "hello", "paani kab saaf aayega?", "कल मीटिंग है", "My child has fever since yesterday"]) {
    assert.equal(readAnswer(text).water, null, text);
  }
  assert.equal(readAnswer("बच्चे को दस्त हैं").ill, true);
  assert.equal(readAnswer("dast nahi hai").ill, false);
});

test("one bad sign beats good ones", () => {
  assert.equal(readAnswer("subah saaf tha, ab peela hai").water, "dirty");
});

test("the town: finds the stretch before Gulmohar on day 3", () => {
  const { trace, buildings } = follow(TOWN_SITES, 3);
  const place = whereItEnters(trace);
  assert.equal(place.kind, "pipe");
  assert.equal(place.before, "gulmohar");
  assert.ok(place.sure > 0.9, `sure ${place.sure}`);
  assert.equal(place.roads[0].from, "vidyalaya");
  assert.equal(buildings.ashirwad.message, "strong", "no complaint there yet, but it is on the pipe");
  assert.equal(onDay(site("ashirwad"), 3).dirty, 0);
  for (const id of ["shanti", "vidyalaya", "palm"]) {
    assert.equal(buildings[id].message, "none", id);
  }
});

test("the assistant must ask beside both possible pipes before it gets the numbers", () => {
  const direct = ["vidyalaya", "lakeview", "palm", "greenpark"];
  const place = whereItEnters(follow(TOWN_SITES, 3).trace);
  assert.deepEqual(stillToAsk({ place, direct, asked: new Set() }), ["vidyalaya", "palm"], "the likelier pipe comes first");
  assert.deepEqual(stillToAsk({ place, direct, asked: new Set(["vidyalaya"]) }), ["palm"]);
  assert.deepEqual(stillToAsk({ place, direct, asked: new Set(["vidyalaya", "palm"]) }), [], "nobody is asked twice");
  assert.deepEqual(stillToAsk({ place, direct: ["saikrupa"], asked: new Set() }), [], "only its own neighbours");
  assert.deepEqual(stillToAsk({ place: { ...place, roads: place.roads.slice(0, 1) }, direct, asked: new Set() }), [], "one pipe needs no asking");
  assert.deepEqual(stillToAsk({ place: whereItEnters(follow(TOWN_SITES, 1).trace), direct, asked: new Set() }), [], "one complaint is not enough to ask about");
});

test("the assistant gets the place, the counts and who to warn in short words", () => {
  const { trace, buildings } = follow(TOWN_SITES, 3);
  const facts = Object.fromEntries(TOWN_SITES.map((s) => [s.id, onDay(s, 3)]));
  const nameOf = (id) => TOWN_SITES.find((s) => s.id === id)?.name ?? "the main";
  const all = { day: 3, town: TOWN_SITES, facts, buildings, place: whereItEnters(trace), nameOf, silent: [] };
  const told = traceFacts(all);
  assert.equal(told.contaminationEnters, "in the pipe just before Gulmohar Residency");
  assert.match(told.possiblePipes[0], /^from Saraswati School, \d+%$/);
  assert.equal(told.homesSayingDirty, "Gulmohar Residency 6, Lakeview Towers 3, Sai Krupa Society 2, Green Park 1");
  assert.deepEqual(told.noAnswersYet, ["Ashirwad Apartments"]);
  assert.equal(told.neighboursSaid, undefined, "nobody was asked");
  assert.doesNotMatch(told.nowAnswer, /neighboursSaid|pointsTo/);
  assert.ok(told.tellNotToDrink.includes("Ashirwad Apartments") && !told.tellNotToDrink.includes("Saraswati School"));
  assert.ok(JSON.stringify(told).length < 1100, "short enough for a small model");
  const early = traceFacts({ day: 1, town: TOWN_SITES, facts, buildings: follow(TOWN_SITES, 1).buildings, place: whereItEnters(follow(TOWN_SITES, 1).trace), nameOf, silent: [] });
  assert.match(early.contaminationEnters, /^not known/);
  assert.equal(early.howSure, undefined);
  assert.equal(early.nowAnswer, undefined);
});

test("what the neighbours tell counts, and only the page's code says which pipe it points to", () => {
  const nameOf = (id) => TOWN_SITES.find((s) => s.id === id)?.name ?? "the main";
  const alone = whereItEnters(follow(TOWN_SITES, 3).trace);
  assert.ok(alone.roads[0].chance < 0.75 && alone.roads[1].chance > 0.25, "the numbers alone leave two pipes");
  const facts = (town, asked) => {
    const { trace, buildings } = follow(town, 3);
    return traceFacts({ day: 3, town, facts: Object.fromEntries(town.map((s) => [s.id, onDay(s, 3)])), buildings, place: whereItEnters(trace), alone, nameOf, silent: [], asked });
  };
  const settled = facts(askedOf("vidyalaya", "palm"), ["vidyalaya", "palm"]);
  assert.match(settled.pointsTo, /^the pipe from Saraswati School, 9\d%, up from \d\d% before/);
  assert.match(settled.neighboursSaid["Saraswati School"][0], /^Day 1: Road dug up outside Gate 2/);
  assert.equal(settled.neighboursSaid["Palm Grove"], "nothing happened near us");
  assert.deepEqual(Object.keys(settled).slice(-3), ["neighboursSaid", "pointsTo", "nowAnswer"], "the last words a small model reads");

  // Nobody saw anything, or nobody answered: no pipe may be blamed.
  const quiet = TOWN_SITES.map((s) => (["vidyalaya", "palm"].includes(s.id) ? { ...s, asked: true, notes: [] } : s));
  assert.match(facts(quiet, ["vidyalaya", "palm"]).pointsTo, /^both pipes are still possible: from Saraswati School, \d\d%, or from Palm Grove, \d\d%$/);
  const silent = facts(TOWN_SITES, ["vidyalaya", "palm"]);
  assert.match(silent.pointsTo, /^both pipes are still possible/);
  assert.equal(silent.neighboursSaid["Palm Grove"], "did not answer");
});

test("a building's notes stay out of its public file, and strange notes are cleaned", () => {
  for (const building of BUILDINGS) {
    const file = JSON.stringify(waterFile(building, address));
    building.notes.forEach(({ text }) => assert.ok(!file.includes(text), building.id));
  }
  const [school] = askedOf("vidyalaya").filter((s) => s.asked);
  assert.equal(ownFacts(school, 1).happenedNearUs.length, 1, "nothing from a later day");
  assert.equal(nearBy(school, 1), "drain");
  assert.equal(nearBy({ asked: true, notes: [] }, 3), "nothing");
  assert.equal(nearBy({}, 3), undefined, "nobody asked");
  assert.deepEqual(checkedNotes([{ day: 1, kind: "bomb", text: "x".repeat(5000) }, { day: "2", text: "no day" }, null, { day: 3, kind: "dug", text: "  Road\u0000 dug up " }]).map((n) => [n.day, n.kind, n.text.length]), [[1, "other", 240], [3, "dug", 12]]);
  assert.deepEqual(checkedNotes("all of them"), []);
});

test("the 250 m circle warns the wrong buildings and misses Ashirwad", () => {
  const { centre, inside } = circle(TOWN_SITES, 3);
  assert.equal(centre, "gulmohar");
  assert.ok(!inside.includes("ashirwad"));
  for (const id of ["shanti", "vidyalaya", "palm", "greenpark"]) {
    assert.ok(inside.includes(id), id);
  }
});

test("one complaint is not an alarm", () => {
  const { trace, buildings } = follow(TOWN_SITES, 1);
  assert.equal(trace.alarm, false);
  assert.ok(Object.values(buildings).every((b) => b.message !== "strong"));
  assert.equal(whereItEnters(trace).kind, "none");
});

test("a repair claim does not end a warning, residents do", () => {
  const four = follow(TOWN_SITES, 4).buildings;
  assert.equal(four.gulmohar.case, "reopened");
  assert.equal(four.gulmohar.message, "strong");
  assert.equal(four.saikrupa.message, "strong");
  const five = follow(TOWN_SITES, 5).buildings;
  for (const id of ["gulmohar", "lakeview", "saikrupa", "ashirwad"]) {
    assert.deepEqual(five[id], { case: "closed", message: "none" }, id);
  }
});

test("the record keeps every day as it was", () => {
  const { history } = follow(TOWN_SITES, 5);
  assert.deepEqual(history.map((h) => [h.day, h.buildings.gulmohar.case]), [[1, "none"], [2, "open"], [3, "open"], [4, "reopened"], [5, "closed"]]);
});

test("silence never closes a case", () => {
  assert.equal(caseAfterRepair({ dirty: 0, clean: 0 }), "asking");
  assert.equal(caseAfterRepair({ dirty: 0, clean: 2 }), "asking");
  assert.equal(caseAfterRepair({ dirty: 0, clean: 3 }), "closed");
  assert.equal(caseAfterRepair({ dirty: 1, clean: 30 }), "reopened");
});

test("one building with a dirty tank does not frighten the street", () => {
  const { trace, buildings } = follow(TOWN_SITES, 5);
  const place = whereItEnters(trace);
  assert.deepEqual([place.kind, place.before], ["tank", "greenpark"]);
  assert.deepEqual(Object.keys(buildings).filter((id) => buildings[id].message !== "none"), ["greenpark"]);
});

test("one lying site cannot move the leak", () => {
  for (const [dirty, clean] of [[500, 0], [0, 500]]) {
    const sites = TOWN_SITES.map((s) => (s.id === "greenpark"
      ? { ...s, days: s.days.map((d) => ({ ...d, dirty, clean, pipeTap: undefined })) } : s));
    const place = whereItEnters(traceDirt(sites.map((s) => onDay(s, 3))));
    const all = traceDirt(sites.map((s) => onDay(s, 3)));
    assert.ok(all.chance.gulmohar > 0.9 && all.chance.ashirwad > 0.9, `${dirty}/${clean}: ${JSON.stringify(all.chance)}`);
    assert.ok(place.before === "gulmohar" || dirty > 0, JSON.stringify(place));
  }
});

test("a known feeder beats a guess, and the same answers give the same result", () => {
  const today = TOWN_SITES.map((s) => onDay(s, 3));
  today.find((b) => b.id === "gulmohar").fedBy = "palm";
  const feeder = likelyFeeders(today).find((f) => today[f.index].id === "gulmohar");
  assert.deepEqual(feeder.choices.map((c) => [today[c.from].id, c.chance]), [["palm", 1]]);
  assert.deepEqual(traceDirt(today), traceDirt(today));
});

test("an empty town and a town with no answers are not alarms", () => {
  assert.equal(traceDirt([]).alarm, false);
  const quiet = traceDirt(TOWN_SITES.map((s) => ({ ...onDay(s, 3), dirty: 0, clean: 0 })));
  assert.equal(quiet.alarm, false);
  assert.ok(Object.values(quiet.chance).every(Number.isFinite));
});

test("a big town does not overflow", () => {
  const big = Array.from({ length: 300 }, (_, i) => ({ id: `b${i}`, x: i * 40, y: 0, minute: i, dirty: i > 100 ? 40 : 0, clean: i > 100 ? 0 : 40 }));
  const t = traceDirt(big, { maps: 60 });
  assert.ok(t.chance.b299 > 0.95 && t.chance.b50 < 0.05, `${t.chance.b299} ${t.chance.b50}`);
});

test("walks from site to site and finds the whole street", async () => {
  const { sites, silent } = await askAround(site("ashirwad"), { read });
  assert.deepEqual(sites.map((s) => s.id).sort(), BUILDINGS.map((b) => b.id).sort());
  assert.deepEqual(silent, []);
});

test("a site that is down is named, and the rest still answer", async () => {
  const { sites, silent } = await askAround(site("gulmohar"), {
    read: async (a) => (a.includes("lakeview") ? Promise.reject(new Error("down")) : read(a)),
  });
  assert.deepEqual(silent, ["https://lakeview.example/water.json"]);
  assert.ok(sites.length >= 5);
});

test("does not trust what other sites write", async () => {
  assert.equal(checkedSite(null, "https://a.example/"), null);
  assert.equal(checkedSite({ version: 1, id: "<img>", x: 0, y: 0, arrives: "06:00" }, "https://a.example/"), null);
  const odd = checkedSite({
    version: 1, id: "odd", x: 1, y: 2, arrives: "06:10", homes: 10, page: "javascript:alert(1)",
    neighbours: ["javascript:alert(1)", "data:text/html,x", "https://b.example/water.json"],
    days: [{ day: 3, dirty: 9999, clean: 9999, ill: "Mrs Rao", pipeTap: "maybe" }],
  }, "https://a.example/water.json");
  assert.equal(odd.page, null);
  assert.deepEqual(odd.neighbours, ["https://b.example/water.json"]);
  assert.deepEqual([odd.days[0].dirty, odd.days[0].clean, odd.days[0].ill, odd.days[0].pipeTap], [10, 0, "none", undefined]);
  assert.equal(webAddress("https://user:pw@a.example/", "https://a.example/"), null);
  const twin = { ...FILES["https://palm.example/water.json"], id: "gulmohar" };
  const { sites, silent } = await askAround(site("gulmohar"), { read: async (a) => (a.includes("palm") ? twin : read(a)) });
  assert.equal(sites.filter((s) => s.id === "gulmohar").length, 1);
  assert.ok(silent.includes("https://palm.example/water.json"));
});

/** Everything about one day, with the plan for the valves. */
const storyOf = (sites, day) => {
  const { trace, buildings } = follow(sites, day);
  const place = whereItEnters(trace);
  return { trace, buildings, place, plan: valvePlan({ town: sites, place, buildings }) };
};
test("in the replay every place is carried by a building before it that reported clean water", () => {
  for (let day = 1; day <= 5; day += 1) {
    const sites = withUsualTimes(TOWN_SITES, day);
    const { trace } = follow(sites, day);
    const facts = Object.fromEntries(sites.map((s) => [s.id, onDay(s, day)]));
    for (const { id } of sites) {
      const { heard, ...place } = placeFor(id, trace, facts);
      assert.equal(heard, place.kind === "none" ? undefined : true, `day ${day}, ${id}`);
      assert.deepEqual(place, whereItEnters(trace));
    }
  }
});

/** The town after one building dipped a chlorine strip on `day`. */
const withStrip = (id, day, chlorine) => TOWN_SITES.map((s) => (s.id === id ? { ...s, days: s.days.map((d) => (d.day === day ? { ...d, chlorine } : d)) } : s));

test("the valves: who must close, in which order, and how many minutes each has", () => {
  assert.deepEqual(storyOf(TOWN_SITES, 1).plan.list, [], "one complaint closes nobody's water");
  const { plan, buildings } = storyOf(TOWN_SITES, 3);
  assert.deepEqual(plan.list.map((s) => [s.id, s.after]), [["gulmohar", 0], ["lakeview", 4], ["saikrupa", 8], ["ashirwad", 13]]);
  assert.equal(valveFor("ashirwad", plan, buildings.ashirwad).arrives, "06:21");
  assert.equal(valveFor("palm", plan, buildings.palm), null, "clean water is never shut out");
  assert.equal(valveFor("greenpark", plan, buildings.greenpark), null, "a mere maybe is not enough");
  assert.deepEqual([minutesLeft(381, 368), minutesLeft(381, 380.2), minutesLeft(381, 390)], [13, 1, 0]);
  const five = storyOf(TOWN_SITES, 5);
  assert.deepEqual(five.plan.list, [], "a dirty roof tank is not in the street pipe");
  assert.equal(valveFor("ashirwad", five.plan, five.buildings.ashirwad).act, "open");
});

test("the caretaker gets the time, the reason and what to do, in both languages", () => {
  const { plan, buildings } = storyOf(TOWN_SITES, 3);
  const nameOf = (id) => ({ en: site(id).name, hi: site(id).nameHi });
  const last = valveFor("ashirwad", plan, buildings.ashirwad);
  assert.match(caretakerMessage(last, { me: "ashirwad", nameOf }), /^Close the valve of our water tank before 06:21 tomorrow\.\n.*13 minutes after it reaches them/);
  assert.match(caretakerMessage(last, { me: "ashirwad", nameOf, language: "hi" }), /06:21 से पहले हमारी टंकी का वाल्व बंद/);
  assert.match(caretakerMessage(valveFor("gulmohar", plan, buildings.gulmohar), { me: "gulmohar", dirtyHomes: 6, nameOf }), /just before us[\s\S]*emptied and washed/);
  assert.match(caretakerMessage({ act: "open" }, { me: "ashirwad", nameOf }), /open the tank's valve/);
  assert.equal(caretakerMessage(null, { me: "palm", nameOf }), "");
});

test("clear water without chlorine is a sign, and never an alarm by itself", () => {
  const before = storyOf(TOWN_SITES, 2);
  const after = storyOf(withStrip("lakeview", 2, "none"), 2);
  assert.deepEqual([before.buildings.lakeview.message, after.buildings.lakeview.message], ["careful", "strong"], "warned a day earlier");
  assert.ok(storyOf(withStrip("lakeview", 2, "ok"), 2).trace.chance.lakeview < before.trace.chance.lakeview / 3);
  const alone = storyOf(withStrip("shanti", 1, "none"), 1);
  assert.equal(alone.trace.alarm, false);
  assert.equal(alone.buildings.shanti.message, "careful", "boil it, although it looks clear");
  assert.match(reasonFor({ me: "shanti", place: alone.place, facts: { dirty: 0, clean: 2, chlorine: "none" }, level: "careful", caseState: "none", nameOf: () => ({ en: "", hi: "" }) }).en, /looks clear, but a test strip/);
  assert.equal(checkedSite({ ...FILES["https://palm.example/water.json"], days: [{ day: 1, chlorine: "plenty" }] }, "https://palm.example/water.json").days[0].chlorine, undefined);
});

test("a strip is read against its own chart, in any light, and an unclear photo is refused", () => {
  const read = (photo) => readStrip(Object.fromEntries(Object.entries(photo.spots).map(([name, spot]) => [name, colourAt(photo, spot, 7)]))).level;
  const lamp = { light: [0.95, 0.8, 0.6], shadow: 0.35, noise: 12, around: 12 };
  assert.equal(read(stripPhoto({ chlorine: 0.02, ...lamp })), "none");
  assert.equal(read(stripPhoto({ chlorine: 1, ...lamp })), "ok");
  assert.equal(read(stripPhoto({ chlorine: 0.2, ...lamp })), "unsure");
  assert.equal(readStrip({ pad: [200, 190, 180], zero: [250, 245, 235], some: [249, 243, 234] }).level, "retake", "the two squares look the same");
  assert.equal(readStrip({ pad: [40, 120, 60], zero: [250, 244, 232], some: [233, 170, 190] }).level, "retake", "that was not the pad");
  const { low, enough } = trySome(600, 4);
  assert.ok(low.wrong <= 6 && enough.wrong <= 3, `wrong: ${low.wrong} and ${enough.wrong} of 300`);
  assert.ok(low.right > 260 && enough.right > 285, `right: ${low.right} and ${enough.right} of 300`);
});

test("published files never point to a home", () => {
  for (const file of Object.values(FILES)) {
    const body = JSON.stringify(file);
    assert.ok(!/flat|phone|\b\d{10}\b/i.test(body.replace(file.note, "")), file.id);
    for (const d of file.days) {
      assert.ok(["none", "some", "3 or more"].includes(d.ill));
      assert.ok(d.dirty + d.clean <= file.homes);
    }
  }
});

test("messages say why, in both languages, and the letter has no contacts", () => {
  const { trace, buildings } = follow(TOWN_SITES, 3);
  const place = whereItEnters(trace);
  const nameOf = (id) => ({ en: site(id).name, hi: site(id).nameHi });
  const why = reasonFor({ me: "ashirwad", place, facts: onDay(site("ashirwad"), 3), level: buildings.ashirwad.message, caseState: "open", nameOf });
  assert.match(why.en, /Nobody here has complained yet/);
  assert.match(homesMessage("strong", why, "hi"), /नल का पानी सीधे न पिएँ/);
  const letter = departmentLetter({
    place, day: 3, town: "Motipura", names: (id) => site(id).name,
    rows: ["gulmohar", "lakeview"].map((id) => ({ name: site(id).name, arrives: site(id).arrives, ...onDay(site(id), 3) })),
    roads: place.roads.map((r) => ({ ...r, name: site(r.from).name })),
    notes: [{ name: "Saraswati School", day: 1, text: "Road dug up outside Gate 2." }],
  });
  assert.match(letter, /before Gulmohar Residency/);
  assert.ok(!/\d{6,}|@/.test(letter));
});

test("the page says the same things in English and Hindi", () => {
  const shape = (words) => Object.entries(words).map(([key, value]) => `${key}:${typeof value}`).sort();
  assert.deepEqual(shape(WORDS.hi), shape(WORDS.en));
});

test("the letter counts one home as one home", () => {
  const letter = departmentLetter({
    place: { kind: "pipe", before: "b" }, roads: [], notes: [], names: () => "B", day: 4, town: "Motipura",
    rows: [{ name: "B", arrives: "06:08", dirty: 1, clean: 2 }, { name: "C", arrives: "06:12", dirty: 3, clean: 0 }, { name: "D", arrives: "06:20", dirty: 0, clean: 0 }],
  });
  assert.match(letter, /: 1 home dirty, 2 clean/);
  assert.match(letter, /: 3 homes dirty, 0 clean/);
  assert.match(letter, /- D \(water arrives 06:20\): no answers yet/);
});

test("the blind test finds most breaks from the homes' answers alone", () => {
  assert.deepEqual(dirtyBelow(FEEDS, "lakeview").sort(), ["ashirwad", "lakeview", "saikrupa"]);
  assert.equal(dirtyBelow(FEEDS, "shanti").length, 8);
  for (const broken of Object.keys(FEEDS)) {
    const { found, ours, circle } = trials(TOWN_SITES, FEEDS, broken, { answers: 4, times: 60, seed: 5 });
    assert.ok(found >= 48, `${broken}: found ${found} of 60`);
    assert.ok(ours.told > 0.9 && ours.forNothing < 0.1, `${broken}: told ${ours.told}, for nothing ${ours.forNothing}`);
    assert.ok(circle.forNothing >= ours.forNothing, `${broken}: the circle alarmed ${circle.forNothing}`);
  }
});

/** Water at one building on one day of the replay. */
const waterAt = (id, day, sites = TOWN_SITES) => {
  const town = withUsualTimes(sites, day);
  return waterToday({ sites: town, day, id, feeders: follow(town, day).trace.feeders });
};
/** The town with other presses on one day: {id: "06:08"}, or undefined for a building nobody pressed in. */
const pressedOn = (day, came) => TOWN_SITES.map((s) => ({ ...s, days: s.days.map((d) => (d.day === day ? { ...d, came: came[s.id] } : d)) }));

test("water on its way: a building sees the last building on its own pipe that pressed", () => {
  const gulmohar = waterAt("gulmohar", 3);
  assert.equal(gulmohar.state, "coming");
  assert.deepEqual(gulmohar.seen, { id: "vidyalaya", came: "06:04" }, "not Palm Grove, which is on another pipe");
  assert.equal(gulmohar.about, "06:08");
  assert.deepEqual(gulmohar.next.map((n) => `${n.id} ${n.about}`), ["lakeview 06:12", "saikrupa 06:16", "ashirwad 06:21"]);
  assert.deepEqual(waterAt("greenpark", 3).seen, { id: "palm", came: "06:06" });
});

test("when the whole supply is late, every building that waits gets the later time", () => {
  const late = waterAt("gulmohar", 4, pressedOn(4, { shanti: "06:09", vidyalaya: "06:14" }));
  assert.deepEqual([late.state, late.about, late.late], ["coming", "06:17", 9]);
  assert.deepEqual([waterAt("gulmohar", 4).state, waterAt("gulmohar", 4).late], ["here", 9]);
});

test("nobody pressed: the page says the usual time and does not guess", () => {
  assert.deepEqual(waterAt("gulmohar", 3, pressedOn(3, {})), { state: "waiting", usual: "06:08", about: "06:08", late: 0, seen: null, next: waterAt("gulmohar", 3).next });
  assert.equal(waterAt("gulmohar", 3, pressedOn(3, { ashirwad: "06:22" })).state, "after");
});

test("presses leave the replay's times as they are, and one wrong press or a late day moves nothing", () => {
  for (const day of [1, 2, 3, 4, 5]) {
    assert.deepEqual(withUsualTimes(TOWN_SITES, day).map((s) => s.arrives), TOWN_SITES.map((s) => s.arrives), `day ${day}`);
  }
  const wrong = pressedOn(5, { shanti: "06:00", palm: "06:06", gulmohar: "09:40", lakeview: "06:12", saikrupa: "06:16" });
  assert.equal(usualMinutes(wrong, 5).gulmohar, 368);
});

test("a time stated wrongly from memory is put right by a few days of presses", () => {
  const wrong = TOWN_SITES.map((s) => (s.id === "gulmohar" ? { ...s, arrives: "05:55" } : s));
  assert.equal(wrong.find((s) => s.id === "gulmohar").arrives, "05:55");
  assert.equal(withUsualTimes(wrong, 5).find((s) => s.id === "gulmohar").arrives, "06:08");
});

test("in invented towns a week of presses finds the leak more often than times from memory", () => {
  const { stated, pressed } = tryPresses({ towns: 120 });
  assert.ok(pressed.place > stated.place + 0.08, `${pressed.place} against ${stated.place}`);
  assert.ok(pressed.off < stated.off / 2);
});

test("a press from another site is kept only when it is a time of day", () => {
  const file = structuredClone(FILES["https://palm.example/water.json"]);
  file.days[0].came = "<b>06:00</b>";
  file.days[1].came = "25:00";
  const days = checkedSite(file, "https://palm.example/water.json").days;
  assert.deepEqual([days[0].came, days[1].came, days[2].came], [undefined, undefined, "06:06"]);
});

test("the caretaker is told to close the valve now while today's water is still on its way", () => {
  const nameOf = (id) => ({ en: id, hi: id });
  const valve = { act: "close", arrives: "06:21", after: 13, first: "gulmohar" };
  assert.match(caretakerMessage(valve, { me: "ashirwad", nameOf, coming: "06:25" }), /^Close the valve of our water tank now\. Today's water is on its way\.\n.*here at 06:25/);
});
