// The live model of the town. It shows what the page already worked out: which taps are
// dirty, how the water runs, where contamination enters, and which websites are asking each other.
import { gsap } from "gsap";
import * as THREE from "three";
import { shuffledPanes } from "../panes.js";
import { BLOCK, clouds, dig, ground, house, neighbourhood, painted, morningSky, streetLamps, table, tankValve, tower, trees, valves } from "./model.js";
import { PAINT, coatOf } from "./paint.js";
import { METRES, TRENCH, halfway, layTown, measure, route, streetDirt } from "./plan.js";
import { Plates, freeSpace, wholeAngle } from "./plates.js";
import { PIPE_Y, tubes, waterMaterial } from "./water.js";

const FOV = 24;
const FAR_BEHIND = -8;
/** Farther than any water comes. */
const NEVER = 1e6;
/** Seconds of drawing to watch before judging the speed, and the frames a second that are too few. */
const WATCH = 2.2;
const ROUGH = 24;
const STUCK = 9;
/** Half the width of the pit at the leak. */
const PIT = 1.8;
/** How high up its wall a building's tank valve sits. */
const VALVE = 1.02;
const ease = "power2.inOut";
const radians = THREE.MathUtils.degToRad;

/** A line through `corners` with each corner rounded and points close enough to bend well. */
function rounded(corners, radius = 0.4, step = 0.3) {
  const line = [];
  const walk = (a, b) => {
    const n = Math.max(1, Math.round(a.distanceTo(b) / step));
    for (let i = 0; i < n; i += 1) {
      line.push(a.clone().lerp(b, i / n));
    }
  };
  let from = corners[0];
  for (let i = 1; i < corners.length - 1; i += 1) {
    const [p, c, q] = [corners[i - 1], corners[i], corners[i + 1]];
    const r = Math.min(radius, p.distanceTo(c) / 2, c.distanceTo(q) / 2);
    const start = c.clone().lerp(p, r / p.distanceTo(c));
    const end = c.clone().lerp(q, r / c.distanceTo(q));
    walk(from, start);
    line.push(...new THREE.QuadraticBezierCurve3(start, c, end).getPoints(6).slice(0, -1));
    from = end;
  }
  walk(from, corners.at(-1));
  line.push(corners.at(-1).clone());
  return line;
}

