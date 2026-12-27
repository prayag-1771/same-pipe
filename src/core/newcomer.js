// A building that somebody has just added in the invented town. It has no server, so everything about it
// travels in its link, and whoever opens the link checks it like any other site's file.
import { checkedBuilding } from "./building.js";

/** The building as text for a link. */
export function packed(building) {
  const bytes = new TextEncoder().encode(JSON.stringify(building));
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

/** The building in a link, or null when it is damaged or something is missing. */
export function unpacked(text) {
  try {
    const bytes = Uint8Array.from(atob(String(text).slice(0, 6000).replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
    const { building, problems } = checkedBuilding(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)));
    return problems.length ? null : building;
  } catch {
    return null;
  }
}

/** Its page, and the address that its file would have. `front` is the front page's address. */
export const newcomerPage = (front, building) => `${front}new/#${packed(building)}`;
export const newcomerAddress = (front, id) => `${front}new/${id}/water.json`;

/** Its water.json for the replay. Nobody there has answered yet. */
export function newcomerFile(building, front, lastDay) {
  const { id, name, nameHi, kind, homes, x, y, arrives, fedBy, neighbours } = building;
  return {
    version: 1, note: "A building somebody added to the invented town.", id, name, nameHi, kind, homes, x, y, arrives, ...(fedBy && { fedBy }), neighbours,
    page: newcomerPage(front, building), days: Array.from({ length: lastDay }, (_, i) => ({ day: i + 1, dirty: 0, clean: 0 })),
  };
}
