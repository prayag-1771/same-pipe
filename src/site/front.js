// The front page: one live town to look a building up in, and the case played in it step by step.
// Everything drawn comes from the same code the buildings' own pages use.
import { circle } from "../core/story.js";
import { TOWN } from "../town/town.mjs";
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

/** The town as the page shows it: the building looked up is marked, or the one that asks in the case. */
function view() {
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
  Object.entries(adviceCounts(day)).forEach(([level, n]) => { $(`n-${level}`).textContent = n; });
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

/** What the page's assistant may do, and what it hears of the assistant's calls. */
class Page {
  ledger = new Ledger($("ledger"));

  readCase(day) {
    const pages = [...document.querySelectorAll("#buildings a[data-building]")].map((a) => [a.textContent, a.href]);
    return { ...caseFacts(day), buildingPages: Object.fromEntries(pages) };
  }

  readEvidence() {
    const [assumptions] = [...document.querySelectorAll("#method .assumed table")].map(tableFacts);
    return { ok: true, tests: [...document.querySelectorAll("#evidence table")].map(tableFacts), assumptions: assumptions.rows, limits: document.querySelector("#evidence .fine").textContent.trim(), note: "Simulated towns, not real ones." };
  }

  showPart(id) {
    stop();
    showStep(id);
    $("town").scrollIntoView({ behavior: CALM ? "auto" : "smooth" });
    return { ok: true, shown: shown.querySelector("h2").textContent, words: [...shown.querySelectorAll("p:not(.fine)")].map((p) => p.textContent.trim()) };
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
  document.querySelectorAll("[data-ask-chat]").forEach((chip) => chip.addEventListener("click", () => askInChat(chip.textContent)));
  // A link to one step of the case opens that step.
  addEventListener("hashchange", () => panels.some((p) => `#${p.id}` === location.hash) && showStep(location.hash.slice(1)));
  await Promise.all(["600 13px Inter"].map((font) => document.fonts.load(font)));
  await openTown($("stage"), {
    still: CALM, onClock: (time) => { $("clock").textContent = time; },
    onPick: (id) => { if (id) { lookUp({ place: id }); } },
    use: (opened) => { stage = opened; showTown(); },
  });
}

start().catch((error) => console.warn("The live town could not start. The words say the same.", error));
