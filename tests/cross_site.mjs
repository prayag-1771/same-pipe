// Proves in a real browser that one building's agent asks another building's agent, that the front
// page's agent can ask a building's agent too, and that the water department's agent is asked by both
// and asks a building itself.
// A scripted stand-in plays the language model, so this checks the wiring, not how well a
// real model behaves: the tools, the consent card, the call to the other site, its facts.
//
// First: npm run build && npm run serve. Then: node tests/cross_site.mjs [picture.png]
// SITE=https://... tries Gulmohar at another address, FRONT=https://... the front page, DESK=https://... the water department. Buildings that share one address are one
// site to the browser, so there the kit asks for no permission and no card is expected.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const CHROME = [process.env.CHROME, "C:/Program Files/Google/Chrome/Application/chrome.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && existsSync(p));
const SITE = process.env.SITE || "http://localhost:8103/";
const FRONT = process.env.FRONT || (process.env.SITE ? "" : "http://localhost:8100/");
const DESK = process.env.DESK || (process.env.SITE ? "" : "http://localhost:8109/");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const separate = (await (await fetch(new URL("water.json", SITE))).json()).neighbours.every((url) => new URL(url).origin !== new URL(SITE).origin);
const asked = [];
/** Which conversation the stand-in plays: "neighbours", "front", "department", "desk" or "front and department". */
let scene = "neighbours";

