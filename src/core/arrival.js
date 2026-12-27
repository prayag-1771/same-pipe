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

const cameOn = (site, day) => {
  const { came } = site.days.find((d) => d.day === day) ?? {};
  return came === undefined ? null : minutes(came);
};

/**
 * When water usually comes to each building, in minutes of the day, from every press up to `day`:
 * {id: minute}. The whole supply can be late on one day, so each day gets its own delay and each
 * building its own place in the order. The time a building stated counts as one more day.
 */
export function usualMinutes(sites, day) {
  const usual = Object.fromEntries(sites.map((s) => [s.id, minutes(s.arrives)]));
  const days = [];
  for (let d = 1; d <= day; d += 1) {
    const presses = sites.map((s) => ({ id: s.id, at: cameOn(s, d) })).filter((p) => p.at !== null);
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
 * Returns {state, usual, about, late, seen, next}:
 *   state  "here" after a press in this building, "coming" when a building before it pressed, "after" when
 *          only buildings behind it did, and "waiting" when nobody has
 *   about  when it came or should come, `late` how many minutes after the usual time that is
 *   seen   the building that shows it, {id, came}: the last one the water passed, or null
 *   next   the buildings the pipe reaches after this one, with the time to expect: [{id, about}]
 */
export function waterToday({ sites, day, id, feeders = {} }) {
  const usual = Object.fromEntries(sites.map((s) => [s.id, minutes(s.arrives)]));
  const presses = sites.map((s) => ({ id: s.id, at: cameOn(s, day) })).filter((p) => p.at !== null);
  const own = presses.find((p) => p.id === id);
  const others = presses.filter((p) => p.id !== id);
  const byTime = (a, b) => usual[a.id] - usual[b.id] || (a.id < b.id ? -1 : 1);
  const before = others.filter((p) => usual[p.id] <= usual[id]).sort(byTime).at(-1);
  const behind = others.filter((p) => usual[p.id] > usual[id]).sort(byTime)[0];
  const late = own ? own.at - usual[id] : others.length ? middle(others.map((p) => p.at - usual[p.id])) : 0;
  // The buildings our water runs through, nearest first. One of them says more than a building elsewhere.
  const way = (at, hops = 0) => (hops < sites.length && feeders[at] ? [feeders[at].from, ...way(feeders[at].from, hops + 1)] : []);
  const onOurWay = way(id).map((from) => others.find((p) => p.id === from)).find(Boolean);
  const seen = own ? null : onOurWay ?? before ?? behind ?? null;
  return {
    state: own ? "here" : before ? "coming" : behind ? "after" : "waiting",
    usual: clockOf(usual[id]), about: clockOf(usual[id] + late), late,
    seen: seen && { id: seen.id, came: clockOf(seen.at) },
    next: sites.filter((s) => s.id !== id && way(s.id).includes(id) && !presses.some((p) => p.id === s.id)).sort(byTime).map((s) => ({ id: s.id, about: clockOf(usual[s.id] + late) })),
  };
}
