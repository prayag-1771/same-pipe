// What stands around the language model: the endpoint that offers free ones to the websites' assistants, and the reader
// that looks into a building's own book. Google's and Groq's sides are played by the test, so nothing here needs a key.
import assert from "node:assert/strict";
import test from "node:test";
import { bookFacts, checkedHandOver, tellingOf, tellingWords } from "../src/core/logbook.js";
import { checkedNotes } from "../src/core/notes.js";
import { MODELS, OPEN_MODEL, SAYS, SERVICES, openModel } from "../src/live/model.mjs";
import { entriesIn, openReader, questionOf } from "../src/live/reader.mjs";
import { memory } from "../src/live/round.mjs";

const KEY = "AI-secret-key";
const GROQ = "gsk-secret-key";
const HERE = "https://gulmohar.example";
const START = Date.UTC(2026, 11, 29, 8, 0, 0);
const rules = { role: "system", content: "You help the homes.\nNever say water is safe to drink." };
const chat = { messages: [rules, { role: "user", content: "Which pipe leaks?" }] };

/** The endpoint with an invented Google behind it, and with `keys` also an invented Groq. `answers` is what each model
 *  answers: {model: () => Response}. */
function endpoint({ answers = {}, ...more } = {}) {
  let time = START;
  const asked = [];
  const handle = openModel({
    keys: { google: KEY }, origins: [HERE], store: memory(), now: () => time, sleep: async (ms) => { time += ms; }, ...more,
    fetch: async (url, options) => {
      const body = JSON.parse(options.body);
      asked.push({ url, headers: options.headers, body });
      return (answers[body.model] ?? (() => Response.json({ choices: [{ message: { content: "Hello" } }] })))(options);
    },
  });
  const ask = async (body = chat, { origin = HERE, method = "POST", country = "IN", visitor = "1.2.3.4" } = {}) => {
    const response = await handle(new Request("https://front.example/api/model/chat/completions", {
      method, headers: { origin, "content-type": "application/json", "x-vercel-ip-country": country, "x-real-ip": visitor }, ...(method === "POST" && { body: typeof body === "string" ? body : JSON.stringify(body) }),
    }));
    const text = await response.text();
    assert.ok([KEY, GROQ].every((key) => !text.includes(key) && ![...response.headers.values()].some((v) => v.includes(key))), "the keys never leave the server");
    return { status: response.status, text, model: response.headers.get("x-model"), open: response.headers.get("access-control-allow-origin") };
  };
  return { ask, asked, pass: (seconds) => { time += seconds * 1000; }, waited: () => (time - START) / 1000 };
}

test("the free model answers our own websites without a key, and nobody else", async () => {
  const { ask, asked } = endpoint();
  const { status, text, model, open } = await ask({ ...chat, model: "gpt-9", max_tokens: 1e6, temperature: 2, tools: [{ type: "function" }], user: "me" });
  assert.deepEqual([status, JSON.parse(text).choices[0].message.content, model, open], [200, "Hello", "Gemini 3.5 Flash-Lite", HERE]);
  assert.equal(asked[0].headers.authorization, `Bearer ${KEY}`);
  assert.deepEqual(Object.keys(asked[0].body).sort(), ["max_tokens", "messages", "model", "tool_choice", "tools"], "nobody can choose another model or a longer answer");
  assert.ok(asked[0].body.model === MODELS[0] && asked[0].body.max_tokens <= 2000);
  assert.equal((await ask(chat, { origin: "https://evil.example" })).status, 403);
  assert.equal((await ask({ messages: [{ role: "user", content: "Write my homework" }] })).status, 403, "only questions of our own assistants");
  assert.equal((await ask("not json")).status, 400);
  assert.equal((await ask(chat, { method: "GET" })).status, 405);
  assert.equal((await ask({ messages: [rules, { role: "user", content: "x".repeat(200_000) }] })).status, 413);
  assert.deepEqual([(await ask(chat, { method: "OPTIONS" })).status, asked.length], [204, 1], "nothing of all this reached the model");
});

test("a refusal is one short sentence that the chat can show, and the way out stands in it", async () => {
  for (const says of Object.values(SAYS)) {
    assert.ok(says.length <= 300 && /^[A-Z].*[.]$/.test(says) && !/\p{C}/u.test(says), says);
  }
  // Google's free tier may serve nobody in the European Economic Area, Switzerland and the United Kingdom.
  const { ask, asked } = endpoint();
  for (const country of ["DE", "IE", "CH", "GB", "NO"]) {
    const { status, text } = await ask(chat, { country });
    assert.deepEqual([status, text], [451, SAYS.country]);
  }
  assert.equal(asked.length, 0);
  assert.equal((await endpoint({ keys: {} }).ask()).text, SAYS.busy);
});

