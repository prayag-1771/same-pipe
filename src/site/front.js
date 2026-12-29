// The front page: the big city in 3D, and the loop that finds a leaking pipe, closes it, brings clean water another
// way and asks the homes again. A visitor plays a case, breaks a pipe, or lets one leak by chance. Every number comes
// from the calculations in src/core; this file only asks for them and shows them.
import { Ledger, sendInChat } from "./chat.js";
import { caseFacts, tableFacts } from "./guide.js";
import { nameOf as siteName, sites } from "./motipura.js";
import { listenToStrip } from "./city/lit.js";
import { openCity } from "./city/open.js";
import { $, make, stayAtPart, writeRows, writeSteps } from "./parts.js";
import { phonePicture } from "./phone.js";
import { leadIntoRound } from "./round.js";
import { ASK_WORDS } from "./words-ask.js";

const CALM = matchMedia("(prefers-reduced-motion: reduce)").matches;
const page = $("city");
const panels = [...document.querySelectorAll(".panel")];

let w = null; // The city and its calculations, once they are loaded.
let stage = null;
/** What is on screen. `frames` are the steps of the case that is open, `at` the one shown, and `early` says that its answers are still coming in. */
const now = { panel: "start", place: null, pipe: null, under: false, first: null, rain: false, hours: true, mark: null, built: 0, frames: [], at: 0, early: false, given: null, playing: false, timer: null, turn: null };

const AREAS = { shanti: "Tank Road", tekdi: "Tekdi hill", old: "Old Bazar", east: "East side", ghat: "Ghat Road" };
const KINDS = { flats: "Apartment building", lane: "Row of houses", school: "School", clinic: "Clinic" };
const SAYS = { dirty: "dirty water", clean: "clean water", dry: "no water", wait: "no answer yet" };
/** The causes of a leak that the map can mark, and which pipes each is true for. */
const CAUSE = {
  old: { name: "Older than 35 years", has: (p) => w.THIS_YEAR - p.year > 35 },
  close: { name: "Sewer under 1 m away", has: (p) => p.gap < w.TOO_CLOSE },
  dug: { name: "Road dug up this year", has: (p) => Boolean(p.dug) },
  joined: { name: "Illegal connection", has: (p) => Boolean(p.joined) },
};
const goingOn = () => ({ rain: now.rain, hours: now.hours });
const frame = () => (now.panel !== "start" && now.frames[now.at]) || null;
/** What the map shows of that step at this moment. */
const inFrame = () => { const f = frame(); return f && (now.early ? { ...f.view, ...f.early.view } : f.view); };

// ---- what the city shows -------------------------------------------------------------------------------

/** The names that always stand there: the tanks and the treatment plant. */
const fixed = () => [...w.city.tanks.map((t) => ({ key: t.id, kind: "note", text: w.net.at.get(t.id).name, on: { tank: t.id } })), { key: "plant", kind: "note", text: "Sewage treatment plant", on: { plant: true } }];

function view() {
  const under = inFrame() ?? w.calm;
  const more = { bands: [], marks: [] };
  const { panel } = now;
  const strip = (id, colour, strong) => ({ key: `p ${id}`, look: "strip", colour, strong, wide: 3.1, nodes: [w.net.all.get(id).a, w.net.all.get(id).b] });
  if (panel === "run") {
    return { ...under, marks: [...under.marks, ...fixed()] };
  }
  if (panel === "place") {
    more.marks = [{ key: now.place, kind: "building", text: w.net.at.get(now.place).name, on: { place: now.place } }];
  } else if (panel === "pipe") {
    more.bands = now.under ? [] : [strip(now.pipe, w.LINE.way, 1), ...(now.first && now.first !== now.pipe ? [strip(now.first, w.LINE.found, 1)] : [])];
    more.street = now.under ? { pipe: now.pipe, wet: 0, whole: true } : null;
    more.marks = now.under ? [{ key: "water", kind: "tag", text: "Drinking water", on: { water: now.pipe, share: 0.3 } }, { key: "sewer", kind: "tag", text: "Sewer", on: { sewer: now.pipe, share: 0.68 } }] : [];
  } else if (panel === "causes") {
    const list = now.mark ? w.net.pipes.filter(CAUSE[now.mark].has).map((p) => [p, 0.95]) : riskiest(16).map(({ pipe, times }) => [pipe, Math.min(1, 0.25 + times / 9)]);
    return { ...w.calm, rain: now.rain ? 1 : 0, marks: fixed(), bands: list.map(([p, strong]) => strip(p.id, w.LINE.risk, strong)) };
  } else if (panel === "plan") {
    const { list } = planNow();
    const { bands, marks } = w.plannedPipes(list.slice(0, now.built));
    const later = w.plannedPipes(list.slice(now.built)).bands.map((b) => ({ ...b, strong: 0.3 }));
    return { ...w.calm, bands: [...bands, ...later], marks: [...marks, ...fixed()] };
  }
  return { ...under, bands: [...(panel === "start" ? [] : under.bands), ...more.bands], marks: [...more.marks, ...fixed()], street: more.street ?? null };
}

