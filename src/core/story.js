// What one building's site knows and decides on a given day, from the buildings that
// answered. Only plain data goes in and comes out, so the page, the assistant, other
// sites and the tests all use the same rules.
import { nearBy } from "./notes.js";
import { HOMES_FOR_ALARM, messageFor, metresApart, traceDirt } from "./pipe.js";

/** Homes that must say "clean" after a repair before a case closes. Silence never counts. */
export const CLEAN_TO_CLOSE = 3;
/** A simple way to warn, for comparison: everyone this close to a home that complained. */
export const CIRCLE_METRES = 250;

export function minutes(clock) {
  const [hours, mins] = clock.split(":").map(Number);
  return hours * 60 + mins;
}

/** One building's published facts on one day, in the shape traceDirt() takes. */
export function onDay(site, day) {
  const facts = site.days.find((d) => d.day === day) || {};
  return {
    id: site.id, x: site.x, y: site.y, minute: minutes(site.arrives), fedBy: site.fedBy,
    dirty: facts.dirty || 0, clean: facts.clean || 0, pipeTap: facts.pipeTap, chlorine: facts.chlorine, near: nearBy(site, day),
  };
}

/**
 * The state of a building's case. Only its own residents can close it: a repair claim is a
 * question to them, one "still dirty" reopens it, and silence leaves it open.
 */
export function caseAfterRepair({ dirty, clean }) {
  if (dirty > 0) {
    return "reopened";
  }
  return clean >= CLEAN_TO_CLOSE ? "closed" : "asking";
}

/**
 * Follow the story up to `day`, because a warning stays until residents say "clean".
 * Returns {trace, buildings: {id: {message, case}}, history: [{day, buildings}]}; case is
 * "none", "open", "asking", "reopened" or "closed".
 */
export function follow(sites, day) {
  const state = Object.fromEntries(sites.map((s) => [s.id, { message: "none", case: "none" }]));
  const history = [];
  let trace = traceDirt([]);
  for (let d = 1; d <= day; d += 1) {
    const today = sites.map((s) => onDay(s, d));
    trace = traceDirt(today);
    sites.forEach((site, i) => {
      const facts = site.days.find((x) => x.day === d) || {};
      const before = state[site.id];
      const open = !["none", "closed"].includes(before.case);
      const fresh = messageFor(today[i], trace);
      if (open && facts.repairClaim) {
        const next = caseAfterRepair(today[i]);
        state[site.id] = { case: next, message: next === "closed" ? "none" : before.message };
      } else if (open) {
        state[site.id] = { case: before.case, message: before.message === "strong" ? "strong" : fresh };
      } else {
        state[site.id] = { message: fresh, case: fresh === "strong" ? "open" : before.case };
      }
    });
    history.push({ day: d, buildings: { ...state } });
  }
  return { trace, buildings: state, history };
}

/**
 * Put the trace into plain facts: where the contamination enters, which pipe it could be on, and
 * how sure this is. `name` turns an id into a building's name.
 */
export function whereItEnters(trace) {
  if (!trace.alarm) {
    return { kind: "none", sure: 0, before: null, roads: [] };
  }
  const byPlace = new Map();
  for (const e of trace.entries) {
    const key = `${e.kind} ${e.before}`;
    const place = byPlace.get(key) || { kind: e.kind, before: e.before, sure: 0, roads: [] };
    place.sure += e.chance;
    if (e.kind === "pipe" && e.chance >= 0.05) {
      place.roads.push({ from: e.after, chance: e.chance });
    }
    byPlace.set(key, place);
  }
  const [best, second] = [...byPlace.values()].sort((a, b) => b.sure - a.sure);
  return { ...best, second: second && second.sure >= 0.15 ? { kind: second.kind, before: second.before, sure: second.sure } : null };
}

/** How likely it is that contamination enters on the one pipe from `after` to `before`. */
export function chanceOfPipe(trace, after, before) {
  return trace.entries.find((e) => e.kind === "pipe" && e.after === after && e.before === before)?.chance ?? 0;
}

/** Whom a 250 m radius would warn, for comparison. */
export const circle = (sites, day) => circleOf(sites.map((s) => onDay(s, day)));

export function circleOf(today) {
  if (today.reduce((sum, b) => sum + b.dirty, 0) < HOMES_FOR_ALARM) {
    return { centre: null, inside: [] };
  }
  const centre = today.reduce((a, b) => (b.dirty > a.dirty ? b : a));
  return { centre: centre.id, inside: today.filter((b) => metresApart(b, centre) <= CIRCLE_METRES).map((b) => b.id) };
}
