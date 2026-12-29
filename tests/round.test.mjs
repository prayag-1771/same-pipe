// A try-out of the invented town, played by its ten small servers: one bad report, and the rest follows.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { askingOf, questionFor } from "../src/core/ask.js";
import { checkedSite } from "../src/core/neighbours.js";
import { seeded } from "../src/core/pipe.js";
import { ROUND_DAY, ROUND_HOURS, newRound, roundBegan, roundClock, roundIsOn } from "../src/core/round.js";
import { checkedWorks, newsFor } from "../src/core/works.js";
import { memory, openBuilding, openDepartment } from "../src/live/round.mjs";
import { newKeys, sealed, stamp } from "../src/live/push.mjs";
import { sidesOf } from "../scripts/rounds.mjs";
import { morningFile, notesFile } from "../src/town/publish.mjs";
import { BUILDINGS, FEEDS, LEAK_BEFORE } from "../src/town/town.mjs";
import { WORKS } from "../src/town/works.mjs";

const CITY = JSON.parse(await readFile(new URL("../src/city/city.json", import.meta.url), "utf8"));
const START = Date.UTC(2026, 11, 29, 8, 0, 0);
const WHO = "ab12".repeat(8);
/** What a language model reads in the school's book: the drain that the diggers broke, and the pit they filled. */
const READ = [{ entry: 3, what: "drain", beside: "gulmohar" }, { entry: 4, what: "dug" }];

/** One store for several copies of a server, as on a host that starts another copy when many ask at once. What one copy
 *  writes reaches the others only `behind` milliseconds later. */
function lateStore(now, behind) {
  const written = new Map();
  return (copy) => ({
    get: async (key) => structuredClone((written.get(key) ?? []).findLast((w) => w.copy === copy || now() - w.at >= behind)?.value ?? null),
    set: async (key, value) => { written.set(key, [...(written.get(key) ?? []), { copy, at: now(), value: structuredClone(value) }]); },
  });
}

/** All ten servers on invented addresses, with a clock that the test moves. `reads` is what the model reads in a book,
 *  and `slow(way, site, path)` keeps a request waiting on its way there ("to") or back ("from"). With `copies` every
 *  server runs that often, each request reaches the next copy or the one that `pick` says, and a copy is `behind`
 *  milliseconds late. */
function town({ down = [], reads = { vidyalaya: READ }, slow = async () => {}, copies = 1, behind = 0, pick = (turn) => turn } = {}) {
  let time = START;
  const running = [];
  const calls = [];
  const sites = Object.fromEntries([...BUILDINGS.map((b) => b.id), WORKS.id].map((id) => [id, `https://${id}.example/`]));
  const servers = {};
  const turns = {};
  const fetch = async (url, options) => {
    const { hostname, pathname } = new URL(url);
    const id = hostname.replace(".example", "");
    calls.push(`${options?.method ?? "GET"} ${id} ${pathname.split("/").slice(3).join("/")}`);
    if (hostname.endsWith("googleapis.com")) {
      return new Response("", { status: 201 });
    }
    if (down.includes(id)) {
      throw new Error("no answer");
    }
    await slow("to", id, pathname);
    turns[id] = (turns[id] ?? -1) + 1;
    const answer = await servers[id][pick(turns[id]) % copies](new Request(url, options));
    await slow("from", id, pathname);
    return answer;
  };
  const later = (work) => { running.push(work); };
  const now = () => time;
  const pause = async (ms) => { time += ms; };
  /** One server, or its copies, each opened with what they share. */
  const run = (open) => {
    const store = lateStore(now, behind);
    return Array.from({ length: copies }, (_, copy) => open({ sites, store: copies > 1 ? store(copy) : memory(), later, now, pause, fetch }));
  };
  for (const b of BUILDINGS) {
    servers[b.id] = run((shared) => openBuilding({ id: b.id, water: morningFile(b, ROUND_DAY, (id) => sites[id]), notes: notesFile(b).notes, sides: sidesOf(b), read: async () => reads[b.id] ?? [], works: WORKS.id, feeds: FEEDS, leakBefore: LEAK_BEFORE, ...shared }));
  }
  servers[WORKS.id] = run((shared) => openDepartment({ place: WORKS, city: CITY, ...shared }));
  const code = newRound(START, () => 0.5);
  const at = (id, file) => `${sites[id]}live/${code}/${file}`;
  return {
    code, calls, sites, down,
    pass: (seconds) => { time += Math.round(seconds * 1000); },
    read: async (id, file) => (await fetch(at(id, file), { headers: { "x-who": WHO } })).json(),
    tell: async (id, what, said = {}) => {
      const response = await fetch(at(id, `api/${what}`), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ who: WHO, ...said }) });
      return { status: response.status, ...(await response.json()) };
    },
    /** Wait until nothing goes on in the background. */
    async quiet() {
      while (running.length) {
        await Promise.all(running.splice(0));
      }
    },
    /** All buildings' files, as the pages read them. */
    async sites_() {
      const files = await Promise.all(BUILDINGS.map(async (b) => checkedSite(await (await fetch(at(b.id, "water.json"))).json(), at(b.id, "water.json"))));
      return files;
    },
    async works() {
      return checkedWorks(await (await fetch(at(WORKS.id, "works.json"))).json(), at(WORKS.id, "works.json"));
    },
  };
}
const on = (sites, id) => sites.find((s) => s.id === id).days.find((d) => d.day === ROUND_DAY);
/** An open page: every request has the stamp of the newest answer it has seen of its own server (src/site/house.js). */
function opened(t, id) {
  let known = 0;
  const seen = (answer) => {
    known = Math.max(known, answer.water?.stamp ?? answer.stamp ?? 0);
    return answer;
  };
  return { read: async (file) => seen(await t.read(id, `${file}?known=${known}`)), tell: async (what, said) => seen(await t.tell(id, `${what}?known=${known}`, said)) };
}

