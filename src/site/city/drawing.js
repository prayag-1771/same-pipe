// The same city as a flat drawing, for computers that cannot draw it in 3D fast enough. It answers the same calls as
// CityStage: show, run, ask, look, zoom, turnBy, dispose, and takes the same views.
import { PAINT, css } from "../town/paint.js";
import { freeSpace } from "../town/plates.js";
import { LIT, pipesOf } from "./lit.js";
import { Marks } from "./marks.js";
import { along, lineOf, parts, spotOn } from "./spots.js";

const SVG = "http://www.w3.org/2000/svg";
const draw = (tag, given = {}, ...children) => {
  const node = document.createElementNS(SVG, tag);
  Object.entries(given).forEach(([name, value]) => node.setAttribute(name, value));
  node.append(...children);
  return node;
};
const path = (points, more) => draw("path", { d: points.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(2)} ${p.z.toFixed(2)}`).join(""), ...more });
const round = (points, more) => path(points, { fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round", ...more });

const FILL = { wait: "#cfc9ba", clean: css(PAINT.clean), dirty: css(PAINT.dirty), dry: "#4b565b" };
const DIRTY = css(PAINT.dirty);
const CLEAN = css(PAINT.clean);
const ALARM = css(PAINT.alarm);
/** How far the ground is laid back, so the map looks a little like the model. */
const TILT = 0.82;

export class CityDrawing {
  constructor(holder, plan, { onPick = () => {}, still = false, looking = "whole" } = {}) {
    Object.assign(this, { holder, plan, onPick, still, looking });
    this.svg = draw("svg", { class: "town-drawing city-drawing", "aria-hidden": "true" });
    holder.prepend(this.svg);
    this.world = draw("g");
    this.svg.append(this.world);
    this.marks = new Marks(this.svg, onPick);
    this.look = this.look.bind(this);
    this.build();
    this.eyes = { x: 0, z: 0, size: 1 };
    this.watch = new ResizeObserver(() => this.look(this.looking));
    this.watch.observe(holder);
    this.svg.addEventListener("click", (event) => !this.dragged && this.onPick(event.target.dataset.id ?? null));
    this.svg.addEventListener("pointerover", (event) => this.hover(event.target.dataset.id ?? null));
    this.svg.addEventListener("wheel", (event) => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        this.zoom(Math.exp(-event.deltaY * 0.004));
      }
    }, { passive: false });
    this.hold();
  }

  /** Dragging moves the map. */
  hold() {
    let held = null;
    this.svg.addEventListener("pointerdown", (event) => { held = { x: event.clientX, y: event.clientY, eyes: this.eyes }; this.dragged = false; });
    this.svg.addEventListener("pointermove", (event) => {
      if (held && (this.dragged ||= Math.hypot(event.clientX - held.x, event.clientY - held.y) > 6)) {
        const { eyes } = held;
        this.see({ ...eyes, x: eyes.x - (event.clientX - held.x) / eyes.size, z: eyes.z - (event.clientY - held.y) / (eyes.size * TILT) });
      }
    });
    ["pointerup", "pointerleave"].forEach((name) => this.svg.addEventListener(name, () => { held = null; }));
  }

  build() {
    const { plan, world } = this;
    const layer = (more) => { const g = draw("g", more); world.append(g); return g; };
    const { river } = plan;
    layer().append(path(plan.block, { fill: css(PAINT.ground) }), round(river.line, { stroke: "#79a3b4", "stroke-width": river.half * 2, "stroke-linecap": "butt" }), draw("ellipse", { cx: river.lake.x, cy: river.lake.z, rx: river.lake.rx, ry: river.lake.rz, fill: "#79a3b4" }));
    layer().append(...plan.trees.map((t) => draw("circle", { cx: t.x, cy: t.z, r: t.tree * 0.62, fill: css(PAINT.leaf[0]) })));
    layer({ fill: "#d6cdb9" }).append(...plan.houses.map((h) => draw("rect", { x: -h.w / 2, y: -h.d / 2, width: h.w, height: h.d, transform: `translate(${h.x} ${h.z}) rotate(${(-h.turn * 180) / Math.PI})` })));
    layer().append(...plan.streets.map((s) => round([s.a, s.b], { stroke: css(PAINT.street), "stroke-width": 3 })));
    layer().append(...[...plan.sewers, ...plan.mains].map((s) => round(s.points, { stroke: "#5b4526", "stroke-width": s.radius * 1.7 })));
    const { x, z, w, d } = plan.plant;
    layer().append(draw("rect", { x: x - w / 2, y: z - d / 2, width: w, height: d, rx: 0.4, fill: "#c9cabc" }), ...[-1, 1].map((k) => draw("circle", { cx: x + w / 4, cy: z + k * (d / 4), r: d / 6, fill: "#7b6c42" })));
    const pipes = layer();
    const touch = layer({ stroke: "transparent" });
    this.pipes = new Map(plan.pipes.map((p) => {
      const line = round(p.points, { "stroke-width": p.radius * 2.1 });
      const flow = round(p.points, { class: "run" });
      pipes.append(line, flow);
      touch.append(round([p.from, p.to], { "stroke-width": 2.6, stroke: "transparent", "data-id": p.id }));
      return [p.id, { line, flow }];
    }));
    this.bands = layer();
    const ground = layer();
    this.homes = new Map(plan.places.map((p) => {
      const box = draw("rect", { x: p.x - p.w / 2, y: p.z - p.d / 2, width: p.w, height: p.d, rx: 0.25, stroke: "#fff", "stroke-width": 0.22, "data-id": p.id });
      ground.append(round([p.joint, p], { stroke: "#8b9aa0", "stroke-width": 0.16 }), box);
      return [p.id, box];
    }));
    ground.append(...plan.tanks.flatMap((t) => [draw("circle", { cx: t.x, cy: t.z, r: 1.7, fill: css(PAINT.tower), stroke: CLEAN, "stroke-width": 0.5 })]));
    this.valves = layer();
    this.asked = layer();
    const { edge } = plan;
    this.pale = draw("rect", { class: "pale", x: edge.left - 40, y: edge.back - 40, width: edge.right - edge.left + 80, height: edge.front - edge.back + 80, fill: "#d9e4d6" });
    this.shining = draw("g", { "pointer-events": "none" });
    world.append(this.pale, this.shining);
  }

  show(view) {
    this.view = view;
    for (const [id, { line, flow }] of this.pipes) {
      const f = view.flow.pipes.get(id);
      const dirty = f && f.dirt[1] > 0;
      line.setAttribute("stroke", !f && id.includes("+") ? "#6f9f88" : !f || view.off ? "#a5afb2" : dirty ? DIRTY : CLEAN);
      flow.style.display = f && !view.off ? "" : "none";
      flow.style.animationDirection = f?.back ? "reverse" : "";
    }
    for (const [id, box] of this.homes) {
      box.setAttribute("fill", FILL[view.homes?.get(id)?.state ?? "wait"]);
    }
    this.bands.replaceChildren(...(view.bands ?? []).map((b) => {
      const more = { strip: { "stroke-opacity": 0.45 * (b.strong ?? 1), "stroke-width": b.wide ?? 1.5 }, arrows: { "stroke-width": 1.1, "stroke-dasharray": "1.6 .9", "stroke-linecap": "butt" }, dashes: { "stroke-width": 0.8, "stroke-dasharray": "1 1.1", "stroke-linecap": "butt" }, dots: { "stroke-width": 0.8, "stroke-dasharray": "0 1.4", "stroke-opacity": b.strong ?? 1 } }[b.look];
      return round(lineOf(this.plan, b), { stroke: css(b.colour), class: b.look, ...more });
    }));
    this.valves.replaceChildren(...(view.red ?? []).map((v) => spotOn(this.plan, { valve: v.pipe, at: v.at })).filter(Boolean).map((at) => draw("circle", { cx: at.x, cy: at.z, r: 0.75, fill: ALARM, stroke: "#fff", "stroke-width": 0.25 })));
    if (view.street) {
      const p = parts(this.plan).pipe.get(view.street.pipe);
      const at = along(p.points[1], p.points[2]);
      this.valves.append(draw("circle", { cx: at.x, cy: at.z, r: 1.3, fill: view.street.wet ? "rgba(91,69,38,.55)" : "none", stroke: "#5b4526", "stroke-width": 0.16 }));
    }
    this.write();
    if (this.lit) {
      this.relit?.(this.pointOut(this.lit));
    }
    this.see(this.eyes);
  }

  /** Light up one kind of pipe and pale everything else, or null for the city as it is. Returns what pipesOf() finds. */
  pointOut(kind) {
    const found = kind && this.view ? pipesOf(this.plan, this.view, kind) : null;
    this.lit = kind;
    this.holder.toggleAttribute("data-lit", Boolean(found?.count));
    this.shining.replaceChildren(...(found?.count ? [["#fff", 1.9], [css(LIT[kind]), 1.15]] : []).flatMap(([stroke, wide]) => found.lines.map((points) => round(points, { stroke, "stroke-width": wide }))));
    return found;
  }

  /** A drawing shows the end of each step at once. */
  run() {}

  ask(to, from) {
    const [a, b] = [from, to].map((id) => parts(this.plan).place.get(id));
    if (a && b && !this.still) {
      const arc = draw("path", { class: "arc", pathLength: 1, d: `M${a.x} ${a.z}Q${(a.x + b.x) / 2} ${(a.z + b.z) / 2 - 4} ${b.x} ${b.z}` });
      this.asked.append(arc);
      setTimeout(() => arc.remove(), 2500);
    }
  }

  // ---- looking ----

  look(name) {
    this.looking = name;
    const { plan } = this;
    const [kind, ...rest] = name.split(":");
    const known = parts(plan);
    const spots = rest.join(":").split(",").flatMap((id) => (known.pipe.has(id) ? [known.pipe.get(id).from, known.pipe.get(id).to] : [known.place.get(id) ?? plan.node.get(id)])).filter(Boolean);
    const near = { street: 3, pipe: 8, place: 9, round: 7 }[kind];
    const list = near && spots.length ? spots : plan.block;
    const free = freeSpace(this.holder);
    const side = (axis) => { const all = list.map((p) => p[axis]); return [Math.min(...all) - (near ?? 1), Math.max(...all) + (near ?? 1)]; };
    const [[left, right], [back, front]] = [side("x"), side("z")];
    this.free = free;
    const [z, size] = [(back + front) / 2, Math.min(free.w / (right - left), free.h / ((front - back) * TILT))];
    // As in the model: where there is room to spare, no empty ground below the city.
    const spare = near ? Math.max(0, Math.min(free.h / 2 - ((front - back) / 2) * size * TILT, free.full.height - free.y - (plan.edge.front - z) * size * TILT)) : 0;
    this.see({ x: (left + right) / 2, z: z - spare / (size * TILT), size });
  }

  zoom(by) {
    this.see({ ...this.eyes, size: Math.max(4, Math.min(80, this.eyes.size * by)) });
  }

  turnBy() {}

  see(eyes) {
    this.eyes = eyes;
    const free = this.free ?? freeSpace(this.holder);
    this.world.setAttribute("transform", `translate(${free.x} ${free.y}) scale(${eyes.size} ${eyes.size * TILT}) translate(${-eyes.x} ${-eyes.z})`);
    this.marks.move((p) => ({ x: free.x + (p.x - eyes.x) * eyes.size, y: free.y + (p.z - eyes.z) * eyes.size * TILT }), { atOnce: true });
  }

  // ---- labels ----

  hover(id) {
    if (id !== this.pointed) {
      this.pointed = id;
      this.write();
      this.see(this.eyes);
    }
  }

  write() {
    const list = [...(this.view?.marks ?? [])];
    const id = this.pointed;
    if (id && this.nameOf && !list.some((m) => m.key === id)) {
      list.unshift({ key: id, kind: "building", text: this.nameOf(id), on: parts(this.plan).place.has(id) ? { place: id } : { pipe: id } });
    }
    this.marks.put(list.map((m) => ({ ...m, at: spotOn(this.plan, m.on) })));
  }

  dispose() {
    this.watch.disconnect();
    this.svg.remove();
    this.marks.remove();
  }
}
