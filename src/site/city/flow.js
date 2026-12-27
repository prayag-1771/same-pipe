// How the water and the sewage run through the city in one state of the valves: where they come from, how far
// they have come, and which stretches carry dirty water. Numbers only, for the 3D model and for the drawing.
import { supply } from "../../core/backup.js";
import { METRES } from "./plan.js";

/**
 * `net` is ready(city), `state` the valves, `leaks` the pipes into which sewage gets. Returns
 * {pipes: Map(id -> null when no water moves in it, or {back, start, dirt: [where it enters, where it leaves]}),
 * come: Map(place -> how far its water has come), dirty: Set(places)}, distances in model units. `back` means the water runs
 * from the pipe's end b to its end a.
 */
export function flowIn(net, state, leaks = []) {
  const { fed } = supply(net, state);
  const leaking = new Set(leaks);
  const shut = new Set(state.shut);
  const open = new Set(state.open);
  const known = new Map(net.tanks.map((t) => [t.id, false]));
  const isDirty = (id) => {
    if (!known.has(id)) {
      const { pipe, from } = fed.get(id);
      known.set(id, leaking.has(pipe) || isDirty(from));
    }
    return known.get(id);
  };
  const come = new Map([...net.tanks.map((t) => [t.id, 0]), ...[...fed].map(([id, f]) => [id, f.metres / METRES])]);
  const pipes = new Map();
  for (const p of net.all.values()) {
    const [a, b] = [come.get(p.a) ?? Infinity, come.get(p.b) ?? Infinity];
    if (shut.has(p.id) || (net.isLink.has(p.id) && !open.has(p.id)) || Math.min(a, b) === Infinity) {
      pipes.set(p.id, null);
      continue;
    }
    const back = b < a;
    const enters = isDirty(back ? p.b : p.a);
    pipes.set(p.id, { back, start: Math.min(a, b), dirt: [enters ? 1 : 0, enters || leaking.has(p.id) ? 1 : 0] });
  }
  return { pipes, come, dirty: new Set([...fed.keys()].filter(isDirty)) };
}

/** The way of the sewage from a place to the treatment plant, as a line in model units. `plan` is layCity(city). */
export function sewerWay(plan, from) {
  const line = [];
  let here = from;
  for (let guard = 0; here && guard < 200; guard += 1) {
    const next = plan.sewers.find((s) => s.from === here);
    if (!next) {
      return line;
    }
    line.push(...next.points.slice(line.length ? 1 : 0));
    if (next.to) {
      here = next.to;
      continue;
    }
    // Then along the zone's main sewer, from the nearest point of it to its end.
    const main = plan.mains.find((m) => m.zone === next.zone);
    const last = next.points.at(-1);
    const near = main.points.reduce((best, p, i) => (Math.hypot(p.x - last.x, p.z - last.z) < Math.hypot(main.points[best].x - last.x, main.points[best].z - last.z) ? i : best), 0);
    line.push(...main.points.slice(near));
    here = null;
  }
  return line;
}
