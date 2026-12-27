// The big city's parts: the ground with its open streets and its river, the bridges, the buildings whose
// homes answer, the small houses and trees between them, and the sewage treatment plant. Shapes and paint
// only; stage.js decides what they show.
import * as THREE from "three";
import { seeded } from "../../core/pipe.js";
import { BLOCK, FLOOR, GRAIN, Parts, bands, besides, board, cliffs, painted, ring, soilFace, withCut } from "../town/model.js";
import { PAINT, PLASTER, coatOf, css } from "../town/paint.js";
import { OPEN, ROAD, SIDE, WATER_Y, toStretch } from "./plan.js";

/** Dots of the mask in one unit of the model, how far it looks around a trench, and around the river. Few are enough:
    it holds distances, and between two dots a distance changes evenly. */
const MASK = 5;
const REACH = 2.6;
const SHORE = 4;
/** How deep below the street the river runs. */
export const RIVER_Y = -0.52;
/** The river's stone walls: how deep each layer starts, and its colours at the top and the bottom. */
const STONE = [[0, "#c2c3b4", "#a3a698"], [0.34, "#8b8f81", "#59615a"]];
/** Heights of a ground floor and of the floors above it. */
const GROUND = 0.36;
const STOREY = 0.58;
const TILE = 0xb87a5e;

// ---- ground ---------------------------------------------------------------------------

/** For every spot: how far the nearest trench is, how far its water has come, and how far the river is. */
function cityMask(plan) {
  const { left, right, back, front } = plan.edge;
  const cols = Math.round((right - left) * MASK);
  const rows = Math.round((front - back) * MASK);
  const near = new Float32Array(cols * rows).fill(REACH);
  const shore = new Float32Array(cols * rows).fill(SHORE);
  const data = new Uint8Array(cols * rows * 4).fill(255);
  const span = (low, high, from, most) => [Math.max(0, Math.floor((low - from) * MASK)), Math.min(most - 1, Math.ceil((high - from) * MASK))];
  /** Calls `each(dot, distance, share of the way)` for every dot within `reach` of the stretch from a to b. */
  const brush = (a, b, reach, each) => {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const square = dx * dx + dz * dz || 1e-6;
    const [r0, r1] = span(Math.min(a.z, b.z) - reach, Math.max(a.z, b.z) + reach, back, rows);
    const [x0, x1] = [Math.min(a.x, b.x) - reach, Math.max(a.x, b.x) + reach];
    // In one row only the dots between two lines beside the stretch can be near enough.
    const wide = Math.abs(dz) > 0.2 ? (reach * Math.sqrt(square)) / Math.abs(dz) : Infinity;
    for (let r = r0; r <= r1; r += 1) {
      const z = back + (r + 0.5) / MASK - a.z;
      const on = wide === Infinity ? 0 : a.x + (z * dx) / dz;
      const [c0, c1] = span(wide === Infinity ? x0 : Math.max(x0, on - wide), wide === Infinity ? x1 : Math.min(x1, on + wide), left, cols);
      for (let c = c0; c <= c1; c += 1) {
        const x = left + (c + 0.5) / MASK - a.x;
        let t = (x * dx + z * dz) / square;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const u = x - t * dx;
        const v = z - t * dz;
        const far = u * u + v * v;
        if (far < reach * reach) {
          each(r * cols + c, Math.sqrt(far), t);
        }
      }
    }
  };
  for (const { points, start, end, half } of plan.ways) {
    const longs = points.slice(1).map((b, i) => Math.hypot(b.x - points[i].x, b.z - points[i].z));
    const whole = longs.reduce((sum, l) => sum + l, 0);
    let gone = 0;
    points.slice(1).forEach((b, i) => {
      brush(points[i], b, half + REACH, (dot, far, t) => {
        const gap = Math.max(0, far + OPEN - half);
        if (gap < near[dot]) {
          near[dot] = gap;
          data[dot * 4] = (gap / REACH) * 255;
          data[dot * 4 + 1] = Math.max(0, Math.min(1, (start + ((end - start) * (gone + t * longs[i])) / whole) / plan.far)) * 255;
        }
      });
      gone += longs[i];
    });
  }
  const { line, half, lake } = plan.river;
  for (let i = 1; i < line.length; i += 1) {
    brush(line[i - 1], line[i], half + SHORE, (dot, far) => { shore[dot] = Math.min(shore[dot], far - half); });
  }
  const [r0, r1] = span(lake.z - lake.rz - SHORE, lake.z + lake.rz + SHORE, back, rows);
  const [c0, c1] = span(lake.x - lake.rx - SHORE, lake.x + lake.rx + SHORE, left, cols);
  for (let r = r0; r <= r1; r += 1) {
    for (let c = c0; c <= c1; c += 1) {
      const [x, z] = [(left + (c + 0.5) / MASK - lake.x) / lake.rx, (back + (r + 0.5) / MASK - lake.z) / lake.rz];
      const dot = r * cols + c;
      shore[dot] = Math.min(shore[dot], (Math.sqrt(x * x + z * z) - 1) * Math.min(lake.rx, lake.rz));
    }
  }
  for (let i = 0; i < shore.length; i += 1) {
    data[i * 4 + 2] = Math.max(0, Math.min(1, shore[i] / (SHORE * 2) + 0.5)) * 255;
  }
  const mask = new THREE.DataTexture(data, cols, rows, THREE.RGBAFormat, THREE.UnsignedByteType);
  mask.magFilter = THREE.LinearFilter;
  mask.minFilter = THREE.LinearFilter;
  mask.needsUpdate = true;
  return mask;
}

