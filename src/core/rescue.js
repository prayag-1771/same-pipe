// The whole loop, morning by morning: ask the homes, find the pipe, close it, bring water another way,
// ask again, and read what changed. Nobody has to approve a step; the answers of the next morning do.
//
// Two sides are kept apart here. `made up` below knows what really leaks and only makes up what homes
// say. Everything else works from those answers alone.
// Pure functions: no page, no network, no clock.
import { cutOff, pieceOf, supply } from "./backup.js";
import { CERTAIN, STAYS, SURE, TAP, bestQuestion, heard, placesBehind, reaches, suspects, worstPiece } from "./isolate.js";
import { SAYS_DIRTY_IF_CLEAN, SAYS_DIRTY_IF_DIRTY, seeded } from "./pipe.js";
import { halve, shareWater } from "./share.js";
import { CLEAN_TO_CLOSE } from "./story.js";

/** Street taps looked at on one morning, at most. */
const LOOKS = 4;
export const LONGEST = 12;

/** What really happens in the city. Only the answers it gives may be used to find the leaks. */
function madeUp(net, leaks, { random, answers, takesPart, washes, own }) {
  const joined = new Set(net.places.filter(() => random() < takesPart).map((p) => p.id));
  const spot = new Map(leaks.map((id) => [id, 0.12 + random() * 0.76]));
  const fixed = new Set();
  const inTank = new Set(own); // Buildings whose own tank stays dirty until somebody washes it.
  let bad = new Set();
  return {
    spot, fixed, inTank, joined, get bad() { return bad; },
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
      return { said, dry };
    },
    tap: (id) => (random() < (bad.has(id) ? TAP.dirtyIfDirty : TAP.dirtyIfClean) ? "dirty" : "clean"),
  };
}

const count = (said, of) => Object.values(said).reduce((n, s) => n + of(s), 0);

/**
 * Run the loop on a city. `leaks` are the pipes that really leak; `real` is how the pipes really run,
 * where that differs from the map `net`, and `own` the buildings whose own tank is dirty to begin with. Returns {steps, days, wrong, leaks, found, closed}: `steps`
 * is everything that happens, in order, for the page to show.
 */
export function rescue(net, leaks, { seed = 1, answers = 4, takesPart = 1, washes = 1, own = [], real = net, now = {}, most = LONGEST } = {}) {
  const random = seeded(seed * 7919 + 101);
  const city = madeUp(real, leaks, { random, answers, takesPart, washes, own });
  const steps = [];
  const wrong = [];
  let found = [];
  let state = { shut: [], open: [] };
  let rounds = [];
  let fixedOn = null;
  const hit = new Map(); // Buildings behind the pipes found, and how many of their homes said "clean" since the repair.
  let closed = false;
  let day = 0;

  /** The valves as they have to stand for everything found so far. */
  const cutAll = (pipes) => pipes.reduce((s, id) => cutOff(net, id, s).state, { shut: [], open: [] });
  const closePiece = (worst) => {
    found.push(worst.pipe);
    const { lists } = reaches(net, state);
    worst.piece.pipes.flatMap((id) => lists.get(id) ?? []).forEach((i) => hit.set(net.places[i].id, 0));
    const cut = cutOff(net, worst.pipe, state);
    if (!leaks.some((id) => worst.piece.pipes.includes(id))) {
      wrong.push(worst.pipe);
    }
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

  while (!closed && day < most) {
    day += 1;
    const { said, dry } = city.morning(state);
    rounds.push({ state, said });
    const truth = { dirty: new Set(city.bad), tank: new Set(city.inTank), dry: new Set(dry) };
    steps.push({ kind: "morning", day, state, said, truth, homes: count(said, (s) => s.dirty + s.clean), dirty: count(said, (s) => s.dirty), repaired: fixedOn !== null });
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
    const looked = new Set();
    let acted = false;
    for (;;) {
      const view = suspects(net, rounds, { found: fixedOn === null ? found : [], now });
      const worst = worstPiece(net, state, view);
      const calm = !worst || worst.sure < 0.1;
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
        steps.push({ kind: "found", day, ...worst, looked: [...looked], view: [...view.pipes].filter(([, c]) => c >= 0.03).sort((a, b) => b[1] - a[1]) });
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
        (said[ask.id] ??= { dirty: 0, clean: 0 }).tap = tap;
        steps.push({ kind: "tap", day, place: ask.id, tap, before: worst.sure, pipe: worst.pipe });
        continue;
      }
      if (!acted) {
        const tanks = net.places.filter((p) => view.tank.get(p.id) >= 0.5 && (said[p.id]?.dirty ?? 0) > 1).map((p) => p.id);
        if (tanks.length) {
          steps.push({ kind: "tank", day, places: tanks });
          tanks.forEach((id) => city.inTank.delete(id));
          (rounds.at(-1) ?? {}).washed = tanks;
        }
        if (calm && found.length && fixedOn === null) {
          const jobs = found.map((id) => {
            const metres = net.all.get(id).metres;
            const pipes = pieceOf(net, id).pipes;
            const leak = leaks.find((l) => pipes.includes(l) && !city.fixed.has(l));
            return { pipe: leak ?? id, real: Boolean(leak), metres, ...(leak ? halve(net.all.get(leak).metres, (at) => at / net.all.get(leak).metres > city.spot.get(leak)) : { tests: [], from: 0, to: metres }) };
          });
          jobs.filter((j) => j.real).forEach((j) => city.fixed.add(j.pipe));
          state = { shut: [], open: [] };
          fixedOn = day;
          rounds = []; // From here on the pipes are other pipes, so the answers count anew.
          steps.push({ kind: "repair", day, jobs, state });
        } else if (calm && fixedOn !== null && day > fixedOn && [...hit.values()].every((n) => n >= CLEAN_TO_CLOSE)) {
          closed = true;
          steps.push({ kind: "closed", day });
        } else if (calm && !found.length && fixedOn === null && !tanks.length && day > 2) {
          closed = true;
          steps.push({ kind: "nothing", day });
        }
      }
      break;
    }
  }
  // A leak behind which nobody takes part cannot be seen by anyone who answers.
  const { lists } = reaches(real, {});
  const unseen = leaks.filter((id) => !(lists.get(id) ?? []).some((i) => city.joined.has(real.places[i].id)));
  return { steps, days: day, leaks, wrong, unseen, fixed: [...city.fixed], closed, good: closed && leaks.every((id) => city.fixed.has(id)) };
}
