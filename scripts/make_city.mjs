// Draws up the invented city once and writes it to src/city/city.json, so the pages, the tests and
// the simulations all use the same pipes. Where each building, house and tree stands in the model goes to drawn.json. The city is invented, and no pipe in it is a real one. Its
// shape is taken from Nagpur: storage tanks that each feed an area of their own, a river from west to
// east, old lanes in the middle with planned streets around them, and sewers in three zones that run
// downhill to one treatment plant in the east.
//
// Usage: node scripts/make_city.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { cutOff, newPipesAndValves, newPipesFor, ready } from "../src/core/backup.js";
import { drawnBy, THIS_YEAR } from "../src/core/pressure.js";
import { seeded } from "../src/core/pipe.js";
import { fillBlocks, layStreets, packed } from "../src/site/city/plan.js";
import { BUILDINGS, FEEDS } from "../src/town/town.mjs";

const random = seeded(20261228);
const between = (low, high) => low + random() * (high - low);
const pick = (list) => list[Math.floor(random() * list.length)];
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const round = (n, places = 0) => Number(n.toFixed(places));

export const SIZE = { wide: 1500, deep: 870 };
/** The sewage treatment plant, at the eastern, lowest end. */
const PLANT = { x: 1368, y: 776, wide: 178, deep: 92 };

// ---- river and ground -----------------------------------------------------------------------

/** The river's middle line, from where it enters the city to where it leaves. */
const RIVER = smooth([[-60, 392], [90, 402], [250, 440], [430, 452], [600, 432], [760, 442], [905, 506], [1060, 580], [1220, 606], [1380, 612], [1560, 640]]);
const RIVER_WIDE = 44;
/** The river comes out of a lake at the western edge. */
const LAKE = { x: 58, y: 398, wide: 150, deep: 92 };

/** A soft curve through the points given (Catmull-Rom). */
function smooth(points, steps = 10) {
  const line = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const [p0, p1, p2, p3] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
    for (let k = 0; k < steps; k += 1) {
      const t = k / steps;
      const at = (n) => 0.5 * (2 * p1[n] + (p2[n] - p0[n]) * t + (2 * p0[n] - 5 * p1[n] + 4 * p2[n] - p3[n]) * t * t + (3 * p1[n] - p0[n] - 3 * p2[n] + p3[n]) * t ** 3);
      line.push({ x: at(0), y: at(1) });
    }
  }
  return [...line, { x: points.at(-1)[0], y: points.at(-1)[1] }];
}

/** How far a spot is from a line, how far along the line that is (0 to 1), and on which side. */
function nearestOn(line, p) {
  let best = { far: Infinity };
  for (let i = 1; i < line.length; i += 1) {
    const [a, b] = [line[i - 1], line[i]];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
    const far = Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
    if (far < best.far) {
      best = { far, along: (i - 1 + t) / (line.length - 1), side: Math.sign((p.x - a.x) * dy - (p.y - a.y) * dx) };
    }
  }
  return best;
}

/**
 * Height of the ground in metres. It falls towards the river and with the river. South of the river a
 * low ridge sends the water of the southern streets to the southern sewer. The plant is the lowest spot.
 */
function ground(p) {
  const { far, along, side } = nearestOn(RIVER, p);
  const rise = side > 0 ? 0.0125 * far : 0.0125 * Math.min(far, 190) - 0.009 * Math.max(0, far - 190);
  return round(2 + rise + 6.6 * (1 - along) - 2.2 * Math.exp(-((Math.hypot(p.x - PLANT.x, p.y - PLANT.y) / 150) ** 2)), 1);
}

// ---- places -----------------------------------------------------------------------------------

/** Where the eight buildings with real websites stand in the city. */
const HOME = { x: 118, y: 268 };
/** "Tekdi" means hill: this tank stands highest, so its water pushes hardest. */
const TANKS = [
  { id: "tekdi", name: "Tekdi tank", x: 42, y: 150, staging: 26, spare: 1.3 },
  { id: "tankroad", name: "Tank Road tank", x: 146, y: 566, staging: 19, spare: 1.16 },
  { id: "bazar", name: "Bazar tank", x: 1120, y: 150, staging: 19, spare: 1.24 },
  { id: "ghat", name: "Ghat Road tank", x: 806, y: 566, staging: 20, spare: 1.3 },
];

