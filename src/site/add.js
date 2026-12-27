// The form that adds a building. In the invented town the new page opens at once, with everything about
// the building in its link. For a real building the form hands over a whole website as one .zip file.
import { checkedBuilding, neighbourFile, placeFrom, shortName } from "../core/building.js";
import { checkedSite, readPublicFile } from "../core/neighbours.js";
import { newcomerPage, packed } from "../core/newcomer.js";
import { METRES_PER_MINUTE, likelyFeeders, metresApart } from "../core/pipe.js";
import { minutes } from "../core/story.js";
import { clockOf } from "../core/arrival.js";
import { zip } from "../core/zip.js";

const $ = (id) => document.getElementById(id);
const SET = JSON.parse($("settings").textContent);
/** A new building in the town asks the ones closest to it. */
const ASKS = 3;
const read = (address) => readPublicFile(address.replace(new RegExp(SET.relay.from), SET.relay.to));
const percent = (x) => Math.min(99, Math.round(x * 100));

class Form {
  constructor() {
    /** The invented town's buildings, and in the real world the neighbour whose address was typed. */
    this.town = [];
    this.neighbour = null;
    /** Where the visitor pressed on the plan, if they did. */
    this.spot = null;
    this.timeTyped = false;
    /** Fields are marked wrong only after somebody tried to go on. */
    this.tried = false;
  }

  get real() {
    return document.querySelector("[name=way]:checked").value === "real";
  }

  get around() {
    return this.real ? [this.neighbour].filter(Boolean) : this.town;
  }

  get beside() {
    return this.real ? this.neighbour : this.town.find((s) => s.id === $("near").value);
  }

  async start() {
    const asked = new URLSearchParams(location.search);
    const beside = asked.get("beside") ?? "";
    const known = SET.buildings.some((b) => b.id === beside);
    if (asked.has("real") || (beside && !known)) {
      document.querySelector("[name=way][value=real]").checked = true;
      $("beside").value = beside;
    }
    this.listen();
    this.draw();
    const files = await Promise.all(SET.buildings.map(({ address }) => read(`${address}water.json`).then((file) => checkedSite(file, `${address}water.json`)).catch(() => null)));
    this.town = files.filter(Boolean);
    $("near").replaceChildren(...this.town.map((s) => new Option(s.name, s.id, false, s.id === (known ? beside : "gulmohar"))));
    this.placed();
    if ($("beside").value) {
      await this.askNeighbour();
    }
  }

  listen() {
    $("form").addEventListener("submit", (event) => event.preventDefault());
    $("form").addEventListener("input", () => this.draw());
    document.querySelectorAll("[name=way]").forEach((way) => way.addEventListener("change", () => this.placed()));
    $("arrives").addEventListener("input", () => { this.timeTyped = Boolean($("arrives").value); });
    for (const id of ["near", "metres", "direction"]) {
      $(id).addEventListener("input", () => this.placed());
    }
    $("beside").addEventListener("change", () => this.askNeighbour());
    $("plan").addEventListener("click", (event) => this.pressPlan(event));
    for (const id of ["open", "ask-neighbour", "share"]) {
      $(id).addEventListener("click", (event) => this.check() || event.preventDefault());
    }
    $("download").addEventListener("click", () => this.check() && this.download());
  }

  /** A real neighbour's page, read once its address is typed. Its place on the map gives ours. */
  async askNeighbour() {
    const typed = $("beside").value.trim();
    const address = neighbourFile(typed);
    this.neighbour = null;
    $("beside-said").textContent = !typed ? "" : address ? "Asking it…" : "That is not a web address.";
    if (address) {
      const site = await readPublicFile(address).then((file) => checkedSite(file, address)).catch(() => null);
      if (typed !== $("beside").value.trim()) {
        return;
      }
      this.neighbour = site?.live ? site : null;
      $("beside-said").textContent = this.neighbour ? `${site.name} answered. Its water comes at ${site.arrives}.` : site ? "That page belongs to the invented town. Choose “Try it in Motipura” for it." : "No water page answered there. You can add the neighbour later, on your own page.";
    }
    this.placed();
  }

