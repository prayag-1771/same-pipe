// Turns what a page worked out into what the town shows, in 3D or drawn. No numbers are made up here.
import { notesUpTo } from "../../core/notes.js";
import { CIRCLE_METRES, minutes } from "../../core/story.js";

const percent = (x) => Math.min(99, Math.round(x * 100));

/**
 * `town`, `trace`, `buildings`, `facts` and `place` come from follow(), onDay() and whereItEnters().
 * `usual` is the answer of circle(), or null to leave the circle out. `shut` holds the ids of the
 * buildings whose tank valve is closed.
 */
export function modelView({ town, trace, buildings, facts, place, day, me, name, words, nameOf, usual, shut = [] }) {
  const [likely] = place.roads;
  // A broken drain is drawn only when a building at the likely pipe told about one.
  const near = town.filter((s) => s.id === likely?.from || s.id === place.before);
  return {
    day, me, town: name, feeders: trace.feeders, place, circle: usual?.centre ? { centre: usual.centre, metres: CIRCLE_METRES } : null,
    drain: place.kind === "pipe" && near.some((s) => notesUpTo(s, day).some((n) => n.kind === "drain")),
    words: { here: words.here, tank: words.tankMark, leak: words.leakMark(place.kind === "pipe" && place.roads.length > 1 ? percent(likely.chance) : 0), maybe: (chance) => words.maybeMark(percent(chance)), circle: words.circleMark, shut: words.shutMark },
    buildings: town.map((s) => ({
      id: s.id, name: nameOf(s.id), board: s.name, x: s.x, y: s.y, homes: s.homes, kind: s.kind, minute: minutes(s.arrives),
      dirty: facts[s.id].dirty, clean: facts[s.id].clean, chance: trace.chance[s.id], level: buildings[s.id].message,
      shut: shut.includes(s.id),
    })),
  };
}
