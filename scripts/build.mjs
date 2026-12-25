// Builds one agentic website per building into dist/<building>/, and the front page into
// dist/front/. Usage: node scripts/build.mjs [--hosts hosts.json] [--only gulmohar] [--out folder]
// Each building is its own website at its own address, so its assistant answers for it alone.
// hosts.json holds the public addresses, with :id where a building's name goes. Without it,
// each one gets its own port on this computer, which the browser also treats as a separate site.
import { execFile } from "node:child_process";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { build as bundle } from "esbuild";
import { GUIDE, guideManifest, guideSource, manifest, networkSource, rulesFrom } from "../src/site/network.mjs";
import { WORDS } from "../src/site/words.js";
import { notesFile, waterFile } from "../src/town/publish.mjs";
import { BUILDINGS, TOWN } from "../src/town/town.mjs";
import { frontParts } from "./front.mjs";
import { localAddress } from "./ports.mjs";

const run = promisify(execFile);
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const KIT = path.join(ROOT, "vendor/agentic-web/skills/agentify-website");
const kitUrl = (file) => pathToFileURL(path.join(KIT, file)).href;
const option = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);

const OUT = path.resolve(ROOT, option("--out") ?? "dist");

const hosts = option("--hosts") ? JSON.parse(await readFile(option("--hosts"), "utf8")) : null;
const address = (id) => {
  if (!hosts) {
    return localAddress(id);
  }
  const url = id === "front" ? hosts.front : hosts.building.replace(":id", id);
  if (!url.endsWith("/")) {
    throw new Error(`The address must end in "/": ${url}`);
  }
  return url;
};
/** The building whose recorded run (src/site/run.json) can be played on its page. */
const RECORDED = "gulmohar";
// Neighbours' public files come through the building's own server, so a visitor's browser
// meets another building's site only after the visitor has said yes to it.
const RELAY = {
  from: `^${(hosts ? hosts.building : localAddress(":id")).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(":id", "([a-z0-9]+)")}water\\.json$`,
  to: "./neighbours/$1.json",
};
const { parseExternalAgent } = await import(kitUrl("runtime/kernel.js"));
const { safeName } = await import(kitUrl("runtime/runner.js"));

const kitTemplate = (await readFile(path.join(KIT, "templates/network.hocon"), "utf8")).replaceAll("\r\n", "\n");
const kitRules = rulesFrom(kitTemplate);

/** The kit's own assistant mount, with a page's words filled in: `page` is the module that exports App. */
async function mountScript({ page, greeting, dialogs = "{}", review = "    return {};" }) {
  let source = await readFile(path.join(KIT, "templates/site.js"), "utf8");
  const swap = (from, to) => {
    if (source.search(from instanceof RegExp ? from : new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))) < 0) {
      throw new Error(`The kit's site.js changed: ${from}`);
    }
    source = source.replace(from, () => to);
  };
  swap('import { App } from "./script.js";', `import { App } from "./${page}";`);
  swap(/static GREETING = ".*";/, `static GREETING = ${JSON.stringify(greeting)};`);
  swap(/static DIALOGS = \{[\s\S]*?\n {2}\};/, `static DIALOGS = ${dialogs};`);
  swap(/ {4}\/\/ TODO: return details[\s\S]*?\n {4}return \{\};/, review);
  // The page draws every call between two buildings' assistants, from the kit's own events.
  swap("AssistantMount.engine = booted.engine;", "AssistantMount.engine = booted.engine;\n      booted.engine.trace.addEventListener(\"event\", (event) => App.page.heard(event.detail));");
  return source.replace(/^\/\/ TODO:.*\n\/\/ Use the URL.*\n\/\/ keeps the page.*\n\/\/ live URL mode\.\n/m, "");
}

const buildingMount = (building) => mountScript({
  page: "app.js",
  greeting: `नमस्ते! Tell me how your tap looks, or ask if ${building.name}'s water is safe today. I can also ask the neighbouring buildings what they know. Hindi or English is fine.`,
  dialogs: `{
    "send_to_homes": {
      title: "Send this message to every home?",
      sentence: "The whole building will get the message below. It cannot be taken back.",
      confirm: "Send to every home",
      decline: "Do not send",
    },
  }`,
  review: `    if (action === "send_to_homes") {
      const check = App.page.checkSend(args);
      return check.ok ? { "Homes": check.homes, "Message": check.text } : { refusal: check.reason };
    }
    return {};`,
});

