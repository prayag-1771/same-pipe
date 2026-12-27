// Where everything of the big city stands in the model, worked out from city.json. Metres become model
// units, and every street gets its drinking water pipe and its sewer side by side. fillBlocks() finds room
// for the buildings, the small houses and the trees; that takes a second, so scripts/make_city.mjs does it once
// and keeps the answer in drawn.json. Numbers only: model.js gives them shapes, and drawing.js draws them flat.
import { seeded } from "../../core/pipe.js";

/** Metres in one unit of the model. */
export const METRES = 10;
/** Half the width of an open street with both pipes, of a narrow sewer trench, and of the road itself. */
export const OPEN = 1.2;
const NARROW = 0.66;
export const ROAD = 1.72;
/** The water pipe lies on the far side of its street and high, the sewer on the near side and deep. */
export const SIDE = 0.47;
export const WATER_Y = -0.46;
export const SEWER_Y = -1.0;
const MARGIN = 2.4;

export const waterRadius = (mm) => 0.12 + mm / 1350;
export const sewerRadius = (mm) => 0.24 + mm / 2400;

const long = (a, b) => Math.sqrt((b.x - a.x) ** 2 + (b.z - a.z) ** 2);
/** How far a spot is from the stretch between two others. */
export function toStretch(p, a, b) {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.sqrt((p.x - a.x - t * dx) ** 2 + (p.z - a.z - t * dz) ** 2);
}
const toLine = (p, line) => {
  let best = Infinity;
  for (let i = 1; i < line.length; i += 1) {
    best = Math.min(best, toStretch(p, line[i - 1], line[i]));
  }
  return best;
};

/** The part of a line that lies between the left and the right edge. */
function within(line, { left, right }) {
  const inside = [];
  line.forEach((p, i) => {
    for (const x of i ? [left, right].filter((e) => (line[i - 1].x - e) * (p.x - e) < 0) : []) {
      const a = line[i - 1];
      inside.push({ x, z: a.z + ((p.z - a.z) * (x - a.x)) / (p.x - a.x) });
    }
    if (p.x >= left && p.x <= right) {
      inside.push(p);
    }
  });
  return inside;
}

/** One pipe between two street corners: it leaves the corner, runs along its side of the street, and comes back in. */
function sideRun(a, b, side) {
  const far = long(a, b);
  const u = { x: (b.x - a.x) / far, z: (b.z - a.z) / far };
  // The side that faces the viewer. For a street that runs straight at the viewer, the right one.
  let n = { x: -u.z, z: u.x };
  if (n.z < -0.05 || (Math.abs(n.z) <= 0.05 && n.x < 0)) {
    n = { x: -n.x, z: -n.z };
  }
  const corner = side * SIDE * 0.92;
  const out = Math.min(1.7, far / 3);
  const beside = (p, k) => ({ x: p.x + u.x * k + n.x * side * SIDE, z: p.z + u.z * k + n.z * side * SIDE });
  return [{ x: a.x + corner, z: a.z + corner }, beside(a, out), beside(b, -out), { x: b.x + corner, z: b.z + corner }];
}

const EACH = { places: 2, houses: 7, trees: 5 };
const two = (n) => Math.round(n * 100) / 100;

/** The answer of fillBlocks() as short lists of numbers, for drawn.json. */
export const packed = ({ places, houses, trees }) => ({
  places: places.flatMap((p) => [two(p.x), two(p.z)]),
  houses: houses.flatMap((h) => [two(h.x), two(h.z), two(h.w), two(h.d), two(h.h), two(h.turn), h.kind]),
  trees: trees.flatMap((t) => [two(t.x), two(t.z), two(t.tree), two(t.turn), Number(t.tall)]),
});

const unpacked = (drawn, what, make) => Array.from({ length: drawn[what].length / EACH[what] }, (_, i) => make(drawn[what].slice(i * EACH[what], (i + 1) * EACH[what]), i));

