// The front page: one live town to look a building up in, the case played in it step by step, and a
// blind test in which the visitor breaks a pipe and the same calculation has to find it.
// Everything drawn comes from the same code the buildings' own pages use.
import { circle, minutes } from "../core/story.js";
import { dirtyBelow, trial, trials } from "../core/trial.js";
import { minutesLeft, valvePlan } from "../core/valve.js";
import { FEEDS, TOWN } from "../town/town.mjs";
import { Ledger, askInChat } from "./chat.js";
import { adviceCounts, cardOf } from "./card.js";
import { caseFacts, tableFacts } from "./guide.js";
import { ME, dayStory, nameOf, sites, told } from "./motipura.js";
import { openTown } from "./town/open.js";
import { modelView } from "./town/view.js";
import { WORDS } from "./words.js";

const $ = (id) => document.getElementById(id);
/** Seconds each step stays while the case plays by itself: long enough to read it. */
const STEP_SECONDS = 13;
/** Seconds between two rounds of questions, while that step is shown. */
const ASK_AGAIN = 6;
/** Seconds the morning's water takes through the town while the valves are watched. */
const MORNING_SECONDS = 10;

const CALM = matchMedia("(prefers-reduced-motion: reduce)").matches;

const town = $("town");
const panels = [...document.querySelectorAll(".panel:not(#test)")];
const [card] = panels;
const days = [...document.querySelectorAll("[data-pick-day]")];
let stage = null;
let shown = card;
let asking = null;
let playing = null;
/** The building looked up, and the day. A step of the case brings its own day. */
let place = ME;
let day = TOWN.today;
/** The blind test: whether it is open, how often a pipe was broken, and what came of it last. */
const test = { open: false, tries: 0, last: null, shut: false };
/** The morning after the warning: whether the valves were closed, and how often it was run. */
const morning = { shut: true, runs: 0 };

/** The town on the morning after a warning. Its windows show the water that comes out of each
 *  building's tank, not answers: nobody has said anything yet. */
function nextMorning(story, town, shut, more) {
  const { list } = valvePlan({ town, ...story });
  const facts = Object.fromEntries(town.map(({ id, homes }) => [id, more.dirty(id) && !shut.includes(id) ? { dirty: homes, clean: 0 } : { dirty: 0, clean: homes }]));
  return { list, view: modelView({ ...story, town, facts, me: null, name: TOWN.name, nameOf, usual: null, shut, words: { ...WORDS.en, here: "", leakMark: () => WORDS.en.leakMark(0) }, day: more.day }) };
}

/** Which buildings the dirty water reaches in the case, and which of them closed their valves. */
function caseMorning() {
  const story = dayStory(TOWN.today, told);
  const on = valvePlan({ town: told, ...story }).list.map((s) => s.id);
  return nextMorning(story, told, morning.shut ? on : [], { dirty: (id) => on.includes(id), day: 10 + morning.runs });
}

/** The same after a blind test: only the buildings that were told close their valves. */
function testMorning() {
  const { broken, ...story } = test.last;
  const below = dirtyBelow(FEEDS, broken);
  const shut = valvePlan({ town: sites, ...story }).list.map((s) => s.id);
  return { ...nextMorning(story, sites, shut, { dirty: (id) => below.includes(id), day: 1000 + test.tries }), kept: below.filter((id) => shut.includes(id)).length, below: below.length };
}

/** The town as the page shows it: the building looked up is marked, or the one that asks in the case. */
function view() {
  if (test.open && test.last && test.shut) {
    return testMorning().view;
  }
  if ("morning" in shown.dataset && !test.open) {
    return caseMorning().view;
  }
  if (test.open && test.last) {
    const { broken, ...result } = test.last;
    return modelView({ ...result, town: sites, day: 100 + test.tries, me: broken, name: TOWN.name, nameOf, words: { ...WORDS.en, here: "you broke its pipe", leakMark: () => WORDS.en.leakMark(0) }, usual: null });
  }
  const story = shown !== card;
  return modelView({
    ...dayStory(day, told), town: told, day, me: story ? ME : place, name: TOWN.name, nameOf,
    words: { ...WORDS.en, here: story ? "asking" : "" }, usual: "circle" in shown.dataset ? circle(sites, day) : null,
  });
}

/** Every site is asked in turn, for as long as this step is shown. */
function askAll() {
  sites.slice(1).forEach((s, i) => setTimeout(() => shown?.dataset.ask && stage?.ask(s.id), 500 + i * 260));
  asking = setTimeout(askAll, ASK_AGAIN * 1000);
}

