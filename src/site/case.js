// Five days in the eight buildings that have a website: one live town to look a building up in, and the case
// played in it step by step. Everything drawn comes from the same code the buildings' own pages use.
import { circle } from "../core/story.js";
import { TOWN } from "../town/town.mjs";
import { adviceCounts, cardOf } from "./card.js";
import { ME, atReport, dayStory, nameOf, sites, told, works, worksOn } from "./motipura.js";
import { $, stayAtPart } from "./parts.js";
import { openTown } from "./town/open.js";
import { modelView } from "./town/view.js";
import { WORDS } from "./words.js";

/** Seconds each step stays while the case plays by itself: long enough to read it. */
const STEP_SECONDS = 13;
/** Seconds between two rounds of questions, while that step is shown. */
const ASK_AGAIN = 6;

const CALM = matchMedia("(prefers-reduced-motion: reduce)").matches;

const town = $("town");
const panels = [...document.querySelectorAll(".panel")];
const [card] = panels;
const days = [...document.querySelectorAll("[data-pick-day]")];
let stage = null;
let shown = card;
let asking = null;
let playing = null;
/** The building looked up, and the day. A step of the case brings its own day. */
let place = ME;
let day = TOWN.today;

/** The case begins at the minute of the first report, when the others have not answered yet. */
const townNow = () => ("first" in shown.dataset ? atReport : told);

/** The town as the page shows it: the building looked up is marked, or the one that asks in the case. The case's
 *  first steps are what the buildings find out by themselves, before the department closes a pipe. */
function view() {
  const story = shown !== card;
  const department = !story || "works" in shown.dataset;
  return modelView({
    ...dayStory(day, townNow()), town: townNow(), day, me: !story ? place : department ? null : ME, name: TOWN.name, nameOf,
    words: { ...WORDS.en, here: story ? "asking" : "" }, usual: "circle" in shown.dataset ? circle(sites, day) : null,
    works: department ? worksOn(day) : null, links: works.backup,
  });
}

/** All the other sites are asked at once, for as long as this step is shown. */
function askAll() {
  sites.slice(1).forEach((s, i) => setTimeout(() => shown?.dataset.ask && stage?.ask(s.id), 500 + i * 60));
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
}

/** What the building looked up says on this day, and how many buildings get each advice. */
function writeCard() {
  const c = cardOf(place, day);
  const { origin, pathname } = document.querySelector(`#buildings [data-building="${place}"]`);
  const recorded = `${origin}${pathname}?day=${day}`;
  $("building").value = place;
  $("line").textContent = c.name;
  $("card-day").textContent = day;
  $("card-says").textContent = c.says;
  $("card-says").dataset.level = c.level;
  for (const part of ["why", "advice", "answers", "arrives", "enters", "sure", "department"]) {
    $(`card-${part}`).textContent = c[part];
  }
  $("card-sure-row").hidden = !c.sure;
  $("card-department-row").hidden = !c.department;
  $("go-tap").href = `${origin}${pathname}#tap`;
  $("go-warn").href = `${recorded}#warn`;
  $("go-warn").hidden = c.level === "none";
  $("go-letter").href = `${recorded}#papers`;
  Object.entries(adviceCounts(day, townNow())).forEach(([level, n]) => { $(`n-${level}`).textContent = n; });
  days.forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.pickDay) === day)));
}

function showStep(id) {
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
  // A link to one step of the case opens that step.
  addEventListener("hashchange", () => panels.some((p) => `#${p.id}` === location.hash) && showStep(location.hash.slice(1)));
  await Promise.all(["600 13px Inter"].map((font) => document.fonts.load(font)));
  await openTown($("stage"), {
    still: CALM, onClock: (time) => { $("clock").textContent = time; },
    onPick: (id) => id && lookUp({ place: id }),
    use: (opened) => { stage = opened; showTown(); },
  });
}

stayAtPart();
start().catch((error) => console.warn("The live town could not start. The words say the same.", error));
