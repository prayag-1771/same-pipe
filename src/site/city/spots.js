// Where the labels and lines of a step sit in the city: for the 3D model and for the flat drawing alike.
import { SEWER_Y, WATER_Y } from "./plan.js";

const known = new WeakMap();
/** Look-ups for one plan, made once. */
export function parts(plan) {
  if (!known.has(plan)) {
    const beside = new Map([...plan.node.keys()].map((id) => [id, []]));
    for (const s of plan.streets) {
      beside.get(s.a.id).push([s.b.id, s.long]);
      beside.get(s.b.id).push([s.a.id, s.long]);
    }
    known.set(plan, { beside, pipe: new Map(plan.pipes.map((p) => [p.id, p])), place: new Map(plan.places.map((p) => [p.id, p])), tank: new Map(plan.tanks.map((t) => [t.id, t])) });
  }
  return known.get(plan);
}

export const along = (a, b, t = 0.5) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });

/** The shortest way on foot between two places, as street corners. */
export function walk(plan, from, to) {
  const { beside } = parts(plan);
  const far = new Map([[from, 0]]);
  const back = new Map();
  const left = new Set([from]);
  while (left.size) {
    const here = [...left].reduce((a, b) => (far.get(b) < far.get(a) ? b : a));
    left.delete(here);
    if (here === to) {
      break;
    }
    for (const [next, long] of beside.get(here)) {
      if (far.get(here) + long < (far.get(next) ?? Infinity)) {
        far.set(next, far.get(here) + long);
        back.set(next, here);
        left.add(next);
      }
    }
  }
  const line = [to];
  while (back.has(line[0])) {
    line.unshift(back.get(line[0]));
  }
  return line.map((id) => plan.node.get(id));
}

/** Where a valve's wheel stands: over its own end of the pipe. */
export function valveSpot(plan, id, at) {
  const p = parts(plan).pipe.get(id);
  return p && p.points[p.b === at ? 2 : 1];
}

/**
 * The spot a label names. `on` is {place}, {tank}, {plant}, {valve, at}, {pipe, share, high}, {water: pipe} or {sewer: pipe} for one
 * of the two pipes in a street, {between: [place, place]}, or a spot itself.
 */
export function spotOn(plan, on) {
  const { pipe, place, tank } = parts(plan);
  if (on.pipe) {
    const p = pipe.get(on.pipe);
    return p && { ...along(p.from, p.to, on.share ?? 0.5), y: on.high ?? 0.5 };
  }
  if (on.water) {
    const { points } = pipe.get(on.water);
    return { ...along(points[1], points[2], on.share ?? 0.5), y: WATER_Y + 0.22 };
  }
  if (on.sewer) {
    const p = pipe.get(on.sewer);
    const s = plan.sewers.find(({ from, to }) => (from === p.a && to === p.b) || (from === p.b && to === p.a));
    return s && { ...along(s.points[1], s.points[2], on.share ?? 0.5), y: SEWER_Y + 0.42 };
  }
  if (on.between) {
    return { ...along(...on.between.map((id) => plan.node.get(id))), y: 0.5 };
  }
  if (on.valve) {
    const at = valveSpot(plan, on.valve, on.at);
    return at && { x: at.x, y: 0.5, z: at.z };
  }
  const spot = on.place ? place.get(on.place) : on.tank ? tank.get(on.tank) : on.plant ? plan.plant : on;
  return spot && { x: spot.x, y: on.y ?? 0.5, z: spot.z };
}

/** The line of a band: along `nodes`, on foot from one place to another, over a part of a pipe, or `points` as they are. */
export function lineOf(plan, band) {
  if (band.walk) {
    return walk(plan, ...band.walk);
  }
  if (band.pipe) {
    const p = parts(plan).pipe.get(band.pipe);
    return band.part.map((t) => along(p.from, p.to, t));
  }
  return band.points ?? band.nodes.map((id) => plan.node.get(id));
}