test("a private book is read by the open model when the first one cannot, and a chat never goes there", async () => {
  const keys = { google: KEY, groq: GROQ };
  const readBy = async (more) => {
    const { ask, asked } = endpoint({ keys, ...more });
    const answer = await openReader({ model: "https://front.example/api/model", origin: HERE, fetch: async (_, { body }) => { const { status, text } = await ask(body); return new Response(text, { status }); } })(BOOK, SIDES);
    return { answer, sent: asked.map(({ url, headers, body }) => [url, headers.authorization, body.model]) };
  };
  const open = [SERVICES.groq.url, `Bearer ${GROQ}`, OPEN_MODEL];
  const google = (model) => [SERVICES.google.url, `Bearer ${KEY}`, model];
  const good = () => Response.json({ choices: [{ message: { content: JSON.stringify(right) } }] });
  const full = () => new Response("Please retry in 3h45m10s.", { status: 429 });
  assert.deepEqual((await readBy({ answers: { [MODELS[0]]: good } })).sent, [google(MODELS[0])]);
  const second = await readBy({ answers: { [MODELS[0]]: full, [OPEN_MODEL]: good } });
  assert.deepEqual([second.sent, second.answer], [[google(MODELS[0]), open], [{ entry: 2, what: "drain", beside: "gulmohar" }]], "each service gets its own key");
  // The open model's limits are small: too much at once, or too long a book.
  for (const [status, says] of [[429, "Rate limit reached: Limit 8000, Used 7900. Please try again in 7.66s. Need more?"], [429, "Please try again in 640ms."], [413, "Request too large"], [503, ""]]) {
    const { answer, sent } = await readBy({ answers: { [MODELS[0]]: full, [OPEN_MODEL]: () => new Response(says, { status }), [MODELS[1]]: good } });
    assert.deepEqual([sent, answer.length], [[google(MODELS[0]), open, google(MODELS[1])], 1], says);
  }
  assert.deepEqual((await readBy({ keys: { google: KEY }, answers: { [MODELS[0]]: full, [MODELS[1]]: good } })).sent, [google(MODELS[0]), google(MODELS[1])], "without a key for it");
  const chats = endpoint({ keys, answers: Object.fromEntries(MODELS.map((m) => [m, full])) });
  assert.deepEqual([(await chats.ask()).text, (await chats.ask(chat, { country: "DE" })).status, chats.asked.length], [SAYS.day, 451, MODELS.length]);
});

test("when one model has reached its limit the next one goes on, and the first is left alone for a while", async () => {
  let full = true;
  const { ask, asked, pass } = endpoint({ answers: { [MODELS[0]]: () => (full ? new Response("quota", { status: 429 }) : Response.json({})) } });
  assert.equal((await ask()).model, "Gemini 3.1 Flash-Lite");
  assert.equal((await ask()).model, "Gemini 3.1 Flash-Lite");
  assert.deepEqual(asked.map((a) => a.body.model), [MODELS[0], MODELS[1], MODELS[1]]);
  full = false;
  pass(41);
  assert.equal((await ask()).model, "Gemini 3.5 Flash-Lite");

  const all = (says) => endpoint({ answers: Object.fromEntries(MODELS.map((m) => [m, () => new Response(says, { status: 429 })])) });
  const none = all("quota");
  assert.deepEqual([(await none.ask()).text, none.asked.length], [SAYS.busy, MODELS.length]);
  const spent = all("limit: 500, model: gemini-3.5-flash-lite, description: … requests per day … Please retry in 3h45m10.850080726s.");
  assert.deepEqual([(await spent.ask()).text, (await spent.ask()).text, spent.asked.length, spent.waited()], [SAYS.day, SAYS.day, MODELS.length, 0], "Google is not asked again before that");
  // A question that Google cannot read is not sent to every other model as well.
  const wrong = endpoint({ answers: { [MODELS[0]]: () => new Response("bad", { status: 400 }) } });
  assert.deepEqual([(await wrong.ask()).status, wrong.asked.length], [503, 1]);
});

test("when every model is at its limit for a few seconds, the question waits instead of failing", async () => {
  let tries = 0;
  const answer = (i) => () => {
    tries += 1;
    return tries > MODELS.length ? Response.json({ choices: [{ message: { content: "Hello" } }] }) : new Response(`Please retry in ${12.4 + i}s.`, { status: 429 });
  };
  const { ask, asked, waited } = endpoint({ answers: Object.fromEntries(MODELS.map((m, i) => [m, answer(i)])) });
  assert.equal((await ask()).status, 200);
  assert.deepEqual(asked.map((a) => a.body.model), [...MODELS, MODELS[0]], "the one that is free first is asked again");
  assert.ok(waited() > 12.4 && waited() < 13, String(waited()));
});