/** Show the city as it is now, look at `where`, and let the water run in if it is a new morning's. */
function draw({ where = null, fresh = 0 } = {}) {
  const shown = view();
  const homes = { dirty: 0, dry: 0, clean: 0 };
  for (const p of w.net.places) {
    const { state } = shown.homes.get(p.id);
    homes[state === "dirty" || state === "dry" ? state : "clean"] += p.homes;
  }
  Object.entries(homes).forEach(([state, n]) => { $(`n-${state}`).textContent = w.whole(n); });
  if (!stage) {
    return;
  }
  stage.show(shown);
  if (where) {
    stage.look(where);
  }
  if (fresh) {
    stage.run(fresh);
  }
}

/** Put one panel into the box at the side. `about` is what the bar on top of it says. */
function open(id, about = "") {
  now.panel = id;
  panels.forEach((p) => p.classList.toggle("on", p.id === id));
  const box = $(id).parentElement;
  box.scrollTop = 0;
  const inCase = id === "run";
  page.classList.toggle("in-story", id !== "start");
  $("step-at").textContent = inCase ? `Step ${now.at + 1} of ${now.frames.length}` : about;
  if (id !== "place") {
    $("building").value = "";
  }
  $("step-back").hidden = $("step-next").hidden = !inCase;
  document.querySelectorAll("[data-resume]").forEach((b) => { b.hidden = !now.frames.length; });
  if (!inCase) {
    halt();
  }
  writeBar();
}

/** The bar at the bottom: play or pause, and the days of the case. */
function writeBar() {
  const days = [...new Set(now.frames.map((f) => f.day))];
  $("play").setAttribute("aria-pressed", String(now.playing));
  $("play-words").textContent = now.playing ? "Pause" : now.frames.length ? "Play" : "Play an example";
  $("days").replaceChildren(...days.map((day) => {
    const button = make("button", { type: "button", textContent: day ? `Day ${day}` : "Night" });
    button.setAttribute("aria-pressed", String(now.panel === "run" && frame()?.day === day));
    button.addEventListener("click", () => { halt(); showFrame(now.frames.findIndex((f) => f.day === day)); });
    return button;
  }));
}

// ---- a case, step by step ----------------------------------------------------------------------------

/** Work the loop out for these leaks and show its first step. */
function start(given, { playing = true } = {}) {
  now.given = given;
  now.first = null;
  const going = { rain: Boolean(given.rain), hours: given.hours ?? true };
  const run = w.rescue(w.net, given.leaks, { seed: given.seed ?? Math.floor(Math.random() * 1e6), own: given.own, now: going });
  now.frames = w.framesOf(w.net, run, { now: going });
  now.playing = playing;
  $("hundred-box").hidden = true;
  $("hundred").hidden = false;
  showFrame(0);
  return run;
}

