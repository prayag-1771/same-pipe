// Do daily "the water has come" presses help to find the leak? Invented towns of 12 buildings. Each one
// states its water time from memory, some minutes off. Then on some days some buildings press, a little
// late, now and then at a wrong time, and on some days the whole supply is late.
// Usage: node tests/sim_presses.mjs [towns]
import { withUsualTimes } from "../src/core/arrival.js";
import { metresApart, seeded, traceDirt } from "../src/core/pipe.js";
import { onDay, whereItEnters } from "../src/core/story.js";

const clock = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

function town(random, { memory, days, press }) {
  const gauss = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  const b = [{ x: 0, y: 0, up: -1, at: 360 }];
  while (b.length < 12) {
    const p = { x: random() * 700, y: random() * 500 };
    const near = b.map((q, i) => [metresApart(p, q), i]).sort((a, c) => a[0] - c[0]);
    if (near[0][0] > 60 && near[0][0] < 260) {
      const r = random(), k = Math.min(near.length - 1, r < 0.7 ? 0 : r < 0.9 ? 1 : 2);
      b.push({ ...p, up: near[k][1], at: b[near[k][1]].at + (near[k][0] / 30) * (0.7 + random() * 0.6) });
    }
  }
  const late = Array.from({ length: days }, () => (random() < 0.3 ? Math.round(random() * 40) : 0));
  return b.map((q, i) => ({
    id: `b${i}`, x: q.x, y: q.y, up: q.up, real: q.at, arrives: clock(Math.max(0, Math.round(q.at + gauss() * memory))), homes: 20,
    days: late.map((l, d) => ({ day: d + 1, ...(random() < press && { came: clock(Math.round(q.at + l + (random() < 0.05 ? 15 + random() * 40 : random() * 4))) }) })),
  }));
}

/** How often the right pipe and the right place are found, with the stated times or with the presses. */
export function tryPresses({ memory = 5, days = 7, press = 0.6, towns = 300, seed = 3 } = {}) {
  const random = seeded(seed);
  const got = { stated: { place: 0, off: 0 }, pressed: { place: 0, off: 0 } };
  for (let t = 0; t < towns; t += 1) {
    const sites = town(random, { memory, days, press });
    const leak = 1 + Math.floor(random() * 11);
    const bad = sites.map((_, i) => { for (let j = i; j >= 0; j = sites[j].up) { if (j === leak) { return true; } } return false; });
    const said = bad.map((dirty) => Array.from({ length: 4 }, () => random() < (dirty ? 0.85 : 0.1)).filter(Boolean).length);
    for (const [way, seen] of [["stated", sites], ["pressed", withUsualTimes(sites, days)]]) {
      const today = seen.map((s, i) => ({ ...onDay(s, days), dirty: said[i], clean: 4 - said[i] }));
      got[way].place += whereItEnters(traceDirt(today)).before === `b${leak}`;
      // Only the order matters for the pipe, so a time is compared with the town's others.
      const error = today.map((b, i) => b.minute - sites[i].real), mean = error.reduce((a, b) => a + b, 0) / error.length;
      got[way].off += error.reduce((sum, e) => sum + Math.abs(e - mean), 0) / error.length;
    }
  }
  const share = ({ place, off }) => ({ place: place / towns, off: off / towns });
  return { stated: share(got.stated), pressed: share(got.pressed) };
}

if (process.argv[1]?.endsWith("sim_presses.mjs")) {
  const towns = Number(process.argv[2] ?? 300);
  for (const setting of [{ memory: 1, days: 7 }, { memory: 5, days: 3 }, { memory: 5, days: 7 }, { memory: 5, days: 14 }, { memory: 10, days: 7 }, { memory: 5, days: 7, press: 0.3 }]) {
    const { stated, pressed } = tryPresses({ ...setting, towns });
    const line = ({ place, off }) => `${(place * 100).toFixed(0)}% found, times ${off.toFixed(1)} min off`;
    console.log(`${JSON.stringify(setting)}: stated ${line(stated)} | pressed ${line(pressed)}`);
  }
}
