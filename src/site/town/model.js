// The model's parts: the ground with its dug-up streets, the buildings, the water tower, the
// low houses, trees and street lamps. Shapes and paint only; stage.js decides what they show.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { seeded } from "../../core/pipe.js";
import { PAINT, PLASTER, css } from "./paint.js";
import { BASE, LINE, TRENCH, cloudAt, cloudSpots, lampSpots, otherHouses, swell, treeSpots } from "./plan.js";

export const FLOOR = -1.42;
export const BLOCK = 1.75;
const REACH = 2.6;
const MASK_SCALE = 14;
const PAINT_SCALE = 32;
/** Layers of the ground: how deep each starts, and its colours at the top and the bottom. */
const LAYERS = [[0, "#8b9186", "#767c73"], [0.13, "#c9b294", "#b09674"], [0.34, "#b48c69", "#8a664a"]];

const plain = (geometry) => {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.deleteAttribute("uv");
  return g;
};

const CUBE = plain(new THREE.BoxGeometry(1, 1, 1)).attributes;

/** Collects painted shapes and joins them into one, so a building is one draw. */
export class Parts {
  constructor() {
    this.list = [];
    this.boxes = [];
  }

  add(geometry, colour, x = 0, y = 0, z = 0) {
    const g = plain(geometry).translate(x, y, z);
    const { r, g: green, b } = new THREE.Color(colour);
    const paint = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < paint.length; i += 3) {
      paint[i] = r;
      paint[i + 1] = green;
      paint[i + 2] = b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(paint, 3));
    this.list.push(g);
    return this;
  }

  /** A box, kept as seven numbers until shape() writes them all at once. */
  box(w, h, d, colour, x, y, z) {
    this.boxes.push([w, h, d, x, y, z, colour]);
    return this;
  }

  /** Everything collected so far as one shape. */
  shape() {
    const [corner, face] = [CUBE.position.array, CUBE.normal.array];
    const one = corner.length;
    const [position, normal, paint] = [0, 1, 2].map(() => new Float32Array(one * this.boxes.length));
    const colour = new THREE.Color();
    this.boxes.forEach(([w, h, d, x, y, z, c], n) => {
      colour.set(c);
      const at = n * one;
      normal.set(face, at);
      for (let i = 0; i < one; i += 3) {
        position[at + i] = corner[i] * w + x;
        position[at + i + 1] = corner[i + 1] * h + y;
        position[at + i + 2] = corner[i + 2] * d + z;
        paint[at + i] = colour.r;
        paint[at + i + 1] = colour.g;
        paint[at + i + 2] = colour.b;
      }
    });
    if (!this.boxes.length) {
      return mergeGeometries(this.list);
    }
    const boxes = new THREE.BufferGeometry();
    boxes.setAttribute("position", new THREE.BufferAttribute(position, 3));
    boxes.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
    boxes.setAttribute("color", new THREE.BufferAttribute(paint, 3));
    return this.list.length ? mergeGeometries([boxes, ...this.list]) : boxes;
  }

  done(material) {
    const mesh = new THREE.Mesh(this.shape(), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

export const painted = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0 });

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

export const GRAIN = /* glsl */ `
float speck(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float grain(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(speck(i), speck(i + vec2(1, 0)), f.x), mix(speck(i + vec2(0, 1)), speck(i + vec2(1, 1)), f.x), f.y);
}`;
const CUT = /* glsl */ `
uniform sampler2D uMask; uniform vec4 uGround; uniform vec3 uPit; uniform float uOpen; uniform float uFar;
varying vec2 vSpot;
${GRAIN}
vec2 street() { return texture2D(uMask, (vSpot - uGround.xy) / uGround.zw).rg * vec2(${REACH.toFixed(2)}, uFar); }
float inPit() { return uPit.z > 0.02 ? uPit.z - distance(vSpot, uPit.xy) : -9.0; }
`;