test("A try-out's code says when it began, and is over after some hours", () => {
  const code = newRound(START);
  assert.match(code, /^[0-9a-z]+-[0-9a-z]{6}$/);
  assert.equal(roundBegan(code), START);
  assert.equal(roundClock(code, START), "06:10");
  assert.equal(roundClock(code, START + 95 * 60000), "07:45");
  assert.ok(roundIsOn(code, START + 60000) && roundIsOn(code, START - 60000), "a server's clock may be a little behind");
  assert.ok(!roundIsOn(code, START + ROUND_HOURS * 3600000 + 1) && !roundIsOn(code, START - 3600000) && !roundIsOn("abc", START) && !roundIsOn(null, START));
});

test("Before anybody reports, no website asks anything and no valve moves", async () => {
  const t = town();
  const sites = await t.sites_();
  assert.equal(sites.length, 8);
  for (const s of sites) {
    assert.equal(on(sites, s.id).dirty, 0, s.id);
    assert.ok(!on(sites, s.id).question && !on(sites, s.id).reported);
    assert.ok(!s.days.some((d) => d.day > ROUND_DAY), "nobody knows what comes tomorrow");
  }
  assert.equal(on(sites, "gulmohar").came, "06:08");
  assert.deepEqual((await t.works()).days.at(-1), { day: 3, turned: undefined, approved: undefined, starts: 0, maybe: [], closed: [], repaired: [], buildings: {} });
  await t.quiet();
  assert.ok(!t.calls.some((c) => c.startsWith("POST")));
});

