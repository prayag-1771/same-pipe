// The model's parts: the ground with its streets cut open, the buildings, the water tower and
// the houses around them. Shapes and paint only; stage.js decides what they show.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PAINT, css } from "./paint.js";
import { BASE, METRES, TRENCH, otherHouses } from "./plan.js";

export const FLOOR = -1.42;
/** How deep the block of ground is cut. */
export const BLOCK = 2.5;
const REACH = 2.6;
const MASK_SCALE = 14;
const PAINT_SCALE = 32;
/** Metres between the survey lines on the ground. */
const GRID = 50;
/** Layers of the ground: how deep each starts, and its colours at the top and the bottom. */
const LAYERS = [[0, "#a9b5bc", "#a3afb6"], [0.12, "#d5dcdf", "#cad2d6"], [0.4, "#c3ccd1", "#a5b1b8"]];

const plain = (geometry) => {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.deleteAttribute("uv");
  return g;
};

/** Collects painted shapes and joins them into one mesh, so a building is one draw. */
class Parts {
  constructor() {
    this.list = [];
  }

  add(geometry, colour, x = 0, y = 0, z = 0) {
    const g = plain(geometry).translate(x, y, z);
    const c = new THREE.Color(colour);
    const n = g.attributes.position.count;
    g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
    this.list.push(g);
    return this;
  }

  box(w, h, d, colour, x, y, z) {
    return this.add(new THREE.BoxGeometry(w, h, d), colour, x, y, z);
  }

  done(material) {
    const mesh = new THREE.Mesh(mergeGeometries(this.list), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

/** Plain matt paint. It is drawn a hair further back, so the lines on it stay clean. */
export const painted = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });

/** Thin drawn lines, joined into one mesh. */
class Lines {
  constructor() {
    this.list = [];
  }

  /** A line through `spots`, each [x, y, z]. */
  through(spots, closed = false) {
    const all = closed ? [...spots, spots[0]] : spots;
    for (let i = 1; i < all.length; i += 1) {
      this.list.push(...all[i - 1], ...all[i]);
    }
    return this;
  }

  box(w, h, d, x = 0, y = 0, z = 0) {
    const [l, r, b, t, k, f] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2];
    for (const up of [b, t]) {
      this.through([[l, up, k], [r, up, k], [r, up, f], [l, up, f]], true);
    }
    for (const [i, j] of [[l, k], [r, k], [r, f], [l, f]]) {
      this.through([[i, b, j], [i, t, j]]);
    }
    return this;
  }

  done(colour, opacity = 1) {
    const shape = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(this.list, 3));
    return new THREE.LineSegments(shape, new THREE.LineBasicMaterial({ color: colour, transparent: opacity < 1, opacity, toneMapped: false }));
  }
}

// ---- ground ---------------------------------------------------------------------------

/** For every spot: how far the nearest pipe is, and how far its water has come. */
function pipeMask(plan, ways) {
  const { left, right, back, front } = plan.edge;
  const cols = Math.round((right - left) * MASK_SCALE);
  const rows = Math.round((front - back) * MASK_SCALE);
  const near = new Float32Array(cols * rows).fill(REACH);
  const data = new Uint8Array(cols * rows * 2).fill(255);
  for (const { points, start, half } of ways) {
    let come = start;
    for (let i = 1; i < points.length; i += 1) {
      const [a, b] = [points[i - 1], points[i]];
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const long = Math.hypot(dx, dz) || 1e-6;
      const span = (low, high, from, most) => [Math.max(0, Math.floor((low - REACH - from) * MASK_SCALE)), Math.min(most - 1, Math.ceil((high + REACH - from) * MASK_SCALE))];
      const [c0, c1] = span(Math.min(a.x, b.x), Math.max(a.x, b.x), left, cols);
      const [r0, r1] = span(Math.min(a.z, b.z), Math.max(a.z, b.z), back, rows);
      for (let r = r0; r <= r1; r += 1) {
        const z = back + (r + 0.5) / MASK_SCALE - a.z;
        for (let c = c0; c <= c1; c += 1) {
          const x = left + (c + 0.5) / MASK_SCALE - a.x;
          const t = Math.max(0, Math.min(1, (x * dx + z * dz) / (long * long)));
          const gap = Math.hypot(x - t * dx, z - t * dz) + TRENCH - half;
          const k = r * cols + c;
          if (gap < near[k]) {
            near[k] = gap;
            data[k * 2] = (gap / REACH) * 255;
            data[k * 2 + 1] = Math.max(0, Math.min(1, (come + t * long) / plan.far)) * 255;
          }
        }
      }
      come += long;
    }
  }
  const mask = new THREE.DataTexture(data, cols, rows, THREE.RGFormat, THREE.UnsignedByteType);
  mask.magFilter = THREE.LinearFilter;
  mask.minFilter = THREE.LinearFilter;
  mask.unpackAlignment = 1;
  mask.needsUpdate = true;
  /** The distance to the nearest pipe at a spot, for planting trees and drawing roads. */
  const gapAt = (x, z) => {
    const c = Math.floor((x - left) * MASK_SCALE);
    const r = Math.floor((z - back) * MASK_SCALE);
    return c < 0 || r < 0 || c >= cols || r >= rows ? 0 : near[r * cols + c];
  };
  return { mask, gapAt };
}

