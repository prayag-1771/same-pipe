// The small servers on Vercel. What was told in a try-out is kept in the project's own cache there, which is free, near,
// and forgets by itself. Work that goes on after the answer keeps the function awake until it is done.
import { getCache, waitUntil } from "@vercel/functions";

const kept = (namespace) => {
  const cache = () => getCache({ namespace });
  return { get: (key) => cache().get(key), set: (key, value, seconds) => cache().set(key, value, { ttl: seconds }) };
};

/** One website's server for try-outs (round.mjs). */
export function onVercel(open) {
  const handle = open({ store: kept("try-out"), later: waitUntil });
  return { GET: handle, POST: handle };
}

/** The free model (model.mjs). GEMINI_KEY is in the project's settings, so it is in no file and in no web page. */
export function modelOnVercel(open) {
  const handle = open({ store: kept("model"), key: process.env.GEMINI_KEY });
  return { POST: handle, OPTIONS: handle };
}
