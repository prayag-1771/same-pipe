// Moving paint for the big city: sewage in its open-topped pipes, the lines that mark a pipe or a route, and rain.
import * as THREE from "three";

const NOISE = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}`;

/** For tubes(): a grey pipe cut open along its top, with dark sewage running in it. `aDirt` says how full it is. */
export function sewerMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, // tubes() turns its faces inwards.
    uniforms: { uTime: { value: 0 }, uRain: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float aCome; attribute float aDirt; attribute float aTurn;
      varying float vCome; varying float vFull; varying float vTurn; varying vec3 vUp;
      void main() { vCome = aCome; vFull = aDirt; vTurn = aTurn; vUp = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uRain; varying float vCome; varying float vFull; varying float vTurn; varying vec3 vUp;
      ${NOISE}
      void main() {
        float across = abs(vTurn - 0.25);
        float full = clamp(vFull + uRain * 0.75, 0.0, 1.0);
        float open = mix(0.095, 0.165, full);
        vec2 run = vec2(vCome * 0.9 - uTime * (0.8 + uRain * 1.5), (vTurn - 0.25) * 11.0);
        float swirl = noise(run) * 0.6 + noise(run * 2.4 + 2.0) * 0.4;
        vec3 sewage = mix(vec3(0.095, 0.066, 0.030), vec3(0.290, 0.205, 0.095), smoothstep(0.30, 0.80, swirl));
        sewage += vec3(0.14, 0.12, 0.08) * smoothstep(0.70, 0.86, swirl) * (0.5 + uRain);
        float sun = 0.55 + 0.45 * dot(normalize(vUp), normalize(vec3(-0.42, 0.72, 0.55)));
        vec3 pipe = vec3(0.50, 0.51, 0.47) * sun * (0.86 + 0.2 * noise(vec2(vCome * 3.0, vTurn * 24.0)));
        pipe = mix(pipe, vec3(0.68, 0.69, 0.63), smoothstep(open + 0.034, open + 0.004, across) * 0.85);
        pipe *= 1.0 - 0.3 * smoothstep(0.468, 0.484, abs(fract(vCome / 2.4) - 0.5));
        gl_FragColor = vec4(mix(pipe, sewage * (0.75 + 0.35 * smoothstep(open, 0.0, across)), smoothstep(open, open - 0.012, across)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** A flat band along `points` ({x, z}), `wide` across, at height `y`. Its uv.x is the distance along it. */
export function band(points, wide, y) {
  const position = [];
  const uv = [];
  const index = [];
  let far = 0;
  points.forEach((p, i) => {
    const before = points[Math.max(0, i - 1)];
    const after = points[Math.min(points.length - 1, i + 1)];
    far += Math.hypot(p.x - before.x, p.z - before.z);
    // At a bend the edges meet on the line that halves the corner.
    const unit = (a, b) => { const l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { x: (b.x - a.x) / l, z: (b.z - a.z) / l }; };
    const [u, v] = [i ? unit(before, p) : unit(p, after), i < points.length - 1 ? unit(p, after) : unit(before, p)];
    const m = { x: -(u.z + v.z), z: u.x + v.x };
    const l = Math.hypot(m.x, m.z) || 1;
    const grow = Math.min(1.8, 1 / Math.max(0.35, (m.x * -u.z + m.z * u.x) / l));
    for (const side of [-1, 1]) {
      position.push(p.x + (m.x / l) * side * (wide / 2) * grow, y, p.z + (m.z / l) * side * (wide / 2) * grow);
      uv.push(far, side / 2 + 0.5);
    }
    if (i) {
      const k = i * 2;
      index.push(k - 2, k - 1, k, k - 1, k + 1, k);
    }
  });
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  shape.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  shape.setIndex(index);
  return { shape, long: far };
}

/** What a band looks like: an outlined strip, arrows that move along it, dashes, or dots. */
export const LOOKS = { strip: 0, arrows: 1, dashes: 2, dots: 3 };

export function bandMaterial({ look, colour, strong = 1, wide = 1.5 }) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uLook: { value: LOOKS[look] }, uColour: { value: new THREE.Color(colour) }, uStrong: { value: strong }, uWide: { value: wide }, uShown: { value: 1e6 } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uLook; uniform vec3 uColour; uniform float uStrong; uniform float uWide; uniform float uShown; varying vec2 vUv;
      void main() {
        if (vUv.x > uShown) discard;
        float y = abs(vUv.y - 0.5) * 2.0; float a; vec3 colour = uColour;
        if (uLook < 0.5) { a = mix(0.34, 1.0, smoothstep(0.74, 0.82, y)); }
        else if (uLook < 1.5) {
          float s = fract((vUv.x + y * 0.75 - uTime * 2.4) / 1.9);
          float arrow = smoothstep(0.0, 0.05, s) * smoothstep(0.50, 0.44, s) * smoothstep(1.0, 0.92, y);
          a = max(0.40, arrow); colour = mix(uColour, vec3(1.0), arrow * 0.86);
        }
        else if (uLook < 2.5) { float s = fract(vUv.x / 1.5); a = smoothstep(0.0, 0.05, s) * smoothstep(0.62, 0.57, s) * smoothstep(1.0, 0.9, y); }
        else { a = smoothstep(0.42, 0.34, length(vec2(fract(vUv.x / (uWide * 0.9)) - 0.5, y * 0.42))); }
        gl_FragColor = vec4(colour, a * uStrong);
        #include <colorspace_fragment>
      }`,
  });
}