async function assistantSection(building) {
  const section = await readFile(path.join(KIT, "templates/assistant-section.html"), "utf8");
  const chips = ["ask1", "ask2", "ask3"].map((key) => `<button type="button" data-ask data-t="${key}">${WORDS.en[key]}</button>`).join("");
  let privacy = "";
  const recorded = building.id === RECORDED
    ? `<div class="recorded"><p data-t="runWhy">${WORDS.en.runWhy}</p><button type="button" id="run-play" class="button">${WORDS.en.runPlay}</button>
    <div id="run-box" hidden><p id="run-note" class="fine"></p><ol id="run-lines" class="log" aria-live="polite" tabindex="0"></ol><div id="run-answer" class="answer-box" hidden></div></div></div>`
    : `<p class="recorded"><a href="${address(RECORDED)}?run#assistant" data-t="runElsewhere">${WORDS.en.runElsewhere}</a></p>`;
  return section.replace(/<!--[\s\S]*?-->\s*/, "")
    .replace('class="assistant"', 'class="card assistant" data-behind')
    .replace("Ask <Site name>", `Ask ${building.name}`)
    .replace("<p>TODO: one sentence on what the assistant can do here.</p>", `<p data-t="askIntro">${WORDS.en.askIntro}</p>`)
    .replace(/\n *<p class="assistant-note">[\s\S]*?<\/p>/, (note) => { privacy = note; return ""; })
    .replace('<div id="agent-app">', `<p class="key-note" data-t="keyNote">${WORDS.en.keyNote}</p>\n  ${recorded}\n  <ol id="ledger" class="ledger" aria-live="polite"></ol>\n  <div class="chips">${chips}</div>\n  <div id="agent-app">`)
    .replace("\n</section>", () => `${privacy}\n</section>`);
}

/** The page's own code, joined into one file, with the 3D town in a file that loads later. */
async function pageCode(entry) {
  const out = path.join(OUT, ".code", path.basename(entry, ".js"));
  await rm(out, { recursive: true, force: true });
  await bundle({
    entryPoints: [path.join(ROOT, entry)], outdir: out, bundle: true, splitting: true, format: "esm", target: "es2022", minify: true,
    legalComments: "eof", external: ["./town.js"], chunkNames: "chunks/[name]-[hash]", logLevel: "warning",
  });
  return out;
}

async function fonts(out) {
  await mkdir(path.join(out, "fonts"), { recursive: true });
  const files = {
    "plex-sans": "@fontsource-variable/ibm-plex-sans/files/ibm-plex-sans-latin-wght-normal",
    "plex-devanagari-400": "@fontsource/ibm-plex-sans-devanagari/files/ibm-plex-sans-devanagari-devanagari-400-normal",
    "plex-devanagari-600": "@fontsource/ibm-plex-sans-devanagari/files/ibm-plex-sans-devanagari-devanagari-600-normal",
    "plex-mono-400": "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal",
    "plex-mono-500": "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal",
  };
  await Promise.all(Object.entries(files).map(([name, file]) => cp(path.join(ROOT, "node_modules", `${file}.woff2`), path.join(out, "fonts", `${name}.woff2`))));
}

/** The kit's runtime is some 35 small files that import each other in a chain. Naming them all in the
    page's head fetches them side by side, so the assistant is there when the page has loaded. */
async function assistantFiles(out, page = "./app.js") {
  const { metafile } = await bundle({
    entryPoints: ["runtime/index.js", "site-actions.js"], absWorkingDir: out, outdir: ".", bundle: true, format: "esm", target: "es2022",
    write: false, metafile: true, external: [page, "./town.js", "./generated/agent-runner.bundle.js"], logLevel: "warning",
  });
  return Object.keys(metafile.inputs).map((file) => `<link rel="modulepreload" href="${file}" fetchpriority="low">`).join("\n  ");
}

const styles = (...files) => Promise.all(files.map((file) => readFile(path.join(ROOT, "src/site", file), "utf8")));

/** The kit's own styles for its chat, in this project's colours. */
const kitStyles = (await readFile(path.join(KIT, "templates/assistant.css"), "utf8"))
  .replaceAll("#2563eb", "#1f4a60").replaceAll("system-ui, sans-serif", "var(--text)").replace("--ns-bg: #ffffff", "--ns-bg: #e9eeed").replace("--ns-msgbg: #f6f8fa", "--ns-msgbg: #f8faf9");