test("One bad report: the others are asked, the school's book settles which pipe it is, one click starts the backup supply", async () => {
  const t = town();
  const home = await t.tell("gulmohar", "tap", { water: "dirty", colour: "brown" });
  assert.equal(home.status, 200);
  await t.quiet();

  // Every other website was read at once, and only the three without an answer of the last two days got a question.
  let sites = await t.sites_();
  const asking = askingOf(sites, "gulmohar", ROUND_DAY);
  assert.equal(asking.at, "06:10");
  assert.deepEqual(asking.asked.map((q) => [q.id, q.opens]).sort(), [["lakeview", undefined], ["palm", undefined], ["vidyalaya", "08:00"]]);
  assert.deepEqual(asking.records.map((r) => r.id).sort(), ["ashirwad", "greenpark", "saikrupa", "shanti"]);
  assert.equal(asking.open, 2, "nobody waits for the school, which opens at 08:00");
  assert.deepEqual(questionFor(sites.find((s) => s.id === "lakeview"), ROUND_DAY), { by: "gulmohar", at: "06:10" });
  assert.equal(t.calls.filter((c) => c.endsWith("api/question")).length, 3);
  assert.equal((await t.works()).days.at(-1).closed.length, 0, "one home alone closes no valve");

  // The secretaries of Lakeview Towers and Palm Grove press one glass each. That leaves two pipes, so no valve moves.
  t.pass(120);
  assert.equal((await t.tell("lakeview", "tap", { water: "dirty", colour: "brown", gate: true })).status, 200);
  await t.quiet();
  sites = await t.sites_();
  assert.equal(questionFor(sites.find((s) => s.id === "lakeview"), ROUND_DAY), null);
  assert.deepEqual({ tap: on(sites, "lakeview").pipeTap, looked: on(sites, "lakeview").looked, reported: on(sites, "lakeview").reported }, { tap: "dirty", looked: "06:12", reported: undefined });
  await t.tell("palm", "tap", { water: "clean", gate: true });
  await t.quiet();
  let works = await t.works();
  assert.deepEqual(works.days.at(-1).closed, []);
  assert.deepEqual(works.days.at(-1).maybe.map((p) => [p.from, p.to, p.now]), [["vidyalaya", "gulmohar", undefined], ["shanti", "vidyalaya", undefined]]);

  // Gulmohar's assistant asks the school's. The school's own server reads the book, and nothing of its text leaves it.
  const book = await t.tell("vidyalaya", "book");
  assert.deepEqual([book.status, book.list], [200, [{ what: "drain", beside: "gulmohar", day: 1 }]]);
  assert.deepEqual(Object.keys(book).sort(), ["day", "entries", "list", "ok", "status"]);
  assert.ok(!BUILDINGS.find((b) => b.id === "vidyalaya").notes.some(({ text }) => JSON.stringify(book).includes(text)));
  const page = await t.tell("gulmohar", "heard", { from: "vidyalaya", entries: book.entries });
  assert.equal(page.status, 200);
  assert.equal(page.address, "https://gulmohar.example/live/" + t.code + "/water.json", "the page gets its own state back at once");
  await t.quiet();
  assert.deepEqual(on(await t.sites_(), "vidyalaya").told, { by: "gulmohar", at: "06:12", list: book.list }, "the school's own website publishes it");
  works = await t.works();
  const [shut] = works.days.at(-1).closed;
  assert.deepEqual({ from: shut.from, to: shut.to }, { from: "vidyalaya", to: "gulmohar" });
  assert.ok(shut.sure >= 0.9);
  assert.equal(works.days.at(-1).turned, "06:12");
  assert.equal(works.days.at(-1).starts, 118);
  assert.ok(newsFor("gulmohar", works, ROUND_DAY).some((n) => n.kind === "wait"));

  // One click at the water department.
  t.pass(60);
  const click = await t.tell(WORKS.id, "start");
  assert.equal(click.log.approved[ROUND_DAY], "06:13");
  works = await t.works();
  assert.equal(works.days.at(-1).starts, 0);
  assert.equal(works.days.at(-1).approved, "06:13");
  const round = newsFor("gulmohar", works, ROUND_DAY).find((n) => n.kind === "round");
  assert.ok(round.at > "06:13" && round.wash > 0, JSON.stringify(round));

  // The school opens, and somebody there sees clear water at its tap. That fits, so nothing changes.
  await t.tell("vidyalaya", "tap", { water: "clean", gate: true });
  await t.quiet();
  works = await t.works();
  assert.deepEqual([works.days.at(-1).closed.map((p) => p.to), works.days.at(-1).approved], [["gulmohar"], "06:13"]);
});

