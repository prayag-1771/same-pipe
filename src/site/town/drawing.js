// The same town as a light drawing, for computers that cannot draw 3D fast enough. It takes the
// same views and answers the same calls as the 3D stage, and it only works when something changes.
import { shuffledPanes } from "../panes.js";
import { PAINT, css, mix } from "./paint.js";
import { BASE, METRES, halfway, layTown, measure, otherHouses, route, streetDirt } from "./plan.js";
import { Plates, freeSpace, wholeAngle } from "./plates.js";

const DEPTH = 2.5;
/** How far a shadow falls along the ground for each unit of height. */
const SHADOW = { x: 0.42, z: -0.5 };
/** The side of a white thing that faces away from the light, and thin drawn lines. */
const SIDE = "#dbe2e6";
const EDGE = { fill: "none", stroke: css(PAINT.edge), "stroke-width": 0.05, "stroke-linejoin": "round" };

function el(name, attributes = {}, ...children) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attributes)) {
    node.setAttribute(key, String(value));
  }
  node.append(...children.filter(Boolean));
  return node;
}

export class Drawing {
  /** Whether it can fly along the pipe. */
  flies = false;

  /** `holder` is the box to fill; `.town-window` inside it marks where the town should sit. */
  constructor(holder, { still = false, looking = "whole", onPick = () => {}, onClock = () => {} } = {}) {
    Object.assign(this, { holder, still, looking, onClock });
    this.whole = el("g");
    this.arcs = el("g");
    this.svg = el("svg", { class: "town-drawing", "aria-hidden": "true" }, this.whole);
    holder.prepend(this.svg);
    this.plates = new Plates(this.svg);
    const under = (event) => event.target.closest?.("[data-id]")?.dataset.id ?? null;
    this.svg.addEventListener("click", (event) => onPick(under(event)));
    this.svg.addEventListener("pointerover", (event) => this.plates.hover(under(event)));
    this.watch = new ResizeObserver(() => this.view && this.draw());
    this.watch.observe(holder);
  }

  // ---- what to show ---------------------------------------------------------------------

  show(view) {
    const newDay = view.day !== this.view?.day;
    this.view = view;
    this.draw();
    if (newDay && !this.still) {
      this.svg.classList.add("running");
      clearTimeout(this.resting);
      this.resting = setTimeout(() => this.svg.classList.remove("running"), 6000);
    }
    this.onClock(clockTime(Math.max(...view.buildings.map((b) => b.minute))));
  }

  draw() {
    const { view } = this;
    const angle = wholeAngle(freeSpace(this.holder));
    const [yaw, pitch] = [angle.yaw, angle.pitch].map((d) => (d * Math.PI) / 180);
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    this.flatten = Math.sin(pitch);
    this.stand = Math.cos(pitch);
    this.lean = s * this.flatten;
    this.along = c;
    this.at = (x, y, z) => ({ x: x * c - z * s, y: (x * s + z * c) * this.flatten - y * this.stand });
    const near = (p) => p.x * s + p.z * c;

    const plan = layTown(view.buildings, view.feeders);
    this.plan = plan;
    this.houses = new Map(plan.houses.map((h) => {
      const front = { x: h.x + (h.across % 2 ? plan.pane.wide / 2 : 0), z: h.z + h.d / 2 + 0.13 };
      return [h.id, { ...h, front, top: BASE + h.floors * plan.pane.tall }];
    }));
    this.street = streetDirt(view);
    const { place } = view;
    const bad = place.kind === "pipe" ? plan.pipes.find((p) => p.id === place.before) : null;
    this.leak = null;
    if (place.kind === "tank" && this.houses.has(place.before)) {
      const h = this.houses.get(place.before);
      this.leak = { x: h.front.x, y: h.top + 0.75, z: h.z - 0.1, reach: 0.95 };
    } else if (bad) {
      this.leak = { ...halfway(bad.points), y: 0.05, reach: 2.1 };
    }
    const other = bad && place.roads.find((r) => r.from !== bad.from && r.chance >= 0.15 && this.houses.has(r.from));
    this.maybe = other ? { chance: other.chance, points: route(this.houses.get(other.from).joint, this.houses.get(place.before).joint, plan.houses) } : null;
    const centre = this.houses.get(view.circle?.centre);
    this.ring = centre ? { x: centre.x, z: centre.z, radius: view.circle.metres / METRES } : null;

    const standing = [
      ...[...this.houses.values()].map((h) => ({ near: near(h), node: this.house(h) })),
      ...this.others().map((o) => ({ near: near(o), node: this.block(o) })),
      { near: near(plan.tank), node: this.tower() },
    ].sort((a, b) => a.near - b.near).map((thing) => thing.node);
    this.whole.replaceChildren(this.ground(), this.streets(bad), this.circle(), this.otherWay(), el("g", {}, ...standing), this.trouble(), this.arcs);
    this.writePlates();
    this.look(this.looking);
    // From here on, changes of view glide. The first one must not.
    requestAnimationFrame(() => requestAnimationFrame(() => this.svg.classList.add("ready")));
  }

