// Builds one agentic website per building into dist/<building>/.
// Usage: node scripts/build.mjs [--hosts hosts.json | --base https://name.example/] [--only gulmohar]
// With neither, each building gets its own port on this computer, so each one is a separate
// site to the browser. hosts.json maps a building's id to its folder's address. --base puts
// every building in a folder under one address and adds a front page.
import { execFile } from "node:child_process";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { manifest, networkSource, rulesFrom } from "../src/site/network.mjs";
import { waterFile } from "../src/town/publish.mjs";
import { BUILDINGS, TOWN } from "../src/town/town.mjs";
import { localAddress } from "./ports.mjs";

const run = promisify(execFile);
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const KIT = path.join(ROOT, "vendor/agentic-web/skills/agentify-website");
const kitUrl = (file) => pathToFileURL(path.join(KIT, file)).href;
const option = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);

const hosts = option("--hosts") ? JSON.parse(await readFile(option("--hosts"), "utf8")) : null;
const base = option("--base");
const address = (id) => {
  const url = hosts ? hosts[id] : base ? `${base}${id}/` : localAddress(id);
  if (!url || !url.endsWith("/")) {
    throw new Error(`No address ending in "/" for ${id}`);
  }
  return url;
};
const { parseExternalAgent } = await import(kitUrl("runtime/kernel.js"));
const { safeName } = await import(kitUrl("runtime/runner.js"));

const kitRules = rulesFrom((await readFile(path.join(KIT, "templates/network.hocon"), "utf8")).replaceAll("\r\n", "\n"));

/** The kit's own assistant mount, with this site's words filled in. */
async function mountScript(building) {
  let source = await readFile(path.join(KIT, "templates/site.js"), "utf8");
  const swap = (from, to) => {
    if (source.search(from instanceof RegExp ? from : new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))) < 0) {
      throw new Error(`The kit's site.js changed: ${from}`);
    }
    source = source.replace(from, () => to);
  };
  swap('import { App } from "./script.js";', 'import { App } from "./app.js";');
  swap(/static GREETING = ".*";/, `static GREETING = ${JSON.stringify(`नमस्ते! Tell me how your tap looks, or ask if ${building.name}'s water is safe today. I can also ask the neighbouring buildings what they know. Hindi or English is fine.`)};`);
  swap(/static DIALOGS = \{[\s\S]*?\n {2}\};/, `static DIALOGS = {
    "send_to_homes": {
      title: "Send this message to every home?",
      sentence: "The whole building will get the message below. It cannot be taken back.",
      confirm: "Send to every home",
      decline: "Do not send",
    },
  };`);
  swap(/ {4}\/\/ TODO: return details[\s\S]*?\n {4}return \{\};/, `    if (action === "send_to_homes") {
      const check = App.page.checkSend(args);
      return check.ok ? { "Homes": check.homes, "Message": check.text } : { refusal: check.reason };
    }
    return {};`);
  return source.replace(/^\/\/ TODO:.*\n\/\/ Use the URL.*\n\/\/ keeps the page.*\n\/\/ live URL mode\.\n/m, "");
}

async function assistantSection(building) {
  const section = await readFile(path.join(KIT, "templates/assistant-section.html"), "utf8");
  return section.replace(/<!--[\s\S]*?-->\s*/, "")
    .replace("Ask <Site name>", `Ask ${building.name}`)
    .replace("TODO: one sentence on what the assistant can do here.", "It counts your tap, asks the neighbouring buildings' assistants what happened near them, and writes the warning or the letter. हिन्दी में भी पूछ सकते हैं।");
}