/** Set the town to the step on screen. */
function showTown() {
  clearTimeout(asking);
  if (!stage) {
    return;
  }
  stage.show(view());
  // Looking another building up must not swing the town around.
  if (shown !== card || stage.looking !== shown.dataset.look) {
    stage.look(shown.dataset.look);
  }
  if (shown.dataset.ask) {
    askAll();
  }
  if (("morning" in shown.dataset && !test.open) || (test.open && test.shut)) {
    stage.run(MORNING_SECONDS, true);
  }
}

/** The clock of the town. While a morning runs, each building counts down to its water. */
function tick(time) {
  $("clock").textContent = time;
  if (!("morning" in shown.dataset)) {
    return;
  }
  const now = minutes(time);
  const rows = [...document.querySelectorAll("#tanks [data-tank]")];
  const reached = rows.filter((row) => {
    const left = minutesLeft(Number(row.dataset.minute), now);
    row.dataset.state = left ? "" : morning.shut ? "clean" : "dirty";
    row.lastElementChild.textContent = left ? `in ${left} min` : morning.shut ? "Stopped at the valve" : "In the tank";
    return !left;
  });
  const homes = reached.reduce((sum, row) => sum + Number(row.dataset.homes), 0);
  $("tanks-say").dataset.level = morning.shut ? "none" : homes ? "strong" : "careful";
  $("tanks-say").textContent = morning.shut ? `${reached.length} of ${rows.length} tanks reached, all still clean` : `Dirty water in the tanks of ${homes} homes`;
}

/** Run the morning after the warning, with the valves closed or left open. */
function runMorning(shut = morning.shut) {
  morning.shut = shut;
  morning.runs += 1;
  document.querySelectorAll("[data-valves]").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.valves === "shut") === shut)));
  showTown();
}

/** What the building looked up says on this day, and how many buildings get each advice. */
function writeCard() {
  const c = cardOf(place, day);
  const { href } = document.querySelector(`#buildings [data-building="${place}"]`);
  $("building").value = place;
  $("line").textContent = c.name;
  $("card-day").textContent = day;
  $("card-says").textContent = c.says;
  $("card-says").dataset.level = c.level;
  for (const part of ["why", "advice", "answers", "arrives", "enters", "sure"]) {
    $(`card-${part}`).textContent = c[part];
  }
  $("card-sure-row").hidden = !c.sure;
  $("go-tap").href = `${href}#tap`;
  $("go-warn").href = `${href}#warn`;
  $("go-warn").hidden = c.level === "none";
  $("go-letter").href = `${href}#letter`;
  writeCounts(adviceCounts(day));
  days.forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.pickDay) === day)));
}

function writeCounts(counts) {
  Object.entries(counts).forEach(([level, n]) => { $(`n-${level}`).textContent = n; });
}

// ---- the blind test --------------------------------------------------------------------------------

const answers = () => Number(document.querySelector("[name=answers]:checked").value);
const rows = (list) => list.map(([name, value]) => {
  const row = document.createElement("div");
  row.append(Object.assign(document.createElement("dt"), { textContent: name }), Object.assign(document.createElement("dd"), { textContent: value }));
  return row;
});

function openTest() {
  stop();
  showStep(card.id);
  Object.assign(test, { open: true, last: null, shut: false });
  town.classList.add("testing");
  days.forEach((b) => b.setAttribute("aria-pressed", "false"));
  card.classList.remove("on");
  $("test").classList.add("on");
  $("test-result").hidden = true;
  $("break").textContent = "Break this pipe";
}

function closeTest() {
  Object.assign(test, { open: false, shut: false });
  town.classList.remove("testing");
  $("test").classList.remove("on");
}

