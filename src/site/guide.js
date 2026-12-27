// The case as the front page's assistant reads it: the same calculation as the buildings' pages,
// over the whole replayed town, with what the two neighbours' agents told counted in.
import { TOWN } from "../town/town.mjs";
import { valvePlan } from "../core/valve.js";
import { traceFacts } from "../core/facts.js";
import { ME, dayStory, nameOf, sites, told } from "./motipura.js";

const ADVICE = { strong: "do not drink", careful: "boil first", none: "no warning" };
const CASE = { open: "open", reopened: "open again, because taps still run dirty", closed: "closed by the residents" };

export function caseFacts(day = TOWN.today) {
  const alone = dayStory(day, sites);
  const { place, facts, buildings } = dayStory(day, told);
  const asked = place.roads.length > 1 ? told.filter((s) => s.asked).map((s) => s.id) : [];
  const claim = sites.find((s) => s.id === ME).days.find((d) => d.day === day)?.repairClaim;
  return {
    ...traceFacts({ day, town: told, facts, buildings, place, alone: alone.place, nameOf, silent: [], asked, valves: valvePlan({ town: told, place, buildings }).list }),
    askedBy: nameOf(ME),
    theCaseIs: CASE[buildings[ME].case] ?? "not opened yet",
    waterDepartmentSays: claim || "nothing yet",
    eachBuilding: told.map((s) => `${s.name}: water arrives ${s.arrives}, ${facts[s.id].dirty} homes dirty, ${facts[s.id].clean} clean, ${ADVICE[buildings[s.id].message]}`),
  };
}

const words = (node) => node.textContent.replace(/\s+/g, " ").trim();

/** One of the page's own tables in words, so the assistant can only say what the page shows. */
export function tableFacts(table) {
  const heads = [...table.querySelectorAll("thead th")].map(words);
  return {
    ...(table.caption && { about: words(table.caption) }),
    rows: [...table.tBodies[0].rows].map(({ cells: [name, ...cells] }) => `${words(name)}: ${cells.map((cell, i) => [heads[i], words(cell)].filter(Boolean).join(" ")).join("; ")}`),
  };
}
