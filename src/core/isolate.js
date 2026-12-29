// Works out which pipes leak, when the pipe map is known and people have answered on several mornings
// with the valves set differently. Closing a pipe is also a question: what changes in the taps the next
// morning says whether it was the right one, and whether there is another.
// Pure functions: no page, no network, no clock.
import { SAME_WATER } from "./ask.js";
import { pieceOf, supply } from "./backup.js";
import { risk } from "./causes.js";
import { MOST_HOMES_COUNTED, NO_CHLORINE_IF_CLEAN, NO_CHLORINE_IF_DIRTY, SAYS_DIRTY_IF_CLEAN, SAYS_DIRTY_IF_DIRTY, besideLog, besideLogs } from "./pipe.js";

/** Chance that dirty water leaves a building's own tank dirty. It then stays so until somebody washes it. */
export const STAYS = 0.15;
/** Chance that a building's own tank gets dirty on any day, whatever the street pipe brings. */
export const OWN_TANK = 0.01;
/** Chance that old water still comes out on the first morning after a change. */
export const OLD_WATER = 0.1;
/** Two leaks at the same time, against one. In heavy rain more often. */
export const TWO = { dry: 0.15, rain: 0.6 };
const NONE = 0.3;
/** A valve moves only when one place is at least this certain, */
export const SURE = 0.9;
/** and below this, somebody looks at the street taps beside it first. */
export const CERTAIN = 0.98;
/** Signs of dirty water behind a pipe before its valves move. A home that says so is one, and a dirty street tap is one, */
export const SIGNS_NEEDED = 3;
/** in at least this many buildings. If only one building lies behind it, its street tap must be dirty too. */
export const BUILDINGS_NEEDED = 2;
/** Someone who looks at the street tap, before the building's own tank, sees it right this often. */
export const TAP = { dirtyIfDirty: 0.9, dirtyIfClean: 0.05 };

/** For every pipe in use, the places whose water comes through it, as indexes into net.places. */
export function reaches(net, state) {
  const { fed, dry } = supply(net, state);
  const lists = new Map();
  net.places.forEach((p, i) => {
    for (let at = fed.get(p.id); at; at = fed.get(at.from)) {
      if (!lists.has(at.pipe)) {
        lists.set(at.pipe, []);
      }
      lists.get(at.pipe).push(i);
    }
  });
  return { lists, dry };
}

/** What one morning's answers from a place weigh if its homes get dirty water, and if they get clean water. An answer
 *  from a day or two before may be about other water, so it weighs less: `ago` is its age in days. */
function weigh(said = {}) {
  const { dirty = 0, clean = 0, tap, chlorine, ago = 0 } = said;
  const all = dirty + clean;
  const scale = all > MOST_HOMES_COUNTED ? MOST_HOMES_COUNTED / all : 1;
  const of = (p) => Math.exp(scale * (dirty * Math.log(p) + clean * Math.log(1 - p)));
  let [street, fine] = tap === "dirty" ? [TAP.dirtyIfDirty, TAP.dirtyIfClean] : tap ? [1 - TAP.dirtyIfDirty, 1 - TAP.dirtyIfClean] : [1, 1];
  if (chlorine) {
    [street, fine] = chlorine === "none" ? [street * NO_CHLORINE_IF_DIRTY, fine * NO_CHLORINE_IF_CLEAN] : [street * (1 - NO_CHLORINE_IF_DIRTY), fine * (1 - NO_CHLORINE_IF_CLEAN)];
  }
  const same = SAME_WATER[ago] ?? 0;
  const now = (dirtyNow, cleanNow) => same * dirtyNow + (1 - same) * cleanNow;
  const calm = of(SAYS_DIRTY_IF_CLEAN);
  // The first two are what the homes say. The last two are about the street tap, before the building's own tank.
  return { dirty: now(of(SAYS_DIRTY_IF_DIRTY), calm), clean: calm, street: now(street, fine), fine };
}

/**
 * How well a place's answers of all mornings fit, when the street pipe there was dirty on the mornings
 * in `mask` (one bit each). A dirty tank explains dirty water behind a clean pipe, and it stays dirty
 * until it is washed. Returns {log, tank}: the log weight, and the chance that the tank is dirty now.
 */
