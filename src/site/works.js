// The page of the water department's duty desk. It reads what the buildings' websites publish, shows the day's jobs at
// the side and in the city, and takes down a look at a street tap or a crew's test. In a try-out (core/round.js) it
// follows the answers as they come, and one click here starts the backup supply. What the answers mean, and every
// sentence and number, comes from desk.js.
import { readAll, sitesAmong } from "../core/neighbours.js";
import { ROUND_DAY, TRY_OUT, pageInRound } from "../core/round.js";
import { Ledger, sendInChat } from "./chat.js";
import { listenToStrip } from "./city/lit.js";
import { openCity } from "./city/open.js";
import { closingPlan, deskDay, deskFacts, openDesk, pipeBefore, pipeLine, placeCalled, testWords } from "./desk.js";
import { House } from "./house.js";
import { $, make, stayAtPart, writeRows, writeSteps } from "./parts.js";
import { keepLooking, nextLook, noRound, roundLinked, startRound } from "./round.js";
import { BUILDINGS, LOG, TOWN, WORKS } from "./town.js";

const CALM = matchMedia("(prefers-reduced-motion: reduce)").matches;
/** On a phone the city is above the box, so what opens in the box is shown from the top of the page. */
const PHONE = matchMedia("(max-width: 999px)");
/** On the recorded days the websites are asked again this often while the page is open. */
const AGAIN_MS = 5 * 60_000;
/** The code of the try-out this desk is in, or null on the recorded days. */
const ROUND = roundLinked();
/** In a try-out the desk's own server reads the websites and turns the valves. */
const server = ROUND && new House(WORKS.id, `live/${ROUND}/`);
const DAYS = ROUND ? TOWN.days.filter((d) => d.day <= ROUND_DAY) : TOWN.days;
/** The building whose page opens when somebody wants to report bad water. */
const FIRST = BUILDINGS.find((b) => b.id === "gulmohar") ?? BUILDINGS[0];
const page = $("city");
const panels = [...document.querySelectorAll(".panel")];
const ICONS = {
  asked: "M4 4h11a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H9l-4 3v-3H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm15 5h1a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-1v3l-4-3h-4a2 2 0 0 1-2-2v-1.500h7a3 3 0 0 0 3-3z",
  start: "M10.700 2.500h2.600v9h-2.600zM7 5.300l1.500 2.200a6 6 0 1 0 7 0L17 5.300a8.600 8.600 0 1 1-10 0z",
  between: "M6.5 3H18a1.5 1.5 0 0 1 1.5 1.5v16H7A2.5 2.5 0 0 1 4.5 18V5a2 2 0 0 1 2-2zM7 16.5a1.2 1.2 0 0 0 0 2.4h10.5v-2.4zM8.5 6.5v1.8h7V6.5zm0 3.700V12h5v-1.8z",
  answers: "M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
  closed: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM6 10.500h12v3H6z",
  round: "M3 5h2v10H3zM19 9h2v10h-2zM6 7h7a2 2 0 0 1 2 2v2h3v6h-7a2 2 0 0 1-2-2v-2H6z",
  drink: "M12 3c3.900 5.200 6.500 7.900 6.500 11.200a6.500 6.500 0 0 1-13 0C5.500 10.900 8.100 8.200 12 3z",
  test: "M10 3a7 7 0 0 1 5.600 11.200l5 5-1.900 1.900-5-5A7 7 0 1 1 10 3zm0 2.600a4.400 4.400 0 1 0 0 8.800 4.400 4.400 0 0 0 0-8.800z",
  look: "M9 3h7v2h-2.500v2.200h2A5.500 5.500 0 0 1 21 12.700V15h-4v-2.300a1.500 1.500 0 0 0-1.500-1.500H3v-4h8.500V5H9zM19 17c1.200 1.700 1.900 2.600 1.900 3.500a1.900 1.900 0 0 1-3.800 0c0-.9.700-1.800 1.900-3.500z",
  tank: "M5 3h14v3h-1.500v12H19v3h-3v-3H8v3H5v-3h1.500V6H5zm4 6v2h6V9z",
  mended: "M14.500 3a5.200 5.200 0 0 1 6 6.800l-3.300-.6-1.700-1.700.6-3.200zM13 8.200l2.800 2.800-8.700 8.700a2 2 0 0 1-2.800-2.800zM4 3.500l2.200-.5 5 5-1.700 1.700-5-5zM14.800 13.300l5.700 5.700-1.900 1.900-5.700-5.700z",
};

