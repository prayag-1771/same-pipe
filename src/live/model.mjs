// The free model behind the town's assistants, so that a visitor needs no key. The chat of every website sends its
// questions here, and this function passes them on to Google with the project's own key, which stays on the server.
// It is only for these websites: other callers, long texts and too many questions are refused, in a sentence that the
// chat shows as it is. Then a page plays a recorded talk, or the visitor takes a key of their own.
// The web's own Request and Response go in and out, so the same code runs on Vercel and on this computer.
import { createHash } from "node:crypto";

const GOOGLE = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
/** Tried one after the other: each has its own free limit. */
export const MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3-flash-preview"];
/** Without this, this one thinks for so long that nothing is left for the answer. */
export const MORE = { "gemini-3-flash-preview": { reasoning_effort: "minimal" } };
const NAMES = { "gemini-3.5-flash-lite": "Gemini 3.5 Flash-Lite", "gemini-3.1-flash-lite": "Gemini 3.1 Flash-Lite", "gemini-3-flash-preview": "Gemini 3 Flash" };
/** What one request may bring, and how many a visitor and everybody together may send. */
const MOST = { bytes: 160_000, messages: 60, tokens: 1500, visitor: 120, day: 1400 };
const VISITOR_SECONDS = 600;
/** A model that has not begun to answer by then is left, and the next one is asked. */
const PATIENCE_MS = 9_000;
/** Google lets its free tier serve no visitors here: the European Economic Area, Switzerland and the United Kingdom. */
const NOT_HERE = new Set("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO CH GB AX GF GP MQ RE YT MF GI".split(" "));
/** A question of one of our assistants has these words in its instructions. */
const OURS = "Never say water is safe to drink";

export const SAYS = {
  elsewhere: "This free model is only for the websites of Same Pipe.",
  country: "Google's free model may not serve visitors in Europe. The recorded talk plays instead, or use your own key in AI model settings.",
  long: "That was too long for the free model. Please ask something shorter.",
  visitor: "That was a lot at once. Please wait ten minutes, or use your own key in AI model settings.",
  day: "Today's free questions are used up. The recorded talk still plays, or use your own key in AI model settings.",
  busy: "The free model is busy. Please try again in a minute, or use your own key in AI model settings.",
};

const refuse = (status, text, headers) => new Response(text, { status, headers: { ...headers, "content-type": "text/plain; charset=utf-8" } });

/**
 * `origins` are the websites that may ask, `store` is {get(key), set(key, value, seconds)} for the counts, and
 * `country(request)` and `visitor(request)` say where a question comes from.
 */
export function openModel({ key, origins, store, models = MODELS, now = Date.now, fetch = (...all) => globalThis.fetch(...all), country = (r) => r.headers.get("x-vercel-ip-country"), visitor = (r) => r.headers.get("x-real-ip") ?? "" }) {
  /** Until when a model is left alone after it said that its limit is reached. */
  const resting = new Map();

  /** Count one more under `name`, and say whether that is still allowed. */
  async function count(name, most, seconds) {
    const used = (await store.get(name).catch(() => null)) ?? 0;
    if (used >= most) {
      return false;
    }
    await store.set(name, used + 1, seconds).catch(() => {});
    return true;
  }

  /** The first model that takes the question: Google's own answer, or null when none does. */
  async function ask(body) {
    const awake = models.filter((m) => !(resting.get(m) > now()));
    for (const model of awake.length ? awake : models.slice(0, 1)) {
      const waiting = new AbortController();
      const timer = setTimeout(() => waiting.abort(), PATIENCE_MS);
      const answer = await fetch(GOOGLE, {
        method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${key}` }, body: JSON.stringify({ ...body, model, ...MORE[model] }), signal: waiting.signal,
      }).catch(() => null);
      clearTimeout(timer); // The answer has begun. How long it takes is up to the model.
      if (answer?.ok) {
        return { answer, model };
      }
      const why = answer ? (await answer.text().catch(() => "")).slice(0, 300) : "no answer";
      console.error(`${model}: ${answer?.status ?? ""} ${why.replace(/\s+/g, " ")}`);
      if (answer?.status === 400) {
        return null; // The question itself is wrong, so another model would refuse it as well.
      }
      resting.set(model, now() + (answer?.status === 429 ? 40_000 : 15_000));
    }
    return null;
  }

  return async function handle(request) {
    const origin = request.headers.get("origin") ?? "";
    if (!origins.includes(origin)) {
      return refuse(403, SAYS.elsewhere, {});
    }
    const headers = { "access-control-allow-origin": origin, vary: "origin", "cache-control": "no-store", "x-content-type-options": "nosniff", "access-control-expose-headers": "x-model" };
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: { ...headers, "access-control-allow-methods": "POST", "access-control-allow-headers": "content-type", "access-control-max-age": "86400" } });
    }
    if (request.method !== "POST") {
      return refuse(405, SAYS.elsewhere, headers);
    }
    if (!key) {
      return refuse(503, SAYS.busy, headers);
    }
    if (NOT_HERE.has(country(request))) {
      return refuse(451, SAYS.country, headers);
    }
    const text = await request.text();
    let asked;
    try {
      asked = JSON.parse(text);
    } catch {
      return refuse(400, SAYS.elsewhere, headers);
    }
    const { messages, tools, tool_choice: choice, stream, response_format: format } = asked ?? {};
    if (!Array.isArray(messages) || !messages.some((m) => m?.role === "system" && JSON.stringify(m.content ?? "").includes(OURS))) {
      return refuse(403, SAYS.elsewhere, headers);
    }
    if (text.length > MOST.bytes || messages.length > MOST.messages) {
      return refuse(413, SAYS.long, headers);
    }
    const who = createHash("sha256").update(visitor(request)).digest("hex").slice(0, 16);
    if (!await count(`visitor:${who}:${Math.floor(now() / 1000 / VISITOR_SECONDS)}`, MOST.visitor, VISITOR_SECONDS)) {
      return refuse(429, SAYS.visitor, headers);
    }
    if (!await count(`day:${new Date(now()).toISOString().slice(0, 10)}`, MOST.day, 86400)) {
      return refuse(429, SAYS.day, headers);
    }
    const taken = await ask({ messages, ...(tools?.length && { tools, tool_choice: choice ?? "auto" }), ...(stream && { stream: true }), ...(format && { response_format: format }), max_tokens: MOST.tokens });
    if (!taken) {
      return refuse(503, SAYS.busy, headers);
    }
    return new Response(taken.answer.body, { status: 200, headers: { ...headers, "content-type": taken.answer.headers.get("content-type") ?? "application/json", "x-model": NAMES[taken.model] ?? taken.model } });
  };
}