/** Break the pipe just before `broken`, let homes answer, and show what the websites make of it. */
function breakPipe(broken = $("broken").value) {
  $("broken").value = broken;
  test.tries += 1;
  test.shut = false;
  test.last = { broken, ...trial(sites, FEEDS, broken, { answers: answers(), seed: Math.floor(Math.random() * 1e6) }) };
  const { place, found, bad, fine, ours, buildings } = test.last;
  const levels = Object.values(buildings).map((b) => b.message);
  writeCounts(Object.fromEntries(["strong", "careful", "none"].map((level) => [level, levels.filter((l) => l === level).length])));
  const said = { pipe: `Just before ${nameOf(place.before)}`, tank: `Roof tank of ${nameOf(place.before)}` }[place.kind] ?? "Too few dirty taps to say";
  $("test-says").textContent = found && place.kind === "pipe" ? "The websites found it" : place.kind === "none" ? "Not enough answers yet" : "Not found this time";
  $("test-says").dataset.level = found ? "none" : "careful";
  $("test-facts").replaceChildren(...rows([
    ["You broke", `Just before ${nameOf(broken)}`], ["The websites say", place.sure ? `${said}, ${Math.min(99, Math.round(place.sure * 100))}% sure` : said],
    ["Dirty water, told not to drink", `${ours.told} of ${bad} ${bad === 1 ? "building" : "buildings"}`], ...(fine ? [["Clean water, told so wrongly", `${ours.forNothing} of ${fine} ${fine === 1 ? "building" : "buildings"}`]] : []),
  ]));
  $("test-result").hidden = false;
  $("test-valves").hidden = !valvePlan({ town: sites, ...test.last }).list.length;
  $("hundred-table").hidden = true;
  $("break").textContent = "Again, with other homes";
  showTown();
  return { ok: true, broke: `the pipe just before ${nameOf(broken)}`, homesAnsweringPerBuilding: `about ${answers()}`, websitesFoundIt: found, websitesSay: $("test-facts").children[1].textContent, buildingsWithDirtyWaterToldNotToDrink: `${ours.told} of ${bad}`, cleanBuildingsWronglyTold: `${ours.forNothing} of ${fine}` };
}

/** The morning after the blind test: the buildings that were told have closed their valves. */
function closeValves() {
  test.shut = true;
  const { kept, below } = testMorning();
  [...$("test-facts").querySelectorAll("[data-kept]")].forEach((row) => row.remove());
  const [row] = rows([["Tanks that stay clean", `${kept} of ${below}`]]);
  row.dataset.kept = "";
  $("test-facts").append(row);
  showTown();
}

/** The same break a hundred times, each time with other homes, next to a plain 250 metre circle. */
function hundredTimes() {
  const sum = trials(sites, FEEDS, $("broken").value, { answers: answers(), seed: Math.floor(Math.random() * 1e6) });
  const percent = (x) => `${Math.round(x * 100)}%`;
  const line = (cells, kind = "td") => {
    const row = document.createElement("tr");
    row.append(...cells.map((text, i) => Object.assign(document.createElement(i ? kind : text ? "th" : "td"), { textContent: text, ...(i || !text ? {} : { scope: "row" }) })));
    return row;
  };
  const table = $("hundred-table");
  table.replaceChildren();
  table.createTHead().append(line(["", "Same Pipe", "250 m circle"], "th"));
  table.createTBody().append(
    line(["Found the place", `${sum.found} of 100`, "does not say"]), line(["Dirty water, told not to drink", percent(sum.ours.told), percent(sum.circle.told)]),
    line(["Clean water, told so wrongly", percent(sum.ours.forNothing), percent(sum.circle.forNothing)]),
  );
  table.hidden = false;
  table.scrollIntoView({ block: "nearest", behavior: CALM ? "auto" : "smooth" });
}

function showStep(id) {
  closeTest();
  shown = panels.find((p) => p.id === id) ?? card;
  const at = panels.indexOf(shown);
  if (at) {
    day = Number(shown.dataset.day);
  }
  panels.forEach((p) => p.classList.toggle("on", p === shown));
  shown.parentElement.scrollTop = 0;
  town.classList.toggle("in-story", at > 0);
  $("story-at").textContent = `The case, ${at} of ${panels.length - 1}`;
  $("story-back").disabled = at < 2;
  $("story-next").disabled = at === panels.length - 1;
  writeCard();
  showTown();
}

/** Look a building or a day up, and leave the case if it was open. */
function lookUp(change) {
  stop();
  ({ place = place, day = day } = change);
  showStep(card.id);
}

function stop() {
  clearTimeout(playing);
  playing = null;
  $("play").setAttribute("aria-pressed", "false");
  $("play-words").textContent = "Play the case";
}

/** Go through the steps by itself, from the one shown, or from the start after the last. */
function play() {
  const next = () => {
    const at = panels.indexOf(shown);
    if (at === panels.length - 1) {
      stop();
      return;
    }
    showStep(panels[at + 1].id);
    playing = setTimeout(next, STEP_SECONDS * 1000);
  };
  if (shown === panels.at(-1)) {
    shown = card;
  }
  $("play").setAttribute("aria-pressed", "true");
  $("play-words").textContent = "Pause";
  next();
}

/** What the page's assistant may do, and what it hears of the assistant's calls. */
class Page {
  ledger = new Ledger($("ledger"));

  readCase(day) {
    const pages = [...document.querySelectorAll("#buildings a[data-building]")].map((a) => [a.textContent, a.href]);
    return { ...caseFacts(day), buildingPages: Object.fromEntries(pages) };
  }