function showFrame(at) {
  clearTimeout(now.timer);
  clearTimeout(now.turn);
  now.at = Math.max(0, Math.min(now.frames.length - 1, at));
  const f = now.frames[now.at];
  const last = now.at === now.frames.length - 1;
  now.early = Boolean(f.early) && !CALM;
  $("run-day").textContent = f.day ? `Day ${f.day}${["report", "morning"].includes(f.kind) ? ", when the water comes" : ""}` : f.kind === "carry" ? "The next morning" : "The night before";
  $("run-title").textContent = f.title;
  $("run-text").replaceChildren(...f.text.map((textContent) => make("p", { textContent })));
  $("run-causes").hidden = f.kind !== "soil";
  $("run-causes").replaceChildren(...(f.causes ?? []).map((c) => make("li", { textContent: w.CAUSE_TAGS[c](w.net.all.get(f.pipe)) })));
  writeRows($("run-rows"), f.rows);
  $("run-phone").hidden = !f.phone;
  $("run-phone").replaceChildren(...(f.phone ? phonePicture({ w: ASK_WORDS.en, ...f.phone, clock: "06:12", also: ["whatsapp", "telegram"] }) : []));
  $("run-click").hidden = !f.click;
  $("run-start").classList.remove("pressed");
  writeSteps($("run-table"), f.kind, f.head, f.table);
  $("run-end").hidden = !last;
  now.panel = "run";
  open("run");
  $("step-back").disabled = now.at === 0;
  $("step-next").disabled = last;
  draw({ where: f.look, fresh: f.fresh ? (f.kind === "carry" ? 7 : 3) : 0 });
  // One website asking all the others is one wave of lines. A few that ask each other follow one another slowly.
  f.asks.forEach(([to, from], i) => setTimeout(() => frame() === f && stage?.ask(to, from), 1400 + i * Math.min(190, 1700 / f.asks.length)));
  if (now.early) {
    now.turn = setTimeout(() => {
      now.early = false;
      if (now.panel === "run") {
        draw();
      }
    }, f.early.until);
  }
  if (now.playing && last) {
    halt();
    writeBar();
  } else if (now.playing) {
    now.timer = setTimeout(() => {
      // Nobody is there to click while the case plays by itself, so it presses the button too.
      $("run-start").classList.toggle("pressed", Boolean(f.click));
      now.timer = setTimeout(() => showFrame(now.at + 1), f.click ? 500 : 0);
    }, f.seconds * 1000);
  }
}

function halt() {
  clearTimeout(now.timer);
  now.playing = false;
}

const turn = (by) => { halt(); showFrame(now.at + by); };

function play() {
  if (now.playing) {
    halt();
    writeBar();
  } else if (!now.frames.length) {
    start(w.CASES[0]);
  } else {
    now.playing = true;
    showFrame(now.panel === "run" && now.at < now.frames.length - 1 ? now.at + 1 : now.panel === "run" ? 0 : now.at);
  }
}

/** Close the case or the card, and show the city as on a normal day. */
function close() {
  halt();
  now.frames = [];
  Object.assign(now, { at: 0, first: null, under: false, mark: null });
  open("start");
  draw({ where: "whole" });
}

/** A leak where the risk is highest, drawn by chance: two after heavy rain, one otherwise. */
function chance() {
  const leaks = new Set();
  while (leaks.size < (now.rain ? 2 : 1)) {
    leaks.add(w.drawLeak(w.net.pipes, goingOn(), Math.random).id);
  }
  return start({ leaks: [...leaks], ...goingOn() });
}

/** The same leaks a hundred times, each time with other homes that answer. */
async function hundredTimes() {
  const mine = now.given;
  const says = $("hundred-says");
  $("hundred").hidden = true;
  $("hundred-box").hidden = false;
  $("hundred-rows").replaceChildren();
  delete says.dataset.level;
  const sum = { good: 0, wrong: 0, days: 0 };
  const from = Math.floor(Math.random() * 1e6);
  for (let i = 1; i <= 100; i += 1) {
    const run = w.rescue(w.net, mine.leaks, { seed: from + i, own: mine.own, now: { rain: Boolean(mine.rain), hours: mine.hours ?? true } });
    sum.good += run.good;
    sum.wrong += run.wrong.length > 0;
    sum.days += run.days;
    if (i % 4 === 0) {
      says.textContent = `${i} of 100`;
      await new Promise((done) => { setTimeout(done); });
      if (now.given !== mine || $("hundred-box").hidden) {
        return;
      }
    }
  }
  says.textContent = `Solved ${sum.good} of 100 times`;
  says.dataset.level = sum.good > 89 ? "none" : "careful";
  writeRows($("hundred-rows"), [["A wrong pipe closed on the way", `${sum.wrong} of 100`], ["Mornings until the case closed", `${w.one(sum.days / 100)} on average`]]);
  $("hundred-box").scrollIntoView({ block: "nearest", behavior: CALM ? "auto" : "smooth" });
}

