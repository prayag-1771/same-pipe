// Compares src/core/pipe.js with "warn everyone within 250 m" on invented towns.
// Same rules as guess_pipes.py: 150 buildings, one answer each, 10% of answers wrong.
// Usage: node tests/sim_pipe.mjs [setting 0-3] [runs]
import { messageFor, metresApart, seeded, traceDirt } from "../src/core/pipe.js";
const SETTINGS = [[3, 7, .6], [10, 7, .6], [10, 30, .6], [10, 30, .3]];
const [noise, days, know] = SETTINGS[Number(process.argv[2] ?? 0)];
const RUNS = Number(process.argv[3] ?? 150);
const rnd = seeded(5);
const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
function town(n = 150) {
  const b = [{ x: 500, y: 500, up: -1, T: 0 }];
  while (b.length < n) {
    const p = { x: rnd() * 1000, y: rnd() * 1000 };
    const o = b.map((q, i) => [metresApart(p, q), i]).sort((a, c) => a[0] - c[0]);
    if (o[0][0] <= 25) continue;
    const r = rnd(); const k = Math.min(o.length - 1, r < .7 ? 0 : r < .9 ? 1 : 2);
    b.push({ ...p, up: o[k][1], T: b[o[k][1]].T + o[k][0] / 30 * (.6 + rnd()) });
  }
  b.forEach((q, i) => { q.id = `b${i}`; q.minute = q.T + gauss() * noise / Math.sqrt(days); });
  return b;
}
const sums = {}; let cases = 0;
const put = (k, v) => { sums[k] = (sums[k] || 0) + v; };
while (cases < RUNS) {
  const b = town(); const n = b.length;
  const under = (root) => b.map((_, i) => { for (let j = i; j >= 0; j = b[j].up) if (j === root) return true; return false; });
  const leak = 1 + Math.floor(rnd() * (n - 1)); const bad = under(leak); const size = bad.filter(Boolean).length;
  if (size < 5 || size > 60) continue;
  const c = b.map((_, i) => i).filter((i) => bad[i] && rnd() < .3);
  let trio = null;
  for (const a of c) { const near = c.filter((j) => metresApart(b[a], b[j]) <= 250); if (near.length >= 3) { trio = near.slice(0, 3); break; } }
  if (!trio) continue;
  cases += 1;
  b.forEach((q, i) => { q.dirty = 0; q.clean = 0; if (rnd() < know) { const seen = rnd() < .1 ? !bad[i] : bad[i]; q[seen ? "dirty" : "clean"] = 1; } });
  for (const i of trio) { b[i].dirty = 1; b[i].clean = 0; }
  const ring = b.map((q) => trio.some((t) => metresApart(b[t], q) <= 250));
  const t = traceDirt(b); const msg = b.map((q) => messageFor(q, t));
  const strong = msg.map((m) => m === "strong"), any = msg.map((m) => m !== "none");
  const reach = (w) => 100 * w.filter((v, i) => v && bad[i]).length / size;
  const fine = (w) => 100 * w.filter((v, i) => v && !bad[i]).length / Math.max(1, w.filter(Boolean).length);
  put("circle reaches", reach(ring)); put("circle sent but fine", fine(ring));
  put("strong reaches", reach(strong)); put("strong sent but fine", fine(strong));
  put("any reaches", reach(any)); put("any sent but fine", fine(any));
  const best = t.entries.find((e) => e.kind === "pipe");
  put("leak within 100 m", 100 * (metresApart(b.find((q) => q.id === best.before), b[leak]) <= 100));
}
console.log(`clock ${noise} min, ${days} days, ${know * 100}% answer, ${cases} towns | ` + Object.entries(sums).map(([k, v]) => `${k} ${(v / cases).toFixed(0)}%`).join(", "));
