// Builds one agentic website per building into dist/<building>/, and the front page into
// dist/front/. Usage: node scripts/build.mjs [--hosts hosts.json] [--only gulmohar] [--out folder]
// Each building is its own website at its own address, so its assistant answers for it alone.
// hosts.json holds the public addresses, with :id where a building's name goes. Without it,
// each one gets its own port on this computer, which the browser also treats as a separate site.
import { execFile } from "node:child_process";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { build as bundle } from "esbuild";
import { GUIDE, deskManifest, deskSource, guideManifest, guideSource, manifest, networkSource, rulesFrom } from "../src/site/network.mjs";
import { WORDS } from "../src/site/words.js";
import { notesFile, waterFile, worksFile } from "../src/town/publish.mjs";
import { BUILDINGS, TOWN } from "../src/town/town.mjs";
import { LOG, WORKS } from "../src/town/works.mjs";
import { caseParts } from "./case.mjs";
import { frontParts, worksParts } from "./front.mjs";
import { SITES, localAddress, publicAddress } from "./ports.mjs";
import { modelAt, roundOf, sidesOf } from "./rounds.mjs";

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
  const url = publicAddress(hosts, id);
  if (!url.endsWith("/")) {
    throw new Error(`The address must end in "/": ${url}`);
  }
  return url;
};
/** The building whose assistant was recorded while it asked another one (src/site/run.json). */
const RECORDED = "gulmohar";
/** The free model of the town's websites. The front page's own server passes it on, with the project's key. */
const FREE = modelAt(address);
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
async function mountScript({ page, greeting, dialogs = "{}", review = "    return {};", rounds = false, asks = false }) {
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
  // In a try-out every question goes out with its code, beside the words, so another website knows which morning is meant.
  swap("AssistantMount.engine = booted.engine;", `AssistantMount.engine = booted.engine;
      booted.engine.trace.addEventListener("event", (event) => App.page.heard(event.detail));${rounds ? `
      const runTurn = booted.engine.runTurn.bind(booted.engine);
      booted.engine.runTurn = (text, options = {}) => runTurn(text, { ...options, slyData: { ...options.slyData, ...App.page.tryOut } });` : ""}`);
  if (asks) {
    // "Let our assistant ask theirs" names the websites it may contact. That press is the visitor's yes for these.
    swap("    const answer = AssistantMount.defaultConsent(info);", `    if (App.page.mayContact(info.peerOrigin)) {
      return "allow";
    }
    const answer = AssistantMount.defaultConsent(info);`);
  }
  return source.replace(/^\/\/ TODO:.*\n\/\/ Use the URL.*\n\/\/ keeps the page.*\n\/\/ live URL mode\.\n/m, "");
}

const buildingMount = (building, live = false) => mountScript({
  page: "app.js", rounds: !live, asks: true,
  greeting: `नमस्ते! Tell me how your tap looks, or ask if ${building.name}'s water is safe today. I can also ask the assistants of the other buildings what they know. Hindi or English is fine.`,
  ...(!live && {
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
  }),
});

async function assistantSection(building, live = false) {
  const section = await readFile(path.join(KIT, "templates/assistant-section.html"), "utf8");
  const chips = ["ask1", "ask2", "ask3"].map((key) => `<button type="button" data-ask data-t="${key}">${WORDS.en[key]}</button>`).join("");
  let privacy = "";
  const note = live ? "" : `<p class="key-note"><span data-t="keyNote">${WORDS.en.keyNote}</span> <a href="${address(RECORDED)}?run#acted" data-t="runLink">${WORDS.en.runLink}</a></p>\n  `;
  return section.replace(/<!--[\s\S]*?-->\s*/, "")
    .replace('class="assistant"', 'class="card assistant" data-behind')
    .replace("Ask <Site name>", `Ask ${building.name}`)
    .replace("<p>TODO: one sentence on what the assistant can do here.</p>", `<p data-t="askIntro">${WORDS.en.askIntro}</p>`)
    .replace(/\n *<p class="assistant-note">[\s\S]*?<\/p>/, (note) => { privacy = note; return ""; })
    .replace('<div id="agent-app">', `${note}<ol id="ledger" class="ledger" aria-live="polite"></ol>\n  <div class="chips">${chips}</div>\n  <div id="agent-app">`)
    .replace("\n</section>", () => `${privacy}\n</section>`);
}

