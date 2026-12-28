// Someone presses "the water has come" when it runs into their building. The buildings after it on the
// pipe then know it is on its way. Over a few days the presses also show when water usually comes, which
// is better than the time a building once wrote down from memory, and the pipe is worked out from it.
// Pure functions: no page, no network, no clock.
import { minutes } from "./story.js";

/** On a day with fewer presses than this, a late building cannot be told from a late supply. */
export const PRESSES_FOR_A_DAY = 3;
/** Rounds of fitting the days and the buildings to each other. More change nothing. */
const ROUNDS = 6;

export const clockOf = (minute) => {
  const whole = ((Math.round(minute) % 1440) + 1440) % 1440;
  return `${String(Math.floor(whole / 60)).padStart(2, "0")}:${String(whole % 60).padStart(2, "0")}`;
};

/** The middle value, and of two middle ones the earlier: people press late, hardly ever early. */
const middle = (values) => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) / 2)];

const on = (site, day) => site.days.find((d) => d.day === day) ?? {};
const cameOn = (site, day) => {
  const { came } = on(site, day);
  return came === undefined ? null : minutes(came);
};

/** The way that day's water comes when it is not the usual one: {by, into, later, at?}, from works.js. */
const wayOn = (site, day) => on(site, day).way;
/** The water of the morning: when it came, and how much later than usual its way lets it come. On the day the
 *  department starts the backup supply, that is still the water before. */
const morningOn = (site, day) => {
  const { cameBefore, came, tasted, way } = on(site, day);
  const at = cameBefore ?? came;
  return at === undefined ? null : { at: minutes(at), later: (cameBefore ? tasted : way)?.later ?? 0 };
};

/**
 * When water usually comes to each building, in minutes of the day, from every press up to `day`:
 * {id: minute}. The whole supply can be late on one day, so each day gets its own delay and each
 * building its own place in the order. The time a building stated counts as one more day, and what a way
 * round added to a day's water is taken off first.
 */
export function usualMinutes(sites, day) {
  const usual = Object.fromEntries(sites.map((s) => [s.id, minutes(s.arrives)]));
  const days = [];
  for (let d = 1; d <= day; d += 1) {
    const presses = sites.map((s) => ({ id: s.id, ...morningOn(s, d) })).filter((p) => p.at !== undefined).map(({ id, at, later }) => ({ id, at: at - later }));
    if (presses.length >= PRESSES_FOR_A_DAY) {
      days.push(presses);
    }
  }
  if (!days.length) {
    return usual;
  }
  const place = { ...usual };
  let late = [];
  for (let round = 0; round < ROUNDS; round += 1) {
    late = days.map((presses) => middle(presses.map((p) => p.at - place[p.id])));
    for (const site of sites) {
      const seen = days.flatMap((presses, i) => presses.filter((p) => p.id === site.id).map((p) => p.at - late[i]));
      if (seen.length) {
        place[site.id] = middle([usual[site.id], ...seen]);
      }
    }
  }
  // If the supply has moved for good, every usual time moves with it.
  const moved = middle([0, ...late]);
  return Object.fromEntries(sites.map((s) => [s.id, Math.max(0, Math.min(1439, Math.round(place[s.id] + moved)))]));
}

/** The same sites with the usual time in `arrives`. What a building stated stays in `stated`. */
export function withUsualTimes(sites, day) {
  const usual = usualMinutes(sites, day);
  return sites.map((s) => ({ ...s, stated: s.arrives, arrives: clockOf(usual[s.id]) }));
}

/**
 * Today's water at the building `id`. `sites` come from withUsualTimes(), `feeders` from traceDirt().
 * Returns {state, usual, about, late, seen, next, way}:
 *   state  "here" after a press in this building, "coming" when a building before it pressed, "after" when
 *          only buildings behind it did, "waiting" when nobody has, and "stopped" while the water department has
 *          closed its pipe and not started the backup supply yet
 *   about  when it came or should come, `late` how many minutes after the usual time that is
 *   way    how it comes when that is not the usual way, as the water department says: {by, into, later}, and {at, wash}
 *          on the day the backup supply starts. `before` is when the water before that came, if somebody pressed
 *   seen   the building that shows it, {id, came}: the last one the water passed, or null
 *   next   the buildings the pipe reaches after this one, with the time to expect: [{id, about}]
 */
export function waterToday({ sites, day, id, feeders = {} }) {
  const ways = new Map(sites.map((s) => [s.id, wayOn(s, day)]));
  // Where the backup supply starts today, the department says when new water is there. That time holds as it is.
  const started = (s) => (wayOn(s, day)?.at ? minutes(wayOn(s, day).at) : null);
  const usualAt = Object.fromEntries(sites.map((s) => [s.id, minutes(s.arrives)]));
  const due = Object.fromEntries(sites.map((s) => [s.id, started(s) ?? usualAt[s.id] + (wayOn(s, day)?.later ?? 0)]));
  const presses = sites.map((s) => ({ id: s.id, at: cameOn(s, day) })).filter((p) => p.at !== null);
  const own = presses.find((p) => p.id === id);
  const others = presses.filter((p) => p.id !== id);
  const byTime = (a, b) => due[a.id] - due[b.id] || (a.id < b.id ? -1 : 1);
  const before = others.filter((p) => due[p.id] <= due[id]).sort(byTime).at(-1);
  const behind = others.filter((p) => due[p.id] > due[id]).sort(byTime)[0];
  const slowBy = (s) => (started(s) === null ? (others.length ? middle(others.map((p) => p.at - due[p.id])) : 0) : 0);
  const me = sites.find((s) => s.id === id);
  const slow = own ? own.at - due[id] : slowBy(me);
  const usual = usualAt[id];
  // The buildings our water runs through, nearest first. One of them says more than a building elsewhere.
  const feeder = (at) => (ways.get(at)?.into === at ? ways.get(at).by : feeders[at]?.from);
  const way = (at, hops = 0) => (hops < sites.length && feeder(at) ? [feeder(at), ...way(feeder(at), hops + 1)] : []);
  const onOurWay = way(id).map((from) => others.find((p) => p.id === from)).find(Boolean);
  const seen = own ? null : onOurWay ?? before ?? behind ?? null;
  return {
    state: on(me, day).stopped ? "stopped" : own ? "here" : before ? "coming" : behind ? "after" : "waiting",
    usual: clockOf(usual), about: clockOf(due[id] + slow), late: due[id] + slow - usual,
    seen: seen && { id: seen.id, came: clockOf(seen.at) },
    next: sites.filter((s) => s.id !== id && !on(s, day).stopped && way(s.id).includes(id) && !presses.some((p) => p.id === s.id)).sort(byTime).map((s) => ({ id: s.id, about: clockOf(due[s.id] + (started(s) === null ? slow : 0)) })),
    ...(ways.get(id) && { way: ways.get(id) }), ...(on(me, day).cameBefore && { before: on(me, day).cameBefore }),
  };
}