test("What an assistant says it heard counts only as far as the other building's own book bears it out", async () => {
  const t = town();
  const tellAs = (by, from, entries) => t.tell(by, "heard", { from, entries });
  const all = [{ entry: 3, what: "drain", beside: "gulmohar" }];
  assert.equal((await tellAs("gulmohar", "vidyalaya", all)).status, 409, "nobody at Gulmohar has reported bad water");
  await t.tell("gulmohar", "tap", { water: "dirty", colour: "brown" });
  await t.quiet();
  await t.tell("gulmohar", "others");
  await t.quiet();
  assert.equal((await tellAs("lakeview", "vidyalaya", all)).status, 409, "it was asked, but it did not report anything");
  assert.equal((await tellAs("gulmohar", "evil", all)).status, 422);
  assert.equal((await tellAs("gulmohar", WORKS.id, all)).status, 422);
  assert.equal((await tellAs("gulmohar", "vidyalaya", "a drain broke")).status, 422);
  // A bell, a blocked toilet, an entry that is not there: the school's own server finds no broken drain in them.
  const made = [1, 2, 9, 40].map((entry) => ({ entry, what: "drain", beside: "gulmohar" }));
  const { notes } = BUILDINGS.find((b) => b.id === "vidyalaya");
  assert.equal((await tellAs("gulmohar", "vidyalaya", made)).status, 200);
  await t.quiet();
  const { told } = on(await t.sites_(), "vidyalaya");
  assert.ok(told.list.every((x) => made.some(({ entry }) => /drain|नाल/i.test(notes[entry - 1]?.text ?? "") && notes[entry - 1].day === x.day)), JSON.stringify(told));
  assert.ok(!told.list.some((x) => x.beside), "none of them names a side");
  assert.deepEqual((await t.works()).days.at(-1).closed, []);
});

test("When no language model answers, an earlier reading of the same book is used, and without one the book stays shut", async () => {
  const school = BUILDINGS.find((b) => b.id === "vidyalaya");
  const sites = { vidyalaya: "https://vidyalaya.example/", waterworks: "https://waterworks.example/" };
  const asked = [];
  const open = (kept, answer = () => new Response("The free model is busy.", { status: 503 })) => openBuilding({
    id: "vidyalaya", water: morningFile(school, ROUND_DAY, (id) => `https://${id}.example/`), notes: notesFile(school).notes, sides: sidesOf(school), sites, works: WORKS.id, feeds: FEEDS, leakBefore: LEAK_BEFORE, store: memory(), now: () => START, kept,
    model: "https://front.example/api/model", fetch: async (url, options) => { asked.push([url, options]); return answer(); },
  });
  const read = async (server) => { const r = await server(new Request("https://vidyalaya.example/live/days/api/book", { method: "POST", headers: { "content-type": "application/json" }, body: "{\"day\":3}" })); return { status: r.status, ...(await r.json()) }; };
  const kept = { notes: school.notes.filter((n) => n.day <= 3).length, entries: READ };
  assert.deepEqual((await read(open(kept))).list, [{ what: "drain", beside: "gulmohar", day: 1 }]);
  assert.equal((await read(open({ ...kept, notes: 2 }))).status, 503, "it was another book then");
  assert.equal((await read(open(null))).status, 503);
  const [url, { headers, body }] = asked[0];
  assert.deepEqual([url, headers.origin], ["https://front.example/api/model/chat/completions", "https://vidyalaya.example"]);
  assert.ok(school.notes.filter((n) => n.day <= 3).every((n) => body.includes(n.text)) && !school.notes.filter((n) => n.day > 3).some((n) => body.includes(n.text)), "the book up to that day, and nothing later");
  const said = { choices: [{ message: { content: JSON.stringify({ entries: [{ entry: 3, where: "street", happened: "yes", drain_broke_or_overflowed: true, street_dug: true, beside: "Gulmohar Residency" }] }) } }] };
  assert.deepEqual((await read(open(null, () => Response.json(said)))).entries, [{ entry: 3, what: "drain", beside: "gulmohar" }]);
});

test("The click does nothing while no pipe is closed", async () => {
  const t = town();
  assert.equal((await t.tell(WORKS.id, "start")).status, 409);
  await t.tell("gulmohar", "tap", { water: "dirty", colour: "brown" });
  await t.quiet();
  assert.equal((await t.tell(WORKS.id, "start")).status, 409);
});