  readEvidence() {
    const [assumptions] = [...document.querySelectorAll("#method .assumed table")].map(tableFacts);
    // The comparison people ask for, in one sentence, with the numbers of the page's own table.
    const [circle, ours] = [...document.querySelector("#evidence table").tBodies[0].rows].map(({ cells }) => ({ warned: cells[1].textContent, needless: cells[2].textContent }));
    const inShort = `Both warn almost the same number of homes with contaminated water: ${ours.warned} with Same Pipe, ${circle.warned} when everyone within 250 metres is warned. The difference is the needless warnings. With the 250 metre circle, ${circle.needless} of the warnings go to homes with clean water. With Same Pipe, ${ours.needless} do.`;
    return { ok: true, inShort, tests: [...document.querySelectorAll("#evidence table")].map(tableFacts), assumptions: assumptions.rows, limits: document.querySelector("#evidence .fine").textContent.trim(), note: "Simulated towns, not real ones." };
  }

  showPart(id) {
    stop();
    showStep(id);
    town.scrollIntoView({ behavior: CALM ? "auto" : "smooth" });
    return { ok: true, shown: shown.querySelector("h2").textContent, words: [...shown.querySelectorAll("p:not(.fine)")].map((p) => p.textContent.trim()) };
  }

  /** The blind test, for the page's assistant. */
  breakPipe(building, homes = 4) {
    openTest();
    document.querySelector(`[name=answers][value="${homes}"]`).checked = true;
    town.scrollIntoView({ behavior: CALM ? "auto" : "smooth" });
    return { ...breakPipe(building), note: "A blind test: the websites were not told which pipe broke. The homes' answers are random." };
  }

  /** Each call to a building's assistant is drawn in the town and written beside the chat. */
  heard({ kind, phase, network, status, id }) {
    const to = String(network).replace(/_water$/, "");
    if (kind !== "remote_call" || !["start", "end"].includes(phase) || !sites.some((s) => s.id === to)) {
      return;
    }
    if (phase === "start") {
      stage?.ask(to);
      this.ledger.asking(id, `Asking ${nameOf(to)}'s own agent`);
    } else {
      this.ledger.ended(id, status !== "error", status === "error" ? `${nameOf(to)}'s agent did not answer` : `${nameOf(to)}'s agent answered`);
    }
  }
}

export const App = { page: new Page() };

async function start() {
  town.classList.add("live");
  showStep(location.hash.slice(1));
  $("building").addEventListener("change", (event) => lookUp({ place: event.target.value }));
  days.forEach((b) => b.addEventListener("click", () => lookUp({ day: Number(b.dataset.pickDay) })));
  const turn = (by) => () => {
    stop();
    showStep(panels[panels.indexOf(shown) + by].id);
  };
  $("story-back").addEventListener("click", turn(-1));
  $("story-next").addEventListener("click", turn(1));
  $("story-close").addEventListener("click", () => lookUp({}));
  $("play").addEventListener("click", () => (playing ? stop() : play()));
  document.querySelectorAll("[data-open-test]").forEach((b) => b.addEventListener("click", () => {
    openTest();
    $("test").scrollIntoView({ block: "nearest", behavior: CALM ? "auto" : "smooth" });
  }));
  $("test-close").addEventListener("click", () => lookUp({}));
  $("break").addEventListener("click", () => breakPipe());
  $("broken").addEventListener("change", () => test.last && breakPipe());
  document.querySelectorAll("[name=answers]").forEach((r) => r.addEventListener("change", () => test.last && breakPipe()));
  $("hundred").addEventListener("click", hundredTimes);
  $("test-valves").addEventListener("click", closeValves);
  document.querySelectorAll("[data-valves]").forEach((b) => b.addEventListener("click", () => { stop(); runMorning(b.dataset.valves === "shut"); }));
  $("morning-again").addEventListener("click", () => { stop(); runMorning(); });
  document.querySelectorAll("[data-ask-chat]").forEach((chip) => chip.addEventListener("click", () => askInChat(chip.textContent)));
  // A link to one step of the case opens that step.
  addEventListener("hashchange", () => panels.some((p) => `#${p.id}` === location.hash) && showStep(location.hash.slice(1)));
  await Promise.all(["600 13px Inter"].map((font) => document.fonts.load(font)));
  await openTown($("stage"), {
    still: CALM, onClock: tick,
    onPick: (id) => { if (id) { test.open ? breakPipe(id) : lookUp({ place: id }); } },
    use: (opened) => { stage = opened; showTown(); },
  });
}

start().catch((error) => console.warn("The live town could not start. The words say the same.", error));