const places = BUILDINGS.map((b) => ({ id: b.id, name: b.name, kind: b.kind === "school" ? "school" : "flats", homes: b.homes, x: b.x + HOME.x, y: b.y + HOME.y, tank: "tankroad", site: true }));

const clear = (p, gap) => places.every((o) => apart(o, p) >= gap) && TANKS.every((t) => apart(t, p) >= 74)
  && nearestOn(RIVER, p).far >= 60 && Math.hypot((p.x - LAKE.x) / (LAKE.wide / 2 + 44), (p.y - LAKE.y) / (LAKE.deep / 2 + 44)) > 1 && p.x > 26 && p.x < SIZE.wide - 34 && p.y > 34 && p.y < SIZE.deep - 34
  && !(Math.abs(p.x - PLANT.x) < PLANT.wide / 2 + 46 && Math.abs(p.y - PLANT.y) < PLANT.deep / 2 + 40);

/** Rows of places, turned a little and pushed about, inside a region. */
function fill(tank, inside, { from, across, down, turn, push, gap }) {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  for (let j = -2; j < 14; j += 1) {
    for (let i = -3; i < 20; i += 1) {
      const [u, v] = [i * across + (j % 2 ? across * 0.18 : 0), j * down];
      const p = { x: from.x + u * c - v * s + between(-push, push), y: from.y + u * s + v * c + between(-push, push) };
      if (inside(p) && clear(p, gap)) {
        places.push({ x: round(p.x), y: round(p.y), tank });
      }
    }
  }
}
const north = (p) => nearestOn(RIVER, p).side > 0;
fill("tekdi", (p) => north(p) && p.x < 700, { from: { x: 112, y: 60 }, across: 110, down: 97, turn: 0.03, push: 9, gap: 74 });
fill("bazar", (p) => north(p) && p.x >= 700 && p.x < 1085, { from: { x: 742, y: 66 }, across: 84, down: 79, turn: 0.1, push: 15, gap: 60 });
fill("bazar", (p) => north(p) && p.x >= 1085, { from: { x: 1140, y: 70 }, across: 104, down: 96, turn: 0.05, push: 11, gap: 76 });
fill("tankroad", (p) => !north(p) && p.x < 420, { from: { x: 60, y: 668 }, across: 102, down: 92, turn: 0.04, push: 12, gap: 80 });
fill("ghat", (p) => !north(p) && p.x >= 560, { from: { x: 700, y: 540 }, across: 98, down: 88, turn: 0.16, push: 13, gap: 74 });

// ---- streets -------------------------------------------------------------------------------------

const nodes = [...places, ...TANKS];
nodes.forEach((n, i) => { n.n = i; });
const crossesRiver = (a, b) => nearestOn(RIVER, a).side !== nearestOn(RIVER, b).side;
/** Two places have a street between them when no third one lies near to both. */
const streets = [];
for (let i = 0; i < nodes.length; i += 1) {
  for (let j = i + 1; j < nodes.length; j += 1) {
    const [a, b] = [nodes[i], nodes[j]];
    const metres = apart(a, b);
    const feeds = a.site && b.site && (FEEDS[a.id] === b.id || FEEDS[b.id] === a.id);
    if (feeds || (metres < 205 && !crossesRiver(a, b) && nodes.every((o) => o === a || o === b || Math.max(apart(o, a), apart(o, b)) >= metres * 0.93))) {
      streets.push({ a, b, metres });
    }
  }
}
/** Bridges, each between the two places nearest to it. */
const bridges = [230, 505, 745, 985, 1230].map((x) => {
  const spot = RIVER.reduce((a, b) => (Math.abs(a.x - x) < Math.abs(b.x - x) ? a : b));
  const side = (up) => places.filter((p) => north(p) === up).reduce((a, b) => (apart(a, spot) < apart(b, spot) ? a : b));
  const [a, b] = [side(true), side(false)];
  return { a, b, metres: apart(a, b), bridge: true };
});
streets.push(...bridges);
for (const s of streets) {
  s.way = between(0.75, 1.35);
}
/** The street of the one backup pipe between the eight buildings. */
const [greenpark, gulmohar] = ["greenpark", "gulmohar"].map((id) => places.find((p) => p.id === id));
streets.push({ a: greenpark, b: gulmohar, metres: apart(greenpark, gulmohar), way: 1 });

