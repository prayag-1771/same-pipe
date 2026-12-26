// Reads a chlorine test strip from a photo. The strip lies next to the colour chart from its own box,
// and all three spots are read from the same photo. So the light, the camera and the maker of the
// strip do not matter much: they change the chart in the same way as the strip.
// It shows chlorine, not germs. It has been tried on made-up photos only (tests/sim_strip.mjs).

/** Under this share of the way from the chart's "0" to its "0.5" there is almost no chlorine, and
 *  over the other one there is some. The World Health Organization asks for 0.2 mg/L at the tap. */
export const ALMOST_NONE = 0.3;
export const SOME = 0.56;
/** Two chart colours closer than this look the same in the photo, so nothing can be read from it. */
const TOO_CLOSE = 7;
/** Shade over one spot changes how light it is much more than its colour, so lightness counts less. */
const LIGHTNESS = 0.45;

const linear = (v) => (v <= 10.31 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const root = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);

/** A colour as people see it: how light, how red or green, how yellow or blue (CIE Lab). */
export function seen([red, green, blue]) {
  const [r, g, b] = [red, green, blue].map(linear);
  const x = root((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505);
  const y = root(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = root((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
  return [(116 * y - 16) * LIGHTNESS, 500 * (x - y), 200 * (y - z)];
}

/** The middle colour of a small round spot. The middle one, so a glint or a speck does not count. */
export function colourAt({ data, width, height }, { x, y }, radius) {
  const parts = [[], [], []];
  for (let v = Math.max(0, Math.round(y - radius)); v <= Math.min(height - 1, y + radius); v += 1) {
    for (let u = Math.max(0, Math.round(x - radius)); u <= Math.min(width - 1, x + radius); u += 1) {
      if ((u - x) ** 2 + (v - y) ** 2 <= radius ** 2) {
        const at = (v * width + u) * 4;
        parts.forEach((list, i) => list.push(data[at + i]));
      }
    }
  }
  return parts.map((list) => list.sort((a, b) => a - b)[list.length >> 1] ?? 0);
}

/**
 * `pad` is the wet pad of the strip, `zero` the chart's "0" and `some` the chart's "0.5", as [r, g, b].
 * Returns {level: "none"|"ok"|"unsure"|"retake", share}. `share` is how far the pad is from "0" to "0.5".
 */
export function readStrip({ pad, zero, some }) {
  const [p, a, b] = [pad, zero, some].map(seen);
  const way = b.map((v, i) => v - a[i]);
  const from = p.map((v, i) => v - a[i]);
  const long = Math.hypot(...way);
  if (long < TOO_CLOSE) {
    return { level: "retake", share: 0 };
  }
  const share = from.reduce((sum, v, i) => sum + v * way[i], 0) / long ** 2;
  // A colour that is nowhere near the chart was not the pad: a finger, the table, the box.
  const beside = Math.hypot(...from.map((v, i) => v - share * way[i]));
  if (beside > 9 + 0.5 * long * Math.max(1, share) || share < -0.6) {
    return { level: "retake", share };
  }
  return { level: share < ALMOST_NONE ? "none" : share > SOME ? "ok" : "unsure", share };
}
