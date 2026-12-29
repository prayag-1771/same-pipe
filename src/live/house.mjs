// A real building's own website: it serves the page, counts what the homes say, and publishes the counts
// for the neighbours. When a home reports bad water, it asks all the other buildings' websites by itself. When one of
// them asks, and nobody here has answered for two days, it tells the secretary.
// No other packages are needed, and everything it keeps is in one folder, data/.
import { lookup } from "node:dns/promises";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { isIP } from "node:net";
import path from "node:path";
import { timingSafeEqual } from "node:crypto";
import { pathToFileURL } from "node:url";
import { recordOf } from "../core/ask.js";
import { neighbourFile, plainName } from "../core/building.js";
import { PATIENCE_MS, askAround, checkedSite } from "../core/neighbours.js";
import { manifest, networkSource } from "../site/network.mjs";
import { hasReported, keepPhone, phoneFor, readyPhone, ring, toAsk } from "./asking.mjs";
import { DAYS, Refused, TELL, clockIn, dateIn, factsOf, lastDates, neighboursOf, notesOf, nothingYet, takeQuestion, tidy, waterOf } from "./store.mjs";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".hocon": "text/plain; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json; charset=utf-8", ".woff2": "font/woff2" };
/** The only files of the folder that a browser may read. The building's own file has its key in it. */
const PUBLIC = /^((app|site-actions|sw)\.js|(styles\.css|favicon\.svg|icon\.png)|(core|chunks|fonts|runtime|bridge)\/[\w./-]+)$/;
/** Other buildings' pages may read these. */
const OPEN = /^(water|agent-manifest|links|agent-mcp|[a-z0-9_]+\.network|\.well-known\/[a-z-]+)\.json$/;
const MOST_BYTES = 4096;
const MOST_FILE = 300000;
/** The neighbours are read at most this often, however many homes look at the page. More often while we wait for them. */
const FRESH_MS = { calm: 60000, waiting: 8000 };
/** A question that got lost on the way is sent again after this long. */
const AGAIN_MS = 10 * 60000;
/** So many answers, or questions of other websites, are more than one hour brings by itself. */
const MOST_AN_HOUR = { answers: 600, questions: 60 };
/** Days with a button on the page. */
const SHOWN = 5;

