// Turns the kit's own record of one chat into the short record the pages show.
// Usage: node scripts/record.mjs <trace.json> "<model, as people know it>" "<where, after "in": a browser on a laptop>"
// To get trace.json: chat on Gulmohar Residency's page, then save this from the browser's console:
//   JSON.stringify({ ...__nsweb.trace.export(), told: (await import("./app.js")).App.page.told })
// Nothing is added or reworded: times, requests and answers are copied from the kit's events.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [file, model, computer] = process.argv.slice(2);
const { events, told, generatedAt } = JSON.parse(await readFile(file, "utf8"));
const start = events.find((e) => e.kind === "run" && e.phase === "start");
const ends = new Map(events.filter((e) => e.phase === "end").map((e) => [e.id, e]));
const spans = new Map(events.filter((e) => e.phase === "start").map((e) => [e.id, e]));
const at = (event) => Math.round((event.t - start.t) / 10) / 100;
/** The agent an event belongs to: the nearest one above it. */
const agentOf = (event) => {
  let up = spans.get(event.parent);
  while (up && up.kind !== "agent") {
    up = spans.get(up.parent);
  }
  return up?.agent;
};
const site = (network) => String(network).replace(/_water$/, "");
const steps = [];
for (const e of events.filter((x) => x.t >= start.t)) {
  const end = ends.get(e.id);
  const agent = agentOf(e);
  if (e.kind === "model_call" && e.phase === "start") {
    steps.push({ kind: "model", agent, from: at(e), to: at(end) });
  } else if (e.kind === "tool" && e.phase === "start" && e.toolKind === "website") {
    steps.push({ kind: "code", agent, tool: e.tool.replace(/^website_/, ""), from: at(e), to: at(end) });
  } else if (e.kind === "tool" && e.phase === "start" && e.toolKind === "agent") {
    steps.push({ kind: "pass", agent, to: e.tool, from: at(e) });
  } else if (e.kind === "tool" && e.phase === "start" && e.toolKind === "remote network") {
    const [fetched, asked] = ["remote_fetch", "remote_call"].map((kind) => events.find((x) => x.kind === kind && x.phase === "start" && x.parent === e.id));
    const answer = events.find((x) => x.kind === "agent_result" && x.parent === asked.id);
    steps.push({ kind: "permission", agent, building: site(e.tool), from: at(e), to: at(fetched) });
    steps.push({ kind: "ask", agent, building: site(e.tool), from: at(asked), to: at(ends.get(asked.id)), request: e.args.request, answer: answer.text });
  } else if (e.kind === "sly_data_written") {
    steps.push({ kind: "handover", agent, building: site(e.keys[0].replace(/^near_/, "")), from: at(e) });
  }
}
const done = ends.get(start.id);
const answer = events.find((e) => e.kind === "agent_result" && e.parent === start.id);
if (done.status !== "ok" || !answer) {
  throw new Error("This chat did not finish, so it cannot be shown.");
}
const record = {
  recorded: generatedAt.slice(0, 10), model, computer, seconds: at(done), question: start.input,
  steps: steps.sort((a, b) => a.from - b.from), answer: answer.text,
  handed: Object.fromEntries(Object.entries(told).map(([id, { day, notes }]) => [id, { day, notes }])),
};
const out = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "src/site/run.json");
await writeFile(out, `${JSON.stringify(record, null, 1)}\n`);
console.log(`${steps.length} steps, ${record.seconds} s, ${steps.filter((s) => s.kind === "model").length} model calls -> src/site/run.json`);
