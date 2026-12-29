// The live model of the big city. It shows one step at a time: where the water runs, which homes say it is dirty,
// which valves are closed, which way round the water takes, and what lies under the street where sewage gets in.
import { gsap } from "gsap";
import * as THREE from "three";
import { seeded } from "../../core/pipe.js";
import { BLOCK, Parts, clouds, painted, table, tower } from "../town/model.js";
import { PAINT } from "../town/paint.js";
import { freeSpace } from "../town/plates.js";
import { tubes, waterMaterial } from "../town/water.js";
import { FOV, Viewer, arc, ease, radians, rounded } from "../viewer.js";
import { LIT, pipesOf } from "./lit.js";
import { Marks } from "./marks.js";
import { bridges, buildings, cityGround, cityTrees, corners, smallHouses, streetValves, treatment } from "./model.js";
import { band, bandMaterial, litLines, paleness, rainfall, sewerMaterial } from "./paint.js";
import { SEWER_Y, SIDE, WATER_Y } from "./plan.js";
import { ASIDE, along, lineOf, openSide, spotOn } from "./spots.js";

/** Where the front of the water stands before it starts, and for water that has been there all along. */
const BEHIND = -8;
const LONG_AGO = -400;
const NEVER = 1e6;
/** How wide a street is opened to look at both pipes. */
const PIT = 2.7;
/** How far around it small houses and trees step aside. */
/** How a building looks for each state of its water: the plate around it, its roof, its windows. */
const LOOK = {
  wait: [PAINT.plot, PAINT.slab, PAINT.quiet],
  clean: [0x8fc3dd, 0xcbdde2, PAINT.clean],
  dirty: [0xd0851f, 0xdb9a45, PAINT.dirty],
  dry: [0x4b565b, 0x7b868a, 0x2d383d],
};
const WHEEL = { open: PAINT.band, shut: PAINT.alarm, spare: 0x4f8a70 };
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const reversed = (list) => [...list].reverse();

export class CityStage extends Viewer {
  /** `holder` is the box to fill; `.town-window` inside it marks where the city should sit. `plan` is layCity(). */
  constructor(holder, plan, options) {
    super(holder, options);
    this.camera.near = 4;
    this.camera.far = 900;
    this.marks = new Marks(this.canvas, this.onPick);
    this.water = { front: BEHIND, open: -4, pit: 0, wet: 0, rain: 0 };
    this.arcs = new Set();
    this.build(plan);
  }

  // ---- the city itself, made once ----------------------------------------------------------------

