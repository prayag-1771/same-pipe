// The small servers behind a try-out of the invented town (src/core/round.js). Every website has its own, and they
// talk to each other as real buildings' servers do: the one with the bad report asks all the others, an asked one
// tells its secretary, and the water department's looks again after every answer. When a building's assistant has told
// another one's what stands in its book, its own server checks that and publishes it. What is told is kept for this
// try-out only, and forgotten after some hours.
// The web's own Request and Response go in and out, so the same code runs on Vercel and on this computer.
import { isClosed, recordOf } from "../core/ask.js";
import { checkedSite } from "../core/neighbours.js";
import { tellingOf } from "../core/logbook.js";
import { checkedTelling } from "../core/notes.js";
import { ROUND_DAY, ROUND_HOURS, inRound, pageInRound, roundBegan, roundClock, roundIsOn } from "../core/round.js";
import { dirtyBelow } from "../core/trial.js";
import { areaOf, backupPipes, worksDays } from "../core/works.js";
import { hasReported, keepPhone, phoneFor, readyPhone, ring, toAsk } from "./asking.mjs";
import { openReader } from "./reader.mjs";
import { Refused, TELL, factsOf, keepTold, nothingYet, takeQuestion } from "./store.mjs";

const PATIENCE_MS = 8000;
const MOST_BYTES = 4096;
/** So many changes are more than anybody makes in one try-out. */
const MOST_CHANGES = 400;
/** A question or a look that got lost on the way is sent again after this long. */
const AGAIN_MS = 8000;
/** The host may run several copies of a server. After a change the others are up to two seconds behind (measured). So every
 *  published file has a stamp that grows with each change, whoever has seen a newer one says so (`known`), and an older
 *  state is looked up again after each of these waits. */
const PAUSES_MS = [100, 200, 300, 400, 500, 600];
const sleep = (ms) => new Promise((done) => { setTimeout(done, ms); });
/** The address of the recorded five days, where only the book is read: /live/days/api/book. */
const DAYS = "days";
/** The invented secretaries, when they answer by themselves. */
const INVENTED = "0".repeat(32);
const OPEN = { "access-control-allow-origin": "*" };

