// What the front page shows before any script runs: its choices, its numbers and the table of tests.
import { readFile } from "node:fs/promises";
import { ready } from "../src/core/backup.js";
import { CASES, pipesPlan } from "../src/site/city/play.js";
import { BUILDINGS } from "../src/town/town.mjs";
import { WORKS } from "../src/town/works.mjs";
import { deskDays } from "./case.mjs";

const read = async (name) => JSON.parse(await readFile(new URL(`../src/city/${name}.json`, import.meta.url), "utf8"));
const safe = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const whole = (n) => Math.round(n).toLocaleString("en-IN");
const sum = (list, of) => list.reduce((n, x) => n + of(x), 0);
/** The city's areas as the search box names them. */
const AREAS = { shanti: "Tank Road", tekdi: "Tekdi hill", old: "Old Bazar", east: "East side", ghat: "Ghat Road" };

/** A share in percent. One that is almost none or almost all keeps a decimal, so 239 of 240 does not read as "every time". */
const shown = (share) => { const n = share * 100, near = Math.round(n); return share > 0 && share < 1 && (near === 0 || near === 100) ? n.toFixed(1) : near; };
/** A share with its bar. `name` stands beside it on phones, where the table has no heading. */
const bar = (share, name, bad = false) => `<td class="reading${bad ? " bad" : ""}" data-name="${name}" style="--n: ${(share * 100).toFixed(1)}">${shown(share)}%</td>`;
/** What tests/sim_city.mjs measured, line by line. */
const testTable = ({ cases, lines }) => `<table class="compare many"><caption>How often every leak is found and repaired. ${whole(cases)} simulated cases in each line, half of the leaks drawn by risk and half anywhere.</caption>
  <thead><tr><td></td><th scope="col">Only asking the homes, 3 mornings</th><th scope="col">Closing the valve and asking again</th><th scope="col">A wrong pipe closed on the way</th><th scope="col">Mornings</th></tr></thead>
  <tbody>${lines.map((l) => `<tr><th scope="row">${safe(l.name)}</th>${bar(l.asking, "Only asking")}${bar(l.good, "Closing and asking")}${bar(l.wrong, "Wrong pipe closed", true)}<td class="reading" data-name="Mornings">${l.days.toFixed(1)}</td></tr>`).join("")}</tbody></table>`;

/** Every building of the city, for a box to find one in. */
const options = (city) => Object.entries(AREAS).map(([id, name]) => `<optgroup label="${name}">${city.places.filter((p) => p.area === id).sort((a, b) => a.name.localeCompare(b.name)).map((p) => `<option value="${p.id}">${safe(p.name)}</option>`).join("")}</optgroup>`).join("");

/** Everything the water department's template leaves open. */
export async function worksParts(address) {
  const city = await read("city");
  const { can, of, list } = pipesPlan(ready(city), city.better);
  return {
    options: options(city), name: safe(WORKS.name), count: ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"][BUILDINGS.length] ?? BUILDINGS.length, closable: can, pipes: of, better: list.length,
    front: address("front"), preview: `${address("front")}preview.jpg`, address: address(WORKS.id),
  };
}

/** Everything the front page's template leaves open. */
export async function frontParts(address) {
  const [city, tests] = await Promise.all([read("city"), read("tests")]);
  const { can, of, list } = pipesPlan(ready(city), city.better);
  return {
    options: options(city),
    cases: CASES.slice(1).map((c) => `<li><button type="button" data-case="${c.id}">${safe(c.name)}</button></li>`).join(""),
    homes: whole(sum(city.places, (p) => p.homes)), pipes: of, closable: can, better: list.length,
    marks: "", tests: testTable(tests),
    sites: [...BUILDINGS].sort((a, b) => a.arrives.localeCompare(b.arrives)).map((b) => `<li><a href="${address(b.id)}" data-building="${b.id}" data-live>${safe(b.name)}</a></li>`).join(""),
    first: address("gulmohar"),
    preview: `${address("front")}preview.jpg`, address: address("front"), desk: address(WORKS.id),
    deskDays: deskDays.map(({ day, headline }) => `<li><a href="${address(WORKS.id)}?day=${day}"><b>Day ${day}</b> ${safe(headline)}</a></li>`).join(""),
  };
}