let world = null; // The city, its plan for drawing, and small helpers, once they are loaded.
let desk = null;
let stage = null;
let today = null;
/** What is on screen, and what somebody wrote down here: `taps` by day, `tests` by pipe. */
const now = { day: ROUND ? ROUND_DAY : TOWN.today, panel: "today", job: null, place: null, pipe: null, taps: {}, tests: {}, sites: [], silent: [], read: null, built: 0, plan: null, clock: "", seen: "", changedAt: Date.now() };
const nameOf = (id) => BUILDINGS.find((b) => b.id === id)?.name ?? id;

// ---- the city --------------------------------------------------------------------------------------------------

/** The names of the tanks, and of the buildings with a website: a red dot where the homes say dirty, a green one where they say clean, a dark one where no water comes. */
const names = () => [
  ...today.answers.map((a) => ({ key: a.id, kind: "building", text: a.name, on: { place: a.id }, level: { dirty: "strong", clean: "none", dry: "dry" }[a.look] })),
  ...world.city.tanks.map((t) => ({ key: t.id, kind: "note", text: world.net.at.get(t.id).name, on: { tank: t.id } })),
];

function view() {
  const shown = (marks, bands) => ({ ...today.view, marks: [...marks, ...names()], bands });
  const of = {
    job: () => (now.job.trucks.length ? { ...shown(now.job.marks, now.job.bands), trucks: now.job.trucks } : shown(now.job.marks, now.job.bands)),
    place: () => shown([{ key: now.place, kind: "building", text: world.net.at.get(now.place).name, on: { place: now.place } }, ...today.marks], today.bands),
    pipe: () => ({ ...now.pipe.view, marks: [...now.pipe.marks, ...names().slice(-world.city.tanks.length)], bands: now.pipe.bands }),
    plan: () => {
      const { bands, marks } = world.plannedPipes(now.plan.list.slice(0, now.plan.built));
      return { ...world.calm, bands: [...bands, ...world.plannedPipes(now.plan.list.slice(now.plan.built)).bands.map((b) => ({ ...b, strong: 0.3 }))], marks: [...marks, ...names().slice(-world.city.tanks.length)] };
    },
  };
  return of[now.panel]?.() ?? shown(today.marks, today.bands);
}

function draw(where) {
  if (stage && today) {
    stage.show(view());
    if (where) {
      stage.look(where === "round" ? today.look : where);
    }
  }
}

// ---- the box at the side -----------------------------------------------------------------------------------------

const toTop = () => page.scrollIntoView({ behavior: CALM ? "auto" : "smooth" });

function open(id, where, { quiet = false } = {}) {
  if (quiet) {
    draw();
    return;
  }
  if (PHONE.matches && id !== now.panel) {
    toTop();
  }
  now.panel = id;
  panels.forEach((p) => p.classList.toggle("on", p.id === id));
  $(id).parentElement.scrollTop = 0;
  document.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tab === id || (b.dataset.tab === "today" && id === "job"))));
  if (id !== "place") {
    $("building").value = "";
  }
  draw(where);
}

