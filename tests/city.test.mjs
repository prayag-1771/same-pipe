// The big invented city: its pipes and sewers, the pressure in them, the way round a closed pipe, and
// the loop that finds leaks by closing pipes and asking again.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { costOf, cutOff, faults, gapsIn, missingValves, newPipeFor, pieceOf, pressures, ready, supply, waysFor, withLinks, withValves } from "../src/core/backup.js";
import { causesOf, risk } from "../src/core/causes.js";
import { SURE, heard, suspects, worstPiece } from "../src/core/isolate.js";
import { LEAST_PRESSURE, THIS_YEAR, flowsIn, resistance } from "../src/core/pressure.js";
import { rescue } from "../src/core/rescue.js";
import { GIVES, JUST_ENOUGH, halve, shareWater } from "../src/core/share.js";
import { layCity } from "../src/site/city/plan.js";
import { pipesPlan } from "../src/site/city/play.js";
import { hiddenFrom, openSide } from "../src/site/city/spots.js";
import { BUILDINGS, FEEDS } from "../src/town/town.mjs";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const city = read("../src/city/city.json");
const net = ready(city);
const streets = city.streets.map(([a, b]) => ({ a, b, metres: Math.round(Math.hypot(net.at.get(a).x - net.at.get(b).x, net.at.get(a).y - net.at.get(b).y)) }));
/** Every pipe closed once, with the way round that was found. */
const cuts = city.pipes.map((p) => ({ id: p.id, ...cutOff(net, p.id) }));

// ---- the city -------------------------------------------------------------------------------

test("every place gets water from the tank of its own area", () => {
  const { fed, dry } = supply(net, {});
  assert.deepEqual(dry, []);
  for (const p of city.places) {
    assert.equal(fed.get(p.id).tank, p.tank, p.name);
  }
});

test("the eight buildings with real websites hang together as in their own town", () => {
  const { fed } = supply(net, {});
  for (const b of BUILDINGS) {
    assert.equal(fed.get(b.id).from, FEEDS[b.id] === "main" ? "tankroad" : FEEDS[b.id], b.name);
    assert.equal(net.at.get(b.id).homes, b.homes);
  }
});

test("every sewer runs downhill, and from every place to the treatment plant", () => {
  for (const s of [...city.sewers, ...city.mains]) {
    assert.ok(s.falls[0] > s.falls[1], `${s.from ?? s.zone} does not fall`);
  }
  const next = new Map(city.sewers.filter((s) => !s.short).map((s) => [s.from, s.to]));
  for (const p of city.places) {
    let at = p.id;
    for (let i = 0; i < 100 && at !== null; i += 1) {
      assert.ok(next.has(at), `${at} has no sewer`);
      at = next.get(at);
    }
    assert.equal(at, null, `${p.name} never reaches a main sewer`);
  }
  assert.equal(city.mains.length, 3);
  const { plant } = city;
  for (const m of city.mains) {
    const [x, y] = m.line.at(-1);
    assert.ok(Math.abs(x - plant.x) <= plant.wide / 2 + 1 && Math.abs(y - plant.y) <= plant.deep / 2 + 1, `${m.zone} does not reach the plant`);
  }
});

test("every street with a water pipe has a sewer beside it", () => {
  const beside = new Set(city.sewers.filter((s) => s.to).flatMap((s) => [`${s.from} ${s.to}`, `${s.to} ${s.from}`]));
  const without = [...city.pipes, ...city.links].filter((p) => !beside.has(`${p.a} ${p.b}`)).map((p) => p.id);
  assert.deepEqual(without, []);
  assert.equal(beside.size, city.sewers.filter((s) => s.to).length * 2, "two sewers in one street");
});

// ---- pressure ----------------------------------------------------------------------------------

test("the pressures are the ones EPANET works out, loops and joined tanks included", () => {
  for (const [name, { state, pressure }] of Object.entries(read("epanet.json"))) {
    const { at } = pressures(net, state);
    for (const [id, metres] of Object.entries(pressure)) {
      assert.ok(Math.abs(at.get(id) - metres) < 0.01, `${name}, ${id}: ${at.get(id)} here, ${metres} in EPANET`);
    }
  }
});

test("on a normal day nothing is wrong anywhere", () => {
  assert.deepEqual(faults(net, pressures(net, {})), []);
});

