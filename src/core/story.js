// What one building's site knows and decides on a given day, from the buildings that
// answered. Only plain data goes in and comes out, so the page, the assistant, other
// sites and the tests all use the same rules.
import { recordOf } from "./ask.js";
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

/** A day's name. In the replay days have numbers, at a real building dates. */
export function dayName(day, date, language = "en") {
  const hi = language === "hi";
  return date ? new Date(`${date}T12:00:00Z`).toLocaleDateString(hi ? "hi-IN" : "en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }) : `${hi ? "दिन" : "Day"} ${day}`;
}

/** The same, for a site that says which date each of its days is. */
export const dayAt = (site, day, language) => dayName(day, site.days.find((d) => d.day === day)?.date, language);

/** One building's published facts on one day, in the shape traceDirt() takes. `tasted` is there when the water its
 *  homes speak of came another way than usual (works.js): later, and at one building out of another street. */
export function onDay(site, day) {
  const facts = site.days.find((d) => d.day === day) || {};
  const { tasted } = facts;
  return {
    id: site.id, x: site.x, y: site.y, minute: minutes(site.arrives) + (tasted?.later ?? 0), fedBy: tasted?.into === site.id ? tasted.by : site.fedBy,
    dirty: facts.dirty || 0, clean: facts.clean || 0, pipeTap: facts.pipeTap, chlorine: facts.chlorine, near: nearBy(site, day),
  };
}

/** What is known about a building on `day`: its answers of that day, or the newest ones from the two days before, with
 *  `ago` in days. */
export function knownOn(site, day) {
  const facts = onDay(site, day);
  const record = facts.dirty + facts.clean || facts.pipeTap || facts.chlorine ? null : recordOf(site, day);
  return record ? { ...facts, dirty: record.dirty, clean: record.clean, pipeTap: record.pipeTap, chlorine: record.chlorine, ago: record.ago } : facts;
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
    const today = sites.map((s) => knownOn(s, d));
    trace = traceDirt(today);
    sites.forEach((site, i) => {
      const facts = site.days.find((x) => x.day === d) || {};
      const before = state[site.id];
      const open = !["none", "closed"].includes(before.case);
      const fresh = messageFor(today[i], trace);
      if (open && facts.repairClaim) {
        const next = caseAfterRepair(onDay(site, d));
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

/**
 * The other buildings with dirty water on a day on which the answers name no place yet. While one of them cannot say
 * whether it is the street pipe, everybody on that pipe had better look at the water first. A clean tap at that
 * building's gate says that the dirt is in its own tank. `facts` are from onDay(), by id.
 */
export function dirtyNear(id, place, facts) {
  const near = place.kind === "none" ? Object.values(facts).filter((f) => f.id !== id && f.dirty > 0) : [];
  const open = near.filter((f) => f.pipeTap !== "clean");
  return { unsure: open.length > 0, near: (open.length ? open : near).map((f) => f.id) };
}

/**
 * The place, as far as the answers carry it. `facts` are from onDay(), by id.
 * While no other building has answered, nobody can tell the street pipe from this building's own tank.
 * Only a look at the street tap, before the tank, can. And while no building before the place has said
 * that its water is clean, the dirt may come from further back: then `heard` is false.
 */
export function placeFor(id, trace, facts) {
  const place = whereItEnters(trace);
  if (place.kind === "none") {
    return place;
  }
  const others = Object.values(facts).filter((f) => f.id !== id && f.dirty + f.clean > 0);
  if (!others.length && !facts[id]?.pipeTap) {
    return { ...place, kind: "alone", roads: [], second: null };
  }
  if (place.kind === "tank") {
    return { ...place, heard: others.some((f) => f.clean > 0) };
  }
  const way = [];
  for (let at = trace.feeders[place.before]?.from; at && at !== "main" && !way.includes(at); at = trace.feeders[at]?.from) {
    way.push(at);
  }
  return way.some((at) => facts[at]?.clean > 0)
    ? { ...place, heard: true }
    : { ...place, heard: false, sure: trace.entries.filter((e) => e.kind === "pipe").reduce((sum, e) => sum + e.chance, 0) };
}

/** How likely it is that contamination enters on the one pipe from `after` to `before`. */
export function chanceOfPipe(trace, after, before) {
  return trace.entries.find((e) => e.kind === "pipe" && e.after === after && e.before === before)?.chance ?? 0;
}

/** Whom a 250 m radius would warn, for comparison. */
export const circle = (sites, day) => circleOf(sites.map((s) => onDay(s, day)));

export function circleOf(today) {
  if (today.reduce((sum, b) => sum + b.dirty + (b.pipeTap === "dirty" ? 1 : 0), 0) < HOMES_FOR_ALARM) {
    return { centre: null, inside: [] };
  }
  const centre = today.reduce((a, b) => (b.dirty > a.dirty ? b : a));
  return { centre: centre.id, inside: today.filter((b) => metresApart(b, centre) <= CIRCLE_METRES).map((b) => b.id) };
}