/** Work the day out again and write what every panel says about it. */
function work() {
  today = deskDay(desk, now.sites, now.day, { taps: now.taps[now.day], tests: now.tests });
  $("n-shut").textContent = today.shut;
  $("n-dirty").textContent = world.whole(today.homes.dirty);
  $("n-dirty").nextElementSibling.textContent = today.homes.dirty === 1 ? " home" : " homes";
  $("n-dry").textContent = world.whole(today.homes.dry);
  $("days").replaceChildren(...(ROUND ? [] : DAYS).map(({ day }) => {
    const button = make("button", { type: "button", textContent: `Day ${day}` });
    button.setAttribute("aria-pressed", String(day === now.day));
    button.addEventListener("click", () => showDay(day));
    return button;
  }));
  $("today-when").textContent = [ROUND && now.day === ROUND_DAY ? "This morning" : `Day ${now.day}`, today.turned && `valves closed at ${today.turned}`, today.approved && `backup supply started at ${today.approved}`].filter(Boolean).join(", ");
  $("today-says").textContent = today.headline;
  writeStart();
  $("jobs").replaceChildren(...today.jobs.map((job) => {
    const button = make("button", { type: "button" }, icon(job.kind), make("b", { textContent: job.title }), make("span", { textContent: job.small }));
    button.dataset.level = job.level;
    button.addEventListener("click", () => openJob(job.id));
    return make("li", {}, button);
  }));
  const taps = Object.entries(now.taps[now.day] ?? {});
  $("taken").hidden = !taps.length;
  $("taken-says").textContent = `You wrote down: ${taps.map(([id, tap]) => `${world.net.at.get(id).name} ${tap}`).join(", ")}.`;
  $("said").replaceChildren(...today.answers.map((a) => {
    const button = make("button", { type: "button", textContent: a.name });
    button.addEventListener("click", () => openPlace(a.id));
    const row = make("tr", {}, make("th", { scope: "row" }, button), make("td", { textContent: a.dirty || "", className: "bad" }), make("td", { textContent: a.clean || "" }), make("td", { textContent: a.tap ?? "", className: a.tap === "dirty" ? "bad" : "" }));
    row.dataset.look = a.dirty + a.clean || a.look === "dry" ? a.look : "none";
    return row;
  }));
  $("read-at").textContent = `${now.sites.length} of ${BUILDINGS.length} websites answered${now.read ? ` at ${now.read}` : ""}.${now.silent.length ? ` No answer from ${now.silent.map(nameOf).join(", ")}.` : ""}`;
}

/** The one click that starts the backup supply, while it is waited for. Before anybody reported bad water, where to do that. */
function writeStart() {
  const { start } = today;
  const homes = start && `${world.many(start.homes, "home")} ${start.homes === 1 ? "waits" : "wait"}. Water then comes round by ${world.net.at.get(start.by).name}.`;
  $("start").hidden = !start;
  $("start-says").textContent = start ? homes : "";
  document.querySelectorAll("[data-start]").forEach((b) => { b.disabled = false; b.textContent = "Start the backup supply"; });
  const quiet = Boolean(ROUND) && !today.shut && !today.answers.some((a) => a.reported);
  $("quiet").hidden = !quiet;
  if (quiet) {
    $("today-says").textContent = "No report yet this morning";
  }
  $("live-clock").textContent = now.clock;
}

/** One click, and the backup pipe opens. */
async function startSupply() {
  document.querySelectorAll("[data-start]").forEach((b) => { b.disabled = true; b.textContent = "Starting…"; });
  const failed = await server.ask("start");
  await look();
  if (failed && today.start) {
    writeStart();
    $("start-says").textContent = "That did not work. Please press again.";
  }
  return !failed;
}

/** In a try-out: read what is new, and show it. What somebody has open stays open, unless a valve turned. */
async function look() {
  const stand = () => [today.shut, Boolean(today.start), today.approved].join();
  const before = stand();
  if (!(await read())) {
    $("live-clock").textContent = now.clock;
    return;
  }
  work();
  writeLog();
  if (stand() !== before) {
    open("today", "round");
    stage?.run(3);
  } else if (now.panel === "job" && today.jobs.some((j) => j.id === now.job.id)) {
    openJob(now.job.id, { quiet: true });
  } else if (now.panel === "place") {
    openPlace(now.place, { quiet: true });
  } else {
    draw();
  }
}