test("a pipe loses more pressure when it is longer, narrower or older", () => {
  const pipe = { metres: 100, mm: 150, year: 2010 };
  for (const worse of [{ metres: 200 }, { mm: 100 }, { year: 1980 }]) {
    assert.ok(resistance({ ...pipe, ...worse }) > resistance(pipe));
  }
  const { head } = flowsIn([{ id: "t", level: 20 }], [{ id: "a", draws: 0.005 }], [{ id: "p", a: "t", b: "a", ...pipe }]);
  assert.ok(Math.abs(20 - head.get("a") - resistance(pipe) * 0.005 ** 1.852) < 1e-9);
});

// ---- closing a pipe and going round it ------------------------------------------------------------

test("closing a pipe shuts the nearest valve before and after it", () => {
  for (const p of city.pipes.filter((x) => x.valves.every(Boolean))) {
    const piece = pieceOf(net, p.id);
    assert.deepEqual(piece.shut, [p.id]);
    assert.deepEqual(piece.places, []);
    assert.deepEqual(piece.valves.map((v) => v.at).sort(), [p.a, p.b].sort());
  }
});

test("where a valve is missing, the next ones are shut and the place between goes dry", () => {
  const p = city.pipes.find((x) => !x.valves[1]);
  const piece = pieceOf(net, p.id);
  assert.ok(piece.places.includes(p.b));
  assert.ok(piece.valves.length >= 2 && piece.valves.every((v) => net.all.get(v.pipe).valves[net.all.get(v.pipe).a === v.at ? 0 : 1] || net.isTank.has(v.at)));
  assert.ok(supply(net, { shut: piece.shut }).dry.includes(p.b));
});

test("every way round that is taken passes all the checks, and no water passes the closed pipe", () => {
  let taken = 0;
  for (const cut of cuts) {
    const now = pressures(net, cut.state);
    assert.ok(cut.piece.pipes.every((id) => !now.pipes.has(id)), cut.id);
    for (const { best, places, tried } of cut.groups) {
      if (best) {
        taken += 1;
        assert.ok(best.lowest.metres >= LEAST_PRESSURE);
        assert.ok(best.highest.metres <= best.highest.takes + 0.05);
        assert.ok(best.left >= 0);
        assert.ok(places.every((id) => now.fed.has(id)));
        const shorter = tried.filter((w) => w.ok && w.metres < best.metres);
        assert.deepEqual(shorter, [], `${cut.id}: a shorter way would have done`);
      } else {
        assert.ok(tried.every((w) => w.problems.length > 0));
      }
    }
  }
  assert.ok(taken > 40);
});

test("each kind of refusal happens in the city: too weak, too strong for an old pipe, too fast, too little in the tank", () => {
  const why = new Set(cuts.flatMap((c) => c.groups.flatMap((g) => g.tried.flatMap((w) => w.problems.map((p) => p.what)))));
  for (const what of ["weak", "strong", "fast", "tank"]) {
    assert.ok(why.has(what), what);
  }
  const strong = cuts.flatMap((c) => c.groups.flatMap((g) => g.tried.flatMap((w) => w.problems))).filter((p) => p.what === "strong");
  assert.ok(strong.every((p) => THIS_YEAR - net.all.get(p.pipe).year >= 30 && p.metres > p.takes));
});

test("the way round between Green Park and Gulmohar serves the street after the school", () => {
  const cut = cuts.find((c) => c.id === "vidyalaya>gulmohar");
  assert.deepEqual(cut.groups[0].best.open, ["greenpark+gulmohar"]);
  assert.deepEqual(cut.dry, []);
});

test("Sai Krupa and Ashirwad have no other way today, and one short pipe would give them one", () => {
  const cut = cuts.find((c) => c.id === "lakeview>saikrupa");
  assert.equal(cut.groups[0].best, null);
  const { pipe, way } = newPipeFor(net, cut.state, cut.groups[0].places, streets);
  assert.ok(way.ok && pipe.metres < 120);
  const cheaper = streets.flatMap((s) => [100, 150, 200].map((mm) => ({ ...s, mm }))).filter((s) => costOf(s) < costOf(pipe) && !net.all.has(`${s.a}+${s.b}`));
  for (const s of cheaper) {
    const link = { id: "x", a: s.a, b: s.b, metres: s.metres, mm: s.mm, year: THIS_YEAR, valves: [true, true] };
    const { best } = waysFor(withLinks(net, [link]), { ...cut.state }, cut.groups[0].places);
    assert.ok(!best || best.later, `${s.a} to ${s.b} is cheaper and would do`);
  }
});

