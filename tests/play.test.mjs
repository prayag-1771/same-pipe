// The pictures and words of the big city: each case shows what its name says, and nothing in a frame is missing.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { missingValves, ready, supply } from "../src/core/backup.js";
import { rescue } from "../src/core/rescue.js";
import { layCity } from "../src/site/city/plan.js";
import { CASES, calmView, framesOf, pipesPlan, plannedPipes, thingToBuild, wayLines } from "../src/site/city/play.js";
import { lineOf, spotOn, walk } from "../src/site/city/spots.js";

const read = (name) => JSON.parse(readFileSync(new URL(`../src/city/${name}.json`, import.meta.url), "utf8"));
const city = read("city");
const net = ready(city);
const plan = layCity(city, read("drawn"));
const play = ({ leaks, own, seed, rain = false }) => {
  const now = { rain, hours: true };
  const run = rescue(net, leaks, { seed, own, now });
  return { run, frames: framesOf(net, run, { now }) };
};
const cases = new Map(CASES.map((c) => [c.id, play(c)]));
const of = (id, kind) => cases.get(id).frames.filter((f) => f.kind === kind);

/** Every word, label and line of a frame has to be there, and has to lie somewhere in the city. */
function whole(frames, name) {
  for (const f of frames) {
    const views = [f.view, ...(f.early ? [{ ...f.view, ...f.early.view }] : [])];
    const words = [f.title, ...f.text, ...f.rows.flat(), ...f.table.flatMap((r) => r.slice(0, 2)), ...views.flatMap((v) => v.marks.map((m) => m.text)), ...Object.values(f.phone ?? {})];
    words.forEach((w) => assert.ok(typeof w === "string" && w.trim() && !/undefined|NaN|Infinity|null|\[object/.test(w), `${name}, ${f.id}: "${w}"`));
    assert.ok(f.text.length, `${name}, ${f.id} says nothing`);
    for (const view of views) {
      view.marks.forEach((m) => { const at = spotOn(plan, m.on); assert.ok(at && Number.isFinite(at.x) && Number.isFinite(at.z), `${name}, ${f.id}: ${m.key} has no spot`); });
      view.bands.forEach((b) => { const line = lineOf(plan, b); assert.ok(line.length > 1 && line.every((p) => Number.isFinite(p.x)), `${name}, ${f.id}: ${b.key} has no line`); });
      assert.equal(new Set(view.marks.map((m) => m.key)).size, view.marks.length, `${name}, ${f.id}: two labels with one name`);
      assert.ok(view.flow.pipes.size === net.all.size && view.homes.size === net.places.length);
    }
    f.asks.forEach((pair) => pair.forEach((id) => assert.ok(net.at.has(id))));
  }
}

test("Every example is told in full, ends well, and says nothing broken", () => {
  for (const [id, { run, frames }] of cases) {
    whole(frames, id);
    assert.ok(run.closed, id);
    assert.ok(frames.length <= 24, `${id} takes ${frames.length} pictures`);
    assert.ok(["closed", "nothing"].includes(frames.at(-1).kind), id);
  }
});

test("One building reports, its website asks all the others, and those without an answer ask their secretary", () => {
  for (const [id, { run, frames }] of cases) {
    const [first] = run.steps;
    const [report, question] = [of(id, "report")[0], of(id, "question")[0]];
    assert.equal(frames.indexOf(question), frames.indexOf(report) + 1);
    const dirty = (homes) => [...homes].filter(([, l]) => l.state === "dirty").map(([place]) => place);
    assert.deepEqual(dirty(report.early.view.homes), [first.by], "before the answers only the building that reports is known");
    assert.deepEqual(new Set(report.asks.map(([to]) => to)).size, net.places.length - 1);
    assert.ok(report.asks.every(([, from]) => from === first.by));
    first.without.forEach((place) => assert.equal(report.view.homes.get(place).state, "wait", "no answer yet"));
    assert.deepEqual(question.early.view.marks.filter((m) => m.kind === "asked").map((m) => m.on.place), first.without);
    const pressed = first.without.filter((place) => question.view.homes.get(place).state !== "wait");
    assert.ok(pressed.length > first.without.length * 0.7);
    assert.match(question.text[0], new RegExp(pressed.length === first.without.length ? "All of them press" : `${pressed.length} of ${first.without.length} press`));
    assert.equal(question.phone.asker, net.at.get(first.by).name);
  }
});

test("The valves close by themselves, and the backup supply waits for one click", () => {
  for (const [id, { frames }] of cases) {
    for (const f of of(id, "ways")) {
      const next = frames[frames.indexOf(f) + 1];
      const works = f.table.some((r) => r[2]);
      assert.equal(f.click, works, `${id}, ${f.id}`);
      assert.equal(next.kind === "start", works);
      if (works) {
        const dry = [...f.view.homes].filter(([, l]) => l.state === "dry").map(([place]) => place);
        assert.ok(dry.length && dry.some((place) => next.view.homes.get(place).state !== "dry"), "the homes behind the valves wait for the click");
        assert.ok(next.view.open.length > f.view.open.length && next.fresh);
      }
    }
  }
  assert.ok(of("rain", "start").length === 2 && !of("none", "start").length);
});

test("Heavy rain: a second leak shows only after the first pipe is closed, and pipes are refused for all three reasons", () => {
  const { run, frames } = cases.get("rain");
  assert.deepEqual(run.wrong, []);
  const [first, second] = of("rain", "found");
  assert.ok(first.day < second.day);
  assert.match(second.title, /second leak/);
  const why = of("rain", "ways").flatMap((f) => f.table.map((r) => r[1])).join(" ");
  ["Too weak", "Too thin", "Too strong for an old pipe", "Works"].forEach((word) => assert.match(why, new RegExp(word)));
  assert.deepEqual(frames.slice(0, 4).map((f) => f.kind), ["side", "soil", "empty", "carry"]);
  assert.ok(frames[2].view.off && frames[1].view.rain === 1);
});

test("No backup pipe: every one is refused, and neighbours with clean water share it", () => {
  const [ways] = of("none", "ways");
  assert.equal(ways.title, "No backup pipe works here");
  assert.ok(ways.table.length >= 3 && ways.table.every((r) => !r[2]));
  assert.equal(of("none", "share").length, 1);
  assert.ok(of("none", "share")[0].view.bands.length);
});

test("A wrong valve: the next morning shows it, it opens again, and the right pipe is found", () => {
  const { run } = cases.get("wrong");
  assert.equal(run.wrong.length, 1);
  const [reopen] = of("wrong", "reopen");
  assert.equal(reopen.view.red.length, 0);
  assert.match(cases.get("wrong").frames.find((f) => f.reads === "reopen").text[0], /it was the wrong pipe/);
  assert.equal(of("wrong", "close").at(-1).pipe, run.leaks[0]);
});

test("One building's own tank: no valve moves at all", () => {
  const { frames } = cases.get("tank");
  assert.deepEqual(of("tank", "close"), []);
  assert.match(of("tank", "tank")[0].title, /Green Park/);
  assert.ok(frames.every((f) => !f.view.red.length));
});

test("The examples end with a city where no building says dirty", () => {
  for (const [id, { frames }] of cases) {
    assert.ok([...frames.at(-1).view.homes.values()].every((l) => l.state !== "dirty"), id);
  }
});

test("Whichever pipe a visitor breaks, every picture is complete, and the words fit what the buildings say", () => {
  let some = 0;
  for (const p of net.pipes) {
    const { frames } = play({ leaks: [p.id], seed: 3 });
    whole(frames, p.id);
    const last = frames.at(-1);
    const dirty = [...last.view.homes.values()].filter((l) => l.state === "dirty").length;
    some += dirty ? 1 : 0;
    assert.equal(/^Everyone says clean/.test(last.title), last.kind === "closed" && !dirty, p.id);
    assert.equal(/elsewhere say/.test(last.text.join(" ")), dirty > 0, p.id);
  }
  assert.ok(some > 0, "no run where somebody still says dirty, so this test shows nothing");
});

test("With dry taps behind the valves, only the tests inside the pipe show whether it is the right one", () => {
  const read = cases.get("none").frames.find((f) => f.reads === "repair").text[0];
  assert.match(read, /no tap water, so the tests inside the pipe show/);
  const others = net.pipes.slice(0, 30).flatMap((p) => play({ leaks: [p.id], seed: 3 }).frames.filter((f) => f.reads === "repair").map((f) => f.text[0]));
  assert.ok(others.some((t) => /clean again\. So the right pipe was closed\.$/.test(t)), others.join(" | "));
});

test("Red wheels are the valves that are closed, and all are open again at the end", () => {
  for (const [id, { frames }] of cases) {
    for (const f of frames) {
      const shut = new Set(f.view.red.map((v) => v.pipe));
      [...shut].forEach((pipe) => assert.equal(f.view.flow.pipes.get(pipe), null, `${id}, ${f.id}: water runs through a closed pipe`));
    }
    assert.equal(frames.at(-1).view.red.length, 0);
    assert.deepEqual(frames.at(-1).view.open, []);
  }
});

test("The way round is drawn from a tank over the backup pipe to the farthest building", () => {
  const step = cases.get("rain").run.steps.find((s) => s.kind === "ways");
  const [line] = wayLines(step.best, step.places);
  assert.ok(net.isTank.has(line[0]) && step.places.includes(line.at(-1)));
  const [link] = step.best.open.map((id) => net.all.get(id));
  assert.ok(line.some((id, i) => i && [link.a, link.b].includes(id) && [link.a, link.b].includes(line[i - 1])));
});

test("People who share water walk along the streets, the shortest way", () => {
  const line = walk(plan, "shanti", "gulmohar");
  assert.ok(line.length > 2);
  const pairs = new Set(plan.streets.flatMap((s) => [`${s.a.id} ${s.b.id}`, `${s.b.id} ${s.a.id}`]));
  line.slice(1).forEach((p, i) => assert.ok(pairs.has(`${line[i].id} ${p.id}`)));
});

test("The calm city and the proposed pipes can be drawn too", () => {
  const calm = calmView(net);
  assert.equal(calm.flow.dirty.size, 0);
  assert.equal(calm.homes.size, supply(net, {}).fed.size);
  const { list } = pipesPlan(net, city.better);
  const { bands, marks } = plannedPipes(list);
  assert.equal(bands.length, city.better.length);
  assert.equal(marks.length, city.better.length + missingValves(net).length);
  assert.equal(new Set(marks.map((m) => m.key)).size, marks.length);
  list.forEach((x) => assert.doesNotMatch(Object.values(thingToBuild(net, x)).join(" "), /undefined|NaN/));
  bands.forEach((b) => assert.equal(lineOf(plan, b).length, 2));
  marks.forEach((m) => assert.ok(spotOn(plan, m.on)));
});
