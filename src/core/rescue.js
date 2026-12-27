// The whole loop, morning by morning: ask the homes, find the pipe, close it, bring water another way,
// ask again, and read what changed. Nobody has to approve a step; the answers of the next morning do.
//
// The loop never knows what really leaks. It gets answers from one of two sides: `madeUp` below, which breaks
// pipes in a simulated city and makes up what homes say, or the buildings' own websites (works.js). So the
// simulation tests the same code that the water department's website runs.
// Pure functions: no page, no network, no clock.
import { cutOff, pieceOf, supply } from "./backup.js";
import { CERTAIN, STAYS, SURE, TAP, bestQuestion, heard, placesBehind, reaches, suspects, worstPiece } from "./isolate.js";
import { SAYS_DIRTY_IF_CLEAN, SAYS_DIRTY_IF_DIRTY, seeded } from "./pipe.js";
import { halve, shareWater } from "./share.js";
import { CLEAN_TO_CLOSE } from "./story.js";

/** Street taps looked at on one morning, at most. */
const LOOKS = 4;
export const LONGEST = 12;
/** Pipes less likely than this are not worth a line. */
const WORTH = 0.03;

const count = (said, of) => Object.values(said).reduce((n, s) => n + of(s), 0);
const NORMAL = () => ({ shut: [], open: [] });
const ranked = (pipes) => [...pipes].filter(([, chance]) => chance >= WORTH).sort((a, b) => b[1] - a[1]);

/**
 * The loop on a network of pipes. `city` answers for the homes and the workers:
 *   morning(state, day)  {said: {place: {dirty, clean, tap?, chlorine?}}, dry: [places without water], truth}, or
 *                        null when that morning has not come yet. `truth` is only passed on, never read here.
 *   tap(place)           what somebody sees at the street tap there, or null when nobody can look today
 *   wash(places)         these buildings are told to wash their own tanks. Returns those that did.
 *   repair(pipes, {ready}) the work done on the closed pipes that day, or null. `ready` says that the answers have
 *                        shown the right ones are closed: [{pipe, real, metres, tests, from, to}]
 *   goesOn               true when mornings go on after a case has closed
 * Returns {steps, desk, days, closed}: `steps` is everything that happens, in order. `desk` holds for each day
 * how the valves stood when the water came (`came`), how they stand after the day's decision (`now`), the pipes
 * found so far, and how likely the others are.
 */
