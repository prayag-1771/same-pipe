// Which try-out this page belongs to. Its code is in the address, so a link to another website of the town, in another
// tab or on a phone, stays in the same one.
import { newRound, pageInRound, roundIsOn } from "../core/round.js";

/** The try-out in this page's address, or null. */
export function roundIn() {
  const code = new URLSearchParams(location.search).get("live");
  return roundIsOn(code, Date.now()) ? code : null;
}

/** The same, or a new one where there is none. Null for the recorded days: `?day=3` or `?run`. */
export function roundHere() {
  const { searchParams } = new URL(location.href);
  return ["day", "run"].some((key) => searchParams.has(key)) ? null : roundIn() ?? startRound(Date.now());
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

/** How long a page waits until it asks its server again, and for how long after the last change it asks more often. */
const EVERY_MS = { soon: 2500, calm: 9000, rare: 60000 };
const SOON_MS = 4 * 60 * 1000;
const CALM_MS = 12 * 60 * 1000;

/** Shortly while somebody is awaited, longer the longer nothing has changed. */
export function nextLook({ changedAt, awaited }) {
  const still = Date.now() - changedAt;
  return awaited && still < SOON_MS ? EVERY_MS.soon : still < CALM_MS ? EVERY_MS.calm : EVERY_MS.rare;
}

/**
 * Call `look` again and again, each time after `every()` milliseconds, and at once when somebody comes back to this tab.
 * While the tab is hidden nothing is asked, unless `hiddenToo()` says so. Gives a function that looks right now.
 */
export function keepLooking(every, look, { hiddenToo = () => false } = {}) {
  let wake = () => {};
  const loop = async () => {
    for (;;) {
      await new Promise((done) => {
        wake = done;
        setTimeout(done, every());
      });
      if (!document.hidden || hiddenToo()) {
        await look();
      }
    }
  };
  document.addEventListener("visibilitychange", () => document.hidden || wake());
  loop();
  return () => wake();
}
