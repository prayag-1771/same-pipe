// Pipes with water you can see. One mesh holds every pipe, and each point on it knows how far
// its water has come, so the water can run in from the tank and turn brown where contamination enters.
import * as THREE from "three";

export const PIPE_Y = -0.74;
const ROUND = 16;

const vertex = /* glsl */ `
attribute float aCome; attribute float aDirt; attribute float aTurn; attribute float aWas;
varying float vCome; varying float vDirt; varying float vTurn; varying float vWas; varying vec3 vNormal2; varying vec3 vEye;
void main() {
  vCome = aCome; vDirt = aDirt; vTurn = aTurn; vWas = aWas;
  vec4 seen = modelViewMatrix * vec4(position, 1.0);
  vNormal2 = normalize(normalMatrix * normal); vEye = -seen.xyz;
  gl_Position = projectionMatrix * seen;
}`;

const fragment = /* glsl */ `
uniform float uTime; uniform float uFront; uniform float uLit;
varying float vCome; varying float vDirt; varying float vTurn; varying float vWas; varying vec3 vNormal2; varying vec3 vEye;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec2 run = vec2(vCome * 1.15 - uTime * 2.6, sin(vTurn * 6.2831) * 1.4);
  float swirl = noise(run) * 0.62 + noise(run * 2.7 + 4.0) * 0.38;
  vec3 clean = mix(vec3(0.01, 0.23, 0.46), vec3(0.14, 0.62, 0.90), smoothstep(0.28, 0.78, swirl));
  vec3 dirty = mix(vec3(0.30, 0.13, 0.015), vec3(0.80, 0.42, 0.06), smoothstep(0.22, 0.82, swirl));
  float mixing = clamp(vDirt + (swirl - 0.5) * 0.9 * smoothstep(0.0, 0.2, vDirt) * smoothstep(1.0, 0.8, vDirt), 0.0, 1.0);
  vec3 colour = mix(clean, dirty, mixing);
  float here = smoothstep(uFront, uFront - 0.5, vCome);
  colour = mix(vWas < -1.5 ? vec3(0.17, 0.42, 0.30) : vWas < -0.5 ? vec3(0.40, 0.45, 0.47) : mix(clean, dirty, clamp(vWas, 0.0, 1.0)), colour, here);
  colour += vec3(0.55, 0.7, 0.8) * smoothstep(1.1, 0.0, abs(vCome - uFront + 0.5)) * here;
  vec3 n = normalize(vNormal2), e = normalize(vEye);
  float rim = pow(1.0 - abs(dot(n, e)), 2.2);
  colour = mix(colour, mix(vec3(0.62, 0.80, 0.90), vec3(0.92, 0.74, 0.46), vDirt * here), rim * 0.42);
  float shine = pow(max(dot(reflect(-normalize(vec3(-0.35, 0.8, 0.55)), n), e), 0.0), 42.0);
  colour += vec3(shine * 0.75);
  gl_FragColor = vec4(colour * uLit, 1.0);
  #include <colorspace_fragment>
}`;

export function waterMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: vertex, fragmentShader: fragment,
    uniforms: { uTime: { value: 0 }, uFront: { value: 0 }, uLit: { value: 1 } },
  });
}

/**
 * Tubes along `runs`: [{points: Vector3[], start, dirt: (share) => 0..1, was, radius, round}].
 * `start` is the distance the water has come when it enters the run, `round` the corners of the tube. `was`
 * is like `dirt`, for the water that stood there before; -1 means the pipe was empty, -2 a backup pipe that waits.
 */
export function tubes(runs) {
  const position = [];
  const normal = [];
  const come = [];
  const dirt = [];
  const old = [];
  const turn = [];
  const index = [];
  const along = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  const out = new THREE.Vector3();
  for (const { points, start, dirt: dirtAt, was = () => -1, radius, round = ROUND } of runs) {
    let far = 0;
    const whole = points.reduce((sum, p, i) => (i ? sum + p.distanceTo(points[i - 1]) : 0), 0) || 1;
    const first = position.length / 3;
    points.forEach((p, i) => {
      far += i ? p.distanceTo(points[i - 1]) : 0;
      along.subVectors(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]).normalize();
      // A pipe that climbs a wall has no "up" of its own, so it borrows one.
      side.crossVectors(along, Math.abs(along.y) > 0.8 ? up.set(0, 0, 1) : up.set(0, 1, 0)).normalize();
      up.crossVectors(side, along).normalize();
      for (let k = 0; k <= round; k += 1) {
        const a = (k / round) * Math.PI * 2;
        out.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
        position.push(p.x + out.x * radius, p.y + out.y * radius, p.z + out.z * radius);
        normal.push(out.x, out.y, out.z);
        come.push(start + far);
        dirt.push(dirtAt(far / whole));
        old.push(was(far / whole));
        turn.push(k / round);
        if (i && k) {
          const here = first + i * (round + 1) + k;
          const back = here - round - 1;
          index.push(back - 1, back, here - 1, back, here, here - 1);
        }
      }
    });
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  shape.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  shape.setAttribute("aCome", new THREE.Float32BufferAttribute(come, 1));
  shape.setAttribute("aDirt", new THREE.Float32BufferAttribute(dirt, 1));
  shape.setAttribute("aWas", new THREE.Float32BufferAttribute(old, 1));
  shape.setAttribute("aTurn", new THREE.Float32BufferAttribute(turn, 1));
  shape.setIndex(index);
  return shape;
}
