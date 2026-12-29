// Works out where dirty water enters a pipe, from two things neighbours can tell each
// other: what time the water arrives, and how many homes say it is dirty.
// No pipe map is needed. Water reaches buildings nearer the source first, so arrival
// times hint at who feeds whom. The hint is never certain, so many possible pipe maps are
// tried, and each one counts by how well it explains the homes' answers.
// Pure functions: no page, no network, no clock.
import { aged } from "./ask.js";

/** Chance that a home says "dirty" when its water is dirty, and when it is not. */
export const SAYS_DIRTY_IF_DIRTY = 0.85;
export const SAYS_DIRTY_IF_CLEAN = 0.1;
/** Metres water travels in a minute in a street pipe while it fills. */
export const METRES_PER_MINUTE = 30;
/** Metres that one minute of mismatch between distance and arrival time costs. */
const METRES_PER_WRONG_MINUTE = 6;
/** How quickly a less likely feeder loses weight, in metres. */
const FEEDER_SPREAD = 45;
/** The cost of being fed straight from the main instead of by a neighbour, in metres. */
const MAIN_COST = 320;
/** A building's homes share one tank, so many answers from it count as at most this many. */
export const MOST_HOMES_COUNTED = 6;
/** How likely, before any answers, is a dirty tank or a false alarm, against one leak. */
const TANK_PRIOR = 0.25;
const NO_LEAK_PRIOR = 1;
export const MAPS_TRIED = 240;
/**
 * What a building's assistant tells about its street, as evidence for the pipes that touch the
 * building. Dirt mostly gets in where someone dug or a drain broke, but not every accident is
 * noted, and streets are dug up without harm too. If 6 leaks in 10 have such a cause, 7 in 10 of
 * those are noted, and 1 building in 10 has unrelated trouble, a broken drain counts about 8
 * times, a dug-up road 3 times, and "nothing happened" 0.6 times.
 */
export const NEAR = { drain: 8, dug: 3, nothing: 0.6 };

/**
 * What was told at one end of a pipe, as logs of how much likelier a leak in it gets. `near` is from nearBy():
 * [{what, beside?}]. Where the book names a side, only the pipe to that neighbour gets likelier: {named: Map(neighbour ->
 * log), rest: log for every other pipe there}. Nobody asked: nothing changes.
 */
export function besideLogs(near) {
  const named = new Map();
  for (const { what, beside } of (near ?? []).filter((n) => n.beside)) {
    named.set(beside, Math.max(named.get(beside) ?? -Infinity, Math.log(NEAR[what])));
  }
  const rest = !near ? 0 : named.size || !near.length ? Math.log(NEAR.nothing) : Math.max(...near.map(({ what }) => Math.log(NEAR[what])));
  return { named, rest };
}
/** The same for the one pipe to `other`. */
export const besideLog = ({ named, rest }, other) => named.get(other) ?? rest;

/**
 * A chlorine strip dipped in the street tap. Sewage uses up the chlorine that keeps pipe water safe,
 * often before anyone sees or smells it. But where water comes for an hour a day, clean pipes can
 * have little chlorine too. If 9 in 10 dirty taps and 3 in 10 clean ones have almost none, "none"
 * counts 3 times, and a tap that has chlorine 0.14 times.
 */
export const NO_CHLORINE_IF_DIRTY = 0.9;
export const NO_CHLORINE_IF_CLEAN = 0.3;

const LOG_DIRTY = Math.log(SAYS_DIRTY_IF_DIRTY / SAYS_DIRTY_IF_CLEAN);
const LOG_CLEAN = Math.log((1 - SAYS_DIRTY_IF_DIRTY) / (1 - SAYS_DIRTY_IF_CLEAN));

/** At or above these chances a building gets the strong message or the careful one. */
export const STRONG = 0.5;
export const CAREFUL = 0.15;
/** Fewer signs than this are a bad day, not an alarm. A home that says "dirty" is one sign, and so is a dirty street
 *  tap: whoever looked at it saw the water before any building's own tank. */
export const HOMES_FOR_ALARM = 3;