const flat = (p, y) => new THREE.Vector3(p.x, y, p.z);
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class Stage {
  /** Whether it can fly along the pipe. */
  flies = true;

  /**
   * `holder` is the box to fill; `.town-window` inside it marks where the town should sit.
   * With `still`, nothing moves by itself: each change is drawn once, finished.
   * With `brief`, the town is simply there, and only the water runs in.
   * `onSlow` is called when the computer cannot keep up, even with fewer dots.
   */
  constructor(holder, { still = false, brief = false, onPick = () => {}, onClock = () => {}, onSlow = () => {} } = {}) {
    Object.assign(this, { holder, still, brief, onPick, onClock, onSlow });
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.canvas = this.renderer.domElement;
    this.canvas.setAttribute("aria-hidden", "true");
    holder.prepend(this.canvas);
    this.plates = new Plates(this.canvas, onPick);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 2, 400);
    // A clear morning: a warm sun from the left, and the light of the sky in every shadow.
    this.scene.environment = morningSky(this.renderer);
    this.scene.environmentIntensity = 0.55;
    this.scene.add(new THREE.HemisphereLight(0xe2f0f8, 0x94a392, 0.9));
    this.sun = new THREE.DirectionalLight(0xfff0d8, 2.5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.035;
    this.sun.shadow.radius = 3;
    this.scene.add(this.sun, this.sun.target);
    this.cam = { x: 0, y: 0, z: 0, yaw: -24, pitch: 40, dist: 120, sx: 0, sy: 0 };
    this.turn = { yaw: 0, pitch: 0 };
    this.pull = { yaw: 0, pitch: 0 };
    this.looking = "whole";
    this.water = { front: FAR_BEHIND, open: -4, pit: 0 };
    this.time = 0;
    this.frame = 0;
    this.moving = 0;
    this.arcs = new Set();
    this.sharp = 1;
    this.stuck = 0;
    this.seen = true;
    this.listen();
    this.step = (time, gone) => this.tick(gone / 1000);
    gsap.ticker.add(this.step);
  }

  // ---- what to show -----------------------------------------------------------------------

  /**
   * view: {day, me, town, words: {leak, here, tank, maybe(percent), circle}, buildings: [{id, name, board,
   * x, y, homes, kind, dirty, clean, chance, level}], feeders, place, drain, circle}.
   */
  show(view) {
    const shape = JSON.stringify([view.buildings.map((b) => [b.id, b.x, b.y, b.homes, b.kind, b.board]).sort(), Object.entries(view.feeders).map(([id, f]) => [id, f.from]).sort()]);
    const first = !this.shape;
    if (shape !== this.shape) {
      this.build(view);
      this.shape = shape;
    }
    const story = JSON.stringify([view.day, view.place, view.buildings.map((b) => [b.id, b.dirty, b.clean, b.shut])]);
    const newDay = view.day !== this.view?.day;
    this.view = view;
    if (story !== this.story) {
      this.story = story;
      this.fill();
      if (first) {
        this.look(this.looking, 0);
        this.open();
      } else if (newDay) {
        this.run();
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
    const plan = layTown(sites, view.feeders);
    this.plan = plan;
    this.houses = new Map();
    const coat = painted();
    const front = (h) => ({ x: h.x + (h.across % 2 ? plan.pane.wide / 2 : 0), z: h.z + h.d / 2 + 0.13 });
    this.come = Object.fromEntries(plan.pipes.map((p) => [p.id, p.start + measure(p.points).at(-1)]));
    const { tank } = plan;
    const ways = [
      { points: [{ x: tank.x, z: tank.z }, tank.joint], start: -3, half: 0.6 },
      ...plan.pipes.map((p) => ({ points: p.points, start: p.start, half: TRENCH, street: true })),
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
    const bad = place.kind === "pipe" ? plan.pipes.find((p) => p.id === place.before) : null;
    const runs = [{
      points: rounded([new THREE.Vector3(tank.x, this.tower.mouth, tank.z), flat(tank, PIPE_Y), flat(tank.joint, PIPE_Y)], 0.8), start: -8, dirt: () => 0, radius: 0.27,
    }];
    for (const p of plan.pipes) {
      const [a, b] = [p.from === "main" ? 0 : street(p.from), street(p.id)];
      runs.push({ points: down(p.points), start: p.start, radius: 0.37, dirt: p === bad ? (t) => a + (b - a) * smooth(0.49, 0.6, t) : (t) => a + (b - a) * t });
    }
    for (const h of this.houses.values()) {
      const top = h.top + 0.9;
      const inlet = new THREE.Vector3(h.x + h.riser, top, h.z - 0.1);
      const { shut } = site[h.id];
      const up = rounded([flat(h.joint, PIPE_Y), flat(h.front, PIPE_Y), flat(h.front, top), inlet, inlet.clone().setY(top - 0.16)], 0.16);
      const at = up.findIndex((p) => p.y >= VALVE);
      const start = this.come[h.id] ?? 0;
      const far = up.slice(1, at + 1).reduce((sum, p, i) => sum + p.distanceTo(up[i]), 0);
      // Behind a closed valve the pipe stays as it is: the morning's water never gets there.
      runs.push({ points: up.slice(0, at + 1), start, radius: 0.095, dirt: () => street(h.id) },
        { points: up.slice(at), start: shut ? NEVER : start + far, radius: 0.095, dirt: () => (shut ? 0 : street(h.id)) });
      this.turnValve(h, shut);
      h.shut = shut;
      h.fills = shut ? "clean" : inTank(h.id) || street(h.id) >= 0.5 ? "dirty" : "drum";
      h.panes = shuffledPanes(site[h.id], view.day);
      h.drum.material.color.set(inTank(h.id) ? PAINT.dirty : shut ? PAINT.clean : PAINT.drum);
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
    const other = place.kind === "pipe" ? place.roads.filter((r) => r.from !== bad?.from && r.chance >= 0.15 && r.from !== "main")[0] : null;
    if (other && this.houses.has(other.from)) {
      const path = route(this.houses.get(other.from).joint, this.houses.get(place.before).joint, this.plan.houses);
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
    this.water.open = Math.max(this.water.open, this.running ? this.plan.far + 5 : this.water.open);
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
    const far = start.distanceTo(end);
    const middle = start.clone().lerp(end, 0.5).setY(Math.max(start.y, end.y) + 2.4 + far * 0.2);
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uAt: { value: 0 }, uFade: { value: 1 } },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: /* glsl */ `uniform float uAt; uniform float uFade; varying vec2 vUv;
        void main() {
          float back = step(1.0, uAt); float head = back > 0.5 ? 2.0 - uAt : uAt;
          float drawn = back > 0.5 ? 1.0 : step(vUv.x, uAt);
          float light = exp(-pow((vUv.x - head) * 15.0, 2.0));
          vec3 colour = mix(vec3(0.45, 0.66, 0.76), back > 0.5 ? vec3(1.0, 0.84, 0.58) : vec3(0.86, 0.97, 1.0), light);
          gl_FragColor = vec4(colour, drawn * (0.4 + light * 0.6) * uFade);
          #include <colorspace_fragment>
        }`,
    });
    const arc = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(start, middle, end), 44, 0.07, 8), material);
    arc.renderOrder = 3;
    this.town.add(arc);
    this.arcs.add(arc);
    gsap.timeline({ onComplete: () => { arc.removeFromParent(); arc.geometry.dispose(); material.dispose(); this.arcs.delete(arc); } })
      .to(material.uniforms.uAt, { value: 2, duration: 1.9, ease: "sine.inOut" })
      .to(material.uniforms.uFade, { value: 0, duration: 0.5 }, "-=0.1");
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

  look(name, seconds = 1.7) {
    this.looking = name;
    if (!this.plan) {
      return;
    }
    const { points, yaw, pitch } = this.aim(name);
    const free = freeSpace(this.holder);
    const middle = new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3());
    const [a, b] = [radians(yaw), radians(pitch)];
    const back = new THREE.Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b));
    const side = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
    const up = new THREE.Vector3().crossVectors(back, side);
    const focal = free.full.height / 2 / Math.tan(radians(FOV) / 2);
    let dist = 60;
    // Fit, then move the middle so both sides have the same room, a few times over.
    for (let i = 0; i < 5; i += 1) {
      const seen = points.map((p) => {
        const v = p.clone().sub(middle);
        return { x: v.dot(side), y: v.dot(up), z: v.dot(back) };
      });
      dist = Math.max(...seen.flatMap((p) => [(focal * Math.abs(p.x)) / (free.w / 2) + p.z, (focal * Math.abs(p.y)) / (free.h / 2) + p.z]));
      const span = (axis) => seen.map((p) => p[axis] / (dist - p.z));
      const shift = (axis) => ((Math.max(...span(axis)) + Math.min(...span(axis))) / 2) * dist;
      middle.addScaledVector(side, shift("x")).addScaledVector(up, shift("y"));
    }
    const to = { x: middle.x, y: middle.y, z: middle.z, yaw, pitch, dist, sx: free.x, sy: free.y };
    this.flight?.kill();
    gsap.killTweensOf(this.cam);
    gsap.to(this.pull, { yaw: 0, pitch: 0, duration: seconds });
    if (this.still || !seconds) {
      Object.assign(this.cam, to);
      this.stir();
    } else {
      gsap.to(this.cam, { ...to, duration: seconds, ease });
    }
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
    this.plates.write(this.view, spots, maybe?.chance);
  }

  // ---- drawing -------------------------------------------------------------------------------------------

  listen() {
    this.watch = new ResizeObserver(() => {
      this.sized = false;
      this.look(this.looking, 0);
    });
    this.watch.observe(this.holder);
    this.eye = new IntersectionObserver((changes) => {
      this.seen = changes.at(-1).isIntersecting; // Several can come at once. The last is how it is now.
      this.stir();
    });
    this.eye.observe(this.holder);
    const ray = new THREE.Raycaster();
    const under = (event) => {
      if (!this.houses) {
        return null;
      }
      const box = this.canvas.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2), this.camera);
      let best = null;
      for (const h of this.houses.values()) {
        const hit = ray.ray.intersectBox(new THREE.Box3(new THREE.Vector3(h.x - h.w / 2, 0, h.z - h.d / 2), new THREE.Vector3(h.x + h.w / 2, h.h + 0.8, h.z + h.d / 2)), new THREE.Vector3());
        const far = hit?.distanceTo(this.camera.position);
        if (hit && (!best || far < best.far)) {
          best = { id: h.id, far };
        }
      }
      return best?.id ?? null;
    };
    let held = null;
    this.canvas.addEventListener("pointerdown", (event) => {
      held = { x: event.clientX, y: event.clientY, yaw: this.pull.yaw, pitch: this.pull.pitch, moved: false };
      this.canvas.setPointerCapture(event.pointerId);
    });
    this.canvas.addEventListener("pointermove", (event) => {
      if (!held) {
        const id = event.pointerType === "mouse" ? under(event) : null;
        this.canvas.style.cursor = id ? "pointer" : "grab";
        this.plates.hover(id);
        return;
      }
      const [dx, dy] = [event.clientX - held.x, event.clientY - held.y];
      held.moved ||= Math.hypot(dx, dy) > 6;
      if (held.moved) {
        this.canvas.style.cursor = "grabbing";
        this.pull.yaw = Math.max(-75, Math.min(75, held.yaw - dx * 0.22));
        this.pull.pitch = event.pointerType === "mouse" ? Math.max(12 - this.cam.pitch, Math.min(82 - this.cam.pitch, held.pitch + dy * 0.16)) : 0;
        this.stir();
      }
    });
    const drop = (event) => {
      if (held && !held.moved && event.type === "pointerup") {
        this.onPick(under(event));
      }
      held = null;
      this.canvas.style.cursor = "grab";
    };
    this.canvas.addEventListener("pointerup", drop);
    this.canvas.addEventListener("pointercancel", drop);
  }

  /** Ask for a few more frames, for changes made while nothing else moves. */
  stir() {
    this.moving = 40;
  }

  /** Slow graphics get fewer dots. When even that is not enough, the page changes to the drawing. */
  pace() {
    const now = performance.now() / 1000;
    if (this.still || this.time < 1.5) {
      return;
    }
    if (!this.since) {
      this.since = now;
      this.frames = 0;
      return;
    }
    this.frames += 1;
    if (now - this.since < WATCH) {
      return;
    }
    const rate = this.frames / (now - this.since);
    this.since = null;
    if (rate < ROUGH && this.sharp > 0.6) {
      this.sharp *= 0.72;
      this.sized = false;
    }
    this.stuck = rate < STUCK ? this.stuck + 1 : 0;
    if (this.stuck > 1) {
      this.onSlow();
    }
  }

  tick(gone) {
    if (!this.plan || !this.seen || this.covered || document.hidden || (this.still && this.moving <= 0)) {
      this.since = null;
      return;
    }
    this.moving -= 1;
    this.time += Math.min(gone, 0.05);
    const box = this.canvas.parentElement.getBoundingClientRect();
    if (!this.sized && box.width) {
      const small = box.width < 700;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 2 : 1.75) * this.sharp);
      this.renderer.setSize(box.width, box.height, false);
      this.camera.aspect = box.width / box.height;
      this.sized = true;
    }
    this.turn.yaw += (this.pull.yaw - this.turn.yaw) * (this.still ? 1 : 0.12);
    this.turn.pitch += (this.pull.pitch - this.turn.pitch) * (this.still ? 1 : 0.12);
    const { cam, camera, water } = this;
    const sway = this.still ? 0 : Math.sin(this.time * 0.16) * 1.4;
    const [yaw, pitch] = [radians(cam.yaw + this.turn.yaw + sway), radians(cam.pitch + this.turn.pitch)];
    camera.position.set(cam.x + Math.sin(yaw) * Math.cos(pitch) * cam.dist, cam.y + Math.sin(pitch) * cam.dist, cam.z + Math.cos(yaw) * Math.cos(pitch) * cam.dist);
    camera.lookAt(cam.x, cam.y, cam.z);
    camera.setViewOffset(box.width, box.height, box.width / 2 - cam.sx, box.height / 2 - cam.sy, box.width, box.height);
    camera.updateMatrixWorld();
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
    this.renderer.render(this.scene, camera);
    const v = new THREE.Vector3();
    this.plates.move((spot) => {
      v.copy(spot).project(camera);
      return { x: ((v.x + 1) / 2) * box.width, y: ((1 - v.y) / 2) * box.height };
    }, { waiting: !this.still && water.front < FAR_BEHIND + 0.5 });
    this.tell();
    this.pace();
  }

  /** Give each window its colour once the water has reached it. */
  light() {
    const colour = new THREE.Color();
    for (const h of this.houses.values()) {
      const come = this.water.front - (this.come[h.id] ?? 0) - 2.6;
      // The tank turns brown when dirty water runs into it. Behind a closed valve it stays clean.
      const tank = h.fills === "dirty" && come <= h.top * 0.75 && !(this.view.place.kind === "tank") ? "drum" : h.fills;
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
    gsap.ticker.remove(this.step);
    this.watch.disconnect();
    this.eye.disconnect();
    this.renderer.dispose();
    this.canvas.remove();
    this.plates.remove();
  }
}