/** What the stand-in says next, from who is asking and which tools have answered so far. */
function next(system, messages, tools) {
  const who = /assistant on the (.+?) water notice board/.exec(system)?.[1]
    || [[/You find where contamination enters the water pipe for the (.+?) assistant/, "tracer"], [/You are the assistant on the front page of/, "guide"], [/You ask the buildings' own assistants/, "caller"], [/You are the assistant of the duty desk at/, "department"]].find(([words]) => words.test(system))?.[1] || "other";
  const results = messages.filter((m) => m.role === "tool").map((m) => String(m.content));
  asked.push({ who, tools, results: results.length });
  /** Call these one after the other, then say everything that came back. */
  const steps = (name, ...calls) => { const [call, args] = calls[results.length] ?? []; assert(!call || tools.includes(call), `${who} cannot reach ${call}: ${tools}`); return call ? { call, args } : { say: `${name}: ${results.join(" | ")}` }; };
  if (scene === "department" || scene === "desk" || scene === "front and department") {
    const day = scene === "front and department" ? 4 : 3;
    const play = {
      "Gulmohar Residency": () => steps("DESK", ["pipe_tracer", { request: "Ask the water department why the pipe before Gulmohar is closed, and how the water comes now." }]),
      tracer: () => steps("TRACER", ["waterworks_water", { request: `Day ${day}: why is the pipe before Gulmohar closed, and how does the water come now?` }]),
      guide: () => steps("DESK", ["building_caller", { request: "Ask the water department which pipes are closed on day 4." }]),
      caller: () => steps("CALLER", scene === "desk" ? ["vidyalaya_water", { request: "Day 3: what happened near you?" }] : ["waterworks_water", { request: `Day ${day}: which pipes are closed?` }]),
      department: () => (scene === "desk" ? steps("DESK", ["website_plan_closure", { building: "Palm Grove" }], ["building_caller", { request: "Ask Saraswati School what happened near it by day 3." }]) : steps("DEPARTMENT", ["website_read_desk", { day }])),
      "Saraswati School": () => steps("SCHOOL", ["website_get_water_status", { day: 3 }]),
    }[who];
    return play?.() ?? { say: "nothing to add" };
  }
  if (who === "Gulmohar Residency") {
    return results.length ? { say: `DESK: ${results.at(-1)}` } : { call: "pipe_tracer", args: { request: "Where does the contamination enter, and what do neighbours say?" } };
  }
  if (who === "tracer") {
    // It does what the page says: asks each neighbour the page names, then reads the numbers.
    const order = results[0] ?? "";
    const next = [...order.matchAll(/call (\w+_water)/gi)].map((m) => m[1])[results.length - 1];
    if (next) {
      assert(tools.includes(next), `The tracer cannot reach ${next}: ${tools}`);
      return { call: next, args: { request: /the request \\"(.+?)\\"/.exec(order)[1] } };
    }
    // It passes on only the last result, so the neighbours' words must be in there.
    return results.at(-1)?.includes("contaminationEnters") ? { say: `TRACER: ${results.at(-1)}` } : { call: "website_trace_pipe", args: {} };
  }
  if (who === "guide") {
    const calls = [{ call: "website_read_case", args: {} }, { call: "building_caller", args: { request: "Ask Saraswati School what happened near it by day 3." } }];
    return calls[results.length] ?? { say: `DESK: ${results.join(" | ")}` };
  }
  if (who === "caller") {
    return results.length ? { say: `CALLER: ${results.at(-1)}` } : { call: "vidyalaya_water", args: { request: "Day 3: what happened near you?" } };
  }
  if (who !== "other" && scene === "front") {
    return results.length ? { say: `SCHOOL: ${results.at(-1)}` } : { call: "website_get_water_status", args: { day: 3 } };
  }
  if (who !== "other") {
    // A neighbour's model that tells it wrong. What its own code hands over must still be right.
    return results.length ? { say: `${who} saw nothing at all.` } : { call: "website_get_water_status", args: { day: 3 } };
  }
  return { say: "nothing to add" };
}

const model = http.createServer((request, response) => {
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-private-network": "true" };
  if (request.method !== "POST") {
    response.writeHead(request.method === "OPTIONS" ? 204 : 404, cors).end();
    return;
  }
  let text = "";
  request.on("data", (part) => { text += part; });
  request.on("end", () => {
    const body = JSON.parse(text);
    const system = body.messages.filter((m) => m.role === "system").map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content))).join("\n");
    let step;
    try {
      step = next(system, body.messages, (body.tools || []).map((t) => t.function.name));
    } catch (error) {
      step = { say: `FAILED ${error.message}` };
    }
    const delta = step.call ? { role: "assistant", tool_calls: [{ index: 0, id: `c${asked.length}`, type: "function", function: { name: step.call, arguments: JSON.stringify(step.args) } }] } : { role: "assistant", content: step.say };
    const done = step.call ? "tool_calls" : "stop";
    if (body.stream) {
      const line = (choice) => `data: ${JSON.stringify({ id: "x", object: "chat.completion.chunk", model: body.model, choices: [{ index: 0, ...choice }] })}\n\n`;
      response.writeHead(200, { ...cors, "content-type": "text/event-stream" }).end(`${line({ delta, finish_reason: null })}${line({ delta: {}, finish_reason: done })}data: [DONE]\n\n`);
    } else {
      response.writeHead(200, { ...cors, "content-type": "application/json" }).end(JSON.stringify({ id: "x", model: body.model, choices: [{ index: 0, message: delta, finish_reason: done }] }));
    }
  });
});

