// Serves the front page and every built site on its own port, only to this computer.
// Usage: node scripts/serve.mjs [--without lakeview]   (leaves one site down, to try that)
import { readFile, stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BUILDINGS } from "../src/town/town.mjs";
import { WORKS } from "../src/town/works.mjs";
import { SITES, localAddress, portOf } from "./ports.mjs";

const DIST = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "dist");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".txt": "text/plain" };
const OPEN = /^(water|works|agent-manifest|links|agent-mcp|[a-z0-9_]+\.network|\.well-known\/[a-z-]+)\.json$/;
const NEIGHBOUR = /^neighbours\/(\d+|works)\.json$/;
const without = process.argv.includes("--without") ? process.argv[process.argv.indexOf("--without") + 1] : null;

for (const id of SITES.filter((b) => b !== without)) {
  const root = path.join(DIST, id);
  http.createServer(async (request, response) => {
    try {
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
