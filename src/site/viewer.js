// What every 3D model on these pages has in common: a clear morning's light, a camera that fits what
// it looks at into the free part of the page, turning by hand, and fewer dots on a slow computer. The
// small town and the big city each add their own shapes.
import { gsap } from "gsap";
import * as THREE from "three";
import { morningSky } from "./town/model.js";
import { freeSpace } from "./town/plates.js";

export const FOV = 24;
/** Seconds of drawing to watch before judging the speed, and the frames a second that are too few. */
const WATCH = 2.2;
const ROUGH = 24;
const STUCK = 9;
/** The first picture waits so long at most for the graphics driver. */
const PATIENCE_MS = 8000;
export const ease = "power2.inOut";
export const radians = THREE.MathUtils.degToRad;

/** A line through `corners` with each corner rounded and points close enough to bend well. */
export function rounded(corners, radius = 0.4, step = 0.3) {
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

/** One website asks another: light goes from `start` to `end` and comes back. */
export function arc(start, end, group, all, { thick = 0.07, line = [0.45, 0.66, 0.76], strong = 0.4 } = {}) {
  const far = start.distanceTo(end);
  const middle = start.clone().lerp(end, 0.5).setY(Math.max(start.y, end.y) + 2.4 + far * 0.2);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uAt: { value: 0 }, uFade: { value: 1 }, uLine: { value: new THREE.Vector3(...line) }, uStrong: { value: strong } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */ `uniform float uAt; uniform float uFade; uniform vec3 uLine; uniform float uStrong; varying vec2 vUv;
      void main() {
        float back = step(1.0, uAt); float head = back > 0.5 ? 2.0 - uAt : uAt;
        float drawn = back > 0.5 ? 1.0 : step(vUv.x, uAt);
        float light = exp(-pow((vUv.x - head) * 15.0, 2.0));
        vec3 colour = mix(uLine, back > 0.5 ? vec3(1.0, 0.84, 0.58) : vec3(0.86, 0.97, 1.0), light);
        gl_FragColor = vec4(colour, drawn * (uStrong + light * (1.0 - uStrong)) * uFade);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(start, middle, end), 44, thick, 8), material);
  mesh.renderOrder = 3;
  group.add(mesh);
  all.add(mesh);
  gsap.timeline({ onComplete: () => { mesh.removeFromParent(); mesh.geometry.dispose(); material.dispose(); all.delete(mesh); } })
    .to(material.uniforms.uAt, { value: 2, duration: 1.9, ease: "sine.inOut" })
    .to(material.uniforms.uFade, { value: 0, duration: 0.5 }, "-=0.1");
}

/**
 * A subclass gives: `plan` once there is something to draw; `aim(name)`, the points to fit and the direction to
 * look from; `under(ray)`, the id of what a ray meets; `hover(id)`; `frame()`, called before each picture;
 * `drawn(project)`, called after it, where `project` turns a spot in the model into pixels.
 */
export class Viewer {
  /** `holder` is the box to fill, and `surface` what to draw on (surfaceFor3D() in town/open.js). With `still`, nothing
   *  moves by itself: each change is drawn once, finished. Nothing is drawn before prepare(). */
  constructor(holder, { surface, still = false, onPick = () => {}, onSlow = () => {} }) {
    Object.assign(this, { holder, still, onPick, onSlow });
    this.renderer = new THREE.WebGLRenderer({ canvas: surface.canvas, context: surface, antialias: true, alpha: true });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.canvas = this.renderer.domElement;
    this.canvas.setAttribute("aria-hidden", "true");
    holder.prepend(this.canvas);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 2, 400);
    // A clear morning: a warm sun from the left, and the light of the sky in every shadow.
    this.scene.environment = morningSky(this.renderer);
    this.scene.environmentIntensity = 0.55;
    this.sky = new THREE.HemisphereLight(0xe2f0f8, 0x94a392, 0.9);
    this.sun = new THREE.DirectionalLight(0xfff0d8, 2.5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.035;
    this.sun.shadow.radius = 3;
    this.scene.add(this.sky, this.sun, this.sun.target);
    this.cam = { x: 0, y: 0, z: 0, yaw: -24, pitch: 40, dist: 120, sx: 0, sy: 0 };
    this.turn = { yaw: 0, pitch: 0 };
    this.pull = { yaw: 0, pitch: 0 };
    this.looking = "whole";
    this.time = 0;
    this.moving = 0;
    this.sharp = 1;
    this.stuck = 0;
    this.seen = true;
    this.prepared = false;
    this.starts = new Map();
    this.listen();
    this.step = (time, gone) => this.tick(gone / 1000);
    gsap.ticker.add(this.step);
  }

  /** Let the graphics driver translate all materials of the model side by side. The first picture would do that too, but
   *  one after the other, and the page could not answer a press for seconds. Then the drawing begins. */
  async prepare() {
    const enough = new Promise((done) => { setTimeout(done, PATIENCE_MS); });
    await Promise.race([this.renderer.compileAsync(this.scene, this.camera), enough]).catch(() => {});
    this.prepared = true;
    this.starts.forEach((start) => start());
    this.starts.clear();
    this.stir();
  }

  /** Start an animation now, or with the first picture if there was none yet, because before that nobody would see it. Of
   *  several with the same name the last one counts. */
  begin(name, start) {
    if (this.prepared) {
      start();
    } else {
      this.starts.set(name, start);
    }
  }

  // ---- looking -----------------------------------------------------------------------------------

  /** Where the camera has to stand to fit `points` into the free part of the page, seen from this direction. */
  fit({ points, yaw, pitch }) {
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
    return { x: middle.x, y: middle.y, z: middle.z, yaw, pitch, dist, sx: free.x, sy: free.y };
  }

  look(name, seconds = 1.7) {
    this.looking = name;
    if (!this.plan) {
      return;
    }
    const to = this.fit(this.aim(name));
    this.flight?.kill();
    this.starts.delete("look");
    gsap.killTweensOf(this.cam);
    gsap.to(this.pull, { yaw: 0, pitch: 0, duration: seconds });
    if (this.still || !seconds) {
      Object.assign(this.cam, to);
      this.stir();
    } else {
      this.begin("look", () => gsap.to(this.cam, { ...to, duration: seconds, ease }));
    }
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
    let held = null;
    this.canvas.addEventListener("pointerdown", (event) => {
      held = { x: event.clientX, y: event.clientY, yaw: this.pull.yaw, pitch: this.pull.pitch, moved: false };
      this.canvas.setPointerCapture(event.pointerId);
    });
    this.canvas.addEventListener("pointermove", (event) => {
      if (!held) {
        const id = event.pointerType === "mouse" ? this.at(event) : null;
        this.canvas.style.cursor = id ? "pointer" : "grab";
        this.hover(id);
        return;
      }
      const [dx, dy] = [event.clientX - held.x, event.clientY - held.y];
      held.moved ||= Math.hypot(dx, dy) > 6;
      if (held.moved) {
        this.canvas.style.cursor = "grabbing";
        this.drag(dx, dy, held, event);
        this.stir();
      }
    });
    const drop = (event) => {
      if (held && !held.moved && event.type === "pointerup") {
        this.onPick(this.at(event));
      }
      held = null;
      this.canvas.style.cursor = "grab";
    };
    this.canvas.addEventListener("pointerup", drop);
    this.canvas.addEventListener("pointercancel", drop);
  }

  /** The ray from the eye through a point of the page. */
  ray(event) {
    const box = this.canvas.getBoundingClientRect();
    this.caster ??= new THREE.Raycaster();
    this.caster.setFromCamera(new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2), this.camera);
    return this.caster.ray;
  }

  at(event) {
    return this.plan ? this.under(this.ray(event)) : null;
  }

  /** Dragging turns the model. */
  drag(dx, dy, held, event) {
    this.pull.yaw = Math.max(-75, Math.min(75, held.yaw - dx * 0.22));
    this.pull.pitch = event.pointerType === "mouse" ? Math.max(12 - this.cam.pitch, Math.min(82 - this.cam.pitch, held.pitch + dy * 0.16)) : 0;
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
    if (!this.plan || !this.prepared || !this.seen || this.covered || document.hidden || (this.still && this.moving <= 0)) {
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
    const { cam, camera } = this;
    const sway = this.still ? 0 : Math.sin(this.time * 0.16) * 1.4;
    const [yaw, pitch] = [radians(cam.yaw + this.turn.yaw + sway), radians(cam.pitch + this.turn.pitch)];
    camera.position.set(cam.x + Math.sin(yaw) * Math.cos(pitch) * cam.dist, cam.y + Math.sin(pitch) * cam.dist, cam.z + Math.cos(yaw) * Math.cos(pitch) * cam.dist);
    camera.lookAt(cam.x, cam.y, cam.z);
    camera.setViewOffset(box.width, box.height, box.width / 2 - cam.sx, box.height / 2 - cam.sy, box.width, box.height);
    camera.updateMatrixWorld();
    this.frame();
    this.renderer.render(this.scene, camera);
    this.holder.classList.add("drawn"); // Now the still picture that stood here may go.
    const v = new THREE.Vector3();
    this.drawn((spot) => {
      v.copy(spot).project(camera);
      return { x: ((v.x + 1) / 2) * box.width, y: ((1 - v.y) / 2) * box.height };
    });
    this.pace();
  }

  dispose() {
    gsap.ticker.remove(this.step);
    this.starts.clear();
    this.watch.disconnect();
    this.eye.disconnect();
    this.renderer.dispose();
    this.canvas.remove();
  }
}