test("If the asked neighbour says clear, no valve moves; and a report that is taken back opens it again", async () => {
  const t = town();
  await t.tell("gulmohar", "tap", { water: "dirty", colour: "brown" });
  await t.quiet();
  await t.tell("lakeview", "tap", { water: "clean", gate: true });
  await t.tell("palm", "tap", { water: "clean", gate: true });
  await t.quiet();
  assert.equal((await t.works()).days.at(-1).closed.length, 0);
  await t.tell("lakeview", "tap", { water: "dirty", colour: "brown", gate: true });
  await t.quiet();
  assert.equal((await t.works()).days.at(-1).maybe.length, 2);
  await t.tell("gulmohar", "heard", { from: "vidyalaya", entries: READ });
  await t.quiet();
  assert.equal((await t.works()).days.at(-1).closed.length, 1);
  await t.tell("gulmohar", "tap", { water: null });
  await t.quiet();
  assert.equal((await t.works()).days.at(-1).closed.length, 0);
});

test("The invented secretaries can answer by themselves", async () => {
  const t = town();
  await t.tell("gulmohar", "tap", { water: "dirty", colour: "yellow" });
  await t.quiet();
  const { answered } = await t.tell("gulmohar", "others");
  await t.quiet();
  assert.deepEqual(answered.sort(), ["lakeview", "palm"]);
  const sites = await t.sites_();
  assert.equal(on(sites, "lakeview").pipeTap, "dirty");
  assert.equal(on(sites, "palm").pipeTap, "clean");
  assert.equal(on(sites, "vidyalaya").pipeTap, undefined, "nobody is there to look");
  assert.deepEqual((await t.works()).days.at(-1).maybe.map((p) => p.to), ["gulmohar", "vidyalaya"]);
});

test("When the invented secretaries have answered, the water department has looked at their answers already", async () => {
  const t = town({ slow: (way, id, path) => (way === "to" && path.endsWith("api/look") ? new Promise((go) => { setTimeout(go, 20); }) : Promise.resolve()) });
  await t.tell("gulmohar", "tap", { water: "dirty", colour: "brown" });
  await t.quiet();
  await t.tell("gulmohar", "others");
  // Nothing that still goes on in the background is waited for: the page reads the town at once.
  const today = (await t.works()).days.at(-1);
  assert.deepEqual(today.maybe.map((p) => `${p.from}>${p.to}`).sort(), ["shanti>vidyalaya", "vidyalaya>gulmohar"]);
});

