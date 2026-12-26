// A blind test anyone can run: one pipe of the invented town breaks, random homes answer, some of
// them wrongly, and the same calculation the websites use has to find the place. It is never told
// which pipe broke.
import { circleOf, minutes, whereItEnters } from "./story.js";
import { SAYS_DIRTY_IF_CLEAN, SAYS_DIRTY_IF_DIRTY, messageFor, seeded, traceDirt } from "./pipe.js";

/** The buildings that get dirty water when the pipe just before `broken` leaks. `fed` says who really
 *  feeds whom. Only this test may read it. */
export function dirtyBelow(fed, broken) {
  const reaches = (id) => id === broken || (id in fed && reaches(fed[id]));
  return Object.keys(fed).filter(reaches);
}

/** Break the pipe just before `broken`. About `answers` homes in each building say how their tap is. */
export function trial(sites, fed, broken, { answers = 4, seed = 1 } = {}) {
  const random = seeded(seed * 7919 + 13);
  const bad = new Set(dirtyBelow(fed, broken));
  const today = sites.map((s) => {
    const said = Math.min(s.homes, Math.max(1, Math.round(answers * (0.5 + random()))));
    const dirty = Array.from({ length: said }, () => random() < (bad.has(s.id) ? SAYS_DIRTY_IF_DIRTY : SAYS_DIRTY_IF_CLEAN)).filter(Boolean).length;
    return { id: s.id, x: s.x, y: s.y, minute: minutes(s.arrives), fedBy: s.fedBy, dirty, clean: said - dirty };
  });
  const trace = traceDirt(today);
  const place = whereItEnters(trace);
  const buildings = Object.fromEntries(today.map((b) => [b.id, { message: messageFor(b, trace), case: "none" }]));
  // How many buildings with dirty water a way of warning reaches, and how many clean ones it alarms.
  const count = (warned) => ({ told: today.filter((b) => bad.has(b.id) && warned(b.id)).length, forNothing: today.filter((b) => !bad.has(b.id) && warned(b.id)).length });
  const { inside } = circleOf(today);
  return {
    trace, place, buildings, facts: Object.fromEntries(today.map((b) => [b.id, b])),
    found: place.before === broken, bad: bad.size, fine: sites.length - bad.size,
    ours: count((id) => buildings[id].message === "strong"), circle: count((id) => inside.includes(id)),
  };
}

/** The same test many times over, each time with other homes answering. */
export function trials(sites, fed, broken, { answers = 4, times = 100, seed = 1 } = {}) {
  const all = Array.from({ length: times }, (_, i) => trial(sites, fed, broken, { answers, seed: seed + i }));
  const sum = (of) => all.reduce((n, t) => n + of(t), 0);
  const [bad, fine] = [sum((t) => t.bad), sum((t) => t.fine)];
  const share = (way) => ({ told: sum((t) => t[way].told) / bad, forNothing: fine ? sum((t) => t[way].forNothing) / fine : 0 });
  return { times, found: all.filter((t) => t.found).length, ours: share("ours"), circle: share("circle") };
}