/** The page's own code, joined into one file, with the 3D model in a file that loads later. */
async function pageCode(...entries) {
  const out = path.join(OUT, ".code", path.basename(entries[0], ".js"));
  await rm(out, { recursive: true, force: true });
  const { metafile } = await bundle({
    entryPoints: entries.map((entry) => path.join(ROOT, entry)), outdir: out, bundle: true, splitting: true, format: "esm", target: "es2022", minify: true,
    legalComments: "eof", external: ["./town.js"], chunkNames: "chunks/[name]-[hash]", logLevel: "warning", metafile: true,
  });
  made.set(out, metafile.outputs);
  return out;
}
const made = new Map();
const CITY_MODEL = ["src/site/city/world.js", "src/site/city/stage.js"];

/** The page's own code asks for the 3D model only after it has run. Named in the page's head, those files come along
    with it. `code` is what pageCode() gave, `models` are the modules that the page loads later. */
function modelFiles(code, page, ...models) {
  const outputs = made.get(code);
  const madeFrom = (source) => Object.keys(outputs).find((file) => outputs[file].entryPoint === source);
  const needs = (file, found = new Set()) => {
    if (!found.has(file)) {
      found.add(file);
      outputs[file].imports.filter((i) => i.kind === "import-statement" && !i.external).forEach((i) => needs(i.path, found));
    }
    return found;
  };
  const there = needs(madeFrom(page));
  return [...new Set(models.flatMap((model) => [...needs(madeFrom(model))]))].filter((file) => !there.has(file))
    .map((file) => `<link rel="modulepreload" href="${path.relative(code, path.resolve(file)).replaceAll("\\", "/")}" fetchpriority="low">`).join("\n  ");
}

