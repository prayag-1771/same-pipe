// The whole invented town at once, for the front page. A building's own page never has this: it
// asks the other sites. The files and the checks are the same, so both show the same numbers.
import city from "../city/city.json" with { type: "json" };
import { checkedSite } from "../core/neighbours.js";
import { checkedNotes } from "../core/notes.js";
import { follow, onDay, whereItEnters } from "../core/story.js";
import { checkedWorks, withWorks } from "../core/works.js";
import { waterFile, worksFile } from "../town/publish.mjs";
import { BUILDINGS } from "../town/town.mjs";
import { WORKS } from "../town/works.mjs";

export const ME = "gulmohar";
const address = (id) => `https://motipura.example/${id}/`;
/** What the water department did on each day: the pipes it closed, and the way the water took round them. */
export const works = checkedWorks(worksFile(city, address), address(WORKS.id));
export const sites = withWorks([...BUILDINGS].sort((a, b) => (b.id === ME) - (a.id === ME)).map((b) => checkedSite(waterFile(b, address), address(b.id))), works);
export const nameOf = (id) => sites.find((s) => s.id === id)?.name ?? id;

/** The same town after the agents beside the two possible pipes told what happened near them. */
export const told = sites.map((s) => (["vidyalaya", "palm"].includes(s.id) ? { ...s, asked: true, notes: checkedNotes(BUILDINGS.find((b) => b.id === s.id).notes) } : s));

/** Everything the town knows on one day, from its numbers alone (`sites`) or with what was `told`. */
export function dayStory(day, town) {
  const { trace, buildings } = follow(town, day);
  return { trace, buildings, place: whereItEnters(trace), facts: Object.fromEntries(town.map((s) => [s.id, onDay(s, day)])) };
}