function icon(kind) {
  const [svg, path] = ["svg", "path"].map((tag) => document.createElementNS("http://www.w3.org/2000/svg", tag));
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  path.setAttribute("d", ICONS[kind]);
  path.setAttribute("fill-rule", "evenodd");
  svg.append(path);
  return svg;
}

function showDay(day) {
  now.day = day;
  const url = new URL(location.href);
  url.searchParams.set("day", day);
  history.replaceState(null, "", url);
  work();
  open("today", "round");
  if (PHONE.matches) {
    toTop();
  }
}

function openJob(id, { quiet = false } = {}) {
  const job = today.jobs.find((j) => j.id === id);
  now.job = job;
  $("job-title").textContent = job.title;
  $("job-text").replaceChildren(...job.text.map((textContent) => make("p", { textContent })));
  writeRows($("job-rows"), job.rows);
  $("job-tags").replaceChildren(...job.tags.map((textContent) => make("li", { textContent })));
  writeSteps($("job-table"), { closed: "found", between: "found", round: "ways", start: "ways" }[job.kind] ?? job.kind, job.head, job.table);
  $("job-start").hidden = job.kind !== "start";
  $("job-bar").hidden = !job.test;
  if (job.test) {
    writeBar(job.test);
  }
  $("job-test").hidden = !job.test || job.test.next === null;
  $("job-tap").hidden = !job.ask || Boolean(ROUND);
  $("job-site").hidden = !job.ask || !ROUND;
  $("job-site").href = (ROUND && job.ask && today.answers.find((a) => a.id === job.ask)?.page) || "";
  $("job-only").hidden = (!job.ask || Boolean(ROUND)) && job.kind !== "test";
  $("job-only").textContent = `${ROUND ? "The crew is simulated" : "This is a replay"}, so what you press stays on this screen.`;
  $("job-again").hidden = job.kind !== "test" || !job.test.tests.length;
  $("job-new").hidden = !job.better;
  open("job", job.look, { quiet });
}

/** The closed pipe as a line: what is left to search in red, the tests as numbered dots, and where to test now. */
function writeBar(test) {
  const line = pipeLine(test);
  const at = (node, share) => { node.style.setProperty("--at", share); return node; };
  const rest = make("span", { className: "rest" });
  rest.style.setProperty("--from", line.from);
  rest.style.setProperty("--long", line.long);
  $("job-bar").replaceChildren(rest, ...line.tests.map((t, i) => at(make("i", { className: t.look, textContent: i + 1 }), t.at)), at(make("b", { className: "here", textContent: line.text }), line.here),
    make("small", { className: "start", textContent: line.start }), make("small", { className: "end", textContent: line.end }));
}

/** Somebody from the department looked at a street tap. The desk decides again at once. */
function writeTap(id, tap) {
  now.taps[now.day] = { ...now.taps[now.day], [id]: tap };
  work();
  const next = today.jobs.find((j) => j.kind === "look");
  if (next) {
    openJob(next.id);
  } else {
    open("today", "round");
  }
  return next;
}

/** The crew's test in a closed pipe, at the spot the desk named. `dirty` null starts the search again. */
function writeTest(pipe, dirty) {
  now.tests[pipe] = dirty === null ? [] : [...(now.tests[pipe] ?? []), dirty];
  work();
  openJob(`test ${pipe}`);
}

function openPlace(id, { quiet = false } = {}) {
  const p = world.net.at.get(id);
  const a = today.answers.find((x) => x.id === id);
  now.place = id;
  $("building").value = id;
  $("place-name").textContent = p.name;
  const from = world.supply(world.net, { shut: today.view.red.map((v) => v.pipe), open: today.view.open }).fed.get(id);
  writeRows($("place-rows"), [
    ["Homes", world.whole(p.homes)], ["Its homes say", a ? (a.dirty + a.clean ? `${a.dirty} dirty, ${a.clean} clean` : "nothing yet") : now.silent.includes(id) ? "its website did not answer" : "it has no website yet"],
    ...(a?.tap ? [["Street tap", a.tap]] : []), ["Water comes from", from ? `${world.net.at.get(from.tank).name}, ${world.whole(from.metres)} m` : "nowhere now"],
    ["Pressure, normal day", `${world.one((desk.normal ??= world.pressures(world.net, {})).at.get(id))} m`],
  ]);
  $("place-site").hidden = !a;
  if (a) {
    $("place-site").href = ROUND ? a.page : `${a.page}?day=${now.day}`;
  }
  open("place", `place:${id}`, { quiet });
}

