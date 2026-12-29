// A building's own book, like the logbook of its guard. People write down everything there, so it stays on the
// building's own server. When another building's assistant asks what happened in the street, only this leaves it: what
// it was, on whose side, and on which day.
// Pure functions: no page, no network, no clock.
import { checkedTelling, nearKey } from "./notes.js";

/** An answer names so many entries at most. */
const MOST = 8;
const WHAT = { drain: "a drain broke", dug: "the road was dug up" };

/**
 * What a book tells about the street up to `day`: {day, entries, list}, or null when it cannot be read now. `notes` are
 * its entries up to that day. Notes with a kind that somebody chose need no reading. The free ones, with a time of day,
 * are read by `read`: (notes, sides) => [{entry, what, beside?}], or null when no language model answers. `kept` is an
 * earlier reading of the same book for then: {notes: how many there were, entries}.
 */
export async function tellingOf(notes, sides, { day, read = null, kept = null }) {
  const chosen = notes.flatMap(({ kind }, i) => (kind && kind !== "other" ? [{ entry: i + 1, what: kind }] : []));
  const found = notes.some((n) => n.at) ? (await read?.(notes, sides)) ?? (kept?.notes === notes.length ? kept.entries : null) : [];
  if (!found) {
    return null;
  }
  const entries = [...chosen, ...found.filter((f) => !chosen.some((c) => c.entry === f.entry))].slice(0, MOST);
  return { day, entries, list: checkedTelling(notes, entries, sides) };
}

/** One of these in words: "Day 1: a drain broke, on the side of Gulmohar Residency". */
export const tellingWords = ({ what, beside, day }, nameOf, dayOf = (d) => `Day ${d}`) => `${dayOf(day)}: ${WHAT[what]}${beside ? `, on the side of ${nameOf(beside)}` : ""}`;

/** The same for the building's own assistant, to answer with. Beside the words goes what the asking page's code counts,
 *  where no model can change it: which entries they were, by number, and what they come to. */
export function bookFacts({ id, name }, { day, entries, list }, nameOf, dayOf) {
  return {
    ok: true, building: name, happenedInOurStreet: list.length ? list.map((t) => tellingWords(t, nameOf, dayOf)) : ["nothing: no broken drain and no digging"],
    note: "Our own server read the book. The rest of it is private and is given to nobody.",
    nowAnswer: "Say this in one or two short sentences, in the language of the question, with the day and the side. Add nothing.",
    sly_data: { [nearKey(id)]: { day, entries, list } },
  };
}

/** What another building's own code handed over, checked: {day, entries, list}, or null. */
export function checkedHandOver(raw) {
  return raw && typeof raw === "object" && Array.isArray(raw.list) && Array.isArray(raw.entries) && Number.isInteger(raw.day) ? raw : null;
}
