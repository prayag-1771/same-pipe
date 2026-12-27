// Water for homes that a closed pipe leaves without any: first from neighbours whose water is clean,
// then from a tanker. And where the repair crew should test next.
// Pure functions: no page, no network, no clock.
import { LITRES_A_DAY } from "./pressure.js";

/** Litres a home needs in a day to drink, cook and wash its hands. */
export const JUST_ENOUGH = 40;
/** The part of its own day's water a building with clean water can give away. */
export const GIVES = 0.15;
/** Nobody should carry water further than this, in metres. */
export const FURTHEST = 450;

/**
 * Who shares water with whom. `dry` are places without water, `clean` places whose homes say their
 * water is clean; both are {id, homes, x, y}. The nearest pair is served first.
 * Returns {gives: [{from, to, homes, metres}], tanker: {homes, litres, places}}.
 */
export function shareWater(dry, clean) {
  const wants = new Map(dry.map((p) => [p.id, p.homes]));
  const spare = new Map(clean.map((p) => [p.id, Math.floor((p.homes * LITRES_A_DAY * GIVES) / JUST_ENOUGH)]));
  const pairs = dry.flatMap((to) => clean.map((from) => ({ to: to.id, from: from.id, metres: Math.round(Math.hypot(to.x - from.x, to.y - from.y)) })))
    .filter((p) => p.metres <= FURTHEST).sort((a, b) => a.metres - b.metres);
  const gives = [];
  for (const { to, from, metres } of pairs) {
    const homes = Math.min(wants.get(to), spare.get(from));
    if (homes > 0) {
      gives.push({ from, to, homes, metres });
      wants.set(to, wants.get(to) - homes);
      spare.set(from, spare.get(from) - homes);
    }
  }
  const left = [...wants].filter(([, homes]) => homes > 0);
  const homes = left.reduce((sum, [, n]) => sum + n, 0);
  return { gives, tanker: { homes, litres: homes * JUST_ENOUGH, places: left.map(([id]) => id) } };
}

/** A stretch this short is dug up in one go, in metres. */
export const DIG = 16;

/**
 * Where on a pipe to test. Each test is made in the middle of what is left: if the water there is
 * already dirty, the leak lies before that spot, otherwise after it, so every test halves the stretch.
 * `results` says for each test made so far whether it was dirty.
 * Returns {tests: [{at, dirty, from, to}], from, to, next}: `next` is the spot for the next test, or null when
 * what is left can be dug up.
 */
export function narrowed(metres, results) {
  let [from, to] = [0, metres];
  const tests = [];
  for (const dirty of results) {
    if (to - from <= DIG) {
      break;
    }
    const at = (from + to) / 2;
    [from, to] = dirty ? [from, at] : [at, to];
    tests.push({ at, dirty, from, to });
  }
  return { tests, from, to, next: to - from > DIG ? (from + to) / 2 : null };
}

/** All tests until the rest can be dug up. `dirtyAt(metres)` is what a test shows. Returns {tests, from, to}. */
export function halve(metres, dirtyAt) {
  const results = [];
  let now = narrowed(metres, results);
  while (now.next !== null) {
    results.push(dirtyAt(now.next));
    now = narrowed(metres, results);
  }
  return { tests: now.tests, from: now.from, to: now.to };
}