  /** Place the building by its distance and direction, and guess when the water gets there. */
  placed() {
    this.spot = null;
    const { beside } = this;
    if (beside && !this.timeTyped) {
      $("arrives").value = clockOf(minutes(beside.arrives) + Math.max(1, Number($("metres").value) / METRES_PER_MINUTE));
    }
    this.draw();
  }

  pressPlan(event) {
    const { beside } = this;
    if (!beside || !this.scale) {
      return;
    }
    const at = new DOMPoint(event.clientX, event.clientY).matrixTransform($("plan").getScreenCTM().inverse());
    const { x, y } = { x: Math.round(at.x / this.scale.by + this.scale.x), y: Math.round(at.y / this.scale.by + this.scale.y) };
    if (!this.real) {
      const [closest] = [...this.town].sort((a, b) => metresApart(a, { x, y }) - metresApart(b, { x, y }));
      $("near").value = closest.id;
    }
    const from = this.beside;
    const names = ["east", "southeast", "south", "southwest", "west", "northwest", "north", "northeast"];
    $("metres").value = Math.max(10, Math.round(metresApart(from, { x, y }) / 10) * 10);
    $("direction").value = names[(Math.round(Math.atan2(y - from.y, x - from.x) / (Math.PI / 4)) + 8) % 8];
    this.placed();
    this.spot = { x, y };
    this.draw();
  }

