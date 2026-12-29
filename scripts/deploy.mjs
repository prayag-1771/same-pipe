// Builds every site for its public address in hosts.json and puts each one on Vercel as its own
// project. Sign in first with `npx vercel login`, and change hosts.json to addresses you own.
// Usage: node scripts/deploy.mjs [ids to deploy, or nothing for all of them, "front" included]
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SITES, publicAddress } from "./ports.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const hosts = JSON.parse(await readFile(path.join(ROOT, "hosts.json"), "utf8"));
const asked = process.argv.slice(2);
const ids = asked.length ? asked : SITES;
const address = (id) => publicAddress(hosts, id);
const TOGETHER = 3;
const TRIES = 3;
/** Vercel's free plan takes 100 uploads a day, and one round of every site is ten. After that nothing helps but waiting. */
const DAY_IS_FULL = /api-deployments-free-per-day/;
let full = false;

function run(command, args, folder) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd: folder, shell: process.platform === "win32" && command === "npx" });
    let said = "";
    child.stdout.on("data", (data) => { said += data; });
    child.stderr.on("data", (data) => { said += data; });
    child.on("close", (code) => resolve({ code, said }));
  });
}

async function deploy(id, folder) {
  const project = new URL(address(id)).host.split(".")[0];
  for (let attempt = 1; ; attempt += 1) {
    if (full) {
      console.error(`${id}: not sent, today's uploads are used up`);
      return false;
    }
    const linked = await run("npx", ["vercel", "link", "--yes", "--project", project], folder);
    const sent = linked.code ? linked : await run("npx", ["vercel", "deploy", "--prod", "--yes"], folder);
    if (!sent.code) {
      console.log(`${id}: ${address(id)}`);
      return true;
    }
    full ||= DAY_IS_FULL.test(sent.said);
    if (attempt === TRIES && !full) {
      console.error(`${id} failed:\n${sent.said.trim().split("\n").slice(-6).join("\n")}`);
      return false;
    }
  }
}

// Outside this repository, so nothing but the built files goes along.
const folder = await mkdtemp(path.join(process.env.DEPLOY_FOLDER || tmpdir(), "same-pipe-"));
try {
  const built = await run(process.execPath, [path.join(ROOT, "scripts/build.mjs"), "--hosts", path.join(ROOT, "hosts.json"), "--out", folder], ROOT);
  console.log(built.said.trim());
  const waiting = built.code ? [] : [...ids];
  const results = [];
  await Promise.all(Array.from({ length: TOGETHER }, async () => {
    while (waiting.length) {
      const id = waiting.shift();
      results.push(await deploy(id, path.join(folder, id)));
    }
  }));
  process.exitCode = built.code || results.includes(false) ? 1 : 0;
} finally {
  // Windows can keep a folder busy for a moment after the upload ends.
  await rm(folder, { recursive: true, force: true, maxRetries: 8, retryDelay: 400 });
}