// ---- water pipes ------------------------------------------------------------------------------------

const beside = new Map(nodes.map((n) => [n, []]));
for (const s of streets) {
  beside.get(s.a).push([s.b, s]);
  beside.get(s.b).push([s.a, s]);
}
const byId = Object.fromEntries(places.filter((p) => p.id).map((p) => [p.id, p]));
/** Who feeds whom. Each tank's area grows from its tank, on short pipes and not too far round. */
const fedBy = new Map();
const reach = new Map(TANKS.map((t) => [t, 0]));
for (const [id, from] of Object.entries(FEEDS)) {
  fedBy.set(byId[id], from === "main" ? TANKS[1] : byId[from]);
}
for (const id of Object.keys(FEEDS)) {
  let metres = 0;
  for (let at = byId[id]; at !== TANKS[1]; at = fedBy.get(at)) {
    metres += apart(at, fedBy.get(at));
  }
  reach.set(byId[id], metres);
}
for (;;) {
  let best = null;
  for (const [at, far] of reach) {
    if (at.site) {
      continue; // The eight buildings feed only each other, as in their own town.
    }
    for (const [next, street] of beside.get(at)) {
      if (!reach.has(next) && !street.bridge && next.tank === (at.tank ?? at.id)) {
        const cost = street.metres * street.way + far * 0.3;
        if (!best || cost < best.cost) {
          best = { cost, at, next, far: far + street.metres };
        }
      }
    }
  }
  if (!best) {
    break;
  }
  fedBy.set(best.next, best.at);
  reach.set(best.next, best.far);
}
/** A place that no street joins to its tank, except through the eight buildings, is left out. */
for (const p of places.filter((x) => !fedBy.has(x))) {
  places.splice(places.indexOf(p), 1);
  for (let i = streets.length - 1; i >= 0; i -= 1) {
    if (streets[i].a === p || streets[i].b === p) {
      streets.splice(i, 1);
    }
  }
}

// ---- names and homes ------------------------------------------------------------------------------------

const NAMES = ["Rose Villa", "Neem Lane", "Surya Apartments", "Bakul Society", "Kaveri Heights", "Tulsi Residency", "Parijat Niwas", "Chandan Lane", "Lotus Enclave", "Silver Oak", "Deep Jyoti", "Himgiri Towers", "Sagar Darshan", "Narmada Society", "Godavari Flats", "Yamuna Apartments", "Anand Vihar", "Prem Kunj", "Mogra Lane", "Champa Society", "Juhi Apartments", "Kamal Niwas", "Ketaki Residency", "Peepal Lane", "Banyan Court", "Amaltas Heights", "Ashoka Lane", "Sandal Society", "Marigold Flats", "Jasmine Court", "Orchid Residency", "Maple Heights", "Cedar Lane", "Teak Villa", "Coral Apartments", "Pearl Society", "Emerald Court", "Topaz Flats", "Amber Lane", "Indigo Heights", "Saffron Society", "Sunrise Heights", "Moonlight Lane", "Star Colony", "Rainbow Flats", "Riverside Homes", "Ghat Lane", "Bridge View", "Mill Lane", "Potters Lane", "Weavers Lane", "Goldsmith Lane", "Market Lane", "Station Lane", "Clock Tower Flats", "Old Fort Lane", "Well Lane", "Temple View Flats", "Garden Court", "Hill View Society", "Tekdi Lane", "Reservoir Flats", "Green Meadows", "Blue Bell Society", "Shivalik Heights", "Vindhya Apartments", "Satpura Society", "Nilgiri Flats", "Aravali Court", "Sahyadri Heights", "Triveni Society", "Sangam Lane", "Mansarovar Flats", "Pushkar Society", "Kamdhenu Lane", "Nandan Van", "Vrindavan Society", "Madhuban Flats", "Panchvati Lane", "Chitrakoot Heights", "Akash Ganga", "Dhruv Tara Flats", "Swati Society", "Rohini Apartments", "Revati Lane", "Ashlesha Court", "Chitra Society", "Hasta Lane", "Mitra Mandal Flats", "Sahakar Society", "Pragati Heights", "Vikas Lane", "Unnati Flats", "Sadbhav Society", "Ekta Apartments", "Navjivan Lane", "Shram Safalya", "Udyan Court"];
const old = (p) => p.tank === "bazar" && p.x < 1085;
const names = [...NAMES].sort(() => random() - 0.5);
const special = new Map();
const wants = [["Hill Road School", (p) => p.tank === "tekdi" && p.x > 300], ["City Clinic", (p) => p.tank === "tekdi" && p.x > 450], ["Juna Bazar School", old], ["Old Market", (p) => old(p) && p.y > 200], ["Station Road Clinic", (p) => p.tank === "ghat"], ["Riverside School", (p) => p.tank === "bazar" && p.x > 1100 && p.y > 350]];
for (const [name, fits] of wants) {
  const options = places.filter((p) => !p.site && !special.has(p) && fits(p));
  special.set(options[Math.floor(options.length * 0.55)], name);
}
places.filter((p) => !p.site).forEach((p) => {
  p.name = special.get(p) ?? names.pop();
  p.kind = /School/.test(p.name) ? "school" : /Clinic/.test(p.name) ? "clinic" : /Lane|Market/.test(p.name) ? "lane" : "flats";
  p.homes = p.kind === "school" || p.kind === "clinic" ? Math.round(between(6, 10)) : 2 * Math.round((p.kind === "lane" ? between(20, 44) : between(24, 72)) / 2);
  p.id = p.name.toLowerCase().replace(/[^a-z]+/g, "-");
});
for (const n of nodes) {
  n.ground = ground(n);
}

