// A try-out: the invented town on its third morning, played for real. Whoever opens a website starts one, and its code
// goes along in every link between the ten websites, so they all speak of the same morning. The code says when the
// try-out began. So every page and server in it can tell the same time of day without asking anybody.
// Pure functions: no page, no network.

/** The day a try-out is played on, and the time its morning begins, in minutes. */
export const ROUND_DAY = 3;
const MORNING = 6 * 60 + 10;
/** After this many hours a try-out is over and forgotten. */
export const ROUND_HOURS = 6;
/** Computers' clocks do not agree. A code may be this much ahead of a server's. */
const AHEAD_MS = 5 * 60 * 1000;
const SINCE = Date.UTC(2026, 11, 1);
const CODE = /^([0-9a-z]{3,7})-([0-9a-z]{6})$/;

/** A new code. `random` gives a number from 0 up to 1. */
export function newRound(now, random = Math.random) {
  const some = Array.from({ length: 6 }, () => Math.floor(random() * 36).toString(36)).join("");
  return `${Math.max(0, Math.floor((now - SINCE) / 1000)).toString(36).padStart(3, "0")}-${some}`;
}

/** When a try-out began, in milliseconds, or null when this is no code. */
export function roundBegan(code) {
  const [, began] = String(code ?? "").match(CODE) ?? [];
  return began === undefined ? null : SINCE + parseInt(began, 36) * 1000;
}

/** Whether a try-out can be played at this moment. */
export function roundIsOn(code, now) {
  const began = roundBegan(code);
  return began !== null && now >= began - AHEAD_MS && now < began + ROUND_HOURS * 3600000;
}

/** The time of day in a try-out, as "HH:MM". */
export function roundClock(code, now) {
  const minute = MORNING + Math.max(0, Math.floor((now - roundBegan(code)) / 60000));
  return `${String(Math.floor(minute / 60) % 24).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
}

/** Where one website's files are in a try-out: `base` is where the site stands, ending in "/". */
export const inRound = (base, code) => `${base}live/${code}/`;
/** Its page, for people. */
export const pageInRound = (base, code) => `${base}?live=${code}`;
/** The name under which a page's own code tells another website's assistant which try-out it is asked about. It travels
 *  beside the words (the kit's sly_data), so no language model can change it. */
export const TRY_OUT = "try_out";
/** The code an assistant was handed with a question, or null for the recorded days. */
export const roundAsked = (slyData, now) => (roundIsOn(slyData?.[TRY_OUT], now) ? slyData[TRY_OUT] : null);
