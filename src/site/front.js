// The front page: one live town, and the steps of the case played in it. Everything drawn comes
// from the same code the buildings' own pages use.
import { circle } from "../core/story.js";
import { TOWN } from "../town/town.mjs";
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

function showStep(id) {
  shown = panels.find((p) => p.id === id) ?? panels[0];
  const at = panels.indexOf(shown);
  panels.forEach((p) => p.classList.toggle("on", p === shown));
  shown.scrollTop = 0;
  buttons.forEach((b, i) => {
    b.classList.toggle("past", i < at);
    if (i === at) {
      b.setAttribute("aria-current", "step");
      b.parentElement.parentElement.scrollTo({ left: b.parentElement.offsetLeft - 16, behavior: "smooth" });
    } else {
      b.removeAttribute("aria-current");
    }
  });
  $("clock-day").textContent = `Day ${shown.dataset.day}`;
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

async function start() {
  room.classList.add("live");
  showStep(location.hash.slice(1));
  buttons.forEach((b) => b.addEventListener("click", () => {
    stop();
    showStep(b.dataset.step);
  }));
  $("play").addEventListener("click", () => (playing ? stop() : play()));
  // A link to one step of the case opens that step.
  addEventListener("hashchange", () => panels.some((p) => `#${p.id}` === location.hash) && showStep(location.hash.slice(1)));
  await Promise.all(["600 13px \"IBM Plex Sans\"", "600 13px \"IBM Plex Sans Devanagari\""].map((font) => document.fonts.load(font, "Aपा")));
  await openTown($("stage"), {
    still: matchMedia("(prefers-reduced-motion: reduce)").matches, onClock: (time) => { $("clock").textContent = time; },
    onPick: (id) => { if (id) { location.href = document.querySelector(`[data-building="${id}"]`).href; } },
    use: (opened) => { stage = opened; showTown(); },
  });
}

start().catch((error) => console.warn("The live town could not start. The words say the same.", error));
