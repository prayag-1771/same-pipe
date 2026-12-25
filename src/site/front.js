// The front page: one live town, and the scroll position decides which part of the story it
// shows. Everything drawn comes from the same code the buildings' own pages use.
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { circle, follow, onDay, whereItEnters } from "../core/story.js";
import { checkedSite } from "../core/neighbours.js";
import { checkedNotes } from "../core/notes.js";
import { waterFile } from "../town/publish.mjs";
import { BUILDINGS, TOWN } from "../town/town.mjs";
import { openTown } from "./town/open.js";
import { modelView } from "./town/view.js";
import { WORDS } from "./words.js";

const $ = (id) => document.getElementById(id);
const ME = "gulmohar";
const words = WORDS.en;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const here = (id) => `${location.origin}/${id}/`;
// The same files the eight sites publish, read through the same checks.
const sites = [...BUILDINGS].sort((a, b) => (b.id === ME) - (a.id === ME)).map((b) => checkedSite(waterFile(b, here), here(b.id)));
const nameOf = (id) => sites.find((s) => s.id === id)?.name ?? id;
/** The same town after the assistants at the two possible pipes told what happened near them. */
const told = sites.map((s) => (["vidyalaya", "palm"].includes(s.id) ? { ...s, asked: true, notes: checkedNotes(BUILDINGS.find((b) => b.id === s.id).notes) } : s));

function story(day, sites) {
  const { trace, buildings } = follow(sites, day);
  return { trace, buildings, place: whereItEnters(trace), facts: Object.fromEntries(sites.map((s) => [s.id, onDay(s, day)])) };
}

function view(day, withCircle, asked = true) {
  const town = asked ? told : sites;
  return modelView({ ...story(day, town), town, day, me: ME, name: TOWN.name, words: { ...words, here: "start here" }, nameOf, usual: withCircle ? circle(sites, day) : null });
}

/** Names and today's advice, worked out here so the words can never disagree with the town. */
function fillWords() {
  const { buildings } = story(TOWN.today, told);
  const usual = circle(sites, TOWN.today);
  const count = (n) => ["no building", "one building", "two buildings", "three buildings", "four buildings", "five buildings"][n] ?? `${n} buildings`;
  $("wrong").textContent = count(usual.inside.filter((id) => buildings[id].message === "none").length);
  $("missed").textContent = Object.keys(buildings).filter((id) => buildings[id].message === "strong" && !usual.inside.includes(id)).map(nameOf).join(" and ");
  for (const link of document.querySelectorAll("[data-building]")) {
    const level = buildings[link.dataset.building].message;
    link.dataset.level = level;
    link.querySelector("em").textContent = { strong: words.strong, careful: words.careful, none: words.none }[level];
  }
}

async function start() {
  fillWords();
  await Promise.all(["700 48px \"Anek Latin\"", "700 48px \"Anek Devanagari\""].map((font) => document.fonts.load(font, "Aपा")));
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
    still: calm, onClock: (time) => { $("clock").textContent = time; },
    onPick: (id) => { const link = document.querySelector(`[data-building="${id}"]`); if (link) { location.href = link.href; } },
    use: (opened) => { stage = opened; shown = null; show(middle()); },
  });
  gsap.registerPlugin(ScrollTrigger);
  sections.forEach((section) => ScrollTrigger.create({ trigger: section, start: "top 55%", end: "bottom 55%", onToggle: () => show(middle()) }));
  // The long pipe between the words and the town fills as the story goes on.
  gsap.fromTo(".long-pipe i", { clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)", ease: "none", scrollTrigger: { trigger: "#scenes", start: "top 60%", end: "bottom 90%", scrub: calm ? true : 0.6 } });
  if (!calm) {
    const lenis = new Lenis({ anchors: true, lerp: 0.12 });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
  }
  addEventListener("scroll", () => { stage.covered = innerWidth < 1000 && $("buildings").getBoundingClientRect().top < 0; }, { passive: true });
}

start().catch((error) => console.warn("The live town could not start. The words say the same.", error));