function openPipe(id) {
  const plan = closingPlan(desk, id);
  now.pipe = plan;
  $("pipe-over").textContent = plan.spare ? "" : "If this pipe is closed for work";
  $("pipe-name").textContent = plan.name;
  $("pipe-says").textContent = plan.says;
  $("pipe-says").dataset.level = plan.level;
  $("pipe-text").replaceChildren(...plan.text.map((textContent) => make("p", { textContent })));
  writeRows($("pipe-rows"), plan.rows);
  writeSteps($("pipe-table"), "ways", plan.head, plan.table);
  open("pipe", plan.look);
  return plan;
}

const typed = (id) => Math.max(0, Number($(id).value) || 0);

const planWith = (built) => world.pipesPlan(world.net, world.city.better, { built, price: typed("price"), valve: typed("valve"), money: typed("money") });

/** The new pipes and valves in the order to build them. With a price and an amount of money, as many as it pays for. */
function openPlan({ built = now.built, where = "whole" } = {}) {
  now.built = built;
  const plan = planWith(built);
  now.plan = plan;
  $("built").value = plan.built;
  $("built").disabled = Boolean(typed("price") && typed("money"));
  $("built-now").textContent = plan.built;
  $("plan-says").textContent = plan.can === plan.of ? `Any one of the ${plan.of} pipes can be closed` : `${plan.can} of ${plan.of} pipes can be closed without dry homes`;
  $("plan-says").dataset.level = plan.can === plan.of ? "none" : "careful";
  writeRows($("plan-rows"), [["New pipe to lay", `${world.whole(plan.metres)} m`], ["New valves", plan.valves], ...(plan.cost ? [[typed("valve") ? "Cost" : "Cost of the pipes", `₹${world.whole(plan.cost)}`]] : [])]);
  $("new-pipes").replaceChildren(...plan.list.map((thing, i) => {
    const { title, small, look } = world.thingToBuild(world.net, thing);
    const button = make("button", { type: "button" }, ...(thing.cost ? [make("b", { textContent: `₹${world.whole(thing.cost)}` })] : []), make("span", { textContent: title }), make("small", { textContent: small }));
    button.addEventListener("click", () => openPlan({ built: i + 1, where: look }));
    return make("li", { className: i < plan.built ? "built" : "" }, button);
  }));
  open("plan", where);
  return plan;
}

/** The log: what the homes said each day and what followed, without anything somebody wrote down here. */
function writeLog() {
  $("log-days").replaceChildren(...DAYS.map(({ day }) => {
    const d = deskDay(desk, now.sites, day);
    const said = d.answers.filter((a) => a.dirty + a.clean);
    const dirty = said.reduce((n, a) => n + a.dirty, 0);
    const button = make("button", { type: "button", textContent: `Day ${day}` });
    button.addEventListener("click", () => { showDay(day); toTop(); });
    return make("tr", {}, make("th", { scope: "row" }, button), make("td", { textContent: `${dirty} of ${said.reduce((n, a) => n + a.dirty + a.clean, 0)} homes say dirty, in ${world.many(said.filter((a) => a.dirty).length, "building")}` }),
      make("td", {}, make("ul", {}, ...d.jobs.filter((j) => j.kind !== "test").map((j) => make("li", { textContent: `${j.title}. ${j.small}.` })))));
  }));
}

// ---- what the page's assistant may read and do -----------------------------------------------------------------------

