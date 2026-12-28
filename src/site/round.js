// Which try-out this page belongs to. Its code is in the address, so a link to another website of the town, in another
// tab or on a phone, stays in the same one.
import { newRound, pageInRound, roundIsOn } from "../core/round.js";

/** The try-out in this page's address, or a new one. Null for the recorded days: `?day=3` or `?run`. */
export function roundHere() {
  const here = new URL(location.href);
  if (["day", "run"].some((key) => here.searchParams.has(key))) {
    return null;
  }
  const code = here.searchParams.get("live");
  return roundIsOn(code, Date.now()) ? code : startRound(Date.now());
}

/** Begin a new try-out in this page's address, and give its code. */
export function startRound(now) {
  const here = new URL(location.href);
  const code = newRound(now);
  here.searchParams.set("live", code);
  history.replaceState(null, "", here);
  return code;
}

/** This page's address in a try-out, without anything else in it. */
export const pageHere = (code) => pageInRound(`${location.origin}${location.pathname}`, code);