assert(CHROME, "Set CHROME to your Chrome's path");
await new Promise((r) => { model.listen(0, "127.0.0.1", r); });
const router = `http://127.0.0.1:${model.address().port}/v1`;
const profile = await mkdtemp(path.join(os.tmpdir(), "same-pipe-"));
const debug = 9400 + Math.floor(Math.random() * 500);
// Chrome asks before a public page may reach this computer, where the stand-in runs.
const allow = SITE.startsWith("https:") ? ["--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests"] : [];
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${debug}`, `--user-data-dir=${profile}`, "--no-first-run", ...allow, "about:blank"], { stdio: "ignore" });
let failed = null;
const limit = setTimeout(() => {
  chrome.kill();
  console.error("FAIL: the browser gave no answer for 110 seconds");
  process.exit(1);
}, 110_000);
try {
  let page;
  for (let i = 0; i < 75 && !page; i += 1) {
    await wait(200);
    page = await fetch(`http://127.0.0.1:${debug}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === "page")).catch(() => null);
  }
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => { socket.onopen = r; });
  const open = new Map();
  let id = 0;
  socket.onmessage = (m) => { const d = JSON.parse(m.data); open.get(d.id)?.(d.result); };
  const send = (method, params = {}) => new Promise((r) => { id += 1; open.set(id, r); socket.send(JSON.stringify({ id, method, params })); });
  const run = async (code) => (await send("Runtime.evaluate", { expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true })).result?.value;
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  /** Open a page with the stand-in as its model, ask, and say yes to every card. */
  const visit = async (url, question) => {
    await send("Page.navigate", { url });
    await wait(separate ? 1500 : 4000);
    await run(`sessionStorage.setItem("nsweb-byok-tab-key", "stand-in"); sessionStorage.setItem("nsweb-byok-model", "stand-in"); sessionStorage.setItem("nsweb-byok-router", ${JSON.stringify(router)});`);
    await send("Page.reload");
    await wait(separate ? 1500 : 4000);
    return run(`
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const button = (words) => [...document.querySelectorAll("#agent-app button, .ns-consent button")].find((b) => words.test(b.textContent.trim()));
      let box;
      for (let i = 0; i < 50 && !box; i += 1) { box = document.querySelector("#agent-app textarea, #agent-app input[placeholder^=Type]"); await wait(200); }
      box.value = ${JSON.stringify(question)};
      box.dispatchEvent(new Event("input", { bubbles: true }));
      button(/^Send$/).click();
      let card = "";
      for (let i = 0; i < 150; i += 1) {
        await wait(200);
        const shown = [...document.querySelectorAll(".ns-consent")].find((c) => !c.dataset.seen);
        if (shown) {
          shown.dataset.seen = "yes";
          card += shown.innerText + "\\n";
          const yes = [...shown.querySelectorAll("button")].find((b) => /allow|ask|yes|continue|contact/i.test(b.textContent) && !/don|not|never/i.test(b.textContent));
          yes?.scrollIntoView({ block: "center" });
          yes?.click();
        }
        if (document.querySelector("[data-ns-slot=chat]").innerText.includes("DESK:")) { break; }
      }
      return { card, chat: document.querySelector("[data-ns-slot=chat]").innerText, page: [...document.querySelectorAll("#pipe, .said")].map((part) => part.innerText).join("") };`);
  };
  const seen = await visit(SITE, "Where does the contamination enter, and what do the neighbours say happened there?");
  if (process.argv[2]) {
    await writeFile(process.argv[2], Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"));
  }
  const onBuilding = asked.splice(0);
  /** One more conversation on a page: what was seen there, and who was asked. */
  const play = async (name, url, question) => {
    scene = name;
    return url ? { ...await visit(url, question), asked: asked.splice(0) } : null;
  };
  const front = await play("front", FRONT, "Ask Saraswati School what happened outside its gate.");
  const fromFront = front?.asked;
  const works = [
    DESK && await play("department", SITE, "Why did the water department close the pipe before us?"),
    DESK && FRONT && await play("front and department", FRONT, "Which pipes has the water department closed on day 4?"),
    await play("desk", DESK, "What if we close the pipe before Palm Grove? And ask the school what happened near it."),
  ];
  asked.push(...onBuilding);
  socket.close();
  if (separate) {
    assert(seen.card.includes("Saraswati School"), `No consent card for the school: ${JSON.stringify(seen).slice(0, 600)}`);
    assert(seen.card.includes("did anything happen near you"), "The card does not show what is asked");
  }
  assert(asked.some((a) => a.who === "Saraswati School" && a.results > 0), "The school's own agent never answered");
  assert(!asked.find((a) => a.who === "Saraswati School").tools.includes("website_report_my_tap"), "The school shares more than its facts");
  assert(asked.some((a) => a.who === "Palm Grove" && a.results > 0), "Palm Grove, beside the other possible pipe, never answered");
  const plain = seen.chat.replaceAll("\\", "");
  assert(/Saraswati School":\s*\["Day 1: Road dug up outside Gate 2/.test(plain), `The school's news did not arrive beside its name: ${seen.chat.slice(-900)}`);
  assert(/Palm Grove":\s*"nothing happened near us/.test(plain), `Palm Grove's answer did not arrive beside its name: ${seen.chat.slice(-900)}`);
  assert(/pointsTo":"the pipe from Saraswati School, 9\d%, up from 5\d%/.test(plain), `The news did not count in the numbers: ${seen.chat.slice(-900)}`);
  assert(/9\d%/.test(seen.page) && /Road dug up outside Gate 2/.test(seen.page), `The page did not change: ${seen.page.slice(0, 700)}`);
  assert(/in the pipe just before Gulmohar Residency/.test(seen.chat), `The numbers did not arrive: ${seen.chat.slice(-600)}`);
  console.log(`PASS: Gulmohar's agent asked ${separate ? "the visitor, then " : ""}the agents beside both possible pipes, and brought back the road works outside the school's Gate 2.`);
  console.log(`Order: ${asked.map((a) => a.who).join(" > ")}`);
  if (front) {
    const said = front.chat.replaceAll("\\", "");
    assert(front.card.includes("Saraswati School"), `The front page showed no consent card: ${JSON.stringify(front).slice(0, 900)}`);
    assert(fromFront.some((a) => a.who === "Saraswati School" && a.results > 0), `The school's agent never answered the front page: ${JSON.stringify(fromFront)}`);
    assert(/possiblePipes":\["from Saraswati School, 9\d%"\]/.test(said), `The front page's case has no result: ${said.slice(0, 1500)}`);
    assert(/buildingPages":\{"Shanti Kunj":"http/.test(said), "The front page's agent has no links to the buildings");
    assert(/CALLER: .*SCHOOL: .*Road dug up outside Gate 2/s.test(said), `The school's answer did not reach the front page: ${said.slice(-900)}`);
    console.log(`PASS: the front page's agent asked the visitor, then the school's agent. Order: ${fromFront.map((a) => a.who).join(" > ")}`);
  }
  const expected = [
    ["a building's agent asked the water department's", "Motipura Water Works", [/DEPARTMENT: .*Closed: Saraswati School to Gulmohar Residency/s, /Water comes round by Green Park/, /"day":3/]],
    ["the front page's agent asked the water department's", "Motipura Water Works", [/DEPARTMENT: .*2 leaking pipes closed/s, /Closed: Lakeview Towers to Sai Krupa Society/, /"day":4/]],
    ["the water department's agent planned a closure and asked the school's", "Saraswati School", [/All 36 homes behind it still get water/, /SCHOOL: .*Road dug up outside Gate 2/s]],
  ];
  works.forEach((there, k) => {
    if (there) {
      const [what, name, words] = expected[k];
      const said = there.chat.replaceAll("\\", "");
      assert(!separate || there.card.includes(name), `${what}: no consent card for ${name}: ${JSON.stringify(there).slice(0, 900)}`);
      words.forEach((w) => assert(w.test(said), `${what}: ${w} is missing in ${said.slice(0, 1800)}`));
      const guest = there.asked.find((a) => a.who === (k < 2 ? "department" : "Saraswati School"));
      assert.deepEqual(guest.tools.filter((t) => /record|send|report/.test(t)), [], `${what}: it hands over more than its facts`);
      console.log(`PASS: ${what}. Order: ${there.asked.map((a) => a.who).join(" > ")}`);
    }
  });
} catch (error) {
  failed = error;
} finally {
  clearTimeout(limit);
  chrome.kill();
  model.close();
  model.closeAllConnections?.();
  await wait(800);
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
}
if (failed) {
  console.error(`FAIL: ${failed.message}`);
  process.exitCode = 1;
}
