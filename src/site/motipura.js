// The whole invented town at once, for the front page. A building's own page never has this: it
// asks the other sites. The files and the checks are the same, so both show the same numbers.
import city from "../city/city.json" with { type: "json" };
import { clockOf } from "../core/arrival.js";
import { checkedSite } from "../core/neighbours.js";
import { checkedNotes } from "../core/notes.js";
import { follow, minutes, onDay, whereItEnters } from "../core/story.js";
import { checkedWorks, withWorks } from "../core/works.js";
import { morningFile, waterFile, worksFile } from "../town/publish.mjs";
import { BUILDINGS, TOWN } from "../town/town.mjs";
import { WORKS } from "../town/works.mjs";

export const ME = "gulmohar";
const address = (id) => `https://motipura.example/${id}/`;
/** What the water department did on each day: the pipes it closed, and the way the water took round them. */
export const works = checkedWorks(worksFile(city, address), address(WORKS.id));
export const sites = withWorks([...BUILDINGS].sort((a, b) => (b.id === ME) - (a.id === ME)).map((b) => checkedSite(waterFile(b, address), address(b.id))), works);
export const nameOf = (id) => sites.find((s) => s.id === id)?.name ?? id;

/** The same town after the agents beside the two possible pipes told what happened near them. */
export const told = sites.map((s) => (["vidyalaya", "palm"].includes(s.id) ? { ...s, asked: true, notes: checkedNotes(BUILDINGS.find((b) => b.id === s.id).notes) } : s));

/** The third morning at the minute of the first report: one home at Gulmohar Residency says dirty, and nobody has been asked. */
export const atReport = sites.map((s) => (s.id === ME ? s : checkedSite(morningFile(BUILDINGS.find((b) => b.id === s.id), TOWN.today, address), address(s.id))));

/** What the department did on one day, or undefined on a day it did nothing about. */
export const worksOn = (day) => works.days.find((d) => d.day === day);
/** When that day's water comes to a building, and by whom when it is not the usual way: {at: "HH:MM" or null, by}. */
export function waterOn(id, day) {
  const { water, none } = worksOn(day)?.buildings[id] ?? {};
  return none ? { at: null } : { at: water?.at ?? clockOf(minutes(sites.find((s) => s.id === id).arrives) + (water?.later ?? 0)), by: water?.by };
}

/** Everything the town knows on one day, from its numbers alone (`sites`) or with what was `told`. */
export function dayStory(day, town) {
  const { trace, buildings } = follow(town, day);
  return { trace, buildings, place: whereItEnters(trace), facts: Object.fromEntries(town.map((s) => [s.id, onDay(s, day)])) };
}
