// The front page: one live town, and the steps of the case played in it. Everything drawn comes
// from the same code the buildings' own pages use.
import { circle } from "../core/story.js";
import { TOWN } from "../town/town.mjs";
import { Ledger, askInChat } from "./chat.js";
import { caseFacts, tableFacts } from "./guide.js";
import { ME, dayStory, nameOf, sites, told } from "./motipura.js";
import { openTown } from "./town/open.js";
import { modelView } from "./town/view.js";
import { WORDS } from "./words.js";

const $ = (id) => document.getElementById(id);
const words = { ...WORDS.en, here: "asking" };
/** Seconds each step stays while the case plays by itself: long enough to read it. */
const STEP_SECONDS = 13;
/** Seconds between two rounds of questions, while that step is shown. */
const ASK_AGAIN = 6;

const CALM = matchMedia("(prefers-reduced-motion: reduce)").matches;

const room = document.querySelector(".case-room");
const panels = [...document.querySelectorAll(".panel")];
const buttons = [...document.querySelectorAll("[data-step]")];
let stage = null;
let shown = null;
let asking = null;
let playing = null;

function view(day, withCircle) {
  return modelView({ ...dayStory(day, told), town: told, day, me: ME, name: TOWN.name, words, nameOf, usual: withCircle ? circle(sites, day) : null });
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
  stage.show(view(Number(shown.dataset.day), "circle" in shown.dataset));
  stage.look(shown.dataset.look);
  if (shown.dataset.ask) {
    askAll();
  }
}

/** The numbers under the town, for the day on screen. */
function writeReadings(day) {
  const { facts, buildings, place } = dayStory(day, told);
  const [likely] = place.roads;
  $("clock-day").textContent = `Day ${day}, water on`;
  $("dirty-homes").textContent = Object.values(facts).reduce((sum, f) => sum + f.dirty, 0);
  $("told").textContent = `${Object.values(buildings).filter((b) => b.message === "strong").length} of ${sites.length}`;
  const onPipe = place.kind === "pipe" && likely;
  $("sure").textContent = onPipe ? `${Math.min(99, Math.round(likely.chance * 100))}%` : "None";
  $("sure-words").textContent = onPipe ? "Sure of the pipe" : "Signs of a shared pipe";
}

function showStep(id) {
  shown = panels.find((p) => p.id === id) ?? panels[0];
  const at = panels.indexOf(shown);
  panels.forEach((p) => p.classList.toggle("on", p === shown));
  shown.scrollTop = 0;
  buttons.forEach((b, i) => {
    b.classList.toggle("past", i < at);
    if (i === at) {
      b.setAttribute("aria-current", "step");
      $("steps").scrollTo({ left: b.parentElement.offsetLeft - $("steps").firstElementChild.offsetLeft, behavior: "smooth" });
    } else {
      b.removeAttribute("aria-current");
    }
  });
  writeReadings(Number(shown.dataset.day));
  showTown();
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
    showStep(panels[0].id);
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
    return { ok: true, shown: shown.querySelector("h1, h2").textContent, words: [...shown.querySelectorAll("p:not(.fine)")].map((p) => p.textContent.trim()) };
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
  room.classList.add("live");
  showStep(location.hash.slice(1));
  buttons.forEach((b) => b.addEventListener("click", () => {
    stop();
    showStep(b.dataset.step);
  }));
  $("play").addEventListener("click", () => (playing ? stop() : play()));
  document.querySelectorAll("[data-ask-chat]").forEach((chip) => chip.addEventListener("click", () => askInChat(chip.textContent)));
  // A link to one step of the case opens that step.
  addEventListener("hashchange", () => panels.some((p) => `#${p.id}` === location.hash) && showStep(location.hash.slice(1)));
  await Promise.all(["600 13px \"IBM Plex Sans\"", "600 13px \"IBM Plex Sans Devanagari\""].map((font) => document.fonts.load(font, "Aपा")));
  await openTown($("stage"), {
    still: CALM, onClock: (time) => { $("clock").textContent = time; },
    onPick: (id) => { if (id) { location.href = document.querySelector(`[data-building="${id}"]`).href; } },
    use: (opened) => { stage = opened; showTown(); },
  });
}

start().catch((error) => console.warn("The live town could not start. The words say the same.", error));