  // ---- shapes ----------------------------------------------------------------------------

  /** A path through spots in the model, each [x, y, z]. */
  path(spots, close = true) {
    return `M${spots.map((p) => { const q = this.at(...p); return `${q.x.toFixed(2)} ${q.y.toFixed(2)}`; }).join("L")}${close ? "Z" : ""}`;
  }

  face(spots, fill) {
    return el("path", { d: this.path(spots), fill });
  }

  line(points, y = 0) {
    return this.path(points.map((p) => [p.x, y, p.z]), false);
  }

  /** An upright drum seen from a little above. */
  drum(x, y, z, r, h, fill, lid) {
    const [low, high, ry] = [this.at(x, y, z), this.at(x, y + h, z), r * this.flatten];
    return el("g", {},
      el("path", { fill, d: `M${low.x - r} ${low.y}A${r} ${ry} 0 0 0 ${low.x + r} ${low.y}L${high.x + r} ${high.y}A${r} ${ry} 0 0 1 ${high.x - r} ${high.y}Z` }),
      el("ellipse", { cx: high.x, cy: high.y, rx: r, ry, fill: lid }));
  }

  ground() {
    const { block, houses, tank } = this.plan;
    const cliffs = block.map((a, i) => ({ a, b: block[(i + 1) % block.length] }))
      .filter(({ a, b }) => (b.z - a.z) * this.lean / this.flatten - (b.x - a.x) * this.along > 0)
      .flatMap(({ a, b }) => {
        const dark = Math.max(0, (b.z - a.z) / Math.hypot(b.x - a.x, b.z - a.z)) * 0.25;
        const band = (high, low, colour) => this.face([[a.x, high, a.z], [b.x, high, b.z], [b.x, low, b.z], [a.x, low, a.z]], mix(colour, PAINT.edge, dark));
        return [band(0, -0.14, 0xa9b5bc), band(-0.14, -0.45, 0xd5dcdf), band(-0.45, -DEPTH, 0xbcc6cb)];
      });
    const plots = houses.map((h) => this.face([[h.x - h.w / 2 - 0.9, 0, h.z - h.d / 2 - 0.9], [h.x + h.w / 2 + 0.9, 0, h.z - h.d / 2 - 0.9], [h.x + h.w / 2 + 0.9, 0, h.joint.z], [h.x - h.w / 2 - 0.9, 0, h.joint.z]], css(PAINT.plot)));
    const shadows = [...this.houses.values()].map((h) => {
      const [l, r, f, b, dx, dz] = [h.x - h.w / 2, h.x + h.w / 2, h.z + h.d / 2, h.z - h.d / 2, SHADOW.x * h.top, SHADOW.z * h.top];
      return this.face([[l, 0, f], [r, 0, f], [r + dx, 0, f + dz], [r + dx, 0, b + dz], [l + dx, 0, b + dz], [l, 0, b]], "rgba(23, 56, 74, .1)");
    });
    const round = this.at(tank.x, 0, tank.z);
    return el("g", {}, ...cliffs, el("path", { d: this.path(block.map((p) => [p.x, 0, p.z])), fill: css(PAINT.ground), stroke: css(PAINT.edge), "stroke-width": 0.05 }),
      ...plots, el("ellipse", { cx: round.x, cy: round.y, rx: 2.6, ry: 2.6 * this.flatten, fill: css(PAINT.plot) }), ...shadows);
  }