/** Reads the mask: x = distance to the middle of the trench, y = how far its water has come, z = distance to the river. */
const CUT = /* glsl */ `
uniform sampler2D uMask; uniform vec4 uGround; uniform vec3 uPit; uniform float uOpen; uniform float uFar; uniform float uTime; uniform float uRain;
varying vec2 vSpot;
${GRAIN}
vec3 street() { vec3 m = texture2D(uMask, (vSpot - uGround.xy) / uGround.zw).rgb; return vec3(m.r * ${REACH.toFixed(2)}, m.g * uFar, (m.b - 0.5) * ${(SHORE * 2).toFixed(2)}); }
float inPit() { return uPit.z > 0.02 ? uPit.z - distance(vSpot, uPit.xy) : -9.0; }
`;

/** The streets, plots, gardens and river walks, painted from above. `fine` is dots a unit. */
function paintGround(plan, fine) {
  const { left, right, back, front } = plan.edge;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round((right - left) * fine);
  canvas.height = Math.round((front - back) * fine);
  const c = canvas.getContext("2d");
  const random = seeded(77);
  c.scale(fine, fine);
  c.translate(-left, -back);
  c.fillStyle = css(PAINT.ground);
  c.fillRect(left, back, right - left, front - back);
  for (let i = 0; i < 900; i += 1) {
    c.fillStyle = ["#86a481", "#94b08f", "#7f9d7a"][i % 3];
    c.globalAlpha = 0.5;
    c.beginPath();
    c.ellipse(left + random() * (right - left), back + random() * (front - back), 0.8 + random() * 2.4, 0.6 + random() * 1.5, random() * 3, 0, 7);
    c.fill();
  }
  c.globalAlpha = 1;
  const line = (points, wide, style, dash = []) => {
    c.lineWidth = wide;
    c.strokeStyle = style;
    c.lineJoin = "round";
    c.lineCap = dash.length ? "butt" : "round";
    c.setLineDash(dash);
    c.beginPath();
    points.forEach((p, i) => c[i ? "lineTo" : "moveTo"](p.x, p.z));
    c.stroke();
  };
  // Yards between the small houses, so that a block looks lived in.
  for (const h of plan.houses) {
    c.save();
    c.translate(h.x, h.z);
    c.rotate(-h.turn);
    c.fillStyle = ["#b9b6a3", "#bfbba9", "#b2b09c"][h.kind % 3];
    c.fillRect(-h.w / 2 - 0.26, -h.d / 2 - 0.26, h.w + 0.52, h.d + 0.52);
    c.restore();
  }
  // The walks along the river and the lake.
  const { river } = plan;
  const lake = (more) => {
    c.beginPath();
    c.ellipse(river.lake.x, river.lake.z, river.lake.rx + more, river.lake.rz + more, 0, 0, 7);
  };
  for (const [more, style] of [[1.5, "#9aa78f"], [1.3, "#c3beaa"], [0.62, "#aaa995"]]) {
    c.fillStyle = style;
    lake(more);
    c.fill();
    line(river.line, (river.half + more) * 2, style);
  }
  const roads = plan.streets.map((s) => [s.a, s.b]);
  for (const [wide, style] of [[ROAD * 2 + 0.62, "#829580"], [ROAD * 2 + 0.4, css(PAINT.kerb)], [ROAD * 2, css(PAINT.street)]]) {
    roads.forEach((r) => line(r, wide, style));
  }
  roads.forEach((r) => line(r, 0.09, "#dfe5e4", [0.9, 0.8]));
  c.setLineDash([]);
  const { plant } = plan;
  for (const [grow, style] of [[0.5, "#7f947c"], [0.3, "#c9cabc"]]) {
    c.fillStyle = style;
    c.fillRect(plant.x - plant.w / 2 - grow, plant.z - plant.d / 2 - grow, plant.w + grow * 2, plant.d + grow * 2);
  }
  for (const h of plan.places) {
    for (const [grow, style] of [[0.14, "#8a8f80"], [0, css(PAINT.plot)]]) {
      c.fillStyle = style;
      c.beginPath();
      c.roundRect(h.x - h.w / 2 - 0.55 - grow, h.z - h.d / 2 - 0.5 - grow, h.w + 1.1 + grow * 2, h.d + 1.1 + grow * 2, 0.35);
      c.fill();
    }
    c.save();
    c.shadowColor = "rgba(38, 48, 44, .6)";
    c.shadowBlur = 0.8 * fine;
    c.fillStyle = "#6f746b";
    c.fillRect(h.x - h.w / 2, h.z - h.d / 2, h.w, h.d);
    c.restore();
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < 16000; i += 1) {
    c.fillStyle = i % 2 ? "rgba(255,255,255,.06)" : "rgba(30,45,30,.05)";
    c.fillRect(random() * canvas.width, random() * canvas.height, 2, 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** The block of earth with its streets and its river. Raising uniforms.uOpen digs the streets open. */
export function cityGround(plan, { fine = 18 } = {}) {
  const { left, right, back, front } = plan.edge;
  const uniforms = {
    uMask: { value: cityMask(plan) }, uGround: { value: new THREE.Vector4(left, back, right - left, front - back) },
    uPit: { value: new THREE.Vector3() }, uOpen: { value: -9 }, uFar: { value: plan.far }, uTime: { value: 0 }, uRain: { value: 0 },
  };
  const flat = (y) => {
    const shape = new THREE.ShapeGeometry(new THREE.Shape(plan.block.map((p) => new THREE.Vector2(p.x, -p.z)))).rotateX(-Math.PI / 2).translate(0, y, 0);
    const { position, uv } = shape.attributes;
    for (let i = 0; i < uv.count; i += 1) {
      uv.setXY(i, (position.getX(i) - left) / (right - left), 1 - (position.getZ(i) - back) / (front - back));
    }
    return shape;
  };
  const cut = (material, code) => withCut(material, uniforms, code, CUT);
  const top = new THREE.Mesh(flat(0), cut(new THREE.MeshStandardMaterial({ map: paintGround(plan, fine), roughness: 0.92 }), /* glsl */ `
    vec3 near = street();
    if (near.z < 0.0) discard;
    float open = smoothstep(0.0, 2.6, uOpen - near.y) * ${OPEN.toFixed(2)};
    float inside = max(open > 0.03 ? open - near.x : -9.0, inPit()) - (grain(vSpot * 6.0) - 0.5) * 0.14;
    if (inside > 0.0) discard;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.17, 0.10), smoothstep(-0.36, -0.02, inside) * 0.75);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.60, 0.60, 0.53), smoothstep(0.34, 0.26, near.z));
    diffuseColor.rgb *= 1.0 - uRain * (0.16 + 0.14 * grain(vSpot * 0.7));`));
  const floor = new THREE.Mesh(flat(FLOOR), new THREE.MeshStandardMaterial({ color: 0x86654a, roughness: 1 }));
  const wall = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const ends = [...plan.node.values(), ...plan.ways.filter((w) => !w.street).flatMap((w) => [w.points[0], w.points.at(-1)].map((p) => ({ ...p, half: w.half })))];
  const sides = new THREE.Mesh(bands([...plan.ways.flatMap((w) => besides(w.points, w.half)), ...ends.map((p) => ring(p, p.half ?? OPEN, 18))]), cut(wall(), /* glsl */ `
    vec3 near = street();
    if (near.x < ${(OPEN - 0.13).toFixed(2)} || near.z < -0.06 || inPit() > 0.08) discard;
    diffuseColor.rgb *= 0.86 + 0.28 * grain(vec2(vSpot.x * 3.0 + vSpot.y * 2.0, gl_FragCoord.y * 0.02));`));
  const { river } = plan;
  const lake = ring({ x: 0, z: 0 }, 1, 64);
  const lakeside = { line: lake.line.map((p) => ({ x: river.lake.x + p.x * river.lake.rx, z: river.lake.z + p.z * river.lake.rz })), inward: lake.inward };
  const banks = new THREE.Mesh(bands([...besides(river.line, river.half), lakeside], STONE), cut(wall(), /* glsl */ `
    if (street().z < -0.09) discard;
    diffuseColor.rgb *= 0.84 + 0.3 * grain(vec2(vSpot.x * 2.4 + vSpot.y * 2.0, gl_FragCoord.y * 0.05));`));
  const water = new THREE.Mesh(new THREE.PlaneGeometry(right - left, front - back).rotateX(-Math.PI / 2).translate(0, RIVER_Y, 0), cut(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0.05 }), /* glsl */ `
    float shore = street().z;
    if (shore > 0.03) discard;
    vec2 run = vec2(vSpot.x * 0.42 - uTime * (0.24 + 0.5 * uRain), vSpot.y * 1.5 + 0.7 * sin(vSpot.x * 0.12));
    float swirl = grain(run) * 0.6 + grain(run * 2.6 + 3.0) * 0.4;
    vec3 deep = mix(vec3(0.10, 0.26, 0.28), vec3(0.20, 0.20, 0.13), uRain * 0.6);
    vec3 light = mix(vec3(0.29, 0.50, 0.51), vec3(0.42, 0.38, 0.25), uRain * 0.6);
    diffuseColor.rgb = mix(deep, light, smoothstep(0.25, 0.8, swirl) * 0.7 + smoothstep(-1.4, 0.0, shore) * 0.25);
    diffuseColor.rgb += 0.16 * smoothstep(-0.16, -0.02, shore + swirl * 0.1);`));
  const block = new THREE.Mesh(cliffs(plan.block), cut(new THREE.MeshStandardMaterial({ map: soilFace(), roughness: 1 }), /* glsl */ `
    if (street().z < 0.0 && vMapUv.y > ${(1 + RIVER_Y / BLOCK).toFixed(3)}) discard;`));
  const group = new THREE.Group();
  group.add(top, floor, sides, banks, water, block);
  for (const m of [top, floor, sides, banks, water]) {
    m.receiveShadow = true;
  }
  sides.castShadow = true;
  /** The wider pit where the street is opened to look at both pipes. */
  const pit = (at, radius) => {
    const mesh = new THREE.Mesh(bands([ring({ x: 0, z: 0 }, radius)]), cut(wall(), `if (street().x < ${(OPEN - 0.13).toFixed(2)}) discard;`));
    mesh.position.set(at.x, 0, at.z);
    mesh.receiveShadow = true;
    return mesh;
  };
  return { group, uniforms, pit, water };
}

/** Bridges: a deck with rails, on piers in the river. */
export function bridges(plan, material) {
  const parts = new Parts();
  const { river } = plan;
  const toRiver = (p) => Math.min(...river.line.slice(1).map((b, i) => toStretch(p, river.line[i], b))) - river.half;
  for (const { a, b } of plan.streets.filter((s) => s.bridge)) {
    const at = (t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    const wet = Array.from({ length: 101 }, (_, i) => i / 100).filter((t) => toRiver(at(t)) < 1.1);
    if (!wet.length) {
      continue;
    }
    const [from, to] = [at(wet[0]), at(wet.at(-1))];
    const long = Math.hypot(to.x - from.x, to.z - from.z);
    const turn = -Math.atan2(to.z - from.z, to.x - from.x);
    const middle = { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 };
    const put = (w, h, d, colour, x, y, z) => parts.add(new THREE.BoxGeometry(w, h, d).translate(x, y, z).rotateY(turn), colour, middle.x, 0, middle.z);
    put(long, 0.2, ROAD * 2, 0x8a9599, 0, 0.02, 0);
    put(long, 0.03, ROAD * 2 - 0.5, PAINT.street, 0, 0.135, 0);
    for (const side of [-1, 1]) {
      const z = side * (ROAD - 0.1);
      put(long, 0.12, 0.2, PAINT.kerb, 0, 0.17, z);
      put(long, 0.05, 0.06, PAINT.wall, 0, 0.56, z);
      put(long, 0.035, 0.04, PAINT.wall, 0, 0.4, z);
      const posts = Math.max(3, Math.round(long / 0.9));
      for (let i = 0; i <= posts; i += 1) {
        put(0.07, 0.42, 0.07, PAINT.wall, (i / posts - 0.5) * (long - 0.1), 0.36, z);
      }
    }
    for (const x of long > 5 ? [-0.2, 0.2] : [0]) {
      put(0.42, 1.3, ROAD * 1.7, 0xa3a89c, x * long, -0.72, 0);
    }
  }
  return parts.done(material);
}

// ---- buildings --------------------------------------------------------------------------

/** A gable roof over a box of this size, its ridge along x. */
function gable(w, h, d) {
  const [x, z] = [w / 2, d / 2];
  const p = [[-x, 0, z], [x, 0, z], [x, h, 0], [-x, h, 0], [-x, 0, -z], [x, 0, -z]];
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3, 5, 4, 3, 5, 3, 2, 1, 5, 2, 4, 0, 3].flatMap((i) => p[i]), 3));
  shape.setAttribute("uv", new THREE.Float32BufferAttribute(new Array(36).fill(0), 2));
  shape.computeVertexNormals();
  return shape;
}

