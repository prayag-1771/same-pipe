// The town's colours, shared by the 3D model and the drawing. It is early morning, when the
// water comes, so walls and streets are quiet and the water and the lit windows carry the colour.
export const PAINT = {
  clean: 0x4fb0e0, dirty: 0xd08a2c, quiet: 0x2a3a44, wall: 0xe6e0d3, slab: 0xc9c5ba, plinth: 0x8a9496, dark: 0x18232a, steel: 0x7d929d, drum: 0x1d262c,
  leaf: [0x3b6b4c, 0x4a7a55, 0x2f5a42], trunk: 0x57402e, soil: 0x9a5434, alarm: 0xcf3227, cone: 0xe07a35, tower: 0xe4e1d8, band: 0x2f6b8e, lamp: 0xffd9a0,
  ground: 0x4d5a5c, street: 0x39454b, kerb: 0x7b878a, plot: 0x66716f, ink: 0xdcebf1,
};
/** The painted base and sign of each building. None of them is the red that means "do not drink". */
const COATS = ["#3d6f63", "#7a5a3c", "#6b4f78", "#5b7040", "#33617f", "#3f7048", "#4a5f8c", "#3f7480"];
export const coatOf = (id) => COATS[[...id].reduce((sum, c) => (sum * 19 + c.codePointAt(0)) % 8191, 10) % COATS.length];
/** Plaster colours of the low houses around, which take no part. */
export const PLASTER = [0xb9ad98, 0xa8b0ac, 0xb59f86, 0x9fa99b, 0xc2b8a4, 0x98a5ad];

/** The colour `t` of the way from one to another, as the page writes colours. */
export function mix(a, b, t) {
  const part = (shift) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t) << shift;
  return `#${(part(16) | part(8) | part(0)).toString(16).padStart(6, "0")}`;
}
export const css = (colour) => mix(colour, colour, 0);
