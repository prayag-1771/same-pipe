// Each building's own port on this computer. A different port is a different site to a browser.
import { BUILDINGS } from "../src/town/town.mjs";

export const FIRST_PORT = 8101;
export const portOf = (id) => FIRST_PORT + BUILDINGS.findIndex((b) => b.id === id);
export const localAddress = (id) => `http://localhost:${portOf(id)}/`;