  build(plan) {
    const small = this.holder.clientWidth < 700;
    this.town = new THREE.Group();
    this.scene.add(this.town);
    const coat = painted();
    this.earth = cityGround(plan, { fine: small ? 11 : 16 });
    this.homes = buildings(plan, coat);
    this.plant = treatment(plan, coat);
    this.valves = streetValves(plan);
    this.town.add(this.earth.group, bridges(plan, coat), this.homes.group, this.plant.group, this.valves.group, corners(plan), table(plan));
    const filling = [smallHouses(plan), cityTrees(plan)];
    this.town.add(...filling);
    this.filling = filling.flatMap((g) => g.children);
    const made = tower(plan.name, coat);
    this.sides = new Map(); // From which side a street is shown close up.
    this.towers = new Map(plan.tanks.map((t) => {
      const group = made.group.clone();
      group.position.set(t.x, 0, t.z);
      this.town.add(group);
      return [t.id, { ...t, mouth: made.mouth, top: made.top }];
    }));
    const line = (points, y, radius) => rounded(points.map((p) => new THREE.Vector3(p.x, p.y ?? y, p.z)), radius, 0.55);
    // Sewers never change, so they are laid once.
    this.sewers = new THREE.Mesh(tubes([...plan.sewers, ...plan.mains].map((s) => ({ points: line(s.points, SEWER_Y, 0.9), start: 0, radius: s.radius, round: 14, dirt: () => (s.main ? 0.5 : 0.2) }))), sewerMaterial());
    this.pipes = new THREE.Mesh(new THREE.BufferGeometry(), waterMaterial());
    this.pipes.material.side = THREE.BackSide; // tubes() turns its faces inwards. Here a crack sits on the outside.
    this.sewers.castShadow = true;
    this.pipes.castShadow = true;
    this.pipes.frustumCulled = false;
    this.lines = new Map(plan.pipes.map((p) => [p.id, line(p.points, WATER_Y, 0.9)]));
    this.pipe = new Map(plan.pipes.map((p) => [p.id, p]));
    this.places = new Map(plan.places.map((p, owner) => [p.id, { ...p, owner, top: this.homes.tops.get(p.id), service: line(this.serviceOf(p), 0, 0.2), want: { state: "wait", share: 0 }, shown: "" }]));
    // Which windows, roofs and plates belong to which building.
    const mine = (part) => {
      const list = plan.places.map(() => []);
      this.homes[part].spots.forEach((s, i) => list[s.owner].push(i));
      return list;
    };
    const [windows, roofs] = [mine("windows"), mine("roofs")];
    const random = seeded(8);
    for (const h of this.places.values()) {
      h.windows = windows[h.owner].map((i) => [random(), i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
      h.roofs = roofs[h.owner];
    }
    this.wheels = this.valves.spots.map((s) => ({ ...s, state: "", turn: 0, colour: new THREE.Color(WHEEL.open) }));
    this.sky3 = this.makeClouds(plan);
    this.rain = rainfall(plan);
    this.over = new THREE.Group();
    this.below = new THREE.Group();
    this.trucks = new THREE.Group();
    this.town.add(this.sewers, this.pipes, this.sky3.group, this.rain, this.over, this.below, this.trucks);
    this.bands = new Map();
    this.hull = [
      ...plan.block.flatMap((p) => [new THREE.Vector3(p.x, 0, p.z), new THREE.Vector3(p.x, -BLOCK, p.z)]),
      ...plan.tanks.flatMap((t) => [-2, 2].map((x) => new THREE.Vector3(t.x + x, 8.4, t.z))),
    ];
    const [wide, deep] = [plan.edge.right + 6, plan.edge.front + 14];
    this.sun.position.set(-44, 78, 56);
    this.sun.shadow.mapSize.setScalar(small ? 2048 : 4096);
    this.sun.shadow.normalBias = 0.06;
    this.sun.shadow.radius = 2;
    Object.assign(this.sun.shadow.camera, { left: -wide, right: wide, top: deep, bottom: -deep, near: 10, far: 220 });
    this.sun.shadow.camera.updateProjectionMatrix();
    // Nothing that throws a shadow moves by itself, so the shadows are worked out only after a change.
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.plan = plan;
  }

  /** The thin pipe from the street to a building: under the street, up, along the ground, and up the wall to its tank. */
  serviceOf(p) {
    const off = SIDE * 0.92;
    const { joint, x, z, w, d } = p;
    const wall = { x: Math.max(x - w / 2 - 0.06, Math.min(x + w / 2 + 0.06, joint.x)), z: Math.max(z - d / 2 - 0.06, Math.min(z + d / 2 + 0.06, joint.z)) };
    const long = Math.hypot(wall.x - joint.x, wall.z - joint.z) || 1;
    const edge = { x: joint.x + ((wall.x - joint.x) / long) * 1.12, z: joint.z + ((wall.z - joint.z) / long) * 1.12 };
    const top = this.homes.tops.get(p.id) + 0.1;
    return [
      { x: joint.x - off, y: WATER_Y, z: joint.z - off }, { ...edge, y: WATER_Y }, { ...edge, y: 0.1 }, { ...wall, y: 0.1 }, { ...wall, y: top },
      { x: wall.x + (x - wall.x) * 0.3, y: top, z: wall.z + (z - wall.z) * 0.3 },
    ];
  }

  /** The small town's clouds, larger and farther away. */
  makeClouds(plan) {
    const by = 2.7;
    const edge = Object.fromEntries(Object.entries(plan.edge).map(([k, v]) => [k, v / by]));
    const made = clouds({ edge });
    made.group.scale.setScalar(by);
    made.group.position.set(0, 0, 13);
    made.shade.visible = false; // So large, it would look like a stain on the table.
    return made;
  }

  // ---- one step -----------------------------------------------------------------------------

  /**
   * view: {flow: flowIn(), homes: Map(place -> {state, share}), red: [{pipe, at}] the valves that were closed, open: [backup pipes in use],
   * bands: [{key, look, colour, strong, wide, y, and a line for lineOf()}], marks: [{key, kind, text, level, on: a spot for spotOn()}],
   * rain: 0 to 1, off: whether the supply is off, street: {pipe, wet, suck, whole} | null (`whole` shows a pipe without a crack), trucks: [places]}.
   */
  show(view) {
    const first = !this.view;
    this.view = view;
    this.setValves(view);
    this.setBands(view.bands ?? []);
    this.setStreet(view.street ?? null);
    this.setTrucks(view.trucks ?? []);
    const off = Boolean(view.off);
    if (view.flow !== this.flow || off !== this.off) {
      // While the supply is off the pipes are empty, so what comes next finds no water in them.
      this.fill(view.flow, off || this.off ? null : this.flow);
      this.off = off;
    }
    for (const h of this.places.values()) {
      h.want = view.homes?.get(h.id) ?? { state: "wait", share: 0 };
    }
    gsap.to(this.water, { rain: view.rain ?? 0, wet: view.street?.wet ?? 0, duration: this.still ? 0 : 1.4, onUpdate: () => this.stir() });
    if (first) {
      this.look(this.looking, 0);
      if (this.still) {
        this.water.open = this.plan.far + 5;
      } else {
        this.begin("open", () => gsap.to(this.water, { open: this.plan.far + 5, duration: 2.6, ease: "power1.inOut" }));
      }
    }
    if (view.off) {
      this.starts.delete("run");
      gsap.killTweensOf(this.water, "front");
      this.water.front = BEHIND;
    }
    this.writeMarks();
    if (this.lit) {
      this.relit?.(this.pointOut(this.lit));
    }
    this.stir();
  }

  /** Light up one kind of pipe and pale everything else, or null for the city as it is. Returns what pipesOf() finds. */
  pointOut(kind) {
    const found = kind && this.view ? pipesOf(this.plan, this.view, kind) : null;
    const on = Boolean(found?.count);
    this.lit = kind;
    this.holder.toggleAttribute("data-lit", on);
    if (!this.pale) {
      this.pale = paleness();
      this.shining = new THREE.Group();
      this.scene.add(this.pale, this.shining);
    }
    const { uStrong } = this.pale.material.uniforms;
    if (on) {
      this.shining.traverse((n) => { n.geometry?.dispose(); n.material?.dispose(); });
      this.shining.clear();
      this.shining.add(...litLines(found.lines, LIT[kind], { runs: kind === "clean" || kind === "dirty", strong: uStrong }));
    }
    gsap.killTweensOf(uStrong);
    gsap.to(uStrong, { value: on ? 1 : 0, duration: this.still ? 0 : 0.25, onUpdate: () => this.stir(), onComplete: () => this.stir() });
    return found;
  }

  /** Put the water of this step into the pipes. What stood there before stays until the new water arrives. */
  fill(flow, before) {
    const { plan } = this;
    const runs = [];
    const lay = (points, now, old, { empty = -1, ...more }) => {
      const same = Boolean(before) && JSON.stringify(now) === JSON.stringify(old);
      const share = ([a, b], leak) => (leak ? (t) => a + (b - a) * smooth(0.49, 0.6, t) : (t) => a + (b - a) * t);
      const of = now ?? old;
      const was = old && of ? share(old.back === of.back ? old.dirt : reversed(old.dirt), old.dirt[0] !== old.dirt[1]) : () => empty;
      runs.push({
        points: of?.back ? reversed(points) : points, start: now ? (same ? LONG_AGO : now.start) : NEVER, dirt: now ? share(now.dirt, now.dirt[0] !== now.dirt[1]) : () => 0,
        was: now && !same ? was : () => empty, ...more,
      });
    };
    for (const t of this.towers.values()) {
      runs.push({ points: [new THREE.Vector3(t.x, t.mouth, t.z), new THREE.Vector3(t.x, WATER_Y, t.z), new THREE.Vector3(t.x - SIDE * 0.92, WATER_Y, t.z - SIDE * 0.92)], start: BEHIND + 1, dirt: () => 0, radius: 0.26, round: 12 });
    }
    for (const p of plan.pipes) {
      lay(this.lines.get(p.id), flow.pipes.get(p.id), before?.pipes.get(p.id), { radius: p.radius, round: 12, empty: p.id.includes("+") ? -2 : -1 });
    }
    const at = (f, id) => (f?.come.has(id) ? { start: f.come.get(id), dirt: f.dirty.has(id) ? [1, 1] : [0, 0] } : null);
    for (const h of this.places.values()) {
      lay(h.service, at(flow, h.id), at(before, h.id), { radius: 0.075, round: 7 });
      h.come = flow.come.get(h.id) ?? null;
    }
    this.pipes.geometry.dispose();
    this.pipes.geometry = tubes(runs);
    this.flow = flow;
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** Let the water in from the tanks. Buildings change when it reaches them. */
  run(seconds = 2.6) {
    gsap.killTweensOf(this.water, "front");
    if (this.still) {
      this.water.front = this.plan.far + 20;
      this.stir();
      return;
    }
    this.water.front = BEHIND;
    this.begin("run", () => gsap.to(this.water, { front: this.plan.far + 20, duration: seconds, ease: "none" }));
  }

  /** Give a building its colours once the water has reached it. */
  light() {
    let changed = false;
    const colour = new THREE.Color();
    for (const h of this.places.values()) {
      const { state, share } = h.want;
      const key = `${state} ${share}`;
      if (h.shown === key || (state !== "dry" && state !== "wait" && h.come !== null && this.water.front < h.come + 2)) {
        continue;
      }
      h.shown = key;
      changed = true;
      const [plate, roof, pane] = LOOK[state];
      this.homes.plates.mesh.setColorAt(h.owner, colour.set(plate));
      h.roofs.forEach((i) => this.homes.roofs.mesh.setColorAt(i, colour.set(roof)));
      // As many windows are orange as homes say "dirty", also where most of the neighbours call it clean.
      const dirty = share ? Math.max(1, Math.round(share * h.windows.length)) : 0;
      h.windows.forEach((i, k) => this.homes.windows.mesh.setColorAt(i, colour.set(k < dirty ? PAINT.dirty : state === "dirty" || (state === "clean" && k % 3) ? PAINT.quiet : pane)));
    }
    if (changed) {
      for (const part of ["plates", "roofs", "windows"]) {
        this.homes[part].mesh.instanceColor.needsUpdate = true;
      }
    }
  }

  /** Turn the wheels: red and closed, blue and open, or green for a backup pipe that waits. */
  setValves({ red = [], open = [] }) {
    const shut = new Set(red.map((v) => `${v.pipe} ${v.at}`));
    const used = new Set(open);
    for (const [i, w] of this.wheels.entries()) {
      const p = this.pipe.get(w.pipe);
      const state = shut.has(`${w.pipe} ${w.end ? p.b : p.a}`) ? "shut" : w.pipe.includes("+") && !used.has(w.pipe) ? "spare" : "open";
      if (state === w.state) {
        continue;
      }
      const quick = this.still || !w.state;
      w.state = state;
      const to = new THREE.Color(WHEEL[state]);
      gsap.killTweensOf([w, w.colour]);
      const put = () => this.putWheel(i);
      gsap.to(w, { turn: state === "shut" ? -Math.PI * 3 : state === "open" ? Math.PI : 0, duration: quick ? 0 : 1.5, ease, onUpdate: put, onComplete: put });
      gsap.to(w.colour, { r: to.r, g: to.g, b: to.b, duration: quick ? 0 : 0.8, delay: quick ? 0 : 0.4, onUpdate: put, onComplete: put });
    }
  }

  putWheel(i) {
    const w = this.wheels[i];
    const big = w.state === "shut" ? 1.35 : 1;
    const { wheels, y } = this.valves;
    wheels.setMatrixAt(i, new THREE.Matrix4().makeRotationY(w.turn).scale(new THREE.Vector3(big, big, big)).setPosition(w.x, y, w.z));
    wheels.setColorAt(i, w.colour);
    wheels.instanceMatrix.needsUpdate = true;
    wheels.instanceColor.needsUpdate = true;
    this.stir();
  }

  /** The bands over the streets: pipes under suspicion, ways round, new pipes. */
  setBands(list) {
    const wanted = new Set(list.map((b) => b.key));
    for (const [key, mesh] of this.bands) {
      if (!wanted.has(key)) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.material.dispose();
        this.bands.delete(key);
      }
    }
    for (const b of list) {
      if (this.bands.has(b.key)) {
        this.bands.get(b.key).material.uniforms.uStrong.value = b.strong ?? 1;
        continue;
      }
      const { shape, long } = band(lineOf(this.plan, b), b.wide ?? 1.5, b.y ?? 0.16);
      const mesh = new THREE.Mesh(shape, bandMaterial(b));
      mesh.renderOrder = 2;
      this.over.add(mesh);
      this.bands.set(b.key, mesh);
      if (!this.still) {
        gsap.fromTo(mesh.material.uniforms.uShown, { value: 0 }, { value: long, duration: Math.min(1.6, 0.4 + long / 26), ease: "power1.inOut" });
      }
    }
  }

  // ---- under the street -------------------------------------------------------------------------

  /** Open the street wide where sewage gets in, to look at both pipes. */
  setStreet(street) {
    const key = street && `${street.pipe} ${Boolean(street.whole)}`;
    if (key === this.opened) {
      return;
    }
    this.opened = key;
    this.stepAside(street ? along(this.pipe.get(street.pipe).from, this.pipe.get(street.pipe).to) : null);
    this.below.traverse((n) => { n.geometry?.dispose(); });
    this.below.clear();
    this.mud = null;
    if (!street) {
      this.water.pit = 0;
      this.earth.uniforms.uPit.value.set(0, 0, 0);
      return;
    }
    const p = this.pipe.get(street.pipe);
    const line = along(p.points[1], p.points[2]);
    const spot = along(p.from, p.to);
    const heading = Math.atan2(p.to.z - p.from.z, p.to.x - p.from.x);
    this.spot = { ...spot, line, heading, away: Math.atan2(spot.x - line.x, spot.z - line.z) };
    this.below.add(this.earth.pit(spot, PIT));
    // The crack: broken edges and a dark gap around the water pipe, on the side of the sewer.
    const crack = new Parts();
    const random = seeded(31);
    const r = p.radius + 0.008;
    /** A dark line on the pipe's skin from one spot to another: x along the pipe, a around it. */
    const split = (x0, a0, x1, a1, wide) => {
      const [dx, dy] = [x1 - x0, (a1 - a0) * r];
      crack.add(new THREE.BoxGeometry(wide, 0.02, Math.hypot(dx, dy) + wide * 0.6).rotateY(Math.atan2(dx, dy)).translate((x0 + x1) / 2, r, 0).rotateX((a0 + a1) / 2), 0x16100b);
    };
    let [x, a] = [0, -1.5];
    while (a < 1.9) {
      const [nx, na] = [(random() - 0.5) * 0.24, a + 0.36 + random() * 0.18];
      split(x, a, nx, na, 0.034);
      if (random() < 0.8) {
        split(nx, na, nx + (random() < 0.5 ? -1 : 1) * (0.14 + random() * 0.22), na + (random() - 0.5) * 0.7, 0.018);
      }
      [x, a] = [nx, na];
    }
    crack.add(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 7).scale(1.3, 1, 0.8).translate(0, r, 0).rotateX(0.62), 0x120c07);
    const broken = crack.done(painted());
    broken.position.set(line.x, WATER_Y, line.z);
    broken.rotation.y = -heading;
    // Dirty water that has filled the hole. It rises to the water pipe when the sewer overflows.
    this.mud = new THREE.Mesh(new THREE.CircleGeometry(PIT - 0.04, 56).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uStrong: { value: 0 } },
      vertexShader: "varying vec2 vAt; void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: /* glsl */ `uniform float uTime; uniform float uStrong; varying vec2 vAt;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          float swirl = noise(vAt * 1.7 + vec2(uTime * 0.25, -uTime * 0.18)) * 0.6 + noise(vAt * 4.1 - uTime * 0.3) * 0.4;
          gl_FragColor = vec4(mix(vec3(0.10, 0.065, 0.025), vec3(0.30, 0.20, 0.085), smoothstep(0.3, 0.8, swirl)), (0.44 + 0.22 * swirl) * uStrong);
          #include <colorspace_fragment>
        }`,
    }));
    this.mud.position.set(spot.x, -1.4, spot.z);
    // Drops drawn into the crack while the water pipe is empty.
    this.drops = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 8, 6), new THREE.MeshStandardMaterial({ color: 0x5b3c17, roughness: 0.35 }), 26);
    this.drops.frustumCulled = false;
    this.below.add(...(street.whole ? [] : [broken]), this.mud, this.drops);
    if (this.still) {
      this.water.pit = 1;
    } else {
      gsap.fromTo(this.water, { pit: 0 }, { pit: 1, duration: 0.9, ease: "power2.out" });
    }
  }

  /** Small houses and trees around `spot` go away while the street is open there, and come back after. */
  stepAside(spot) {
    const grow = (list, from, to) => {
      const share = { now: from };
      const put = () => {
        list.forEach(([mesh, i]) => mesh.userData.put(i, Math.max(0.001, share.now)));
        new Set(list.map(([mesh]) => mesh)).forEach((mesh) => { mesh.instanceMatrix.needsUpdate = true; });
        this.renderer.shadowMap.needsUpdate = true;
        this.stir();
      };
      gsap.to(share, { now: to, duration: this.still ? 0 : 0.8, ease, onUpdate: put, onComplete: put });
    };
    if (this.aside?.length) {
      grow(this.aside, 0, 1);
    }
    this.aside = spot ? this.filling.flatMap((mesh) => mesh.userData.spots.flatMap((s, i) => (Math.hypot(s.x - spot.x, s.z - spot.z) < ASIDE ? [[mesh, i]] : []))) : [];
    if (this.aside.length) {
      grow(this.aside, 1, 0);
    }
  }

  moveStreet() {
    if (!this.mud) {
      return;
    }
    const { spot, water, view, time } = this;
    this.earth.uniforms.uPit.value.set(spot.x, spot.z, PIT * water.pit);
    this.mud.visible = water.wet > 0.02;
    this.mud.position.y = -1.4 + water.wet * 0.98;
    this.mud.material.uniforms.uTime.value = time;
    this.mud.material.uniforms.uStrong.value = Math.min(1, water.wet * 2.5);
    this.drops.visible = Boolean(view.street?.suck);
    if (this.drops.visible) {
      const at = new THREE.Matrix4();
      for (let i = 0; i < 26; i += 1) {
        const t = (time * 0.7 + i / 26) % 1;
        const around = i * 2.4;
        const r = 1.15 * (1 - t) ** 1.4;
        at.makeScale(1 - t * 0.45, 1 - t * 0.45, 1 - t * 0.45).setPosition(spot.line.x + Math.cos(around) * r, WATER_Y - 0.05 - (1 - t) * 0.16 + Math.sin(around * 3) * 0.05, spot.line.z + Math.sin(around) * r);
        this.drops.setMatrixAt(i, at);
      }
      this.drops.instanceMatrix.needsUpdate = true;
    }
  }

  /** A water tanker in front of every building that needs one. */
  setTrucks(places) {
    const key = places.join();
    if (key === this.parked) {
      return;
    }
    this.parked = key;
    this.trucks.traverse((n) => n.geometry?.dispose());
    this.trucks.clear();
    if (places.length) {
      const parts = new Parts();
      for (const id of places) {
        const h = this.places.get(id);
        const [x, z] = [h.x - h.w / 2 + 0.6, h.z + h.d / 2 + 1];
        parts.add(new THREE.CylinderGeometry(0.42, 0.42, 1.5, 18).rotateZ(Math.PI / 2), 0x3d8fbd, x + 0.35, 0.78, z).box(2.3, 0.1, 0.72, PAINT.dark, x, 0.32, z)
          .box(0.62, 0.72, 0.76, PAINT.wall, x - 0.88, 0.7, z).box(0.05, 0.3, 0.6, PAINT.dark, x - 1.2, 0.84, z);
        for (const [dx, dz] of [[-0.8, -0.34], [-0.8, 0.34], [0.2, -0.34], [0.2, 0.34], [0.8, -0.34], [0.8, 0.34]]) {
          parts.add(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 14).rotateX(Math.PI / 2), 0x2b3337, x + dx, 0.2, z + dz);
        }
      }
      this.trucks.add(parts.done(painted()));
    }
    this.renderer.shadowMap.needsUpdate = true;
  }

  // ---- websites that ask each other ---------------------------------------------------------------

  ask(to, from) {
    const [a, b] = [this.places.get(from), this.places.get(to)];
    if (a && b && a !== b && !this.still) {
      const [start, end] = [a, b].map((h) => new THREE.Vector3(h.x, h.top + 0.7, h.z));
      // Over the many streets, and from far away, only a dark and thick arc can be seen.
      arc(start, end, this.town, this.arcs, { thick: 0.09 * Math.max(1, this.cam.dist / 70), line: [0.01, 0.09, 0.12], strong: 0.85 });
    }
  }

  // ---- looking ----------------------------------------------------------------------------------------

  /** `name` is "whole", "above", "place:<id>", "pipe:<id>", "street:<id>" for a look at both its pipes, or "round:<ids>". */
  aim(name) {
    const { plan } = this;
    const [kind, ...rest] = name.split(":");
    const what = rest.join(":");
    const box = (points, more, high = 3) => {
      const [x, z] = [points.map((p) => p.x), points.map((p) => p.z)];
      return [Math.min(...x) - more, Math.max(...x) + more].flatMap((a) => [Math.min(...z) - more, Math.max(...z) + more].flatMap((b) => [0, high].map((y) => new THREE.Vector3(a, y, b))));
    };
    const free = freeSpace(this.holder);
    const narrow = free.w < 520;
    if (kind === "street" && this.pipe.has(what)) {
      const p = this.pipe.get(what);
      const spot = along(p.from, p.to);
      this.sides.set(what, this.sides.get(what) ?? openSide(plan, what, (id) => this.places.get(id).top));
      const r = narrow ? 2.6 : 3.4;
      return { points: [-r, r].flatMap((x) => [-1.4, 1.2].flatMap((y) => [-r * 0.8, r * 0.8].map((z) => new THREE.Vector3(spot.x + x, y, spot.z + z)))), ...this.sides.get(what) };
    }
    if (kind === "pipe" && this.pipe.has(what)) {
      const p = this.pipe.get(what);
      return { points: box([p.from, p.to], 5), yaw: -10, pitch: 50, low: true };
    }
    if (kind === "place" && this.places.has(what)) {
      const h = this.places.get(what);
      return { points: box([h, h.joint], 6, h.top + 1), yaw: -14, pitch: 42, low: true };
    }
    if (kind === "round") {
      const spots = what.split(",").map((id) => plan.node.get(id) ?? this.pipe.get(id)?.from).filter(Boolean);
      const ends = what.split(",").map((id) => this.pipe.get(id)?.to).filter(Boolean);
      const all = [...spots, ...ends];
      const span = Math.max(...["x", "z"].map((axis) => Math.max(...all.map((p) => p[axis])) - Math.min(...all.map((p) => p[axis]))));
      return { points: box(all, 5 + span * 0.09), yaw: -8, pitch: 52, low: true }; // Labels need more room at the edges when it is far away.
    }
    if (kind === "above") {
      return { points: this.hull, yaw: 0, pitch: 72 };
    }
    return { points: this.hull, yaw: narrow ? 60 : -7, pitch: narrow ? 46 : 55 };
  }

  /** With `low`, and where there is room to spare, the edge of the city goes down to the edge of the picture: no empty ground. */
  fit(wanted) {
    const to = super.fit(wanted);
    if (wanted.low) {
      const free = freeSpace(this.holder);
      const [a, b] = [radians(to.yaw), radians(to.pitch)];
      const focal = free.full.height / 2 / Math.tan(radians(FOV) / 2);
      const down = (p) => {
        const [x, y, z] = [p.x - to.x, p.y - to.y, p.z - to.z];
        return to.sy + (focal * ((x * Math.sin(a) + z * Math.cos(a)) * Math.sin(b) - y * Math.cos(b))) / (to.dist - (x * Math.sin(a) + z * Math.cos(a)) * Math.cos(b) - y * Math.sin(b));
      };
      const spare = free.y + free.h / 2 - Math.max(...wanted.points.map(down));
      to.sy += Math.max(0, Math.min(spare, free.full.height - down({ x: to.x, y: 0, z: this.plan.edge.front })));
    }
    return to;
  }

  look(name, seconds = 1.7) {
    if (this.plan) {
      this.far = this.fit(this.aim("whole")).dist;
    }
    super.look(name, seconds);
  }

  /** Come nearer or go away again. */
  zoom(by) {
    const dist = Math.max(16, Math.min(this.far * 1.05, this.cam.dist / by));
    gsap.killTweensOf(this.cam);
    gsap.to(this.cam, { dist, duration: this.still ? 0 : 0.45, ease: "power2.out", onUpdate: () => this.stir() });
    this.stir();
  }

  /** Dragging moves the map under the hand. With the right button or Shift it turns the city. */
  drag(dx, dy, held, event) {
    if (event.buttons === 2 || event.shiftKey) {
      super.drag(dx, dy, held, event);
      return;
    }
    held.cam ??= { x: this.cam.x, z: this.cam.z };
    gsap.killTweensOf(this.cam);
    const yaw = radians(this.cam.yaw + this.turn.yaw);
    const pitch = radians(this.cam.pitch + this.turn.pitch);
    const one = (2 * this.cam.dist * Math.tan(radians(12))) / this.holder.clientHeight;
    const [sideways, away] = [-dx * one, event.pointerType === "touch" ? 0 : (-dy * one) / Math.max(0.35, Math.sin(pitch))];
    const { edge } = this.plan;
    this.cam.x = Math.max(edge.left, Math.min(edge.right, held.cam.x + sideways * Math.cos(yaw) + away * Math.sin(yaw)));
    this.cam.z = Math.max(edge.back, Math.min(edge.front, held.cam.z - sideways * Math.sin(yaw) + away * Math.cos(yaw)));
  }

  turnBy(degrees) {
    gsap.to(this.pull, { yaw: Math.max(-75, Math.min(75, this.pull.yaw + degrees)), duration: this.still ? 0 : 0.5, onUpdate: () => this.stir() });
    this.stir();
  }

  listen() {
    super.listen();
    this.canvas.addEventListener("contextmenu", (event) => event.preventDefault());
    // Pinching, or the wheel with Ctrl, comes nearer. The plain wheel still scrolls the page.
    this.canvas.addEventListener("wheel", (event) => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        this.zoom(Math.exp(-event.deltaY * 0.004));
      }
    }, { passive: false });
  }

  /** The building or the pipe under the mouse. */
  under(ray) {
    let best = null;
    const hit = new THREE.Vector3();
    for (const h of this.places.values()) {
      if (ray.intersectBox(new THREE.Box3(new THREE.Vector3(h.x - h.w / 2 - 0.4, 0, h.z - h.d / 2 - 0.4), new THREE.Vector3(h.x + h.w / 2 + 0.4, h.top + 0.3, h.z + h.d / 2 + 0.4)), hit)) {
        const far = hit.distanceTo(this.camera.position);
        if (!best || far < best.far) {
          best = { id: h.id, far };
        }
      }
    }
    if (best) {
      return best.id;
    }
    if (!ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.2), hit)) {
      return null;
    }
    let near = { gap: 1.35 };
    for (const p of this.plan.pipes) {
      const [dx, dz] = [p.to.x - p.from.x, p.to.z - p.from.z];
      const t = Math.max(0.06, Math.min(0.94, ((hit.x - p.from.x) * dx + (hit.z - p.from.z) * dz) / (dx * dx + dz * dz)));
      const gap = Math.hypot(hit.x - p.from.x - t * dx, hit.z - p.from.z - t * dz);
      if (gap < near.gap) {
        near = { gap, id: p.id };
      }
    }
    return near.id ?? null;
  }

  hover(id) {
    if (id === this.pointed) {
      return;
    }
    this.pointed = id;
    this.writeMarks();
    this.marks.hover(id);
    this.stir();
  }

  // ---- labels -----------------------------------------------------------------------------------------

  /** Where a label points, as spotOn() says, but on top of what it names. */
  spotOf(on) {
    if (on.place) {
      const h = this.places.get(on.place);
      return h && { x: h.x, y: h.top + 0.6, z: h.z };
    }
    if (on.tank) {
      const t = this.towers.get(on.tank);
      return t && { x: t.x, y: t.top + 0.2, z: t.z };
    }
    return on.plant ? this.plant.top : spotOn(this.plan, on);
  }

  writeMarks() {
    const list = [...(this.view?.marks ?? [])];
    const id = this.pointed;
    if (id && this.nameOf && !list.some((m) => m.key === id)) {
      const [on, text] = [this.places.has(id) ? { place: id } : { pipe: id }, this.nameOf(id)];
      if (text) {
        list.unshift({ key: id, kind: "building", text, on });
      }
    }
    this.marks.put(list.map((m) => ({ ...m, at: this.spotOf(m.on) })));
  }

  // ---- drawing -----------------------------------------------------------------------------------------

  frame() {
    const { water, time, earth } = this;
    earth.uniforms.uOpen.value = water.open;
    earth.uniforms.uTime.value = time;
    earth.uniforms.uRain.value = water.rain;
    this.pipes.material.uniforms.uTime.value = time;
    this.pipes.material.uniforms.uFront.value = water.front;
    this.sewers.material.uniforms.uTime.value = time;
    this.sewers.material.uniforms.uRain.value = water.rain;
    this.rain.visible = water.rain > 0.02;
    this.rain.material.uniforms.uTime.value = time;
    this.rain.material.uniforms.uStrong.value = water.rain;
    const size = Math.max(0.16, Math.min(1, this.cam.dist / 190));
    this.rain.material.uniforms.uSpot.value.set(this.cam.x * (1 - size), this.cam.z * (1 - size), size);
    this.sun.intensity = 2.5 - 1.5 * water.rain;
    this.sky.intensity = 0.9 - 0.12 * water.rain;
    for (const mesh of this.bands.values()) {
      mesh.material.uniforms.uTime.value = this.still ? 0.3 : time;
    }
    if (this.pale) {
      this.pale.visible = this.shining.visible = this.pale.material.uniforms.uStrong.value > 0.01;
      // From far away the lit lines are drawn wider, or nobody would see them.
      const wide = Math.max(0.55, Math.min(1.7, this.cam.dist / 130));
      this.shining.children.forEach(({ material: { uniforms } }) => { uniforms.uWide.value = wide * uniforms.uRim.value; uniforms.uTime.value = this.still ? 0 : time; });
    }
    // Close to a street the clouds would only be in the way, so they rise and go.
    const near = smooth(0.62, 0.92, this.cam.dist / this.far);
    this.sky3.group.visible = near > 0.01;
    this.sky3.group.position.set(0, (1 - near) * 40, 13 - (1 - near) * 60);
    this.sky3.drift(time);
    this.plant.turn(time);
    this.moveStreet();
    this.light();
  }

  drawn(project) {
    this.marks.move(project);
  }

  dispose() {
    super.dispose();
    this.marks.remove();
  }
}
