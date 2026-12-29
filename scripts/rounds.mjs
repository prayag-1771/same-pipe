// What each website's small server knows when a try-out begins (src/live/round.mjs), and where the free model is. The
// local server and the build both take it from here.
import { readFile } from "node:fs/promises";
import { ROUND_DAY } from "../src/core/round.js";
import { morningFile, notesFile } from "../src/town/publish.mjs";
import { BUILDINGS, FEEDS, LEAK_BEFORE } from "../src/town/town.mjs";
import { WORKS } from "../src/town/works.mjs";

/** The neighbours whose names may stand in a building's book, in both languages. */
export const sidesOf = (building) => building.neighbours.map((id) => BUILDINGS.find((b) => b.id === id)).map(({ id, name, nameHi }) => ({ id, name, nameHi }));

const CITY = JSON.parse(await readFile(new URL("../src/city/city.json", import.meta.url), "utf8"));
/** What a model read in these books before, for when none answers now: {id: {notes, entries, model, date}}. */
const KEPT = JSON.parse(await readFile(new URL("../src/town/readings.json", import.meta.url), "utf8"));

/** The address of the free model (src/live/model.mjs), as an OpenAI-compatible service. The front page's server has it. */
export const modelAt = (address) => `${address("front")}api/model`;

/** {open, facts}: the function of src/live/round.mjs that opens this website's server, and what it needs. The front
 *  page has no server of its own. `address(id)` gives a website's address, ending in "/". */
export function roundOf(id, address) {
  const sites = Object.fromEntries([...BUILDINGS.map((b) => b.id), WORKS.id].map((site) => [site, address(site)]));
  const building = BUILDINGS.find((b) => b.id === id);
  if (building) {
    const notes = notesFile(building).notes.filter((n) => n.day <= ROUND_DAY);
    return { open: "openBuilding", facts: { id, water: morningFile(building, ROUND_DAY, address), notes, sides: sidesOf(building), model: modelAt(address), kept: KEPT[id] ?? null, sites, works: WORKS.id, feeds: FEEDS, leakBefore: LEAK_BEFORE } };
  }
  return id === WORKS.id ? { open: "openDepartment", facts: { place: WORKS, city: CITY, sites } } : null;
}