/** A small seeded random generator, so the same answers always give the same result. */
export function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function metresApart(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * For each building, who may feed it and how likely each one is.
 * Buildings are {id, x, y, minute, fedBy}. `fedBy` is set only when the building knows its
 * feeder for sure: another building's id, or "main".
 * Returns, in order of arrival, [{index, choices: [{from, chance}]}] with from -1 for the main.
 */
export function likelyFeeders(buildings) {
  const order = buildings.map((_, i) => i)
    .sort((a, b) => buildings[a].minute - buildings[b].minute || (buildings[a].id < buildings[b].id ? -1 : 1));
  return order.map((index, rank) => {
    const here = buildings[index];
    const known = here.fedBy === "main" ? -1 : order.slice(0, rank).find((j) => buildings[j].id === here.fedBy);
    if (known !== undefined) {
      return { index, choices: [{ from: known, chance: 1 }] };
    }
    const options = [{ from: -1, cost: rank === 0 ? 0 : MAIN_COST }];
    for (const j of order.slice(0, rank)) {
      const metres = metresApart(here, buildings[j]);
      const wrongMinutes = Math.abs(here.minute - buildings[j].minute - metres / METRES_PER_MINUTE);
      options.push({ from: j, cost: metres + METRES_PER_WRONG_MINUTE * wrongMinutes });
    }
    options.sort((a, b) => a.cost - b.cost);
    const near = options.slice(0, 5);
    const weights = near.map((o) => Math.exp((near[0].cost - o.cost) / FEEDER_SPREAD));
    const sum = weights.reduce((a, b) => a + b, 0);
    return { index, choices: near.map((o, k) => ({ from: o.from, chance: weights[k] / sum })) };
  });
}

/** What a building's homes say, as evidence for dirty water: above 0 for, below 0 against. `ago` is how old it is. */
function homesEvidence({ dirty = 0, clean = 0, ago }) {
  const all = dirty + clean;
  const scale = all > MOST_HOMES_COUNTED ? MOST_HOMES_COUNTED / all : 1;
  return aged((dirty * LOG_DIRTY + clean * LOG_CLEAN) * scale, ago);
}

/** The tap before the building's own tank says whether the street pipe itself is dirty. */
function pipeTapEvidence(pipeTap) {
  if (pipeTap === "dirty") {
    return Math.log(0.9 / 0.05);
  }
  return pipeTap === "clean" ? Math.log(0.1 / 0.95) : 0;
}

function chlorineEvidence(chlorine) {
  if (chlorine === "none") {
    return Math.log(NO_CHLORINE_IF_DIRTY / NO_CHLORINE_IF_CLEAN);
  }
  return chlorine === "ok" ? Math.log((1 - NO_CHLORINE_IF_DIRTY) / (1 - NO_CHLORINE_IF_CLEAN)) : 0;
}

/**
 * Work out where the contamination enters and how likely each building is to get dirty water.
 * Each building is {id, x, y, minute, fedBy?, dirty, clean, pipeTap?, chlorine?, ago?, near?}. `ago` is how many
 * days old its answer is. `near` is what its assistant told about its street: [{what: "drain" | "dug", beside?: the
 * neighbour on whose side}], empty when nothing happened. It is left out for a building nobody asked.
 *
 * Returns {
 *   homesDirty, signs, alarm,
 *   chance:  {id: 0..1}  that the building's water is dirty,
 *   entries: [{kind: "pipe"|"tank", before, after, chance}] most likely first; the dirt
 *            enters between `after` (a building's id or "main") and `before`,
 *   nothing: 0..1 that there is no leak at all,
 *   feeders: {id: {from, chance}} the most likely feeder of each building, given the answers
 * }
 */
export function traceDirt(buildings, { maps = MAPS_TRIED, seed = 7 } = {}) {
  const n = buildings.length;
  const homesDirty = buildings.reduce((sum, b) => sum + (b.dirty || 0), 0);
  const signs = homesDirty + buildings.filter((b) => b.pipeTap === "dirty").length;
  const result = { homesDirty, signs, alarm: signs >= HOMES_FOR_ALARM, chance: {}, entries: [], nothing: 1, feeders: {} };
  if (n === 0) {
    return result;
  }
  const feeders = likelyFeeders(buildings);
  const order = feeders.map((f) => f.index);
  const homes = buildings.map(homesEvidence);
  // Both are about the street pipe, before the building's own tank.
  const tap = buildings.map((b) => aged(pipeTapEvidence(b.pipeTap) + chlorineEvidence(b.chlorine), b.ago));
  const near = buildings.map((b) => besideLogs(b.near));
  const ids = buildings.map((b) => b.id);
  const random = seeded(seed);
  // Every weight is divided by e^highest, so large towns do not overflow. No subtree can
  // hold more evidence than all the building evidence above 0 put together.
  const highest = homes.reduce((sum, h, i) => sum + Math.max(0, h + tap[i]), 0);
  const base = Math.exp(-highest);
  const dirtyMass = new Float64Array(n);
  const entryMass = new Map();
  const feederMass = buildings.map(() => new Map());
  let total = 0;
  for (let m = 0; m < maps; m += 1) {
    const from = new Int32Array(n).fill(-1);
    for (const { index, choices } of feeders) {
      let r = random();
      for (const c of choices) {
        from[index] = c.from;
        r -= c.chance;
        if (r <= 0) {
          break;
        }
      }
    }
    const below = Float64Array.from(homes, (h, i) => h + tap[i]);
    const count = new Int32Array(n).fill(1);
    for (let k = n - 1; k >= 0; k -= 1) {
      const i = order[k];
      if (from[i] >= 0) {
        below[from[i]] += below[i];
        count[from[i]] += count[i];
      }
    }
    // Weight of "the contamination enters just before i", then of "i's own tank is dirty".
    let mapTotal = NO_LEAK_PRIOR * base;
    const pipeWeight = new Float64Array(n);
    const above = new Float64Array(n);
    for (const i of order) {
      pipeWeight[i] = Math.exp(below[i] - highest + besideLog(near[i], ids[from[i]]) + (from[i] >= 0 ? besideLog(near[from[i]], ids[i]) : 0));
      const tankWeight = TANK_PRIOR * Math.exp(homes[i] - highest);
      above[i] = pipeWeight[i] + (from[i] >= 0 ? above[from[i]] : 0);
      dirtyMass[i] += above[i] + tankWeight;
      mapTotal += pipeWeight[i] + tankWeight;
      add(entryMass, `pipe ${i} ${from[i]}`, pipeWeight[i]);
      add(entryMass, `tank ${i} ${from[i]}`, tankWeight);
    }
    total += mapTotal;
    for (let i = 0; i < n; i += 1) {
      add(feederMass[i], from[i], mapTotal);
    }
  }
  const name = (i) => (i < 0 ? "main" : buildings[i].id);
  const entries = new Map();
  for (const [key, mass] of entryMass) {
    const [kind, i, f] = key.split(" ");
    const before = name(Number(i));
    // A tank belongs to its building, whichever way the pipe runs.
    const at = kind === "tank" ? `tank ${before}` : `pipe ${name(Number(f))} ${before}`;
    const entry = entries.get(at) || { kind, before, after: kind === "tank" ? before : name(Number(f)), chance: 0 };
    entry.chance += mass / total;
    entries.set(at, entry);
  }
  result.entries = [...entries.values()].sort((a, b) => b.chance - a.chance);
  result.nothing = Math.min(1, (NO_LEAK_PRIOR * base * maps) / total);
  buildings.forEach((b, i) => {
    result.chance[b.id] = Math.min(1, dirtyMass[i] / total);
    const [from, mass] = [...feederMass[i]].sort((x, y) => y[1] - x[1])[0];
    result.feeders[b.id] = { from: name(from), chance: mass / total };
  });
  return result;
}

function add(map, key, value) {
  map.set(key, (map.get(key) || 0) + value);
}

/**
 * Which message a building should get: "strong" (do not drink it), "careful" (boil it to
 * be safe) or "none". Homes that already say "dirty" always get at least the careful one, and so
 * does a building whose clear water has almost no chlorine left.
 */
export function messageFor(building, trace) {
  const chance = trace.chance[building.id] ?? 0;
  if (trace.alarm && (chance >= STRONG || (building.dirty || 0) >= HOMES_FOR_ALARM)) {
    return "strong";
  }
  if ((building.dirty || 0) > 0 || building.chlorine === "none" || (trace.alarm && chance >= CAREFUL)) {
    return "careful";
  }
  return "none";
}
