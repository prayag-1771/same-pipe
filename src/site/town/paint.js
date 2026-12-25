// The town's colours, shared by the 3D model and the drawing. The model is plain white and
// grey, as a surveyor's would be, so that the water and the homes' answers carry the colour.
export const PAINT = {
  clean: 0x4c8ab5, dirty: 0x92641a, quiet: 0xc2cace, wall: 0xfbfcfc, slab: 0xe6eaec, plinth: 0xdde3e6, steel: 0x8fa0aa, context: 0xf1f4f5,
  ground: 0xe9edef, street: 0xdbe1e4, plot: 0xf3f5f6, floor: 0xb3bec4, edge: 0x7f8f99, faint: 0xc3ccd1, drain: 0x74838b, alarm: 0xa4262c, ink: 0x17384a,
};

/** The colour `t` of the way from one to another, as the page writes colours. */
export function mix(a, b, t) {
  const part = (shift) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t) << shift;
  return `#${(part(16) | part(8) | part(0)).toString(16).padStart(6, "0")}`;
}
export const css = (colour) => mix(colour, colour, 0);
