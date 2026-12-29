// Serves the front page and every built site on its own port, only to this computer. Each site also gets its own small
// server for try-outs, and they talk to each other over these ports, as the public ones do.
// Usage: node scripts/serve.mjs [--without lakeview]   (leaves one site down, to try that)
// With a Google AI Studio key in GEMINI_KEY or a Groq key in GROQ_KEY, or in files that GEMINI_KEY_FILE and GROQ_KEY_FILE
// name, the assistants answer without a visitor's key. Without one, the recorded talk plays. VISITOR_FROM=DE shows what
// somebody in Europe gets.
import { readFile, stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { openModel } from "../src/live/model.mjs";
import * as live from "../src/live/round.mjs";
import { BUILDINGS } from "../src/town/town.mjs";
import { WORKS } from "../src/town/works.mjs";
import { SITES, localAddress, portOf } from "./ports.mjs";
import { roundOf } from "./rounds.mjs";

const DIST = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "dist");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json", ".txt": "text/plain" };
const OPEN = /^(water|works|agent-manifest|links|agent-mcp|[a-z0-9_]+\.network|\.well-known\/[a-z-]+)\.json$/;
const MOST_BYTES = 10_000;
const MODEL = "/api/model/chat/completions";
const NEIGHBOUR = /^neighbours\/(\d+|works)\.json$/;
const without = process.argv.includes("--without") ? process.argv[process.argv.indexOf("--without") + 1] : null;

/** One site's server for try-outs, or nothing for the front page. */
function tryOuts(id) {
  const round = roundOf(id, localAddress);
  return round && live[round.open]({ ...round.facts, store: live.memory(), later: (work) => work.catch(console.error) });
}

const keyIn = async (name) => process.env[name] || (process.env[`${name}_FILE`] ? (await readFile(process.env[`${name}_FILE`], "utf8")).trim() : "");
const keys = { google: await keyIn("GEMINI_KEY"), groq: await keyIn("GROQ_KEY") };
/** The free models, on the front page's port. */
const model = openModel({ keys, country: () => process.env.VISITOR_FROM ?? "", origins: SITES.map((id) => new URL(localAddress(id)).origin), store: live.memory() });

/** Hand a request of node's own server to one that speaks the web's Request and Response. */
async function pass(handle, request, response, most = MOST_BYTES) {
  const parts = [];
  let size = 0;
  for await (const part of request) {
    size += part.length;
    if (size > most) {
      response.writeHead(413).end();
      return;
    }
    parts.push(part);
  }
  const headers = Object.fromEntries(["content-type", "origin", "x-who"].filter((name) => request.headers[name]).map((name) => [name, request.headers[name]]));
  const answer = await handle(new Request(new URL(request.url, localAddress("front")), { method: request.method, headers, ...(parts.length && { body: Buffer.concat(parts) }) }));
  response.writeHead(answer.status, Object.fromEntries(answer.headers));
  // A model's answer comes word by word.
  Readable.from(answer.body ?? []).on("error", () => response.end()).pipe(response);
}

for (const id of SITES.filter((b) => b !== without)) {
  const root = path.join(DIST, id);
  const round = tryOuts(id);
  http.createServer(async (request, response) => {
    try {
      if (id === "front" && request.url === MODEL) {
        await pass(model, request, response, 400_000);
        return;
      }
      if (round && request.url.startsWith("/live/")) {
        await pass(round, request, response);
        return;
      }
      const wanted = decodeURIComponent(new URL(request.url, "http://localhost").pathname).replace(/^\/+/, "").replace(/(^|\/)$/, "$1index.html");
      const neighbour = wanted.match(NEIGHBOUR)?.[1];
      const relayed = neighbour === "works" ? `${localAddress(WORKS.id)}works.json` : BUILDINGS.some((b) => portOf(b.id) === Number(neighbour)) ? `http://localhost:${neighbour}/water.json` : null;
      if (relayed) {
        const answer = await fetch(relayed);
        response.writeHead(answer.status, { "content-type": TYPES[".json"], "cache-control": "no-store" }).end(await answer.text());
        return;
      }
      const file = path.join(root, wanted);
      if (!file.startsWith(root + path.sep) || !(await stat(file)).isFile()) {
        throw new Error("not found");
      }
      const headers = { "content-type": TYPES[path.extname(file)] ? `${TYPES[path.extname(file)]}; charset=utf-8` : path.extname(file) === ".woff2" ? "font/woff2" : "application/octet-stream", "cache-control": /^(new\/)?(chunks|fonts)\//.test(wanted) ? "max-age=600" : "no-store" };
      if (OPEN.test(wanted)) {
        headers["access-control-allow-origin"] = "*";
      }
      if (wanted === "runtime/sandbox-worker.js") {
        headers["content-security-policy"] = "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'";
      }
      response.writeHead(200, headers).end(await readFile(file));
    } catch {
      response.writeHead(404, { "content-type": "text/plain" }).end("Not found");
    }
  }).listen(portOf(id), "127.0.0.1", () => console.log(`${id.padEnd(10)} ${localAddress(id)}`));
}
