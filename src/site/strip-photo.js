// Draws made-up photos of a chlorine strip lying under its colour chart, as plain pixels. The page
// shows one to try the reading with, and tests/sim_strip.mjs checks thousands of them. The light is
// made worse on purpose: yellow or blue lamps, a shadow across the table, a dim room, camera noise.
import { seeded } from "../core/pipe.js";

export const WIDE = 480;
export const HIGH = 320;
/** The chart's squares, in mg/L, as on the boxes sold for swimming pools and drinking water. */
export const CHART = [0, 0.5, 1, 3];
/** What a pad looks like without chlorine and with a lot, for three common kinds of strip. */
export const KINDS = { pink: [[250, 244, 232], [206, 46, 120]], violet: [[246, 243, 236], [96, 58, 150]], yellow: [[250, 248, 240], [222, 170, 22]] };

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const inside = (x, y, [left, top, w, h]) => x >= left && x < left + w && y >= top && y < top + h;

/** The colour a pad takes at so much chlorine: quick at first, then slower. */
export const padColour = (kind, chlorine) => mix(...KINDS[kind], 1 - Math.exp(-chlorine / 1.1));

/**
 * Returns {data, width, height, spots: {pad, zero, some}}. `light` multiplies red, green and blue,
 * `shadow` darkens one side by that share, `hand` puts the strip alone in the shade of a hand,
 * `contrast` is what a camera does to make a picture livelier, `noise` is in steps of 255.
 * With `around`, only the pixels that close to the three spots are drawn, which is much faster.
 */
export function stripPhoto({ chlorine, kind = "pink", light = [1, 1, 1], shadow = 0, hand = 0, contrast = 1, noise = 5, seed = 1, around = 0 }) {
  const random = seeded(seed);
  const data = new Uint8ClampedArray(WIDE * HIGH * 4);
  const card = [36, 34, 408, 138];
  const squares = CHART.map((_, i) => [60 + i * 94, 66, 74, 74]);
  const strip = [70, 226, 330, 44];
  const pad = [82, 230, 44, 36];
  const colours = CHART.map((c) => padColour(kind, c));
  const wet = padColour(kind, chlorine);
  const middle = ([left, top, w, h]) => ({ x: left + w / 2, y: top + h / 2 });
  const spots = { pad: middle(pad), zero: middle(squares[0]), some: middle(squares[1]) };
  const areas = around ? Object.values(spots).map(({ x, y }) => [x - around, x + around, y - around, y + around]) : [[0, WIDE - 1, 0, HIGH - 1]];
  const camera = (v) => 255 * (Math.min(1, Math.max(0, v / 255)) ** contrast);
  for (const [left, right, top, bottom] of areas) {
    for (let y = top; y <= bottom; y += 1) {
      for (let x = left; x <= right; x += 1) {
        paint(x, y);
      }
    }
  }
  return { data, width: WIDE, height: HIGH, spots };

  function paint(x, y) {
    const at = squares.findIndex((s) => inside(x, y, s));
    const wood = [168, 134, 98].map((v) => v + 9 * Math.sin(y / 7 + Math.sin(x / 60) * 2));
    const own = inside(x, y, pad) ? wet : inside(x, y, strip) ? [246, 246, 244] : at >= 0 ? colours[at] : inside(x, y, card) ? [252, 252, 250] : wood;
    const lit = (1 - shadow * Math.min(1, Math.max(0, (x + y * 0.6) / (WIDE + HIGH * 0.6)))) * (y > 200 ? 1 - hand : 1);
    const grain = (random() + random() - 1) * noise;
    own.forEach((v, i) => { data[(y * WIDE + x) * 4 + i] = camera(v * light[i] * lit) + grain; });
    data[(y * WIDE + x) * 4 + 3] = 255;
  }
}