// ---- how wide, how old ---------------------------------------------------------------------------------------

const below = new Map(places.map((p) => [p, p.homes]));
for (const p of [...places].sort((a, b) => reach.get(b) - reach.get(a))) {
  const from = fedBy.get(p);
  if (from && below.has(from)) {
    below.set(from, below.get(from) + below.get(p));
  }
}
const SIZES = [100, 150, 200, 250, 300, 350, 400, 450];
/** The narrowest usual size that keeps the water below 1 m/s, never under 150 mm where it feeds on. */
const widthFor = (homes, least) => SIZES.find((mm) => mm >= least && drawnBy(homes) / (Math.PI * (mm / 2000) ** 2) <= 0.95);
const area = (p) => (old(p) ? "old" : { tekdi: "tekdi", bazar: "east", ghat: "ghat", tankroad: "shanti" }[p.tank]);
const YEARS = { tekdi: [2004, 2019], east: [2009, 2022], old: [1971, 1988], shanti: [1986, 2003], ghat: [1990, 2008] };
const MADE = (year) => (year < 1990 ? "cast iron" : year < 2003 ? "asbestos cement" : year < 2012 ? "PVC" : "ductile iron");
const ends = (a, b) => [a, b].map(() => random() > 0.09);
const water = places.map((p) => {
  const from = fedBy.get(p);
  const year = Math.round(between(...YEARS[area(p)]));
  const relaid = random() < 0.14 && !p.site;
  const y = relaid ? Math.round(between(2014, 2023)) : year;
  return {
    id: `${from.id}>${p.id}`, a: from.id, b: p.id, metres: round(apart(from, p)), mm: p.site ? (FEEDS[p.id] === "main" ? 200 : 150) : widthFor(below.get(p), below.get(p) > p.homes ? 150 : 100),
    year: y, made: MADE(y), valves: from.staging ? [true, true] : ends(from, p),
  };
});

// ---- backup pipes ---------------------------------------------------------------------------------------