/** A pale layer over the whole picture. What is drawn after it stands out. */
export function paleness() {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, uniforms: { uStrong: { value: 0 }, uColour: { value: new THREE.Color(0xd9e4d6) } },
    vertexShader: "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: "uniform float uStrong; uniform vec3 uColour; void main() { gl_FragColor = vec4(uColour, uStrong * 0.7);\n#include <colorspace_fragment>\n}",
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh;
}

/**
 * Lines over everything else, for the pipes somebody points out: first a white rim under all of them, then their colour.
 * With `runs`, a soft light runs along them the way the water goes. `strong` is the value that shows and hides them.
 */
export function litLines(lines, colour, { runs, strong }) {
  const [position, side, uv, index] = [[], [], [], []];
  for (const points of lines) {
    const { shape } = band(points, 1, 0.3);
    const first = position.length / 3;
    const at = shape.attributes.position.array;
    for (let i = 0; i < at.length; i += 6) {
      const half = [0, 1, 2].map((k) => (at[i + 3 + k] - at[i + k]) / 2);
      position.push(...at.slice(i, i + 6));
      side.push(...half.map((h) => -h), ...half);
    }
    uv.push(...shape.attributes.uv.array);
    index.push(...[...shape.index.array].map((i) => i + first));
    shape.dispose();
  }
  const whole = new THREE.BufferGeometry();
  whole.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  whole.setAttribute("aSide", new THREE.Float32BufferAttribute(side, 3));
  whole.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  whole.setIndex(index);
  return [[0xffffff, 1.65, 0], [colour, 1, runs ? 1 : 0]].map(([paint, rim, run], i) => {
    const mesh = new THREE.Mesh(whole, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uStrong: strong, uColour: { value: new THREE.Color(paint) }, uWide: { value: 1 }, uRim: { value: rim }, uRun: { value: run } },
      // The lines were made one unit wide. How wide they look depends on how far away the city is.
      vertexShader: "attribute vec3 aSide; uniform float uWide; varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position + aSide * (uWide - 1.0), 1.0); }",
      fragmentShader: /* glsl */ `uniform float uTime; uniform float uStrong; uniform vec3 uColour; uniform float uRun; varying vec2 vUv;
        void main() {
          float light = uRun * pow(0.5 + 0.5 * sin(vUv.x * 0.7 - uTime * 4.2), 3.0);
          gl_FragColor = vec4(mix(uColour, vec3(1.0), light * 0.34), uStrong * smoothstep(1.0, 0.9, abs(vUv.y - 0.5) * 2.0));
          #include <colorspace_fragment>
        }`,
    }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 6 + i;
    return mesh;
  });
}

/** Rain over the city: thin leaning lines that fall. Raise `uStrong` to let it rain. */
export function rainfall({ edge }, drops = 2600) {
  const line = new THREE.PlaneGeometry(0.05, 1.7);
  const shape = new THREE.InstancedBufferGeometry();
  shape.index = line.index;
  shape.setAttribute("position", line.attributes.position);
  shape.setAttribute("uv", line.attributes.uv);
  const at = new Float32Array(drops * 3);
  for (let i = 0; i < drops; i += 1) {
    at[i * 3] = edge.left + ((i * 0.754877) % 1) * (edge.right - edge.left);
    at[i * 3 + 1] = (i * 0.618034) % 1;
    at[i * 3 + 2] = edge.back + ((i * 0.56984) % 1) * (edge.front - edge.back);
  }
  shape.setAttribute("aAt", new THREE.InstancedBufferAttribute(at, 3));
  shape.instanceCount = drops;
  const mesh = new THREE.Mesh(shape, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uStrong: { value: 0 }, uSpot: { value: new THREE.Vector3(0, 0, 1) } },
    vertexShader: /* glsl */ `attribute vec3 aAt; uniform float uTime; uniform vec3 uSpot; varying float vAlong;
      void main() {
        // Near the ground the same drops fall in a smaller field, around what the camera looks at.
        float size = uSpot.z; float high = 26.0 * size * (1.0 - fract(aAt.y + uTime * mix(1.9, 1.25, size)));
        vec4 seen = modelViewMatrix * vec4(uSpot.x + aAt.x * size + high * 0.16, high, uSpot.y + aAt.z * size, 1.0);
        // From far away the lines are drawn wider and longer, or nobody would see them.
        float tall = position.y * mix(0.42, 1.9, size);
        seen.xy += vec2(position.x * mix(0.42, 5.0, size) + tall * 0.16, tall);
        vAlong = uv.y; gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: "uniform float uStrong; uniform vec3 uSpot; varying float vAlong; void main() { gl_FragColor = vec4(mix(vec3(0.80, 0.89, 0.94), vec3(0.45, 0.60, 0.70), uSpot.z), uStrong * 0.55 * vAlong * (1.0 - vAlong) * 4.0); }",
  }));
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 4;
  return mesh;
}