  streets(bad) {
    const { pipes, tank } = this.plan;
    const ways = [[{ x: tank.x, z: tank.z }, tank.joint], ...pipes.map((p) => p.points)].map((points) => this.line(points)).join("");
    const stroke = (d, colour, width) => el("path", { d, stroke: colour, "stroke-width": width, class: "way" });
    const water = pipes.flatMap((p) => {
      const half = Math.floor(p.points.length / 2);
      const [before, after] = [p.from === "main" ? 0 : this.street(p.from), this.street(p.id)];
      // Dirt that gets in on this pipe shows from the middle on. Otherwise it is what the pipe was fed.
      const start = p === bad ? before : (before + after) / 2;
      return [stroke(this.line(p.points.slice(0, half + 1)), mix(PAINT.clean, PAINT.dirty, start), 0.78), stroke(this.line(p.points.slice(half)), mix(PAINT.clean, PAINT.dirty, after), 0.78)];
    });
    const spot = bad && this.at(this.leak.x, 0, this.leak.z);
    const across = bad && this.leak.heading + Math.PI / 2;
    const drain = bad && this.view.drain && this.line([-1.9, 1.9].map((d) => ({ x: this.leak.x + 0.9 + Math.cos(across) * d, z: this.leak.z + Math.sin(across) * d })));
    return el("g", {}, stroke(ways, "#b7c2c8", 3.72), stroke(ways, css(PAINT.street), 3.6), stroke(ways, css(PAINT.floor), 1.9),
      bad && el("ellipse", { cx: spot.x, cy: spot.y, rx: 1.85, ry: 1.85 * this.flatten, fill: css(PAINT.floor) }),
      drain && stroke(drain, css(PAINT.drain), 0.6),
      stroke(this.line([{ x: tank.x, z: tank.z }, tank.joint]), css(PAINT.clean), 0.78), ...water,
      el("path", { d: pipes.map((p) => this.line(p.points)).join(""), class: "way run" }));
  }

