// The case as the front page's assistant reads it: the same calculation as the buildings' pages,
// over the whole replayed town, with what the neighbour's assistant told counted in and what the
// water department did that day.
import { TOWN } from "../town/town.mjs";
import { valvePlan } from "../core/valve.js";
import { traceFacts } from "../core/facts.js";
import { stepsOf } from "../core/steps.js";
import { ME, dayStory, nameOf, sites, told, waterOn, works, worksOn } from "./motipura.js";
import { closedWords } from "./news.js";

const ADVICE = { strong: "do not drink", careful: "boil first", none: "no warning" };
const CASE = { open: "open", reopened: "open again, because taps still run dirty", closed: "closed by the residents" };

export function caseFacts(day = TOWN.today) {
  const alone = dayStory(day, sites);
  const { trace, place, facts, buildings } = dayStory(day, told);
  const steps = stepsOf({ sites: told, me: ME, day, place, trace, works });
  const [step, found] = ["agents", "found"].map((kind) => steps.find((s) => s.kind === kind));
  const asked = step?.list.map((s) => s.id) ?? [];
  const claim = sites.find((s) => s.id === ME).days.find((d) => d.day === day)?.repairClaim;
  const water = ({ at, by }) => (at ? `water arrives ${at}${by ? ` by way of ${nameOf(by)}` : ""}` : "no water before the repair");
  return {
    ...traceFacts({ day, town: told, facts, buildings, place, alone: alone.place, nameOf, silent: [], asked, step, found: found?.from ? found : null, valves: valvePlan({ town: told, place, buildings }).list, department: closedWords(worksOn(day), nameOf) }),
    cases: Object.entries(CASE).map(([state, words]) => [told.filter((s) => buildings[s.id].case === state).map((s) => s.name), words]).filter(([names]) => names.length).map(([names, words]) => `${names.join(", ")}: ${words}`),
    waterDepartmentSays: claim || "nothing yet",
    eachBuilding: told.map((s) => `${s.name}: ${water(waterOn(s.id, day))}, ${facts[s.id].dirty} homes dirty, ${facts[s.id].clean} clean, ${ADVICE[buildings[s.id].message]}`),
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