const tanks = TANKS.map((t) => {
  const homes = places.filter((p) => p.tank === t.id).reduce((sum, p) => sum + p.homes, 0);
  return { id: t.id, name: t.name, x: t.x, y: t.y, ground: t.ground, level: round(t.ground + t.staging, 1), homes, litres: Math.ceil((homes * 540 * t.spare) / 25000) * 25000 };
});
const plain = places.map(({ id, name, kind, homes, x, y, ground: height, tank, site }) => ({ id, name, kind, homes, x, y, ground: height, tank, area: area({ tank, x, y, site }), ...(site ? { site } : {}) }));
const ways = streets.map((s) => ({ a: s.a.id, b: s.b.id, metres: round(s.metres) }));
const link = (a, b, mm, year) => ({ id: `${a}+${b}`, a, b, metres: round(apart(byName[a], byName[b])), mm, year, made: MADE(year), valves: [true, true] });
const byName = Object.fromEntries(nodes.map((n) => [n.id, n]));
/** The part of the eight buildings has one backup pipe, and none for Sai Krupa and Ashirwad. */
const known = [link("greenpark", "gulmohar", 150, 1998)];
const elsewhere = ways.filter((s) => ![s.a, s.b].some((id) => byName[id].site));
const started = newPipesFor(ready({ tanks, places: plain, pipes: water, links: known }), elsewhere, { most: 21 });
const links = [...known, ...started.pipes.map((p) => link(p.a, p.b, p.mm, Math.round(between(1994, 2018))))];
/** Two more that somebody once laid and that do not help: one too thin, one that joins a high tank to old pipes. */
for (const [a, b, mm, year] of [["thin", "swati-society", 100, 1981], ["steep", "goldsmith-lane", 150, 1983]]) {
  const options = elsewhere.filter((s) => [s.a, s.b].includes(b) && !links.some((l) => l.id === `${s.a}+${s.b}`) && !water.some((p) => [`${s.a}>${s.b}`, `${s.b}>${s.a}`].includes(p.id)));
  const s = a === "steep" ? options.find((o) => byName[o.a].tank !== byName[o.b].tank) : options[0];
  if (s) {
    links.push(link(s.a, s.b, mm, year));
  }
}

// ---- sewers ---------------------------------------------------------------------------------------------------

