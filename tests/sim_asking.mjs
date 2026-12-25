// What does asking the neighbours' assistants add to the numbers? Tried on invented towns of
// apartment buildings, where several homes in each building have answered.
//
// Assumptions, all of them guesses: an accident in the street (digging or a broken drain)
// caused 6 leaks in 10, someone in a building at either end noted it 7 times in 10, and 1
// building in 10 has unrelated digging or drain trouble. So an answer can point the wrong way.
// Usage: node tests/sim_asking.mjs [towns]
import { metresApart, seeded, traceDirt } from "../src/core/pipe.js";
import { whereItEnters } from "../src/core/story.js";

const TOWNS = Number(process.argv[2] ?? 400);
const BUILDINGS = 24;
const SETTINGS = [
  { name: "4 homes a building answer, clocks 1 min off", answers: 4, clock: 1 },
  { name: "2 homes a building answer, clocks 1 min off", answers: 2, clock: 1 },
  { name: "4 homes a building answer, clocks 3 min off", answers: 4, clock: 3 },
];

function town(random, { answers, clock }) {
  const gauss = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  const list = [{ x: 0, y: 0, up: -1, time: 0 }];
  while (list.length < BUILDINGS) {
    const at = { x: random() * 900 - 450, y: random() * 900 - 450 };
    const near = list.map((b, i) => ({ i, metres: metresApart(at, b) })).sort((a, b) => a.metres - b.metres);
    if (near[0].metres < 70) {
      continue;
    }
    const r = random();
    const feeder = near[Math.min(near.length - 1, r < 0.7 ? 0 : r < 0.9 ? 1 : 2)];
    list.push({ ...at, up: feeder.i, time: list[feeder.i].time + (feeder.metres / 30) * (0.6 + random() * 0.8) });
  }
  return list.map((b, i) => ({ id: `b${i}`, x: b.x, y: b.y, up: b.up, minute: b.time + gauss() * clock, said: Math.round(answers * (0.5 + random())) }));
}

for (const setting of SETTINGS) {
  const random = seeded(23);
  const sum = { towns: 0, two: 0, before: 0, after: 0, sureBefore: 0, sureAfter: 0, wrongBefore: 0, wrongAfter: 0 };
  while (sum.towns < TOWNS) {
    const list = town(random, setting);
    const leak = 1 + Math.floor(random() * (BUILDINGS - 1));
    const bad = list.map((_, i) => { for (let j = i; j >= 0; j = list[j].up) { if (j === leak) { return true; } } return false; });
    for (const [i, b] of list.entries()) {
      const wrong = Array.from({ length: b.said }, () => random() < 0.1);
      b.dirty = wrong.filter((w) => bad[i] !== w).length;
      b.clean = b.said - b.dirty;
    }
    const noted = list.map(() => (random() < 0.1 ? (random() < 0.2 ? "drain" : "dug") : null));
    if (random() < 0.6) {
      const what = random() < 0.6 ? "drain" : "dug";
      [leak, list[leak].up].forEach((i) => { if (random() < 0.7) { noted[i] = what; } });
    }
    const place = whereItEnters(traceDirt(list));
    sum.towns += 1;
    if (place.kind !== "pipe" || place.roads.length < 2 || place.roads[1].from === "main" || place.roads[0].from === "main") {
      continue;
    }
    // The page names the buildings at the two likeliest pipes. Each says what it noted.
    const asked = place.roads.slice(0, 2).map((road) => list.findIndex((b) => b.id === road.from));
    asked.forEach((i) => { list[i].near = noted[i] || "nothing"; });
    const after = whereItEnters(traceDirt(list));
    const right = (p) => p.kind === "pipe" && p.before === list[leak].id && p.roads[0]?.from === list[list[leak].up].id;
    const sure = (p) => (p.roads[0]?.chance ?? 0) >= 0.75;
    sum.two += 1;
    sum.before += right(place);
    sum.after += right(after);
    sum.sureBefore += sure(place);
    sum.sureAfter += sure(after);
    sum.wrongBefore += sure(place) && !right(place);
    sum.wrongAfter += sure(after) && !right(after);
  }
  const share = (n, of = sum.two) => `${Math.round((100 * n) / of)}%`;
  console.log(`${setting.name}: two pipes possible in ${sum.two} of ${sum.towns} towns. Right pipe named first: ${share(sum.before)} from the numbers, ${share(sum.after)} after asking two neighbours. At least 75% sure: ${share(sum.sureBefore)} before, of these ${share(sum.wrongBefore, Math.max(1, sum.sureBefore))} wrong; ${share(sum.sureAfter)} after, of these ${share(sum.wrongAfter, Math.max(1, sum.sureAfter))} wrong.`);
}
