// The front page: one live town, and the scroll position decides which part of the story it
// shows. Everything drawn comes from the same code the buildings' own pages use.
import { circle } from "../core/story.js";
import { TOWN } from "../town/town.mjs";
import { ME, dayStory, nameOf, sites, told } from "./motipura.js";
import { openTown } from "./town/open.js";
import { modelView } from "./town/view.js";
import { WORDS } from "./words.js";

const $ = (id) => document.getElementById(id);
const words = { ...WORDS.en, here: "asking" };

function view(day, withCircle) {
  return modelView({ ...dayStory(day, told), town: told, day, me: ME, name: TOWN.name, words, nameOf, usual: withCircle ? circle(sites, day) : null });
}

async function start() {
  await document.fonts.load("500 13px \"IBM Plex Sans\"");
  let stage = null;
  let shown = null;
  const show = (section) => {
    if (section === shown) {
      return;
    }
    shown = section;
    const day = Number(section.dataset.day);
    $("clock-day").textContent = `Day ${day}`;
    stage.show(view(day, "circle" in section.dataset));
    stage.look(section.dataset.look);
    if (section.dataset.ask) {
      sites.slice(1).forEach((s, i) => setTimeout(() => shown === section && stage.ask(s.id), 500 + i * 260));
    }
  };
  const sections = [...document.querySelectorAll("[data-look]")];
  const middle = () => sections.findLast((s) => s.getBoundingClientRect().top < innerHeight * 0.55) ?? sections[0];
  await openTown($("stage"), {
    still: matchMedia("(prefers-reduced-motion: reduce)").matches, onClock: (time) => { $("clock").textContent = time; },
    onPick: (id) => { if (id) { location.href = document.querySelector(`[data-building="${id}"]`).href; } },
    use: (opened) => { stage = opened; shown = null; show(middle()); },
  });
  let waiting = false;
  addEventListener("scroll", () => {
    if (!waiting) {
      waiting = true;
      requestAnimationFrame(() => { waiting = false; show(middle()); });
    }
  }, { passive: true });
}

start().catch((error) => console.warn("The live town could not start. The words say the same.", error));