test("with the recommended new pipes any one pipe can be closed and everyone still gets water", () => {
  const all = withValves(net);
  const better = withLinks(all, city.better.map((p) => ({ ...p, year: THIS_YEAR, valves: [true, true] })));
  assert.ok(gapsIn(net).length > 10);
  assert.deepEqual(gapsIn(better).map((g) => g.pipe), []);
  city.pipes.forEach((p) => assert.deepEqual(cutOff(better, p.id).dry, [], p.id));
  assert.deepEqual(city.better.flatMap((p) => p.frees).sort(), gapsIn(all).map((g) => g.pipe).sort(), "every gap is closed by one of them");
});

test("the plan of new pipes and valves counts exactly the pipes that can be closed after each step", () => {
  const { list, of } = pipesPlan(net, city.better);
  const missing = missingValves(net).length;
  assert.equal(list.filter((x) => x.kind === "valve").length + list.flatMap((x) => x.with ?? []).length, missing, "every missing valve is on the list once");
  for (const built of [0, 1, 5, 13, list.length]) {
    const done = list.slice(0, built);
    const valves = new Set(done.flatMap((x) => (x.kind === "valve" ? [x] : x.with)).map((x) => `${x.pipe} ${x.at}`));
    const pipes = city.pipes.map((p) => ({ ...p, valves: [p.a, p.b].map((at, i) => p.valves[i] || valves.has(`${p.id} ${at}`)) }));
    const then = ready({ ...city, pipes, links: [...city.links, ...done.filter((x) => x.kind === "pipe").map((p) => ({ ...p, year: THIS_YEAR, valves: [true, true] }))] });
    assert.equal(pipesPlan(net, city.better, { built }).can, city.pipes.filter((p) => !cutOff(then, p.id).dry.length).length, `after ${built} steps`);
  }
  assert.equal(pipesPlan(net, city.better, { built: list.length }).can, of);
});

// ---- finding leaks by closing and asking again -------------------------------------------------------

const everyone = (dirty, { homes = 4 } = {}) => Object.fromEntries(city.places.map((p) => [p.id, dirty.has(p.id) ? { dirty: homes, clean: 0 } : { dirty: 0, clean: homes }]));
const behind = (state, id) => {
  const { fed } = supply(net, state);
  return new Set(city.places.filter((p) => {
    for (let at = fed.get(p.id); at; at = fed.get(at.from)) {
      if (at.pipe === id) {
        return true;
      }
    }
    return false;
  }).map((p) => p.id));
};
const LEAK = "vidyalaya>gulmohar";

test("everyone clean after the change: the right pipe is closed", () => {
  const cut = cutOff(net, LEAK);
  const rounds = [{ state: {}, said: everyone(behind({}, LEAK)) }, { state: cut.state, said: everyone(new Set()) }];
  const first = worstPiece(net, {}, suspects(net, rounds.slice(0, 1)));
  assert.equal(first.pipe, LEAK);
  assert.ok(first.sure > 0.98);
  const after = suspects(net, rounds, { found: [LEAK] });
  assert.ok(after.none > 0.95);
});

test("some still dirty further on: a second leak, just before the first dirty building", () => {
  const second = "lakeview>saikrupa";
  const cut = cutOff(net, LEAK);
  const said = everyone(behind(cut.state, second));
  const rounds = [{ state: {}, said: everyone(behind({}, LEAK)) }, { state: cut.state, said }];
  const worst = worstPiece(net, cut.state, suspects(net, rounds, { found: [LEAK] }));
  assert.equal(worst.pipe, second);
  assert.ok(worst.sure < SURE, "the tanks of both buildings could be dirty as well, so no valve moves yet");
  said.saikrupa.tap = "dirty";
  assert.ok(worstPiece(net, cut.state, suspects(net, rounds, { found: [LEAK] })).sure > SURE, "one look at the street tap decides");
});

test("everyone still dirty: the wrong pipe was closed", () => {
  const wrong = "gulmohar>lakeview";
  const cut = cutOff(net, wrong);
  const first = { state: {}, said: everyone(behind({}, LEAK)) };
  const still = new Set([...behind(cut.state, LEAK)]);
  const view = suspects(net, [first, { state: cut.state, said: everyone(still) }], {});
  assert.ok((view.pipes.get(wrong) ?? 0) < 0.05);
  assert.ok(view.pipes.get(LEAK) > 0.9);
});