/** Glass and signs keep a little light of their own, so their colour reads in the shade too. */
function glowing(material, share) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\nfloat lit = smoothstep(0.12, 0.3, max(diffuseColor.r, diffuseColor.b));\ntotalEmissiveRadiance += diffuseColor.rgb * lit * ${share.toFixed(2)};`);
  };
  material.customProgramCacheKey = () => `glow ${share}`;
  return material;
}

/** Many copies of one shape. `spots` are {x, y, z, w, h, d, turn, colour}. */
function crowd(shape, material, spots) {
  const mesh = new THREE.InstancedMesh(shape, material, spots.length);
  const place = new THREE.Object3D();
  const paint = new THREE.Color();
  /** Put copy `i` in its place, `grown` 0 to 1. */
  mesh.userData = {
    spots,
    put(i, grown = 1) {
      const s = spots[i];
      place.position.set(s.x, (s.y ?? 0) * grown, s.z);
      place.rotation.set(0, s.turn ?? 0, 0);
      place.scale.set((s.w ?? 1) * grown, (s.h ?? 1) * grown, (s.d ?? 1) * grown);
      place.updateMatrix();
      mesh.setMatrixAt(i, place.matrix);
    },
  };
  spots.forEach((s, i) => {
    mesh.userData.put(i);
    if (s.colour !== undefined) {
      mesh.setColorAt(i, paint.set(s.colour));
    }
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * The buildings that answer. Windows, roofs and the plates around the buildings are copies of one shape each,
 * and `owner` says which building every copy belongs to, so that an answer only changes colours.
 */
export function buildings(plan, material) {
  const parts = new Parts();
  const random = seeded(23);
  const group = new THREE.Group();
  const windows = [];
  const roofs = [];
  const tops = new Map();
  const signs = [];
  plan.places.forEach((p, owner) => {
    const coat = coatOf(p.id);
    const box = (w, h, d, colour, x, y, z) => parts.box(w, h, d, colour, p.x + x, y, p.z + z);
    const front = p.d / 2;
    const glass = (x, y, z, big = 1) => {
      box(0.46 * big, 0.4 * big, 0.04, PAINT.dark, x, y, z + 0.005);
      windows.push({ owner, x: p.x + x, y, z: p.z + z + 0.02, w: 0.36 * big, h: 0.31 * big, d: 0.04 });
    };
    const roof = (w, d, x, y, z) => roofs.push({ owner, x: p.x + x, y: y + 0.03, z: p.z + z, w, h: 0.05, d });
    let top = GROUND + p.floors * STOREY;
    if (p.kind === "lane") {
      // A row of narrow houses, each with its own height and paint, some under clay tiles.
      const wide = p.w / p.across;
      top = 0;
      for (let i = 0; i < p.across; i += 1) {
        const x = (i - (p.across - 1) / 2) * wide;
        const floors = 1 + Math.floor(random() * 2);
        const high = 0.5 + floors * 0.52 + random() * 0.14;
        const deep = p.d - 0.2 - random() * 0.45;
        const z = (p.d - deep) / 2;
        const plaster = PLASTER[Math.floor(random() * PLASTER.length)];
        box(wide - 0.05, high, deep, plaster, x, high / 2, z);
        box(wide - 0.05, 0.16, deep + 0.02, coat, x, 0.08, z);
        box(0.24, 0.4, 0.04, PAINT.dark, x - wide * 0.2, 0.2, front + 0.005);
        for (let f = 0; f < floors; f += 1) {
          glass(x + (f ? 0 : wide * 0.2), f ? 0.42 + f * 0.52 : 0.36, front, 0.72);
          if (f) {
            box(wide * 0.8, 0.03, 0.2, PAINT.slab, x, 0.2 + f * 0.52, front + 0.09);
          }
        }
        if (random() < 0.45) {
          parts.add(gable(wide + 0.06, 0.42, deep + 0.22), TILE, p.x + x, high, p.z + z);
        } else {
          box(wide - 0.05, 0.1, 0.05, plaster, x, high + 0.05, front - 0.02);
          roof(wide - 0.12, deep - 0.08, x, high, z);
          parts.add(new THREE.CylinderGeometry(0.12, 0.12, 0.24, 10), PAINT.drum, p.x + x + wide * 0.16, high + 0.17, p.z + z - deep * 0.25);
        }
        top = Math.max(top, high);
      }
    } else {
      const school = p.kind === "school";
      box(p.w, top, p.d, PAINT.wall, 0, top / 2, 0);
      box(p.w + 0.05, GROUND, p.d + 0.05, coat, 0, GROUND / 2, 0);
      for (let f = 0; f <= p.floors; f += 1) {
        box(p.w + 0.1, 0.045, p.d + 0.1, PAINT.slab, 0, GROUND + f * STOREY, 0);
      }
      for (const side of [-1, 1]) {
        box(0.06, 0.2, p.d + 0.06, PAINT.wall, (side * p.w) / 2, top + 0.1, 0);
        box(p.w + 0.06, 0.2, 0.06, side > 0 ? coat : PAINT.wall, 0, top + 0.1, (side * p.d) / 2);
        for (let f = 0; f < p.floors; f += 1) {
          for (const z of [-0.24, 0.24]) {
            box(0.03, 0.3, 0.34, PAINT.dark, side * (p.w / 2 + 0.005), GROUND + f * STOREY + 0.32, z * p.d);
          }
        }
      }
      roof(p.w - 0.1, p.d - 0.1, 0, top, 0);
      for (let f = 0; f < p.floors; f += 1) {
        for (let i = 0; i < p.across; i += 1) {
          const [x, y] = [(i - (p.across - 1) / 2) * 0.72, GROUND + f * STOREY + 0.33];
          glass(x, y, front);
          if (!school && (i + f) % 2 === 0) {
            box(0.54, 0.16, 0.2, f % 2 ? coat : PAINT.wall, x, y - 0.24, front + 0.1);
          }
        }
      }
      if (school) {
        parts.add(new THREE.BoxGeometry(p.w + 0.3, 0.05, 0.7).rotateX(0.22), coat, p.x, GROUND + STOREY + 0.02, p.z + front + 0.3);
        for (let i = 0; i <= p.across; i += 1) {
          box(0.06, GROUND + STOREY - 0.08, 0.06, PAINT.wall, (i / p.across - 0.5) * p.w, (GROUND + STOREY - 0.08) / 2, front + 0.56);
        }
        parts.add(new THREE.CylinderGeometry(0.025, 0.03, 2.2, 6), PAINT.steel, p.x + p.w / 2 + 0.36, 1.1, p.z + front + 0.2);
        parts.add(new THREE.ConeGeometry(0.2, 0.55, 3).rotateZ(-Math.PI / 2).scale(1, 1, 0.12), coat, p.x + p.w / 2 + 0.64, 2, p.z + front + 0.2);
      } else {
        box(0.7, 0.42, 0.66, PAINT.wall, -p.w * 0.27, top + 0.24, -p.d * 0.2);
        box(0.8, 0.05, 0.76, coat, -p.w * 0.27, top + 0.47, -p.d * 0.2);
        parts.add(new THREE.CylinderGeometry(0.22, 0.22, 0.38, 14), PAINT.drum, p.x + p.w * 0.24, top + 0.24, p.z - p.d * 0.16);
      }
      if (p.kind === "clinic") {
        box(1.06, 1.06, 0.08, 0xffffff, 0, top + 0.34, front + 0.06);
        box(0.74, 0.22, 0.05, 0x2f7f72, 0, top + 0.34, front + 0.12).box(0.22, 0.74, 0.05, 0x2f7f72, p.x, top + 0.34, p.z + front + 0.12);
      }
    }
    if (p.site) {
      const sign = { wide: Math.max(p.w * 0.98, 3.2), tall: 0.5 };
      box(sign.wide + 0.06, sign.tall + 0.06, 0.06, PAINT.wall, 0, top + 0.3, front + 0.14);
      signs.push({ ...sign, name: p.name, coat, x: p.x, y: top + 0.3, z: p.z + front + 0.18 });
    }
    tops.set(p.id, top);
  });
  group.add(parts.done(material));
  for (const s of signs) {
    const map = board(s.name, { wide: s.wide, tall: s.tall, colour: s.coat, ink: "#f3efe4" });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(s.wide, s.tall), new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.6 }));
    mesh.position.set(s.x, s.y, s.z);
    group.add(mesh);
  }
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const quiet = (list, colour) => list.map((s) => ({ ...s, colour }));
  const panes = crowd(unit, glowing(new THREE.MeshStandardMaterial({ roughness: 0.18, metalness: 0.1 }), 0.45), quiet(windows, PAINT.quiet));
  const lids = crowd(unit, glowing(new THREE.MeshStandardMaterial({ roughness: 0.7 }), 0.12), quiet(roofs, PAINT.slab));
  const plates = crowd(unit, glowing(new THREE.MeshStandardMaterial({ roughness: 0.6 }), 0.18), plan.places.map((p, owner) => ({ owner, x: p.x, y: 0.05, z: p.z, w: p.w + 0.96, h: 0.1, d: p.d + 0.96, colour: PAINT.plot })));
  panes.castShadow = false;
  group.add(panes, lids, plates);
  return { group, tops, windows: { mesh: panes, spots: windows }, roofs: { mesh: lids, spots: roofs }, plates: { mesh: plates, spots: plan.places.map((p, owner) => ({ owner })) } };
}

/** The small houses, which take no part: flat roofs with a stair or a tank on them, and clay tiles in the old lanes. */
export function smallHouses(plan) {
  const walls = (more) => {
    const parts = new Parts().box(1, 1, 1, 0xffffff, 0, 0.5, 0);
    parts.box(0.2, 0.44, 0.03, 0x4c5a5e, -0.22, 0.22, 0.51).box(0.2, 0.22, 0.03, 0x4c5a5e, 0.2, 0.56, 0.51);
    for (const side of [-1, 1]) {
      parts.box(0.03, 0.22, 0.22, 0x4c5a5e, side * 0.51, 0.58, 0.05);
    }
    more(parts);
    return parts.shape();
  };
  const flat = (parts) => {
    parts.box(1.07, 0.06, 1.07, 0xf2eee2, 0, 1.02, 0);
    for (const side of [-1, 1]) {
      parts.box(0.05, 0.14, 1.04, 0xffffff, side * 0.5, 1.1, 0).box(1.04, 0.14, 0.05, 0xffffff, 0, 1.1, side * 0.5);
    }
  };
  const shapes = [
    walls((parts) => { flat(parts); parts.box(0.38, 0.34, 0.4, 0xffffff, -0.2, 1.2, -0.2).box(0.44, 0.04, 0.46, 0xe6e0d0, -0.2, 1.39, -0.2); }),
    walls((parts) => { flat(parts); parts.add(new THREE.CylinderGeometry(0.13, 0.13, 0.3, 10), 0x45525a, 0.22, 1.2, -0.18); }),
    walls((parts) => { parts.add(gable(1.14, 0.42, 1.26), 0xc98f73, 0, 0.99, 0); }),
  ];
  const old = plan.places.filter((p) => p.area === "old");
  const kinds = [[], [], []];
  plan.houses.forEach((h, i) => {
    const near = Math.min(...old.map((p) => Math.hypot(p.x - h.x, p.z - h.z)));
    const tiled = h.kind < (near < 9 ? 4 : 1);
    kinds[tiled ? 2 : i % 2].push({ x: h.x, z: h.z, w: h.w, h: tiled ? Math.min(h.h, 0.95) : h.h, d: h.d, turn: h.turn, colour: PLASTER[i % PLASTER.length] });
  });
  const group = new THREE.Group();
  group.add(...kinds.map((spots, i) => crowd(shapes[i], painted(), spots)));
  return group;
}

/** Round trees, and tall ashoka trees here and there. */
export function cityTrees(plan) {
  const crown = new THREE.IcosahedronGeometry(1, 2);
  const at = crown.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < at.count; i += 1) {
    v.fromBufferAttribute(at, i);
    const k = 1 + 0.11 * Math.sin(v.x * 5.1 + 1) * Math.sin(v.y * 4.7) + 0.09 * Math.sin(v.z * 6.3 + v.y * 3);
    at.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  crown.computeVertexNormals();
  const leaves = plan.trees.map((t, i) => {
    const [wide, high] = t.tall ? [t.tree * 0.42, t.tree * 1.5] : [t.tree * 0.78, t.tree * 0.72];
    return { x: t.x, y: t.tall ? 0.3 + high : 0.34 + high, z: t.z, w: wide, h: high, d: wide, turn: t.turn, colour: PAINT.leaf[i % 3] };
  });
  const group = new THREE.Group();
  group.add(
    crowd(crown, new THREE.MeshStandardMaterial({ roughness: 0.95 }), leaves),
    crowd(new THREE.CylinderGeometry(0.06, 0.09, 0.8, 5).translate(0, 0.4, 0), new THREE.MeshStandardMaterial({ color: PAINT.trunk, roughness: 1 }), plan.trees.map((t) => ({ x: t.x, z: t.z }))),
  );
  return group;
}

// ---- below the street ----------------------------------------------------------------------

/** What stands on the pipes at every corner: the joint of the water pipes, and the shaft of the sewers with its lid. */
export function corners(plan) {
  const drained = new Set(plan.sewers.flatMap((s) => [s.from, s.to]).filter(Boolean));
  const off = SIDE * 0.92;
  const joint = new Parts().add(new THREE.SphereGeometry(0.34, 14, 10), PAINT.steel);
  const shaft = new Parts().add(new THREE.CylinderGeometry(0.4, 0.44, 0.86, 16), 0xa7aca2, 0, -0.44, 0)
    .add(new THREE.CylinderGeometry(0.46, 0.46, 0.09, 18), 0x8d9489, 0, 0, 0).add(new THREE.CylinderGeometry(0.33, 0.33, 0.04, 18), 0x4a5552, 0, 0.06, 0);
  const group = new THREE.Group();
  const all = [...plan.node.values()];
  group.add(
    crowd(joint.shape(), painted(), all.map((n) => ({ x: n.x - off, y: WATER_Y, z: n.z - off }))),
    crowd(shaft.shape(), painted(), all.filter((n) => drained.has(n.id)).map((n) => ({ x: n.x + off, y: 0, z: n.z + off }))),
  );
  return group;
}

/**
 * The valves at both ends of every street pipe. `spots` says for each wheel which pipe and which end it is,
 * so that the stage can turn it and paint it.
 */
export function streetValves(plan) {
  const spots = plan.pipes.flatMap((p) => [0, 1].filter((end) => p.valves[end]).map((end) => ({ pipe: p.id, end, ...p.points[end ? 2 : 1] })));
  const body = new Parts().add(new THREE.CylinderGeometry(0.27, 0.27, 0.34, 14), PAINT.steel).add(new THREE.CylinderGeometry(0.05, 0.05, 0.44, 8), PAINT.dark, 0, 0.36, 0);
  const wheel = new Parts().add(new THREE.TorusGeometry(0.3, 0.06, 8, 22).rotateX(Math.PI / 2), 0xffffff);
  for (const turn of [0, Math.PI / 2]) {
    wheel.add(new THREE.CylinderGeometry(0.035, 0.035, 0.6, 6).rotateZ(Math.PI / 2).rotateY(turn), 0xffffff);
  }
  const bodies = crowd(body.shape(), painted(), spots.map((s) => ({ x: s.x, y: WATER_Y + 0.06, z: s.z })));
  const wheels = crowd(wheel.shape(), painted(), spots.map((s) => ({ x: s.x, y: WATER_Y + 0.62, z: s.z, colour: PAINT.band })));
  const group = new THREE.Group();
  group.add(bodies, wheels);
  return { group, spots, wheels, y: WATER_Y + 0.62 };
}

// ---- the sewage treatment plant ----------------------------------------------------------------

/** Every sewer ends here: screens, tanks that air is blown into, two round tanks where the dirt sinks, and the way back to the river. */
export function treatment(plan, material) {
  const { plant, river } = plan;
  const parts = new Parts();
  const group = new THREE.Group();
  const box = (w, h, d, colour, x, y, z) => parts.box(w, h, d, colour, plant.x + x, y, plant.z + z);
  const [w, d] = [plant.w, plant.d];
  box(w, 0.08, d, 0xb5b9ab, 0, 0.04, 0);
  for (const side of [-1, 1]) {
    box(w, 0.34, 0.1, 0xd4d3c5, 0, 0.17, (side * d) / 2);
    box(0.1, 0.34, d, 0xd4d3c5, (side * w) / 2, 0.17, 0);
  }
  const pools = new Parts();
  const pool = (shape, colour, x, y, z) => pools.add(shape, colour, plant.x + x, y, plant.z + z);
  // Screens at the inlet.
  box(1.5, 0.9, 2.6, PAINT.wall, -w / 2 + 1.4, 0.45, 0.2).box(1.7, 0.07, 2.8, 0x4b7a70, plant.x - w / 2 + 1.4, 0.93, plant.z + 0.2);
  // Three long tanks.
  for (let i = 0; i < 3; i += 1) {
    const z = (i - 1) * 2.5;
    const [long, deep] = [4.2, 1.9];
    for (const side of [-1, 1]) {
      box(long, 0.5, 0.12, 0xc9cabc, -3.4, 0.25, z + (side * deep) / 2).box(0.12, 0.5, deep, 0xc9cabc, plant.x - 3.4 + (side * long) / 2, 0.25, plant.z + z);
    }
    box(0.08, 0.5, deep, 0xc9cabc, -3.4, 0.27, z);
    pool(new THREE.PlaneGeometry(long - 0.1, deep - 0.1).rotateX(-Math.PI / 2), [0x6b5233, 0x74603a, 0x7b6c42][i], -3.4, 0.4, z);
  }
  // Two round ones, with an arm that goes round.
  const arms = [];
  for (const z of [-2.1, 2.15]) {
    const r = 1.9;
    parts.add(new THREE.CylinderGeometry(r + 0.1, r + 0.16, 0.56, 40, 1, true), 0xc9cabc, plant.x + 1.6, 0.28, plant.z + z);
    parts.add(new THREE.TorusGeometry(r + 0.06, 0.07, 8, 44).rotateX(Math.PI / 2), 0xdcdccf, plant.x + 1.6, 0.56, plant.z + z);
    parts.add(new THREE.CylinderGeometry(0.2, 0.24, 0.72, 14), 0xa8ada2, plant.x + 1.6, 0.36, plant.z + z);
    pool(new THREE.CircleGeometry(r + 0.06, 40).rotateX(-Math.PI / 2), z < 0 ? 0x5e7a62 : 0x648268, 1.6, 0.46, z);
    const arm = new Parts().box(r * 2, 0.06, 0.16, PAINT.wall, 0, 0, 0).box(r * 2, 0.03, 0.03, 0xffffff, 0, 0.18, 0.08).box(r * 2, 0.03, 0.03, 0xffffff, 0, 0.18, -0.08).done(material);
    arm.position.set(plant.x + 1.6, 0.72, plant.z + z);
    arms.push(arm);
    group.add(arm);
  }
  // The clean basin, the office, and the way back to the river.
  const out = plant.x + w / 2 - 2.2;
  for (const side of [-1, 1]) {
    box(3, 0.44, 0.12, 0xc9cabc, w / 2 - 2.2, 0.22, -2.6 + side * 1.2).box(0.12, 0.44, 2.4, 0xc9cabc, out + side * 1.5, 0.22, plant.z - 2.6);
  }
  pool(new THREE.PlaneGeometry(2.9, 2.3).rotateX(-Math.PI / 2), 0x3f9aa6, w / 2 - 2.2, 0.34, -2.6);
  box(3.2, 1.05, 1.9, PAINT.wall, w / 2 - 2.3, 0.52, 2.5).box(3.4, 0.08, 2.1, 0x4b7a70, out - 0.1, 1.08, plant.z + 2.5);
  for (const x of [-1, 0, 1]) {
    box(0.5, 0.4, 0.04, PAINT.dark, w / 2 - 2.3 + x * 0.95, 0.6, 3.47);
  }
  let bank = plant.z - d / 2;
  while (bank > plan.edge.back && Math.min(...river.line.slice(1).map((b, i) => toStretch({ x: out, z: bank }, river.line[i], b))) > river.half - 0.4) {
    bank -= 0.1;
  }
  const long = plant.z - 3.8 - bank;
  for (const side of [-1, 1]) {
    parts.box(0.14, 0.2, long, 0xc9cabc, out + side * 0.5, 0.1, bank + long / 2);
  }
  parts.box(1.1, 0.06, long, 0xa9ada0, out, 0.03, bank + long / 2);
  pools.add(new THREE.PlaneGeometry(0.88, long).rotateX(-Math.PI / 2), 0x3f9aa6, out, 0.12, bank + long / 2);
  group.add(parts.done(material));
  const water = new THREE.Mesh(pools.shape(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.05 }));
  water.receiveShadow = true;
  group.add(water);
  return { group, turn: (time) => arms.forEach((arm, i) => { arm.rotation.y = time * 0.25 * (i ? -1 : 1); }), top: { x: plant.x, y: 1.7, z: plant.z } };
}
