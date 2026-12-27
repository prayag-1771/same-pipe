// How often the loop finds every leak in the big invented city, under easy and hard conditions.
// "Only asking" collects answers for three mornings and leaves the valves alone. "The loop" closes the
// pipe it finds, asks again the next morning, and goes on until the homes say their water is clean.
//
// Usage: node tests/sim_city.mjs [cases for each line, 100] [line number, all] [--json]
// scripts/test_city.mjs runs all lines side by side and keeps the result for the front page.
import { readFileSync } from "node:fs";
import { ready, pieceOf } from "../src/core/backup.js";
import { reaches, suspects, worstPiece } from "../src/core/isolate.js";
import { SAYS_DIRTY_IF_CLEAN, SAYS_DIRTY_IF_DIRTY, seeded } from "../src/core/pipe.js";
import { rescue } from "../src/core/rescue.js";
import { drawLeak } from "../src/core/causes.js";

const net = ready(JSON.parse(readFileSync(new URL("../src/city/city.json", import.meta.url), "utf8")));
const cases = Number(process.argv[2] ?? 100);
export const LINES = [
  ["1 leak, 4 homes in each building answer", 1, {}],
  ["2 leaks, 4 homes in each building answer", 2, {}],
  ["2 leaks, 2 homes in each building answer", 2, { answers: 2 }],
  ["2 leaks, half the buildings take part", 2, { takesPart: 0.5 }],
  ["2 leaks, 3 washings in 10 fail", 2, { washes: 0.7 }],
  ["2 leaks, map wrong for 1 place in 12", 2, { wrongMap: 1 / 12 }],
  ["2 leaks, everything above at once", 2, { answers: 2, takesPart: 0.5, washes: 0.7, wrongMap: 1 / 12 }],
  ["3 leaks after heavy rain", 3, { now: { rain: true } }],
];

/** The pipes as they really lie, where a share of the places is fed from another neighbour than the map says. */
function otherwise(share, random) {
  const pipes = net.pipes.map((p) => ({ ...p }));
  const from = new Map(pipes.map((p) => [p.b, p]));
  const under = (id, top) => id === top || (from.has(id) && under(from.get(id).a, top));
  for (const p of pipes) {
    const here = net.at.get(p.b);
    if (net.isTank.has(p.a) || random() > share) {
      continue;
    }
    const near = net.places.filter((o) => o.tank === here.tank && o.id !== p.a && !under(o.id, p.b)).sort((a, b) => Math.hypot(a.x - here.x, a.y - here.y) - Math.hypot(b.x - here.x, b.y - here.y))[0];
    if (near) {
      p.a = near.id;
    }
  }
  return ready({ tanks: net.tanks, places: net.places, pipes, links: net.links });
}

/** Three mornings of answers with the valves as they always are. */
function onlyAsking(real, leaks, { seed, answers = 4, takesPart = 1, now = {} }) {
  const random = seeded(seed * 7919 + 101);
  const joined = net.places.filter(() => random() < takesPart);
  const { lists } = reaches(real, {});
  const bad = new Set(leaks.flatMap((id) => lists.get(id) ?? []).map((i) => real.places[i].id));
  const rounds = [1, 2, 3].map(() => ({ state: {}, said: Object.fromEntries(joined.map((p) => {
    const homes = Math.min(p.homes, Math.max(1, Math.round(answers * (0.5 + random()))));
    const dirty = Array.from({ length: homes }, () => random() < (bad.has(p.id) ? SAYS_DIRTY_IF_DIRTY : SAYS_DIRTY_IF_CLEAN)).filter(Boolean).length;
    return [p.id, { dirty, clean: homes - dirty }];
  })) }));
  const found = [];
  for (let i = 0; i < 4; i += 1) {
    const worst = worstPiece(net, {}, suspects(net, rounds, { found, now }));
    if (!worst || worst.sure < 0.5) {
      break;
    }
    found.push(worst.pipe);
  }
  return leaks.every((id) => found.some((f) => pieceOf(net, f).pipes.includes(id)));
}

const percent = (n) => `${Math.round((100 * n) / cases)}%`.padStart(5);
const pick = !Number.isInteger(Number(process.argv[3] ?? NaN)) ? LINES : [LINES[Number(process.argv[3])]];
for (const [name, leaksAtOnce, { wrongMap = 0, ...given }] of pick) {
  const random = seeded(4242);
  const sum = { asking: 0, good: 0, unseen: 0, wrong: 0, days: 0, looks: 0 };
  for (let i = 1; i <= cases; i += 1) {
    const leaks = [];
    while (leaks.length < leaksAtOnce) {
      // Half are drawn by risk and half with no favour, so the finder's own guess about risk cannot help too much.
      const id = (i % 2 ? drawLeak(net.pipes, given.now ?? {}, random) : net.pipes[Math.floor(random() * net.pipes.length)]).id;
      if (!leaks.includes(id)) {
        leaks.push(id);
      }
    }
    const real = wrongMap ? otherwise(wrongMap, random) : net;
    const run = rescue(net, leaks, { seed: i, real, ...given });
    sum.asking += onlyAsking(real, leaks, { seed: i, ...given });
    sum.good += run.good;
    sum.unseen += !run.good && run.unseen.length > 0;
    sum.looks += run.steps.filter((s) => s.kind === "tap").length;
    sum.wrong += run.wrong.length > 0;
    sum.days += run.days;
  }
  if (process.argv.includes("--json")) {
    console.log(JSON.stringify({ name, ...Object.fromEntries(Object.entries(sum).map(([key, n]) => [key, n / cases])) }));
    continue;
  }
  console.log(`${name.padEnd(40)} only asking ${percent(sum.asking)}   the loop ${percent(sum.good)}   nobody could tell ${percent(sum.unseen)}   a wrong pipe closed on the way ${percent(sum.wrong)}   mornings ${(sum.days / cases).toFixed(1)}   taps looked at ${(sum.looks / cases).toFixed(1)}`);
}
