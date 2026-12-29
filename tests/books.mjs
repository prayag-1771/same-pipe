// How well a guard's book is read: 80 invented books (books.json), each with what the right reading is. In 38 of them
// nothing happened that matters for a pipe, there are only things that look like it. A reading is right when exactly the
// right things leave the building's server: what it was, on whose side, on which day.
// The reader's instructions were improved on the first 40. The other 40, marked "unseen", were written afterwards, and
// nothing was changed after they were read. So they are the honest measure.
import { readFileSync } from "node:fs";
import { aboutOf, checkedTelling, namedIn } from "../src/core/notes.js";
import { BUILDINGS } from "../src/town/town.mjs";

export const books = JSON.parse(readFileSync(new URL("books.json", import.meta.url), "utf8"));
const building = new Map(BUILDINGS.map(({ id, name, nameHi }) => [id, { id, name, nameHi }]));
export const sidesOf = (book) => book.sides.map((id) => building.get(id));

/** Without a language model: every entry with one of the words that the code knows, and the neighbour named first in it. */
export function bySearch({ book, sides }) {
  return book.flatMap((note, i) => {
    const what = aboutOf(note)[0];
    const words = note.text.split(" ");
    const at = (id) => words.findIndex((_, n) => namedIn(words.slice(0, n + 1).join(" "), building.get(id)));
    const beside = sides.filter((id) => at(id) >= 0).sort((a, b) => at(a) - at(b))[0];
    return what ? [{ entry: i + 1, what, ...(beside && { beside }) }] : [];
  });
}

const line = ({ what, beside = "", day }) => `${what} ${beside} ${day}`;
/** What would leave the server after such a reading, against what should: {extra, missed}. */
export function judged(book, entries) {
  const told = checkedTelling(book.book, entries, sidesOf(book)).map(line);
  const should = book.right.map(line);
  const extra = told.filter((t) => !should.includes(t));
  const missed = should.filter((t) => !told.includes(t));
  return { extra, missed };
}

/** The same over many books. `alarms` are those with nothing in them, out of which something was told all the same. */
export function counted(read, some = books) {
  const all = some.map((book) => ({ ...book, ...judged(book, read(book) ?? []) }));
  const wrong = all.filter((b) => b.extra.length || b.missed.length);
  return { of: all.length, right: all.length - wrong.length, alarms: wrong.filter((b) => !b.right.length).length, wrong: wrong.map(({ id, why, extra, missed }) => ({ id, why, extra, missed })) };
}
