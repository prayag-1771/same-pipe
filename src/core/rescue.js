// The whole loop, morning by morning: one building reports bad water, all the others are asked, the pipe is found and
// closed, water comes another way, and the homes are asked again. The valves close by themselves. The way round starts
// after one click by the water department (works.js), and the answers of the next morning say whether it was right.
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

/** Secretaries asked for one more look on a morning, at most, before a valve moves. */
const LOOKS = 4;
/** In a simulated city: how many of the websites have an answer from the last two days when the first bad water is
 *  reported, how many of those answers are from a day or two before, and how many of the asked secretaries press. */
export const ASKING = { records: 0.7, older: 0.3, press: 0.9 };
export const LONGEST = 12;
/** Pipes less likely than this are not worth a line, */
const WORTH = 0.03;
/** and from here on a pipe is one of those that are still possible. */
const POSSIBLE = 0.15;

const count = (said, of) => Object.values(said).reduce((n, s) => n + of(s), 0);
const NORMAL = () => ({ shut: [], open: [] });
const ranked = (pipes) => [...pipes].filter(([, chance]) => chance >= WORTH).sort((a, b) => b[1] - a[1]);

/**
 * The loop on a network of pipes. `city` answers for the homes and the workers:
 *   morning(state, day, first) {said: {place: {dirty, clean, tap?, chlorine?, ago?}}, dry: [places without water], truth, near?},
 *                        or null when that morning has not come yet. `first` says that a case starts with it, so
 *                        answers of the two days before may stand in: `ago` is their age. `truth` is only passed on.
 *                        `near` is what the buildings' assistants told about their streets, see suspects().
 *   tap(place)           what somebody sees at the street tap there, or null when nobody can look today
 *   starts(day)          whether somebody at the water department has started the backup supply on that day, with one
 *                        click. Valves close without it, but no backup pipe opens before. Left out: always.
 *   wash(places)         these buildings are told to wash their own tanks. Returns those that did.
 *   repair(pipes, {ready}) the work done on the closed pipes that day, or null. `ready` says that the answers have
 *                        shown the right ones are closed: [{pipe, real, metres, tests, from, to}]
 *   goesOn               true when mornings go on after a case has closed
 * Returns {steps, desk, days, closed}: `steps` is everything that happens, in order. `desk` holds for each day
 * how the valves stood when the water came (`came`), how they stand after the day's decision (`now`), how they will
 * stand once the backup supply is started (`wanted`), the pipes found so far, how likely the others are, and
 * `between`: the pipes among which it could not decide, though enough people had spoken for a valve to move.
 */