  /** Everything filled in, checked with the rules that the building's own server uses. */
  filled() {
    const { beside, real } = this;
    const place = this.spot ?? (beside ? placeFrom(beside, Number($("metres").value) || 0, $("direction").value) : { x: 0, y: 0 });
    const name = $("name").value;
    const taken = new Set(this.around.map((s) => s.id));
    let id = shortName(name);
    for (let n = 2; taken.has(id); n += 1) {
      id = `${shortName(name)}${n}`;
    }
    const near = real ? this.around : [...this.town].sort((a, b) => (b === beside) - (a === beside) || metresApart(a, place) - metresApart(b, place)).slice(0, ASKS);
    return checkedBuilding({
      id, name, nameHi: $("nameHi").value, kind: $("kind").value, homes: Number($("homes").value || NaN), arrives: $("arrives").value, ...place,
      neighbours: near.map((s) => s.address), ...(real && { town: $("town").value, key: this.homesKey(), zone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
    });
  }

  /** The key in the link for the homes. It is made once, so a second download has the same one. */
  homesKey() {
    this.key ??= [...crypto.getRandomValues(new Uint8Array(12))].map((n) => "abcdefghjkmnpqrstuvwxyz23456789"[n % 31]).join("");
    return this.key;
  }

  /** Say what is missing, and go to the first of it. */
  check() {
    this.tried = true;
    this.draw();
    const [first] = this.filled().problems;
    if (first) {
      ($(first.field) ?? $("near")).focus();
    }
    return !first;
  }

  draw() {
    const { real, beside } = this;
    document.body.dataset.way = real ? "real" : "try";
    document.body.classList.toggle("has-neighbour", Boolean(beside));
    $("done-try").hidden = real;
    $("done-real").hidden = !real;
    const { building, problems } = this.filled();
    for (const field of ["name", "homes", "arrives"]) {
      const problem = this.tried && problems.find((p) => p.field === field);
      $(field).setAttribute("aria-invalid", String(Boolean(problem)));
      $(`${field}-wrong`).textContent = problem ? problem.reason : "";
    }
    this.drawPlan(building);
    const ready = !problems.length;
    for (const id of ["open", "ask-neighbour", "share", "download"]) {
      $(id).setAttribute("aria-disabled", String(!ready));
    }
    const page = newcomerPage(SET.front, building);
    const ask = beside ? `${new URL("./", beside.address).href}?join=${packed(building)}` : "#";
    $("open").href = ready ? page : "#form";
    $("ask-neighbour").textContent = beside ? `Ask ${beside.name} to add it` : "Ask a neighbour to add it";
    $("ask-neighbour").href = ready ? ask : "#form";
    $("share").href = ready ? `https://wa.me/?text=${encodeURIComponent(`${building.name} now has a water page on our pipe: ${page}\n\nTo let ${beside?.name ?? "your building"} count its answers, open this and press “Add it to our pipe”: ${ask}`)}` : "#form";
  }

  /** The neighbours and the new building from above, with the pipes that its water most likely comes through. */
  drawPlan(building) {
    const { around } = this;
    if (!around.length || !Number.isFinite(building.x)) {
      $("feeds").textContent = this.real ? "You are the first building. Your page counts your homes' answers, and the neighbours can join later." : "Asking the eight buildings' websites…";
      $("plan").replaceChildren();
      this.scale = null;
      return;
    }
    const mine = { ...building, id: "new", name: building.name || "Your building", arrives: building.arrives || this.beside.arrives };
    const all = [...around, mine].map((s) => ({ id: s.id, x: s.x, y: s.y, minute: minutes(s.arrives), fedBy: s.fedBy }));
    const [xs, ys] = [all.map((s) => s.x), all.map((s) => s.y)];
    const [left, top] = [Math.min(...xs) - 90, Math.min(...ys) - 80];
    const by = Math.min(600 / (Math.max(...xs) + 90 - left), 420 / (Math.max(...ys) + 70 - top));
    this.scale = { by, x: left - (600 / by - (Math.max(...xs) + 90 - left)) / 2, y: top - (420 / by - (Math.max(...ys) + 70 - top)) / 2 };
    const at = (s) => [(s.x - this.scale.x) * by, (s.y - this.scale.y) * by];
    const draw = (tag, attributes, ...children) => {
      const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
      Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, value));
      node.append(...children);
      return node;
    };
    const feeders = likelyFeeders(all);
    const pipes = feeders.flatMap(({ index, choices }) => {
      const [best] = choices;
      if (best.from < 0) {
        return [];
      }
      const [[x1, y1], [x2, y2]] = [at(all[best.from]), at(all[index])];
      return [draw("line", { x1, y1, x2, y2, class: all[index].id === "new" ? "mine" : "" })];
    });
    const houses = [...around, mine].map((s) => {
      const [x, y] = at(s);
      return draw("g", { class: s.id === "new" ? "new" : "" }, draw("rect", { x: x - 11, y: y - 11, width: 22, height: 22, rx: 4 }), draw("text", { x, y: y - 19 }, s.name), draw("text", { x, y: y + 27, class: "time-at" }, s.arrives));
    });
    $("plan").replaceChildren(...pipes, ...houses);
    const [first, second] = feeders.find((f) => all[f.index].id === "new").choices;
    const from = (c) => (c.from < 0 ? "straight from the main" : `past ${around[c.from].name}`);
    const chance = (c) => `${from(c)}, ${percent(c.chance)}%`;
    $("feeds").textContent = `Your water probably comes ${chance(first)}${second?.chance > 0.2 ? `, or ${chance(second)}` : ""}.`;
  }

  /** The whole website in one file. Only building.json differs from one building to the next. */
  async download() {
    const note = $("download-note");
    const { building } = this.filled();
    $("download").disabled = true;
    note.textContent = "Putting your website together…";
    try {
      const { files } = await (await fetch(`${SET.front}add/parcel.json`)).json();
      const text = new TextEncoder();
      const inside = Object.entries(files).map(([name, file]) => ({ name: `${building.id}-water/${name}`, bytes: typeof file === "string" ? text.encode(file) : Uint8Array.from(atob(file.base64), (c) => c.charCodeAt(0)) }));
      inside.unshift({ name: `${building.id}-water/building.json`, bytes: text.encode(`${JSON.stringify(building, null, 2)}\n`) });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob(zip(inside), { type: "application/zip" }));
      link.download = `${building.id}-water.zip`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      note.textContent = `Saved as ${link.download}. README.txt in it says how to start.`;
    } catch (error) {
      console.error(error);
      note.textContent = "The website could not be put together. Check the connection and press again.";
    } finally {
      $("download").disabled = false;
    }
  }
}

new Form().start();