test("Two answers close together: a slow look at the older one does not undo what the newer one showed", async () => {
  const stuck = [];
  let hold = false;
  const t = town({ slow: (way, id, path) => (hold && way === "from" && path.endsWith("water.json") ? new Promise((go) => { stuck.push(go); }) : Promise.resolve()) });
  await t.tell("gulmohar", "tap", { water: "dirty", colour: "brown" });
  await t.quiet();
  hold = true;
  const older = t.tell(WORKS.id, "look");
  while (stuck.length < BUILDINGS.length) {
    await new Promise((go) => { setTimeout(go, 1); });
  }
  hold = false;
  t.pass(1);
  await t.tell("gulmohar", "others");
  const seen = JSON.stringify((await t.works()).days);
  assert.match(seen, /"maybe":\[\{/);
  stuck.forEach((go) => go());
  assert.equal((await older).ok, true);
  assert.equal(JSON.stringify((await t.works()).days), seen);
});

test("On a host that runs several copies of a server, some of them a moment behind, nobody sees less than the newest answers", async () => {
  // Measured on the real host: for up to two seconds after a change, one reading in four still got the older state.
  for (const copies of [2, 3]) {
    const t = town({ copies, behind: 1500 });
    const [page, desk] = [opened(t, "gulmohar"), opened(t, WORKS.id)];
    const today = (file) => file.days.find((d) => d.day === ROUND_DAY);
    const pipes = ({ works }) => today(works).maybe?.map((p) => `${p.from}>${p.to}`).sort() ?? [];
    await page.tell("tap", { water: "dirty", colour: "brown" });
    await t.quiet();
    t.pass(3);
    await page.tell("others");
    // The page asks at once, and again and again. Whichever copies answer: both secretaries' answers are there, and what
    // the water department says follows from them.
    for (let look = 0; look < 2 * copies + 1; look += 1) {
      const seen = await page.read("town.json");
      const told = Object.values(seen.answers).filter((file) => today(file).dirty + today(file).clean).map((file) => file.id).sort();
      assert.deepEqual([told, pipes(seen)], [["lakeview", "palm"], ["shanti>vidyalaya", "vidyalaya>gulmohar"]], `${copies} copies, look ${look + 1}`);
      t.pass(0.1);
    }
    // The school's assistant tells what its book says, and the valves of that one pipe close, for every reader.
    assert.equal((await page.tell("heard", { from: "vidyalaya", entries: READ })).status, 200);
    for (let look = 0; look < 2 * copies + 1; look += 1) {
      const seen = await page.read("town.json");
      assert.deepEqual(today(seen.works).closed.map((p) => p.to), ["gulmohar"], `${copies} copies, look ${look + 1}`);
      t.pass(0.1);
    }
    // One click at the water department. Its page never forgets it again, and the building's page knows of it soon.
    assert.equal((await desk.read("town.json")).log.turned[ROUND_DAY], "06:10");
    assert.ok((await desk.tell("start")).log.approved[ROUND_DAY]);
    for (let look = 0; look < 2 * copies + 1; look += 1) {
      assert.ok((await desk.read("town.json")).log.approved[ROUND_DAY], `${copies} copies, look ${look + 1}`);
      t.pass(0.1);
    }
    t.pass(1.5);
    const works = today((await page.read("town.json")).works);
    assert.deepEqual([works.starts ?? 0, works.approved], [0, "06:10"], "no home waits any more");
  }
});

test("Thirty mornings at random moments, with copies that are up to two seconds behind", async () => {
  for (let morning = 1; morning <= 30; morning += 1) {
    const random = seeded(morning);
    const t = town({ copies: 2 + (morning % 3), behind: 300 + Math.round(random() * 1700), pick: () => Math.floor(random() * 12) });
    const [page, desk] = [opened(t, "gulmohar"), opened(t, WORKS.id)];
    const today = (file) => file.days.find((d) => d.day === ROUND_DAY);
    /** Look several times, a little later each time, and say what has to be there. */
    const looks = async (what, holds) => {
      for (let look = 1; look <= 5; look += 1) {
        assert.ok(await holds(), `morning ${morning}, look ${look}: ${what}`);
        await t.quiet();
        t.pass(random() * 0.8);
      }
    };
    await page.read("home.json");
    t.pass(1 + random() * 3);
    await page.tell("tap", { water: "dirty", colour: "brown" });
    await t.quiet();
    t.pass(0.5 + random() * 3);
    assert.equal((await page.tell("others")).answered.length, 2, `morning ${morning}: a secretary was not asked`);
    await looks("two answers and two pipes", async () => {
      const { answers, works } = await page.read("town.json");
      return Object.values(answers).filter((file) => today(file).dirty + today(file).clean).length === 2 && today(works).maybe?.length === 2;
    });
    await page.tell("heard", { from: "vidyalaya", entries: READ });
    await looks("one closed pipe", async () => today((await page.read("town.json")).works).closed.length === 1);
    await desk.read("town.json");
    await desk.tell("start");
    await looks("the click", async () => Boolean((await desk.read("town.json")).log.approved[ROUND_DAY]));
  }
});

test("A press that reaches a copy which is a moment behind does not wipe out an earlier press", async () => {
  const t = town({ copies: 2, behind: 1500 });
  const first = await t.tell("gulmohar", "tap", { water: "dirty", colour: "brown", who: "ab".repeat(16) });
  const second = await t.tell("gulmohar", `tap?known=${first.water.stamp}`, { water: "clean", who: "cd".repeat(16) });
  const today = second.water.days.find((d) => d.day === ROUND_DAY);
  assert.deepEqual([today.dirty, today.clean], [1, 1]);
  assert.ok(second.water.stamp > first.water.stamp);
});

test("Any building can be the first one", async () => {
  for (const { id } of BUILDINGS) {
    const t = town();
    await t.tell(id, "tap", { water: "dirty", colour: "brown" });
    await t.quiet();
    const asking = askingOf(await t.sites_(), id, ROUND_DAY);
    assert.equal(asking.asked.length + asking.records.length, 7, id);
    await t.tell(id, "others");
    await t.quiet();
    assert.equal(askingOf(await t.sites_(), id, ROUND_DAY).open, 0, id);
  }
});

test("A question counts only from a website that says itself that its water is bad", async () => {
  const t = town();
  assert.equal((await t.tell("lakeview", "question", { by: "gulmohar" })).status, 409);
  assert.equal((await t.tell("lakeview", "question", { by: "https://evil.example/" })).status, 422);
  assert.equal((await t.tell("lakeview", "question", { by: "lakeview" })).status, 422);
  assert.equal((await t.tell("lakeview", "question", { by: "constructor" })).status, 422);
  assert.equal(on(await t.sites_(), "lakeview").question, undefined);
});

test("A website that does not answer stops nothing, and is asked again later", async () => {
  const t = town({ down: ["lakeview"] });
  await t.tell("gulmohar", "tap", { water: "dirty", colour: "brown" });
  await t.quiet();
  const first = await t.read("gulmohar", "town.json");
  assert.equal(first.silent.length, 1);
  assert.equal(Object.keys(first.answers).length, 6);
  t.down.length = 0;
  t.pass(30);
  await t.read("gulmohar", "town.json");
  await t.quiet();
  assert.ok(on(await t.sites_(), "lakeview").question);
});

test("The secretary's phone gets the question once, sealed, and nobody else can read it", async () => {
  const t = town();
  const phone = newKeys();
  const { phone: before } = await t.read("lakeview", "home.json");
  assert.ok(before.key && !before.on);
  const subscription = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: phone.publicKey, auth: Buffer.alloc(16, 7).toString("base64url") } };
  assert.equal((await t.tell("lakeview", "phone", { subscription: { ...subscription, endpoint: "https://evil.example/" } })).status, 422);
  assert.equal((await t.tell("lakeview", "phone", { subscription, language: "hi" })).phone.on, true);
  await t.tell("gulmohar", "tap", { water: "dirty", colour: "brown" });
  await t.tell("gulmohar", "tap", { water: "dirty", colour: "yellow" });
  await t.quiet();
  assert.equal(t.calls.filter((c) => c.includes("fcm.googleapis.com")).length, 1);
  assert.equal((await t.tell("lakeview", "phone", { subscription: null })).phone.on, false);
});