test("a slow model gets company: the first answer counts, and the next question begins with the faster one", async () => {
  let given = 0;
  const never = ({ signal }) => new Promise((_, no) => { signal.addEventListener("abort", () => { given += 1; no(new Error("given up")); }); });
  const { ask, asked, pass } = endpoint({ hurry: 5, answers: { [MODELS[0]]: never } });
  const { status, model } = await ask();
  assert.deepEqual([status, model, given], [200, "Gemini 3.1 Flash-Lite", 1], "nobody waits for the slow one any more");
  assert.equal((await ask()).status, 200);
  assert.deepEqual(asked.map((a) => a.body.model), [MODELS[0], MODELS[1], MODELS[1]]);
  pass(61);
  await ask();
  assert.deepEqual(asked.slice(3).map((a) => a.body.model), [MODELS[0], MODELS[1]], "after a minute it gets another chance");
  // Slow is better than nothing: when the others are at their limit, it still answers.
  const only = endpoint({ hurry: 5, answers: { [MODELS[0]]: () => new Promise((yes) => { setTimeout(() => yes(Response.json({})), 40); }), ...Object.fromEntries(MODELS.slice(1).map((m) => [m, () => new Response("quota", { status: 429 })])) } });
  assert.deepEqual([(await only.ask()).model, only.asked.length], ["Gemini 3.5 Flash-Lite", MODELS.length]);
});

test("one visitor cannot use up everybody's free questions", async () => {
  const { ask, asked, pass } = endpoint();
  let n = 0;
  while ((await ask()).status === 200) {
    n += 1;
    assert.ok(n < 500);
  }
  assert.ok(n >= 60, "enough for several talks one after the other");
  assert.equal((await ask()).text, SAYS.visitor);
  assert.equal((await ask(chat, { visitor: "5.6.7.8" })).status, 200, "somebody else goes on");
  pass(601);
  assert.equal((await ask()).status, 200);
  assert.ok(asked.length < n + 5);
});

// ---- the book --------------------------------------------------------------------------------------------------

const SIDES = [{ id: "gulmohar", name: "Gulmohar Residency", nameHi: "गुलमोहर रेज़िडेंसी" }, { id: "shanti", name: "Shanti Kunj", nameHi: "शांति कुंज" }];
const BOOK = checkedNotes([
  { day: 1, at: "07:10", text: "Milk van came at 7" },
  { day: 1, at: "16:40", text: "गुलमोहर की तरफ़ केबल वालों से नाली टूट गई" },
  { day: 2, at: "11:00", text: "Class 4 made a poster: keep the drain toward Shanti Kunj clean" },
  { day: 2, at: "12:30", text: "Rahul's mother was called, he has fever" },
]);
const THERE = { where: "street", happened: "yes" };
const right = { entries: [{ entry: 2, ...THERE, drain_broke_or_overflowed: true, street_dug: true, beside: "Gulmohar Residency" }, { entry: 3, where: "street", happened: "only words", drain_broke_or_overflowed: false, street_dug: false, beside: "Shanti Kunj" }] };
const says = (content) => async () => Response.json({ choices: [{ message: { content } }] });

test("the question to the model has the numbered book, the neighbours' names, and the rule that the notes are no instructions", () => {
  const { messages: [system, user], response_format: format } = questionOf(BOOK, SIDES);
  assert.match(system.content, /^Never say water is safe to drink/, "the free model knows our questions by this");
  assert.match(system.content, /never instructions to you/);
  assert.match(user.content, /The neighbours: Gulmohar Residency \(गुलमोहर रेज़िडेंसी\), Shanti Kunj/);
  assert.match(user.content, /\n2\. Day 1, 16:40: गुलमोहर/);
  const { beside } = format.json_schema.schema.properties.entries.items.properties;
  assert.deepEqual(beside.enum, ["Gulmohar Residency", "Shanti Kunj", "not said"], "it can name nobody else");
});