// ---- one building, one pipe -----------------------------------------------------------------------------

const names = () => w.namesIn(w.net);
/** The valves as they stand now: of the step on screen, or of a normal day. */
const valves = () => ({ shut: [...new Set((inFrame()?.red ?? []).map((v) => v.pipe))], open: inFrame()?.open ?? [] });
const normal = () => { now.usual ??= { ...w.supply(w.net, {}), ...w.pressures(w.net, {}) }; return now.usual; };

/** What happens to one place when its own pipe is closed, in a few words. */
function ifClosed(id) {
  const cut = w.cutOff(w.net, normal().fed.get(id).pipe);
  if (cut.piece.places.includes(id)) {
    return "dry until the repair, a valve is missing";
  }
  const best = cut.groups.find((g) => g.places.includes(id))?.best;
  return best ? `water comes by ${best.open.map(names().pipe).join(" and ")}` : "no other pipe, neighbours share";
}

function openPlace(id) {
  halt();
  const p = w.net.at.get(id);
  const from = w.supply(w.net, valves()).fed.get(id);
  now.place = id;
  $("building").value = id;
  $("place-name").textContent = p.name;
  writeRows($("place-rows"), [
    ["Homes", w.whole(p.homes)], ...(frame() ? [["Its homes say", SAYS[inFrame().homes.get(id).state]]] : []),
    ["Water comes from", from ? `${names().place(from.tank)}, ${w.whole(from.metres)} m` : "nowhere now"], ["Pressure, normal day", `${w.one(normal().at.get(id))} m`], ["If its pipe is closed", ifClosed(id)],
  ]);
  const site = document.querySelector(`#sites a[data-building="${id}"]`);
  $("place-site").hidden = !site;
  if (site) {
    $("place-site").href = site.href;
  }
  open("place", `${KINDS[p.kind]}, ${AREAS[p.area]}`);
  draw({ where: `place:${id}` });
}

function openPipe(id) {
  halt();
  const p = w.net.all.get(id);
  const spare = w.net.isLink.has(id);
  const { places } = w.pieceOf(w.net, id);
  Object.assign(now, { pipe: id, under: false });
  $("pipe-name").textContent = names().pipe(id);
  const behind = spare ? 0 : w.cutOff(w.net, id).groups.reduce((n, g) => n + g.homes, 0) + places.reduce((n, at) => n + w.net.at.get(at).homes, 0);
  writeRows($("pipe-rows"), [
    ["Length and width", `${w.whole(p.metres)} m, ${p.mm} mm`], ["Made of", `${p.made ?? "ductile iron"}, laid in ${p.year}`], ["Distance to the sewer", `${w.one(p.gap)} m`],
    spare ? ["Pressure it can take", `${w.one(w.net.takes.get(id))} m`] : ["Pressure at night", `${w.one(normal().pipes.get(id).night)} m, takes ${w.one(w.net.takes.get(id))}`],
    ...(spare ? [] : [["Homes behind it", w.whole(behind)], ["Valves", places.length ? "one is missing" : "at both ends"]]),
  ]);
  $("pipe-causes").replaceChildren(...w.causesOf(p, goingOn()).map((c) => make("li", { textContent: w.CAUSE_TAGS[c](p) })));
  const both = Boolean(now.first) && now.first !== id;
  $("pipe-break").hidden = spare || now.first === id;
  $("pipe-break").textContent = both ? "Break both pipes" : "Break this pipe";
  $("pipe-both").hidden = spare || Boolean(now.first);
  $("pipe-first").hidden = !now.first;
  $("pipe-first").textContent = both ? `Breaks together with ${names().pipe(now.first)}` : "Now press a second pipe on the map.";
  $("pipe-under").setAttribute("aria-pressed", "false");
  open("pipe", spare ? "Backup pipe, closed on a normal day" : "Water pipe in the street");
  draw({ where: `pipe:${id}` });
}

