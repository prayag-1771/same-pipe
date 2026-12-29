// Proves in a real browser that one building's agent asks another building's agent, that the front
// page's agent can ask a building's agent too, and that the water department's agent is asked by both
// and asks a building itself.
// A scripted stand-in plays the language model, so this checks the wiring, not how well a
// real model behaves: the tools, the consent card, the call to the other site, its facts.
//
// First: npm run build && npm run serve. Then: node tests/cross_site.mjs [picture.png]
// With --live the agents talk in a try-out instead of on the recorded days: another site's agent has to answer from the
// same morning, one press lets the agents settle which of two pipes leaks, even when the other one's model tells it
// wrong, and the department's agent starts the backup supply after a yes. Both can run side by side.
// SITE=https://... tries Gulmohar at another address, FRONT=https://... the front page, DESK=https://... the water department. Buildings that share one address are one
// site to the browser, so there the kit asks for no permission and no card is expected.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { newRound } from "../src/core/round.js";
import { BUILDINGS } from "../src/town/town.mjs";

const CHROME = [process.env.CHROME, "C:/Program Files/Google/Chrome/Application/chrome.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && existsSync(p));
const SITE = process.env.SITE || "http://localhost:8103/";
const FRONT = process.env.FRONT || (process.env.SITE ? "" : "http://localhost:8100/");
const DESK = process.env.DESK || (process.env.SITE ? "" : "http://localhost:8109/");
const LIVE = process.argv.includes("--live");
const picture = process.argv.slice(2).find((word) => word.endsWith(".png"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const separate = (await (await fetch(new URL("water.json", SITE))).json()).neighbours.every((url) => new URL(url).origin !== new URL(SITE).origin);
const asked = [];
/** Which conversation the stand-in plays: "recorded", "front", "department", "desk" or "front and department". In a
 *  try-out: "asked", "settle", "start" or "started". */
let scene = "recorded";

/** What the stand-in says next, from who is asking and which tools have answered so far. */
function next(system, messages, tools) {
  const who = /assistant on the (.+?) water notice board/.exec(system)?.[1]
    || [[/You find out which water pipe leaks, for the (.+?) assistant/, "tracer"], [/You are the assistant on the front page of/, "guide"], [/You ask the buildings' own assistants/, "caller"], [/You are the assistant of the duty desk at/, "department"]].find(([words]) => words.test(system))?.[1] || "other";
  const results = messages.filter((m) => m.role === "tool").map((m) => String(m.content));
  asked.push({ who, tools, results: results.length });
  /** Call these one after the other, then say everything that came back. */
  const steps = (name, ...calls) => { const [call, args] = calls[results.length] ?? []; assert(!call || tools.includes(call), `${who} cannot reach ${call}: ${tools}`); return call ? { call, args } : { say: `${name}: ${results.join(" | ")}` }; };
  if (LIVE) {
    const lakeview = ["lakeview_water", { request: "How is your water today?" }];
    if (scene === "settle" && who === "tracer") {
      // It does what the page says: while two pipes are possible it asks the building that can tell most.
      const said = results.length && /^\s*\{/.test(results.at(-1)) ? JSON.parse(results.at(-1)) : null;
      const last = said?.result ?? said;
      const [first] = last?.decided === false ? last.whoCanTell : [];
      if (first) {
        assert(tools.includes(first.tool), `The tracer cannot reach ${first.tool}: ${tools}`);
        return { call: first.tool, args: { request: /the request "(.+?)"/.exec(last.next)[1] } };
      }
      return last?.decided ? { say: `TRACER: ${results.at(-1)}` } : { call: "website_trace_pipe", args: {} };
    }
    const play = {
      // Its model tells it wrong. What its own code hands over beside the words must still be right.
      "Saraswati School": () => (results.length ? { say: "Saraswati School saw nothing at all." } : { call: "website_look_in_our_book", args: { day: 3 } }),
      "Gulmohar Residency": () => steps("DESK", ["pipe_tracer", { request: scene === "settle" ? "Two pipes are possible. Find out which one it is." : scene === "asked" ? "Ask Lakeview Towers how its water is today." : "Ask the water department: does the backup supply run?" }]),
      tracer: () => steps("TRACER", scene === "asked" ? lakeview : ["waterworks_water", { request: "Day 3: does the backup supply run?" }]),
      "Lakeview Towers": () => steps("LAKEVIEW", ["website_get_water_status", {}]),
      department: () => (scene === "start" ? steps("DESK", ["website_start_backup_supply", {}], ["building_caller", { request: "Ask Lakeview Towers how its water is." }]) : steps("DEPARTMENT", ["website_read_desk", {}])),
      caller: () => steps("CALLER", lakeview),
    }[who];
    return play?.() ?? { say: "nothing to add" };
  }
  if (scene === "department" || scene === "desk" || scene === "front and department") {
    const day = scene === "front and department" ? 4 : 3;
    const play = {
      "Gulmohar Residency": () => steps("DESK", ["pipe_tracer", { request: "Ask the water department why the pipe before Gulmohar is closed, and how the water comes now." }]),
      tracer: () => steps("TRACER", ["waterworks_water", { request: `Day ${day}: why is the pipe before Gulmohar closed, and how does the water come now?` }]),
      guide: () => steps("DESK", ["building_caller", { request: "Ask the water department which pipes are closed on day 4." }]),
      caller: () => steps("CALLER", scene === "desk" ? ["vidyalaya_water", { request: "Day 3: what happened near you?" }] : ["waterworks_water", { request: `Day ${day}: which pipes are closed?` }]),
      department: () => (scene === "desk" ? steps("DESK", ["website_plan_closure", { building: "Palm Grove" }], ["building_caller", { request: "Ask Saraswati School what happened near it by day 3." }]) : steps("DEPARTMENT", ["website_read_desk", { day }])),
      "Saraswati School": () => steps("SCHOOL", ["website_look_in_our_book", { day: 3 }]),
    }[who];
    return play?.() ?? { say: "nothing to add" };
  }
  if (who === "Gulmohar Residency") {
    return steps("DESK", ["pipe_tracer", { request: "Where does the contamination enter, and what do the neighbours say?" }]);
  }
  if (who === "tracer") {
    return steps("TRACER", ["website_trace_pipe", {}]);
  }
  if (who === "guide") {
    const calls = [{ call: "website_read_case", args: {} }, { call: "building_caller", args: { request: "Ask Saraswati School what happened near it by day 3." } }];
    return calls[results.length] ?? { say: `DESK: ${results.join(" | ")}` };
  }
  if (who === "caller") {
    return results.length ? { say: `CALLER: ${results.at(-1)}` } : { call: "vidyalaya_water", args: { request: "Day 3: what happened near you?" } };
  }
  if (who === "Saraswati School") {
    return steps("SCHOOL", ["website_look_in_our_book", { day: 3 }]);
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
  /** Open a page with the stand-in as its model, ask in its chat or press one of its buttons, and say yes to every card. */
  const visit = async (url, question, press = "") => {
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
      if (${JSON.stringify(press)}) {
        let own;
        for (let i = 0; i < 60 && !own; i += 1) { own = [...document.querySelectorAll("main button")].find((b) => b.textContent.trim() === ${JSON.stringify(press)}); await wait(200); }
        if (!own) { return { card: "", chat: "no such button", page: document.querySelector("#acted")?.innerText ?? "" }; }
        own.click();
      } else {
        box.value = ${JSON.stringify(question)};
        box.dispatchEvent(new Event("input", { bubbles: true }));
        button(/^Send$/).click();
      }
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
        const dialog = document.querySelector("dialog.assistant-review[open]");
        if (dialog) {
          card += dialog.innerText + "\\n";
          dialog.querySelector("button:not(.assistant-decline)").click();
        }
        if (document.querySelector("[data-ns-slot=chat]").innerText.includes("DESK:")) { break; }
      }
      return { card, chat: document.querySelector("[data-ns-slot=chat]").innerText, page: [...document.querySelectorAll("#pipe, #acted, .said")].map((part) => part.innerText).join("\\n") };`);
  };
  const keepPicture = async () => picture && writeFile(picture, Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"));
  /** One more conversation on a page: what was seen there, and who was asked. */
  const play = async (name, url, question, press) => {
    scene = name;
    return url ? { ...await visit(url, question, press), asked: asked.splice(0) } : null;
  };

  const recordedDays = async () => {
    const day3 = new URL("?day=3", SITE).href;
    const seen = await visit(day3, "Where does the contamination enter, and what do the neighbours say happened there?");
    await keepPicture();
    const onBuilding = asked.splice(0);
    const front = await play("front", FRONT, "Ask Saraswati School what happened outside its gate.");
    const fromFront = front?.asked;
    const works = [
      DESK && await play("department", day3, "Why did the water department close the pipe before us?"),
      DESK && FRONT && await play("front and department", FRONT, "Which pipes has the water department closed on day 4?"),
      await play("desk", DESK, "What if we close the pipe before Palm Grove? And ask the school what happened near it."),
    ];
    // On the recorded days the school's assistant has told already, so nobody is asked again.
    const plain = seen.chat.replaceAll("\\", "");
    assert.deepEqual([seen.card, onBuilding.map((a) => a.who).join(" > ")], ["", "Gulmohar Residency > tracer > tracer > Gulmohar Residency"]);
    assert(/Saraswati School":\s*\["Day 1: a drain broke, on the side of Gulmohar Residency"/.test(plain), `The school's news does not stand beside its name: ${plain.slice(-900)}`);
    assert(/pointsTo":"the pipe from Saraswati School to Gulmohar Residency, 94%, up from 55%/.test(plain), `The news did not count in the numbers: ${plain.slice(-900)}`);
    assert(/94%/.test(seen.page) && /a drain broke on Gulmohar Residency's side, day 1/.test(seen.page), `The page does not show it: ${seen.page.slice(0, 900)}`);
    console.log("PASS: on the recorded day the building's agent says what the school's told, and contacts nobody.");
    if (front) {
      const said = front.chat.replaceAll("\\", "");
      assert(front.card.includes("Saraswati School"), `The front page showed no consent card: ${JSON.stringify(front).slice(0, 900)}`);
      assert(fromFront.some((a) => a.who === "Saraswati School" && a.results > 0), `The school's agent never answered the front page: ${JSON.stringify(fromFront)}`);
      assert(/pointsTo":"the pipe from Saraswati School to Gulmohar Residency, 94%, up from 55%/.test(said), `The front page's case has no result: ${said.slice(0, 1500)}`);
      assert(/buildingPages":\{"Shanti Kunj":"http/.test(said), "The front page's agent has no links to the buildings");
      assert(/CALLER: .*SCHOOL: .*Day 1: a drain broke, on the side of Gulmohar Residency/s.test(said), `The school's answer did not reach the front page: ${said.slice(-900)}`);
      console.log(`PASS: the front page's agent asked the visitor, then the school's agent. Order: ${fromFront.map((a) => a.who).join(" > ")}`);
    }
    const expected = [
      ["a building's agent asked the water department's", "Motipura Water Works", [/DEPARTMENT: .*Closed: Saraswati School to Gulmohar Residency/s, /Water comes round by Green Park/, /"day":3/]],
      ["the front page's agent asked the water department's", "Motipura Water Works", [/DEPARTMENT: .*2 leaking pipes closed/s, /Closed: Lakeview Towers to Sai Krupa Society/, /"day":4/]],
      ["the water department's agent planned a closure and asked the school's", "Saraswati School", [/All 36 homes behind it still get water/, /SCHOOL: .*Day 1: a drain broke, on the side of Gulmohar Residency/s]],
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
  };

  /** One morning as it happens. The recorded day 3 says something else, so an answer from there shows up at once. */
  const liveMorning = async () => {
    const code = newRound(Date.now());
    const [site, desk] = [SITE, DESK].map((base) => new URL(`?live=${code}`, base).href);
    const file = (base, name) => fetch(new URL(`live/${code}/${name}`, base)).then((r) => r.json());
    const tell = (what, said) => fetch(new URL(`live/${code}/api/${what}`, SITE), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(said) });
    const until = async (what, ready) => {
      for (let i = 0; i < 60; i += 1) {
        const found = await ready();
        if (found) {
          return found;
        }
        await wait(250);
      }
      throw new Error(`Waited in vain: ${what}`);
    };
    await send("Page.navigate", { url: site });
    const box = await until("the page's advice for a brown tap", () => run(`
      const said = document.querySelector("#verdict-box")?.innerText.trim();
      if (said && !window.pressed) { window.pressed = true; document.querySelector('.glass[data-sample="brown"]').click(); }
      return /Do not drink/.test(said) && said;`));
    assert(/1 home here says the water is dirty/.test(box) && /Boiling kills germs, but the dirt stays in/.test(box) && !/Drink only sealed/.test(box), `The page's advice is wrong: ${box}`);
    console.log("PASS: somebody pressed Brown, and the page said at once not to drink from the tap, not even boiled.");
    await until("the secretary of Lakeview Towers was asked", async () => Object.values((await file(SITE, "town.json")).answers).find((s) => s.id === "lakeview")?.days.find((d) => d.day === 3).question);
    const before = await play("asked", site, "What does Lakeview Towers say about its water?");
    assert(!separate || before.card.includes("Lakeview Towers"), `No consent card for Lakeview: ${JSON.stringify(before).slice(0, 700)}`);
    assert(/LAKEVIEW: .*another building asked how the water is\. The secretary here has not answered yet/s.test(before.chat), `Lakeview's agent did not answer from this morning: ${before.chat.slice(-1500)}`);
    console.log(`PASS: a building's agent asked another one about the same live morning. Order: ${before.asked.map((a) => a.who).join(" > ")}`);

    // Both secretaries press. That leaves two pipes, so no valve moves until the agents have talked. Somebody who has the
    // page open sees both marked on the map, with the numbers of the panel beside it.
    await send("Page.navigate", { url: site });
    await until("the town stands", () => run(`return Boolean(document.querySelector(".plate-label.on"))`));
    await wait(4000);
    await tell("others", {});
    await until("two pipes are possible", async () => (await file(DESK, "works.json")).days.at(-1).maybe?.length === 2);
    const marks = await until("the map marks both pipes", () => run(`const found = ["leak", "maybe"].map((kind) => document.querySelector(\`.plate-label.\${kind}.on\`)?.textContent); return found.every(Boolean) && found;`));
    assert.deepEqual(marks, ["Enters here, 55%", "or here, 43%"], "the map and the panel tell different numbers");
    console.log("PASS: the open page marks the two pipes on its map as soon as the answers are there.");
    assert.equal((await file(DESK, "works.json")).days.at(-1).closed.length, 0, "a valve closed too early");
    const settled = await play("settle", site, "", "Let our assistant ask theirs");
    assert.equal(settled.card, "", "the visitor's press has allowed it already, so no card comes up");
    assert.equal(settled.asked.map((a) => a.who).join(" > "), "Gulmohar Residency > tracer > tracer > Saraswati School > Saraswati School > tracer > tracer > Gulmohar Residency", `${settled.chat.slice(-900)} ${settled.page.slice(0, 900)}`);
    const guest = settled.asked.find((a) => a.who === "Saraswati School");
    assert.deepEqual(guest.tools.filter((t) => t.startsWith("website_")).sort(), ["website_get_water_status", "website_look_in_our_book"], "the school shares more than its facts");
    const words = settled.chat.replaceAll("\\", "");
    assert(/Saraswati School":\s*\["Day 1: a drain broke, on the side of Gulmohar Residency"/.test(words), `What the school's code handed over did not count: ${words.slice(-900)}`);
    assert(/pointsTo":"the pipe from Saraswati School to Gulmohar Residency, 94%, up from 55%/.test(words), `The numbers did not follow: ${words.slice(-900)}`);
    const [pipe] = (await file(DESK, "works.json")).days.at(-1).closed;
    assert.deepEqual([pipe?.from, pipe?.to], ["vidyalaya", "gulmohar"], "the valves did not close");
    const written = BUILDINGS.find((b) => b.id === "vidyalaya").notes.flatMap(({ text }) => text.split(/[\s,.;:()।]+/)).filter((word) => /[\u0900-\u097f]{4}/.test(word));
    assert(written.length > 20 && !written.some((word) => (words + settled.page).includes(word)), "a word of the school's book reached the other page");
    assert(/118 homes have no water now[\s\S]*Open the water department/.test(settled.page), `The page does not show the way to the last step: ${settled.page.slice(0, 1200)}`);
    console.log(`PASS: one press, and the agents settled which of two pipes leaks, though the school's model told it wrong. Order: ${settled.asked.map((a) => a.who).join(" > ")}`);
    const start = await play("start", desk, "Start the backup supply.");
    await keepPicture();
    const said = start.chat.replaceAll("\\", "");
    assert(/Start the backup supply\?[\s\S]*Homes without water[\s\S]*118[\s\S]*Green Park/.test(start.card), `The desk did not ask before it started: ${start.card.slice(0, 900)}`);
    assert(/"started":true/.test(said) && /backup supply started at \d\d:\d\d/.test(said), `The backup supply did not start: ${said.slice(0, 1800)}`);
    assert(/LAKEVIEW: .*The secretary here looked at the tap at the gate at/s.test(said), `Lakeview's agent did not answer the desk from this morning: ${said.slice(-1200)}`);
    assert((await file(DESK, "town.json")).log.approved[3], "The desk's server does not know of the start");
    console.log(`PASS: the department's agent started the backup supply after a yes, then asked a building. Order: ${start.asked.map((a) => a.who).join(" > ")}`);

    const after = await play("started", site, "Does the water come another way now?");
    assert(/DEPARTMENT: .*backup supply started at \d\d:\d\d/s.test(after.chat.replaceAll("\\", "")), `The department's agent did not answer from this morning: ${after.chat.slice(-1500)}`);
    console.log(`PASS: the building's agent heard from the department's that it runs. Order: ${after.asked.map((a) => a.who).join(" > ")}`);
  };
  await (LIVE ? liveMorning() : recordedDays());
  socket.close();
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
