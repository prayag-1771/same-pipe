// Every site and its address. On this computer each one has its own port: a different port is a different site to a browser.
import { BUILDINGS } from "../src/town/town.mjs";
import { WORKS } from "../src/town/works.mjs";

/** The first of ten ports in a row. SAME_PIPE_PORT=8200 moves them, for the build and the server alike. */
export const FRONT_PORT = Number(process.env.SAME_PIPE_PORT) || 8100;
/** The front page, the eight buildings, and the water department. */
export const SITES = ["front", ...BUILDINGS.map((b) => b.id), WORKS.id];
export const portOf = (id) => FRONT_PORT + SITES.indexOf(id);
export const localAddress = (id) => `http://localhost:${id.startsWith(":") ? id : portOf(id)}/`;
/** The public address of a site, from hosts.json. */
export const publicAddress = (hosts, id) => ({ front: hosts.front, [WORKS.id]: hosts.works })[id] ?? hosts.building.replace(":id", id);