const json = (value, status = 200, headers = {}) => new Response(`${JSON.stringify(value)}\n`, { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", ...headers } });

/** The stamp of what a server published. */
const stampOf = (file) => (Number.isSafeInteger(file?.stamp) ? file.stamp : 0);
/** Two lists of stamps, {id: stamp}, as one: the newer one of every website. */
const newest = (a, b) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((id) => [id, Math.max(a[id] ?? 0, b[id] ?? 0)]));
/** Is there a website in `a` that is further than `b` knows? */
const further = (a, b = {}) => Object.entries(a).some(([id, stamp]) => stamp > (b[id] ?? 0));

async function readJson(url, fetch) {
  const response = await fetch(url, { signal: AbortSignal.timeout(PATIENCE_MS) });
  if (!response.ok) {
    throw new Error(`${url} answered ${response.status}`);
  }
  return response.json();
}

/**
 * What every website's server does in the same way: find the try-out in the address, keep what it knows, and answer.
 * `store` is {get(key), set(key, value, seconds)}. `later` takes work that goes on after the answer has left.
 * `read(file, round)` and `tell(what, said, round)` are the site's own part. `round` is {code, clock, now, load, change}.
 * `always(what, said)` answers what needs no try-out, or gives nothing.
 */
function server({ store, later, now, pause, fresh, read, tell, always = () => null }) {
  /** What this copy of the server saw last. Another copy may know more, or this one may know what is still being stored. */
  const seen = new Map();
  /** One change after the other, so that two presses at the same moment both count. */
  const queue = new Map();
  const load = async (code, known = 0) => {
    for (let i = 0; ; i += 1) {
      const [stored, own] = [await store.get(code).catch(() => null), seen.get(code)];
      const state = !stored || own?.stamp > stored.stamp ? own ?? { ...fresh(), stamp: 0, changes: 0 } : stored;
      if (state.stamp >= known || i === PAUSES_MS.length) {
        return structuredClone(state);
      }
      await pause(PAUSES_MS[i]);
    }
  };
  const change = (code, act, known) => {
    const turn = (queue.get(code) ?? Promise.resolve()).catch(() => {}).then(async () => {
      const state = await load(code, known);
      state.changes += 1;
      state.stamp = Math.max(now() - roundBegan(code), state.stamp + 1); // By the time, so that two copies never count the same.
      if (state.changes > MOST_CHANGES) {
        throw new Refused(429, "Too much was told in this try-out. Start a new one.");
      }
      const result = await act(state);
      seen.set(code, state);
      while (seen.size > 200) {
        seen.delete(seen.keys().next().value);
      }
      await store.set(code, state, ROUND_HOURS * 3600);
      return result;
    });
    queue.set(code, turn);
    const done = () => queue.get(code) === turn && queue.delete(code);
    turn.then(done, done);
    return turn;
  };
  return async function handle(request) {
    try {
      const url = new URL(request.url);
      const [, code, file] = url.pathname.match(/\/live\/([^/]+)\/(.+)$/) ?? [null, url.searchParams.get("code"), url.searchParams.get("file")];
      const time = now();
      if (!code || !file) {
        throw new Refused(404, "Not found");
      }
      if (code !== DAYS && !roundIsOn(code, time)) {
        return json({ reason: "This try-out is over.", now: time }, 410);
      }
      const known = Number(url.searchParams.get("known")) || 0;
      const round = { code, now: time, clock: roundClock(code, time), load: () => load(code, known), change: (act) => change(code, act, known), later };
      if (request.method === "POST" && file.startsWith("api/")) {
        if (!/^application\/json\b/i.test(request.headers.get("content-type") ?? "")) {
          throw new Refused(415, "Send JSON.");
        }
        const body = await request.text();
        if (body.length > MOST_BYTES) {
          throw new Refused(413, "That is too long.");
        }
        let said;
        try {
          said = JSON.parse(body);
        } catch {
          throw new Refused(400, "That is not JSON.");
        }
        if (code === DAYS) {
          const answer = await always(file.slice(4), said ?? {});
          return answer ? json(answer) : json({ reason: "Not found" }, 404);
        }
        return json(await tell(file.slice(4), said ?? {}, round));
      }
      if (request.method !== "GET" || code === DAYS) {
        throw new Refused(405, "Only GET and POST.");
      }
      const answer = await read(file, round, request);
      if (!answer) {
        throw new Refused(404, "Not found");
      }
      return json(answer, 200, /^(water|works)\.json$/.test(file) ? OPEN : {});
    } catch (error) {
      if (!(error instanceof Refused)) {
        console.error(error);
      }
      return json({ reason: error instanceof Refused ? error.message : "Something went wrong here." }, error instanceof Refused ? error.status : 500);
    }
  };
}

/** What one browser told today. */
function mineOf(day, who) {
  const by = (what) => (who && day?.[what]?.who === who ? day[what] : null);
  const { at, ...tap } = (who && day?.taps[who]) || {};
  return { ...(at && { tap }), ...(by("came") && { came: by("came").at }), ...(by("strip") && { strip: by("strip").level }), ...(by("street") && { street: by("street").water }) };
}

/** How one website's server reaches the others in a try-out. `sites` is {id: address}, the department's included. */
function road({ id, sites, works, fetch }) {
  const at = (other, code) => inRound(sites[other], code);
  /** Tell another website's server something. Gives its answer, or null when it did not take it. */
  const post = (other, code, what, said, known = 0) => fetch(`${at(other, code)}api/${what}?known=${known}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(said), signal: AbortSignal.timeout(PATIENCE_MS) }).then((response) => (response.ok ? response.json() : null)).catch(() => null);
  /** What all the other buildings publish now, at least as new as `known`, {id: stamp}, says. Gives {files: {address:
   *  file}, others: [checked], silent: [addresses], stamps: {id: stamp}}. */
  const readOthers = async (code, known = {}) => {
    const answers = await Promise.all(Object.keys(sites).filter((other) => other !== id && other !== works).map(async (other) => {
      const address = `${at(other, code)}water.json`;
      const file = await readJson(`${address}?known=${known[other] ?? 0}`, fetch).catch(() => null);
      const site = checkedSite(file, address);
      return site?.id === other ? { address, file, site } : { address };
    }));
    const good = answers.filter((a) => a.site);
    return { files: Object.fromEntries(good.map((a) => [a.address, a.file])), others: good.map((a) => a.site), silent: answers.filter((a) => !a.site).map((a) => a.address), stamps: Object.fromEntries(good.map((a) => [a.site.id, stampOf(a.file)])) };
  };
  return { at, post, readOthers };
}

/**
 * One building's server. `water` is its file as the third morning begins (morningFile in publish.mjs), `notes` its
 * book, `sides` the neighbours whose names may stand in it, and `sites` the address of every website in the town.
 * `model` is the address of the language model that reads the book, and `kept` an earlier reading for when none answers.
 */
export function openBuilding({ id, water, notes, sides = [], sites, works, store, later = (work) => work, now = Date.now, pause = sleep, fetch = (...all) => globalThis.fetch(...all), feeds, leakBefore, model = null, kept = null, read = model && openReader({ model, origin: new URL(sites[id]).origin, fetch }) }) {
  const { at, post, readOthers } = road({ id, sites, works, fetch });
  const start = water.days.find((d) => d.day === ROUND_DAY);

  /** A new try-out. `heardOf` has the stamp of what each of the others said last: {id: stamp}. */
  const fresh = () => ({ ...nothingYet(), heardOf: {} });
  /** The public file: the story's days, and today as far as it was told in this try-out. */
  const publish = (state, code) => {
    const told = factsOf(state.days[ROUND_DAY]);
    const today = { ...start, ...told, dirty: start.dirty + told.dirty, clean: start.clean + told.clean, ill: told.ill === "none" ? start.ill : told.ill };
    return {
      ...water, stamp: state.stamp, page: pageInRound(sites[id], code), neighbours: water.neighbours.map((address) => new URL(`live/${code}/water.json`, address).href),
      days: water.days.map((d) => (d.day === ROUND_DAY ? today : d)),
    };
  };
  /** Its book: what stood in it, and what was added in this try-out. */
  const book = (state, who) => [...notes, ...(state.days[ROUND_DAY]?.notes ?? []).map(({ id: note, kind, text, who: by }) => ({ day: ROUND_DAY, kind, text, id: note, mine: Boolean(who) && by === who }))];
  /** Everything its own page shows. `mine` is what this browser told, so it is not kept there. */
  const home = (state, { code, clock }, who) => ({
    water: publish(state, code), address: `${at(id, code)}water.json`, valve: state.valve, clock, needsKey: false, mine: mineOf(state.days[ROUND_DAY], who),
    notes: book(state, who),
    days: water.days.map(({ day }) => ({ day })), phone: phoneFor(state, who),
  });

  /** Read all the others, and ask those that have no answer. Gives how far every website is then: {id: stamp}. */
  async function askOthers({ code, clock, load, change }) {
    const own = await load();
    const { others, stamps } = await readOthers(code, own.heardOf);
    const asked = await Promise.all(toAsk(others, ROUND_DAY).map(async ({ id: other }) => [other, stampOf(await post(other, code, "question", { by: id, at: clock, stamp: own.stamp }, stamps[other]))]));
    return change((state) => {
      state.askedAt = now();
      state.heardOf = newest(newest(state.heardOf, stamps), Object.fromEntries(asked));
      return { ...state.heardOf, [id]: state.stamp };
    });
  }
  /** The water department looks at all answers again after every change, at answers no older than `known`. Gives what it
   *  publishes then. `last` is what it published before, when we have read it. */
  const tellWorks = async (code, known, last) => (await post(works, code, "look", { by: id, known }, stampOf(last)))?.works;
  const reports = (state) => Boolean(factsOf(state.days[ROUND_DAY]).reported);

  /** The website that asks us something, when it is one of this town where somebody reported bad water today. */
  async function askerOf(by, round, stamp) {
    if (!Object.hasOwn(sites, by ?? "") || by === works) {
      throw new Refused(422, "No website of this town asks that.");
    }
    const address = `${at(by, round.code)}water.json`;
    const asker = checkedSite(by === id ? publish(await round.load(), round.code) : await readJson(`${address}?known=${stampOf({ stamp })}`, fetch).catch(() => null), address);
    if (!hasReported(asker, ROUND_DAY)) {
      throw new Refused(409, "That website has not reported bad water.");
    }
    return asker;
  }

  async function question({ by, stamp }, round) {
    if (by === id) {
      throw new Refused(422, "No website of this town asks that.");
    }
    const asker = await askerOf(by, round, stamp);
    const { told, phone, now: mine } = await round.change((state) => {
      const known = recordOf(checkedSite(publish(state, round.code), asker.address), ROUND_DAY);
      return { told: !known && takeQuestion(state, { by, at: round.clock }, ROUND_DAY), phone: state.phone, now: state.stamp };
    });
    if (told && phone?.list.length) {
      round.later(tellPhones(phone, asker, round));
    }
    return { ok: true, stamp: mine };
  }

  /** What our assistant told the one of `by` about the street, as that building's own server hands it back to us. It
   *  counts only as far as our own book bears it out. */
  async function told({ by, entries, stamp }, round) {
    await askerOf(by, round, stamp);
    const list = checkedTelling(book(await round.load()), entries, sides);
    const mine = await round.change((state) => {
      keepTold(state, { by, at: round.clock, list }, ROUND_DAY);
      return state.stamp;
    });
    return { ok: true, stamp: mine };
  }

  /** What stands in the book about the street. The book itself never leaves this server. */
  async function fromBook(entries, day) {
    const answer = await tellingOf(entries.filter((n) => n.day <= day), sides, { day, read, kept });
    if (!answer) {
      throw new Refused(503, "Our book cannot be read at the moment.");
    }
    return { ok: true, ...answer };
  }

  /** Our assistant has heard what stands in the book of `from`. That building's server checks it once more and publishes
   *  it, and the water department looks again. */
  async function heard({ from, entries, who }, round) {
    if (!Object.hasOwn(sites, from ?? "") || from === works || !Array.isArray(entries)) {
      throw new Refused(422, "No website of this town told that.");
    }
    const { stamp, heardOf } = await round.load();
    const there = from === id ? await told({ by: id, entries }, round) : await post(from, round.code, "told", { by: id, stamp, entries: entries.slice(0, 8) }, heardOf[from]);
    if (!there) {
      throw new Refused(409, "That building's website does not confirm it.");
    }
    // Noted here as well, so that nobody who asks us later gets to see less.
    const known = await round.change((state) => {
      state.heardOf = newest(state.heardOf, from === id ? {} : { [from]: stampOf(there) });
      return { ...state.heardOf, [id]: state.stamp };
    });
    await tellWorks(round.code, known);
    return home(await round.load(), round, who);
  }

  /** The question on every phone that was turned on for this building. */
  async function tellPhones(phone, asker, { code, change }) {
    const page = `${pageInRound(sites[id], code)}#ask`;
    const gone = await ring(phone, asker, (who) => ({ page, tell: `${at(id, code)}api/tap`, said: { who } }), { contact: sites[id], fetch });
    if (gone.length) {
      await change((state) => { state.phone.list = state.phone.list.filter((p) => !gone.includes(p.endpoint)); });
    }
  }

  return server({
    store, later, now, pause, fresh,
    always: (what, said) => (what === "book" ? fromBook(notes, Number.isInteger(said.day) ? said.day : ROUND_DAY) : null),
    async read(file, round, request) {
      const who = String(request.headers.get("x-who") ?? "");
      if (file === "water.json") {
        return publish(await round.load(), round.code);
      }
      if (file === "home.json") {
        let state = await round.load();
        if (!state.phone) {
          await round.change(readyPhone);
          state = await round.load();
        }
        return home(state, round, who);
      }
      if (file === "town.json") {
        const state = await round.load();
        const [town, department] = await Promise.all([readOthers(round.code, state.heardOf), readJson(`${at(works, round.code)}works.json`, fetch).catch(() => null)]);
        if (reports(state) && toAsk(town.others, ROUND_DAY).length && now() - (state.askedAt ?? 0) > AGAIN_MS) {
          round.later(askOthers(round));
        }
        // What the department said may follow from older answers than these. Then it looks again before the page reads it.
        const known = { ...town.stamps, [id]: state.stamp };
        const searched = reports(state) || town.others.some((site) => hasReported(site, ROUND_DAY));
        return { answers: town.files, silent: town.silent, works: (department && searched && further(known, department.basedOn) && await tellWorks(round.code, known, department)) || department };
      }
      return null;
    },
    async tell(what, said, round) {
      if (what === "book") {
        return fromBook(book(await round.load()), ROUND_DAY);
      }
      const between = { question, told, heard }[what];
      if (between) {
        return between(said, round);
      }
      if (what === "others") {
        // The invented secretaries look at their taps by themselves. What they see follows from the leak in the story.
        const { others, stamps } = await readOthers(round.code, (await round.load()).heardOf);
        const bad = dirtyBelow(feeds, leakBefore);
        const open = others.filter((s) => { const { question: asked } = s.days.find((d) => d.day === ROUND_DAY) ?? {}; return asked && !recordOf(s, ROUND_DAY) && !isClosed(s, round.clock); });
        const pressed = await Promise.all(open.map(async (s) => [s.id, stampOf((await post(s.id, round.code, "tap", { who: INVENTED, gate: true, ...(bad.includes(s.id) ? { water: "dirty", colour: "brown" } : { water: "clean" }) }, stamps[s.id]))?.water)]));
        const known = await round.change((state) => {
          state.heardOf = newest(newest(state.heardOf, stamps), Object.fromEntries(pressed));
          return { ...state.heardOf, [id]: state.stamp };
        });
        await tellWorks(round.code, known); // Whoever asked reads next what follows from these answers.
        return { ok: true, answered: open.map((s) => s.id), stamp: known[id] };
      }
      if (!/^[a-f0-9]{16,64}$/.test(said.who ?? "")) {
        throw new Refused(400, "The answer does not say which browser it comes from.");
      }
      if (what === "phone") {
        await round.change((state) => keepPhone(state, said));
        return home(await round.load(), round, said.who);
      }
      if (!Object.hasOwn(TELL, what) || what === "repaired") {
        throw new Refused(404, "Not found");
      }
      const [before, state] = await round.change((s) => {
        const reported = reports(s);
        TELL[what](s, said, { who: said.who, date: ROUND_DAY, clock: round.clock, homes: water.homes - start.dirty - start.clean });
        return [reported, structuredClone(s)];
      });
      if (what === "tap" && !before && reports(state)) {
        round.later(askOthers(round).then((known) => tellWorks(round.code, known)));
      } else if (["tap", "strip", "street"].includes(what)) {
        round.later(tellWorks(round.code, { [id]: state.stamp }));
      }
      return home(state, round, said.who);
    },
  });
}

/**
 * The water department's server. It looks at the buildings' files after every answer, closes the valves of a pipe that
 * is found, and starts the backup supply when somebody there has pressed the button. `city` has the pipes, `place` is
 * the department itself: {id, name, nameHi, tank}.
 */
export function openDepartment({ place, city, sites, store, later = (work) => work, now = Date.now, pause = sleep, fetch = (...all) => globalThis.fetch(...all) }) {
  const { readOthers } = road({ id: place.id, sites, works: place.id, fetch });
  const net = areaOf(city, place.tank);
  const fresh = () => ({ log: { turned: {}, approved: {} }, days: Array.from({ length: ROUND_DAY }, (_, i) => ({ day: i + 1, closed: [], repaired: [], buildings: {} })), at: 0, backup: [], basedOn: {} });

  /** Look at every building's answers, none of them older than `known` says, and let the valves follow. */
  async function look(round, { approve = false, known = {} } = {}) {
    const at = now();
    const { others, silent, stamps } = await readOthers(round.code, newest((await round.load()).basedOn, known));
    return round.change((state) => {
      if (further(state.basedOn, { ...state.basedOn, ...stamps })) {
        return state; // Two answers came close together, and the look at the newer one was faster.
      }
      const work = () => worksDays(net, others, ROUND_DAY, state.log);
      let days = work();
      const today = () => days.at(-1);
      if (today().closed.length) {
        const before = JSON.stringify(state.log);
        state.log.turned[ROUND_DAY] ??= round.clock;
        if (approve && today().starts) {
          state.log.approved[ROUND_DAY] ??= round.clock;
        }
        days = before === JSON.stringify(state.log) ? days : work();
      } else if (state.log.turned[ROUND_DAY] && silent.length) {
        return state; // A website did not answer just now. That opens no valve.
      } else {
        state.log = { turned: {}, approved: {} };
      }
      Object.assign(state, { days, at: Math.max(at, state.at), backup: backupPipes(net, others), basedOn: newest(state.basedOn, stamps) });
      return state;
    });
  }
  /** `basedOn` has the stamps of the buildings' files behind it. */
  const publish = ({ days, backup, stamp, basedOn }, { code }) => ({
    version: 1, note: "Invented department of an invented town. Its valves, pipes and crews are simulated.",
    id: place.id, name: place.name, nameHi: place.nameHi, page: pageInRound(sites[place.id], code), backup, days, stamp, basedOn,
  });
  /** What it knew last, or a new look when that is old and a pipe is still searched for. */
  const latest = async (round) => {
    const state = await round.load();
    return !state.backup.length || (!state.log.turned[ROUND_DAY] && now() - state.at > 2 * AGAIN_MS) ? look(round) : state;
  };

  return server({
    store, later, now, pause, fresh,
    async read(file, round) {
      if (file === "works.json") {
        return publish(await latest(round), round);
      }
      if (file === "town.json") {
        const before = await latest(round);
        const { files, silent, stamps } = await readOthers(round.code, before.basedOn);
        const state = further(stamps, before.basedOn) ? await look(round, { known: stamps }) : before;
        return { answers: files, silent, log: state.log, clock: round.clock, stamp: state.stamp };
      }
      return null;
    },
    async tell(what, said, round) {
      if (what === "look") {
        const known = Object.fromEntries(Object.keys(sites).map((id) => [id, stampOf({ stamp: said.known?.[id] })]));
        return { ok: true, works: publish(await look(round, { known }), round) };
      }
      if (what === "start") {
        const state = await look(round, { approve: true });
        if (!state.log.approved[ROUND_DAY]) {
          throw new Refused(409, "No backup supply waits to be started.");
        }
        return { ok: true, log: state.log, clock: round.clock, stamp: state.stamp };
      }
      throw new Refused(404, "Not found");
    },
  });
}

/** A store in this computer's memory, for the servers of `npm run serve` and the tests. */
export function memory() {
  const kept = new Map();
  return {
    get: async (key) => (kept.has(key) && kept.get(key).until > Date.now() ? structuredClone(kept.get(key).value) : null),
    set: async (key, value, seconds) => { kept.set(key, { value: structuredClone(value), until: Date.now() + seconds * 1000 }); },
  };
}
