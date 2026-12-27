// Lays the town out as a model: where each building stands, and how the pipes run along the
// streets between them. Plain numbers in and out, so the tests can check it without a screen.
import { seeded } from "../../core/pipe.js";

/** Metres in one model unit. */
export const METRES = 15;
/** Half the width of the trench dug along a pipe. */
export const TRENCH = 0.95;
/** Metres between the town's tank and the first building it feeds. */
export const TANK_METRES = 95;
const PANE = { wide: 0.72, tall: 0.86 };
const DEEP = 3.3;
/** The height of a building's painted base, under its first row of windows. */
export const BASE = 0.55;
const TO_STREET = 2.0;
const CORNER = 1.5;
const STEP = 0.3;
/** The least room between a trench and a wall. */
const ROOM = 1.2;

const hash = (text) => [...text].reduce((h, c) => Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0, 2166136261);

/** Rows and columns of windows: one window for each home, in a shape that suits the building. */
export function facade({ id, homes, kind }) {
  if (kind === "school") {
    return { across: Math.max(3, Math.min(8, homes)), floors: Math.ceil(homes / 8) };
  }
  const wanted = [0.62, 1, 1.7][hash(id) % 3];
  let best = null;
  for (let across = 3; across <= 8; across += 1) {
    const floors = Math.ceil(homes / across);
    if (floors < 2 || floors > 9) {
      continue;
    }
    const cost = (across * floors - homes) * 0.6 + Math.abs(Math.log(across / floors / wanted));
    if (!best || cost < best.cost) {
      best = { across, floors, cost };
    }
  }
  return best ? { across: best.across, floors: best.floors } : { across: 8, floors: Math.max(1, Math.ceil(homes / 8)) };
}

/** Bends of 45 degrees or a square corner, whichever way round, and side streets past a building. */
function ways(a, b, houses) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const slant = Math.min(Math.abs(dx), Math.abs(dz));
  const sx = Math.sign(dx);
  const sz = Math.sign(dz);
  const wide = Math.abs(dx) >= Math.abs(dz);
  const rest = wide ? { x: sx * (Math.abs(dx) - slant), z: 0 } : { x: 0, z: sz * (Math.abs(dz) - slant) };
  const cut = { x: sx * slant, z: sz * slant };
  const add = (p, q, k = 1) => ({ x: p.x + q.x * k, z: p.z + q.z * k });
  const past = houses.flatMap((h) => [-1, 1].map((side) => h.x + side * (h.w / 2 + ROOM + 0.5)));
  return [
    [a, add(a, cut), b],
    [a, add(a, rest), b],
    [a, add(a, rest, 0.5), add(add(a, rest, 0.5), cut), b],
    [a, { x: a.x, z: b.z }, b],
    [a, { x: b.x, z: a.z }, b],
    ...past.map((x) => [a, { x, z: a.z }, { x, z: b.z }, b]),
  ];
}

const apart = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);

/** Points about every STEP along the corners, with each corner rounded. */
function smooth(corners) {
  const tidy = corners.filter((p, i) => i === 0 || apart(p, corners[i - 1]) > 0.05);
  const points = [];
  const line = (p, q) => {
    const n = Math.max(1, Math.round(apart(p, q) / STEP));
    for (let i = 0; i < n; i += 1) {
      points.push({ x: p.x + ((q.x - p.x) * i) / n, z: p.z + ((q.z - p.z) * i) / n });
    }
  };
  let from = tidy[0];
  for (let i = 1; i < tidy.length - 1; i += 1) {
    const [p, c, q] = [tidy[i - 1], tidy[i], tidy[i + 1]];
    const r = Math.min(CORNER, apart(p, c) / 2, apart(c, q) / 2);
    const start = { x: c.x + ((p.x - c.x) * r) / apart(p, c), z: c.z + ((p.z - c.z) * r) / apart(p, c) };
    const end = { x: c.x + ((q.x - c.x) * r) / apart(c, q), z: c.z + ((q.z - c.z) * r) / apart(c, q) };
    line(from, start);
    for (let k = 0; k < 6; k += 1) {
      const t = k / 6;
      points.push({
        x: (1 - t) ** 2 * start.x + 2 * t * (1 - t) * c.x + t ** 2 * end.x,
        z: (1 - t) ** 2 * start.z + 2 * t * (1 - t) * c.z + t ** 2 * end.z,
      });
    }
    from = end;
  }
  line(from, tidy.at(-1));
  points.push(tidy.at(-1));
  return points;
}