const CUT = /* glsl */ `
uniform sampler2D uMask; uniform vec4 uGround; uniform vec3 uPit; uniform float uOpen; uniform float uFar;
varying vec2 vSpot;
vec2 street() { return texture2D(uMask, (vSpot - uGround.xy) / uGround.zw).rg * vec2(${REACH.toFixed(2)}, uFar); }
float inPit() { return uPit.z > 0.02 ? uPit.z - distance(vSpot, uPit.xy) : -9.0; }
`;

/** Adds the dug-up streets to an ordinary material. */
function withCut(material, uniforms, code) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vSpot;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = (modelMatrix * vec4(position, 1.0)).xz;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\n${CUT}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${code}`);
  };
  return material;
}

/** Straight bands of soil down the sides of a trench, along `points` pushed out by `half`. */
function bands(lines) {
  const position = [];
  const colour = [];
  const normal = [];
  const depths = LAYERS.map(([from, high, low], i) => [from, LAYERS[i + 1]?.[0] ?? -FLOOR, new THREE.Color(high), new THREE.Color(low)]);
  for (const { line, inward } of lines) {
    for (let i = 1; i < line.length; i += 1) {
      const [a, b] = [line[i - 1], line[i]];
      const [na, nb] = [inward[i - 1], inward[i]];
      for (const [top, bottom, high, low] of depths) {
        for (const [p, n, y, c] of [[a, na, top, high], [a, na, bottom, low], [b, nb, bottom, low], [a, na, top, high], [b, nb, bottom, low], [b, nb, top, high]]) {
          position.push(p.x, -y, p.z);
          normal.push(n.x, 0, n.z);
          colour.push(c.r, c.g, c.b);
        }
      }
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  shape.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  shape.setAttribute("color", new THREE.Float32BufferAttribute(colour, 3));
  return shape;
}

function besides(points, half) {
  return [-1, 1].map((side) => {
    const line = [];
    const inward = [];
    points.forEach((p, i) => {
      const a = points[Math.max(0, i - 1)];
      const b = points[Math.min(points.length - 1, i + 1)];
      const long = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const n = { x: (-(b.z - a.z) / long) * side, z: ((b.x - a.x) / long) * side };
      line.push({ x: p.x + n.x * half, z: p.z + n.z * half });
      inward.push({ x: -n.x, z: -n.z });
    });
    return { line, inward };
  });
}

function ring(at, radius) {
  const around = Array.from({ length: 33 }, (_, i) => (i / 32) * Math.PI * 2);
  return { line: around.map((a) => ({ x: at.x + Math.cos(a) * radius, z: at.z + Math.sin(a) * radius })), inward: around.map((a) => ({ x: -Math.cos(a), z: -Math.sin(a) })) };
}

/** The streets and plots, drawn from above like a site plan, with a survey line every 50 metres. */
function paintGround(plan, ways) {
  const { left, right, back, front } = plan.edge;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round((right - left) * PAINT_SCALE);
  canvas.height = Math.round((front - back) * PAINT_SCALE);
  const c = canvas.getContext("2d");
  c.scale(PAINT_SCALE, PAINT_SCALE);
  c.translate(-left, -back);
  c.fillStyle = css(PAINT.ground);
  c.fillRect(left, back, right - left, front - back);
  // Streets run on past the last building to the edge of the block.
  const roads = ways.filter((w) => w.street).map((w) => w.points);
  const last = new Set(plan.pipes.map((p) => p.from));
  for (const h of plan.houses.filter((x) => !last.has(x.id))) {
    roads.push([h.joint, { x: h.joint.x > (left + right) / 2 ? right + 1 : left - 1, z: h.joint.z }]);
  }
  roads.push([plan.tank.joint, { x: left - 1, z: plan.tank.joint.z }], [{ x: plan.tank.x, z: back - 1 }, plan.tank.joint]);
  const stroke = (width, style) => {
    c.lineWidth = width;
    c.strokeStyle = style;
    c.lineJoin = "round";
    c.lineCap = "round";
    for (const points of roads) {
      c.beginPath();
      points.forEach((p, i) => c[i ? "lineTo" : "moveTo"](p.x, p.z));
      c.stroke();
    }
  };
  stroke(3.72, "#b7c2c8");
  stroke(3.6, css(PAINT.street));
  for (const h of plan.houses) {
    c.beginPath();
    c.rect(h.x - h.w / 2 - 0.9, h.z - h.d / 2 - 0.9, h.w + 1.8, h.d + 1.55);
    c.fillStyle = css(PAINT.plot);
    c.fill();
    c.lineWidth = 0.05;
    c.strokeStyle = "#b7c2c8";
    c.stroke();
    // Soft shade where the building meets the ground.
    c.save();
    c.shadowColor = "rgba(23, 56, 74, .35)";
    c.shadowBlur = 0.7 * PAINT_SCALE;
    c.fillStyle = "#c8d1d6";
    c.fillRect(h.x - h.w / 2, h.z - h.d / 2, h.w, h.d);
    c.restore();
  }
  c.lineWidth = 0.035;
  c.strokeStyle = "rgba(23, 56, 74, .13)";
  const step = GRID / METRES;
  c.beginPath();
  for (let x = Math.ceil(left / step) * step; x < right; x += step) {
    c.moveTo(x, back);
    c.lineTo(x, front);
  }
  for (let z = Math.ceil(back / step) * step; z < front; z += step) {
    c.moveTo(left, z);
    c.lineTo(right, z);
  }
  c.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** The cut face of the block, with the slanted lines that mean earth on an engineer's section. */
function soilFace() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const c = canvas.getContext("2d");
  const deep = (d) => (d / BLOCK) * 256;
  LAYERS.forEach(([from, high, low], i) => {
    const to = LAYERS[i + 1]?.[0] ?? BLOCK;
    const fill = c.createLinearGradient(0, deep(from), 0, deep(to));
    fill.addColorStop(0, high);
    fill.addColorStop(1, low);
    c.fillStyle = fill;
    c.fillRect(0, deep(from), 1024, deep(to) - deep(from) + 1);
  });
  c.strokeStyle = "rgba(255, 255, 255, .34)";
  c.lineWidth = 2;
  c.beginPath();
  for (let x = -256; x < 1024; x += 32) {
    c.moveTo(x, 256);
    c.lineTo(x + 256 - deep(0.4), deep(0.4));
  }
  c.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

/** The cut faces around the block, with the soil picture running on from one to the next. */
function cliffs(block) {
  const position = [];
  const normal = [];
  const uv = [];
  let along = 0;
  block.forEach((a, i) => {
    const b = block[(i + 1) % block.length];
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    const n = [(b.z - a.z) / long, 0, -(b.x - a.x) / long];
    const [u, v] = [along / 14.4, (along + long) / 14.4];
    for (const [p, y, s, t] of [[a, 0, u, 1], [b, -BLOCK, v, 0], [a, -BLOCK, u, 0], [a, 0, u, 1], [b, 0, v, 1], [b, -BLOCK, v, 0]]) {
      position.push(p.x, y, p.z);
      normal.push(...n);
      uv.push(s, t);
    }
    along += long;
  });
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  shape.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  shape.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return shape;
}

/**
 * The block of earth with its streets. `ways` are the trenches: {points, start, half, street}.
 * Returns {group, uniforms, gapAt, pit}; raising uniforms.uOpen cuts the streets open.
 */
export function ground(plan, ways) {
  const { left, right, back, front } = plan.edge;
  const { mask, gapAt } = pipeMask(plan, ways);
  const uniforms = {
    uMask: { value: mask }, uGround: { value: new THREE.Vector4(left, back, right - left, front - back) },
    uPit: { value: new THREE.Vector3() }, uOpen: { value: -9 }, uFar: { value: plan.far },
  };
  const group = new THREE.Group();
  const flat = (y) => {
    const shape = new THREE.ShapeGeometry(new THREE.Shape(plan.block.map((p) => new THREE.Vector2(p.x, -p.z)))).rotateX(-Math.PI / 2).translate(0, y, 0);
    const { position, uv } = shape.attributes;
    for (let i = 0; i < uv.count; i += 1) {
      uv.setXY(i, (position.getX(i) - left) / (right - left), 1 - (position.getZ(i) - back) / (front - back));
    }
    return shape;
  };
  const top = new THREE.Mesh(flat(0), withCut(new THREE.MeshStandardMaterial({ map: paintGround(plan, ways), roughness: 0.95 }), uniforms, /* glsl */ `
    vec2 near = street();
    float open = smoothstep(0.0, 2.6, uOpen - near.y) * ${TRENCH.toFixed(2)};
    float inside = max(open > 0.03 ? open - near.x : -9.0, inPit());
    if (inside > 0.0) discard;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.37, 0.41), smoothstep(-0.07, -0.05, inside) * 0.75);`));
  top.receiveShadow = true;
  const floor = new THREE.Mesh(flat(FLOOR), new THREE.MeshStandardMaterial({ color: PAINT.floor, roughness: 1 }));
  floor.receiveShadow = true;
  const wall = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const inTrench = `if (street().x < ${(TRENCH - 0.13).toFixed(2)}) discard;`;
  const joints = [plan.tank.joint, ...plan.houses.map((h) => h.joint)];
  const sides = new THREE.Mesh(bands([...ways.flatMap((w) => besides(w.points, w.half)), ...joints.map((j) => ring(j, TRENCH))]), withCut(wall.clone(), uniforms, `if (inPit() > 0.08) discard;\n${inTrench}`));
  sides.receiveShadow = true;
  sides.castShadow = true;
  const block = new THREE.Mesh(cliffs(plan.block), new THREE.MeshStandardMaterial({ map: soilFace(), roughness: 1 }));
  const rim = (y) => plan.block.map((p) => [p.x, y, p.z]);
  const lines = new Lines().through(rim(0), true).through(rim(-BLOCK), true);
  plan.block.forEach((p) => lines.through([[p.x, 0, p.z], [p.x, -BLOCK, p.z]]));
  group.add(top, floor, sides, block, lines.done(PAINT.edge));
  /** The round pit where someone should look. */
  const pit = (at, radius) => {
    const mesh = new THREE.Mesh(bands([ring({ x: 0, z: 0 }, radius)]), withCut(wall.clone(), uniforms, inTrench));
    mesh.position.set(at.x, 0, at.z);
    mesh.receiveShadow = true;
    return mesh;
  };
  return { group, uniforms, gapAt, pit };
}

// ---- buildings --------------------------------------------------------------------------

/** One building: its walls, a window for each home, and the tank on its roof. */
export function house(h, pane, material) {
  const group = new THREE.Group();
  const parts = new Parts();
  const [strong, faint] = [new Lines(), new Lines()];
  const { w, d, across, floors } = h;
  const top = BASE + floors * pane.tall;
  parts.box(w + 0.6, 0.12, d + 0.6, PAINT.plinth, 0, 0.06, 0).box(w, top, d, PAINT.wall, 0, top / 2, 0);
  const rim = 0.34;
  for (const side of [-1, 1]) {
    parts.box(0.09, rim, d, PAINT.wall, side * (w / 2 - 0.045), top + rim / 2, 0).box(w, rim, 0.09, PAINT.wall, 0, top + rim / 2, side * (d / 2 - 0.045));
  }
  strong.box(w, top + rim, d, 0, (top + rim) / 2, 0).box(w - 0.18, 0, d - 0.18, 0, top + rim, 0);
  for (let f = 0; f <= floors; f += 1) {
    const y = BASE + f * pane.tall;
    faint.through([[-w / 2, y, -d / 2], [w / 2, y, -d / 2], [w / 2, y, d / 2], [-w / 2, y, d / 2]], true);
  }
  const spots = [];
  for (let i = 0; i < h.homes; i += 1) {
    const x = ((i % across) - (across - 1) / 2) * pane.wide;
    const y = BASE + Math.floor(i / across) * pane.tall + 0.44;
    spots.push({ x, y });
    faint.box(0.46, 0.56, 0, x, y, d / 2 + 0.035);
  }
  const riser = across % 2 ? pane.wide / 2 : 0;
  if (h.kind === "school") {
    const [y, z] = [BASE + pane.tall + 0.02, d / 2 + 0.42];
    parts.box(w + 0.4, 0.07, 0.9, PAINT.slab, 0, y, z);
    strong.box(w + 0.4, 0.07, 0.9, 0, y, z);
    for (let i = 0; i <= across; i += 1) {
      parts.box(0.07, y, 0.07, PAINT.slab, (i / across - 0.5) * (w + 0.2), y / 2, d / 2 + 0.8);
    }
  } else {
    parts.box(1.1, 0.66, 0.95, PAINT.wall, -w * 0.31, top + 0.33, -d * 0.2);
    strong.box(1.1, 0.66, 0.95, -w * 0.31, top + 0.33, -d * 0.2);
  }
  parts.box(0.5, BASE - 0.08, 0.04, PAINT.steel, -w * 0.3, (BASE - 0.08) / 2 + 0.06, d / 2 + 0.01);
  group.add(parts.done(material), strong.done(PAINT.edge), faint.done(PAINT.faint));

  const glass = new THREE.MeshStandardMaterial({ roughness: 0.6 });
  glass.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.1;");
  };
  const windows = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.52, 0.05), glass, h.homes);
  const at = new THREE.Matrix4();
  spots.forEach((s, i) => {
    windows.setMatrixAt(i, at.makeTranslation(s.x, s.y, d / 2 + 0.02));
    windows.setColorAt(i, new THREE.Color(PAINT.quiet));
  });
  group.add(windows);

  const tank = new THREE.Group();
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.56, 28).translate(0, 0.28, 0), new THREE.MeshStandardMaterial({ color: PAINT.steel, roughness: 0.8 }));
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 18), new THREE.MeshStandardMaterial({ color: PAINT.slab, roughness: 0.8 }));
  lid.position.y = 0.59;
  drum.castShadow = true;
  tank.add(drum, lid);
  tank.position.set(riser, top + 0.02, -0.1);
  group.add(tank);
  group.position.set(h.x, 0, h.z);
  return { group, windows, tank, drum, lid, spots, riser, top };
}

/** The town's overhead tank: a bowl on columns. */
export function tower(material) {
  const group = new THREE.Group();
  const parts = new Parts();
  const high = 5.2;
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    parts.add(new THREE.CylinderGeometry(0.09, 0.1, high, 10), PAINT.slab, Math.cos(a) * 1.25, high / 2, Math.sin(a) * 1.25);
  }
  for (const y of [1.6, 3.4]) {
    parts.add(new THREE.TorusGeometry(1.25, 0.06, 8, 32).rotateX(Math.PI / 2), PAINT.slab, 0, y, 0);
  }
  parts.add(new THREE.CylinderGeometry(1.7, 1.75, 0.14, 32), PAINT.plinth, 0, 0.07, 0);
  const bowl = [[0, high - 0.1], [1.3, high - 0.1], [2.05, high + 0.75], [2.05, high + 1.95], [0.7, high + 2.45], [0, high + 2.5]];
  parts.add(new THREE.LatheGeometry(bowl.map(([x, y]) => new THREE.Vector2(x, y)), 48), PAINT.wall);
  const ringAt = (r, y) => Array.from({ length: 48 }, (_, i) => [Math.cos((i / 48) * Math.PI * 2) * r, y, Math.sin((i / 48) * Math.PI * 2) * r]);
  const lines = new Lines();
  for (const [r, y] of [[1.3, high - 0.1], [2.055, high + 0.75], [2.055, high + 1.95], [0.7, high + 2.45]]) {
    lines.through(ringAt(r, y), true);
  }
  group.add(parts.done(material), lines.done(PAINT.edge));
  return { group, mouth: high - 0.1, top: high + 2.5 };
}

/** The other houses of the area: low plain blocks that take no part, wherever there is room. */
export function surroundings(plan, gapAt, material) {
  const parts = new Parts();
  const lines = new Lines();
  for (const { x, z, w, d, h } of otherHouses(plan, gapAt)) {
    parts.box(w, h, d, PAINT.context, x, h / 2, z);
    lines.box(w, h, d, x, h / 2, z);
  }
  const group = new THREE.Group();
  if (parts.list.length) {
    group.add(parts.done(material), lines.done(PAINT.faint));
  }
  return group;
}

// ---- the place where contamination enters ----------------------------------------------------------

/** The drain that crosses above the water pipe, broken right over it. */
export function brokenDrain(material, { heading, radius }) {
  const parts = new Parts();
  const half = radius + 0.25;
  for (const side of [-1, 1]) {
    const long = half - 0.24;
    const piece = new THREE.CylinderGeometry(0.17, 0.17, long, 18, 1, true).rotateZ(Math.PI / 2);
    const lip = new THREE.TorusGeometry(0.17, 0.035, 8, 18).rotateY(Math.PI / 2);
    parts.add(piece.translate(side * (0.24 + long / 2), 0, 0).rotateY(-heading - Math.PI / 2), PAINT.drain, 0, -0.17, 0);
    parts.add(lip.translate(side * 0.24, 0, 0).rotateY(-heading - Math.PI / 2), PAINT.edge, 0, -0.17, 0);
  }
  return parts.done(material);
}

/** A joint at every place where a building joins the pipe. */
export function joints(spots, y) {
  const parts = new Parts();
  parts.add(new THREE.CylinderGeometry(0.5, 0.5, 0.16, 28), PAINT.steel).add(new THREE.CylinderGeometry(0.2, 0.2, 0.34, 18), PAINT.edge, 0, 0.24, 0);
  const mesh = new THREE.InstancedMesh(mergeGeometries(parts.list), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), spots.length);
  spots.forEach((j, i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(j.x, y + 0.36, j.z)));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** A soft shadow under the whole block, so it sits on the page instead of floating. */
export function underShadow(plan) {
  const { left, right, back, front } = plan.edge;
  const [wide, deep] = [right - left, front - back];
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const c = canvas.getContext("2d");
  const at = (p) => [48 + ((p.x - left) / wide) * 160, 48 + ((p.z - back) / deep) * 160];
  // Drawn far outside the picture, so only its blurred shadow lands inside.
  c.shadowColor = "rgba(23, 56, 74, 1)";
  c.shadowBlur = 30;
  c.shadowOffsetX = 600;
  c.beginPath();
  plan.block.forEach((p, i) => {
    const [x, y] = at(p);
    c[i ? "lineTo" : "moveTo"](x - 600, y);
  });
  c.closePath();
  c.fill();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wide * 1.6, deep * 1.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, opacity: 0.2, depthWrite: false, toneMapped: false }));
  mesh.position.set((left + right) / 2, -BLOCK - 0.5, (back + front) / 2 + 0.4);
  mesh.renderOrder = -1;
  return mesh;
}
