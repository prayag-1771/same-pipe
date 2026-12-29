// Reads what other buildings' sites publish. There is no central list: each site names a
// few neighbours, and the question walks from site to site. Everything that comes back was
// written by someone else, so it is checked field by field, and only plain, bounded values
// are kept.
import { checkedTold } from "./notes.js";

export const MOST_SITES = 24;
export const PATIENCE_MS = 6000;

const text = (value, most) => (typeof value === "string" ? value.replace(/\p{C}/gu, " ").trim().slice(0, most) : "");
const whole = (value, most) => (Number.isInteger(value) && value >= 0 ? Math.min(value, most) : 0);
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
const clock = (value) => (CLOCK.test(value ?? "") ? value : undefined);
const NAME = /^[a-z][a-z0-9-]*$/;
const metres = (value) => (Number.isFinite(value) && Math.abs(value) < 100000 ? value : null);

/** An http(s) address, resolved against the file that named it, or null. */
export function webAddress(value, base) {
  try {
    const url = new URL(value, base);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

/** Keep the parts of a published water.json that make sense. Returns null when it is unusable. */
export function checkedSite(raw, address) {
  if (!raw || typeof raw !== "object" || raw.version !== 1) {
    return null;
  }
  const id = text(raw.id, 40);
  const x = metres(raw.x);
  const y = metres(raw.y);
  if (!NAME.test(id) || x === null || y === null || !CLOCK.test(raw.arrives || "")) {
    return null;
  }
  const homes = whole(raw.homes, 5000);
  const days = (Array.isArray(raw.days) ? raw.days : []).slice(0, 31).map((d) => {
    const dirty = whole(d?.dirty, homes);
    return {
      day: whole(d?.day, 31), date: /^\d{4}-\d{2}-\d{2}$/.test(d?.date || "") ? d.date : undefined, dirty, clean: Math.min(whole(d?.clean, homes), homes - dirty),
      pipeTap: ["dirty", "clean"].includes(d?.pipeTap) ? d.pipeTap : undefined,
      chlorine: ["none", "ok"].includes(d?.chlorine) ? d.chlorine : undefined,
      came: clock(d?.came), reported: clock(d?.reported), looked: clock(d?.looked),
      question: clock(d?.question?.at) && NAME.test(d.question.by ?? "") ? { by: d.question.by.slice(0, 40), at: d.question.at } : undefined,
      told: checkedTold(d?.told),
      ill: ["none", "some", "3 or more"].includes(d?.ill) ? d.ill : "none",
      colours: (Array.isArray(d?.colours) ? d.colours : []).filter((c) => ["yellow", "brown", "black"].includes(c)),
      smell: d?.smell === true,
      repairClaim: text(d?.repairClaim, 200),
    };
  });
  return {
    id, address, live: raw.live === true, x, y, arrives: raw.arrives, homes, days,
    name: text(raw.name, 60) || id, nameHi: text(raw.nameHi, 60), kind: text(raw.kind, 40),
    fedBy: raw.fedBy === "main" || NAME.test(raw.fedBy || "") ? raw.fedBy : undefined, opens: clock(raw.opens),
    page: webAddress(raw.page || "./", address),
    neighbours: (Array.isArray(raw.neighbours) ? raw.neighbours : []).slice(0, 8)
      .map((n) => webAddress(n, address)).filter(Boolean),
  };
}

/**
 * Walk from site to site, starting next to `mine`.
 * `read(address)` returns the parsed file or throws. `onAnswer(site)` runs as each one answers.
 * Returns {sites: [mine, ...answered], silent: [addresses that did not answer]}.
 */
export async function askAround(mine, { read, onAnswer = () => {}, most = MOST_SITES } = {}) {
  const sites = [mine];
  const silent = [];
  const seen = new Set([mine.address]);
  const names = new Set([mine.id]);
  let next = mine.neighbours;
  while (next.length && seen.size <= most) {
    const batch = [...new Set(next)].filter((a) => !seen.has(a)).slice(0, most - seen.size + 1);
    batch.forEach((a) => seen.add(a));
    const answers = await Promise.all(batch.map(async (address) => {
      try {
        return checkedSite(await read(address), address);
      } catch {
        return null;
      }
    }));
    next = [];
    answers.forEach((site, i) => {
      // A second site using a name already taken could pretend to be a neighbour. And an invented town
      // and a real one must never be worked out together.
      if (!site || names.has(site.id) || site.live !== Boolean(mine.live)) {
        silent.push(batch[i]);
        return;
      }
      names.add(site.id);
      sites.push(site);
      next.push(...site.neighbours);
      onAnswer(site);
    });
  }
  return { sites, silent };
}

/**
 * Read a fixed list of sites side by side: [{id, address, file}], where `file` is how this page reaches the address.
 * A site that answers under another name than the listed one does not count. Returns {sites, silent: [ids]}.
 */
export async function readAll(list, { read = readPublicFile, onAnswer = () => {} } = {}) {
  const answers = await Promise.all(list.map(async ({ id, address, file }) => {
    const site = await read(file).then((raw) => checkedSite(raw, address)).catch(() => null);
    if (site?.id !== id) {
      return null;
    }
    onAnswer(site);
    return site;
  }));
  return { sites: answers.filter(Boolean), silent: list.filter((_, i) => !answers[i]).map(({ id }) => id) };
}

/** The sites of `list` among the files that a try-out's own server read: `answers` is {address: file}. */
export const sitesAmong = (answers, list) => Object.entries(answers).map(([address, file]) => checkedSite(file, address)).filter((site) => site && list.some(({ id }) => id === site.id));

/** Fetch a site's public file, without cookies, and give up after a few seconds. */
export async function readPublicFile(address) {
  const response = await fetch(address, { credentials: "omit", signal: AbortSignal.timeout(PATIENCE_MS) });
  if (!response.ok) {
    throw new Error(`${address} answered ${response.status}`);
  }
  return response.json();
}
