// The town's colours, shared by the 3D model and the drawing. It is a clear
// morning: light walls, green trees and grey streets, all muted, so the water stays the brightest.
export const PAINT = {
  clean: 0x2f9ad2, dirty: 0xc27a1c, quiet: 0x52646d, wall: 0xefe9dc, slab: 0xd8d1c1, plinth: 0x9ba3a0, dark: 0x33444c, steel: 0x8b9aa0, drum: 0x3a474d,
  leaf: [0x5a8555, 0x699664, 0x4c7348], trunk: 0x6f5a45, soil: 0x9a7455, alarm: 0xcf3a2b, cone: 0xe07a35, tower: 0xeae5da, band: 0x2f7196, lamp: 0xe9ecea, cloud: 0xe4e9eb, rain: 0x84919a,
  ground: 0x8eaa8a, street: 0x78868b, kerb: 0xc6cbc5, plot: 0xcac5b4,
};
/** The painted base and sign of each building. None of them is the red that means "do not drink". */
const COATS = ["#3d6f63", "#7a5f45", "#66557a", "#4a6c46", "#33617f", "#43693e", "#4a5f8c", "#3f7480"];
export const coatOf = (id) => COATS[[...id].reduce((sum, c) => (sum * 19 + c.codePointAt(0)) % 8191, 10) % COATS.length];
/** Plaster colours of the low houses around, which take no part. */
export const PLASTER = [0xd9ceb9, 0xcdd2cc, 0xd6c5ae, 0xc6cfc2, 0xe0d8c6, 0xc3ccd0];

/** The colour `t` of the way from one to another, as the page writes colours. */
export function mix(a, b, t) {
  const part = (shift) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t) << shift;
  return `#${(part(16) | part(8) | part(0)).toString(16).padStart(6, "0")}`;
}
export const css = (colour) => mix(colour, colour, 0);
