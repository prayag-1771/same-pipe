// A real building's own server: what it counts, what it publishes, and what it refuses.
import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { checkedBuilding, neighbourFile, placeFrom, plainName, shortName } from "../src/core/building.js";
import { askAround, checkedSite } from "../src/core/neighbours.js";
import { newcomerFile, packed, unpacked } from "../src/core/newcomer.js";
import { departmentLetter, reasonFor } from "../src/core/messages.js";
import { follow, placeFor } from "../src/core/story.js";
import { zip } from "../src/core/zip.js";
import { openHouse, readNeighbour } from "../src/live/house.mjs";
import { newKeys } from "../src/live/push.mjs";
import { TELL, clockIn, dateIn, lastDates, nothingYet, tidy, waterOf } from "../src/live/store.mjs";
import { rulesFrom } from "../src/site/network.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const KIT = path.join(ROOT, "vendor/agentic-web/skills/agentify-website");
const FORM = { name: "Rose Villa", homes: 24, arrives: "06:15", x: 0, y: 0, town: "Ward 9, Bhopal", key: "abcdefgh2345", zone: "Asia/Kolkata" };
const who = (n) => String(n).padStart(32, "0");
let folder;

before(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "house-"));
  await cp(path.join(KIT, "runtime"), path.join(folder, "runtime"), { recursive: true });
  await mkdir(path.join(folder, "live"));
  await writeFile(path.join(folder, "app.js"), "// the page's code");
  await writeFile(path.join(folder, "building.json"), JSON.stringify(FORM));
  const rules = rulesFrom((await readFile(path.join(KIT, "templates/network.hocon"), "utf8")).replaceAll("\r\n", "\n"));
  await writeFile(path.join(folder, "live/pages.json"), JSON.stringify({ index: "<h1>{{name}}</h1>", site: 'const hello = "{{name}}";', phone: '{ "name": "{{name}}" }', front: "https://front.example/", rules }));
});
after(() => rm(folder, { recursive: true, force: true }));