/** How much of a path runs under a building. */
function under(points, houses, room) {
  return points.filter((p) => houses.some((h) => Math.abs(p.x - h.x) < h.w / 2 + room && Math.abs(p.z - h.z) < h.d / 2 + room)).length;
}

export function route(a, b, houses) {
  const choices = ways(a, b, houses).map((corners) => {
    const points = smooth(corners);
    return { points, cost: under(points, houses, ROOM) * 20 + points.length * STEP + (corners.length - 2) * 0.4 };
  });
  return choices.reduce((best, c) => (c.cost < best.cost ? c : best)).points;
}

export function measure(points) {
  const along = [0];
  for (let i = 1; i < points.length; i += 1) {
    along.push(along[i - 1] + apart(points[i - 1], points[i]));
  }
  return along;
}

export function halfway(points) {
  const along = measure(points);
  const half = along.at(-1) / 2;
  const i = Math.max(1, along.findIndex((d) => d >= half));
  return { ...points[i], heading: Math.atan2(points[i].z - points[i - 1].z, points[i].x - points[i - 1].x) };
}

/** The block of ground worth showing: a tight outline around the buildings and their streets. */
function outline(houses, tank) {
  const spots = [...houses.map((h) => ({ x: h.x, half: h.w / 2 + 2.6, back: h.z - h.d / 2 - 2.2, front: h.joint.z + 3 })), { x: tank.x, half: 3.4, back: tank.z - 3.2, front: tank.joint.z + 3 }]
    .flatMap(({ x, half, back, front }) => [[x - half, back], [x + half, back], [x - half, front], [x + half, front]]).map(([x, z]) => ({ x, z }))
    .sort((a, b) => a.x - b.x || a.z - b.z);
  const turns = (o, a, b) => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
  const half = (list) => list.reduce((hull, p) => {
    while (hull.length > 1 && turns(hull.at(-2), hull.at(-1), p) <= 0) {
      hull.pop();
    }
    return [...hull, p];
  }, []).slice(0, -1);
  const hull = [...half(spots), ...half([...spots].reverse())];
  // Corners that hardly change the shape only add clutter.
  return hull.filter((p, i) => Math.abs(turns(hull.at(i - 1), p, hull[(i + 1) % hull.length])) > 5);
}

const joins = (from, to) => (p) => (p.from === from && p.id === to) || (p.from === to && p.id === from);
/** The pipe between two buildings, whichever way it was laid. */
export const pipeBetween = ({ pipes, still }, { from, to }) => [...pipes, ...still].find(joins(from, to));

/** The pipe with the place where contamination enters: the one that was closed for it, or the one that feeds
 *  the first building with dirty water. */
export function leaking(plan, { place, closed }) {
  if (place.kind !== "pipe") {
    return null;
  }
  const cut = closed.find((p) => p.to === place.before);
  return (cut ? pipeBetween(plan, cut) : plan.pipes.find((p) => p.id === place.before)) ?? null;
}

/** Where the valves of the closed pipes stand: on the pipe, a little way from each end. */
export function shutValves({ pipes, still }) {
  return [...pipes, ...still].filter((p) => p.shut).flatMap(({ points }) => {
    const along = measure(points);
    const long = along.at(-1);
    const in2 = Math.min(1.9, long / 4);
    return [in2, long - in2].map((d) => points[along.findIndex((a) => a >= d)]);
  });
}

/**
 * The whole town. `sites` are published facts with x and y in metres; `feeders` says who
 * likely feeds whom. `closed` are pipes the water department has closed and `links` its backup pipes, as {from, to}.
 * Returns {houses, tank, pipes, still, block}, all in model units around 0,0.
 * Each pipe is {id, from, points, start, shut}, with `start` the distance the water has come. No water
 * runs through the ones in `still`: a closed pipe whose building is fed another way, or a backup pipe that waits.
 */
