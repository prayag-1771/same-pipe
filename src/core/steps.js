// What follows by itself when a home reports bad water, step by step, worked out from what all the websites publish.
// It comes out the same while it happens and on a day that is over, so the page of a building, its assistant and the
// recorded days share it.
// Pure functions: no page, no network, no clock.
import { askingOf, isClosed, recordOf, whoCanTell } from "./ask.js";
import { HOMES_FOR_ALARM } from "./pipe.js";

/**
 * The steps on `day` at the building `me`, in the order they happen, or an empty list while nobody there has reported
 * bad water. `place` and `trace` are from placeFor() and follow(), `works` from checkedWorks() or null, and `message`
 * is today's advice. Every step has a `kind`, and `open: true` while somebody still has to do something:
 *   counted  {dirty, homes, at}     the report is counted
 *   asked    {n, at}                every other website is read at once
 *   records  {n, clean, dirty}      the ones that had an answer from the last two days, as lists of ids
 *   people   {list, open, all}      the ones without: their secretaries get the question. [{id, at?, says?, looked?,
 *                                   opens?}]. `all` says that no website had an answer
 *   between  {list, ask, open}      two pipes or more are still possible, so no valve moves: [{from, to, sure}]. `ask` are
 *                                   the buildings beside them whose assistants can still tell what happened in the
 *                                   street, the one beside most of them first: [{id, opens?}]
 *   agents   {list, pipes, from, to, before, now}  what those assistants told: [{id, at, list: [{what, beside?, day}]}],
 *                                   and how sure each of the pipes was before and is now, the likeliest one by itself too
 *   found    {from, to, sure}       the pipe that leaks. `from` is missing where no water department knows the pipes
 *   letter   {}                     where no water department has a website: the letter to it is written
 *   closed   {at}                   its valves closed
 *   waits    {homes, by}            the water department's one click is awaited
 *   started  {at, by, here, wash}   the backup supply runs, and new water is here at `here`
 *   dry      {}                     no other pipe reaches this building
 *   tank     {at, sure?}            the dirt is in one building's own tank
 *   points   {to, sure}             it points to a pipe, but not surely enough to close it
 *   gate     {}                     nobody else has it: somebody should look at the tap at our own gate
 *   few      {n}                    so many more signs are needed
 *   alone    {}                     no other building has a website yet
 *   ready    {homes}                the warning for the homes is written
 */
export function stepsOf({ sites, me, day, place, trace, works = null, message = "none" }) {
  const asking = askingOf(sites, me, day);
  if (!asking) {
    return [];
  }
  const own = sites.find((s) => s.id === me);
  const facts = own.days.find((d) => d.day === day);
  const today = works?.days.find((d) => d.day === day);
  const { water, wait, none } = today?.buildings[me] ?? {};
  const shut = today?.closed.findLast((p) => p.since === day);
  const others = sites.filter((s) => s.id !== me);
  // A website that has no answer and no question yet is just being asked.
  const people = [...asking.asked, ...others.filter((s) => !recordOf(s, day) && !asking.asked.some((q) => q.id === s.id)).map((s) => ({ id: s.id }))];
  const open = people.filter((q) => !q.says && !q.opens).length;
  const said = (word) => asking.records.filter((r) => r.says === word).map((r) => r.id);
  const missing = HOMES_FOR_ALARM - trace.signs;
  // The answers of the taps are in, and they leave more than one pipe.
  const maybe = open ? [] : today?.maybe ?? [];
  const told = sites.flatMap((s) => { const { told: t } = s.days.find((d) => d.day === day) ?? {}; return t ? [{ id: s.id, at: t.at, list: t.list }] : []; });
  const best = maybe.reduce((a, b) => (!a || (b.now ?? 0) > (a.now ?? 0) ? b : a), null);
  // Our own book comes in only when nobody stands beside more of these pipes than we do.
  const ask = shut || !maybe.length ? [] : whoCanTell(maybe, sites, day).filter(({ id }, i) => id !== me || !i)
    .map(({ id }) => ({ id, ...(isClosed(sites.find((s) => s.id === id), asking.at) && { opens: sites.find((s) => s.id === id).opens }) }));
  const outcome = () => {
    if (shut) {
      return [{ kind: "found", from: shut.from, to: shut.to, sure: shut.sure }, { kind: "closed", at: today.turned }];
    }
    if (place.kind === "tank") {
      return [{ kind: "tank", at: place.before, sure: place.sure }];
    }
    if (maybe.length) {
      return told.length && !ask.length ? [{ kind: "points", to: best.to, sure: best.now }] : [];
    }
    if (place.kind === "pipe") {
      return works ? [{ kind: "points", to: place.before, sure: place.sure }] : [{ kind: "found", to: place.before, sure: place.sure }, { kind: "letter" }];
    }
    if (open) {
      return [];
    }
    // Everybody has answered, and the signs are still too few for an alarm.
    return [place.kind === "alone" ? { kind: "alone" } : !facts.pipeTap ? { kind: "gate", open: true } : facts.pipeTap === "clean" ? { kind: "tank", at: me } : { kind: "few", n: Math.max(1, missing) }];
  };
  return [
    { kind: "counted", dirty: facts.dirty, homes: own.homes, at: asking.at },
    others.length && { kind: "asked", n: others.length, at: asking.at },
    asking.records.length && { kind: "records", n: asking.records.length, clean: said("clean"), dirty: said("dirty") },
    people.length && { kind: "people", list: people, open, all: !asking.records.length },
    maybe.length && { kind: "between", list: maybe, ask, open: ask.length > 0 },
    maybe.length && told.length && { kind: "agents", list: told, pipes: maybe, from: best.from, to: best.to, before: best.sure, now: best.now },
    ...outcome(),
    wait && { kind: "waits", homes: today.starts, by: wait.by, open: true },
    water?.at && { kind: "started", at: today.approved, by: water.by, here: water.at, wash: water.wash },
    none && shut && { kind: "dry" },
    message !== "none" && { kind: "ready", homes: own.homes },
  ].filter(Boolean);
}
