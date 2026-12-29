// Turns what a page worked out into what the town shows, in 3D or drawn. No numbers are made up here.
import { nearBy } from "../../core/notes.js";
import { CIRCLE_METRES, minutes } from "../../core/story.js";

const percent = (x) => Math.min(99, Math.round(x * 100));

/**
 * `town`, `trace`, `buildings`, `facts` and `place` come from follow(), onDay() and whereItEnters().
 * `usual` is the answer of circle(), or null to leave the circle out. `shut` holds the ids of the
 * buildings whose tank valve is closed. `works` is the water department's day and `links` its backup
 * pipes, from checkedWorks(): then the town shows the closed pipe and the way the water takes round it.
 */
export function modelView({ town, trace, buildings, facts, place, day, me, name, words, nameOf, usual, shut = [], works = null, links = [] }) {
  const { closed = [], buildings: served = {}, maybe = [] } = works ?? {};
  const round = Object.values(served).find((b) => b.water)?.water;
  // The department has the pipe map. Where it closed a pipe, no other one is possible any more.
  const cut = place.kind === "pipe" ? closed.find((p) => p.to === place.before) : null;
  // Where it published the pipes that it could not tell apart, the map marks those, with its numbers.
  const two = maybe.map(({ from, to, sure, now }) => ({ from, to, chance: now ?? sure })).sort((a, b) => (b.to === place.before) - (a.to === place.before));
  const roads = cut ? [{ from: cut.from, chance: cut.sure }] : place.kind === "pipe" && two[0]?.to === place.before ? two : place.roads;
  const [likely] = roads;
  // A broken drain is drawn only when a building at the likely pipe told about one.
  const near = town.filter((s) => s.id === likely?.from || s.id === place.before);
  return {
    day, me, town: name, place: { ...place, roads }, closed, links, round: round ? { from: round.by, to: round.into } : null,
    feeders: round ? { ...trace.feeders, [round.into]: { ...trace.feeders[round.into], from: round.by } } : trace.feeders,
    circle: usual?.centre ? { centre: usual.centre, metres: CIRCLE_METRES } : null,
    drain: place.kind === "pipe" && near.some((s) => nearBy(s, day)?.some((n) => n.what === "drain")),
    words: {
      here: words.here, tank: words.tankMark, leak: cut ? words.cutMark : words.leakMark(place.kind === "pipe" && roads.length > 1 ? percent(likely.chance) : 0),
      maybe: (chance) => words.maybeMark(percent(chance)), circle: words.circleMark, shut: words.shutMark, cut: words.cutMark, round: words.roundMark,
    },
    buildings: town.map((s) => {
      const { water, wait, none } = served[s.id] ?? {};
      const chance = trace.chance[s.id];
      return {
        id: s.id, name: nameOf(s.id), board: s.name, x: s.x, y: s.y, homes: s.homes, kind: s.kind, minute: minutes(s.arrives) + (water?.later ?? 0),
        dirty: facts[s.id].dirty, clean: facts[s.id].clean, level: buildings[s.id].message,
        // From the moment the valves close, no dirty water comes any more. What the homes spoke of, and what still
        // stands in the pipes, is the water before that. It moves on when the backup supply starts.
        ...(water?.at || wait ? { chance: 0, was: chance } : { chance }),
        shut: shut.includes(s.id), dry: none === true || Boolean(wait),
      };
    }),
  };
}
