// What somebody fills in to give their building a website. The form and the building's own server check
// it with the same rules. Pure functions: no page, no network.
import { webAddress } from "./neighbours.js";

export const MOST_NEIGHBOURS = 8;
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

/** A name as plain words: letters of any script, digits and a few signs. It is shown on pages and read by
 *  assistants, so nothing in it may look like code or like an instruction in brackets. */
export const plainName = (value, most = 40) => String(value ?? "").replace(/[^\p{L}\p{M}\p{N} .,'’&/-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, most).trim();

/** A short name for the web address: "Rose Villa" gives "rosevilla". */
export function shortName(name) {
  const letters = String(name).normalize("NFD").replace(/[^A-Za-z0-9]/g, "").toLowerCase().replace(/^[0-9]+/, "").slice(0, 24);
  return letters || "building";
}

/** The eight directions, for saying where a building stands without a map. y grows to the south. */
export const DIRECTIONS = { north: [0, -1], northeast: [1, -1], east: [1, 0], southeast: [1, 1], south: [0, 1], southwest: [-1, 1], west: [-1, 0], northwest: [-1, -1] };

export function placeFrom({ x, y }, metres, direction) {
  const [dx, dy] = DIRECTIONS[direction];
  const long = Math.hypot(dx, dy);
  return { x: Math.round(x + (dx / long) * metres), y: Math.round(y + (dy / long) * metres) };
}

/** An address somebody typed for a neighbour, as the address of its public file, or null. */
export function neighbourFile(value) {
  const typed = String(value ?? "").trim();
  if (!typed || /\s/.test(typed)) {
    return null;
  }
  const page = webAddress(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`);
  if (!page || !/^(localhost|[^.]+(\.[^.]+)+)$/.test(new URL(page).hostname)) {
    return null;
  }
  const url = new URL(page);
  url.search = "";
  url.hash = "";
  if (url.pathname.endsWith("/water.json")) {
    return url.href;
  }
  url.pathname = url.pathname.replace(/[^/]*\.html?$/, "").replace(/\/?$/, "/");
  return new URL("water.json", url).href;
}

/**
 * Check a building's own file. Returns {building, problems: [{field, reason}]}. The building is only
 * complete when there are no problems.
 */
export function checkedBuilding(raw) {
  const problems = [];
  const wrong = (field, reason) => problems.push({ field, reason });
  const from = raw && typeof raw === "object" ? raw : {};
  const name = plainName(from.name);
  if (name.length < 2) {
    wrong("name", "Give the building's name.");
  }
  const id = /^[a-z][a-z0-9]{0,23}$/.test(from.id ?? "") ? from.id : shortName(name);
  const homes = Number(from.homes);
  if (!Number.isInteger(homes) || homes < 1 || homes > 5000) {
    wrong("homes", "Say how many homes there are, from 1 to 5000.");
  }
  if (!CLOCK.test(from.arrives ?? "")) {
    wrong("arrives", "Say when the water comes, for example 06:15.");
  }
  const [x, y] = [from.x, from.y].map(Number);
  if (![x, y].every((v) => Number.isFinite(v) && Math.abs(v) < 100000)) {
    wrong("place", "Say where the building stands.");
  }
  const given = Array.isArray(from.neighbours) ? from.neighbours : [];
  const neighbours = [...new Set(given.map((n) => neighbourFile(n)).filter(Boolean))].slice(0, MOST_NEIGHBOURS);
  if (neighbours.length < Math.min(given.length, MOST_NEIGHBOURS)) {
    wrong("neighbours", "One of the neighbours' addresses is not a web address, or is there twice.");
  }
  return {
    problems,
    building: {
      version: 1, id, name, nameHi: plainName(from.nameHi), kind: plainName(from.kind) || "housing society", homes,
      town: plainName(from.town, 60) || "our area", x: Math.round(x), y: Math.round(y), arrives: from.arrives,
      ...(from.fedBy === "main" && { fedBy: "main" }), neighbours,
      zone: zoneOf(from.zone), key: /^[A-Za-z0-9]{8,40}$/.test(from.key ?? "") ? from.key : "",
    },
  };
}

function zoneOf(zone) {
  try {
    return new Intl.DateTimeFormat("en", { timeZone: zone }).resolvedOptions().timeZone;
  } catch {
    return "Asia/Kolkata";
  }
}