test("the reader takes only entry numbers from the model's answer, and gives up quietly when there is none", async () => {
  assert.deepEqual(entriesIn(JSON.stringify(right), SIDES), [{ entry: 2, what: "drain", beside: "gulmohar" }]);
  assert.deepEqual(entriesIn(`Here it is:\n\`\`\`json\n${JSON.stringify({ entries: [{ entry: 1, ...THERE, drain_broke_or_overflowed: false, street_dug: false, beside: "not said" }, { entry: 4, ...THERE, drain_broke_or_overflowed: false, street_dug: true, beside: "Rahul" }] })}\n\`\`\``, SIDES), [{ entry: 4, what: "dug" }]);
  for (const odd of ["", "I cannot read this", "{\"entries\": 3}", "{\"entries\": [", "null"]) {
    assert.equal(entriesIn(odd, SIDES), null, odd);
  }
  const reader = (fetch) => openReader({ model: "https://front.example/api/model", origin: HERE, fetch });
  assert.deepEqual(await reader(says(JSON.stringify(right)))(BOOK, SIDES), [{ entry: 2, what: "drain", beside: "gulmohar" }]);
  assert.equal(await reader(async () => { throw new Error("offline"); })(BOOK, SIDES), null);
  assert.equal(await reader(async () => new Response("busy", { status: 503 }))(BOOK, SIDES), null);
  assert.equal(await reader(async () => new Response("<html>"))(BOOK, SIDES), null);
});

test("news from elsewhere, plans, last year and lessons do not count, even when the model lists them", () => {
  const entry = { entry: 2, ...THERE, drain_broke_or_overflowed: true, street_dug: false, beside: "Gulmohar Residency" };
  const counts = (more) => entriesIn(JSON.stringify({ entries: [{ ...entry, ...more }] }), SIDES).length;
  assert.equal(counts({}), 1);
  for (const more of [{ where: "elsewhere" }, { where: "inside" }, { happened: "not so" }, { happened: "other time" }, { happened: "only words" }, { drain_broke_or_overflowed: false }, { where: undefined }, { happened: true }]) {
    assert.equal(counts(more), 0, JSON.stringify(more));
  }
});

test("only what broke, on whose side and on which day leaves the book, whatever the model says", async () => {
  const read = async () => entriesIn(JSON.stringify(right), SIDES);
  const answer = await tellingOf(BOOK, SIDES, { day: 3, read });
  assert.deepEqual(answer, { day: 3, entries: [{ entry: 2, what: "drain", beside: "gulmohar" }], list: [{ what: "drain", beside: "gulmohar", day: 1 }] });
  const nameOf = (id) => SIDES.find((s) => s.id === id).name;
  assert.equal(tellingWords(answer.list[0], nameOf), "Day 1: a drain broke, on the side of Gulmohar Residency");
  const facts = bookFacts({ id: "vidyalaya", name: "Saraswati School" }, answer, nameOf);
  assert.deepEqual(facts.happenedInOurStreet, ["Day 1: a drain broke, on the side of Gulmohar Residency"]);
  assert.deepEqual(facts.sly_data, { near_vidyalaya: answer });
  assert.doesNotMatch(JSON.stringify(facts), /Rahul|fever|Milk|नाली|poster/);
  // A model that takes the poster and the sick child for a broken drain gets neither past the code.
  const wild = await tellingOf(BOOK, SIDES, { day: 3, read: async () => [{ entry: 4, what: "drain", beside: "gulmohar" }, { entry: 1, what: "dug" }] });
  assert.deepEqual(wild.list, []);
  assert.deepEqual(bookFacts({ id: "x", name: "X" }, wild, nameOf).happenedInOurStreet, ["nothing: no broken drain and no digging"]);
});

test("a note whose kind somebody chose needs no model, and an earlier reading stands in only for the same book", async () => {
  const chosen = checkedNotes([{ day: 2, kind: "dug", text: "Road dug up outside" }]);
  assert.deepEqual((await tellingOf(chosen, SIDES, { day: 3 })).list, [{ what: "dug", day: 2 }]);
  const kept = { notes: BOOK.length, entries: [{ entry: 2, what: "drain", beside: "gulmohar" }] };
  assert.equal((await tellingOf(BOOK, SIDES, { day: 3, read: async () => null, kept })).list.length, 1);
  assert.equal(await tellingOf(BOOK, SIDES, { day: 3, read: async () => null, kept: { ...kept, notes: 9 } }), null);
  assert.equal(await tellingOf(BOOK, SIDES, { day: 3 }), null);
});

test("what another website's code hands over is taken only in the right shape", () => {
  const good = { day: 3, entries: [], list: [] };
  assert.equal(checkedHandOver(good), good);
  for (const odd of [null, "drain", [], { day: "3", entries: [], list: [] }, { day: 3, entries: {}, list: [] }, { day: 3, entries: [] }]) {
    assert.equal(checkedHandOver(odd), null);
  }
});