/** The runtime reads these two one after the other before it shows the chat. Asked for early, they wait
    in the browser's cache. */
const early = (network) => `<script>for (const file of ["agent-manifest.json", "${network}.network.json"]) { fetch(file, { credentials: "omit" }).catch(() => {}); }</script>`;

/** Other buildings' networks, as one of ours names them. */
const partnersOf = (ids) => ids.map((id) => {
  const url = `${address(id)}${id}_water`;
  return { id, name: BUILDINGS.find((b) => b.id === id).name, url, tool: safeName(parseExternalAgent(url, new URL(url).origin).agentName) };
});

/** The files of one agent network, checked and compiled by the kit's own script. Gives its report. */
async function publishNetwork(out, network, source, about) {
  await Promise.all([
    writeFile(path.join(out, `${network}.hocon`), source),
    writeFile(path.join(out, "agent-manifest.json"), `${JSON.stringify(about, null, 2)}\n`),
    writeFile(path.join(out, "links.json"), `${JSON.stringify({ version: 1, networks: { [network]: {} } }, null, 2)}\n`),
    writeFile(path.join(out, "vercel.json"), `${JSON.stringify(hostSettings(network), null, 2)}\n`),
  ]);
  const args = [path.join(KIT, "scripts/build_network.mjs"), path.join(out, `${network}.hocon`), "--manifest", path.join(out, "agent-manifest.json")];
  const built = await run(process.execPath, args).catch((error) => error);
  const report = `${built.stdout || ""}${built.stderr || ""}`;
  if (built.code) {
    throw new Error(`${network}: ${report}`);
  }
  return report;
}

async function buildSite(building) {
  const out = path.join(OUT, building.id);
  await rm(out, { recursive: true, force: true });
  await mkdir(path.join(out, "bridge"), { recursive: true });
  await cp(path.join(KIT, "runtime"), path.join(out, "runtime"), { recursive: true });
  await cp(path.join(ROOT, "src/core"), path.join(out, "core"), { recursive: true });
  await cp(appCode, out, { recursive: true });
  for (const file of ["facts.js", "site-actions.js"]) {
    await cp(path.join(ROOT, "src/site", file), path.join(out, file));
  }
  await fonts(out);
  await cp(path.join(ROOT, "src/site/bridge-actions.js"), path.join(out, "bridge/bridge-actions.js"));
  if (building.id === RECORDED) {
    await cp(path.join(ROOT, "src/site/run.json"), path.join(out, "run.json"));
  }

  const partners = partnersOf(building.neighbours);
  const page = (await readFile(path.join(ROOT, "src/site/index.html"), "utf8"))
    .replaceAll("{{name}}", building.name).replaceAll("{{nameHi}}", building.nameHi)
    .replace("{{assistant}}", (await assistantSection(building)).trim())
    .replace("{{assistantFiles}}", `${early(`${building.id}_water`)}\n  ${await assistantFiles(out)}`)
    .replaceAll("{{address}}", address(building.id)).replaceAll("{{preview}}", `${address("front")}preview.jpg`)
    .replaceAll("{{front}}", `<a href="${address("front")}" data-t="allEight">All eight buildings</a>`);
  await Promise.all([
    writeFile(path.join(out, "index.html"), page),
    writeFile(path.join(out, "styles.css"), [...await styles("styles.css", "building.css"), kitStyles, ...await styles("assistant.css")].join("\n")),
    writeFile(path.join(out, "site.js"), await buildingMount(building)),
    writeFile(path.join(out, "town.js"), `// The replay's days, and how this site reads its neighbours. Written by scripts/build.mjs.\nexport const TOWN = ${JSON.stringify(TOWN, null, 2)};\nexport const RELAY = ${JSON.stringify(RELAY, null, 2)};\n\n/** This building, and the ones its assistant can ask. */\nexport const HERE = ${JSON.stringify(building.id)};\nexport const NEIGHBOURS = ${JSON.stringify(building.neighbours)};\n`),
    writeFile(path.join(out, "notes.json"), `${JSON.stringify(notesFile(building), null, 2)}\n`),
    writeFile(path.join(out, "water.json"), `${JSON.stringify(waterFile(building, address), null, 2)}\n`),
    writeFile(path.join(out, "favicon.svg"), ICON),
  ]);
  return publishNetwork(out, `${building.id}_water`, networkSource(building, partners, kitRules), manifest(building, partners));
}