function fit(days, mask) {
  let [fine, tank, log, just] = [1 - OWN_TANK, OWN_TANK, 0, false];
  days.forEach((d, r) => {
    if (mask & (1 << r)) {
      fine *= d.dirty * d.street;
      tank *= d.dirty * d.street;
      tank += fine * STAYS;
      fine *= 1 - STAYS;
      just = true;
    } else if (!d.dry) {
      fine *= (just ? (1 - OLD_WATER) * d.clean + OLD_WATER * d.dirty : d.clean) * d.fine;
      tank *= d.dirty * d.fine;
      tank += fine * OWN_TANK;
      fine *= 1 - OWN_TANK;
      just = false;
    }
    if (d.washed) {
      fine += tank;
      tank = 0;
    }
    const all = fine + tank;
    log += Math.log(all);
    fine /= all;
    tank /= all;
  });
  return { log, tank };
}

/**
 * Which pipes leak. `rounds` are mornings: {state, said: {place: {dirty, clean, tap?, chlorine?}}, washed?},
 * where `state` is how the valves stood and `washed` lists the places whose own tank was washed after that
 * morning. `found` are pipes already known to leak. `now` is {rain, hours}. `near` is what the buildings' assistants
 * told about their streets: Map(place -> [{what, beside?}]), as besideLogs() in pipe.js takes it.
 * Returns {
 *   pipes: Map(pipe -> 0..1) for every pipe that was in use, besides the found ones,
 *   none: 0..1 that nothing else leaks,
 *   dirty: Map(place -> 0..1) that the street pipe is dirty there this morning,
 *   tank:  Map(place -> 0..1) that the place's own tank is dirty,
 * }
 */
export function suspects(net, rounds, { found = [], now = {}, near = new Map() } = {}) {
  const n = net.places.length;
  const seen = rounds.map(({ state }) => reaches(net, state));
  const days = net.places.map((p) => rounds.map(({ said, washed }, r) => ({ ...weigh(said[p.id]), dry: seen[r].dry.includes(p.id), washed: washed?.includes(p.id) })));
  const known = net.places.map(() => new Map());
  const fits = (i, mask) => {
    if (!known[i].has(mask)) {
      known[i].set(mask, fit(days[i], mask));
    }
    return known[i].get(mask);
  };
  /** For a set of pipes: on which mornings each place behind them got dirty water. */
  const masks = (pipes) => {
    const all = new Map();
    seen.forEach(({ lists }, r) => pipes.forEach((id) => (lists.get(id) ?? []).forEach((i) => all.set(i, (all.get(i) ?? 0) | (1 << r)))));
    return all;
  };
  const base = new Int32Array(n);
  masks(found).forEach((mask, i) => { base[i] = mask; });
  const candidates = [...new Set(seen.flatMap((r) => [...r.lists.keys()]))].filter((id) => !found.includes(id));
  const behind = candidates.map((id) => [...masks([id])].map(([i, mask]) => [i, mask | base[i]]));
  // What each pipe explains better than no further leak, added up over the places behind it.
  const told = new Map([...near].map(([id, list]) => [id, besideLogs(list)]));
  const beside = (id, other) => (told.has(id) ? besideLog(told.get(id), other) : 0);
  const gain = behind.map((list, k) => {
    const { a, b } = net.all.get(candidates[k]);
    return list.reduce((sum, [i, mask]) => sum + fits(i, mask).log - fits(i, base[i]).log, beside(a, b) + beside(b, a));
  });
  // What is known about the pipes counts, but only by its square root: records are never complete.
  const weight = candidates.map((id) => Math.sqrt(risk(net.all.get(id), now)));
  const all = weight.reduce((a, b) => a + b, 0) || 1;
  const prior = weight.map((k) => Math.log(k / all));
  const two = Math.log(2 * (now.rain ? TWO.rain : TWO.dry));
  const cases = [{ pipes: [], log: Math.log(NONE) }, ...candidates.map((_, i) => ({ pipes: [i], log: prior[i] + gain[i] }))];
  const mine = new Int32Array(n);
  for (let p = 0; p < candidates.length; p += 1) {
    behind[p].forEach(([i, mask]) => { mine[i] = mask; });
    for (let q = p + 1; q < candidates.length; q += 1) {
      let log = two + prior[p] + prior[q] + gain[p] + gain[q];
      for (const [i, mask] of behind[q]) {
        if (mine[i]) { // Behind both pipes: count it once.
          log += fits(i, mask | mine[i]).log - fits(i, mask).log - fits(i, mine[i]).log + fits(i, base[i]).log;
        }
      }
      cases.push({ pipes: [p, q], log });
    }
    behind[p].forEach(([i]) => { mine[i] = 0; });
  }
  const top = cases.reduce((m, c) => Math.max(m, c.log), -Infinity);
  const total = cases.reduce((sum, c) => sum + Math.exp(c.log - top), 0);
  const pipes = new Map(candidates.map((id) => [id, 0]));
  const today = 1 << (rounds.length - 1);
  const dirty = new Float64Array(n);
  const tank = new Float64Array(n);
  let rest = 1;
  for (const c of cases) {
    const chance = Math.exp(c.log - top) / total;
    if (chance < 1e-7) {
      continue;
    }
    rest -= chance;
    const here = new Map();
    for (const p of c.pipes) {
      pipes.set(candidates[p], pipes.get(candidates[p]) + chance);
      behind[p].forEach(([i, mask]) => here.set(i, (here.get(i) ?? 0) | mask));
    }
    for (let i = 0; i < n; i += 1) {
      const mask = here.get(i) ?? base[i];
      dirty[i] += mask & today ? chance : 0;
      tank[i] += chance * fits(i, mask).tank;
    }
  }
  return {
    pipes, none: Math.exp(cases[0].log - top) / total, rest: Math.max(0, rest),
    dirty: new Map(net.places.map((p, i) => [p.id, dirty[i]])), tank: new Map(net.places.map((p, i) => [p.id, tank[i]])),
  };
}