  house(h) {
    const { x, z, w, d, across, top } = h;
    const { pane } = this.plan;
    const site = this.view.buildings.find((b) => b.id === h.id);
    const [l, r, f, b, rim] = [x - w / 2, x + w / 2, z + d / 2, z - d / 2, top + 0.34];
    const front = (x0, x1, y0, y1, out = 0) => [[x0, y0, f + out], [x1, y0, f + out], [x1, y1, f + out], [x0, y1, f + out]];
    const side = (z0, z1, y0, y1, at = r) => [[at, y0, z0], [at, y0, z1], [at, y1, z1], [at, y1, z0]];
    const flat = (x0, x1, z0, z1, y) => [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]];
    const glass = { quiet: "", clean: "", dirty: "" };
    shuffledPanes(site, this.view.day).forEach((state, i) => {
      const [cx, cy] = [x + ((i % across) - (across - 1) / 2) * pane.wide, BASE + Math.floor(i / across) * pane.tall + 0.44];
      glass[state] += this.path(front(cx - 0.21, cx + 0.21, cy - 0.26, cy + 0.26));
    });
    let floors = "";
    for (let i = 0; i <= h.floors; i += 1) {
      floors += this.path([[l, BASE + i * pane.tall, f], [r, BASE + i * pane.tall, f], [r, BASE + i * pane.tall, b]], false);
    }
    const inTank = this.view.place.kind === "tank" && this.view.place.before === h.id;
    const [sl, sr, sf, sb] = [x - w * 0.31 - 0.55, x - w * 0.31 + 0.55, z - d * 0.2 + 0.47, z - d * 0.2 - 0.47];
    const rise = this.path([[h.joint.x, 0, h.joint.z], [h.front.x, 0, h.front.z], [h.front.x, rim + 0.4, h.front.z], [h.front.x, rim + 0.4, z - 0.1], [h.front.x, top + 0.6, z - 0.1]], false);
    const edges = [front(l, r, 0, rim), side(f, b, 0, rim), flat(l, r, b, f, rim), flat(l + 0.12, r - 0.12, b + 0.12, f - 0.12, rim)].map((spots) => this.path(spots)).join("");
    return el("g", { "data-id": h.id },
      this.face(side(f, b, 0, rim), SIDE), this.face(front(l, r, 0, rim), css(PAINT.wall)), this.face(flat(l, r, b, f, rim), css(PAINT.wall)), this.face(flat(l + 0.12, r - 0.12, b + 0.12, f - 0.12, rim), css(PAINT.slab)),
      el("path", { d: floors, class: "way", stroke: css(PAINT.faint), "stroke-width": 0.05 }),
      ...Object.entries(glass).filter(([, panes]) => panes).map(([state, panes]) => el("path", { d: panes, fill: css(PAINT[state]), class: "glass" })), el("path", { d: edges, ...EDGE }),
      this.face(front(sl, sr, top, top + 0.66, sf - f), css(PAINT.wall)), this.face(side(sf, sb, top, top + 0.66, sr), SIDE), this.face(flat(sl, sr, sb, sf, top + 0.66), css(PAINT.wall)),
      el("path", { d: this.path(front(sl, sr, top, top + 0.66, sf - f)) + this.path(side(sf, sb, top, top + 0.66, sr)) + this.path(flat(sl, sr, sb, sf, top + 0.66)), ...EDGE }),
      this.drum(h.front.x, top + 0.06, z - 0.1, 0.42, 0.56, css(inTank ? PAINT.dirty : PAINT.steel), css(PAINT.slab)),
      el("path", { d: rise, class: "way", stroke: mix(PAINT.clean, PAINT.dirty, this.street(h.id)), "stroke-width": 0.18 }));
  }

  tower() {
    const { tank } = this.plan;
    const high = 5.2;
    const spot = this.at(tank.x, 0, tank.z);
    const y = (up) => spot.y - up * this.stand;
    const round = (r, up, more) => el("ellipse", { cx: spot.x, cy: y(up), rx: r, ry: r * this.flatten, ...more });
    const legs = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (i / 8) * Math.PI * 2 + 0.2).map((a) => {
      const foot = [tank.x + Math.cos(a) * 1.25, tank.z + Math.sin(a) * 1.25];
      return this.path([[foot[0], 0, foot[1]], [foot[0], high, foot[1]]], false);
    }).join("");
    const bowl = `M${spot.x - 2.05} ${y(high + 0.75)}L${spot.x - 1.3} ${y(high - 0.1)}A1.3 ${1.3 * this.flatten} 0 0 0 ${spot.x + 1.3} ${y(high - 0.1)}L${spot.x + 2.05} ${y(high + 0.75)}Z`;
    const line = { stroke: css(PAINT.edge), "stroke-width": 0.05 };
    return el("g", {}, el("path", { d: `M${spot.x} ${y(high - 0.1)}V${spot.y}`, class: "way", stroke: css(PAINT.clean), "stroke-width": 0.5 }),
      el("path", { d: legs, class: "way", stroke: css(PAINT.faint), "stroke-width": 0.2 }), ...[1.6, 3.4].map((up) => round(1.25, up, { fill: "none", stroke: css(PAINT.faint), "stroke-width": 0.13 })),
      el("path", { d: bowl, fill: SIDE, ...line }), this.drum(tank.x, high + 0.75, tank.z, 2.05, 1.2, css(PAINT.wall), css(PAINT.wall)),
      round(2.05, high + 1.95, { fill: css(PAINT.wall), ...line }), round(0.7, high + 2.45, { fill: css(PAINT.wall), ...line }));
  }

  /** The low houses around. Worked out again only when a street or a building has moved. */
  others() {
    const { houses, pipes, tank } = this.plan;
    const shape = JSON.stringify([houses.map((h) => [h.x, h.z, h.w]), pipes.map((p) => [p.id, p.from])]);
    if (shape !== this.known) {
      this.known = shape;
      const near = [tank, tank.joint, ...pipes.flatMap((p) => p.points), ...houses.flatMap((h) => [h.joint, { x: h.x, z: h.z + h.d / 2 + 1 }])];
      this.around = otherHouses(this.plan, (x, z) => near.reduce((least, p) => Math.min(least, Math.hypot(p.x - x, p.z - z)), 99));
    }
    return this.around;
  }

  block({ x, z, w, d, h }) {
    const [l, r, f, b] = [x - w / 2, x + w / 2, z + d / 2, z - d / 2];
    const faces = [[[r, 0, f], [r, 0, b], [r, h, b], [r, h, f]], [[l, 0, f], [r, 0, f], [r, h, f], [l, h, f]], [[l, h, b], [r, h, b], [r, h, f], [l, h, f]]];
    return el("g", {}, ...faces.map((spots, i) => el("path", { d: this.path(spots), fill: i ? css(PAINT.context) : SIDE, stroke: css(PAINT.faint), "stroke-width": 0.04 })));
  }

  circle() {
    if (!this.ring) {
      return null;
    }
    const { x, z, radius } = this.ring;
    const spot = this.at(x, 0, z);
    return el("ellipse", { cx: spot.x, cy: spot.y, rx: radius, ry: radius * this.flatten, class: "circle" });
  }

  /** The other pipe it could be: a dashed line along the street. */
  otherWay() {
    return this.maybe && el("path", { d: this.line(this.maybe.points), class: "way", stroke: css(PAINT.alarm), "stroke-width": 0.17, "stroke-dasharray": ".46 .34", "stroke-linecap": "butt" });
  }

  trouble() {
    if (!this.leak) {
      return null;
    }
    const spot = this.at(this.leak.x, this.leak.y, this.leak.z);
    const ring = (kind) => el("ellipse", { cx: spot.x, cy: spot.y, rx: this.leak.reach, ry: this.leak.reach * this.flatten, class: kind });
    return el("g", {}, ring("mark"), this.still ? null : ring("mark wide"));
  }

  // ---- looking and naming ----------------------------------------------------------------

  /** The spots each view must fit. */
  aim(name) {
    const around = (p, x, up, z) => [[-x, -0.4, z], [x, -0.4, z], [-x, up, -z], [x, up, -z]].map(([dx, y, dz]) => [p.x + dx, y, p.z + dz]);
    const me = this.houses.get(this.view.me);
    if (name === "leak" && this.leak) {
      return around(this.leak, 8, this.leak.y + 4.5, 6);
    }
    if (name === "home" && me) {
      return around(me, me.w / 2 + 3, me.h + 2.4, me.d / 2 + 3);
    }
    const { block, tank } = this.plan;
    const { ring } = this;
    return [
      ...block.flatMap((p) => [[p.x, 0, p.z], [p.x, -DEPTH, p.z]]), [tank.x - 2, 8.4, tank.z], [tank.x + 2, 8.4, tank.z],
      ...[...this.houses.values()].flatMap((h) => [[h.x - h.w / 2, h.top + 2, h.z], [h.x + h.w / 2, h.top + 2, h.z]]),
      ...(ring ? [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([i, k]) => [ring.x + i * ring.radius, 0, ring.z + k * ring.radius]) : []),
    ];
  }

  look(name = this.looking) {
    this.looking = name;
    if (!this.plan) {
      return;
    }
    const free = freeSpace(this.holder);
    const seen = this.aim(name).map((p) => this.at(...p));
    const [xs, ys] = [seen.map((p) => p.x), seen.map((p) => p.y)];
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const size = Math.min(free.w / (right - left), free.h / (bottom - top));
    const x = free.x - (size * (left + right)) / 2;
    const y = free.y - (size * (top + bottom)) / 2;
    this.whole.style.transform = `translate(${x}px, ${y}px) scale(${size})`;
    this.plates.move((p) => { const q = this.at(p.x, p.y, p.z); return { x: x + size * q.x, y: y + size * q.y }; }, { atOnce: true });
  }

  writePlates() {
    const { leak, ring } = this;
    const spots = Object.fromEntries([...this.houses.values()].map((h) => [h.id, { x: h.x, y: h.top + 0.3, z: h.z }]));
    spots.leak = leak && { x: leak.x, y: leak.y, z: leak.z };
    spots.maybe = this.maybe && { ...halfway(this.maybe.points), y: 0.05 };
    spots.tank = { x: this.plan.tank.x, y: 7.7, z: this.plan.tank.z };
    spots.ring = ring && { x: ring.x, y: 0.1, z: ring.z + ring.radius };
    this.plates.lay(this.view);
    this.plates.write(this.view, spots, this.maybe?.chance);
  }

  // ---- things that happen ----------------------------------------------------------------

  /** One building's website asks another: a line goes there and fades. */
  ask(to, from = this.view?.me) {
    const [a, b] = [this.houses?.get(from), this.houses?.get(to)];
    if (!a || !b || a === b || this.still) {
      return;
    }
    const far = Math.hypot(a.x - b.x, a.z - b.z);
    const [start, middle, end] = [[a.x, a.top + 1.1, a.z], [(a.x + b.x) / 2, Math.max(a.top, b.top) + 4 + far * 0.24, (a.z + b.z) / 2], [b.x, b.top + 1.1, b.z]].map((p) => this.at(...p));
    const arc = el("path", { d: `M${start.x} ${start.y}Q${middle.x} ${middle.y} ${end.x} ${end.y}`, pathLength: 1, class: "arc" });
    arc.addEventListener("animationend", (event) => event.animationName === "arc-gone" && arc.remove());
    this.arcs.append(arc);
  }

  /** The message reaches every home: the building's windows darken once. */
  ping(id = this.view?.me) {
    const house = this.svg.querySelector(`[data-id="${CSS.escape(id ?? "")}"]`);
    house?.classList.add("ping");
    setTimeout(() => house?.classList.remove("ping"), 1500);
  }

  follow(done = () => {}) {
    done();
  }

  dispose() {
    this.watch.disconnect();
    this.svg.remove();
    this.plates.remove();
  }
}

function clockTime(minute) {
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
}