/** The three main sewers: along both banks of the river and along the southern edge, all to the plant. */
const along = (offset, from, to) => RIVER.filter((p) => p.x >= from && p.x <= to).map((p, i, all) => {
  const [a, b] = [all[Math.max(0, i - 1)], all[Math.min(all.length - 1, i + 1)]];
  const long = Math.hypot(b.x - a.x, b.y - a.y);
  return { x: p.x + (-(b.y - a.y) / long) * offset, y: p.y + ((b.x - a.x) / long) * offset };
});
const gate = { x: PLANT.x - PLANT.wide / 2, y: PLANT.y };
const MAINS = {
  north: [...along(-40, 150, 1330), { x: 1362, y: 590 }, { x: 1368, y: 660 }, { x: 1366, y: PLANT.y - PLANT.deep / 2 }],
  centre: [...along(40, 235, 1180), { x: 1236, y: 672 }, { x: 1262, y: 735 }, { x: gate.x, y: gate.y - 16 }],
  south: [{ x: 52, y: 842 }, { x: 260, y: 846 }, { x: 520, y: 843 }, { x: 760, y: 847 }, { x: 1010, y: 842 }, { x: 1150, y: 846 }, { x: 1240, y: 822 }, { x: gate.x, y: gate.y + 18 }],
};
const holes = []; // Manholes on the main sewers, one about every 25 m.
for (const [zone, line] of Object.entries(MAINS)) {
  let last = null;
  for (let i = 1; i < line.length; i += 1) {
    const [a, b] = [line[i - 1], line[i]];
    const parts = Math.max(1, Math.round(apart(a, b) / 25));
    for (let k = i === 1 ? 0 : 1; k <= parts; k += 1) {
      const hole = { id: `${zone} ${holes.length}`, zone, x: a.x + ((b.x - a.x) * k) / parts, y: a.y + ((b.y - a.y) * k) / parts, main: true, next: null };
      hole.ground = ground(hole);
      if (last) {
        last.next = hole;
      }
      holes.push(hole);
      last = hole;
    }
  }
}
/** The cheapest way for sewage from every place to a main sewer: short, and not uphill. */
const drains = new Map(holes.map((h) => [h, { cost: 0, next: h.next, zone: h.zone }]));
const open = [...holes];
const uphill = (from, to) => Math.max(0, to.ground - from.ground);
while (open.length) {
  open.sort((a, b) => drains.get(a).cost - drains.get(b).cost);
  const here = open.shift();
  const { cost, zone } = drains.get(here);
  const joins = here.main
    ? places.filter((p) => apart(p, here) < 118 && north(p) === (zone === "north")).map((p) => [p, apart(p, here) * 1.15])
    : beside.get(here).filter(([n, s]) => places.includes(n) && !s.bridge).map(([n, s]) => [n, s.metres]);
  for (const [next, metres] of joins) {
    const more = cost + metres + 90 * uphill(next, here);
    if (!drains.has(next) || more < drains.get(next).cost - 1e-6) {
      drains.set(next, { cost: more, next: here, zone });
      open.push(next);
    }
  }
}
const homesInto = new Map([...places, ...holes].map((n) => [n, n.homes ?? 0]));
const steps = (n) => (drains.get(n)?.next ? 1 + steps(drains.get(n).next) : 0);
for (const n of [...drains.keys()].sort((a, b) => steps(b) - steps(a))) {
  const { next } = drains.get(n);
  if (next) {
    homesInto.set(next, homesInto.get(next) + homesInto.get(n));
  }
}
/** Depth: a sewer starts 1.5 m below the street and falls at least 1 m in 300 m. */
const bottom = new Map();
// A tank's street has a sewer as well. It starts 1.2 m deep at the tank's corner and falls to the first place.
const byTank = [...water, ...links].map((p) => [byName[p.a], byName[p.b]]).filter(([a, b]) => a.staging || b.staging).map(([a, b]) => (a.staging ? [a, b] : [b, a]));
for (const [tank, place] of byTank) {
  bottom.set(place, Math.min(bottom.get(place) ?? Infinity, tank.ground - 1.2 - apart(tank, place) / 300));
}
for (const n of [...drains.keys()].sort((a, b) => steps(b) - steps(a))) {
  const own = Math.min(bottom.get(n) ?? Infinity, n.ground - 1.5);
  bottom.set(n, own);
  const { next } = drains.get(n);
  if (next) {
    bottom.set(next, Math.min(bottom.get(next) ?? Infinity, own - apart(n, next) / 300));
  }
}
const SEWERS = [[90, 200], [240, 300], [700, 450], [1500, 600], [Infinity, 900]];
const wide = (homes) => SEWERS.find(([most]) => homes <= most)[1];
const spot = (n) => [round(n.x), round(n.y)];
const sewers = [];
for (const p of places) {
  const { next, zone } = drains.get(p) ?? {};
  if (next) {
    sewers.push({ from: p.id, to: next.main ? null : next.id, line: [spot(p), spot(next)], zone, mm: wide(homesInto.get(p)), falls: [round(bottom.get(p), 2), round(bottom.get(next), 2)] });
  }
}
/** Streets with a water pipe but no sewer on that way get a short one of their own, to the lower end. */
const has = new Set(sewers.filter((s) => s.to).flatMap((s) => [`${s.from} ${s.to}`, `${s.to} ${s.from}`]));
for (const p of [...water, ...links]) {
  const [a, b] = [byName[p.a], byName[p.b]];
  if (!has.has(`${a.id} ${b.id}`) && north(a) === north(b)) {
    const [high, low] = a.staging || (!b.staging && a.ground >= b.ground) ? [a, b] : [b, a]; // From a tank's corner always away.
    const top = Math.max(high.ground - 1.5, bottom.get(low) + 0.2 + apart(a, b) / 300);
    [`${a.id} ${b.id}`, `${b.id} ${a.id}`].forEach((k) => has.add(k));
    sewers.push({ from: high.id, to: low.id, line: [spot(high), spot(low)], zone: drains.get(low).zone, mm: 200, falls: [round(Math.min(top, high.ground - 0.8), 2), round(bottom.get(low), 2)], short: true });
  }
}
const mains = Object.keys(MAINS).map((zone) => {
  const mine = holes.filter((h) => h.zone === zone);
  return { zone, line: mine.map(spot), mm: wide(homesInto.get(mine.at(-1))), homes: homesInto.get(mine.at(-1)), falls: [round(bottom.get(mine[0]), 2), round(bottom.get(mine.at(-1)), 2)] };
});
const deepest = Math.max(...places.filter((p) => drains.has(p)).map((p) => p.ground - bottom.get(p)));

// ---- what makes a leak likely -------------------------------------------------------------------------------------

