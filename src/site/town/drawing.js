// The same town as a light drawing, for computers that cannot draw 3D fast enough. It takes the
// same views and answers the same calls as the 3D stage, and it only works when something changes.
import { shuffledPanes } from "../panes.js";
import { PAINT, PLASTER, coatOf, css, mix } from "./paint.js";
import { BASE, LINE, METRES, cloudAt, cloudSpots, halfway, layTown, leaking, otherHouses, pipeBetween, route, shutValves, streetDirt, treeSpots } from "./plan.js";
import { Plates, freeSpace, wholeAngle } from "./plates.js";

const DEPTH = 3.2;
/** How far a shadow falls along the ground for each unit of height. */
const SHADOW = { x: 0.5, z: -0.64 };
const shade = (colour, t = 0.3) => mix(colour, 0x101c24, t);
/** The side of a building that faces away from the light. */
const SIDE = "#8a8a85";
const CAST = "rgba(6, 14, 19, .32)";
/** A pipe without water, and a backup pipe that waits. */
const EMPTY = "#a3adb0", WAITS = "#6f9f88";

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
    this.plates = new Plates(this.svg, onPick);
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
    this.run();
  }

  /** The drawing has no moving clock: it shows the morning when the water has reached everybody. */
  run() {
    this.onClock(clockTime(Math.max(...this.view.buildings.map((b) => b.minute))));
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

    const plan = layTown(view.buildings.map((b) => ({ ...b, colour: coatOf(b.id) })), view.feeders, view);
    this.plan = plan;
    this.houses = new Map(plan.houses.map((h) => {
      const front = { x: h.x + (h.across % 2 ? plan.pane.wide / 2 : 0), z: h.z + h.d / 2 + 0.13 };
      return [h.id, { ...h, front, top: BASE + h.floors * plan.pane.tall }];
    }));
    this.street = streetDirt(view);
    const { place } = view;
    const bad = leaking(plan, view);
    this.leak = null;
    if (place.kind === "tank" && this.houses.has(place.before)) {
      const h = this.houses.get(place.before);
      this.leak = { x: h.front.x, y: h.top + 0.75, z: h.z - 0.1 };
    } else if (bad) {
      this.leak = { ...halfway(bad.points), y: 0.1 };
    }
    const other = bad && place.roads.find((r) => (r.from !== bad.from || (r.to ?? place.before) !== place.before) && r.chance >= 0.15 && this.houses.has(r.from));
    this.maybe = other ? { chance: other.chance, points: route(this.houses.get(other.from).joint, (this.houses.get(other.to) ?? this.houses.get(place.before)).joint, plan.houses) } : null;
    const centre = this.houses.get(view.circle?.centre);
    this.ring = centre ? { x: centre.x, z: centre.z, radius: view.circle.metres / METRES } : null;

    const standing = [
      ...[...this.houses.values()].map((h) => ({ near: near(h), node: this.house(h) })),
      ...this.around().others.map((o) => ({ near: near(o), node: this.block(o) })), ...this.around().trees.map((t) => ({ near: near(t), node: this.tree(t) })),
      { near: near(plan.tank), node: this.tower() },
    ].sort((a, b) => a.near - b.near).map((thing) => thing.node);
    this.whole.replaceChildren(...cloudSpots(plan).map((c) => this.cloud(c, cloudAt(c, plan.edge, 0))), this.ground(), this.streets(bad), this.circle(), this.otherWay(), el("g", {}, ...standing), this.trouble(), this.arcs);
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
        const dark = Math.max(0, (b.z - a.z) / Math.hypot(b.x - a.x, b.z - a.z)) * 0.4;
        const band = (high, low, colour) => this.face([[a.x, high, a.z], [b.x, high, b.z], [b.x, low, b.z], [a.x, low, a.z]], shade(colour, dark));
        return [band(0, -0.14, 0x5a666c), band(-0.14, -0.4, 0x9c8468), band(-0.4, -1.5, 0x81513a), band(-1.5, -2.5, 0x643d2d), band(-2.5, -DEPTH, 0x4b2f25)];
      });
    const plots = houses.map((h) => this.face([[h.x - h.w / 2 - 1.1, 0, h.z - h.d / 2 - 0.9], [h.x + h.w / 2 + 1.1, 0, h.z - h.d / 2 - 0.9], [h.x + h.w / 2 + 1.1, 0, h.joint.z], [h.x - h.w / 2 - 1.1, 0, h.joint.z]], css(PAINT.plot)));
    const shadows = [...this.houses.values()].map((h) => {
      const [l, r, f, b, dx, dz] = [h.x - h.w / 2, h.x + h.w / 2, h.z + h.d / 2, h.z - h.d / 2, SHADOW.x * h.top, SHADOW.z * h.top];
      return this.face([[l, 0, f], [r, 0, f], [r + dx, 0, f + dz], [r + dx, 0, b + dz], [l + dx, 0, b + dz], [l, 0, b]], CAST);
    });
    const round = this.at(tank.x, 0, tank.z);
    return el("g", {}, ...cliffs, this.face(block.map((p) => [p.x, 0, p.z]), "#475c45"),
      ...plots, el("ellipse", { cx: round.x, cy: round.y, rx: 3, ry: 3 * this.flatten, fill: css(PAINT.plot) }), ...shadows);
  }

  streets(bad) {
    const { pipes, still, tank } = this.plan;
    const dry = (p) => p.shut || this.view.buildings.find((b) => b.id === p.id).dry;
    const ways = [[{ x: tank.x, z: tank.z }, tank.joint], ...[...pipes, ...still].map((p) => p.points)].map((points) => this.line(points)).join("");
    const stroke = (d, colour, width) => el("path", { d, stroke: colour, "stroke-width": width, class: "way" });
    const water = pipes.flatMap((p) => {
      if (dry(p)) {
        return [stroke(this.line(p.points), EMPTY, 0.78)];
      }
      const half = Math.floor(p.points.length / 2);
      const [before, after] = [p.from === "main" ? 0 : this.street(p.from), this.street(p.id)];
      // Dirt that gets in on this pipe shows from the middle on. Otherwise it is what the pipe was fed.
      const start = p === bad ? before : (before + after) / 2;
      return [stroke(this.line(p.points.slice(0, half + 1)), mix(PAINT.clean, PAINT.dirty, start), 0.78), stroke(this.line(p.points.slice(half)), mix(PAINT.clean, PAINT.dirty, after), 0.78)];
    });
    const spot = bad && this.at(this.leak.x, 0, this.leak.z);
    const across = bad && this.leak.heading + Math.PI / 2;
    const drain = bad && this.view.drain && this.line([-1.9, 1.9].map((d) => ({ x: this.leak.x + 0.9 + Math.cos(across) * d, z: this.leak.z + Math.sin(across) * d })));
    return el("g", {}, stroke(ways, css(PAINT.kerb), 4.2), stroke(ways, css(PAINT.street), 3.6), stroke(ways, "#5a3020", 1.9),
      bad && el("ellipse", { cx: spot.x, cy: spot.y, rx: 2, ry: 2 * this.flatten, fill: "#43241a" }),
      drain && stroke(drain, "#6a7a72", 0.95), drain && stroke(drain, "#8a5a1e", 0.4),
      stroke(this.line([{ x: tank.x, z: tank.z }, tank.joint]), css(PAINT.clean), 0.78), ...still.map((p) => stroke(this.line(p.points), p.shut ? EMPTY : WAITS, 0.78)), ...water,
      el("path", { d: pipes.filter((p) => !dry(p)).map((p) => this.line(p.points)).join(""), class: "way run" }), ...shutValves(this.plan).map((p) => this.redWheel(p)));
  }

  /** A closed valve in the street. */
  redWheel({ x, z }) {
    const { x: cx, y: cy } = this.at(x, 0.2, z);
    const [rx, ry] = [0.72, 0.72 * this.flatten];
    return el("g", { class: "way", stroke: css(PAINT.alarm), "stroke-width": 0.26 }, el("ellipse", { cx, cy, rx, ry, fill: "rgba(255, 255, 255, .55)" }), el("path", { d: `M${cx - rx} ${cy}H${cx + rx}M${cx} ${cy - ry}V${cy + ry}` }));
  }

  house(h) {
    const { x, z, w, d, across, top } = h;
    const { pane } = this.plan;
    const site = this.view.buildings.find((b) => b.id === h.id);
    const own = Number.parseInt(h.colour.slice(1), 16);
    const [l, r, f, b, rim] = [x - w / 2, x + w / 2, z + d / 2, z - d / 2, top + 0.5];
    const front = (x0, x1, y0, y1, out = 0) => [[x0, y0, f + out], [x1, y0, f + out], [x1, y1, f + out], [x0, y1, f + out]];
    const side = (z0, z1, y0, y1, at = r) => [[at, y0, z0], [at, y0, z1], [at, y1, z1], [at, y1, z0]];
    const flat = (x0, x1, z0, z1, y) => [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]];
    const glass = { quiet: "", clean: "", dirty: "" };
    let frames = "";
    shuffledPanes(site, this.view.day).forEach((state, i) => {
      const [cx, cy] = [x + ((i % across) - (across - 1) / 2) * pane.wide, BASE + Math.floor(i / across) * pane.tall + 0.46];
      frames += this.path(front(cx - 0.26, cx + 0.26, cy - 0.32, cy + 0.31));
      glass[state] += this.path(front(cx - 0.2, cx + 0.2, cy - 0.25, cy + 0.25));
    });
    let floors = "";
    for (let i = 1; i <= h.floors; i += 1) {
      floors += this.path([[l, BASE + i * pane.tall, f], [r, BASE + i * pane.tall, f], [r, BASE + i * pane.tall, b]], false);
    }
    const inTank = this.view.place.kind === "tank" && this.view.place.before === h.id;
    const stairs = { x: x - w * 0.31, z: z - d * 0.2 };
    const [sl, sr, sf, sb] = [stairs.x - 0.55, stairs.x + 0.55, stairs.z + 0.47, stairs.z - 0.47];
    const wide = Math.max(w * 0.96, 3.4);
    const word = this.at(x, top + 0.14, f + 0.33);
    const letters = Math.min(0.46, (wide * 0.92) / (site.board.length * 0.5));
    const valve = [h.front.x, 1.02, h.front.z];
    const low = this.path([[h.joint.x, 0, h.joint.z], [h.front.x, 0, h.front.z], valve], false);
    const high = this.path([valve, [h.front.x, rim + 0.4, h.front.z], [h.front.x, rim + 0.4, z - 0.1], [h.front.x, top + 0.7, z - 0.1]], false);
    const water = site.dry ? EMPTY : mix(PAINT.clean, PAINT.dirty, this.street(h.id));
    // Until it is washed, the tank keeps the dirty water of the day before.
    const old = site.was >= 0.5;
    const wheel = this.at(...valve);
    const [drum, lid] = site.shut && !old ? ["#2f86b8", "#5aa9d3"] : old || inTank || this.street(h.id) >= 0.5 ? ["#9a6322", "#b77c36"] : [css(PAINT.drum), "#36424a"];
    return el("g", { "data-id": h.id },
      this.face(side(f, b, 0, rim), SIDE), this.face(side(z - d * 0.05, z - d * 0.31, BASE, rim), shade(own, 0.25)), this.face(side(f, b, 0, BASE), shade(own, 0.25)),
      this.face(front(l, r, 0, rim), css(PAINT.wall)), this.face(front(l, r, 0, BASE), h.colour),
      el("path", { d: floors, class: "way", stroke: css(PAINT.slab), "stroke-width": 0.07 }),
      el("path", { d: frames, fill: css(PAINT.dark) }), ...Object.entries(glass).filter(([, d2]) => d2).map(([state, d2]) => el("path", { d: d2, fill: css(PAINT[state]), class: "glass" })),
      this.face(flat(l, r, b, f, rim), css(PAINT.slab)), this.face(flat(l + 0.16, r - 0.16, b + 0.16, f - 0.16, rim), "#a5a59d"),
      this.face(front(sl, sr, top, top + 0.75, sf - f), css(PAINT.wall)), this.face(side(sf, sb, top, top + 0.75, sr), SIDE), this.face(flat(sl - 0.07, sr + 0.07, sb - 0.07, sf + 0.07, top + 0.78), h.colour),
      this.drum(h.front.x, top + 0.06, z - 0.1, 0.44, 0.62, drum, lid),
      el("path", { d: low, class: "way", stroke: water, "stroke-width": 0.2 }), el("path", { d: high, class: "way", stroke: site.shut ? "#8b9aa0" : water, "stroke-width": 0.2 }),
      el("circle", { cx: wheel.x, cy: wheel.y, r: 0.34, fill: "none", stroke: css(site.shut ? PAINT.alarm : PAINT.band), "stroke-width": 0.15 }),
      this.face(front(x - wide / 2 - 0.06, x + wide / 2 + 0.06, top - 0.04, top + 0.64, 0.3), css(PAINT.slab)), this.face(front(x - wide / 2, x + wide / 2, top + 0.02, top + 0.58, 0.33), h.colour),
      el("text", { transform: `matrix(${this.along.toFixed(4)} ${this.lean.toFixed(4)} 0 ${this.stand.toFixed(4)} ${word.x.toFixed(2)} ${word.y.toFixed(2)})`, "font-size": letters.toFixed(2) }, site.board));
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
    return el("g", {}, el("ellipse", { cx: spot.x + 1.5, cy: spot.y - 0.9, rx: 2.4, ry: 1.3, fill: CAST }),
      el("path", { d: `M${spot.x} ${y(high - 0.1)}V${spot.y}`, class: "way", stroke: css(PAINT.clean), "stroke-width": 0.56 }),
      el("path", { d: legs, class: "way", stroke: css(PAINT.tower), "stroke-width": 0.24 }), ...[1.6, 3.4].map((up) => round(1.25, up, { fill: "none", stroke: css(PAINT.slab), "stroke-width": 0.18 })),
      el("path", { d: bowl, fill: "#bdbbb2" }), this.drum(tank.x, high + 0.75, tank.z, 2.05, 1.2, css(PAINT.band), css(PAINT.tower)),
      round(2.16, high + 2.02, { fill: "#d2cfc5" }), round(1.5, high + 2.4, { fill: css(PAINT.tower) }), round(0.7, high + 2.6, { fill: "#f1eee6" }), this.drum(tank.x, high + 2.62, tank.z, 0.22, 0.26, css(PAINT.band), "#4d8cb0"),
      el("text", { x: spot.x, y: y(high + 1.16) + 2.05 * this.flatten, "font-size": 0.68 }, this.view.town.toUpperCase()));
  }

  /** The low houses and the trees. Worked out again only when a street or a building has moved. */
  around() {
    const { houses, pipes, still, tank } = this.plan;
    const shape = JSON.stringify([houses.map((h) => [h.x, h.z, h.w]), [...pipes, ...still].map((p) => [p.id, p.from])]);
    if (shape !== this.grown) {
      this.grown = shape;
      const near = [tank, tank.joint, ...[...pipes, ...still].flatMap((p) => p.points), ...houses.flatMap((h) => [h.joint, { x: h.x, z: h.z + h.d / 2 + 1 }])];
      const gapAt = (x, z) => near.reduce((least, p) => Math.min(least, Math.hypot(p.x - x, p.z - z)), 99);
      const others = otherHouses(this.plan, gapAt);
      this.quarter = { others: others.map((o, i) => ({ ...o, plaster: PLASTER[i % PLASTER.length] })), trees: treeSpots(this.plan, gapAt, others) };
    }
    return this.quarter;
  }

  block({ x, z, w, d, h, plaster }) {
    const [l, r, f, b] = [x - w / 2, x + w / 2, z + d / 2, z - d / 2];
    return el("g", {}, this.face([[r, 0, f], [r, 0, b], [r, h, b], [r, h, f]], shade(plaster, 0.45)), this.face([[l, 0, f], [r, 0, f], [r, h, f], [l, h, f]], shade(plaster, 0.12)), this.face([[l, h, b], [r, h, b], [r, h, f], [l, h, f]], css(plaster)));
  }

  tree({ x, z, tall, size, turn }) {
    const foot = this.at(x, 0, z);
    const middle = this.at(x, tall ? 0.4 + size * 1.7 : 0.5 + size * 0.8, z);
    const [rx, ry] = tall ? [size * 0.52, size * 1.62] : [size * 0.9, size * 0.86];
    const leaf = PAINT.leaf[Math.floor(turn * 7) % 3];
    return el("g", {}, el("ellipse", { cx: foot.x + size * 0.5, cy: foot.y - size * 0.2, rx: size, ry: size * 0.5, fill: CAST }),
      el("path", { d: `M${foot.x} ${foot.y}L${middle.x} ${middle.y}`, class: "way", stroke: css(PAINT.trunk), "stroke-width": 0.16 }),
      el("ellipse", { cx: middle.x, cy: middle.y, rx, ry, fill: css(leaf) }), el("ellipse", { cx: middle.x - rx * 0.26, cy: middle.y - ry * 0.28, rx: rx * 0.6, ry: ry * 0.6, fill: "rgba(150, 190, 150, .24)" }));
  }

  /** One cloud, hanging still: its drops and lines, then the shaded puffs, and the lit ones a little higher. */
  cloud(cloud, { x, y, z }) {
    const { puffs, drops, lines } = cloud;
    const round = (p, up, size, fill) => {
      const q = this.at(x + p.x, y + p.r * up, z + p.z);
      return el("circle", { cx: q.x, cy: q.y, r: p.r * size, fill });
    };
    const drop = (d) => {
      const q = this.at(x + d.x, y - d.below, z + d.z);
      return el("path", { transform: `translate(${q.x} ${q.y}) scale(0.8)`, d: "M0-.75C.16-.4.42-.1.42.16a.42.42 0 1 1-.84 0C-.42-.1-.16-.4 0-.75Z", fill: css(PAINT.clean) });
    };
    const line = (s) => {
      const q = this.at(x + s.x, y - s.below, z + s.z);
      const [dx, dy] = [Math.sin(LINE.lean) * LINE.long / 2, Math.cos(LINE.lean) * LINE.long / 2];
      return el("path", { d: `M${q.x + dx} ${q.y - dy}L${q.x - dx} ${q.y + dy}`, class: "way", stroke: css(PAINT.clean), "stroke-width": LINE.thick * 2 });
    };
    return el("g", {}, ...drops.map(drop), ...lines.map(line), ...puffs.map((p) => round(p, 0.2, 0.9, mix(PAINT.cloud, PAINT.rain, 0.75))), ...puffs.map((p) => round(p, 0.45, 0.82, css(PAINT.cloud))));
  }

  circle() {
    if (!this.ring) {
      return null;
    }
    const { x, z, radius } = this.ring;
    const spot = this.at(x, 0, z);
    return el("ellipse", { cx: spot.x, cy: spot.y, rx: radius, ry: radius * this.flatten, class: "circle" });
  }

  /** The other pipe it could be: a dotted line along the street. */
  otherWay() {
    return this.maybe && el("path", { d: this.line(this.maybe.points), class: "way", stroke: css(PAINT.alarm), "stroke-width": 0.46, "stroke-dasharray": "0 .86" });
  }

  trouble() {
    if (!this.leak) {
      return null;
    }
    const spot = this.at(this.leak.x, this.leak.y, this.leak.z);
    const wave = (kind) => el("ellipse", { cx: spot.x, cy: spot.y, rx: 2.7, ry: 2.7 * this.flatten, class: `wave ${kind}` });
    return el("g", {}, wave("first"), wave("second"),
      el("path", { transform: `translate(${spot.x} ${spot.y})`, class: "pin", d: "M0 0C-.2-.55-.66-1-.66-1.62a.66.66 0 1 1 1.32 0C.66-1 .2-.55 0 0Z" }), el("circle", { cx: spot.x, cy: spot.y - 1.62, r: 0.24, fill: "#ffd9d3" }));
  }

  // ---- looking and naming ----------------------------------------------------------------

  /** The spots each view must fit. */
  aim(name) {
    const around = (p, x, up, z) => [[-x, -0.4, z], [x, -0.4, z], [-x, up, -z], [x, up, -z]].map(([dx, y, dz]) => [p.x + dx, y, p.z + dz]);
    const me = this.houses.get(this.view.me);
    if (name === "leak" && this.leak) {
      return around(this.leak, 8, this.leak.y + 4.5, 6);
    }
    if (name.startsWith("pipe:")) {
      const [from, to] = name.slice(5).split(">");
      return pipeBetween(this.plan, { from, to }).points.flatMap((p) => [[p.x - 2, -0.4, p.z], [p.x + 2, 5, p.z]]);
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
    const spots = Object.fromEntries([...this.houses.values()].map((h) => [h.id, { x: h.x, y: h.top + 1.3, z: h.z }]));
    spots.leak = leak && { x: leak.x, y: leak.y + 2.9, z: leak.z };
    spots.maybe = this.maybe && { ...halfway(this.maybe.points), y: 0.5 };
    spots.tank = { x: this.plan.tank.x, y: 8.2, z: this.plan.tank.z };
    spots.ring = ring && { x: ring.x, y: 0.3, z: ring.z + ring.radius };
    const { round, closed } = this.view;
    const middle = (p) => p && { ...halfway(p.points), y: 0.6 };
    spots.round = round && middle(pipeBetween(this.plan, round));
    spots.cut = middle(closed.map((p) => pipeBetween(this.plan, p)).find((p) => p && p !== leaking(this.plan, this.view)));
    this.plates.lay(this.view);
    this.plates.write(this.view, spots, this.maybe?.chance);
  }

  // ---- things that happen ----------------------------------------------------------------

  /** One building's website asks another: a line of light goes there and fades. */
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

  /** The message reaches every home: the building's windows light up once. */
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