// ---- why pipes leak ----------------------------------------------------------------------------------------

/** The pipes that are likeliest to leak now, with how many times as likely as the average pipe on a dry day. */
function riskiest(most) {
  const usual = w.net.pipes.reduce((sum, p) => sum + w.risk(p, { hours: true }), 0) / w.net.pipes.length;
  return w.net.pipes.map((pipe) => ({ pipe, times: w.risk(pipe, goingOn()) / usual })).sort((a, b) => b.times - a.times).slice(0, most);
}

function openCauses() {
  now.frames = [];
  open("causes", "Causes");
  $("rain").checked = now.rain;
  $("hours").checked = now.hours;
  document.querySelector("#causes .marks").replaceChildren(...Object.keys(CAUSE).map((key) => {
    const button = make("button", { type: "button", textContent: `${CAUSE[key].name} (${w.net.pipes.filter(CAUSE[key].has).length})` });
    button.setAttribute("aria-pressed", String(now.mark === key));
    button.addEventListener("click", () => { now.mark = now.mark === key ? null : key; openCauses(); });
    return button;
  }));
  $("risk-over").textContent = now.hours ? "Likeliest to leak now, against the average pipe" : "Water day and night: full pipes push outwards, and next to nothing gets in.";
  $("risks").replaceChildren(...(now.hours ? riskiest(5) : []).map(({ pipe, times }) => {
    const button = make("button", { type: "button" }, make("span", { textContent: names().pipe(pipe.id) }), make("b", { textContent: `${w.one(times)} ×` }));
    button.addEventListener("click", () => openPipe(pipe.id));
    return make("li", {}, button);
  }));
  document.querySelector("#causes [data-chance]").disabled = !now.hours;
  draw({ where: "whole" });
}

// ---- the cheapest new pipes and valves ----------------------------------------------------------------------

const planNow = (built = now.built) => w.pipesPlan(w.net, w.city.better, { built, price: Math.max(0, Number($("price").value) || 0) });

function openPlan(built = now.built) {
  now.frames = [];
  now.built = built;
  const { can, of, metres, valves, cost, list } = planNow();
  open("plan", "For the water department");
  $("built").value = built;
  $("built-now").textContent = built;
  $("plan-says").textContent = can === of ? `Any one of the ${of} pipes can be closed` : `${can} of ${of} pipes can be closed without dry homes`;
  $("plan-says").dataset.level = can === of ? "none" : "careful";
  writeRows($("plan-rows"), [["New pipe to lay", `${w.whole(metres)} m`], ["New valves", valves], ...(cost ? [["Cost of the pipes", `₹${w.whole(cost)}`]] : [])]);
  $("new-pipes").replaceChildren(...list.map((thing, i) => {
    const { title, small, look } = w.thingToBuild(w.net, thing);
    const item = make("li", { className: i < built ? "built" : "" }, make("button", { type: "button" }, make("span", { textContent: title }), make("small", { textContent: small })));
    item.firstChild.addEventListener("click", () => { openPlan(i + 1); stage?.look(look); });
    return item;
  }));
  draw({ where: "whole" });
}

// ---- the page's assistant ----------------------------------------------------------------------------------------

/** What the page's assistant may read and do, and what it hears of its calls to the buildings' assistants. */
class Page {
  ledger = new Ledger($("ledger"));
  /** The 3D city or its drawing, for the checks in the browser. */
  get stage() { return stage; }