test("What is told in one try-out stays in it, and an old code is refused", async () => {
  const t = town();
  await t.tell("gulmohar", "tap", { water: "dirty", colour: "brown" });
  t.pass(ROUND_HOURS * 3600 + 1);
  const { reason } = await t.read("gulmohar", "water.json");
  assert.match(reason, /over/);
  assert.equal((await t.tell("gulmohar", "tap", { water: "clean" })).status, 410);
});

test("Nonsense is refused in words", async () => {
  const t = town();
  assert.equal((await t.tell("gulmohar", "tap", { water: "purple" })).status, 422);
  assert.equal((await t.tell("gulmohar", "tap", { who: "me", water: "clean" })).status, 400);
  assert.equal((await t.tell("gulmohar", "repaired", { said: true })).status, 404);
  assert.equal((await t.tell("gulmohar", "nothing")).status, 404);
  assert.equal((await t.tell(WORKS.id, "tap", { water: "dirty" })).status, 404);
});

test("The notification's lock and stamp follow the web's standards", async () => {
  // The example of RFC 8291, section 5 and appendix A.
  const letter = sealed("When I grow up, I want to be a watermelon", { p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", auth: "BTBZMqHH6r4Tts7J_aSIgg" },
    { salt: Buffer.from("DGv6ra1nlYgDCS1FRnbzlw", "base64url"), sender: { privateKey: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw" } });
  assert.equal(letter.toString("base64url"), "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
  const keys = newKeys();
  const [, token, key] = stamp("https://fcm.googleapis.com/fcm/send/x", keys, { now: START, contact: "https://same-pipe.vercel.app/" }).match(/^vapid t=([^,]+), k=(.+)$/);
  assert.equal(key, keys.publicKey);
  const [head, body, signature] = token.split(".");
  const point = Buffer.from(key, "base64url");
  const open = await crypto.subtle.importKey("raw", point, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  assert.ok(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, open, Buffer.from(signature, "base64url"), Buffer.from(`${head}.${body}`)));
  assert.equal(JSON.parse(Buffer.from(body, "base64url")).aud, "https://fcm.googleapis.com");
});
