// Where the labels and lines of a step sit in the city: for the 3D model and for the flat drawing alike.
import { SEWER_Y, WATER_Y } from "./plan.js";

/** Small houses and trees this near to a leak shown close up make room for it. */
export const ASIDE = 6.4;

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

const turned = (degrees) => (degrees / 180) * Math.PI;

/** A function that says how much of a street's two pipes stands behind buildings, seen from one side: 0 is a free view, 1 nothing to see. The crack in the middle counts most. */
export function hiddenFrom(plan, id, topOf = () => 6) {
  const p = parts(plan).pipe.get(id);
  const middle = along(p.from, p.to);
  const away = (h) => Math.hypot(h.x - middle.x, h.z - middle.z);
  const near = (h) => away(h) < 18;
  const boxes = [
    ...plan.places.filter(near).map((h) => ({ x: h.x, z: h.z, w: h.w, d: h.d, turn: 0, top: topOf(h.id) + 0.5 })),
    ...plan.houses.filter((h) => near(h) && away(h) >= ASIDE).map((h) => ({ x: h.x, z: h.z, w: h.w, d: h.d, turn: h.turn, top: h.h + 0.4 })),
    ...plan.tanks.filter(near).map((h) => ({ x: h.x, z: h.z, w: 3, d: 3, turn: 0, top: 7 })),
  ].map((h) => ({ ...h, c: Math.cos(h.turn), s: Math.sin(h.turn) }));
  const highest = Math.max(0, ...boxes.map((h) => h.top));
  const seen = [[0.5, 3], [0.38, 1], [0.62, 1], [0.25, 0.5], [0.75, 0.5]].flatMap(([share, weight]) => ["water", "sewer"].map((kind) => [spotOn(plan, { [kind]: id, share }), weight])).filter(([spot]) => spot);
  const all = seen.reduce((sum, [, weight]) => sum + weight, 0);
  return ({ yaw, pitch }) => {
    const [sideways, up, ahead] = [Math.sin(turned(yaw)) * Math.cos(turned(pitch)), Math.sin(turned(pitch)), Math.cos(turned(yaw)) * Math.cos(turned(pitch))];
    const free = (from) => {
      for (let far = 0.4; from.y + up * far < highest; far += 0.4) {
        const [x, y, z] = [from.x + sideways * far, from.y + up * far, from.z + ahead * far];
        if (boxes.some((h) => y < h.top && Math.abs((x - h.x) * h.c - (z - h.z) * h.s) < h.w / 2 && Math.abs((x - h.x) * h.s + (z - h.z) * h.c) < h.d / 2)) {
          return false;
        }
      }
      return true;
    };
    return seen.reduce((sum, [spot, weight]) => sum + (free(spot) ? 0 : weight), 0) / all;
  };
}

/** From which side a street is shown close up: across the street where that view is free, otherwise the nearest side where no building stands in front of the pipes. */
export function openSide(plan, id, topOf) {
  const p = parts(plan).pipe.get(id);
  const [line, middle] = [along(p.points[1], p.points[2]), along(p.from, p.to)];
  const across = Math.max(-62, Math.min(62, (Math.atan2(middle.x - line.x, middle.z - line.z) / Math.PI) * 180));
  const hidden = hiddenFrom(plan, id, topOf);
  const sides = [44, 54, 64].flatMap((pitch) => Array.from({ length: 61 }, (_, i) => ({ yaw: across + (i - 30) * 5, pitch, far: Math.abs(i - 30) * 0.6 + (pitch - 44) * 0.6 })));
  let best = { cost: Infinity };
  for (const side of sides.filter((s) => Math.abs(s.yaw) <= 75).sort((one, other) => one.far - other.far)) {
    if (side.far >= best.cost) {
      break; // Nothing further round can be better.
    }
    const cost = hidden(side) * 100 + side.far;
    best = cost < best.cost ? { ...side, cost } : best;
  }
  return { yaw: best.yaw, pitch: best.pitch };
}