class Page {
  ledger = new Ledger($("ledger"));
  /** The 3D city or its drawing, for the checks in the browser. */
  get stage() { return stage; }

  facts(day = now.day) {
    return deskFacts(day === now.day ? today : deskDay(desk, now.sites, day), { silent: now.silent.map(nameOf) });
  }

  async readDesk(day) {
    await loading;
    return this.facts(day);
  }

  async showDay(day) {
    await loading;
    if (ROUND && day !== ROUND_DAY) {
      return { ok: false, reason: "This desk follows one morning as it happens. The five recorded days are on the page \"See all five days\".", address: new URL(`./?day=${day}`, location.href).href };
    }
    showDay(day);
    return this.facts();
  }

  /** What goes beside the words of every question in a try-out: which one it is. */
  get tryOut() {
    return ROUND ? { [TRY_OUT]: ROUND } : {};
  }

  /** What the confirmation shows before the backup supply starts, or why nothing waits to be started. */
  checkStart() {
    const { start, approved } = today;
    if (start) {
      return { "Homes without water": world.whole(start.homes), "Water comes round by": world.net.at.get(start.by).name };
    }
    return { refusal: approved ? `The backup supply was started at ${approved}.` : ROUND ? "No backup supply waits to be started. First a building has to report bad water, and the leaking pipe has to be found." : `These are the recorded days. The live desk is at ${new URL("./", location.href).href}` };
  }

  /** The click that starts the backup supply, for a visitor who asked the assistant for it and confirmed it. */
  async startSupply() {
    await loading;
    const { refusal } = this.checkStart();
    if (refusal) {
      return { ok: false, reason: refusal };
    }
    return (await startSupply()) ? { ...this.facts(), started: true } : { ok: false, reason: "The desk's server did not answer. Nothing was started." };
  }

  /** What the crew saw at the spot the desk named, in the pipe that is closed now. */
  async recordTest(result) {
    await loading;
    const job = today.jobs.find((j) => j.kind === "test");
    if (!job) {
      return { ok: false, reason: `No closed pipe waits for a test on day ${now.day}. Day 3 has one.` };
    }
    if (job.test.next === null && result !== "start again") {
      return { ok: false, reason: `The search is over: ${job.title}. ${job.small}.` };
    }
    writeTest(job.pipe, result === "start again" ? null : result === "dirty");
    return { ok: true, pipe: desk.pipe(job.pipe), ...testWords(now.job.test), note: "Written down on this screen only. The leak and the crew are simulated." };
  }

  async recordTap(building, result) {
    await loading;
    const place = placeCalled(desk, building);
    if (!place || !desk.net.at.has(place.id)) {
      return { ok: false, reason: `No building called "${building}" gets its water from the Tank Road tank.` };
    }
    if (ROUND) {
      return { ok: false, reason: `In a live try-out the building tells it itself, on its own website: one press on the glass that looks like its street tap.`, website: today.answers.find((a) => a.id === place.id)?.page };
    }
    if (today.shut || today.jobs.some((j) => j.id === "open")) {
      return { ok: false, reason: `The leaking pipe is already found on day ${now.day}. A look at a street tap helps on day 2.` };
    }
    writeTap(place.id, result);
    return { ...this.facts(), note: "Written down on this screen only." };
  }

  /** What closing the pipe before a building would mean. Shows it on the map. */
  async planClosure(building) {
    await loading;
    const place = placeCalled(desk, building);
    if (!place) {
      return { ok: false, reason: `No building called "${building}" here.`, someNames: world.city.places.slice(0, 12).map((p) => p.name) };
    }
    const plan = openPipe(pipeBefore(desk, place.id));
    toTop();
    return { ok: true, pipe: plan.name, result: plan.says, more: plan.text, facts: plan.rows.map((r) => r.join(": ")), ...(plan.table.length && { backupPipesTried: plan.table.map((r) => r.slice(0, 2).join(": ")) }), note: "Worked out for a normal day in a simulated city. No valve moves." };
  }

