// The live model of the town. It shows what the page already worked out: which taps are
// dirty, how the water runs, where contamination enters, and which websites are asking each other.
import { gsap } from "gsap";
import * as THREE from "three";
import { shuffledPanes } from "../panes.js";
import { Viewer, arc, ease, radians, rounded } from "../viewer.js";
import { BLOCK, clouds, dig, ground, house, neighbourhood, painted, streetLamps, table, tankValve, tower, trees, valves } from "./model.js";
import { PAINT, coatOf } from "./paint.js";
import { METRES, TRENCH, halfway, layTown, leaking, measure, pipeBetween, route, shutValves, streetDirt } from "./plan.js";
import { Plates, freeSpace, wholeAngle } from "./plates.js";
import { PIPE_Y, tubes, waterMaterial } from "./water.js";

const FAR_BEHIND = -8;
/** Farther than any water comes. */
const NEVER = 1e6;
/** What a pipe holds when no water has come yet: nothing, or a backup pipe that waits. */
const EMPTY = -1, WAITS = -2;
/** Half the width of the pit at the leak. */
const PIT = 1.8;
/** How high up its wall a building's tank valve sits. */
const VALVE = 1.02;
const flat = (p, y) => new THREE.Vector3(p.x, y, p.z);
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class Stage extends Viewer {
  /** Whether it can fly along the pipe. */
  flies = true;

  /**
   * `holder` is the box to fill; `.town-window` inside it marks where the town should sit.
   * With `still`, nothing moves by itself: each change is drawn once, finished.
   * With `brief`, the town is simply there, and only the water runs in.
   * `onSlow` is called when the computer cannot keep up, even with fewer dots.
   */
  constructor(holder, { brief = false, onClock = () => {}, ...options }) {
    super(holder, options);
    Object.assign(this, { brief, onClock });
    this.plates = new Plates(this.canvas, this.onPick);
    this.water = { front: FAR_BEHIND, open: -4, pit: 0 };
    this.arcs = new Set();
  }

  // ---- what to show -----------------------------------------------------------------------

  /**
   * `view` comes from modelView() in view.js.
   */
  show(view) {
    const shape = JSON.stringify([view.buildings.map((b) => [b.id, b.x, b.y, b.homes, b.kind, b.board]).sort(), Object.entries(view.feeders).map(([id, f]) => [id, f.from]).sort(), [view.closed, view.links].map((list) => list.map((p) => [p.from, p.to]))]);
    const first = !this.shape;
    if (shape !== this.shape) {
      this.build(view);
      this.shape = shape;
    }
    const story = JSON.stringify([view.day, view.place, view.closed, view.buildings.map((b) => [b.id, b.dirty, b.clean, b.shut, b.dry, b.was])]);
    const newDay = view.day !== this.view?.day;
    this.view = view;
    if (story !== this.story) {
      this.story = story;
      this.fill();
      if (first) {
        this.look(this.looking, 0);
        this.begin("open", () => this.open());
      } else if (newDay) {
        this.run();
        // Another day can have its leak elsewhere.
        if (this.looking === "leak") {
          this.look("leak");
        }
      } else if (this.water.front >= this.plan.far) {
        this.showTrouble(); // The water has run in already, so an answer that points to a place marks it at once.
      }
    }
    this.showCircle(view.circle);
    this.writePlates();
    this.stir();
  }

  build(view) {
    this.town?.traverse((node) => {
      node.geometry?.dispose();
      node.material?.map?.dispose();
      node.material?.dispose();
    });
    this.town?.removeFromParent();
    this.town = new THREE.Group();
    this.scene.add(this.town);
    const sites = view.buildings.map((b) => ({ ...b, colour: coatOf(b.id) }));
    const plan = layTown(sites, view.feeders, view);
    this.plan = plan;
    this.houses = new Map();
    const coat = painted();
    const front = (h) => ({ x: h.x + (h.across % 2 ? plan.pane.wide / 2 : 0), z: h.z + h.d / 2 + 0.13 });
    this.come = Object.fromEntries(plan.pipes.map((p) => [p.id, p.start + measure(p.points).at(-1)]));
    const { tank } = plan;
    const ways = [
      { points: [{ x: tank.x, z: tank.z }, tank.joint], start: -3, half: 0.6 },
      ...[...plan.pipes, ...plan.still].map((p) => ({ points: p.points, start: p.start, half: TRENCH, street: true })),
      ...plan.houses.map((h) => ({ points: [h.joint, front(h)], start: this.come[h.id] ?? 0, half: 0.5 })),
    ];
    this.earth = ground(plan, ways);
    const others = neighbourhood(plan, this.earth.gapAt, coat);
    this.town.add(this.earth.group, others.group, trees(plan, this.earth.gapAt, others.spots), streetLamps(this.earth.lamps, coat));
    this.tower = tower(view.town, coat);
    this.tower.group.position.set(tank.x, 0, tank.z);
    this.town.add(this.tower.group);
    for (const h of plan.houses) {
      const site = sites.find((s) => s.id === h.id);
      const made = house({ ...h, name: site.board || site.name }, plan.pane, coat);
      const valve = tankValve();
      valve.group.position.set(front(h).x, VALVE, front(h).z);
      this.town.add(made.group, valve.group);
      this.houses.set(h.id, { ...h, ...made, valve, front: front(h), panes: [], shown: [], flash: -1 });
    }
    this.town.add(valves([tank.joint, ...plan.houses.map((h) => h.joint)], PIPE_Y), table(plan));
    const shut = shutValves(plan);
    if (shut.length) {
      this.town.add(valves(shut, PIPE_Y, { colour: PAINT.alarm, size: 1.7 }));
    }
    this.clouds = clouds(plan);
    this.town.add(this.clouds.group);
    this.pipes = new THREE.Mesh(new THREE.BufferGeometry(), waterMaterial());
    this.pipes.frustumCulled = false;
    this.pipes.castShadow = true;
    this.town.add(this.pipes);
    this.trouble = new THREE.Group();
    this.town.add(this.trouble);
    const { left, right } = plan.edge;
    const corners = (x, z, w, d, y) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, k]) => new THREE.Vector3(x + (i * w) / 2, y, z + (k * d) / 2));
    this.hull = [
      ...plan.block.flatMap((p) => [flat(p, 0), flat(p, -BLOCK)]), ...corners(tank.x, tank.z, 4.4, 4.4, 8.2),
      ...plan.houses.flatMap((h) => corners(h.x, h.z, h.w, h.d, h.h + 1.4)),
    ];
    const wide = (right - left) / 2 + 2;
    this.sun.position.set(-20, 34, 26);
    Object.assign(this.sun.shadow.camera, { left: -wide, right: wide, top: 26, bottom: -26, near: 5, far: 100 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.ring = null;
    this.maybe = null;
    this.plates.lay(view);
  }

  /** Put the day's answers into the windows, the water and the dig. */
  fill() {
    const { view, plan } = this;
    const { place } = view;
    const site = Object.fromEntries(view.buildings.map((b) => [b.id, b]));
    const inTank = (id) => place.kind === "tank" && place.before === id;
    const street = streetDirt(view);
    const down = (points) => points.map((p) => flat(p, PIPE_Y));
    const { tank } = plan;
    const bad = leaking(plan, view);
    const runs = [{
      points: rounded([new THREE.Vector3(tank.x, this.tower.mouth, tank.z), flat(tank, PIPE_Y), flat(tank.joint, PIPE_Y)], 0.8), start: -8, dirt: () => 0, radius: 0.27,
    }];
    for (const p of plan.pipes) {
      const [a, b] = [p.from === "main" ? 0 : street(p.from), street(p.id)];
      const { dry, was = EMPTY } = site[p.id];
      const waited = view.round?.from === p.from && view.round.to === p.id;
      runs.push({ points: down(p.points), start: p.shut || dry ? NEVER : p.start, radius: 0.37, was: () => (waited ? WAITS : was), dirt: p === bad ? (t) => a + (b - a) * smooth(0.49, 0.6, t) : (t) => a + (b - a) * t });
    }
    for (const p of plan.still) {
      runs.push({ points: down(p.points), start: NEVER, radius: 0.37, was: () => (p.shut ? EMPTY : WAITS), dirt: () => 0 });
    }
    for (const h of this.houses.values()) {
      const top = h.top + 0.9;
      const inlet = new THREE.Vector3(h.x + h.riser, top, h.z - 0.1);
      const { shut, dry, was = 0 } = site[h.id];
      // Until it is washed, the tank keeps the dirty water of the day before.
      const old = was >= 0.5;
      const up = rounded([flat(h.joint, PIPE_Y), flat(h.front, PIPE_Y), flat(h.front, top), inlet, inlet.clone().setY(top - 0.16)], 0.16);
      const at = up.findIndex((p) => p.y >= VALVE);
      const start = dry ? NEVER : this.come[h.id] ?? 0;
      const far = up.slice(1, at + 1).reduce((sum, p, i) => sum + p.distanceTo(up[i]), 0);
      // Behind a closed valve the pipe stays as it is: the morning's water never gets there.
      runs.push({ points: up.slice(0, at + 1), start, radius: 0.095, was: () => (old ? was : EMPTY), dirt: () => street(h.id) },
        { points: up.slice(at), start: shut ? NEVER : start + far, radius: 0.095, dirt: () => (shut ? 0 : street(h.id)) });
      this.turnValve(h, shut);
      h.shut = shut;
      h.old = old;
      h.fills = old ? "dirty" : shut ? "clean" : inTank(h.id) || street(h.id) >= 0.5 ? "dirty" : "drum";
      h.panes = shuffledPanes(site[h.id], view.day);
      h.drum.material.color.set(inTank(h.id) || old ? PAINT.dirty : shut ? PAINT.clean : PAINT.drum);
      gsap.killTweensOf(h.lid.position);
      gsap.killTweensOf(h.lid.rotation);
      h.lid.position.set(inTank(h.id) ? 0.5 : 0, inTank(h.id) ? 0.42 : 0.7, 0);
      h.lid.rotation.z = inTank(h.id) ? 1.2 : 0;
    }
    this.pipes.geometry.dispose();
    this.pipes.geometry = tubes(runs);
    this.markTrouble(place, bad);
    const times = view.buildings.filter((b) => b.id in this.come).map((b) => ({ come: this.come[b.id], minute: b.minute })).sort((a, b) => a.come - b.come);
    this.clock = times.reduce((list, t) => [...list, { come: t.come, minute: Math.max(t.minute, list.at(-1)?.minute ?? 0) }], []);
  }

  /** Turn the wheel of a building's tank valve, and paint it red when it is closed. */
  turnValve(h, shut) {
    const { wheel, paint } = h.valve;
    if (Boolean(shut) === Boolean(h.shut)) {
      return;
    }
    gsap.killTweensOf(wheel.rotation);
    const colour = new THREE.Color(shut ? PAINT.alarm : PAINT.band);
    const turn = shut ? -Math.PI * 3 : 0;
    if (this.still) {
      wheel.rotation.z = turn;
      paint.color.copy(colour);
      return;
    }
    gsap.to(wheel.rotation, { z: turn, duration: 1.5, ease: "power2.inOut" });
    gsap.to(paint.color, { r: colour.r, g: colour.g, b: colour.b, duration: 0.9, delay: 0.4 });
  }

  markTrouble(place, bad) {
    this.trouble.traverse((n) => { n.geometry?.dispose(); });
    this.trouble.clear();
    this.maybe = null;
    this.drops = null;
    this.earth.uniforms.uPit.value.set(0, 0, 0);
    this.leak = null;
    if (place.kind === "none") {
      return;
    }
    const red = new THREE.MeshStandardMaterial({ color: PAINT.alarm, roughness: 0.35, emissive: PAINT.alarm, emissiveIntensity: 0.3 });
    const pin = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.06, 0.12], [0.5, 1.15], [0.62, 1.5], [0.52, 1.9], [0.26, 2.12], [0, 2.18]].map(([x, y]) => new THREE.Vector2(x, y)), 28), red);
    pin.castShadow = true;
    this.pin = pin;
    if (place.kind === "tank") {
      const h = this.houses.get(place.before);
      this.leak = { x: h.x + h.riser, y: h.top + 1.2, z: h.z - 0.1, spin: true };
    } else if (bad) {
      const spot = halfway(bad.points);
      this.leak = { ...spot, y: 0.7 };
      const pit = this.earth.pit(spot, PIT);
      const works = dig(painted(), { heading: spot.heading, radius: PIT, drain: this.view.drain });
      works.position.set(spot.x, 0, spot.z);
      this.trouble.add(pit, works);
      this.works = works;
      if (this.view.drain) {
        this.drops = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshStandardMaterial({ color: 0x8a5a1e, roughness: 0.3 }), 5);
        this.drops.frustumCulled = false;
        this.trouble.add(this.drops);
      }
    }
    if (!this.leak) {
      return;
    }
    pin.position.set(this.leak.x, this.leak.y, this.leak.z);
    const waves = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 } },
      vertexShader: "varying vec2 vAt; void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: /* glsl */ `uniform float uTime; varying vec2 vAt;
        void main() {
          float r = length(vAt); float a = 0.0;
          for (int i = 0; i < 2; i++) { float t = fract(uTime * 0.42 + float(i) * 0.5); float at = mix(1.7, 4.3, t); a += smoothstep(0.20, 0.0, abs(r - at)) * (1.0 - t); }
          gl_FragColor = vec4(0.72, 0.09, 0.05, a * 0.8);
          #include <colorspace_fragment>
        }`,
    }));
    waves.position.set(this.leak.x, place.kind === "tank" ? this.leak.y - 0.55 : 0.07, this.leak.z);
    this.waves = waves;
    this.trouble.add(pin, waves);
    // The other pipe it could be: a dotted line along the street, on top of the ground.
    const other = place.kind === "pipe" ? place.roads.filter((r) => (r.from !== bad?.from || (r.to ?? place.before) !== place.before) && r.chance >= 0.15 && r.from !== "main")[0] : null;
    if (other && this.houses.has(other.from)) {
      const path = route(this.houses.get(other.from).joint, (this.houses.get(other.to) ?? this.houses.get(place.before)).joint, this.plan.houses);
      const long = measure(path);
      const n = Math.floor(long.at(-1) / 0.78);
      const dots = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.21, 0.21, 0.05, 18), red, n);
      for (let i = 0; i < n; i += 1) {
        const p = path[long.findIndex((d) => d >= (i + 0.5) * 0.78)];
        dots.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, 0.05, p.z));
      }
      dots.receiveShadow = true;
      this.maybe = { dots, middle: halfway(path), chance: other.chance };
      this.trouble.add(dots);
    }
  }

  // ---- things that happen --------------------------------------------------------------------

  /** The first look: the streets already lie open, and the water runs in. */
  open() {
    if (this.still) {
      this.finish();
      return;
    }
    this.water.open = this.plan.far + 5;
    this.run(this.brief ? 1.7 : 2.4);
  }

  /** Let the morning water in from the tank. Windows change when it reaches them. With `known`, the
   *  place where the contamination enters is marked from the start. */
  run(seconds = 2.6, known = false) {
    gsap.killTweensOf(this.water, "front,pit");
    if (this.still) {
      this.finish();
      return;
    }
    this.trouble.visible = false;
    this.troubleShown = false;
    this.water.pit = 0;
    this.water.front = FAR_BEHIND;
    for (const h of this.houses.values()) {
      h.flash = -1;
    }
    gsap.to(this.water, { front: this.plan.far + 14, duration: seconds, ease: "none", onComplete: () => this.showTrouble() });
    if (known) {
      this.showTrouble();
    }
  }

  showTrouble() {
    if (!this.leak || this.troubleShown) {
      return;
    }
    this.troubleShown = true;
    this.trouble.visible = true;
    gsap.fromTo(this.water, { pit: 0 }, { pit: 1, duration: 0.8, ease: "power2.out" });
    gsap.fromTo(this.pin.scale, { x: 0.01, y: 0.01, z: 0.01 }, { x: 1, y: 1, z: 1, duration: 0.6, ease: "power2.out", delay: 0.2 });
    if (this.works) {
      gsap.fromTo(this.works.scale, { x: 0.6, y: 0.01, z: 0.6 }, { x: 1, y: 1, z: 1, duration: 0.6, ease: "power2.out" });
    }
    this.writePlates();
  }

  finish() {
    Object.assign(this.water, { front: this.plan.far + 14, open: this.plan.far + 5, pit: 1 });
    this.trouble.visible = true;
    this.troubleShown = true;
    this.stir();
  }

  /** One building's website asks another: light goes there and comes back. */
  ask(to, from = this.view?.me) {
    const [a, b] = [this.houses?.get(from), this.houses?.get(to)];
    if (!a || !b || a === b || this.still) {
      return;
    }
    const [start, end] = [a, b].map((h) => new THREE.Vector3(h.x, h.top + 1.1, h.z));
    arc(start, end, this.town, this.arcs);
  }

  /** The message reaches every home: a wave of light up the building's windows. */
  ping(id = this.view?.me) {
    const h = this.houses?.get(id);
    if (h && !this.still) {
      gsap.fromTo(h, { flash: 0 }, { flash: h.h + 3, duration: 1.5, ease: "none", onComplete: () => { h.flash = -1; } });
    }
  }

  showCircle(circle) {
    const id = circle?.centre;
    if (id === (this.ring?.id ?? undefined) && Boolean(id) === Boolean(this.ring)) {
      return;
    }
    if (this.ring) {
      const { mesh } = this.ring;
      this.ring = null;
      gsap.to(mesh.scale, { x: 0.001, z: 0.001, duration: this.still ? 0 : 0.35, ease: "power2.in", onComplete: () => { mesh.removeFromParent(); mesh.traverse((n) => n.geometry?.dispose()); this.stir(); } });
    }
    const h = id && this.houses.get(id);
    if (!h) {
      return;
    }
    const radius = circle.metres / METRES;
    const mesh = new THREE.Group();
    const paint = (opacity) => new THREE.MeshBasicMaterial({ color: PAINT.alarm, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 96).rotateX(-Math.PI / 2), paint(0.2));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.12, 10, 128).rotateX(Math.PI / 2), paint(1));
    mesh.add(disc, rim);
    mesh.position.set(h.x, 0.12, h.z);
    this.town.add(mesh);
    this.ring = { id, mesh, radius, x: h.x, z: h.z };
    gsap.from(mesh.scale, { x: 0.001, z: 0.001, duration: this.still ? 0 : 1, ease: "power3.out" });
  }

  // ---- looking -----------------------------------------------------------------------------------

  /** Where each view points: the box to fit, and the direction to look from. */
  aim(name) {
    const around = (p, x, up, z, low = -1.4) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new THREE.Vector3(p.x + (i & 1 ? x : -x), i & 2 ? up : low, p.z + (i & 4 ? z : -z)));
    const me = this.houses.get(this.view.me);
    const narrow = freeSpace(this.holder).w < 520;
    if (name === "leak" && this.leak) {
      const tank = this.view.place.kind === "tank";
      const pitch = tank ? 32 : 46;
      return { points: tank ? around(this.leak, 4.4, this.leak.y + 3, 4) : around(this.leak, narrow ? 4.4 : 6.6, 4.2, narrow ? 4 : 5), pitch, yaw: this.clearest(tank ? { ...this.leak } : { ...this.leak, y: -0.6 }, [14, -14, 32, -32, 48, -48], pitch, tank ? this.view.place.before : null) };
    }
    if (name.startsWith("pipe:")) {
      const [from, to] = name.slice(5).split(">");
      const { points } = pipeBetween(this.plan, { from, to });
      return { points: points.flatMap((p) => [flat(p, -1.4), flat(p, 3.4)]), pitch: 48, yaw: this.clearest({ ...halfway(points), y: -0.6 }, [14, -14, 32, -32, 48, -48], 48) };
    }
    if (name === "home") {
      return { points: around(me, me.w / 2 + 0.8, me.h + 1.9, me.d / 2 + 0.6, -0.4), pitch: 17, yaw: this.clearest({ x: me.x, y: me.h * 0.35, z: me.z + me.d / 2 }, [-20, 20, -34, 34, -48, 48], 17, me.id) };
    }
    if (name === "above") {
      const { ring } = this;
      const round = ring ? [0, 1, 2, 3, 4, 5, 6, 7].map((i) => flat({ x: ring.x + ring.radius * Math.cos((i * Math.PI) / 4), z: ring.z + ring.radius * Math.sin((i * Math.PI) / 4) }, 0)) : [];
      return { points: [...this.hull, ...round], yaw: 0, pitch: 64 };
    }
    if (name === "asking") {
      return { points: [...this.hull, new THREE.Vector3(0, 13, 0)], yaw: narrow ? 34 : 14, pitch: 30 };
    }
    return { points: this.hull, ...wholeAngle(freeSpace(this.holder)) };
  }

  /** Of a few directions, the first from which no other building stands in front of `spot`. */
  clearest(spot, turns, pitch, own) {
    const from = new THREE.Vector3(spot.x, spot.y, spot.z);
    const blocked = (yaw) => {
      const [a, b] = [radians(yaw), radians(pitch)];
      const ray = new THREE.Ray(from, new THREE.Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)));
      return [...this.houses.values()].filter((h) => h.id !== own && ray.intersectsBox(new THREE.Box3(new THREE.Vector3(h.x - h.w / 2 - 1.2, 0, h.z - h.d / 2), new THREE.Vector3(h.x + h.w / 2 + 1.2, h.h + 1, h.z + h.d / 2)))).length;
    };
    return turns.reduce((best, yaw) => (blocked(yaw) < blocked(best) ? yaw : best));
  }

  /** Fly along the pipe with the morning water, from the tank to this building's roof. */
  follow(done = () => {}) {
    if (this.still) {
      done();
      return;
    }
    const chain = [];
    for (let id = this.view.me; id && id !== "main"; id = this.view.feeders[id]?.from) {
      chain.unshift(this.plan.pipes.find((p) => p.id === id));
    }
    const points = chain.flatMap((p) => p.points);
    const along = measure(points);
    const long = along.at(-1);
    const me = this.houses.get(this.view.me);
    const spot = (d) => points[Math.max(0, along.findIndex((x) => x >= Math.min(long, d)))];
    const trip = { d: -7 };
    gsap.killTweensOf(this.cam);
    gsap.killTweensOf(this.water, "front,pit");
    this.trouble.visible = false;
    this.troubleShown = false;
    this.water.pit = 0;
    this.water.front = FAR_BEHIND;
    const free = freeSpace(this.holder);
    const zoom = free.w < 520 ? 1.25 : 1;
    const soft = { x: this.plan.tank.x, z: this.plan.tank.z };
    const leakAt = this.view.place.kind === "pipe" && this.leak ? along[points.findIndex((p) => Math.hypot(p.x - this.leak.x, p.z - this.leak.z) < 0.4)] ?? null : null;
    const ride = () => {
      this.water.front = trip.d + 1;
      const p = trip.d < 0 ? this.plan.tank.joint : spot(trip.d);
      soft.x += (p.x - soft.x) * 0.09;
      soft.z += (p.z - soft.z) * 0.09;
      Object.assign(this.cam, { x: soft.x, z: soft.z });
      if (leakAt !== null && trip.d > leakAt) {
        this.showTrouble();
      }
    };
    this.flight = gsap.timeline({ onComplete: () => { this.showTrouble(); done(); } });
    this.flight.to(this.cam, { x: soft.x + 1, y: 2.4, z: soft.z + 2, yaw: -34, pitch: 24, dist: 30 * zoom, sx: free.x, sy: free.y, duration: 1.6, ease })
      .to(trip, { d: leakAt === null ? long * 0.7 : leakAt + 0.4, duration: 5.2, ease: "sine.inOut", onUpdate: ride })
      .to(this.cam, { y: 0, yaw: 12, pitch: 42, dist: 24 * zoom, duration: 4.6, ease: "sine.inOut" }, "<0.4")
      .to(trip, { d: long, duration: 2.6, ease: "sine.inOut", onUpdate: ride }, "+=1.6")
      .to(this.water, { front: this.plan.far + 14, duration: 3, ease: "none" })
      .to(this.cam, { x: me.x, y: me.h * 0.5, z: me.z, yaw: -19, pitch: 17, dist: 31 * zoom, duration: 2, ease }, "<");
  }

  // ---- plates over the model ------------------------------------------------------------------------

  writePlates() {
    const { leak, maybe, ring } = this;
    const spots = Object.fromEntries([...this.houses.values()].map((h) => [h.id, { x: h.x, y: h.top + 1.05, z: h.z }]));
    if (this.troubleShown) {
      spots.leak = leak && { x: leak.x, y: leak.y + 2.3, z: leak.z };
      spots.maybe = maybe && { x: maybe.middle.x, y: 0.5, z: maybe.middle.z };
    }
    spots.tank = { x: this.plan.tank.x, y: this.tower.top, z: this.plan.tank.z };
    spots.ring = ring && { x: ring.x, y: 0.4, z: ring.z + ring.radius };
    const { round, closed } = this.view;
    const middle = (p) => p && { ...halfway(p.points), y: 0.6 };
    spots.round = round && middle(pipeBetween(this.plan, round));
    spots.cut = middle(closed.map((p) => pipeBetween(this.plan, p)).find((p) => p && p !== leaking(this.plan, this.view)));
    this.plates.write(this.view, spots, maybe?.chance);
  }

  // ---- drawing -------------------------------------------------------------------------------------------

  /** The building under the mouse. */
  under(ray) {
    let best = null;
    for (const h of this.houses?.values() ?? []) {
      const hit = ray.intersectBox(new THREE.Box3(new THREE.Vector3(h.x - h.w / 2, 0, h.z - h.d / 2), new THREE.Vector3(h.x + h.w / 2, h.h + 0.8, h.z + h.d / 2)), new THREE.Vector3());
      const far = hit?.distanceTo(this.camera.position);
      if (hit && (!best || far < best.far)) {
        best = { id: h.id, far };
      }
    }
    return best?.id ?? null;
  }

  hover(id) {
    this.plates.hover(id);
  }

  /** What changes from one frame to the next. */
  frame() {
    const { water } = this;
    this.pipes.material.uniforms.uTime.value = this.time;
    this.clouds.drift(this.time);
    this.pipes.material.uniforms.uFront.value = water.front;
    this.earth.uniforms.uOpen.value = water.open;
    if (this.leak && this.view.place.kind === "pipe") {
      this.earth.uniforms.uPit.value.set(this.leak.x, this.leak.z, PIT * Math.max(0, water.pit) * (this.troubleShown ? 1 : 0));
    }
    this.light();
    if (this.trouble.visible && this.leak) {
      this.waves.material.uniforms.uTime.value = this.time;
      if (this.drops) {
        const at = new THREE.Matrix4();
        for (let i = 0; i < 5; i += 1) {
          const t = (this.time * 0.9 + i / 5) % 1;
          const size = t < 0.25 ? t * 4 : 1;
          at.makeScale(size, size * (1 + t * 0.5), size).setPosition(this.leak.x + Math.sin(i * 9) * 0.05, -0.26 - t * t * 0.4, this.leak.z + Math.cos(i * 7) * 0.05);
          this.drops.setMatrixAt(i, at);
        }
        this.drops.instanceMatrix.needsUpdate = true;
      }
    }
  }

  /** The labels follow the picture. */
  drawn(project) {
    this.plates.move(project, { waiting: !this.still && this.water.front < FAR_BEHIND + 0.5 });
    this.tell();
  }

  /** Give each window its colour once the water has reached it. */
  light() {
    const colour = new THREE.Color();
    for (const h of this.houses.values()) {
      const come = this.water.front - (this.come[h.id] ?? 0) - 2.6;
      // The tank turns brown when dirty water runs into it. Behind a closed valve it stays clean.
      const tank = h.fills === "dirty" && !h.old && come <= h.top * 0.75 && !(this.view.place.kind === "tank") ? "drum" : h.fills;
      if (tank !== h.tankShown) {
        h.tankShown = tank;
        h.drum.material.color.set(PAINT[tank]);
      }
      let changed = false;
      h.spots.forEach((s, i) => {
        const state = come > s.y * 0.75 ? h.panes[i] : "quiet";
        const flash = h.flash >= 0 && Math.abs(h.flash - s.y) < 0.7;
        const want = flash ? "flash" : state;
        if (h.shown[i] !== want) {
          h.shown[i] = want;
          h.windows.setColorAt(i, colour.set(flash ? 0xffffff : PAINT[state]));
          changed = true;
        }
      });
      if (changed) {
        h.windows.instanceColor.needsUpdate = true;
      }
    }
  }

  /** The time on the page's small clock, read from where the water has got to. */
  tell() {
    if (!this.clock?.length) {
      return;
    }
    const { front } = this.water;
    const [first] = this.clock;
    let minute = first.minute - 4 + 4 * smooth(FAR_BEHIND, first.come, front);
    for (let i = 1; i < this.clock.length; i += 1) {
      const [a, b] = [this.clock[i - 1], this.clock[i]];
      if (front > a.come) {
        minute = a.minute + (b.minute - a.minute) * Math.min(1, (front - a.come) / Math.max(0.01, b.come - a.come));
      }
    }
    const whole = Math.round(minute);
    if (whole !== this.told) {
      this.told = whole;
      this.onClock(`${String(Math.floor(whole / 60)).padStart(2, "0")}:${String(whole % 60).padStart(2, "0")}`);
    }
  }

  dispose() {
    super.dispose();
    this.plates.remove();
  }
}