/** The most suspicious piece that valves can cut off now: {pipe, piece, sure, next}. */
export function worstPiece(net, state, { pipes }) {
  const { fed } = supply(net, state);
  const inUse = new Set([...fed.values()].map((f) => f.pipe));
  const pieces = new Map();
  for (const [id, chance] of pipes) {
    if (inUse.has(id) && chance > 0.02) {
      const piece = pieceOf(net, id);
      const key = [...piece.pipes].sort().join(" ");
      const known = pieces.get(key) ?? { pipe: id, piece, sure: 0, top: 0 };
      known.sure = Math.min(1, known.sure + chance);
      if (chance > known.top) {
        Object.assign(known, { pipe: id, top: chance });
      }
      pieces.set(key, known);
    }
  }
  const [best, next] = [...pieces.values()].sort((a, b) => b.sure - a.sure);
  return best ? { ...best, next: next ?? null } : null;
}

/** The place whose street tap tells most: the one where dirty and clean are about equally likely. */
export function bestQuestion(net, { dirty }, asked = new Set()) {
  const options = net.places.filter((p) => !asked.has(p.id)).map((p) => ({ id: p.id, chance: dirty.get(p.id) })).filter((o) => o.chance > 0.02 && o.chance < 0.98);
  return options.length ? options.reduce((a, b) => (Math.abs(b.chance - 0.5) < Math.abs(a.chance - 0.5) ? b : a)) : null;
}

/** The places that get their water through a piece, the nearest one first. */
export function placesBehind(net, state, piece) {
  const { lists } = reaches(net, state);
  const { fed } = supply(net, state);
  return [...new Set(piece.pipes.flatMap((id) => lists.get(id) ?? []))].map((i) => net.places[i].id).sort((a, b) => fed.get(a).metres - fed.get(b).metres);
}

/** Whether enough people behind a piece have spoken for its valves to move. One person never moves one. */
export function heard(net, state, piece, rounds) {
  const behind = placesBehind(net, state, piece);
  let signs = 0;
  let tap = false;
  const buildings = new Set();
  for (const { said } of rounds) {
    for (const id of behind) {
      if (said[id]?.dirty) {
        signs += said[id].dirty;
        buildings.add(id);
      }
      if (said[id]?.tap === "dirty") {
        signs += 1;
        tap = true;
      }
    }
  }
  return signs >= SIGNS_NEEDED && (buildings.size >= BUILDINGS_NEEDED || tap);
}
