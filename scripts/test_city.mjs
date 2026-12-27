// Runs tests/sim_city.mjs, four lines side by side, and keeps the result in src/city/tests.json, which the front
// page shows. Usage: node scripts/test_city.mjs [cases for each line, 240]
import { execFile } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { promisify } from "node:util";

const run = promisify(execFile);
const cases = Number(process.argv[2] ?? 240);
const LINES = 8;
const TOGETHER = 4;
const lines = [];
const waiting = Array.from({ length: LINES }, (_, i) => i);
await Promise.all(Array.from({ length: TOGETHER }, async () => {
  while (waiting.length) {
    const i = waiting.shift();
    const { stdout } = await run(process.execPath, ["tests/sim_city.mjs", String(cases), String(i), "--json"], { cwd: new URL("..", import.meta.url) });
    lines[i] = JSON.parse(stdout);
  }
}));
await writeFile(new URL("../src/city/tests.json", import.meta.url), `${JSON.stringify({ cases, lines }, null, 1)}\n`);
lines.forEach((l) => console.log(`${l.name.padEnd(46)} only asking ${(l.asking * 100).toFixed(0)}%  loop ${(l.good * 100).toFixed(0)}%  wrong pipe ${(l.wrong * 100).toFixed(0)}%  nobody could tell ${(l.unseen * 100).toFixed(0)}%  mornings ${l.days.toFixed(1)}`));