/** A pipe that branches, with the place where contamination enters. */
const ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#1b2e37"/><path d="M4 11h8" stroke="#4fb0e0" stroke-width="4"/><path d="M12 11h16M16 11v7a4 4 0 0 0 4 4h8" fill="none" stroke="#d08a2c" stroke-width="4"/><circle cx="13.500" cy="11" r="5" fill="#fff"/><circle cx="13.500" cy="11" r="3" fill="#bf352b"/></svg>\n`;

const PLAIN_HOST = { framework: null, buildCommand: null, installCommand: null, outputDirectory: "." };
const KEEP = { source: "/:folder(chunks|fonts)/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] };

/** Settings for Vercel: other sites may read the public files, and the kit, fonts and code are kept. */
function hostSettings(network) {
  const read = ["agent-manifest.json", `${network}.network.json`];
  const open = [...read, "water.json", "links.json", "agent-mcp.json", ".well-known/nsdeploy.json", ".well-known/nsdeploy-agent.json"];
  return {
    ...PLAIN_HOST,
    rewrites: hosts ? [{ source: "/neighbours/:id([a-z0-9]+).json", destination: `${hosts.building}water.json` }] : [],
    headers: [
      ...open.map((file) => ({ source: `/${file}`, headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] })),
      { source: "/runtime/sandbox-worker.js", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'" }] },
      ...read.map((file) => ({ source: `/${file}`, headers: [{ key: "Cache-Control", value: "public, max-age=60" }] })),
      { source: "/runtime/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=86400" }] },
      KEEP,
    ],
  };
}

const appCode = await pageCode("src/site/app.js");
/** The page that tells the story, links to the eight buildings, and has an assistant that can ask them. */
async function buildFront() {
  const out = path.join(OUT, "front");
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  await cp(await pageCode("src/site/front.js"), out, { recursive: true });
  await cp(path.join(KIT, "runtime"), path.join(out, "runtime"), { recursive: true });
  await cp(path.join(ROOT, "src/site/front-actions.js"), path.join(out, "site-actions.js"));
  await bundle({ entryPoints: [path.join(ROOT, "src/site/front-bridge.js")], outfile: path.join(out, "bridge/bridge-actions.js"), bundle: true, format: "esm", target: "es2022", minify: true, logLevel: "warning" });
  await fonts(out);
  await cp(path.join(ROOT, "src/site/preview.jpg"), path.join(out, "preview.jpg"));
  let page = (await readFile(path.join(ROOT, "src/site/front.html"), "utf8")).replace("{{assistantFiles}}", `${early(GUIDE)}\n  ${await assistantFiles(out, "./front.js")}`);
  // The run's own HTML has a link in it, so the addresses are filled in last.
  for (const [name, text] of Object.entries(await frontParts(address))) {
    page = page.replaceAll(`{{${name}}}`, () => text);
  }
  await Promise.all([
    writeFile(path.join(out, "index.html"), page), writeFile(path.join(out, "styles.css"), [...await styles("styles.css", "front.css"), kitStyles, ...await styles("assistant.css")].join("\n")), writeFile(path.join(out, "favicon.svg"), ICON),
    writeFile(path.join(out, "site.js"), await mountScript({
      page: "front.js",
      greeting: "Ask how the contamination was found, how well this works, or what one of the eight buildings reports today. I can ask a building's own assistant for you. हिन्दी में भी पूछ सकते हैं।",
    })),
  ]);
  const partners = partnersOf(BUILDINGS.map((b) => b.id));
  return publishNetwork(out, GUIDE, guideSource(partners, rulesFrom(kitTemplate, "website_read_case")), guideManifest(partners));
}

const only = option("--only");
const chosen = BUILDINGS.filter((b) => !only || b.id === only);
const reports = await Promise.all([...chosen.map(buildSite), ...(only ? [] : [buildFront()])]);
const warnings = reports.flatMap((r, i) => r.split("\n").filter((l) => l.startsWith("WARNING")).map((l) => `${chosen[i]?.id ?? "front"}: ${l}`));
if (process.argv.includes("--verbose")) {
  console.log(reports[0]);
}
console.log(`Built ${chosen.length} sites${only ? "" : " and the front page"} in ${path.relative(ROOT, OUT) || OUT}/. Warnings: ${warnings.length ? `\n${warnings.join("\n")}` : "none"}`);
