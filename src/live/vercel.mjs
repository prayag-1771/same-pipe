// A try-out's server on Vercel: what was told is kept in the project's own cache there, which is free, near, and
// forgets by itself. Work that goes on after the answer keeps the function awake until it is done.
import { getCache, waitUntil } from "@vercel/functions";

export function onVercel(open) {
  const cache = () => getCache({ namespace: "try-out" });
  const handle = open({
    store: { get: (code) => cache().get(code), set: (code, state, seconds) => cache().set(code, state, { ttl: seconds }) },
    later: waitUntil,
  });
  return { GET: handle, POST: handle };
}