export function loop(net, city, { now = {}, most = LONGEST } = {}) {
  const steps = [];
  const desk = [];
  let found = [];
  let state = NORMAL(); // As it is meant to be, with every backup pipe in it.
  let planned = []; // The backup pipes that still wait for the department's click.
  const running = () => (planned.length ? { ...state, open: state.open.filter((id) => !planned.includes(id)) } : state);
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
    planned.push(...cut.state.open.filter((id) => !state.open.includes(id)));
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
    const morning = city.morning(running(), day + 1, !rounds.length);
    if (!morning) {
      break;
    }
    if (closed) { // The last case is over, and the city lives on.
      [closed, found, fixedOn] = [false, [], null];
      hit.clear();
    }
    day += 1;
    const { said, dry, truth } = morning;
    // What was dug up or broken beside a pipe says nothing about the new pipe that has replaced it.
    const near = fixedOn === null ? morning.near : undefined;
    const came = running();
    rounds.push({ state: came, said });
    steps.push({ kind: "morning", day, state: came, said, truth, homes: count(said, (s) => (s.dirty ?? 0) + (s.clean ?? 0)), dirty: count(said, (s) => s.dirty ?? 0), repaired: fixedOn !== null, ...(morning.by && { by: morning.by, without: morning.without }) });
    if (fixedOn !== null) {
      for (const [id, homes] of hit) {
        const s = said[id];
        hit.set(id, s ? (s.dirty > s.clean ? 0 : homes + s.clean) : CLEAN_TO_CLOSE); // Nobody there takes part.
      }
    }
    // Was a piece closed for nothing? Then the taps behind it did not change, and it is opened again.
    for (const id of fixedOn === null ? [...found] : []) {
      const others = found.filter((f) => f !== id);
      if ((suspects(net, rounds, { found: others, now, near }).pipes.get(id) ?? 1) < 0.25) {
        found = others;
        state = cutAll(found);
        planned = planned.filter((link) => state.open.includes(link));
        steps.push({ kind: "reopen", day, pipe: id, state });
      }
    }
    const looked = new Set(Object.keys(said).filter((id) => said[id].tap)); // Somebody has been at these street taps already.
    let looks = 0;
    let acted = false;
    let calm = true;
    let between = [];
    let view = null;
    for (;;) {
      view = suspects(net, rounds, { found: fixedOn === null ? found : [], now, near });
      const worst = worstPiece(net, state, view);
      calm = !worst || worst.sure < 0.1;
      const spoken = !calm && heard(net, state, worst.piece, rounds);
      const enough = spoken && worst.sure >= SURE;
      between = spoken && !enough && !acted ? ranked(view.pipes).filter(([, chance]) => chance >= POSSIBLE) : [];
      let ask = null;
      if (!calm && looks < LOOKS) {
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
        looks += 1;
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
    if (city.starts?.(day) ?? true) {
      planned = [];
    }
    desk.push({ day, came, now: running(), wanted: state, found: [...found], view: ranked(view.pipes), between, none: view.none, tanks: [...view.tank].filter(([, chance]) => chance >= 0.5).map(([id]) => id), repaired: fixedOn !== null });
    const jobs = found.length && fixedOn === null ? city.repair([...found], { day, ready: calm && !acted }) : null;
    if (jobs) {
      state = NORMAL();
      planned = [];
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
    if (!found.length && fixedOn === null && !Object.values(said).some((s) => s.dirty || s.tap === "dirty")) {
      rounds = []; // Nobody reports bad water, so no case has begun.
    }
  }
  return { steps, desk, days: day, closed };
}

/** What really happens in a simulated city. Only the answers it gives may be used to find the leaks. */
function madeUp(net, leaks, { random, answers, takesPart, washes, own, asking }) {
  const joined = new Set(net.places.filter(() => random() < takesPart).map((p) => p.id));
  const spot = new Map(leaks.map((id) => [id, 0.12 + random() * 0.76]));
  const fixed = new Set();
  const inTank = new Set(own); // Buildings whose own tank stays dirty until somebody washes it.
  let bad = new Set();
  let begun = false;
  /** How `homes` homes answer when they get dirty water, or clean water. */
  const answer = (p, dirtyWater) => {
    const homes = Math.min(p.homes, Math.max(1, Math.round(answers * (0.5 + random()))));
    const dirty = Array.from({ length: homes }, () => random() < (dirtyWater ? SAYS_DIRTY_IF_DIRTY : SAYS_DIRTY_IF_CLEAN)).filter(Boolean).length;
    return { dirty, clean: homes - dirty };
  };
  const look = (id) => (random() < (bad.has(id) ? TAP.dirtyIfDirty : TAP.dirtyIfClean) ? "dirty" : "clean");
  /** The first morning: a home reports bad water, and its building's website asks all the others at once. Those that
   *  have an answer from the last two days give it. The others ask their secretary to look at the tap at the gate. */
  const firstMorning = (dirtyNow) => {
    const said = {};
    const without = [];
    const { fed } = supply(net, {});
    const here = net.places.filter((p) => joined.has(p.id));
    const sick = here.filter((p) => dirtyNow(p.id));
    // The water comes to the building nearest the tank first, so somebody there sees it first.
    const by = (sick.length ? sick : here).reduce((a, b) => (fed.get(b.id)?.metres < fed.get(a.id)?.metres ? b : a));
    for (const p of here) {
      const has = random() < asking.records;
      const older = random() < asking.older;
      if (p.id === by.id) {
        said[p.id] = { dirty: 1, clean: 0 };
      } else if (has && older) {
        said[p.id] = { ...answer(p, inTank.has(p.id)), ago: random() < 0.6 ? 1 : 2 }; // From before the leak.
      } else if (has) {
        said[p.id] = answer(p, dirtyNow(p.id));
      } else {
        without.push(p.id);
        if (random() < asking.press) {
          const tap = look(p.id);
          said[p.id] = { dirty: tap === "dirty" ? 1 : 0, clean: tap === "dirty" ? 0 : 1, tap };
        }
      }
    }
    return { said, by: by.id, without };
  };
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
      const truth = { dirty: new Set(bad), tank: new Set(inTank), dry: without };
      const dirtyNow = (id) => bad.has(id) || inTank.has(id) || old.has(id);
      if (!begun && joined.size) {
        begun = true;
        return { ...firstMorning(dirtyNow), dry, truth };
      }
      const said = Object.fromEntries(net.places.filter((p) => !without.has(p.id) && joined.has(p.id)).map((p) => [p.id, answer(p, dirtyNow(p.id))]));
      return { said, dry, truth };
    },
    tap: look,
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
export function rescue(net, leaks, { seed = 1, answers = 4, takesPart = 1, washes = 1, own = [], real = net, now = {}, most = LONGEST, asking = ASKING } = {}) {
  const city = madeUp(real, leaks, { random: seeded(seed * 7919 + 101), answers, takesPart, washes, own, asking });
  const run = loop(net, city, { now, most });
  const wrong = run.steps.filter((s) => s.kind === "close" && !leaks.some((id) => s.piece.pipes.includes(id))).map((s) => s.pipe);
  // A leak behind which nobody takes part cannot be seen by anyone who answers.
  const { lists } = reaches(real, {});
  const unseen = leaks.filter((id) => !(lists.get(id) ?? []).some((i) => city.joined.has(real.places[i].id)));
  return { ...run, leaks, wrong, unseen, fixed: [...city.fixed], good: run.closed && leaks.every((id) => city.fixed.has(id)) };
}