/** Adds the dug-up streets to an ordinary material. `cut` reads the mask, `code` runs for every dot. */
export function withCut(material, uniforms, code, cut = CUT) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vSpot;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = (modelMatrix * vec4(position, 1.0)).xz;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\n${cut}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${code}`);
  };
  material.customProgramCacheKey = () => cut + code;
  return material;
}

/** Straight bands of soil down the sides of a trench, along `points` pushed out by `half`. */
export function bands(lines, layers = LAYERS) {
  const position = [];
  const colour = [];
  const normal = [];
  const depths = layers.map(([from, high, low], i) => [from, layers[i + 1]?.[0] ?? -FLOOR, new THREE.Color(high), new THREE.Color(low)]);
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

/** Both edges of a trench, each with the direction that points into it. */
export function besides(points, half) {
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

export function ring(at, radius, corners = 32) {
  const around = Array.from({ length: corners + 1 }, (_, i) => (i / corners) * Math.PI * 2);
  return { line: around.map((a) => ({ x: at.x + Math.cos(a) * radius, z: at.z + Math.sin(a) * radius })), inward: around.map((a) => ({ x: -Math.cos(a), z: -Math.sin(a) })) };
}

/** The streets, plots and lawns, painted from above. */
function paintGround(plan, ways, gapAt) {
  const { left, right, back, front } = plan.edge;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round((right - left) * PAINT_SCALE);
  canvas.height = Math.round((front - back) * PAINT_SCALE);
  const c = canvas.getContext("2d");
  const random = seeded(77);
  c.scale(PAINT_SCALE, PAINT_SCALE);
  c.translate(-left, -back);
  c.fillStyle = css(PAINT.ground);
  c.fillRect(left, back, right - left, front - back);
  // Lawns, only where no street runs.
  for (let i = 0; i < 260; i += 1) {
    const [x, z, r] = [left + random() * (right - left), back + random() * (front - back), 0.9 + random() * 1.9];
    if (gapAt(x, z) > 2.5 && gapAt(x + r, z) > 2.2 && gapAt(x - r, z) > 2.2) {
      c.fillStyle = ["#7ea17a", "#86a881", "#779b73"][i % 3];
      c.beginPath();
      c.ellipse(x, z, r * 1.3, r, random() * 3, 0, 7);
      c.fill();
    }
  }
  // Streets run on past the last building to the edge of the block.
  const roads = ways.filter((w) => w.street).map((w) => w.points);
  const last = new Set(plan.pipes.map((p) => p.from));
  for (const h of plan.houses.filter((x) => !last.has(x.id))) {
    roads.push([h.joint, { x: h.joint.x > (left + right) / 2 ? right + 1 : left - 1, z: h.joint.z }]);
  }
  roads.push([plan.tank.joint, { x: left - 1, z: plan.tank.joint.z }], [{ x: plan.tank.x, z: back - 1 }, plan.tank.joint]);
  const stroke = (width, style, dash = []) => {
    c.lineWidth = width;
    c.strokeStyle = style;
    c.lineJoin = "round";
    c.lineCap = dash.length ? "butt" : "round";
    c.setLineDash(dash);
    for (const points of roads) {
      c.beginPath();
      points.forEach((p, i) => c[i ? "lineTo" : "moveTo"](p.x, p.z));
      c.stroke();
    }
    c.setLineDash([]);
  };
  stroke(4.5, "#829580");
  stroke(4.1, css(PAINT.kerb));
  stroke(3.5, css(PAINT.street));
  stroke(0.09, "#dfe5e4", [0.9, 0.8]);
  for (const h of plan.houses) {
    const plot = (grow, style) => {
      c.fillStyle = style;
      c.beginPath();
      c.roundRect(h.x - h.w / 2 - 0.9 - grow, h.z - h.d / 2 - 0.9 - grow, h.w + 1.8 + grow * 2, h.d + 1.55 + grow * 2, 0.5);
      c.fill();
    };
    plot(0.12, "#8a8f80");
    plot(0, css(PAINT.plot));
    if (h.kind === "school") {
      c.fillStyle = "#c39a77";
      c.fillRect(h.x + h.w / 2 + 1.2, h.z - 1.6, 3.4, 2.5);
      c.strokeStyle = "#f2ede0";
      c.lineWidth = 0.08;
      c.strokeRect(h.x + h.w / 2 + 1.4, h.z - 1.4, 3, 2.1);
      c.beginPath();
      c.arc(h.x + h.w / 2 + 2.9, h.z - 0.35, 0.5, 0, 7);
      c.stroke();
    }
    // Soft shade where the building meets the ground.
    c.save();
    c.shadowColor = "rgba(38, 48, 44, .6)";
    c.shadowBlur = 0.9 * PAINT_SCALE;
    c.fillStyle = "#6f746b";
    c.fillRect(h.x - h.w / 2, h.z - h.d / 2, h.w, h.d);
    c.restore();
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < 9000; i += 1) {
    c.fillStyle = i % 2 ? "rgba(255,255,255,.06)" : "rgba(30,45,30,.05)";
    c.fillRect(random() * canvas.width, random() * canvas.height, 2, 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** The cut face of the block, with stones in the red earth. */
export function soilFace() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const c = canvas.getContext("2d");
  const random = seeded(5);
  const deep = (d) => (d / BLOCK) * 256;
  LAYERS.forEach(([from, high, low], i) => {
    const to = LAYERS[i + 1]?.[0] ?? BLOCK;
    const fill = c.createLinearGradient(0, deep(from), 0, deep(to));
    fill.addColorStop(0, high);
    fill.addColorStop(1, low);
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(0, 256);
    for (let x = 0; x <= 1024; x += 16) {
      c.lineTo(x, i ? deep(from) + Math.sin(x / 1024 * Math.PI * 2 * (3 + i * 2) + i) * 1.6 + random() * 1.6 : 0);
    }
    c.lineTo(1024, 256);
    c.fill();
  });
  for (let i = 0; i < 420; i += 1) {
    const y = deep(0.42) + random() * (252 - deep(0.42));
    const r = 0.6 + random() ** 3 * 4.6;
    c.fillStyle = ["rgba(228,205,174,.4)", "rgba(88,58,38,.26)", "rgba(200,160,122,.4)"][i % 3];
    c.beginPath();
    c.ellipse(random() * 1024, y, r * 1.5, r, random(), 0, 7);
    c.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

/** The cut faces around the block, with the soil picture running on from one to the next. */
export function cliffs(block) {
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
 * Returns {group, uniforms, gapAt}; raising uniforms.uOpen digs the streets open.
 */
export function ground(plan, ways, lamps = (gapAt) => lampSpots(plan, gapAt)) {
  const { left, right, back, front } = plan.edge;
  const { mask, gapAt } = pipeMask(plan, ways);
  const uniforms = {
    uMask: { value: mask }, uGround: { value: new THREE.Vector4(left, back, right - left, front - back) },
    uPit: { value: new THREE.Vector3() }, uOpen: { value: -9 }, uFar: { value: plan.far },
  };
  const lit = lamps(gapAt);
  const group = new THREE.Group();
  const flat = (y) => {
    const shape = new THREE.ShapeGeometry(new THREE.Shape(plan.block.map((p) => new THREE.Vector2(p.x, -p.z)))).rotateX(-Math.PI / 2).translate(0, y, 0);
    const { position, uv } = shape.attributes;
    for (let i = 0; i < uv.count; i += 1) {
      uv.setXY(i, (position.getX(i) - left) / (right - left), 1 - (position.getZ(i) - back) / (front - back));
    }
    return shape;
  };
  const top = new THREE.Mesh(flat(0), withCut(new THREE.MeshStandardMaterial({ map: paintGround(plan, ways, gapAt), roughness: 0.92 }), uniforms, /* glsl */ `
    vec2 near = street();
    float open = smoothstep(0.0, 2.6, uOpen - near.y) * ${TRENCH.toFixed(2)};
    float inside = max(open > 0.03 ? open - near.x : -9.0, inPit()) - (grain(vSpot * 6.0) - 0.5) * 0.16;
    if (inside > 0.0) discard;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.17, 0.10), smoothstep(-0.42, -0.02, inside) * 0.75);`));
  top.receiveShadow = true;
  const floor = new THREE.Mesh(flat(FLOOR), new THREE.MeshStandardMaterial({ color: 0x86654a, roughness: 1 }));
  floor.receiveShadow = true;
  const wall = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const inTrench = `if (street().x < ${(TRENCH - 0.13).toFixed(2)}) discard;\ndiffuseColor.rgb *= 0.86 + 0.28 * grain(vec2(vSpot.x * 3.0 + vSpot.y * 2.0, gl_FragCoord.y * 0.02));`;
  const joints = [plan.tank.joint, ...plan.houses.map((h) => h.joint)];
  const sides = new THREE.Mesh(bands([...ways.flatMap((w) => besides(w.points, w.half)), ...joints.map((j) => ring(j, TRENCH))]), withCut(wall.clone(), uniforms, `if (inPit() > 0.08) discard;\n${inTrench}`));
  sides.receiveShadow = true;
  sides.castShadow = true;
  const block = new THREE.Mesh(cliffs(plan.block), new THREE.MeshStandardMaterial({ map: soilFace(), roughness: 1 }));
  group.add(top, floor, sides, block);
  /** The round pit where someone should look. */
  const pit = (at, radius) => {
    const mesh = new THREE.Mesh(bands([ring({ x: 0, z: 0 }, radius)]), withCut(wall.clone(), uniforms, inTrench));
    mesh.position.set(at.x, 0, at.z);
    mesh.receiveShadow = true;
    return mesh;
  };
  return { group, uniforms, gapAt, pit, lamps: lit };
}

// ---- buildings --------------------------------------------------------------------------

/** White letters on a painted board, as wide as asked. */
export function board(text, { wide, tall, colour, ink = "#ffffff", family = 'Inter, "IBM Plex Sans Devanagari", sans-serif', weight = 600 }) {
  const canvas = document.createElement("canvas");
  canvas.height = 128;
  canvas.width = Math.min(2048, Math.round((wide / tall) * 128));
  const c = canvas.getContext("2d");
  c.fillStyle = colour;
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.fillStyle = ink;
  c.textAlign = "center";
  c.textBaseline = "middle";
  let size = 84;
  do {
    c.font = `${weight} ${size}px ${family}`;
    size -= 4;
  } while (c.measureText(text).width > canvas.width * 0.92 && size > 24);
  c.fillText(text, canvas.width / 2, 67);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** A painted sign with a little light of its own, so its name can be read at this hour. */
const signBoard = (map) => new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.6 });

/** One building: its walls, a window for each home, and the tank on its roof. */
export function house(h, pane, material) {
  const group = new THREE.Group();
  const parts = new Parts();
  const { w, d, across, floors, colour } = h;
  const school = h.kind === "school";
  const top = BASE + floors * pane.tall;
  parts.box(w + 0.6, 0.12, d + 0.6, PAINT.plinth, 0, 0.06, 0).box(w, BASE, d, colour, 0, BASE / 2, 0);
  parts.add(new RoundedBoxGeometry(w, top - BASE + 0.06, d, 2, 0.05), PAINT.wall, 0, (top + BASE) / 2, 0);
  parts.box(w + 0.05, top - BASE, d * 0.26, colour, 0, (top + BASE) / 2, -d * 0.18);
  for (let f = 0; f <= floors; f += 1) {
    parts.box(w + 0.16, 0.07, d + 0.16, PAINT.slab, 0, BASE + f * pane.tall, 0);
  }
  const rim = 0.5;
  for (const side of [-1, 1]) {
    parts.box(0.1, rim, d + 0.12, PAINT.wall, side * (w / 2), top + rim / 2, 0);
    parts.box(w + 0.1, rim, 0.1, side > 0 ? colour : PAINT.wall, 0, top + rim / 2, side * (d / 2 + 0.01));
  }
  const spots = [];
  for (let i = 0; i < h.homes; i += 1) {
    const x = ((i % across) - (across - 1) / 2) * pane.wide;
    const y = BASE + Math.floor(i / across) * pane.tall + 0.46;
    spots.push({ x, y });
    parts.box(0.5, 0.62, 0.05, PAINT.dark, x, y, d / 2 + 0.005);
    parts.box(0.54, 0.05, 0.22, PAINT.slab, x, y - 0.33, d / 2 + 0.1).box(0.54, 0.15, 0.03, PAINT.wall, x, y - 0.24, d / 2 + 0.2);
  }
  const riser = across % 2 ? pane.wide / 2 : 0;
  if (school) {
    parts.add(new THREE.BoxGeometry(w + 0.5, 0.08, 1).rotateX(0.24), colour, 0, BASE + pane.tall + 0.02, d / 2 + 0.42);
    for (let i = 0; i <= across; i += 1) {
      parts.box(0.08, BASE + pane.tall - 0.1, 0.08, PAINT.wall, (i / across - 0.5) * (w + 0.2), (BASE + pane.tall - 0.1) / 2, d / 2 + 0.8);
    }
    parts.add(new THREE.CylinderGeometry(0.035, 0.045, 3.6, 8), PAINT.steel, w / 2 + 0.7, 1.8, d / 2 + 0.3);
    parts.add(new THREE.ConeGeometry(0.3, 0.8, 3).rotateZ(-Math.PI / 2).scale(1, 1, 0.12), colour, w / 2 + 1.12, 3.3, d / 2 + 0.3);
  } else {
    parts.box(1.1, 0.72, 0.95, PAINT.wall, -w * 0.31, top + 0.36, -d * 0.2).box(1.25, 0.07, 1.1, colour, -w * 0.31, top + 0.75, -d * 0.2);
    parts.add(new THREE.CylinderGeometry(0.016, 0.016, 1, 5), PAINT.steel, -w * 0.31 + 0.3, top + 1.25, -d * 0.2);
  }
  parts.box(0.5, BASE - 0.08, 0.05, PAINT.dark, -w * 0.3, (BASE - 0.08) / 2 + 0.06, d / 2 + 0.02);
  const sign = { wide: Math.max(w * 0.96, 3.4), tall: 0.56 };
  parts.box(sign.wide + 0.06, sign.tall + 0.06, 0.07, PAINT.wall, 0, top + 0.3, d / 2 + 0.29);
  const name = new THREE.Mesh(new THREE.PlaneGeometry(sign.wide, sign.tall), signBoard(board(h.name, { ...sign, colour, ink: "#f3efe4" })));
  name.position.set(0, top + 0.3, d / 2 + 0.33);
  group.add(name);

  group.add(parts.done(material));

  const glass = new THREE.MeshStandardMaterial({ roughness: 0.18, metalness: 0.1 });
  glass.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\nfloat lit = smoothstep(0.12, 0.3, max(diffuseColor.r, diffuseColor.b));\ntotalEmissiveRadiance += diffuseColor.rgb * lit * 0.45;");
  };
  const windows = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.5, 0.06), glass, h.homes);
  const at = new THREE.Matrix4();
  spots.forEach((s, i) => {
    windows.setMatrixAt(i, at.makeTranslation(s.x, s.y + 0.01, d / 2 + 0.03));
    windows.setColorAt(i, new THREE.Color(PAINT.quiet));
  });
  group.add(windows);

  const tank = new THREE.Group();
  const profile = [[0, 0], [0.42, 0], [0.42, 0.1], [0.45, 0.13], [0.42, 0.16], [0.42, 0.3], [0.45, 0.33], [0.42, 0.36], [0.42, 0.5], [0.3, 0.64], [0.16, 0.68]].map(([x, y]) => new THREE.Vector2(x, y));
  const drum = new THREE.Mesh(new THREE.LatheGeometry(profile, 24), new THREE.MeshStandardMaterial({ color: PAINT.drum, roughness: 0.42 }));
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 18), new THREE.MeshStandardMaterial({ color: 0x36424a, roughness: 0.42 }));
  lid.position.y = 0.7;
  drum.castShadow = true;
  lid.castShadow = true;
  tank.add(drum, lid);
  tank.position.set(riser, top + 0.06, -0.1);
  group.add(tank);
  group.position.set(h.x, 0, h.z);
  return { group, windows, tank, drum, lid, spots, riser, top };
}

/** The town's overhead tank: a bowl on columns, with the town's name around it. */
export function tower(town, material) {
  const group = new THREE.Group();
  const parts = new Parts();
  const high = 5.2;
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    parts.add(new THREE.CylinderGeometry(0.1, 0.12, high, 10), PAINT.tower, Math.cos(a) * 1.25, high / 2, Math.sin(a) * 1.25);
  }
  for (const y of [1.6, 3.4]) {
    parts.add(new THREE.TorusGeometry(1.25, 0.08, 8, 32).rotateX(Math.PI / 2), PAINT.tower, 0, y, 0);
  }
  parts.add(new THREE.CylinderGeometry(1.7, 1.75, 0.14, 32), PAINT.plinth, 0, 0.07, 0);
  const bowl = [[0, high - 0.1], [1.3, high - 0.1], [2.05, high + 0.75], [2.05, high + 0.82]];
  parts.add(new THREE.LatheGeometry(bowl.map(([x, y]) => new THREE.Vector2(x, y)), 40), PAINT.tower);
  const roof = [[2.05, high + 1.95], [2.16, high + 1.98], [2.16, high + 2.08], [1.5, high + 2.42], [0.7, high + 2.6], [0, high + 2.64]];
  parts.add(new THREE.LatheGeometry(roof.map(([x, y]) => new THREE.Vector2(x, y)), 40), PAINT.tower);
  parts.add(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 12), PAINT.band, 0, high + 2.72, 0);
  group.add(parts.done(material));
  const words = board(`${town.toUpperCase()}   •   पानी   •   `, { wide: 6.44, tall: 1.13, colour: css(PAINT.band), ink: "#f3efe4" });
  words.wrapS = THREE.RepeatWrapping;
  words.repeat.x = 2;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(2.06, 2.06, 1.13, 48, 1, true), signBoard(words));
  band.position.y = high + 1.385;
  band.rotation.y = -0.5;
  band.castShadow = true;
  group.add(band);
  return { group, mouth: high - 0.1, top: high + 2.9 };
}

/** Trees wherever there is room: round ones, and tall ashoka trees along the plots. */
export function trees(plan, gapAt, taken) {
  const spots = treeSpots(plan, gapAt, taken);
  const crown = new THREE.IcosahedronGeometry(1, 3);
  const bumps = crown.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < bumps.count; i += 1) {
    v.fromBufferAttribute(bumps, i);
    const k = 1 + 0.11 * Math.sin(v.x * 5.1 + 1) * Math.sin(v.y * 4.7) + 0.09 * Math.sin(v.z * 6.3 + v.y * 3);
    bumps.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  crown.computeVertexNormals();
  const leaves = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ roughness: 0.95 }), spots.length);
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.1, 1, 6).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: PAINT.trunk, roughness: 1 }), spots.length);
  const place = new THREE.Object3D();
  spots.forEach((s, i) => {
    place.rotation.set(0, s.turn, 0);
    place.position.set(s.x, s.tall ? 0.4 + s.size * 1.7 : 0.5 + s.size * 0.8, s.z);
    place.scale.set(s.size * (s.tall ? 0.5 : 0.86), s.size * (s.tall ? 1.75 : 0.8), s.size * (s.tall ? 0.5 : 0.86));
    place.updateMatrix();
    leaves.setMatrixAt(i, place.matrix);
    leaves.setColorAt(i, new THREE.Color(PAINT.leaf[i % 3]));
    place.position.y = 0;
    place.scale.set(1, 0.9, 1);
    place.updateMatrix();
    trunks.setMatrixAt(i, place.matrix);
  });
  for (const m of [leaves, trunks]) {
    m.castShadow = true;
    m.receiveShadow = true;
  }
  const group = new THREE.Group();
  group.add(leaves, trunks);
  return group;
}

/** A water drop, as everyone draws it: round below and pointed above. */
function dropShape() {
  const side = Array.from({ length: 15 }, (_, i) => {
    const t = i / 14;
    return new THREE.Vector2(Math.sin(Math.PI * t) * (1 - t) ** 0.75 * 0.5 + 1e-4, t * 1.25 - 0.4);
  });
  return new THREE.LatheGeometry(side, 16);
}

/** The clouds with their drops and lines, and `drift(time)` to move them. Every puff is the same round heap
    with a flat bottom, white above and rain grey below. */
export function clouds(plan) {
  const puff = new THREE.IcosahedronGeometry(1, 4);
  const points = puff.attributes.position;
  const tints = new Float32Array(points.count * 3);
  const [low, high] = [new THREE.Color(PAINT.rain), new THREE.Color(PAINT.cloud)];
  for (let i = 0; i < points.count; i += 1) {
    const [x, y, z] = [points.getX(i), points.getY(i), points.getZ(i)];
    const k = 1 + 0.05 * Math.sin(x * 4.3 + 1) * Math.sin(z * 4.9) + 0.04 * Math.sin(y * 5.7 + x * 2);
    points.setXYZ(i, x * k, (y < 0 ? y * 0.3 : y) * k, z * k);
    low.clone().lerp(high, THREE.MathUtils.smoothstep(y, -0.1, 0.85)).toArray(tints, i * 3);
  }
  puff.setAttribute("color", new THREE.BufferAttribute(tints, 3));
  puff.computeVertexNormals();
  const all = cloudSpots(plan);
  const mesh = new THREE.InstancedMesh(puff, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, emissive: PAINT.rain, emissiveIntensity: 0.14 }), all.reduce((sum, c) => sum + c.puffs.length, 0));
  // Under each one, a soft shadow on the table the town stands on.
  const shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: "varying vec2 vAt; void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }",
    fragmentShader: "varying vec2 vAt; void main() { gl_FragColor = vec4(0.05, 0.12, 0.08, 0.2 * smoothstep(1.0, 0.1, length(vAt))); }",
  }), all.length);
  const group = new THREE.Group();
  const drops = new THREE.InstancedMesh(dropShape(), new THREE.MeshStandardMaterial({ color: PAINT.clean, roughness: 0.25, emissive: PAINT.clean, emissiveIntensity: 0.35 }), all.reduce((sum, c) => sum + c.drops.length, 0));
  const lines = new THREE.InstancedMesh(new THREE.CapsuleGeometry(LINE.thick, LINE.long, 3, 8).rotateZ(-LINE.lean), drops.material, all.reduce((sum, c) => sum + c.lines.length, 0));
  group.add(shade, mesh, drops, lines);
  mesh.frustumCulled = shade.frustumCulled = drops.frustumCulled = lines.frustumCulled = false;
  const place = new THREE.Object3D();
  const drift = (time) => {
    let [i, k, l] = [0, 0, 0];
    for (const [n, cloud] of all.entries()) {
      const at = cloudAt(cloud, plan.edge, time);
      place.position.set(at.x + 0.8, -BLOCK, at.z - 0.6);
      place.scale.set(cloud.size * 4.6 * at.grown + 0.001, 1, cloud.size * 2.5 * at.grown + 0.001);
      place.updateMatrix();
      shade.setMatrixAt(n, place.matrix);
      for (const p of cloud.puffs) {
        place.position.set(at.x + p.x * at.grown, at.y, at.z + p.z * at.grown);
        place.scale.setScalar(Math.max(0.001, p.r * at.grown));
        place.updateMatrix();
        mesh.setMatrixAt(i, place.matrix);
        i += 1;
      }
      for (const d of cloud.drops) {
        place.position.set(at.x + d.x * at.grown, at.y - d.below, at.z + d.z);
        place.scale.setScalar(Math.max(0.001, 0.8 * swell(d, time) * at.grown));
        place.updateMatrix();
        drops.setMatrixAt(k, place.matrix);
        k += 1;
      }
      for (const s of cloud.lines) {
        place.position.set(at.x + s.x * at.grown, at.y - s.below, at.z + s.z);
        place.scale.setScalar(Math.max(0.001, at.grown));
        place.updateMatrix();
        lines.setMatrixAt(l, place.matrix);
        l += 1;
      }
    }
    mesh.instanceMatrix.needsUpdate = shade.instanceMatrix.needsUpdate = drops.instanceMatrix.needsUpdate = lines.instanceMatrix.needsUpdate = true;
  };
  drift(0);
  return { group, shade, drift };
}

// ---- the place where contamination enters ------------------------------------------------

/** A traffic cone, a heap of soil and a cracked drain over the water pipe. */
export function dig(material, { heading, radius, drain }) {
  const parts = new Parts();
  for (const a of [0.55, 2.4, 3.75, 5.6]) {
    const [x, z] = [Math.cos(a) * (radius + 0.55), Math.sin(a) * (radius + 0.55)];
    parts.box(0.5, 0.05, 0.5, PAINT.dark, x, 0.03, z).add(new THREE.ConeGeometry(0.19, 0.62, 16), PAINT.cone, x, 0.36, z).add(new THREE.CylinderGeometry(0.105, 0.135, 0.12, 16), 0xffffff, x, 0.38, z);
  }
  const heap = new THREE.IcosahedronGeometry(1, 3);
  const p = heap.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 1 + 0.16 * Math.sin(x * 6 + z * 3) + 0.1 * Math.sin(z * 9 + y * 5);
    p.setXYZ(i, x * k * 1.25, Math.max(0, y) * k * 0.72, z * k * 0.9);
  }
  heap.computeVertexNormals();
  parts.add(heap, PAINT.soil, Math.cos(heading + Math.PI / 2) * -(radius + 1.7), 0, Math.sin(heading + Math.PI / 2) * -(radius + 1.7));
  const group = new THREE.Group();
  if (drain) {
    // The drain crosses above the water pipe and has a hole right over it.
    const half = radius + 0.25;
    for (const side of [-1, 1]) {
      const long = half - 0.24;
      const piece = new THREE.CylinderGeometry(0.17, 0.17, long, 18, 1, true).rotateZ(Math.PI / 2);
      const lip = new THREE.TorusGeometry(0.17, 0.035, 8, 18).rotateY(Math.PI / 2);
      parts.add(piece.translate(side * (0.24 + long / 2), 0, 0).rotateY(-heading - Math.PI / 2), 0x9aa49c, 0, -0.17, 0);
      parts.add(lip.translate(side * 0.24, 0, 0).rotateY(-heading - Math.PI / 2), 0x6d7a74, 0, -0.17, 0);
    }
  }
  const mesh = parts.done(material);
  group.add(mesh);
  return group;
}

/** A valve with a wheel, at every place where a building joins the pipe. The ones that were closed are red and larger. */
export function valves(joints, y, { colour = PAINT.band, size = 1 } = {}) {
  const parts = new Parts();
  parts.add(new THREE.SphereGeometry(0.46, 20, 14), PAINT.steel).add(new THREE.CylinderGeometry(0.2, 0.24, 0.42, 14), PAINT.steel, 0, 0.42, 0)
    .add(new THREE.CylinderGeometry(0.06, 0.06, 0.4, 8), PAINT.dark, 0, 0.78, 0).add(new THREE.TorusGeometry(0.32, 0.062, 8, 26).rotateX(Math.PI / 2), colour, 0, 0.96, 0);
  for (const turn of [0, Math.PI / 2]) {
    parts.add(new THREE.CylinderGeometry(0.035, 0.035, 0.62, 6).rotateZ(Math.PI / 2).rotateY(turn), colour, 0, 0.96, 0);
  }
  const mesh = new THREE.InstancedMesh(parts.shape(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), joints.length);
  joints.forEach((j, i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(size, size, size).setPosition(j.x, y, j.z)));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** The valve of one building's tank, on the pipe up its wall, with a wheel anyone can see. It turns
 *  blue when open and red when closed. */
export function tankValve() {
  const group = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: PAINT.band, roughness: 0.38 });
  const steel = new THREE.MeshStandardMaterial({ color: PAINT.steel, roughness: 0.4, metalness: 0.2 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.21, 18, 12), steel);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.36, 8).rotateX(Math.PI / 2).translate(0, 0, 0.2), steel);
  const spokes = [0, Math.PI / 3, (Math.PI * 2) / 3].map((turn) => new THREE.CylinderGeometry(0.036, 0.036, 0.7, 6).rotateZ(turn));
  const wheel = new THREE.Mesh(mergeGeometries([new THREE.TorusGeometry(0.37, 0.07, 10, 30), ...spokes].map((g) => g.toNonIndexed())), paint);
  wheel.position.z = 0.4;
  [body, stem, wheel].forEach((part) => { part.castShadow = true; });
  group.add(body, stem, wheel);
  return { group, wheel, paint };
}

/** The low houses of the area. They take no part, so they are plain, with a light on here and there. */
export function neighbourhood(plan, gapAt, material) {
  const spots = otherHouses(plan, gapAt);
  const parts = new Parts();
  const glow = new Parts();
  const random = seeded(52);
  spots.forEach(({ x, z, w, d, h }, i) => {
    const plaster = PLASTER[i % PLASTER.length];
    parts.box(w, h, d, plaster, x, h / 2, z).box(w + 0.1, 0.06, d + 0.1, PAINT.slab, x, h + 0.03, z);
    for (const side of [-1, 1]) {
      parts.box(0.06, 0.2, d + 0.06, plaster, x + (side * w) / 2, h + 0.13, z).box(w, 0.2, 0.06, plaster, x, h + 0.13, z + (side * d) / 2);
    }
    if (i % 2) {
      parts.add(new THREE.CylinderGeometry(0.17, 0.17, 0.32, 14), PAINT.drum, x + w * 0.24, h + 0.22, z - d * 0.2);
    } else {
      parts.box(0.5, 0.42, 0.42, plaster, x - w * 0.2, h + 0.27, z - d * 0.2);
    }
    parts.box(0.2, Math.min(0.42, h * 0.62), 0.03, PAINT.dark, x - w * 0.25, Math.min(0.42, h * 0.62) / 2, z + d / 2 + 0.01);
    const lit = random() < 0.4;
    (lit ? glow : parts).box(0.24, 0.2, 0.03, lit ? 0x8fa9b3 : PAINT.dark, x + w * 0.2, h * 0.62, z + d / 2 + 0.01);
  });
  const group = new THREE.Group();
  if (spots.length) {
    group.add(parts.done(material));
  }
  if (glow.boxes.length) {
    const lights = glow.done(new THREE.MeshBasicMaterial({ vertexColors: true }));
    lights.castShadow = false;
    group.add(lights);
  }
  return { group, spots };
}

/** Street lamps, switched off: a pole with an arm. */
export function streetLamps(spots, material) {
  const group = new THREE.Group();
  if (!spots.length) {
    return group;
  }
  const poles = new Parts();
  const heads = new Parts();
  const high = 2.3;
  const at = [];
  for (const { x, z, reach } of spots) {
    const [ax, az] = [x + reach.x * 0.62, z + reach.z * 0.62];
    poles.add(new THREE.CylinderGeometry(0.035, 0.05, high, 8), PAINT.steel, x, high / 2, z);
    poles.add(new THREE.CylinderGeometry(0.026, 0.026, 0.66, 6).rotateZ(Math.PI / 2).rotateY(Math.atan2(-reach.z, reach.x)), PAINT.steel, (x + ax) / 2, high - 0.02, (z + az) / 2);
    heads.add(new THREE.BoxGeometry(0.34, 0.06, 0.15).rotateY(Math.atan2(-reach.z, reach.x)), PAINT.lamp, ax, high - 0.06, az);
    at.push(ax, high - 0.1, az);
  }
  const lights = heads.done(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  lights.castShadow = false;
  group.add(poles.done(material), lights);
  return group;
}

/** The table the model stands on: its shadow, and a faint survey grid that fades out. */
export function table(plan) {
  const { left, right, back, front } = plan.edge;
  const [wide, deep] = [right - left, front - back];
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const c = canvas.getContext("2d");
  const at = (p) => [64 + ((p.x - left) / wide) * 128, 64 + ((p.z - back) / deep) * 128];
  // Drawn far outside the picture, so only its blurred shadow lands inside.
  c.shadowColor = "#000";
  c.shadowBlur = 26;
  c.shadowOffsetX = 600;
  c.beginPath();
  plan.block.forEach((p, i) => {
    const [x, y] = at(p);
    c[i ? "lineTo" : "moveTo"](x - 600, y);
  });
  c.closePath();
  c.fill();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wide * 4, deep * 5).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uShade: { value: new THREE.CanvasTexture(canvas) }, uSize: { value: new THREE.Vector2(wide, deep) } },
    vertexShader: "varying vec2 vAt; void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */ `uniform sampler2D uShade; uniform vec2 uSize; varying vec2 vAt;
      float lines(vec2 p, float step) { vec2 g = abs(fract(p / step - 0.5) - 0.5) * step / fwidth(p); return 1.0 - min(min(g.x, g.y), 1.0); }
      void main() {
        vec2 q = vAt / uSize;
        float dark = texture2D(uShade, vec2(q.x, -q.y) * 0.5 + 0.5).a * step(max(abs(q.x), abs(q.y)), 0.99);
        float fade = smoothstep(1.7, 0.35, length(q * vec2(0.85, 0.62)));
        float net = max(lines(vAt, 4.0) * 0.55, lines(vAt, 20.0)) * fade * (1.0 - dark) * 0.12;
        gl_FragColor = vec4(mix(vec3(0.03, 0.08, 0.10), vec3(0.10, 0.26, 0.33), step(0.001, net)), max(net, dark * 0.42));
        #include <colorspace_fragment>
      }`,
  }));
  mesh.position.set((left + right) / 2, -BLOCK - 0.02, (back + front) / 2);
  mesh.renderOrder = -1;
  return mesh;
}

/** A clear morning sky, only to be mirrored in glass and paint. */
export function morningSky(renderer) {
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: "varying vec3 vAt; void main() { vAt = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */ `varying vec3 vAt;
      void main() {
        float up = vAt.y;
        vec3 sky = mix(vec3(0.82, 0.88, 0.90), vec3(0.36, 0.56, 0.72), smoothstep(0.0, 0.75, up));
        sky += vec3(1.0, 0.95, 0.86) * smoothstep(0.55, 0.0, abs(up - 0.62)) * smoothstep(-0.1, 0.9, dot(normalize(vAt.xz + 1e-4), normalize(vec2(-0.8, 0.6)))) * 0.5;
        gl_FragColor = vec4(mix(vec3(0.42, 0.42, 0.36), sky, smoothstep(-0.08, 0.02, up)), 1.0);
      }`,
  })));
  const maker = new THREE.PMREMGenerator(renderer);
  const { texture } = maker.fromScene(scene, 0.03);
  maker.dispose();
  return texture;
}