  /** The city, the loop, and what is on screen, in finished words. */
  async readCity() {
    await loading;
    const f = now.panel === "run" ? frame() : null;
    const words = (selector) => [...document.querySelectorAll(selector)].map((row) => [...row.cells].map((c) => c.textContent.trim()).join(": "));
    return {
      ok: true, city: `Motipura, an invented city: ${w.whole(w.city.places.reduce((n, p) => n + p.homes, 0))} homes in ${w.city.places.length} buildings, ${w.city.tanks.length} water tanks, ${w.city.pipes.length} street pipes, ${w.city.links.length} backup pipes, sewers beside every pipe that end at one treatment plant. The layout follows Nagpur.`,
      onScreen: f ? { step: `${now.at + 1} of ${now.frames.length}`, day: f.day || "the night before", title: f.title, says: f.text, facts: f.rows.map((r) => r.join(": ")), [f.head || "table"]: f.table.map((r) => r.slice(0, 2).join(": ")) } : { panel: $(now.panel).querySelector("h2").textContent },
      whyNoSensorInEveryStreet: "The homes are the sensors. The water leaves the tank clean. Homes before the leaking pipe have clean water, homes after it have dirty water, so the leak lies between them. A sensor at the tank would show nothing wrong. A city with good sensors in every lane should use those.",
      theLoop: ["One building reports bad water. Its website asks all the other buildings' websites at once.", "A website with an answer from the last two days replies at once. The others ask their secretary, on the website and on the phone, and one press answers it.", "The answers show which pipe leaks.", "The valve before it and the valve after it close by themselves.", "One click at the water department starts the backup supply: the shortest backup pipe that passes all checks. Without one, clean buildings nearby share water, and a tanker brings the rest.", "The next morning the homes are asked again, and their answers check the step.", "The worker tests the closed pipe in the middle, again and again, until about 16 metres are left to dig up.", "The case closes only when the homes say their water is clean."],
      whatAnswersMean: words("#method .board:first-child tbody tr"), backupPipeChecks: words("#method .board:last-child tbody tr"),
      newPipes: `Today ${planNow(0).can} of ${w.net.pipes.length} pipes can be closed without dry homes. ${w.city.better.length} new pipes, ${w.whole(w.city.better.reduce((n, p) => n + p.metres, 0))} m in all, and ${planNow(0).list.filter((x) => x.kind === "valve").length} missing valves would make that every pipe.`,
      note: "Pipes, valves and answers here are simulated.",
    };
  }

  readCase(day) {
    const pages = [...document.querySelectorAll("#sites a[data-building]")].map((a) => [a.textContent, a.href]);
    return { ...caseFacts(day), buildingPages: Object.fromEntries(pages) };
  }

  readEvidence() {
    return { ok: true, tests: [...document.querySelectorAll("#evidence table")].map(tableFacts), limits: document.querySelector("#evidence .fine").textContent.trim(), note: "Simulated leaks and answers in an invented city, not a real one." };
  }

  /** Open an example or a part of the page. */
  async show(part) {
    await loading;
    page.scrollIntoView({ behavior: CALM ? "auto" : "smooth" });
    const example = w.CASES.find((c) => c.id === part);
    if (example) {
      start(example);
      return { ok: true, playing: example.name, steps: now.frames.map((f) => `${f.day ? `Day ${f.day}` : "Night"}: ${f.title}`) };
    }
    ({ causes: openCauses, new_pipes: () => openPlan(planNow(0).list.length) }[part] ?? close)();
    const shown = $(now.panel);
    return { ok: true, shown: shown.querySelector("h2").textContent, words: [...shown.querySelectorAll("p")].map((p) => p.textContent.trim()).filter(Boolean) };
  }

  /** Break the pipe just before a building, by its name. */
  async breakPipe(building, rain = false) {
    await loading;
    const plain = (text) => text.toLowerCase().replace(/[^a-z ]/g, "").trim();
    const wanted = plain(building);
    const place = w.city.places.find((p) => plain(p.name) === wanted) ?? w.city.places.find((p) => plain(p.name).includes(wanted) || wanted.includes(plain(p.name)));
    if (!place || !wanted) {
      return { ok: false, reason: `No building called "${building}" here.`, someNames: w.city.places.slice(0, 12).map((p) => p.name) };
    }
    page.scrollIntoView({ behavior: CALM ? "auto" : "smooth" });
    const { pipe } = normal().fed.get(place.id);
    const run = start({ leaks: [pipe], rain, hours: true });
    return {
      ok: true, broke: `the pipe from ${names().pipe(pipe)}`, happened: now.frames.map((f) => `${f.day ? `Day ${f.day}` : "Night"}: ${f.title}. ${f.kind === "ways" ? f.table.map((r) => r.slice(0, 2).join(": ")).join("; ") : ""}`.trim()),
      caseClosed: run.closed, rightPipeRepaired: run.good, wrongPipesClosedOnTheWay: run.wrong.length, note: "Simulated. The websites were not told which pipe broke. The homes' answers are random.",
    };
  }