export function loop(net, city, { now = {}, most = LONGEST } = {}) {
  const steps = [];
  const desk = [];
  let found = [];
  let state = NORMAL();
  let rounds = [];
  let fixedOn = null;
  const hit = new Map(); // Buildings behind the pipes found, and how many of their homes said "clean" since the repair.
  let closed = false;
  let day = 0;

  /** The valves as they have to stand for everything found so far. */
  const cutAll = (pipes) => pipes.reduce((s, id) => cutOff(net, id, s).state, NORMAL());
  const closePiece = (worst) => {
    found.push(worst.pipe);
    const { lists } = reaches(net, state);
    worst.piece.pipes.flatMap((id) => lists.get(id) ?? []).forEach((i) => hit.set(net.places[i].id, 0));
    const cut = cutOff(net, worst.pipe, state);
    steps.push({ kind: "close", day, pipe: worst.pipe, sure: worst.sure, second: found.length > 1, ...cut, from: state });
    for (const group of cut.groups) {
      steps.push({ kind: "ways", day, pipe: worst.pipe, ...group });
    }
    state = cut.state;
    if (cut.dry.length) {
      const at = new Map(net.places.map((p) => [p.id, p]));
      const { said } = rounds.at(-1);
      const { fed } = supply(net, state);
      const clean = net.places.filter((p) => fed.has(p.id) && !cut.groups.some((g) => g.places.includes(p.id)) && (said[p.id]?.clean ?? 0) > 0 && !said[p.id].dirty);
      steps.push({ kind: "share", day, places: cut.dry, ...shareWater(cut.dry.map((id) => at.get(id)), clean) });
    }
  };

  while (day < most && (!closed || city.goesOn)) {
    const morning = city.morning(state, day + 1);
    if (!morning) {
      break;
    }
    if (closed) { // The last case is over, and the city lives on.
      [closed, found, fixedOn] = [false, [], null];
      hit.clear();
    }
    day += 1;
    const { said, dry, truth } = morning;
    const came = state;
    rounds.push({ state, said });
    steps.push({ kind: "morning", day, state, said, truth, homes: count(said, (s) => (s.dirty ?? 0) + (s.clean ?? 0)), dirty: count(said, (s) => s.dirty ?? 0), repaired: fixedOn !== null });
    if (fixedOn !== null) {
      for (const [id, homes] of hit) {
        const s = said[id];
        hit.set(id, s ? (s.dirty > s.clean ? 0 : homes + s.clean) : CLEAN_TO_CLOSE); // Nobody there takes part.
      }
    }
    // Was a piece closed for nothing? Then the taps behind it did not change, and it is opened again.
    for (const id of fixedOn === null ? [...found] : []) {
      const others = found.filter((f) => f !== id);
      if ((suspects(net, rounds, { found: others, now }).pipes.get(id) ?? 1) < 0.25) {
        found = others;
        state = cutAll(found);
        steps.push({ kind: "reopen", day, pipe: id, state });
      }
    }
    const looked = new Set(Object.keys(said).filter((id) => said[id].tap)); // Somebody has been at these street taps already.
    let acted = false;
    let calm = true;
    let view = null;
    for (;;) {
      view = suspects(net, rounds, { found: fixedOn === null ? found : [], now });
      const worst = worstPiece(net, state, view);
      calm = !worst || worst.sure < 0.1;
      const enough = !calm && worst.sure >= SURE && heard(net, state, worst.piece, rounds);
      let ask = null;
      if (!calm && looked.size < LOOKS) {
        if (worst.sure < CERTAIN) {
          ask = bestQuestion(net, view, new Set([...looked, ...dry]));
        } else if (!enough) { // Likely, but too few people have said so: the tap behind it decides.
          const behind = placesBehind(net, state, worst.piece).find((id) => !looked.has(id));
          ask = behind ? { id: behind } : null;
        }
      }
      if (!ask && enough) {
        steps.push({ kind: "found", day, ...worst, looked: [...looked], view: ranked(view.pipes) });
        if (fixedOn !== null) {
          // A leak that shows only after the repair: the loop starts again, with what is known from today.
          fixedOn = null;
          found = [];
        }
        closePiece(worst);
        acted = true;
        continue;
      }
      if (ask) {
        looked.add(ask.id);
        const tap = city.tap(ask.id);
        if (tap) {
          (said[ask.id] ??= { dirty: 0, clean: 0 }).tap = tap;
          steps.push({ kind: "tap", day, place: ask.id, tap, before: worst.sure, pipe: worst.pipe });
        }
        continue;
      }
      break;
    }
    const tanks = acted ? [] : net.places.filter((p) => view.tank.get(p.id) >= 0.5 && (said[p.id]?.dirty ?? 0) > 1).map((p) => p.id);
    if (tanks.length) {
      steps.push({ kind: "tank", day, places: tanks });
      rounds.at(-1).washed = city.wash(tanks);
    }
    desk.push({ day, came, now: state, found: [...found], view: ranked(view.pipes), none: view.none, tanks: [...view.tank].filter(([, chance]) => chance >= 0.5).map(([id]) => id), repaired: fixedOn !== null });
    const jobs = found.length && fixedOn === null ? city.repair([...found], { day, ready: calm && !acted }) : null;
    if (jobs) {
      state = NORMAL();
      fixedOn = day;
      rounds = []; // From here on the pipes are other pipes, so the answers count anew.
      steps.push({ kind: "repair", day, jobs, state });
    } else if (!acted && calm && fixedOn !== null && day > fixedOn && [...hit.values()].every((n) => n >= CLEAN_TO_CLOSE)) {
      closed = true;
      steps.push({ kind: "closed", day });
    } else if (!acted && calm && !found.length && fixedOn === null && !tanks.length && day > 2) {
      closed = true;
      steps.push({ kind: "nothing", day });
    }
  }
  return { steps, desk, days: day, closed };
}