async function buildSite(building) {
  const out = path.join(ROOT, "dist", building.id);
  await rm(out, { recursive: true, force: true });
  await mkdir(path.join(out, "bridge"), { recursive: true });
  await cp(path.join(KIT, "runtime"), path.join(out, "runtime"), { recursive: true });
  await cp(path.join(ROOT, "src/core"), path.join(out, "core"), { recursive: true });
  for (const file of ["app.js", "facts.js", "map.js", "words.js", "site-actions.js"]) {
    await cp(path.join(ROOT, "src/site", file), path.join(out, file));
  }
  await cp(path.join(ROOT, "src/site/fonts"), path.join(out, "fonts"), { recursive: true }).catch(() => {});
  await cp(path.join(ROOT, "src/site/bridge-actions.js"), path.join(out, "bridge/bridge-actions.js"));

  const partners = building.neighbours.map((id) => {
    const url = `${address(id)}${id}_water`;
    return { name: BUILDINGS.find((b) => b.id === id).name, url, tool: safeName(parseExternalAgent(url, new URL(url).origin).agentName) };
  });
  const network = `${building.id}_water`;
  const page = (await readFile(path.join(ROOT, "src/site/index.html"), "utf8"))
    .replaceAll("{{name}}", building.name).replaceAll("{{nameHi}}", building.nameHi).replaceAll("{{accent}}", building.accent)
    .replace("{{assistant}}", (await assistantSection(building)).trim());
  const kitStyles = (await readFile(path.join(KIT, "templates/assistant.css"), "utf8"))
    .replaceAll("#2563eb", "#123f7a").replaceAll("system-ui, sans-serif", "var(--text)").replace("--ns-msgbg: #f6f8fa", "--ns-msgbg: #eef3f8");
  await Promise.all([
    writeFile(path.join(out, "index.html"), page),
    writeFile(path.join(out, "styles.css"), `${await readFile(path.join(ROOT, "src/site/styles.css"), "utf8")}\n${kitStyles}`),
    writeFile(path.join(out, "site.js"), await mountScript(building)),
    writeFile(path.join(out, "town.js"), `// The replay's days. Written by scripts/build.mjs.\nexport const TOWN = ${JSON.stringify(TOWN, null, 2)};\n`),
    writeFile(path.join(out, "water.json"), `${JSON.stringify(waterFile(building, address), null, 2)}\n`),
    writeFile(path.join(out, "favicon.svg"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#123f7a"/><path d="M16 5c5 7 8 10 8 14a8 8 0 0 1-16 0c0-4 3-7 8-14z" fill="#fff"/><path d="M8.300 20h15.400a8 8 0 0 1-15.400 0z" fill="${building.accent}"/></svg>\n`),
    writeFile(path.join(out, `${network}.hocon`), networkSource(building, partners, kitRules)),
    writeFile(path.join(out, "agent-manifest.json"), `${JSON.stringify(manifest(building, partners), null, 2)}\n`),
    writeFile(path.join(out, "links.json"), `${JSON.stringify({ version: 1, networks: { [network]: {} } }, null, 2)}\n`),
    writeFile(path.join(out, "_headers"), headers(network)),
  ]);
  const args = [path.join(KIT, "scripts/build_network.mjs"), path.join(out, `${network}.hocon`), "--manifest", path.join(out, "agent-manifest.json")];
  const built = await run(process.execPath, args).catch((error) => error);
  const report = `${built.stdout || ""}${built.stderr || ""}`;
  if (built.code) {
    throw new Error(`${building.id}: ${report}`);
  }
  return report;
}

/** For hosts that read a _headers file, such as Cloudflare Pages and Netlify. */
function headers(network) {
  const open = ["water.json", "agent-manifest.json", `${network}.network.json`, "links.json", "agent-mcp.json", ".well-known/nsdeploy.json", ".well-known/nsdeploy-agent.json"];
  return `${open.map((f) => `/${f}\n  Access-Control-Allow-Origin: *`).join("\n")}\n/runtime/sandbox-worker.js\n  Content-Security-Policy: default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'\n`;
}

const only = option("--only");
const chosen = BUILDINGS.filter((b) => !only || b.id === only);
const reports = await Promise.all(chosen.map(buildSite));
if (base) {
  const plates = BUILDINGS.map((b) => `<li><a href="${b.id}/"><strong>${b.name}</strong><span lang="hi">${b.nameHi}</span></a></li>`).join("\n");
  await writeFile(path.join(ROOT, "dist/index.html"), (await readFile(path.join(ROOT, "src/site/front.html"), "utf8")).replace("{{plates}}", plates));
  await writeFile(path.join(ROOT, "dist/.nojekyll"), "");
}
const warnings = reports.flatMap((r, i) => r.split("\n").filter((l) => l.startsWith("WARNING")).map((l) => `${chosen[i].id}: ${l}`));
if (process.argv.includes("--verbose")) {
  console.log(reports[0]);
}
console.log(`Built ${chosen.length} sites in dist/. Warnings: ${warnings.length ? `\n${warnings.join("\n")}` : "none"}`);
