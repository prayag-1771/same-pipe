import { seeded } from "../core/pipe.js";

/**
 * One window for each home: "dirty", "clean" or "quiet". Shuffled the same way every time,
 * so a window never stands for a real flat.
 */
export function shuffledPanes({ homes, dirty, clean }, day) {
  const panes = Array.from({ length: homes }, (_, i) => (i < dirty ? "dirty" : i < dirty + clean ? "clean" : "quiet"));
  const random = seeded(homes * 31 + day);
  for (let i = panes.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [panes[i], panes[j]] = [panes[j], panes[i]];
  }
  return panes;
}