/** A building's server on a free port, with a clock that the test sets. */
async function open(changes = {}, more = {}) {
  const { building, problems } = checkedBuilding({ ...FORM, ...changes });
  assert.deepEqual(problems, []);
  const clock = { now: new Date("2026-12-27T00:50:00Z") };
  const data = more.data ?? await mkdtemp(path.join(folder, "data-"));
  const house = await openHouse({ building, folder, data, now: () => clock.now, ...more });
  const server = http.createServer(house.handle);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const at = `http://127.0.0.1:${server.address().port}/`;
  const tell = (what, body, headers = {}) => fetch(`${at}api/${what}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ key: building.key, who: who(1), ...body }) });
  return { at, building, clock, data, tell, quiet: () => house.quiet(), read: async (file) => (await fetch(at + file)).json(), close: () => new Promise((done) => { server.close(done); server.closeAllConnections(); }) };
}

test("two homes answer from two browsers, and both count in the public file", async () => {
  const house = await open();
  await house.tell("tap", { who: who(1), water: "dirty", colour: "brown", smell: true, ill: true });
  await house.tell("tap", { who: who(2), water: "clean" });
  await house.tell("tap", { who: who(2), water: "dirty", colour: "<b>" });
  const file = await house.read("water.json");
  const today = file.days.at(-1);
  assert.deepEqual([today.date, today.dirty, today.clean, today.ill, today.colours], ["2026-12-27", 2, 0, "some", ["brown"]]);
  assert.ok(!JSON.stringify(file).includes(who(1)) && !JSON.stringify(file).includes(house.building.key), "nothing in it says who answered");
  assert.ok(checkedSite(file, `${house.at}water.json`).live);
  await house.close();
});

test("only someone with the building's link can answer, and never more often than there are homes", async () => {
  const house = await open({ homes: 2 });
  assert.equal((await house.tell("tap", { key: "wrong", water: "dirty" })).status, 403);
  assert.equal((await house.tell("tap", { water: "dirty" }, { "content-type": "text/plain" })).status, 415, "another site's form cannot answer");
  assert.equal((await house.tell("tap", { water: "purple" })).status, 422);
  assert.equal((await house.tell("tap", { who: "me", water: "dirty" })).status, 400);
  assert.equal((await house.tell("anything", {})).status, 404);
  assert.equal((await house.tell("tap", { water: "x".repeat(5000) })).status, 413);
  for (const [n, status] of [[1, 200], [2, 200], [3, 409], [2, 200]]) {
    assert.equal((await house.tell("tap", { who: who(n), water: "dirty" })).status, status);
  }
  await house.close();
});

test("the files with the key, the answers and the server's code are not served", async () => {
  const house = await open();
  for (const file of ["building.json", "live/pages.json", "data/answers.json", "server.mjs", "app.js/../building.json", "core/..%2fbuilding.json", "runtime/%2e%2e/building.json"]) {
    const answer = await fetch(house.at + file);
    assert.equal(answer.status, 404, file);
  }
  assert.equal((await fetch(`${house.at}app.js`)).status, 200);
  assert.equal((await fetch(`${house.at}water.json`)).headers.get("access-control-allow-origin"), "*");
  assert.equal((await fetch(`${house.at}home.json`)).headers.get("access-control-allow-origin"), null);
  await house.close();
});

test("the first press says when the water came, and nobody else can move it", async () => {
  const house = await open();
  assert.equal((await house.tell("came", {})).status, 200);
  assert.equal((await house.read("water.json")).days.at(-1).came, "06:20", "the building's own clock, 5 hours 30 minutes ahead");
  assert.equal((await house.tell("came", { who: who(2), at: "05:00" })).status, 409);
  assert.equal((await house.tell("came", { at: "06:14" })).status, 200);
  assert.equal((await house.tell("came", { at: "09:00" })).status, 422, "not in the future");
  assert.equal((await house.read("water.json")).days.at(-1).came, "06:14");
  assert.equal((await house.tell("came", { at: null })).status, 200);
  assert.equal((await house.read("water.json")).days.at(-1).came, undefined);
  await house.close();
});

test("notes leave out phone numbers, and only the browser that wrote one can remove it", async () => {
  const house = await open();
  assert.equal((await house.tell("note", { kind: "dug", text: "Call me on 98765 43210" })).status, 422);
  const { notes } = await (await house.tell("note", { kind: "dug", text: "Road dug up outside the gate" })).json();
  assert.deepEqual(notes.map(({ day, kind, text, mine }) => [day, kind, text, mine]), [[14, "dug", "Road dug up outside the gate", true]]);
  assert.equal((await house.tell("note", { who: who(2), remove: notes[0].id })).status, 404);
  assert.equal((await house.tell("note", { remove: notes[0].id })).status, 200);
  assert.deepEqual((await house.read("notes.json")).notes, []);
  await house.close();
});

test("answers survive a restart, and are forgotten after two weeks", async () => {
  const first = await open();
  await first.tell("tap", { water: "dirty" });
  await first.tell("valve", { shut: true });
  await first.close();
  const second = await open({}, { data: first.data });
  assert.equal((await second.read("water.json")).days.at(-1).dirty, 1);
  assert.equal((await second.read("home.json")).valve, "2026-12-27");
  second.clock.now = new Date("2027-01-12T04:00:00Z");
  assert.equal((await second.read("water.json")).days.reduce((sum, d) => sum + d.dirty, 0), 0);
  await second.tell("tap", { water: "clean" });
  assert.ok(!(await readFile(path.join(first.data, "answers.json"), "utf8")).includes("2026-12-27\":{"));
  await second.close();
  await writeFile(path.join(first.data, "answers.json"), "{ half a file");
  await assert.rejects(open({}, { data: first.data }), /cannot be read/, "a damaged file is never written over");
});

test("two real buildings find each other, and the assistant gets the neighbour as a partner", async () => {
  const lily = await open({ name: "Lily Court", x: 0, y: -100, arrives: "06:10" });
  const rose = await open({ neighbours: [lily.at] });
  await lily.tell("tap", { water: "clean" });
  const town = await rose.read("town.json");
  assert.deepEqual(Object.keys(town.answers), [`${lily.at}water.json`]);
  assert.equal(town.answers[`${lily.at}water.json`].days.at(-1).clean, 1);
  assert.deepEqual((await rose.read("agent-manifest.json")).allowed_peers, [new URL(lily.at).origin]);
  const network = await rose.read("rosevilla_water.network.json");
  assert.ok(JSON.stringify(network.tools.find((t) => t.name === "pipe_tracer").tools).includes("lilycourt_water"));
  assert.ok(!JSON.stringify(network).includes("send_to_homes") && !JSON.stringify(network).includes("invented town"));
  const { AgentNetwork, validateNetwork } = await import(pathToFileURL(path.join(folder, "runtime/kernel.js")).href);
  assert.deepEqual(validateNetwork(new AgentNetwork(network, "rosevilla_water")).errors, [], "the browser's own check accepts it");
  const { actions } = await rose.read("agent-manifest.json");
  assert.deepEqual(network.tools.flatMap((t) => t.toolbox?.slice("website_".length) ?? []).sort(), [...actions.agentTools].sort());
  assert.match(await (await fetch(`${rose.at}town.js`)).text(), /NEIGHBOURS = \["lilycourt"\]/);
  await Promise.all([lily.close(), rose.close()]);
});

/** Two buildings on one pipe that know each other: Lily Court gets its water ten minutes before Rose Villa. */
async function pair(more = {}) {
  const rose = await open({}, { local: true, ...more });
  const lily = await open({ name: "Lily Court", nameHi: "लिली कोर्ट", x: 0, y: -100, arrives: "06:05", neighbours: [rose.at] }, { local: true, ...more });
  assert.equal((await rose.tell("neighbour", { address: lily.at })).status, 200);
  const today = async (house) => (await house.read("water.json")).days.at(-1);
  return { rose, lily, today, close: () => Promise.all([rose.close(), lily.close()]) };
}

test("one bad report: the page asks the neighbour by itself, its secretary's phone rings, and one press answers", async () => {
  const rung = [];
  const { rose, lily, today, close } = await pair({ push: async (url, options) => { rung.push({ url, stamp: options.headers.authorization, letter: options.body }); return new Response("", { status: 201 }); } });
  const phone = newKeys();
  const subscription = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: phone.publicKey, auth: Buffer.alloc(16, 7).toString("base64url") } };
  assert.equal((await lily.tell("phone", { key: "wrong", subscription })).status, 403, "only somebody of the building turns a phone on");
  assert.equal((await lily.tell("phone", { subscription: { ...subscription, endpoint: "https://evil.example/" } })).status, 422);
  assert.equal((await (await lily.tell("phone", { subscription, language: "hi" })).json()).phone.on, true);

  await rose.tell("tap", { water: "dirty", colour: "brown" });
  await rose.quiet();
  await lily.quiet();
  assert.deepEqual((await today(lily)).question, { by: "rosevilla", at: "06:20" });
  assert.deepEqual([rung.length, rung[0].url], [1, subscription.endpoint]);
  assert.match(rung[0].stamp, /^vapid t=/);
  assert.ok(!Buffer.from(rung[0].letter).toString("latin1").includes(lily.building.key), "the letter is locked");

  await rose.tell("tap", { who: who(2), water: "dirty" });
  await rose.quiet();
  assert.equal(rung.length, 1, "one question a day, however many homes report");

  await lily.tell("tap", { who: who(9), water: "clean", gate: true });
  rose.clock.now = new Date(rose.clock.now.getTime() + 10000);
  const { days } = Object.values((await rose.read("town.json")).answers)[0];
  assert.deepEqual([days.at(-1).pipeTap, days.at(-1).looked], ["clean", "06:20"], "the answer is back within seconds");
  const served = JSON.stringify([await lily.read("home.json"), await lily.read("water.json"), await lily.read("town.json")]);
  assert.ok(!served.includes("privateKey") && !served.includes("googleapis"), "nobody learns whose phone rings");
  await close();
});

test("a building that has an answer from the last two days is not asked", async () => {
  const { rose, lily, today, close } = await pair();
  await lily.tell("tap", { water: "clean" });
  for (const house of [rose, lily]) {
    house.clock.now = new Date("2026-12-29T01:00:00Z");
  }
  await rose.tell("tap", { water: "dirty" });
  await rose.quiet();
  assert.equal((await today(lily)).question, undefined);
  await close();
});

test("a question counts only from a website that this page knows and that has bad water itself", async () => {
  const { rose, lily, today, close } = await pair();
  const ask = (by, type = "application/json") => fetch(`${lily.at}api/question`, { method: "POST", headers: { "content-type": type }, body: JSON.stringify({ by }) });
  assert.equal((await ask("rosevilla", "text/plain")).status, 415);
  assert.equal((await ask("somebody")).status, 422);
  assert.equal((await ask("rosevilla")).status, 409, "no home there has said that the water is bad");
  assert.equal((await today(lily)).question, undefined);
  const flood = await Promise.all(Array.from({ length: 70 }, () => ask("somebody").then((r) => r.status)));
  assert.ok(flood.includes(429));
  assert.equal((await lily.tell("tap", { water: "clean" })).status, 200, "a flood of questions does not stop the homes");
  await close();
  await rose.quiet();
});

test("a neighbour is added only after its page has answered, and never from inside the network", async () => {
  const file = { ...waterOf(checkedBuilding({ ...FORM, name: "Lily Court" }).building, nothingYet(), "2026-12-27") };
  const rose = await open({}, { read: async (address) => (address.startsWith("https://lily.example/") ? file : address.startsWith("https://town.example/") ? { ...file, live: undefined } : Promise.reject(new Error("no"))) });
  assert.equal((await rose.tell("neighbour", { address: "https://nobody.example" })).status, 422);
  assert.equal((await rose.tell("neighbour", { address: "https://town.example" })).status, 422, "a building of the invented town");
  assert.equal((await rose.tell("neighbour", { address: "lily.example" })).status, 200);
  assert.deepEqual((await rose.read("water.json")).neighbours, ["https://lily.example/water.json"]);
  assert.equal((await rose.tell("neighbour", { address: "lily.example", remove: true })).status, 200);
  assert.deepEqual((await rose.read("water.json")).neighbours, []);
  await rose.close();
  for (const address of ["http://127.0.0.1:1/water.json", "https://127.0.0.1/water.json", "https://localhost/water.json", "https://[::1]/water.json", "https://192.168.1.1/water.json", "https://169.254.169.254/water.json"]) {
    await assert.rejects(readNeighbour(address, []), /not a public address/, address);
  }
});

test("an invented town and a real building are never worked out together", async () => {
  const real = checkedSite(waterOf(checkedBuilding({ ...FORM, neighbours: ["https://town.example/"] }).building, nothingYet(), "2026-12-27"), "https://rose.example/water.json");
  const { sites, silent } = await askAround(real, { read: async () => newcomerFile(checkedBuilding({ ...FORM, name: "Made up" }).building, "https://front.example/", 5) });
  assert.deepEqual([sites.length, silent.length], [1, 1]);
});

test("a repair is a question to the homes, and it is asked again until they answer", () => {
  const { building } = checkedBuilding(FORM);
  const state = nothingYet();
  const tap = (n, date, water) => TELL.tap(state, { water }, { who: who(n), date, homes: 24 });
  [1, 2, 3].forEach((n) => tap(n, "2026-12-24", "dirty"));
  TELL.repaired(state, {}, { date: "2026-12-25" });
  const at = (date) => {
    const site = checkedSite(waterOf(building, state, date), "https://rose.example/water.json");
    return follow([site], 14).buildings.rosevilla.case;
  };
  assert.equal(at("2026-12-26"), "asking");
  tap(1, "2026-12-26", "dirty");
  assert.equal(at("2026-12-26"), "reopened");
  [1, 2, 3].forEach((n) => tap(n, "2026-12-27", "clean"));
  assert.equal(at("2026-12-27"), "closed");
});

test("one building alone: the page does not blame the street pipe before somebody looked at the street tap", () => {
  const { building } = checkedBuilding(FORM);
  const state = nothingYet();
  [1, 2, 3, 4].forEach((n) => TELL.tap(state, { water: "dirty" }, { who: who(n), date: "2026-12-27", homes: 24 }));
  const place = () => {
    const site = checkedSite(waterOf(building, state, "2026-12-27"), "https://rose.example/water.json");
    const facts = { rosevilla: { id: "rosevilla", dirty: 4, clean: 0, pipeTap: site.days.at(-1).pipeTap } };
    const found = placeFor("rosevilla", follow([site], 14).trace, facts);
    const why = reasonFor({ me: "rosevilla", place: found, facts: facts.rosevilla, level: "strong", caseState: "open", nameOf: () => ({ en: "Rose Villa", hi: "Rose Villa" }) });
    const letter = departmentLetter({ place: found, rows: [], roads: [], notes: [], names: () => "Rose Villa", day: 14, town: "Ward 9" });
    // Nobody else has answered, so no text may say that the buildings before this one are clean.
    assert.doesNotMatch(`${why.en} ${letter}`, /buildings (before|around)[^.]* are clean|get water earlier are clean/i);
    return [found.kind, found.heard];
  };
  assert.deepEqual(place(), ["alone", undefined]);
  TELL.street(state, { water: "dirty" }, { who: who(1), date: "2026-12-27" });
  assert.deepEqual(place(), ["pipe", false]);
  TELL.street(state, { water: "clean" }, { who: who(1), date: "2026-12-27" });
  assert.deepEqual(place(), ["tank", false]);
});

test("dates follow the building's own place, and old days are forgotten", () => {
  const late = new Date("2026-12-27T19:00:00Z");
  assert.deepEqual([dateIn("Asia/Kolkata", late), clockIn("Asia/Kolkata", late), dateIn("Europe/London", late)], ["2026-12-28", "00:30", "2026-12-27"]);
  assert.deepEqual([lastDates("2027-01-03")[0], lastDates("2027-01-03").length], ["2026-12-21", 14]);
  const state = { ...nothingYet(), days: { "2026-12-01": { taps: {}, notes: [] }, "2026-12-27": { taps: {}, notes: [] } } };
  tidy(state, "2026-12-27");
  assert.deepEqual(Object.keys(state.days), ["2026-12-27"]);
});

test("the form's rules: names, addresses and places", () => {
  assert.deepEqual([shortName("Rose Villa"), shortName("शांति"), shortName("12 Oak")], ["rosevilla", "building", "oak"]);
  assert.equal(plainName('Rose "Villa" {{x}} <script>'), "Rose Villa x script");
  assert.equal(plainName("शांति कुंज"), "शांति कुंज");
  assert.equal(neighbourFile("rose.example/our/index.html?day=2#tap"), "https://rose.example/our/water.json");
  assert.equal(neighbourFile("http://localhost:8080"), "http://localhost:8080/water.json");
  for (const wrong of ["", "rose", "javascript:alert(1)", "https://user:pw@rose.example/", "two words.example"]) {
    assert.equal(neighbourFile(wrong), null, wrong);
  }
  assert.deepEqual(placeFrom({ x: 100, y: 100 }, 50, "north"), { x: 100, y: 50 });
  assert.deepEqual(checkedBuilding({}).problems.map((p) => p.field), ["name", "homes", "arrives", "place"]);
});

test("a new building travels in its link, and a damaged link gives nothing", () => {
  const { building } = checkedBuilding({ ...FORM, nameHi: "रोज़ विला", neighbours: ["https://lily.example"] });
  assert.deepEqual(unpacked(packed(building)), building);
  assert.equal(unpacked(packed(building).slice(0, -9)), null);
  assert.equal(unpacked(packed({ ...building, homes: 0 })), null);
  const site = checkedSite(newcomerFile(building, "https://front.example/", 5), "https://front.example/new/rosevilla/water.json");
  assert.deepEqual([site.name, site.days.length, site.neighbours], ["Rose Villa", 5, ["https://lily.example/water.json"]]);
});

test("the .zip lists every file with its size and check sum", () => {
  const text = new TextEncoder();
  const file = Buffer.concat(zip([{ name: "a/one.txt", bytes: text.encode("123456789") }, { name: "रोज़.txt", bytes: new Uint8Array() }]));
  assert.equal(file.readUInt32LE(0), 0x04034b50);
  assert.equal(file.readUInt32LE(14), 0xcbf43926, "the known check sum of 123456789");
  assert.equal(file.readUInt16LE(file.length - 12), 2);
  assert.equal(file.readUInt32LE(file.readUInt32LE(file.length - 6)), 0x02014b50, "the list starts where the end says");
});