const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const html = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Addresses inside a home or an office. A neighbour's file could name one to make this server call it. */
function isInside(ip) {
  return /^(0|10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\./.test(ip.replace(/^::ffff:/i, "")) || /^(::1?$|f[cde])/i.test(ip);
}

/** `trusted` addresses were written down by this building itself, and `local` allows every address, for trying several
 *  buildings on one computer. Any other has to be a public one. */
async function mustBePublic(address, trusted, local) {
  if (local || trusted.includes(address)) {
    return;
  }
  const url = new URL(address);
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const ips = isIP(host) ? [host] : (await lookup(host, { all: true })).map((a) => a.address);
  if (url.protocol !== "https:" || !ips.length || ips.some(isInside)) {
    throw new Error("not a public address");
  }
}

/** Ask the website whose public file is at `address` how the water is there. It finds us by our own name, `by`. */
export async function askNeighbour(address, by, trusted, local = false) {
  await mustBePublic(address, trusted, local);
  await fetch(new URL("api/question", address), { method: "POST", redirect: "error", headers: { "content-type": "application/json" }, body: JSON.stringify({ by }), signal: AbortSignal.timeout(PATIENCE_MS) });
}

/** Read a neighbour's public file. */
export async function readNeighbour(address, trusted, local = false) {
  await mustBePublic(address, trusted, local);
  const response = await fetch(address, { redirect: "error", signal: AbortSignal.timeout(PATIENCE_MS) });
  if (!response.ok) {
    throw new Error(`answered ${response.status}`);
  }
  let size = 0;
  const parts = [];
  for await (const part of response.body) {
    size += part.length;
    if (size > MOST_FILE) {
      throw new Error("too long");
    }
    parts.push(part);
  }
  return JSON.parse(Buffer.concat(parts).toString("utf8"));
}

/**
 * Open the website of one building. `folder` holds the built page, `data` the answers. Returns
 * {handle(request, response)}, for node's http server.
 */
export async function openHouse({
  building, folder, data, now = () => new Date(), local = false, read = (address, trusted) => readNeighbour(address, trusted, local),
  ask = (address, by, trusted) => askNeighbour(address, by, trusted, local), push = (...all) => fetch(...all),
}) {
  const { parseHocon } = await import(pathToFileURL(path.join(folder, "runtime/hocon.js")).href);
  const { parseExternalAgent } = await import(pathToFileURL(path.join(folder, "runtime/kernel.js")).href);
  const { safeName } = await import(pathToFileURL(path.join(folder, "runtime/runner.js")).href);
  const pages = JSON.parse(await readFile(path.join(folder, "live/pages.json"), "utf8"));
  const kept = path.join(data, "answers.json");
  await mkdir(data, { recursive: true });
  const state = { ...nothingYet(), ...(await readFile(kept, "utf8").then(JSON.parse).catch((error) => {
    // A damaged file must not look like an empty one: the homes' answers would be written over.
    if (error.code !== "ENOENT") {
      throw new Error(`${kept} cannot be read: ${error.message}`);
    }
    return {};
  })) };
  let saving = Promise.resolve();
  const save = () => {
    saving = saving.catch(() => {}).then(async () => {
      await writeFile(`${kept}.new`, JSON.stringify(state));
      await rename(`${kept}.new`, kept);
    });
    return saving;
  };
  const today = () => dateIn(building.zone, now());
  const clock = () => clockIn(building.zone, now());
  const water = () => waterOf(building, state, today());
  if (!state.phone) {
    readyPhone(state);
    await save();
  }
  /** What goes on after an answer has left. */
  let running = Promise.resolve();
  const later = (work) => { running = Promise.all([running, work.catch((error) => console.error(error))]); };

  // ---- the neighbours ------------------------------------------------------------------
  let town = { at: 0, answers: {}, silent: [] };
  const sitesIn = (answers) => Object.entries(answers).map(([address, file]) => checkedSite(file, address)).filter(Boolean);
  /** Whether a home here has reported bad water today, by itself. */
  const reported = () => Boolean(factsOf(state.days[today()]).reported);
  let asking = null;
  async function askNeighbours() {
    const trusted = neighboursOf(building, state);
    const answers = {};
    // The address stands for this building's own file. Its name is taken, so nobody else can use it.
    const mine = { ...checkedSite(water(), "https://this.building/water.json"), neighbours: trusted };
    const { sites, silent } = await askAround(mine, {
      read: async (address) => {
        const file = await read(address, trusted);
        answers[address] = file;
        return file;
      },
    });
    const good = new Set(sites.map((s) => s.address));
    for (const site of sites.filter((s) => trusted.includes(s.address))) {
      const known = { id: site.id, name: plainName(site.name) || site.id };
      if (JSON.stringify(state.known[site.address]) !== JSON.stringify(known)) {
        state.known[site.address] = known;
        await save();
      }
    }
    town = { at: now().getTime(), answers: Object.fromEntries(Object.entries(answers).filter(([address]) => good.has(address))), silent };
  }
  function neighbours() {
    const waiting = reported() && sitesIn(town.answers).some((s) => !recordOf(s, DAYS));
    if (now().getTime() - town.at < FRESH_MS[waiting ? "waiting" : "calm"]) {
      return Promise.resolve(town);
    }
    asking ??= askNeighbours().finally(() => { asking = null; });
    return asking.then(() => town);
  }

  /** One report is enough: ask every website that has no answer from the last two days. */
  async function askOthers() {
    state.askedAt = now().getTime();
    town.at = 0;
    const sites = toAsk(sitesIn((await neighbours()).answers), DAYS);
    await Promise.all([save(), ...sites.map((site) => ask(site.address, building.id, neighboursOf(building, state)).catch(() => {}))]);
    town.at = 0; // By now the asked ones publish that they have the question.
  }

  /** Another building's website asks how the water is here. It has to be one that we know, and its own file has to say
   *  that a home there reported bad water today. */
  async function hearQuestion({ by }) {
    const date = today();
    if (state.days[date]?.question) {
      return { ok: true };
    }
    const known = sitesIn((await neighbours()).answers).find((s) => s.id === by);
    if (!known) {
      throw new Refused(422, "This page does not know that website.");
    }
    const asker = checkedSite(await read(known.address, neighboursOf(building, state)).catch(() => null), known.address);
    if (!hasReported(asker, DAYS)) {
      throw new Refused(409, "That website has not reported bad water.");
    }
    const answered = recordOf(checkedSite(water(), known.address), DAYS);
    if (!answered && takeQuestion(state, { by, at: clock() }, date)) {
      await save();
      later(tellSecretary(asker));
    }
    return { ok: true };
  }

  /** The question on every phone that was turned on here. A press on the notification counts like one on the page, so it
   *  gets the key of the building's link. */
  async function tellSecretary(asker) {
    const gone = await ring(state.phone, asker, (who) => ({ page: "./#ask", tell: "./api/tap", said: { who, key: building.key } }), { contact: pages.front, fetch: push });
    if (gone.length) {
      state.phone.list = state.phone.list.filter((p) => !gone.includes(p.endpoint));
      await save();
    }
  }

  // ---- what the page and other sites read --------------------------------------------------
  /** The neighbours whose assistants ours may ask. Their networks are named after their ids. */
  const partners = () => neighboursOf(building, state).filter((a) => state.known[a]).map((address) => {
    const { id, name } = state.known[address];
    const url = new URL(`${id}_water`, address).href;
    return { id, name, url, tool: safeName(parseExternalAgent(url, new URL(url).origin).agentName) };
  });
  const network = `${building.id}_water`;
  const source = () => networkSource(building, partners(), pages.rules, { live: true });
  const about = () => manifest(building, partners(), { live: true });
  /** The network as the browser runs it: each page action that an agent lists gets its own entry, as the kit's build does. */
  const compiled = () => {
    const parsed = parseHocon(source());
    const listed = new Set(parsed.tools.flatMap((agent) => agent.tools ?? []).filter((name) => typeof name === "string" && name.startsWith("website_")));
    return { ...parsed, tools: [...parsed.tools, ...[...listed].map((name) => ({ name, toolbox: name }))] };
  };
  const days = () => lastDates(today()).map((date, i) => ({ day: i + 1, date })).slice(-SHOWN);
  const home = (who) => ({ water: water(), notes: notesOf(building, state, today(), who).notes, valve: state.valve, days: days(), needsKey: Boolean(building.key), clock: clock(), phone: phoneFor(state, who) });
  const fill = (page, safe) => page.replace(/\{\{(name|nameHi|id)\}\}/g, (_, field) => safe(building[field] || building.name));
  const inJson = (text) => JSON.stringify(text).slice(1, -1);
  const written = {
    "index.html": () => fill(pages.index, html),
    "site.js": () => fill(pages.site, inJson),
    "app.webmanifest": () => fill(pages.phone, inJson),
    "town.js": () => `export const MODE = "live";\nexport const TOWN = ${json({ name: building.town, today: DAYS, lastDay: DAYS, days: days() })};\nexport const RELAY = null;\nexport const OWN = null;\nexport const FRONT = ${JSON.stringify(pages.front)};\nexport const WORKS = null;\nexport const HERE = ${JSON.stringify(building.id)};\nexport const NEIGHBOURS = ${JSON.stringify(partners().map((p) => p.id))};\nexport const SIDES = [];\n`,
    "water.json": () => json(water()),
    "notes.json": () => json(notesOf(building, state, today())),
    [`${network}.hocon`]: source,
    [`${network}.network.json`]: () => json(compiled()),
    "agent-manifest.json": () => json(about()),
    "agent-mcp.json": () => json(about().agent_mcp),
    ".well-known/nsdeploy.json": () => json(about().linking),
    ".well-known/nsdeploy-agent.json": () => json(about().agent_mcp),
    "bridge/agent-manifest.json": () => json({ networks: [{ name: network }], actions: { version: 1, module: "./bridge-actions.js" } }),
    "links.json": () => json({ version: 1, networks: { [network]: {} } }),
  };

  // ---- what the homes tell ------------------------------------------------------------------
  const hours = {};
  /** Refuse a flood of `kind`, "answers" or "questions". */
  function count(kind) {
    const time = now().getTime();
    const hour = hours[kind];
    hours[kind] = !hour || time - hour.from > 3600000 ? { from: time, count: 1 } : { ...hour, count: hour.count + 1 };
    if (hours[kind].count > MOST_AN_HOUR[kind]) {
      throw new Refused(429, `Too many ${kind} in one hour. Try again later.`);
    }
  }
  const sameKey = (given) => {
    const [a, b] = [Buffer.from(String(given ?? "")), Buffer.from(building.key)];
    return a.length === b.length && timingSafeEqual(a, b);
  };
  /** What came with a POST. */
  async function sent(request) {
    if (!/^application\/json\b/i.test(request.headers["content-type"] ?? "")) {
      throw new Refused(415, "Send JSON.");
    }
    let body = "";
    for await (const part of request) {
      body += part;
      if (body.length > MOST_BYTES) {
        throw new Refused(413, "That is too long.");
      }
    }
    try {
      return JSON.parse(body) ?? {};
    } catch {
      throw new Refused(400, "That is not JSON.");
    }
  }
  async function tell(what, said) {
    if (building.key && !sameKey(said.key)) {
      throw new Refused(403, "Open the link that your building shared, then answer.");
    }
    if (!/^[a-f0-9]{16,64}$/.test(said.who ?? "")) {
      throw new Refused(400, "The answer does not say which browser it comes from.");
    }
    count("answers");
    const date = today();
    const before = reported();
    if (what === "neighbour") {
      await changeNeighbour(said);
    } else if (what === "phone") {
      keepPhone(state, said);
    } else {
      TELL[what](state, said, { who: said.who, date, clock: clock(), homes: building.homes });
    }
    tidy(state, date);
    await save();
    if (!before && reported()) {
      later(askOthers());
    }
    return home(said.who);
  }

  /** Add a neighbour's website, after reading it once, or take one off again. */
  async function changeNeighbour({ address, remove }) {
    const file = neighbourFile(address);
    if (!file) {
      throw new Refused(422, "That is not a web address.");
    }
    if (remove) {
      state.neighbours = state.neighbours.filter((n) => n !== file);
    } else if (!neighboursOf(building, state).includes(file)) {
      if (neighboursOf(building, state).length >= 8) {
        throw new Refused(409, "Eight neighbours is the most.");
      }
      const site = checkedSite(await read(file, []).catch(() => null), file);
      if (!site || !site.live || site.id === building.id) {
        throw new Refused(422, "No building's website of this kind answered there.");
      }
      state.neighbours.push(file);
    }
    town.at = 0;
  }

  async function handle(request, response) {
    const answer = (status, type, body, more = {}) => response.writeHead(status, { "content-type": type, "x-content-type-options": "nosniff", "cache-control": "no-store", ...more }).end(request.method === "HEAD" ? undefined : body);
    try {
      const wanted = decodeURIComponent(new URL(request.url, "http://localhost").pathname).replace(/^\/+/, "") || "index.html";
      if (request.method === "POST") {
        const what = wanted.match(/^api\/([a-z]+)$/)?.[1] ?? "";
        if (!["neighbour", "phone", "question"].includes(what) && !Object.hasOwn(TELL, what)) {
          throw new Refused(404, "Not found");
        }
        const said = await sent(request);
        if (what === "question") {
          count("questions");
        }
        answer(200, TYPES[".json"], json(await (what === "question" ? hearQuestion(said) : tell(what, said))));
        return;
      }
      if (!["GET", "HEAD"].includes(request.method)) {
        throw new Refused(405, "Only GET and POST.");
      }
      if (wanted === "home.json") {
        answer(200, TYPES[".json"], json(home(String(request.headers["x-who"] ?? ""))));
        return;
      }
      if (wanted === "town.json") {
        const { answers, silent } = await neighbours();
        if (reported() && now().getTime() - (state.askedAt ?? 0) > AGAIN_MS && toAsk(sitesIn(answers), DAYS).length) {
          later(askOthers());
        }
        answer(200, TYPES[".json"], json({ answers, silent }));
        return;
      }
      const open = OPEN.test(wanted) ? { "access-control-allow-origin": "*" } : {};
      if (Object.hasOwn(written, wanted)) {
        if (/^(town\.js|agent-manifest\.json|.+\.network\.json)$/.test(wanted)) {
          // The assistant can only name the neighbours once they have been asked.
          await neighbours();
        }
        answer(200, TYPES[path.extname(wanted)], written[wanted](), open);
        return;
      }
      const file = path.join(folder, wanted);
      if (!PUBLIC.test(wanted) || wanted.includes("..") || !(await stat(file).catch(() => null))?.isFile()) {
        throw new Refused(404, "Not found");
      }
      answer(200, TYPES[path.extname(wanted)] ?? "application/octet-stream", await readFile(file), {
        ...open, "cache-control": /^(chunks|fonts)\//.test(wanted) ? "public, max-age=31536000, immutable" : "public, max-age=600",
        ...(wanted === "runtime/sandbox-worker.js" && { "content-security-policy": "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'" }),
      });
    } catch (error) {
      if (response.headersSent) {
        response.end();
        return;
      }
      const known = error instanceof Refused;
      if (!known && !(error instanceof URIError)) {
        console.error(error);
      }
      answer(known ? error.status : 500, TYPES[".json"], json({ reason: known ? error.message : "Something went wrong here." }));
    }
  }
  return { handle, saved: () => saving, quiet: () => running };
}
