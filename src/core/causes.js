// How sewage gets into a drinking water pipe, and which pipes it is most likely to happen to.
//
// Three things have to come together: sewage in the soil, a way into the pipe, and a pipe that is
// empty, so that it sucks instead of pushing. Every number here is an assumption, made to compare
// pipes with each other. An engineer who knows a city can change them.
// Pure functions: no page, no network, no clock.
import { THIS_YEAR } from "./pressure.js";

/** The causes a visitor can switch on and off, in the order they act. */
export const CAUSES = ["rain", "close", "joined", "old", "dug", "hours"];

/** A water pipe nearer than this to the sewer, in metres, lies in soil the sewer can soak. */
export const TOO_CLOSE = 1;

/**
 * How likely a pipe is to let sewage in, compared with others. `now` says what is going on:
 * {rain: heavy rain fills the sewers, hours: water comes only a few hours a day}.
 */
export function risk(pipe, { rain = false, hours = true } = {}) {
  const age = THIS_YEAR - pipe.year;
  const soil = (pipe.gap < TOO_CLOSE ? 3 : pipe.gap < 2 ? 1.4 : 0.6) * (pipe.joined ? 2.5 : 1) * (rain ? (pipe.low ? 5 : 1.6) : 1);
  const way = (age > 35 ? 3 : age > 20 ? 1.6 : 0.5) * (pipe.dug ? 3 : 1);
  // With water in the pipe day and night, it pushes outwards and next to nothing gets in.
  return (pipe.metres / 100) * soil * way * (hours ? 1 : 0.03);
}

/** What speaks for a leak on this pipe, as words for the page: a list of CAUSES. */
export const causesOf = (pipe, { rain = false, hours = true } = {}) => [
  rain && "rain", pipe.gap < TOO_CLOSE && "close", pipe.joined && "joined", THIS_YEAR - pipe.year > 20 && "old", pipe.dug && "dug", hours && "hours",
].filter(Boolean);

/** Draw a pipe by its risk. `random` gives 0 to 1. */
export function drawLeak(pipes, now, random) {
  const weights = pipes.map((p) => risk(p, now));
  let left = random() * weights.reduce((a, b) => a + b, 0);
  return pipes[weights.findIndex((w) => { left -= w; return left <= 0; })] ?? pipes.at(-1);
}