/** For each water pipe: metres between it and the sewer beside it, and whether the road was dug up
 *  lately or somebody joined the pipe on their own. */
for (const p of [...water, ...links]) {
  const age = THIS_YEAR - p.year;
  p.gap = round(age > 30 ? between(0.3, 1.2) : age > 18 ? between(0.6, 2.2) : between(1.6, 3.4), 1);
  p.low = Math.min(byName[p.a].ground, byName[p.b].ground) < 5.4;
  const [dug, joined] = [random() < 0.12, random() < (age > 25 ? 0.16 : 0.05)];
  if (dug || p.id === "vidyalaya>gulmohar") {
    p.dug = true;
  }
  if (joined && p.id !== "vidyalaya>gulmohar") {
    p.joined = true;
  }
}

const net = ready({ tanks, places: plain, pipes: water, links });
/** What the calculation recommends for this city: the cheapest new pipes, in the order to build them, with the valves some of them need. */
const better = newPipesAndValves(net, ways);
const city = {
  name: "Motipura", size: SIZE, river: { wide: RIVER_WIDE, lake: LAKE, line: RIVER.map((p) => [round(p.x), round(p.y)]) }, plant: { ...PLANT, ground: ground(PLANT) },
  tanks, places: plain, streets: streets.map((s) => [s.a.id, s.b.id, ...(s.bridge ? ["bridge"] : [])]), pipes: water, links, sewers, mains,
  better: better.pipes.map(({ id, a, b, metres, mm, homes, frees, with: valves }) => ({ id, a, b, metres, mm, homes, frees, ...(valves && { with: valves }) })),
};
const count = (of) => Object.entries(places.reduce((all, p) => ({ ...all, [of(p)]: (all[of(p)] ?? 0) + 1 }), {})).map(([k, v]) => `${k} ${v}`).join(", ");
console.log(`${places.length} places (${count(area)}), ${places.reduce((s, p) => s + p.homes, 0)} homes, ${streets.length} streets, ${water.length} pipes of ${round(water.reduce((s, p) => s + p.metres, 0) / 1000, 1)} km, ${links.length} backup pipes, year ${THIS_YEAR}`);
console.log("widths", JSON.stringify(water.reduce((all, p) => ({ ...all, [p.mm]: (all[p.mm] ?? 0) + 1 }), {})), "missing valves", [...water, ...links].reduce((s, p) => s + p.valves.filter((v) => !v).length, 0));
console.log(`sewers ${sewers.length}, main sewers ${mains.map((m) => `${m.zone} ${m.homes} homes ${m.mm} mm`).join(", ")}; deepest ${deepest.toFixed(1)} m; without a sewer: ${places.filter((p) => !drains.has(p)).map((p) => p.id).join(", ") || "none"}`);
const cuts = water.map((p) => ({ p, cut: cutOff(net, p.id) }));
const fine = cuts.filter(({ cut }) => cut.groups.every((g) => g.best));
console.log(`one pipe closed: ${fine.length} of ${water.length} have another way today; with ${better.pipes.length} new pipes (${better.pipes.reduce((s, p) => s + p.metres, 0)} m) ${water.length - new Set(better.left.map((g) => g.pipe)).size}`);
const kinds = {};
for (const { cut } of cuts) {
  for (const g of cut.groups) {
    const kind = !g.best ? "none" : g.best.later ? "own hour" : g.best.open.length > 1 ? "two pipes" : "one pipe";
    kinds[kind] = (kinds[kind] ?? 0) + 1;
  }
}
console.log("ways", JSON.stringify(kinds), "new:", better.pipes.map((p) => `${p.a}+${p.b} ${p.metres} m ${p.mm} mm (${p.homes} homes)`).join("; "));
console.log("still without:", better.left.map((g) => `${g.pipe} (${g.homes})`).join(", ") || "none");
if (new Set(places.map((p) => p.id)).size !== places.length) {
  throw new Error("Two places have the same id.");
}
writeFileSync(fileURLToPath(new URL("../src/city/city.json", import.meta.url)), `${JSON.stringify(city)}\n`);
writeFileSync(fileURLToPath(new URL("../src/city/drawn.json", import.meta.url)), `${JSON.stringify(packed(fillBlocks(layStreets(city))))}\n`);