  async readNewPipes({ price, valve, money } = {}) {
    await loading;
    for (const [id, value] of Object.entries({ price, valve, money })) {
      if (value !== undefined) {
        $(id).value = value;
      }
    }
    const today = world.pipesPlan(world.net, world.city.better); // Before any money is spent.
    const plan = openPlan({ built: typed("money") && typed("price") ? now.built : today.list.length });
    const rupees = (n) => `₹${world.whole(n)}`;
    const things = plan.list.slice(0, plan.built);
    const pipes = things.filter((t) => t.kind === "pipe").map((t) => { const { title, small } = world.thingToBuild(world.net, t); return `${title}, ${small.replace(/^New pipe, /, "")}${t.cost ? `, ${rupees(t.cost)}` : ""}`; });
    const valves = things.filter((t) => t.kind === "valve").map((t) => world.thingToBuild(world.net, t).title.replace(/^Valve at /, ""));
    const { can, of } = today;
    // Finished sentences: from a list a small model only says that there is one.
    return {
      ok: true,
      newPipesToBuild: pipes.length ? `First ${pipes.join(". Then ")}.` : "The money does not pay for a new pipe.",
      ...(valves.length && { newValvesInOldPipes: `At ${valves.join(", ")}.` }),
      together: `${world.whole(plan.metres)} m of pipe and ${plan.valves} valves${plan.cost ? `, ${rupees(plan.cost)}${typed("valve") ? "" : " without the valves, whose price is not known"}` : ""}.`,
      whatItGives: `Then ${plan.can} of ${of} pipes can be closed without dry homes. Today it is ${can}.`,
      ...(!typed("price") && { cost: "Not known: prices differ from state to state. Ask for the price of one metre laid." }),
    };
  }

  /** Each call to a building's assistant is drawn in the city and written beside the chat. */
  heard({ kind, phase, network, status, id }) {
    const to = String(network).replace(/_water$/, "");
    if (kind !== "remote_call" || !["start", "end"].includes(phase) || !BUILDINGS.some((b) => b.id === to)) {
      return;
    }
    if (phase === "start") {
      stage?.ask(to, to === "shanti" ? "vidyalaya" : "shanti");
      this.ledger.asking(id, `Asking ${nameOf(to)}'s own agent`);
    } else {
      this.ledger.ended(id, status !== "error", status === "error" ? `${nameOf(to)}'s agent did not answer` : `${nameOf(to)}'s agent answered`);
    }
  }
}

export const App = { page: new Page() };

// ---- the start -------------------------------------------------------------------------------------------------------------

/** Ask every building's website for its file. In a try-out the desk's own server does it. Tells whether anything is new. */
async function read() {
  const at = () => new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
  if (ROUND) {
    const town = await server.town().catch((error) => { now.refused = error; });
    now.clock = town?.clock ?? now.clock;
    const seen = town && JSON.stringify([town.answers, town.silent, town.log]);
    if (!town || seen === now.seen) {
      return false;
    }
    const sites = sitesAmong(town.answers, BUILDINGS);
    Object.assign(now, { sites, silent: BUILDINGS.filter((b) => !sites.some((s) => s.id === b.id)).map((b) => b.id), read: at(), seen, changedAt: Date.now(), log: town.log });
    if (desk) {
      desk.log = town.log;
    }
    return true;
  }
  let come = 0;
  const { sites, silent } = await readAll(BUILDINGS, { onAnswer: () => { come += 1; if (!today) { $("today-when").textContent = `${come} of ${BUILDINGS.length} websites have answered`; } } });
  Object.assign(now, { sites, silent, read: at(), log: LOG });
  return true;
}