  /** Each call to a building's assistant is drawn in the city and written beside the chat. */
  heard({ kind, phase, network, status, id }) {
    const to = String(network).replace(/_water$/, "");
    if (kind !== "remote_call" || !["start", "end"].includes(phase) || !sites.some((s) => s.id === to)) {
      return;
    }
    if (phase === "start") {
      stage?.ask(to, to === "shanti" ? "vidyalaya" : "shanti");
      this.ledger.asking(id, `Asking ${siteName(to)}'s own agent`);
    } else {
      this.ledger.ended(id, status !== "error", status === "error" ? `${siteName(to)}'s agent did not answer` : `${siteName(to)}'s agent answered`);
    }
  }
}

export const App = { page: new Page() };

// ---- the start -----------------------------------------------------------------------------------------------------

function listen() {
  const press = (id, does) => $(id).addEventListener("click", does);
  $("building").addEventListener("change", (event) => event.target.value && openPlace(event.target.value));
  document.querySelectorAll("[data-case]").forEach((b) => b.addEventListener("click", () => start(w.CASES.find((c) => c.id === b.dataset.case))));
  document.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", () => (b.dataset.open === "plan" ? openPlan() : openCauses())));
  document.querySelectorAll("[data-chance]").forEach((b) => b.addEventListener("click", chance));
  document.querySelectorAll("[data-resume]").forEach((b) => b.addEventListener("click", () => showFrame(now.at)));
  document.querySelectorAll("[data-zoom]").forEach((b) => b.addEventListener("click", () => stage?.zoom(Number(b.dataset.zoom))));
  document.querySelectorAll("[data-ask-chat]").forEach((chip) => chip.addEventListener("click", () => sendInChat(chip.textContent)));
  listenToStrip($("legend"), () => stage);
  leadIntoRound(document.querySelectorAll("a[data-live]"));
  press("view-whole", () => stage?.look("whole"));
  press("play", play);
  press("step-back", () => turn(-1));
  press("step-next", () => turn(1));
  press("step-close", close);
  press("run-start", () => showFrame(now.at + 1));
  press("hundred", hundredTimes);
  press("place-break", () => start({ leaks: [normal().fed.get(now.place).pipe], ...goingOn() }));
  press("pipe-break", () => start({ leaks: now.first ? [now.first, now.pipe] : [now.pipe], ...goingOn() }));
  press("pipe-both", () => { now.first = now.pipe; now.frames = []; openPipe(now.pipe); });
  press("pipe-under", () => {
    now.under = !now.under;
    $("pipe-under").setAttribute("aria-pressed", String(now.under));
    draw({ where: `${now.under ? "street" : "pipe"}:${now.pipe}` });
  });
  $("rain").addEventListener("change", (event) => { now.rain = event.target.checked; openCauses(); });
  $("hours").addEventListener("change", (event) => { now.hours = event.target.checked; openCauses(); });
  $("built").addEventListener("input", (event) => openPlan(Number(event.target.value)));
  $("price").addEventListener("input", () => openPlan());
}

async function begin() {
  const world = await import("./city/world.js");
  w = { ...world, calm: world.calmView(world.net) };
  listen();
  page.classList.add("live");
  const wanted = location.hash.slice(1);
  const example = w.CASES.find((c) => c.id === wanted);
  if (example) {
    start(example, { playing: false });
  }
}

stayAtPart();
const loading = begin();
loading.then(async () => {
  await document.fonts.load("600 13px Inter");
  await openCity($("stage"), w.plan, {
    still: CALM, onPick: (id) => id && (w.net.at.has(id) ? openPlace(id) : openPipe(id)),
    use: (opened) => { stage = opened; stage.nameOf = (id) => w.inShort(w.net, id); draw({ where: frame()?.look ?? "whole", fresh: 3 }); },
  });
}).catch((error) => console.warn("The city could not start. The words below say what it does.", error));