export function layTown(sites, feeders, { closed = [], links = [] } = {}) {
  const first = sites.find((s) => feeders[s.id]?.from === "main") || sites[0];
  const source = { x: first.x - TANK_METRES, y: first.y };
  const xs = [...sites.map((s) => s.x), source.x];
  const ys = sites.map((s) => s.y);
  const middle = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  const at = (p) => ({ x: (p.x - middle.x) / METRES, z: (p.y - middle.y) / METRES });
  const houses = sites.map((site) => {
    const { across, floors } = facade(site);
    const spot = at(site);
    return {
      id: site.id, homes: site.homes, kind: site.kind, colour: site.colour, across, floors,
      ...spot, w: across * PANE.wide + 0.7, d: DEEP, h: floors * PANE.tall + 0.9,
      joint: { x: spot.x, z: spot.z + DEEP / 2 + TO_STREET },
    };
  });
  const byId = Object.fromEntries(houses.map((h) => [h.id, h]));
  const stand = at(source);
  const tank = { x: stand.x, z: stand.z, joint: { x: stand.x, z: byId[first.id].joint.z } };
  const pipes = [];
  const come = { main: 0 };
  // Nearest the tank first, so each pipe knows how far its water has already come.
  const waiting = houses.map((h) => h.id);
  while (waiting.length) {
    const next = waiting.findIndex((id) => (feeders[id]?.from || "main") in come);
    if (next < 0) {
      break;
    }
    const [id] = waiting.splice(next, 1);
    const from = feeders[id]?.from || "main";
    const points = route(from === "main" ? tank.joint : byId[from].joint, byId[id].joint, houses);
    pipes.push({ id, from, points, start: come[from], shut: closed.some((p) => joins(p.from, p.to)({ id, from })) });
    come[id] = come[from] + measure(points).at(-1);
  }
  const still = [...closed.map((p) => ({ ...p, shut: true })), ...links].filter(({ from, to }) => byId[from] && byId[to] && !pipes.some(joins(from, to)))
    .map(({ from, to, shut = false }) => ({ id: to, from, points: route(byId[from].joint, byId[to].joint, houses), start: come[from] ?? 0, shut }));
  const block = outline(houses, tank);
  const edge = {
    left: Math.min(...block.map((p) => p.x)), right: Math.max(...block.map((p) => p.x)),
    back: Math.min(...block.map((p) => p.z)), front: Math.max(...block.map((p) => p.z)),
  };
  return { houses, tank, pipes, still, block, edge, far: Math.max(1, ...Object.values(come)), pane: PANE };
}

/** True when a spot is on the block, at least `room` from its edge. */
export function onBlock(block, x, z, room = 0) {
  return block.every((a, i) => {
    const b = block[(i + 1) % block.length];
    return ((b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x)) / Math.hypot(b.x - a.x, b.z - a.z) >= room;
  });
}

/** Places for the other houses of the area, wherever there is room. `gapAt` gives the distance to
 *  the nearest pipe. They are low, and never stand in front of a building that takes part. */
export function otherHouses(plan, gapAt) {
  const random = seeded(31);
  const spots = [];
  const { left, right, back, front } = plan.edge;
  const overlap = (a, b, room) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + room && Math.abs(a.z - b.z) < (a.d + b.d) / 2 + room;
  for (let i = 0; i < 2600 && spots.length < 34; i += 1) {
    const spot = { x: left + 1 + random() * (right - left - 2), z: back + 1 + random() * (front - back - 2), w: 1 + random() * 1.3, d: 0.9 + random() * 0.9, h: 0.3 + random() * 0.75 };
    const { x, z, w, d } = spot;
    const reach = Math.hypot(w, d) / 2;
    const seen = plan.houses.every((h) => Math.abs(x - h.x) > (h.w + w) / 2 + 0.5 || z < h.z - h.d / 2 - 1.4 || z > h.z + 6);
    if (onBlock(plan.block, x, z, reach + 0.3) && seen && plan.houses.every((h) => !overlap(spot, h, 1.1)) && spots.every((s) => !overlap(spot, s, 0.35))
      && [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]].every(([i2, k]) => gapAt(x + (i2 * w) / 2, z + (k * d) / 2) > 2.1) && Math.hypot(x - plan.tank.x, z - plan.tank.z) > 2.6 + reach) {
      spots.push(spot);
    }
  }
  return spots;
}

/** Places for trees, wherever there is still room beside `taken`, the low houses. */
export function treeSpots(plan, gapAt, taken = []) {
  const random = seeded(31);
  const spots = [];
  const { left, right, back, front } = plan.edge;
  for (let i = 0; i < 3200 && spots.length < 78; i += 1) {
    const x = left + 1 + random() * (right - left - 2);
    const z = back + 1 + random() * (front - back - 2);
    const tall = random() < 0.34;
    const size = 0.56 + random() * 0.46;
    const clear = plan.houses.every((h) => Math.abs(x - h.x) > h.w / 2 + 1 + (h.kind === "school" ? 3.8 : 0) || Math.abs(z - h.z) > h.d / 2 + 1);
    const seen = plan.houses.every((h) => Math.abs(x - h.x) > h.w / 2 + 0.4 || z < h.z || z > h.z + 6);
    const apart = spots.every((s) => Math.hypot(s.x - x, s.z - z) > 0.95 * (s.size + size)) && taken.every((t) => Math.abs(t.x - x) > t.w / 2 + size * 0.8 || Math.abs(t.z - z) > t.d / 2 + size * 0.8);
    if (onBlock(plan.block, x, z, 1) && clear && seen && apart && gapAt(x, z) > 2.4 && Math.hypot(x - plan.tank.x, z - plan.tank.z) > 2.9) {
      spots.push({ x, z, tall, size, turn: random() * 6 });
    }
  }
  return spots;
}

