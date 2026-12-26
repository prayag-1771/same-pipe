// Reads thousands of made-up photos of chlorine strips, in good and bad light, and counts how often
// the reading is right. Usage: node tests/sim_strip.mjs [photos]
// These are drawings, not photos of real strips. They show that light and shade do not fool the
// reading. They cannot show how well a real strip works.
import { seeded } from "../src/core/pipe.js";
import { colourAt, readStrip } from "../src/core/strip.js";
import { KINDS, stripPhoto } from "../src/site/strip-photo.js";

/** "Almost none" is right below 0.1 mg/L, "there is some" from 0.3. Between them either is fair. */
const LOW = 0.1;
const ENOUGH = 0.3;

export function trySome(photos, seed = 1) {
  const random = seeded(seed);
  const count = { low: { right: 0, unsure: 0, wrong: 0 }, enough: { right: 0, unsure: 0, wrong: 0 } };
  for (let n = 0; n < photos; n += 1) {
    const low = n % 2 === 0;
    const chlorine = low ? random() * LOW : ENOUGH + random() * 2;
    const dim = 0.55 + random() * 0.45;
    const warm = random() * 0.36 - 0.18;
    const photo = stripPhoto({
      chlorine, kind: Object.keys(KINDS)[n % 3], noise: 2 + random() * 16, seed: seed * 1000 + n, around: 18,
      shadow: random() * 0.45, hand: random() < 0.3 ? random() * 0.35 : 0, contrast: 0.8 + random() * 0.6,
      light: [dim * (1 + warm), dim, dim * (1 - warm)],
    });
    // People do not press exactly the middle.
    const near = ({ x, y }) => ({ x: x + random() * 16 - 8, y: y + random() * 12 - 6 });
    const read = Object.fromEntries(Object.entries(photo.spots).map(([name, spot]) => [name, colourAt(photo, near(spot), 7)]));
    const { level } = readStrip(read);
    const tally = count[low ? "low" : "enough"];
    tally[level === (low ? "none" : "ok") ? "right" : ["unsure", "retake"].includes(level) ? "unsure" : "wrong"] += 1;
  }
  return count;
}

if (process.argv[1]?.endsWith("sim_strip.mjs")) {
  const photos = Number(process.argv[2]) || 4000;
  const { low, enough } = trySome(photos);
  const line = (name, t) => {
    const all = t.right + t.unsure + t.wrong;
    const p = (x) => `${((x / all) * 100).toFixed(1)}%`;
    console.log(`${name}: right ${p(t.right)}, asks for another photo ${p(t.unsure)}, wrong ${p(t.wrong)} (${all} photos)`);
  };
  line("Under 0.1 mg/L   ", low);
  line("0.3 mg/L and more", enough);
}
