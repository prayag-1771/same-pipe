// Each building's own port on this computer. A different port is a different site to a browser.
import { BUILDINGS } from "../src/town/town.mjs";

export const FRONT_PORT = 8100;
export const portOf = (id) => (id === "front" ? FRONT_PORT : FRONT_PORT + 1 + BUILDINGS.findIndex((b) => b.id === id));
export const localAddress = (id) => `http://localhost:${id.startsWith(":") ? id : portOf(id)}/`;