/** Street lamps along the pipes' streets, now on one side and now on the other. `reach` points over the road. */
export function lampSpots(plan, gapAt) {
  const spots = [];
  for (const { points } of plan.pipes) {
    const along = measure(points);
    let side = 1;
    for (let d = 2.6; d < along.at(-1) - 1.5; d += 4.6) {
      const i = Math.max(1, along.findIndex((a) => a >= d));
      const [a, b] = [points[i - 1], points[i]];
      const long = apart(a, b) || 1;
      side = -side;
      const reach = { x: ((b.z - a.z) / long) * side, z: (-(b.x - a.x) / long) * side };
      const spot = { x: b.x - reach.x * 2.02, z: b.z - reach.z * 2.02, reach };
      if (gapAt(spot.x, spot.z) > 1.8 && onBlock(plan.block, spot.x, spot.z, 0.5) && spots.every((s) => apart(s, spot) > 3) && plan.houses.every((h) => Math.abs(spot.x - h.x) > h.w / 2 + 0.3 || Math.abs(spot.z - h.z) > h.d / 2 + 0.5)) {
        spots.push(spot);
      }
    }
  }
  return spots;
}

/** How likely the water in the street outside each building is dirty. A bad roof tank is not the street's. */
export function streetDirt({ buildings, place, feeders }) {
  const chance = Object.fromEntries(buildings.map((b) => [b.id, b.chance ?? 0]));
  return (id) => {
    const asked = place.kind === "tank" && place.before === id ? feeders[id]?.from : id;
    return asked === "main" || place.kind === "none" ? 0 : chance[asked] ?? 0;
  };
}

/** How far past the town's two ends a cloud drifts, and how far it goes in a second. */
const BEYOND = 15;
/** Clouds come up this far past the left edge, clear of the tank, its label and the search box. */
const PAST_TANK = 7;
const WIND = 0.3;

/**
 * Clouds just before rain. They drift along behind the town, so none ever covers a building, a label
 * or the water. Each is a heap of puffs around its middle, with `r` for how big a puff is, and a few
 * drops and thin lines that hang under it, as on a weather map. It is about to rain, so none falls.
 */
export function cloudSpots({ edge }) {
  const random = seeded(12);
  const row = [[0.03, 4, 8, 1.3], [0.24, 3.6, 8, 1], [0.45, 5.2, 9, 1.4], [0.66, 5.4, 10, 1.05], [0.85, 3.5, 7, 1.35]];
  return row.map(([along, y, away, size]) => ({
    along, y, z: edge.back - away, size,
    puffs: Array.from({ length: 9 }, (_, i) => {
      const out = (i - 4) / 4;
      return { x: (out * 2.5 + (random() - 0.5) * 0.4) * size, z: (random() - 0.5) * 1.5 * size, r: (1.25 - 0.72 * out * out + (random() - 0.5) * 0.4) * size };
    }),
    drops: [-1.65, -0.55, 0.55, 1.65].map((x, i) => ({ x: x * size, z: 0.5 * size, below: (i % 2 ? 1.75 : 1.15) * size ** 0.5, late: i * 1.7 })),
    lines: [-1.1, 0, 1.1, 2.2].map((x, i) => ({ x: x * size, z: 0.5 * size, below: (i % 2 ? 1.2 : 1.55) * size ** 0.5 })),
  }));
}

/** Where a cloud is after `time` seconds. One that leaves at one end shrinks away and comes up at the other. */
export function cloudAt(cloud, edge, time) {
  const from = edge.left + PAST_TANK, way = edge.right + BEYOND - from;
  const gone = (((cloud.along * way + time * WIND) % way) + way) % way;
  return { x: from + gone, y: cloud.y, z: cloud.z, grown: Math.min(1, gone / 5, (way - gone) / 5) };
}

/** How long a line under a cloud is, how thick, and how far it leans. */
export const LINE = { long: 1.15, thick: 0.075, lean: 0.28 };

/** How big a hanging drop is at a time: it swells and shrinks a little, slowly, and stays where it is. */
export const swell = (drop, time) => 0.92 + 0.08 * Math.sin(time * 0.9 + drop.late);
