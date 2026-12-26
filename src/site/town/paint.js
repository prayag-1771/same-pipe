// The town's colours, shared by the 3D model and the drawing. It is a maker's model: the eight
// buildings are pale, everything around them is dark, and only the water has a colour.
export const PAINT = {
  clean: 0x5dbcec, dirty: 0xc9822b, quiet: 0x3b3933, wall: 0xe9e4d8, slab: 0xd3cdbf, plinth: 0x4a473f, dark: 0x1b1a17, steel: 0x8f8b80, drum: 0x34322d,
  leaf: [0x5d6657, 0x6a7362, 0x4f584a], trunk: 0x3a362f, soil: 0x4d3d30, alarm: 0xd8432f, cone: 0xd0702f, tower: 0xe9e4d8, band: 0x3a5d70, lamp: 0xf3e3c4,
  ground: 0x3a3831, street: 0x262520, kerb: 0x57534a, plot: 0x4b483f, ink: 0xf2f0ea,
};
/** The base and sign of each building: stone tones, close together, so none looks like a signal. */
const COATS = ["#5b564b", "#6a6051", "#4f4d47", "#615c50", "#565046", "#6b665a", "#4c4a42", "#5f594c"];
export const coatOf = (id) => COATS[[...id].reduce((sum, c) => (sum * 19 + c.codePointAt(0)) % 8191, 10) % COATS.length];
/** The low houses around, which take no part and stay in the background. */
export const PLASTER = [0x6b675d, 0x625e55, 0x736e63, 0x666258, 0x5c5850, 0x6e6a5f];

/** The colour `t` of the way from one to another, as the page writes colours. */
export function mix(a, b, t) {
  const part = (shift) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t) << shift;
  return `#${(part(16) | part(8) | part(0)).toString(16).padStart(6, "0")}`;
}
export const css = (colour) => mix(colour, colour, 0);
