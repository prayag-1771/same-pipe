// Let real models read the invented guard's books (tests/books.json), and compare them with a plain word search.
//
//   node scripts/read_books.mjs                                      the word search, and the readings that were kept
//   GEMINI_KEY=… node scripts/read_books.mjs seen|unseen <model> …   read one half anew, and keep it (tests/books-read.json)
//
// Open models like openai/gpt-oss-20b need GROQ_KEY instead. The free plans allow so many questions a minute that 40 books
// take one model three minutes at Google and nine at Groq. Several models read side by side.
import { readFile, writeFile } from "node:fs/promises";
import { formOf, SERVICES, serviceOf } from "../src/live/model.mjs";
import { entriesIn, questionOf } from "../src/live/reader.mjs";
import { books, bySearch, counted, sidesOf } from "../tests/books.mjs";

const KEPT = new URL("../tests/books-read.json", import.meta.url);
const HALVES = { seen: books.filter((b) => !b.unseen), unseen: books.filter((b) => b.unseen) };
const PACE_MS = { google: 4300, groq: 13_000 };
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });

async function readBy(model, book, tries = 3) {
  const sides = sidesOf(book);
  const { url, setting } = SERVICES[serviceOf(model)];
  const answer = await fetch(url, {
    method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${process.env[setting]}` },
    body: JSON.stringify(formOf(model, { ...questionOf(book.book, sides), max_tokens: 1500 })), signal: AbortSignal.timeout(30_000),
  }).catch(() => null);
  const said = answer?.ok ? await answer.json().catch(() => null) : null;
  const entries = entriesIn(said?.choices?.[0]?.message?.content ?? "", sides);
  if (entries || tries < 2) {
    return entries;
  }
  await wait(20_000);
  return readBy(model, book, tries - 1);
}

const show = (name, { of, right, alarms, wrong }) => {
  console.log(`${name}: ${right} of ${of} books right, ${alarms} false alarms`);
  for (const { id, why, extra, missed } of wrong) {
    console.log(`   ${id} (${why})${extra.length ? ` told: ${extra.join("; ")}` : ""}${missed.length ? ` missed: ${missed.join("; ")}` : ""}`);
  }
};

const kept = JSON.parse(await readFile(KEPT, "utf8").catch(() => "[]"));
const [half, ...models] = process.argv.slice(2);
if (models.length) {
  await Promise.all(models.map(async (model) => {
    const read = await Promise.all(HALVES[half].map(async (book, i) => {
      await wait(i * PACE_MS[serviceOf(model)]);
      return [book.id, await readBy(model, book)];
    }));
    const at = kept.findIndex((k) => k.model === model && k.half === half);
    kept.splice(at < 0 ? kept.length : at, 1, { model, half, on: new Date().toISOString().slice(0, 10), read: Object.fromEntries(read) });
  }));
  await writeFile(KEPT, `[\n${kept.map((k) => JSON.stringify(k)).join(",\n")}\n]\n`);
}
for (const [half, some] of Object.entries(HALVES)) {
  show(`${half}, word search`, counted(bySearch, some));
  for (const { model, on, read } of kept.filter((k) => k.half === half)) {
    show(`${half}, ${model}, ${on}`, counted((book) => read[book.id], some));
  }
}