async function fonts(out) {
  await mkdir(path.join(out, "fonts"), { recursive: true });
  const files = {
    inter: "@fontsource-variable/inter/files/inter-latin-wght-normal",
    "plex-devanagari-400": "@fontsource/ibm-plex-sans-devanagari/files/ibm-plex-sans-devanagari-devanagari-400-normal",
    "plex-devanagari-600": "@fontsource/ibm-plex-sans-devanagari/files/ibm-plex-sans-devanagari-devanagari-600-normal",
    "plex-mono": "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal",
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

/** What a site shares with other sites' assistants, as one file. */
const buildBridge = (from, out) => bundle({
  entryPoints: [path.join(ROOT, "src/site", from)], outfile: path.join(out, "bridge/bridge-actions.js"), bundle: true, format: "esm", target: "es2022", minify: true, external: ["../town.js"], logLevel: "warning",
});

/** The page of the kit that other sites open in a hidden frame to ask this one. It loads its files in a chain too, and the
 *  kit waits ten seconds for it. That page stays as it is, so its header names them. */
async function bridgeFiles(out) {
  const { metafile } = await bundle({
    entryPoints: ["runtime/action-bridge.js", "bridge/bridge-actions.js"], absWorkingDir: out, outdir: ".", bundle: true, format: "esm", target: "es2022",
    write: false, metafile: true, logLevel: "warning",
  });
  return ["</bridge/agent-manifest.json>; rel=preload; as=fetch; crossorigin", ...Object.keys(metafile.inputs).map((file) => `</${file}>; rel=modulepreload`)].join(", ");
}

/** The still pictures of the model, for wide pages and for phones, which stand there until the model itself does. */
const stills = (name, out) => Promise.all([name, `${name}-phone`].map((file) => cp(path.join(ROOT, "src/site/stills", `${file}.webp`), path.join(out, `${file}.webp`))));

const styles = (...files) => Promise.all(files.map((file) => readFile(path.join(ROOT, "src/site", file), "utf8")));

/** The kit's own styles for its chat, in this project's colours. */
const kitStyles = (await readFile(path.join(KIT, "templates/assistant.css"), "utf8"))
  .replaceAll("#2563eb", "#1d5fae").replaceAll("system-ui, sans-serif", "var(--text)").replace("--ns-bg: #ffffff", "--ns-bg: #eaf0f3").replace("--ns-msgbg: #f6f8fa", "--ns-msgbg: #ffffff");

/** The runtime reads these two one after the other before it shows the chat. Asked for early, they wait
    in the browser's cache. */
const early = (network) => `<script>for (const file of ["agent-manifest.json", "${network}.network.json"]) { fetch(file, { credentials: "omit" }).catch(() => {}); }</script>`;

/** Other sites' networks, as one of ours names them. */
const partnersOf = (ids) => ids.map((id) => {
  const url = `${address(id)}${id}_water`;
  return { id, name: [...BUILDINGS, WORKS].find((b) => b.id === id).name, url, tool: safeName(parseExternalAgent(url, new URL(url).origin).agentName) };
});
const [department] = partnersOf([WORKS.id]);

/** The files of one agent network, checked and compiled by the kit's own script. Gives its report. */
async function publishNetwork(out, network, source, about) {
  await Promise.all([
    writeFile(path.join(out, `${network}.hocon`), source),
    writeFile(path.join(out, "agent-manifest.json"), `${JSON.stringify(about, null, 2)}\n`),
    writeFile(path.join(out, "links.json"), `${JSON.stringify({ version: 1, networks: { [network]: {} } }, null, 2)}\n`),
    writeFile(path.join(out, "vercel.json"), `${JSON.stringify(hostSettings(network, await bridgeFiles(out)), null, 2)}\n`),
  ]);
  const args = [path.join(KIT, "scripts/build_network.mjs"), path.join(out, `${network}.hocon`), "--manifest", path.join(out, "agent-manifest.json")];
  const built = await run(process.execPath, args).catch((error) => error);
  const report = `${built.stdout || ""}${built.stderr || ""}`;
  if (built.code) {
    throw new Error(`${network}: ${report}`);
  }
  return report;
}

/** What a phone needs to show the question of another building: the worker behind the notifications, and a name and an
 *  icon for the home screen, without which an iPhone shows none. */
const phoneFiles = (out) => Promise.all(["sw.js", "icon.png"].map((file) => cp(path.join(ROOT, "src/site", file), path.join(out, file))));
/** Without `start_url` the home screen opens the page it was added from. */
const phoneManifest = (name) => `${JSON.stringify({ name, short_name: name, display: "standalone", background_color: "#e4ebe4", theme_color: "#ffffff", icons: [{ src: "icon.png", sizes: "256x256", type: "image/png" }] }, null, 2)}\n`;

/** The site's small server for try-outs, as one file for Vercel, with everything it needs to know in it. */
async function buildRound(id, out) {
  const { open, facts } = roundOf(id, address);
  await bundle({
    stdin: {
      resolveDir: ROOT, sourcefile: "round.mjs",
      contents: `import { ${open} } from "./src/live/round.mjs";\nimport { onVercel } from "./src/live/vercel.mjs";\nexport const { GET, POST } = onVercel((tools) => ${open}({ ...${JSON.stringify(facts)}, ...tools }));\n`,
    },
    outfile: path.join(out, "api/round.mjs"), bundle: true, format: "esm", platform: "node", target: "node22", minify: true, legalComments: "eof", logLevel: "warning",
    banner: { js: 'import { createRequire as __make } from "node:module"; const require = __make(import.meta.url);' },
  });
}

/** The small server behind the free model, as one file for Vercel. The key is in the project's settings there. */
const buildModel = (out) => bundle({
  stdin: {
    resolveDir: ROOT, sourcefile: "completions.mjs",
    contents: `import { openModel } from "./src/live/model.mjs";\nimport { modelOnVercel } from "./src/live/vercel.mjs";\nexport const { POST, OPTIONS } = modelOnVercel((tools) => openModel({ origins: ${JSON.stringify(SITES.map((id) => new URL(address(id)).origin))}, ...tools }));\n`,
  },
  outfile: path.join(out, "api/model/chat/completions.mjs"), bundle: true, format: "esm", platform: "node", target: "node22", minify: true, legalComments: "eof", logLevel: "warning",
  banner: { js: 'import { createRequire as __make } from "node:module"; const require = __make(import.meta.url);' },
});

async function buildSite(building) {
  const out = path.join(OUT, building.id);
  await rm(out, { recursive: true, force: true });
  await mkdir(path.join(out, "bridge"), { recursive: true });
  await cp(path.join(KIT, "runtime"), path.join(out, "runtime"), { recursive: true });
  await cp(path.join(ROOT, "src/core"), path.join(out, "core"), { recursive: true });
  await cp(appCode, out, { recursive: true });
  await stills("town", out);
  await cp(path.join(ROOT, "src/site/site-actions.js"), path.join(out, "site-actions.js"));
  await Promise.all([fonts(out), phoneFiles(out), writeFile(path.join(out, "app.webmanifest"), phoneManifest(building.name))]);
  await buildBridge("bridge-actions.js", out);
  await cp(path.join(ROOT, "src/site/run.json"), path.join(out, "run.json"));

  // Any building can stand beside a pipe that may leak, so every assistant may ask all the others.
  const others = BUILDINGS.map((b) => b.id).filter((id) => id !== building.id);
  const partners = partnersOf(others);
  const page = (await buildingPage({
    name: building.name, nameHi: building.nameHi, assistant: (await assistantSection(building)).trim(), files: `${early(`${building.id}_water`)}\n  ${await assistantFiles(out)}\n  ${townModel}`,
    front: `<a href="${address("front")}" data-t="allEight">All eight buildings</a>`,
  })).replaceAll("{{address}}", address(building.id));
  await Promise.all([
    writeFile(path.join(out, "index.html"), page),
    writeFile(path.join(out, "styles.css"), await buildingStyles()),
    writeFile(path.join(out, "site.js"), await buildingMount(building)),
    writeFile(path.join(out, "town.js"), townFile({ mode: "replay", relay: RELAY, more: `/** This building, the ones its assistant can ask, and the neighbours whose names may stand in its book. */\nexport const HERE = ${JSON.stringify(building.id)};\nexport const NEIGHBOURS = ${JSON.stringify(others)};\nexport const SIDES = ${JSON.stringify(sidesOf(building))};\nexport const OWN = null;\n` })),
    writeFile(path.join(out, "notes.json"), `${JSON.stringify(notesFile(building), null, 2)}\n`),
    writeFile(path.join(out, "water.json"), `${JSON.stringify(waterFile(building, address), null, 2)}\n`),
    writeFile(path.join(out, "favicon.svg"), ICON),
    buildRound(building.id, out),
  ]);
  return publishNetwork(out, `${building.id}_water`, networkSource(building, partners, kitRules, { department }), manifest(building, partners, { department, free: FREE }));
}

/** What the page and its assistant know about the town they are in. `more` names the building. The department's
 *  file comes through the page's own server, like the neighbours'. */
const townFile = ({ mode, relay, more }) => `// The replay's days, and how this site reads its neighbours. Written by scripts/build.mjs.
export const MODE = ${JSON.stringify(mode)};
export const TOWN = ${JSON.stringify(TOWN, null, 2)};
export const RELAY = ${JSON.stringify(relay, null, 2)};
/** The front page, where a building can be added. */
export const FRONT = ${JSON.stringify(address("front"))};
/** The water department's website, and the file it publishes for the buildings. */
export const WORKS = ${JSON.stringify({ page: address(WORKS.id), address: `${address(WORKS.id)}works.json`, file: relay.to.replace("$1", "works") }, null, 2)};

${more}`;

/** The page of every building, with its placeholders filled in except the ones in `later`. */
async function buildingPage({ name, nameHi, assistant, files, front }) {
  return (await readFile(path.join(ROOT, "src/site/index.html"), "utf8")).replaceAll("\r\n", "\n")
    .replaceAll("{{name}}", name).replaceAll("{{nameHi}}", nameHi).replace("{{assistant}}", () => assistant).replace("{{assistantFiles}}", () => files)
    .replaceAll("{{preview}}", `${address("front")}preview.jpg`).replaceAll("{{front}}", front);
}
const buildingStyles = async () => [...await styles("styles.css", "building.css"), kitStyles, ...await styles("assistant.css")].join("\n");

/** A building that somebody adds in the invented town: a page that reads everything from its own link. */
async function buildNewcomer() {
  const out = path.join(OUT, "front/new");
  await mkdir(out, { recursive: true });
  await Promise.all([cp(appCode, out, { recursive: true }), stills("town", out), cp(path.join(ROOT, "src/core"), path.join(out, "core"), { recursive: true }), fonts(out)]);
  const assistant = `<section id="assistant" class="card assistant no-chat" aria-labelledby="assistant-heading" data-behind><h2 id="assistant-heading"></h2><p data-t="noAssistant">${WORDS.en.noAssistant}</p><ol id="ledger" hidden></ol><p><a class="button" href="${address("front")}add/?real" data-t="getWebsite">${WORDS.en.getWebsite}</a></p></section>`;
  const page = (await buildingPage({ name: "A new building", nameHi: "", assistant, files: "", front: `<a href="${address("front")}" data-t="allEight">All eight buildings</a>` })).replace(`data-t="orTell">${WORDS.en.orTell}`, `data-t="orSay">${WORDS.en.orSay}`); // It has no assistant.
  await Promise.all([
    writeFile(path.join(out, "index.html"), page.replace('  <script type="module" src="site.js"></script>\n', "").replace(/ {2}<link rel="(manifest|apple-touch-icon)".*\n/g, "").replace('  <link rel="agent-manifest" href="agent-manifest.json">\n', "").replaceAll("{{address}}", `${address("front")}new/`).replace("<head>", '<head>\n  <meta name="robots" content="noindex">')),
    writeFile(path.join(out, "styles.css"), await buildingStyles()), writeFile(path.join(out, "favicon.svg"), ICON),
    writeFile(path.join(out, "town.js"), townFile({ mode: "new", relay: { ...RELAY, to: "/neighbours/$1.json" }, more: `import { newcomerAddress, newcomerFile, unpacked } from "./core/newcomer.js";

const building = unpacked(location.hash.slice(1));
if (!building) {
  // The link is damaged or cut off. The form makes a new one.
  location.replace("../add/");
  await new Promise(() => {});
}
export const HERE = building.id;
export const NEIGHBOURS = [];
export const SIDES = [];
export const OWN = { address: newcomerAddress(FRONT, building.id), water: newcomerFile(building, FRONT, TOWN.lastDay), notes: { notes: [] } };
` })),
  ]);
}

/** The website of a real building, for the form to hand over: the same page, with a small server that counts
 *  the answers. The form only adds building.json. */
async function buildParcel() {
  const out = path.join(OUT, ".parcel");
  await rm(out, { recursive: true, force: true });
  await mkdir(path.join(out, "bridge"), { recursive: true });
  await mkdir(path.join(out, "live"), { recursive: true });
  await mkdir(path.join(out, "site"), { recursive: true });
  const copy = (from, to) => cp(path.join(ROOT, from), path.join(out, to), { recursive: true });
  await Promise.all([
    cp(path.join(KIT, "runtime"), path.join(out, "runtime"), { recursive: true }), copy("src/core", "core"), cp(appCode, out, { recursive: true }), stills("town", out), fonts(out),
    copy("src/site/site-actions.js", "site-actions.js"), copy("src/site/bridge-actions.js", "bridge/bridge-actions.js"), copy("src/site/network.mjs", "site/network.mjs"),
    cp(path.join(KIT, "templates/bridge/action-bridge.html"), path.join(out, "bridge/action-bridge.html")),
    phoneFiles(out), ...["house", "store", "asking", "push"].map((part) => copy(`src/live/${part}.mjs`, `live/${part}.mjs`)), copy("src/live/server.mjs", "server.mjs"), copy("src/live/README.txt", "README.txt"), copy("LICENSE", "LICENSE"),
  ]);
  const building = { id: "{{id}}", name: "{{name}}" };
  const page = await buildingPage({
    name: "{{name}}", nameHi: "{{nameHi}}", assistant: (await assistantSection(building, true)).trim(), files: `${early("{{id}}_water")}\n  ${await assistantFiles(out)}\n  ${townModel}`,
    front: `<a href="${address("front")}" data-t="allEight">About Same Pipe</a>`,
  });
  await Promise.all([
    writeFile(path.join(out, "live/pages.json"), JSON.stringify({ index: page.replace(/ {2}<meta property="og:url".*\n/, ""), site: await buildingMount(building, true), phone: phoneManifest(building.name), front: address("front"), rules: kitRules })),
    writeFile(path.join(out, "styles.css"), await buildingStyles()), writeFile(path.join(out, "favicon.svg"), ICON),
    writeFile(path.join(out, "package.json"), `${JSON.stringify({ name: "our-water-page", private: true, type: "module", engines: { node: ">=22" }, scripts: { start: "node server.mjs" } }, null, 2)}\n`),
  ]);
  const files = {};
  for (const entry of await readdir(out, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) {
      const file = path.join(entry.parentPath, entry.name);
      const bytes = await readFile(file);
      const text = /\.(js|mjs|json|css|svg|html|txt|md)$|^LICENSE$/.test(entry.name);
      files[path.relative(out, file).replaceAll("\\", "/")] = text ? bytes.toString("utf8") : { base64: bytes.toString("base64") };
    }
  }
  return JSON.stringify({ files });
}

/** The form that adds a building. */
async function buildForm() {
  const out = path.join(OUT, "front/add");
  await mkdir(out, { recursive: true });
  await bundle({ entryPoints: [path.join(ROOT, "src/site/add.js")], outfile: path.join(out, "add.js"), bundle: true, format: "esm", target: "es2022", minify: true, logLevel: "warning" });
  const settings = { front: address("front"), relay: { ...RELAY, to: "/neighbours/$1.json" }, town: TOWN.name, lastDay: TOWN.lastDay, buildings: BUILDINGS.map((b) => ({ id: b.id, address: address(b.id) })) };
  const page = (await readFile(path.join(ROOT, "src/site/add.html"), "utf8")).replaceAll("{{front}}", address("front")).replace("{{settings}}", () => JSON.stringify(settings).replaceAll("<", "\\u003c"));
  await Promise.all([
    writeFile(path.join(out, "index.html"), page), writeFile(path.join(out, "add.css"), (await styles("styles.css", "add.css")).join("\n").replaceAll('url("fonts/', 'url("../fonts/')),
    writeFile(path.join(out, "parcel.json"), await buildParcel()),
  ]);
}

/** A pipe that branches, with the place where contamination enters. */
const ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#1b2e37"/><path d="M4 11h8" stroke="#4fb0e0" stroke-width="4"/><path d="M12 11h16M16 11v7a4 4 0 0 0 4 4h8" fill="none" stroke="#d08a2c" stroke-width="4"/><circle cx="13.500" cy="11" r="5" fill="#fff"/><circle cx="13.500" cy="11" r="3" fill="#bf352b"/></svg>\n`;

const PLAIN_HOST = { framework: null, buildCommand: null, installCommand: null, outputDirectory: "." };
const KEEP = { source: "/:folder(chunks|fonts)/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] };

/** Settings for Vercel: other sites may read the public files, and the kit, fonts and code are kept. One talk opens the
 *  answering page several times, so its files are kept for a minute. */
function hostSettings(network, bridge) {
  const read = ["agent-manifest.json", `${network}.network.json`];
  const open = [...read, "water.json", "works.json", "links.json", "agent-mcp.json", ".well-known/nsdeploy.json", ".well-known/nsdeploy-agent.json"];
  return {
    ...PLAIN_HOST,
    // The small servers run in Mumbai, near the people who need this: the try-outs', and the front page's for the model.
    regions: ["bom1"], functions: network === GUIDE ? { "api/model/chat/completions.mjs": { maxDuration: 60 } } : { "api/round.mjs": { maxDuration: 30 } },
    rewrites: hosts ? [...(network === GUIDE ? [] : [{ source: "/live/:code/:file*", destination: "/api/round?code=:code&file=:file*" }]), { source: "/neighbours/works.json", destination: `${hosts.works}works.json` }, { source: "/neighbours/:id([a-z0-9]+).json", destination: `${hosts.building}water.json` }] : [],
    headers: [
      ...open.map((file) => ({ source: `/${file}`, headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] })),
      { source: "/runtime/sandbox-worker.js", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'" }] },
      ...read.map((file) => ({ source: `/${file}`, headers: [{ key: "Cache-Control", value: "public, max-age=60" }] })),
      ...["bridge/:file*", "town.js"].map((file) => ({ source: `/${file}`, headers: [{ key: "Cache-Control", value: "public, max-age=60" }] })),
      { source: "/bridge/action-bridge.html", headers: [{ key: "Link", value: bridge }] },
      { source: "/runtime/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=86400" }] },
      KEEP,
    ],
  };
}

const appCode = await pageCode("src/site/app.js");
const townModel = modelFiles(appCode, "src/site/app.js", "src/site/town/stage.js");
/** A page's template with its open places filled. A filled part can itself have one, so this goes round twice. */
async function filled(file, parts) {
  let page = (await readFile(path.join(ROOT, "src/site", file), "utf8")).replaceAll("\r\n", "\n");
  for (const [name, text] of [...Object.entries(parts), ...Object.entries(parts)]) {
    page = page.replaceAll(`{{${name}}}`, () => text);
  }
  return page;
}

/** The page with the big city, the five-day case of the eight buildings, and an assistant that can ask them. */
async function buildFront() {
  const out = path.join(OUT, "front");
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  const code = await pageCode("src/site/front.js", "src/site/case.js");
  await cp(code, out, { recursive: true });
  await mkdir(path.join(out, "case"), { recursive: true });
  await cp(path.join(KIT, "runtime"), path.join(out, "runtime"), { recursive: true });
  await cp(path.join(ROOT, "src/site/front-actions.js"), path.join(out, "site-actions.js"));
  await buildBridge("front-bridge.js", out);
  await fonts(out);
  await cp(path.join(ROOT, "src/site/preview.jpg"), path.join(out, "preview.jpg"));
  await stills("city", out);
  const [front, story] = await Promise.all([
    filled("front.html", { ...await frontParts(address), assistantFiles: `${early(GUIDE)}\n  ${await assistantFiles(out, "./front.js")}\n  ${modelFiles(code, "src/site/front.js", ...CITY_MODEL)}` }), filled("case.html", await caseParts(address)),
  ]);
  await Promise.all([
    writeFile(path.join(out, "index.html"), front), writeFile(path.join(out, "case/index.html"), story), writeFile(path.join(out, "favicon.svg"), ICON),
    writeFile(path.join(out, "styles.css"), [...await styles("styles.css", "front.css", "city.css"), kitStyles, ...await styles("assistant.css")].join("\n")),
    writeFile(path.join(out, "site.js"), await mountScript({
      page: "front.js",
      greeting: "Ask how a leaking pipe is found and closed, how the clean water comes round it, or what one of the eight buildings reports today. I can break a pipe for you, or ask a building's own assistant. हिन्दी में भी पूछ सकते हैं।",
    })),
  ]);
  await Promise.all([buildNewcomer(), buildForm()]);
  const partners = partnersOf(BUILDINGS.map((b) => b.id));
  await buildModel(out);
  return publishNetwork(out, GUIDE, guideSource(partners, department, rulesFrom(kitTemplate, "website_read_case")), guideManifest(partners, department, FREE));
}

/** The water department's website. The buildings read its works.json, and it reads their water.json. */
async function buildWorks() {
  const out = path.join(OUT, WORKS.id);
  const network = `${WORKS.id}_water`;
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  const code = await pageCode("src/site/works.js");
  await cp(code, out, { recursive: true });
  await cp(path.join(KIT, "runtime"), path.join(out, "runtime"), { recursive: true });
  await cp(path.join(ROOT, "src/site/works-actions.js"), path.join(out, "site-actions.js"));
  await buildBridge("works-bridge.js", out);
  await stills("city", out);
  await fonts(out);
  const city = JSON.parse(await readFile(path.join(ROOT, "src/city/city.json"), "utf8"));
  const list = [...BUILDINGS].sort((a, b) => a.arrives.localeCompare(b.arrives)).map((b) => ({ id: b.id, name: b.name, address: `${address(b.id)}water.json`, file: `${address(b.id)}water.json`.replace(new RegExp(RELAY.from), RELAY.to) }));
  await Promise.all([
    writeFile(path.join(out, "works.json"), `${JSON.stringify(worksFile(city, address), null, 2)}\n`),
    writeFile(path.join(out, "town.js"), `// The buildings whose websites the desk reads, and the department's own log. Written by scripts/build.mjs.
export const TOWN = ${JSON.stringify(TOWN, null, 2)};
export const WORKS = ${JSON.stringify(WORKS, null, 2)};
/** \`file\` is how this page reaches each building's water.json, through its own server. */
export const BUILDINGS = ${JSON.stringify(list, null, 2)};
export const LOG = ${JSON.stringify(LOG, null, 2)};
`),
    writeFile(path.join(out, "favicon.svg"), ICON),
    writeFile(path.join(out, "styles.css"), [...await styles("styles.css", "front.css", "city.css", "works.css"), kitStyles, ...await styles("assistant.css")].join("\n")),
    writeFile(path.join(out, "site.js"), await mountScript({
      page: "works.js", rounds: true,
      greeting: "This is the duty desk. Ask which pipe is closed and why, how the water comes round it, or where the crew tests next. I can start a backup supply that waits, after your yes. हिन्दी में भी पूछ सकते हैं।",
      dialogs: `{
    "start_backup_supply": {
      title: "Start the backup supply?",
      sentence: "The backup pipe opens, and water comes to the homes behind the closed pipe.",
      confirm: "Start the backup supply",
      decline: "Not now",
    },
  }`,
      review: `    if (action === "start_backup_supply") {
      return App.page.checkStart();
    }
    return {};`,
    })),
  ]);
  await buildRound(WORKS.id, out);
  await writeFile(path.join(out, "index.html"), await filled("works.html", { ...await worksParts(address), assistantFiles: `${early(network)}\n  ${await assistantFiles(out, "./works.js")}\n  ${modelFiles(code, "src/site/works.js", ...CITY_MODEL)}` }));
  const partners = partnersOf(BUILDINGS.map((b) => b.id));
  return publishNetwork(out, network, deskSource(WORKS, partners, rulesFrom(kitTemplate, "website_read_desk")), deskManifest(WORKS, partners, FREE));
}

const only = option("--only");
const chosen = BUILDINGS.filter((b) => !only || b.id === only);
const reports = await Promise.all([...chosen.map(buildSite), ...(only ? [] : [buildFront(), buildWorks()])]);
const warnings = reports.flatMap((r, i) => r.split("\n").filter((l) => l.startsWith("WARNING")).map((l) => `${[...chosen.map((b) => b.id), "front", WORKS.id][i]}: ${l}`));
if (process.argv.includes("--verbose")) {
  console.log(reports[0]);
}
console.log(`Built ${chosen.length} sites${only ? "" : ", the front page and the water department"} in ${path.relative(ROOT, OUT) || OUT}/. Warnings: ${warnings.length ? `\n${warnings.join("\n")}` : "none"}`);