/** `city` is city.json, `drawn` drawn.json. Returns everything the model and the drawing need, in model units, the middle at 0. */
export function layCity(city, drawn) {
  const plan = layStreets(city);
  const spots = unpacked(drawn, "places", ([x, z]) => ({ x, z }));
  return {
    ...plan, places: plan.places.map((p, i) => ({ ...p, ...spots[i] })),
    houses: unpacked(drawn, "houses", ([x, z, w, d, h, turn, kind]) => ({ x, z, w, d, h, turn, kind })),
    trees: unpacked(drawn, "trees", ([x, z, tree, turn, tall]) => ({ x, z, tree, turn, tall: Boolean(tall) })),
  };
}

/** Everything but the spots of the buildings, houses and trees. */
export function layStreets(city) {
  const spot = ([x, y]) => ({ x: (x - city.size.wide / 2) / METRES, z: (y - city.size.deep / 2) / METRES });
  const edge = { left: -city.size.wide / 2 / METRES - MARGIN, right: city.size.wide / 2 / METRES + MARGIN, back: -city.size.deep / 2 / METRES - MARGIN, front: city.size.deep / 2 / METRES + MARGIN };
  const node = new Map([...city.places, ...city.tanks].map((p) => [p.id, { id: p.id, ...spot([p.x, p.y]) }]));
  const river = { half: city.river.wide / 2 / METRES, line: within(city.river.line.map(spot), edge), lake: { ...spot([city.river.lake.x, city.river.lake.y]), rx: city.river.lake.wide / 2 / METRES, rz: city.river.lake.deep / 2 / METRES } };
  const plant = { ...spot([city.plant.x, city.plant.y]), w: city.plant.wide / METRES, d: city.plant.deep / METRES };
  const tanks = city.tanks.map((t) => ({ ...node.get(t.id), name: t.name }));

  // ---- streets with what lies in them ----
  const key = (a, b) => (a < b ? `${a} ${b}` : `${b} ${a}`);
  const laid = new Map([...city.pipes, ...city.links].map((p) => [key(p.a, p.b), p]));
  const drained = new Map(city.sewers.filter((s) => s.to).map((s) => [key(s.from, s.to), s]));
  const streets = city.streets.map(([a, b, bridge]) => {
    const k = key(a, b);
    return { id: k, a: node.get(a), b: node.get(b), pipe: laid.get(k)?.id ?? null, sewer: drained.has(k), bridge: Boolean(bridge), long: long(node.get(a), node.get(b)) };
  });
  const pipes = [...city.pipes, ...city.links].map((p) => {
    const [a, b] = [node.get(p.a), node.get(p.b)];
    const points = sideRun(a, b, -1);
    const over = city.streets.some(([x, y, bridge]) => bridge && key(x, y) === key(p.a, p.b));
    return { id: p.id, a: p.a, b: p.b, points, mm: p.mm, radius: waterRadius(p.mm), long: long(a, b), over, from: a, to: b, valves: p.valves };
  });
  const sewers = city.sewers.map((s) => {
    const [a, b] = s.line.map(spot);
    const points = s.to ? sideRun(a, b, 1) : [{ x: a.x + SIDE * 0.92, z: a.z + SIDE * 0.92 }, b];
    return { from: s.from, to: s.to, points, zone: s.zone, mm: s.mm, radius: sewerRadius(s.mm), main: false };
  });
  const mains = city.mains.map((m) => ({ from: null, to: null, points: m.line.map(spot), zone: m.zone, mm: m.mm, radius: sewerRadius(m.mm), main: true }));

  /** The trenches: {points, half, start}. `start` is how far the water has come there, for opening the streets one by one. */
  const far = Math.max(...[...node.values()].map((n) => Math.min(...tanks.map((t) => long(n, t)))));
  const come = (p) => Math.min(...tanks.map((t) => long(p, t)));
  const ways = [
    ...streets.filter((s) => !s.bridge && (s.pipe || s.sewer)).map((s) => ({ points: [s.a, s.b], half: OPEN, start: come(s.a), end: come(s.b), street: true })),
    ...sewers.filter((s) => !s.to).map((s) => ({ points: s.points, half: NARROW, start: come(s.points[0]), end: come(s.points[0]) + 6 })),
    ...mains.map((m) => ({ points: m.points, half: 0.55 + m.radius, start: 0, end: far })),
  ];

  const places = city.places.map((p) => {
    const lane = p.kind === "lane";
    const across = p.kind === "school" ? 6 : lane || p.homes > 44 ? 5 : 4;
    return {
      ...p, joint: node.get(p.id), across, w: across * 0.72 + 0.46, d: p.kind === "school" ? 2.1 : 2.3,
      floors: p.kind === "flats" ? Math.max(2, Math.min(7, Math.round(p.homes / 9))) : 2,
    };
  });
  const { left, right, back, front } = edge;
  const cut = 1.6;
  const block = [[left + cut, back], [right - cut, back], [right, back + cut], [right, front - cut], [right - cut, front], [left + cut, front], [left, front - cut], [left, back + cut]].map(([x, z]) => ({ x, z }));
  return { name: city.name, edge, block, far, node, streets, pipes, sewers, mains, ways, places, tanks, river, plant };
}

