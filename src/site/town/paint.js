// The town's colours, shared by the 3D model and the drawing.
export const PAINT = {
  clean: 0x14aef0, dirty: 0xb96a10, quiet: 0xb4c0cd, wall: 0xfbfbf8, slab: 0xe6eaee, plinth: 0xcfd6dd, dark: 0x1d2733, steel: 0x8fa3b8,
  leaf: [0x2c8a58, 0x3fa46b, 0x237349], trunk: 0x74482c, soil: 0xa5472a, alarm: 0xe5301c, cone: 0xf26a1b, tower: 0xf7fafc, band: 0x1b5fc4,
};
/** For a site that publishes no colour of its own. */
export const SPARE_COLOURS = ["#1f6f5c", "#8a3b12", "#1d4e89", "#7a4b9a", "#a4581a", "#2f6f3e"];

/** The colour `t` of the way from one to another, as the page writes colours. */
export function mix(a, b, t) {
  const part = (shift) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t) << shift;
  return `#${(part(16) | part(8) | part(0)).toString(16).padStart(6, "0")}`;
}