test("only one building still dirty although clean water comes: its own tank", () => {
  const cut = cutOff(net, LEAK);
  const only = new Set(["lakeview"]);
  const rounds = [{ state: {}, said: everyone(behind({}, LEAK)) }, { state: cut.state, said: { ...everyone(only), lakeview: { dirty: 4, clean: 0, tap: "clean" } } }];
  const view = suspects(net, rounds, { found: [LEAK] });
  assert.ok(view.tank.get("lakeview") > 0.5, "it could still be old water");
  assert.ok(view.dirty.get("lakeview") < 0.1);
  rounds.push(rounds[1]);
  assert.ok(suspects(net, rounds, { found: [LEAK] }).tank.get("lakeview") > 0.9, "a second morning settles it");
});

test("one person, or one building without a look at its street tap, never closes a pipe", () => {
  const leaf = "saikrupa>ashirwad";
  const piece = pieceOf(net, leaf);
  const said = (s) => [{ state: {}, said: { ...everyone(new Set()), ashirwad: s } }];
  assert.equal(heard(net, {}, piece, said({ dirty: 1, clean: 0 })), false);
  assert.equal(heard(net, {}, piece, said({ dirty: 6, clean: 0 })), false);
  assert.equal(heard(net, {}, piece, said({ dirty: 4, clean: 0, tap: "dirty" })), true);
});

test("the loop never looks at what really leaks: the same answers give the same steps", () => {
  const a = rescue(net, [LEAK], { seed: 5 });
  const b = rescue(net, [LEAK], { seed: 5 });
  assert.deepEqual(a.steps.map((s) => s.kind), b.steps.map((s) => s.kind));
  assert.ok(a.good);
  assert.deepEqual(a.fixed, [LEAK]);
  assert.equal(a.steps.at(-1).kind, "closed");
});

test("two leaks, one hidden behind the other, are both found and repaired", () => {
  const runs = [1, 2, 3, 4, 5, 6].map((seed) => rescue(net, [LEAK, "lakeview>saikrupa"], { seed }));
  assert.ok(runs.filter((r) => r.good).length >= 5);
  const run = runs.find((r) => r.good);
  assert.ok(run.steps.some((s) => s.kind === "close" && s.second));
  assert.ok(run.steps.some((s) => s.kind === "share"), "46 homes have no other way and get shared water");
});

// ---- the small helpers ------------------------------------------------------------------------------------

test("each test halves the stretch, and the leak stays inside it", () => {
  for (const leak of [3, 40, 77, 125]) {
    const { tests, from, to } = halve(126, (at) => at > leak);
    assert.equal(tests.length, 3);
    assert.ok(to - from <= 16 && from <= leak && leak <= to);
  }
});

test("the nearest clean building shares first, nobody gives too much, and a tanker brings the rest", () => {
  const dry = [{ id: "d", homes: 60, x: 0, y: 0 }];
  const clean = [{ id: "near", homes: 20, x: 80, y: 0 }, { id: "next", homes: 10, x: 200, y: 0 }, { id: "far", homes: 90, x: 900, y: 0 }];
  const { gives, tanker } = shareWater(dry, clean);
  assert.deepEqual(gives.map((g) => g.from), ["near", "next"]);
  for (const g of gives) {
    const from = clean.find((c) => c.id === g.from);
    assert.ok(g.homes * JUST_ENOUGH <= from.homes * 540 * GIVES);
  }
  assert.equal(gives.reduce((n, g) => n + g.homes, 0) + tanker.homes, 60);
  assert.equal(tanker.litres, tanker.homes * JUST_ENOUGH);
});

test("an old pipe close to the sewer in low ground is the likeliest to leak in the monsoon, and a full pipe hardly ever", () => {
  const good = { metres: 100, year: 2018, gap: 3, low: false };
  const bad = { metres: 100, year: 1979, gap: 0.4, low: true };
  assert.ok(risk(bad) > 5 * risk(good));
  assert.ok(risk(bad, { rain: true }) > 2 * risk(bad));
  assert.ok(risk(bad, { rain: true, hours: false }) < 0.05 * risk(bad, { rain: true }));
  assert.deepEqual(causesOf(bad, { rain: true }), ["rain", "close", "old", "hours"]);
});

test("every street can be shown close up without a building in front of its two pipes", () => {
  const read = (name) => JSON.parse(readFileSync(new URL(`../src/city/${name}.json`, import.meta.url), "utf8"));
  const plan = layCity(read("city"), read("drawn"));
  for (const { id } of plan.pipes) {
    const side = openSide(plan, id);
    assert.ok(hiddenFrom(plan, id)(side) < 0.1, `${id} is hidden behind a building`);
    assert.ok(Math.abs(side.yaw) <= 75 && side.pitch >= 44 && side.pitch <= 64);
  }
});