/** Finds room for the buildings that answer, then for small houses and trees. `plan` is layStreets(city). */
export function fillBlocks(plan) {
  const { edge, streets, sewers, mains, river, tanks, plant } = plan;
  const random = seeded(411);
  const between = (a, b) => a + random() * (b - a);
  // ---- the buildings that answer ----
  /** Whether an upright box keeps this far from a stretch of road, river or sewer. */
  const keeps = (box, a, b, half) => {
    const n = Math.max(2, Math.ceil(long(a, b) / 0.7));
    for (let i = 0; i <= n; i += 1) {
      const [x, z] = [a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n];
      if (Math.hypot(Math.max(0, Math.abs(x - box.x) - box.w / 2), Math.max(0, Math.abs(z - box.z) - box.d / 2)) < half) {
        return false;
      }
    }
    return true;
  };
  const stretches = [
    ...streets.map((s) => [s.a, s.b, ROAD - 0.12]), ...[...sewers.filter((s) => !s.to), ...mains].flatMap((s) => s.points.slice(1).map((b, i) => [s.points[i], b, s.main ? 1.1 : 0.75])),
    ...river.line.slice(1).map((b, i) => [river.line[i], b, river.half + 0.35]),
  ];
  const places = [];
  for (const p of plan.places) {
    const { joint: here, w, d } = p;
    const near = stretches.filter(([a, b]) => toStretch(here, a, b) < 11);
    // As near to its corner as there is room, best behind it, so that it hides no pipe.
    let best = null;
    for (let turn = 0; turn < 32; turn += 1) {
      const angle = (turn / 32) * Math.PI * 2;
      for (let away = 2.6; away < 8; away += 0.3) {
        const box = { x: here.x + Math.cos(angle) * away, z: here.z + Math.sin(angle) * away, w, d };
        const score = away + Math.max(0, Math.sin(angle)) * 1.7;
        if (best && score >= best.score) {
          break;
        }
        const inside = box.x - w / 2 > edge.left + 0.4 && box.x + w / 2 < edge.right - 0.4 && box.z - d / 2 > edge.back + 0.4 && box.z + d / 2 < edge.front - 0.4;
        if (inside && near.every(([a, b, half]) => keeps(box, a, b, half)) && places.every((o) => Math.abs(o.x - box.x) > (o.w + w) / 2 + 0.5 || Math.abs(o.z - box.z) > (o.d + d) / 2 + 0.7)
          && tanks.every((k) => long(k, box) > 2.4 + w / 2)) {
          best = { score, x: box.x, z: box.z };
          break;
        }
      }
    }
    if (!best) {
      throw new Error(`No room for ${p.name}`);
    }
    places.push({ ...p, x: best.x, z: best.z });
  }

  // ---- houses and trees that only fill the blocks ----
  const taken = [];
  const inLake = (p, more) => ((p.x - river.lake.x) / (river.lake.rx + more)) ** 2 + ((p.z - river.lake.z) / (river.lake.rz + more)) ** 2 < 1;
  const segments = [...streets.map((s) => ({ a: s.a, b: s.b, half: ROAD })), ...[...sewers.filter((s) => !s.to), ...mains].flatMap((s) => s.points.slice(1).map((b, i) => ({ a: s.points[i], b, half: s.main ? 1.15 : 0.8 })))];
  const free = (p, size) => p.x > edge.left + size + 0.3 && p.x < edge.right - size - 0.3 && p.z > edge.back + size + 0.3 && p.z < edge.front - size - 0.3
    && !inLake(p, size + 0.4) && toLine(p, river.line) > river.half + size + 0.25
    && !(Math.abs(p.x - plant.x) < plant.w / 2 + size && Math.abs(p.z - plant.z) < plant.d / 2 + size)
    && places.every((h) => Math.abs(p.x - h.x) > h.w / 2 + size + 0.25 || Math.abs(p.z - h.z) > h.d / 2 + size + 0.35)
    && tanks.every((t) => long(p, t) > 2.6 + size) && segments.every((s) => toStretch(p, s.a, s.b) > s.half + size)
    && taken.every((t) => long(p, t) > t.size + size);
  const houses = [];
  const put = (p, turn, share) => {
    if (random() < share && free(p, 0.7)) {
      const house = { ...p, size: 0.7, w: between(1.05, 1.42), d: between(0.95, 1.25), h: random() < 0.2 ? between(1.25, 1.95) : between(0.55, 1.1), turn, kind: Math.floor(random() * 6) };
      houses.push(house);
      taken.push(house);
    }
  };
  for (const row of [2.55, 4.15]) {
    for (const s of streets.filter((x) => !x.bridge)) {
      const [ux, uz] = [(s.b.x - s.a.x) / s.long, (s.b.z - s.a.z) / s.long];
      for (const side of [-1, 1]) {
        for (let t = 2.2; t < s.long - 1.6; t += between(1.5, 1.95)) {
          const p = { x: s.a.x + ux * t - uz * side * row, z: s.a.z + uz * t + ux * side * row };
          put(p, -Math.atan2(uz, ux), 0.9);
        }
      }
    }
  }
  // More of them inside the blocks, in rows like the street beside them, thinning out where no street is near.
  for (let z = edge.back + 1.4; z < edge.front - 1; z += 1.62) {
    for (let x = edge.left + 1.4; x < edge.right - 1; x += 1.72) {
      const p = { x: x + between(-0.2, 0.2), z: z + between(-0.16, 0.16) };
      const s = streets.reduce((a, b) => (toStretch(p, a.a, a.b) < toStretch(p, b.a, b.b) ? a : b));
      const gap = toStretch(p, s.a, s.b);
      put(p, -Math.atan2(s.b.z - s.a.z, s.b.x - s.a.x), gap < 6 ? 0.8 : gap < 10 ? 0.42 : 0.12);
    }
  }
  const trees = [];
  const plantTree = (p, size) => {
    if (free(p, size * 0.72)) {
      trees.push({ ...p, tree: size, size: size * 0.6, turn: random() * 6, tall: random() < 0.18 });
      taken.push(trees.at(-1));
    }
  };
  // A row on both banks, then wherever there is room.
  for (let i = 2; i < river.line.length - 1; i += 1) {
    const [a, b] = [river.line[i - 1], river.line[i]];
    const l = long(a, b) || 1;
    for (const side of [-1, 1]) {
      const off = side * (river.half + between(1, 1.7));
      plantTree({ x: a.x - ((b.z - a.z) / l) * off + between(-0.4, 0.4), z: a.z + ((b.x - a.x) / l) * off }, between(0.7, 1.05));
    }
  }
  for (let i = 0; i < 4200 && trees.length < 520; i += 1) {
    plantTree({ x: between(edge.left, edge.right), z: between(edge.back, edge.front) }, between(0.6, 1.1));
  }

  return { places, houses, trees };
}
