// Which try-out this page belongs to. Its code is in the address, so a link to another website of the town, in another
// tab or on a phone, stays in the same one.
import { ROUND_DAY, newRound, pageInRound, roundIsOn } from "../core/round.js";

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

/** The duty desk shows the recorded days when it is opened by itself. A link into a try-out that is over opens a new one. */
export function roundLinked() {
  return new URLSearchParams(location.search).has("live") ? roundIn() ?? startRound(Date.now()) : null;
}

/** Begin a new try-out in this page's address, and give its code. */
export function startRound(now) {
  const here = new URL(location.href);
  const code = newRound(now);
  here.searchParams.set("live", code);
  history.replaceState(null, "", here);
  return code;
}

const AGAIN = "same-pipe:again";

/**
 * This page's try-out cannot be played: `status` and `answer` are what the server said. If it is over, or this computer's
 * clock is ahead, a new one begins, by the server's clock. Without a server the page shows the recorded days.
 */
export function noRound({ status, answer } = {}) {
  const justBegan = Date.now() - Number(sessionStorage.getItem(AGAIN)) < 60_000;
  if (status === 410 && Number.isFinite(answer?.now) && !justBegan) {
    sessionStorage.setItem(AGAIN, String(Date.now()));
    startRound(answer.now);
    location.reload();
  } else {
    location.replace(`./?day=${ROUND_DAY}`);
  }
}

const KEPT = "same-pipe:round";

/**
 * Let these links lead into one and the same try-out: the websites opened from here know of each other. It begins when
 * somebody first reaches for one of them, and stays the same in this tab until it is over.
 */
export function leadIntoRound(links) {
  let code = null;
  const lead = (event) => {
    try {
      code ??= sessionStorage.getItem(KEPT);
    } catch {
      // Private windows may refuse storage. The try-out then lasts as long as this page.
    }
    if (!roundIsOn(code, Date.now())) {
      code = newRound(Date.now());
      try {
        sessionStorage.setItem(KEPT, code);
      } catch {
        // As above.
      }
    }
    const { origin, pathname } = new URL(event.currentTarget.href);
    event.currentTarget.href = pageInRound(origin + pathname, code);
  };
  for (const link of links) {
    link.addEventListener("pointerdown", lead);
    link.addEventListener("focus", lead);
  }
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
