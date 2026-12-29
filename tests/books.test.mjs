// The guard's books (books.json): what the code lets through, and how well they were read. No model is asked here. The
// readings were kept by scripts/read_books.mjs, so the numbers in docs/agents.md can be worked out again by anybody.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { aboutOf, namedIn } from "../src/core/notes.js";
import { books, bySearch, counted, judged, sidesOf } from "./books.mjs";

const unseen = books.filter((b) => b.unseen);
const kept = JSON.parse(readFileSync(new URL("books-read.json", import.meta.url), "utf8"));

test("a perfect reader gets every book right: the code's own check never stands in its way", () => {
  assert.deepEqual([books.length, unseen.length, books.filter((b) => !b.right.length).length], [80, 40, 38]);
  for (const book of books) {
    const perfect = book.right.map(({ what, beside, day }) => {
      const named = (note) => beside === undefined || namedIn(note.text, sidesOf(book).find((s) => s.id === beside));
      const entry = book.book.findIndex((note) => note.day === day && aboutOf(note).includes(what) && named(note)) + 1;
      assert.ok(entry, `${book.id}: ${what} ${beside} ${day}`);
      return { entry, what, ...(beside && { beside }) };
    });
    assert.deepEqual(judged(book, perfect), { extra: [], missed: [] }, book.id);
  }
});

test("a plain word search takes every trap for a leak", () => {
  const { right, alarms } = counted(bySearch, unseen);
  assert.deepEqual({ right, alarms }, { right: 21, alarms: 19 });
});

test("the free models read the unseen books far better than the word search", () => {
  for (const { model, half, read } of kept.filter((k) => k.half === "unseen")) {
    assert.ok(counted((book) => read[book.id], unseen).right >= 36, `${model}, ${half}`);
  }
});
