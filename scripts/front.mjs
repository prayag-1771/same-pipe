// What the front page shows before any script runs: its choices, its numbers and the table of tests.
import { readFile } from "node:fs/promises";
import { CASES } from "../src/site/city/play.js";
import { BUILDINGS } from "../src/town/town.mjs";

const read = async (name) => JSON.parse(await readFile(new URL(`../src/city/${name}.json`, import.meta.url), "utf8"));
const safe = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const whole = (n) => Math.round(n).toLocaleString("en-IN");
const sum = (list, of) => list.reduce((n, x) => n + of(x), 0);
/** The city's areas as the search box names them. */
const AREAS = { shanti: "Tank Road", tekdi: "Tekdi hill", old: "Old Bazar", east: "East side", ghat: "Ghat Road" };

const bar = (share, bad = false) => `<td class="reading${bad ? " bad" : ""}" style="--n: ${(share * 100).toFixed(1)}">${Math.round(share * 100)}%</td>`;
/** What tests/sim_city.mjs measured, line by line. */
const testTable = ({ cases, lines }) => `<table class="compare many"><caption>How often every leak is found and repaired. ${whole(cases)} simulated cases in each line, half of the leaks drawn by risk and half anywhere.</caption>
  <thead><tr><td></td><th scope="col">Only asking the homes, 3 mornings</th><th scope="col">Closing the valve and asking again</th><th scope="col">A wrong pipe closed on the way</th><th scope="col">Mornings</th></tr></thead>
  <tbody>${lines.map((l) => `<tr><th scope="row">${safe(l.name)}</th>${bar(l.asking)}${bar(l.good)}${bar(l.wrong, true)}<td class="reading">${l.days.toFixed(1)}</td></tr>`).join("")}</tbody></table>`;

/** Everything the front page's template leaves open. */
export async function frontParts(address) {
  const [city, tests] = await Promise.all([read("city"), read("tests")]);
  const area = (id) => city.places.filter((p) => p.area === id).sort((a, b) => a.name.localeCompare(b.name));
  return {
    options: Object.entries(AREAS).map(([id, name]) => `<optgroup label="${name}">${area(id).map((p) => `<option value="${p.id}">${safe(p.name)}</option>`).join("")}</optgroup>`).join(""),
    cases: CASES.slice(1).map((c) => `<li><button type="button" data-case="${c.id}">${safe(c.name)}</button></li>`).join(""),
    homes: whole(sum(city.places, (p) => p.homes)), pipes: city.pipes.length, closable: city.pipes.length - sum(city.better, (p) => p.gaps), better: city.better.length,
    marks: "", tests: testTable(tests),
    sites: [...BUILDINGS].sort((a, b) => a.arrives.localeCompare(b.arrives)).map((b) => `<li><a href="${address(b.id)}" data-building="${b.id}">${safe(b.name)}</a></li>`).join(""),
    preview: `${address("front")}preview.jpg`, address: address("front"),
  };
}