/** What really happens in a simulated city. Only the answers it gives may be used to find the leaks. */
function madeUp(net, leaks, { random, answers, takesPart, washes, own }) {
  const joined = new Set(net.places.filter(() => random() < takesPart).map((p) => p.id));
  const spot = new Map(leaks.map((id) => [id, 0.12 + random() * 0.76]));
  const fixed = new Set();
  const inTank = new Set(own); // Buildings whose own tank stays dirty until somebody washes it.
  let bad = new Set();
  return {
    fixed, joined,
    morning(state) {
      const { lists, dry } = reaches(net, state);
      const without = new Set(dry);
      const were = bad;
      bad = new Set(leaks.filter((id) => !fixed.has(id)).flatMap((id) => lists.get(id) ?? []).map((i) => net.places[i].id));
      for (const id of were) {
        if (!bad.has(id) && !without.has(id) && random() < STAYS) {
          inTank.add(id);
        }
      }
      const old = random() < washes ? new Set() : new Set([...were].filter((id) => !without.has(id))); // Not washed out well.
      const said = {};
      for (const p of net.places) {
        if (without.has(p.id) || !joined.has(p.id)) {
          continue;
        }
        const homes = Math.min(p.homes, Math.max(1, Math.round(answers * (0.5 + random()))));
        const chance = bad.has(p.id) || inTank.has(p.id) || old.has(p.id) ? SAYS_DIRTY_IF_DIRTY : SAYS_DIRTY_IF_CLEAN;
        const dirty = Array.from({ length: homes }, () => random() < chance).filter(Boolean).length;
        said[p.id] = { dirty, clean: homes - dirty };
      }
      return { said, dry, truth: { dirty: new Set(bad), tank: new Set(inTank), dry: without } };
    },
    tap: (id) => (random() < (bad.has(id) ? TAP.dirtyIfDirty : TAP.dirtyIfClean) ? "dirty" : "clean"),
    wash: (ids) => ids.filter((id) => inTank.delete(id) || true),
    repair(found, { ready }) {
      if (!ready) {
        return null;
      }
      const jobs = found.map((id) => {
        const { pipes } = pieceOf(net, id);
        const leak = leaks.find((l) => pipes.includes(l) && !fixed.has(l));
        const { metres } = net.all.get(leak ?? id);
        return { pipe: leak ?? id, real: Boolean(leak), metres: net.all.get(id).metres, ...(leak ? halve(metres, (at) => at / metres > spot.get(leak)) : { tests: [], from: 0, to: metres }) };
      });
      jobs.filter((j) => j.real).forEach((j) => fixed.add(j.pipe));
      return jobs;
    },
  };
}

/**
 * Run the loop on a simulated city. `leaks` are the pipes that really leak; `real` is how the pipes really run,
 * where that differs from the map `net`, and `own` the buildings whose own tank is dirty to begin with.
 * Returns {steps, desk, days, leaks, wrong, unseen, fixed, closed, good}.
 */
export function rescue(net, leaks, { seed = 1, answers = 4, takesPart = 1, washes = 1, own = [], real = net, now = {}, most = LONGEST } = {}) {
  const city = madeUp(real, leaks, { random: seeded(seed * 7919 + 101), answers, takesPart, washes, own });
  const run = loop(net, city, { now, most });
  const wrong = run.steps.filter((s) => s.kind === "close" && !leaks.some((id) => s.piece.pipes.includes(id))).map((s) => s.pipe);
  // A leak behind which nobody takes part cannot be seen by anyone who answers.
  const { lists } = reaches(real, {});
  const unseen = leaks.filter((id) => !(lists.get(id) ?? []).some((i) => city.joined.has(real.places[i].id)));
  return { ...run, leaks, wrong, unseen, fixed: [...city.fixed], good: run.closed && leaks.every((id) => city.fixed.has(id)) };
}