function listen() {
  const press = (id, does) => $(id).addEventListener("click", does);
  const tabs = { today: () => open("today", "round"), answers: () => open("answers", "round"), plan: () => openPlan() };
  document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", tabs[b.dataset.tab]));
  document.querySelectorAll("[data-home]").forEach((b) => b.addEventListener("click", tabs.today));
  document.querySelectorAll("[data-zoom]").forEach((b) => b.addEventListener("click", () => stage?.zoom(Number(b.dataset.zoom))));
  document.querySelectorAll("[data-ask-chat]").forEach((chip) => chip.addEventListener("click", () => sendInChat(chip.textContent)));
  document.querySelectorAll("[data-result]").forEach((b) => b.addEventListener("click", () => writeTest(now.job.pipe, b.dataset.result === "dirty")));
  document.querySelectorAll("[data-tap]").forEach((b) => b.addEventListener("click", () => writeTap(now.job.ask, b.dataset.tap)));
  $("building").addEventListener("change", (event) => event.target.value && openPlace(event.target.value));
  press("job-again", () => writeTest(now.job.pipe, null));
  press("job-new", () => {
    const { list } = planWith(0);
    const at = list.findIndex((x) => x.id === now.job.better);
    openPlan({ built: at + 1, where: world.thingToBuild(world.net, list[at]).look });
  });
  document.querySelectorAll("[data-start]").forEach((b) => b.addEventListener("click", startSupply));
  press("live-new", () => {
    const here = new URL(`${location.origin}${location.pathname}`);
    history.replaceState(null, "", here);
    startRound(Date.now());
    location.reload();
  });
  press("taken-back", () => { delete now.taps[now.day]; work(); tabs.today(); });
  press("read-again", async () => {
    $("read-again").disabled = true;
    await read();
    work();
    writeLog();
    draw();
    $("read-again").disabled = false;
  });
  press("place-close", () => openPipe(pipeBefore(desk, now.place)));
  listenToStrip($("legend"), () => stage);
  press("view-area", () => stage?.look(today.look));
  press("view-whole", () => stage?.look("whole"));
  ["price", "valve", "money"].forEach((id) => $(id).addEventListener("input", () => openPlan()));
  $("built").addEventListener("input", (event) => openPlan({ built: Number(event.target.value) }));
}

async function begin() {
  const [loaded] = await Promise.all([import("./city/world.js"), read()]);
  if (ROUND && !now.seen) {
    noRound(now.refused);
    await new Promise(() => {}); // Another page comes now.
  }
  world = { ...loaded, calm: loaded.calmView(loaded.net) };
  desk = openDesk(world.city, { tank: WORKS.tank, log: now.log });
  const day = Number(new URLSearchParams(location.search).get("day"));
  now.day = ROUND ? ROUND_DAY : DAYS.some((d) => d.day === day) ? day : TOWN.today;
  page.dataset.mode = ROUND ? "live" : "replay";
  $("live-now").hidden = $("live-days").hidden = !ROUND;
  $("live-new").textContent = ROUND ? "Start again" : "Live desk";
  $("quiet-open").href = ROUND ? pageInRound(FIRST.address.replace(/water\.json$/, ""), ROUND) : "";
  $("quiet-open").textContent = `Open ${FIRST.name}`;
  listen();
  work();
  writeLog();
  page.classList.add("live");
  open("today");
  if (ROUND) {
    keepLooking(() => nextLook({ changedAt: now.changedAt, awaited: today.answers.some((a) => a.reported) && !today.approved }), look);
    return;
  }
  setInterval(async () => {
    if (!document.hidden) {
      await read();
      work();
      draw();
    }
  }, AGAIN_MS);
}

stayAtPart();
const loading = begin();
loading.then(async () => {
  await document.fonts.load("600 13px Inter");
  await openCity($("stage"), world.plan, {
    still: CALM, onPick: (id) => id && (world.net.at.has(id) ? openPlace(id) : today.jobs.some((j) => j.id === "start" && j.look === `pipe:${id}`) ? openJob("start") : openPipe(id)),
    use: (opened) => { stage = opened; stage.nameOf = (id) => world.inShort(world.net, id); draw(today.look); stage.run(3); },
  });
}).catch((error) => console.warn("The city could not start. The box at the side works without it.", error));
