// What the page of the five-day case shows, its tables and the recorded run, written out as HTML when the page is
// built. The numbers come from the same code the buildings' and the water department's pages run, so they can never
// disagree with them.
import { readFile } from "node:fs/promises";
import city from "../src/city/city.json" with { type: "json" };
import { checkedSite } from "../src/core/neighbours.js";
import { HOMES_FOR_ALARM, MAPS_TRIED, METRES_PER_MINUTE, NEAR, NO_CHLORINE_IF_CLEAN, NO_CHLORINE_IF_DIRTY, SAYS_DIRTY_IF_CLEAN, SAYS_DIRTY_IF_DIRTY, STRONG, likelyFeeders } from "../src/core/pipe.js";
import { askingOf } from "../src/core/ask.js";
import { chanceOfPipe, circle, minutes, onDay } from "../src/core/story.js";
import { ME, dayStory, nameOf, sites, told, waterOn, worksOn } from "../src/site/motipura.js";
import { adviceCounts, cardOf } from "../src/site/card.js";
import { listed, percent, whole } from "../src/site/city/play.js";
import { closingPlan, deskDay, openDesk, pipeLine } from "../src/site/desk.js";
import { shuffledPanes } from "../src/site/panes.js";
import { linesOf, modelName, plainLines } from "../src/site/record.js";
import { coatOf } from "../src/site/town/paint.js";
import { facade } from "../src/site/town/plan.js";
import { WORDS } from "../src/site/words.js";
import { waterFile } from "../src/town/publish.mjs";
import { BUILDINGS, TOWN } from "../src/town/town.mjs";
import { LOG, WORKS } from "../src/town/works.mjs";

const words = WORDS.en;
/** Escaped for HTML, and a number keeps its unit on the same line. */
const safe = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]).replace(/(\d) (GB|m|s)\b/g, "$1&nbsp;$2");
const count = (n) => ["no buildings", "one building", "two buildings", "three buildings", "four buildings", "five buildings"][n] ?? `${n} buildings`;

const short = (s) => (s.kind === "school" ? "School" : s.name.replace(/ (Residency|Towers|Society|Apartments)$/, ""));
const inShort = (id) => safe(short(sites.find((s) => s.id === id)));

const alone = dayStory(TOWN.today, sites);
const asked = dayStory(TOWN.today, told);
const entry = asked.place.before;
const [likely, other] = alone.place.roads;
const chances = (from) => [alone, asked].map(({ trace }) => chanceOfPipe(trace, from, entry));
const homes = Object.values(asked.facts);
const strong = sites.filter((s) => asked.buildings[s.id].message === "strong");
const usual = circle(sites, TOWN.today);
const table = (head, body, kind = "facts") => `<table class="${kind}">${head.length ? `<thead><tr>${head.map((h) => (h ? `<th scope="col">${h}</th>` : "<td></td>")).join("")}</tr></thead>` : ""}<tbody>${body.map(([name, ...cells]) => `<tr><th scope="row">${name}</th>${cells.join("")}</tr>`).join("")}</tbody></table>`;
const plain = (text) => `<td>${safe(text)}</td>`;
const reading = (text) => `<td class="reading">${safe(text)}</td>`;
const bar = (chance) => `<td class="reading" style="--n: ${(chance * 100).toFixed(1)}">${chance > 0 && chance < 0.01 ? "under 1" : percent(chance)}%</td>`;

/** The building's card as the page first shows it. */
const card = cardOf(ME, TOWN.today);
const levels = adviceCounts(TOWN.today);
const options = [...sites].sort((a, b) => a.name.localeCompare(b.name)).map((s) => `<option value="${s.id}"${s.id === ME ? " selected" : ""}>${safe(s.name)}</option>`).join("");
const days = [1, 2, 3, 4, 5].map((d) => `<button type="button" data-pick-day="${d}" aria-pressed="${d === TOWN.today}">Day ${d}</button>`).join("");

// ---- the small tables beside the scenes --------------------------------------------------

/** What the others' websites answered when Gulmohar Residency's asked them, or what their secretaries pressed. */
const asking = askingOf(sites, ME, TOWN.today);
const SAYS = { clean: "clear", dirty: "dirty" };
const answers = table([], [
  [asking.records.map((r) => inShort(r.id)).join(", "), plain([...new Set(asking.records.map((r) => SAYS[r.says]))].join(" or "))],
  ...asking.asked.map((q) => [safe(nameOf(q.id)), plain(q.says ? `its secretary pressed “${SAYS[q.says]}” at ${q.looked}` : `closed until ${q.opens}, so nobody can look`)]),
]);
const inWords = (n) => ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven"][n] ?? String(n);

/** What a building's page works out without a map of the pipes, before and after the school's assistant told. */
const sums = [likely.from, other.from].map(chances);
/** The same from the water department, which has the map. These numbers decide about the valves. */
const { maybe } = worksOn(TOWN.today);
const roads = table(["Pipe", "From the taps", "After the school told"], [
  ...maybe.map((p) => [`${inShort(p.from)} to ${inShort(p.to)}`, bar(p.sure), bar(p.now)]),
  ["Anywhere else", ...["sure", "now"].map((key) => bar(1 - maybe.reduce((sum, p) => sum + p[key], 0)))],
], "compare");

const cleanInside = usual.inside.filter((id) => asked.buildings[id].message === "none").length;
const missing = strong.filter((s) => !usual.inside.includes(s.id));
const warned = table(["", "250&nbsp;m radius", "Same&nbsp;Pipe"], [
  ["Contaminated buildings that are warned", reading(`${strong.length - missing.length} of ${strong.length}`), reading(`${strong.length} of ${strong.length}`)],
  ["Buildings with only clean answers that are warned", reading(cleanInside), reading(strong.filter((s) => !asked.facts[s.id].dirty && !asked.trace.chance[s.id]).length)],
]);

// What the water department did, from the same calculation as its own website.
const files = BUILDINGS.map((b) => checkedSite(waterFile(b, (id) => `https://${id}.example/`), `https://${b.id}.example/`));
const desk = openDesk(city, { tank: WORKS.tank, log: LOG });
/** The department's five days, as its own desk sums each one up. */
export const deskDays = TOWN.days.map(({ day }) => deskDay(desk, files, day));
const [found, second] = [3, 4].map((day) => deskDays.find((d) => d.day === day));
const job = (today, kind) => today.jobs.find((j) => j.kind === kind);
const [closedPipe, round] = [job(found, "closed"), job(found, "round")];
const fact = (name) => round.rows.find(([key]) => key === name)[1];
const main = desk.net.pipes.find((p) => desk.net.isTank.has(p.a)).id;
const [tankShut, pieceShut] = [main, closedPipe.pipe].map((id) => closingPlan(desk, id).without);
const { approved, turned, buildings: served } = worksOn(TOWN.today);
const behindIt = sites.filter((s) => served[s.id]?.water?.at);
const waiting = behindIt.reduce((sum, s) => sum + s.homes, 0);
const newWater = behindIt.map((s) => waterOn(s.id, TOWN.today).at).sort();
const closedFacts = `<dl>${[
  ["Click at the water department", approved], ["New water arrives", `${newWater[0]} to ${newWater.at(-1)}`], ["Weakest tap then", fact("Weakest tap")],
  ["Homes without water then", String(pieceShut)], ["With the whole tank closed", String(tankShut)],
].map(([name, value]) => `<div><dt>${name}</dt><dd>${safe(value)}</dd></div>`).join("")}</dl>`;

const said = ({ dirty, clean } = {}) => (dirty + clean ? `${dirty} of ${dirty + clean}` : "no answer");
const behind = second.answers.filter((a) => asked.buildings[a.id].message === "strong");
const change = table(["Homes that say dirty", "Day&nbsp;3", "Day&nbsp;4"], behind.map((a) => [safe(a.name), reading(said(a.was)), reading(said(a))]));
const stillDirty = behind.filter((a) => a.dirty > a.clean);
const sharing = second.answers.find((a) => job(second, "drink").look.includes(a.id) && !stillDirty.includes(a)).name;

const mended = second.jobs.filter((j) => j.kind === "mended");
const pipeBar = (test) => {
  const line = pipeLine(test);
  return `<div class="pipe-bar" role="img" aria-label="${safe(`${line.start} to ${line.end}. ${test.tests.map((t, i) => `Test ${i + 1} at ${whole(t.at)} m: ${line.tests[i].look}`).join(". ")}. ${line.text}`)}"><span class="rest" style="--from: ${line.from}; --long: ${line.long}"></span>${line.tests.map((t, i) => `<i class="${t.look}" style="--at: ${t.at}">${i + 1}</i>`).join("")}<b class="here" style="--at: ${line.here}">${safe(line.text)}</b><small class="start">${safe(line.start)}</small><small class="end">${safe(line.end)}</small></div>`;
};
const [firstDug] = mended.map((j) => j.test);

/** The building whose case the department called solved too early. */
const [last] = stillDirty;
const closing = table(["", "Department", "Homes report", "Case"], [3, 4, 5].map((day) => {
  const { facts, buildings } = dayStory(day, sites);
  const claim = sites.find((s) => s.id === last.id).days.find((d) => d.day === day).repairClaim;
  return [`Day&nbsp;${day}`, plain(claim || "No word yet"), plain(words.homesSaid(facts[last.id].dirty, facts[last.id].clean)), plain({ open: "Open", reopened: "Stays open", closed: "Closed" }[buildings[last.id].case])];
}));

// ---- how the possible pipes narrow down --------------------------------------------------

/** One small plan of the town. `lines` is [{from, to, chance, mark}], `under` the words below each building. */
function plan(label, lines, under, kind) {
  const at = Object.fromEntries(sites.map((s) => [s.id, s]));
  const drawn = [...lines].sort((a, b) => a.chance - b.chance).map(({ from, to, chance, mark }) => {
    const [a, b] = [at[from], at[to]];
    const words = mark ? `<text class="share" x="${(a.x + b.x) / 2 + mark[0]}" y="${(a.y + b.y) / 2 + mark[1]}">${percent(chance)}%</text>` : "";
    return `<g><title>${safe(`${a.name} to ${b.name}: ${percent(chance)}%`)}</title><line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" style="--share: ${chance.toFixed(3)}"/>${words}</g>`;
  });
  const dots = sites.map((s) => {
    const [text = "", look = "", above = false] = under[s.id] ?? [];
    return `<g class="${look}"><rect x="${s.x - 9}" y="${s.y - 9}" width="18" height="18"/><text x="${s.x}" y="${s.y - 18}">${safe(short(s))}</text><text class="under" x="${s.x}" y="${s.y + (above ? -39 : 29)}">${safe(text)}</text></g>`;
  });
  return `<svg class="plan ${kind}" viewBox="66 226 640 350" role="img" aria-label="${safe(label)}">${drawn.join("")}${dots.join("")}</svg>`;
}

const today = sites.map((s) => onDay(s, TOWN.today));
const possible = likelyFeeders(today).flatMap(({ index, choices }) => choices.filter((c) => c.from >= 0 && c.chance >= 0.01).map((c) => ({ from: today[c.from].id, to: today[index].id, chance: c.chance })));
const entries = ({ trace }) => trace.entries.filter((e) => e.kind === "pipe" && e.after !== "main" && e.chance >= 0.02)
  .map((e) => ({ from: e.after, to: e.before, chance: e.chance, mark: e.chance < 0.04 ? null : e.after === likely.from ? [14, -20] : [30, 26] }));
const counts = Object.fromEntries(sites.map((s) => [s.id, [`${asked.facts[s.id].dirty}/${asked.facts[s.id].dirty + asked.facts[s.id].clean}`, asked.facts[s.id].dirty > 1 ? "dirty" : asked.facts[s.id].clean ? "clean" : ""]]));
const heard = { [likely.from]: ["drain broke", "said", true] };
const maps = [
  [plan("Supply times and the pipes that could join the eight buildings", possible, Object.fromEntries(sites.map((s) => [s.id, [s.arrives]])), "might"),
    "Supply times", `Water reaches nearer buildings first. Each line is a pipe that could exist, thicker when it is more likely. From these, the page draws ${MAPS_TRIED} complete pipe maps.`],
  [plan("Homes' answers, and the two pipes where contamination can enter", entries(alone), counts, "enter"),
    "Homes' answers", `Dirty answers out of all answers. Each map is weighed by how well it explains them. Two pipes are left, at ${percent(sums[0][0])}% and ${percent(sums[1][0])}%.`],
  [plan("What the school's assistant told, and the one pipe that is left", entries(asked), heard, "enter"),
    "What the school's assistant tells", `A drain broke in the street two days ago, on Gulmohar's side. The first pipe goes to ${percent(sums[0][1])}%.`],
].map(([svg, title, text]) => `<figure>${svg}<figcaption><b>${title}</b> ${text}</figcaption></figure>`).join("");

const assumed = table([], [
  ["A home with dirty water reports it", reading(`${SAYS_DIRTY_IF_DIRTY * 100}%`)], ["A home with clean water reports dirt by mistake", reading(`${SAYS_DIRTY_IF_CLEAN * 100}%`)],
  ["Water fills a street pipe at", reading(`${METRES_PER_MINUTE} m a minute`)], ["A broken drain beside a pipe counts", reading(`${NEAR.drain} times`)],
  ["A road dug up beside a pipe counts", reading(`${NEAR.dug} times`)], ["“Nothing happened here” counts", reading(`${NEAR.nothing} times`)],
  ["A test strip that finds almost no chlorine counts", reading(`${(NO_CHLORINE_IF_DIRTY / NO_CHLORINE_IF_CLEAN).toFixed(0)} times`)], ["Homes reporting dirty water before anything is called an alarm", reading(HOMES_FOR_ALARM)], ["Chance of dirty water at which a building is told not to drink", reading(`${STRONG * 100}%`)],
]);

/** One card for each building, with one small window for each home, as on the model. */
const rows = (address) => [...sites].sort((a, b) => a.arrives.localeCompare(b.arrives)).map((s) => {
  const { dirty, clean } = asked.facts[s.id];
  const level = asked.buildings[s.id].message;
  const { across } = facade(s);
  const windows = shuffledPanes({ homes: s.homes, dirty, clean }, TOWN.today).map((state) => `<i class="${state}"></i>`).join("");
  return `<li class="${level}"><span class="front" aria-hidden="true"><span class="wall" style="--across: ${across}; --coat: ${coatOf(s.id)}">${windows}</span></span><h3><a href="${address(s.id)}?day=${TOWN.today}" data-building="${s.id}">${safe(s.name)}</a> <span lang="hi">${safe(s.nameHi)}</span></h3><p class="level">${words[level]}</p><p>${s.homes} homes: ${dirty + clean ? words.homesSaid(dirty, clean) : "no answers yet"}. Water arrives at <span class="reading">${s.arrives}</span>.</p></li>`;
}).join("\n");

// ---- the recorded run --------------------------------------------------------------------

/** The recorded lines (src/site/record.js) in words. */
const TELLS = {
  asked: () => "The resident's press sends this to the assistant:",
  passed: () => "The desk passes it on to the pipe tracer.",
  held: () => "The page's code answers that two pipes are possible, and lists who stands beside them. Whom to ask, the agent decides.",
  allowed: ({ building }) => `It chooses ${building}. The press already allowed that contact.`,
  requested: ({ building }) => `${building}'s agent is asked:`,
  looked: ({ building }) => `${building}'s own server reads the guard's book, and gives back only what matters for the pipe.`,
  handed: ({ building }) => `${building}'s code hands the same over beside the words, where no model can change it.`,
  replied: ({ building }) => `${building}'s agent answers:`,
  counted: ({ from, to }) => `The school's website confirms it, and the water department's looks again: the pipe goes from ${from}% to ${to}%, and its valves close.`,
};

export function runHtml(run) {
  const asks = [...new Set(run.steps.filter((s) => s.kind === "ask").map((s) => s.building))];
  // Three agents, or more if it asked more buildings, and the server that reads the book.
  const LANES = [[`${run.by}_desk`, nameOf(run.by), "desk"], ["pipe_tracer", nameOf(run.by), "pipe tracer"], ...asks.map((id) => [`${id}_desk`, nameOf(id), "desk"]), ...asks.slice(0, 1).map((id) => ["book", nameOf(id), "its server reads the book"])];
  const share = (seconds) => ((seconds / run.seconds) * 100).toFixed(2);
  const row = (agent) => LANES.findIndex(([id]) => id === agent);
  const laneOf = (building) => LANES.findIndex(([id]) => id === `${building}_desk`);
  const mark = (kind, from, to = from, title = "") => `<i class="${kind}" style="--from: ${share(from)}; --long: ${share(to - from)}" title="${safe(title)}"></i>`;
  const wire = (from, to, at, back = "") => `<i class="wire ${back}" style="--from: ${share(at)}; --row: ${Math.min(from, to)}; --rows: ${Math.abs(to - from)}"></i>`;
  const of = (kind) => run.steps.filter((s) => s.kind === kind);
  const seconds = (s) => `${s.toFixed(1)} s`;
  const reads = of("code").filter((s) => s.tool === "look_in_our_book");

  const lanes = LANES.map(([id, building, job], i) => {
    const marks = [
      ...of("ask").filter((s) => laneOf(s.building) === i).map((s) => mark("ask", s.from, s.to, `Working for ${nameOf(run.by)}, ${seconds(s.to - s.from)}`)),
      ...reads.filter(() => id === "book").map((s) => mark("model", s.from, s.to, `Reading the book, ${seconds(s.to - s.from)}`)),
      ...of("model").filter((s) => row(s.agent) === i).map((s) => mark("model", s.from, s.to, `Model call, ${seconds(s.to - s.from)}`)),
      ...of("code").filter((s) => row(s.agent) === i).map((s) => mark("code", s.from, s.from, `Page code: ${s.tool}`)),
      ...of("permission").filter((s) => row(s.agent) === i).map((s) => mark("permission", s.from, s.from, `Permission to contact ${nameOf(s.building)}`)),
      ...of("handover").filter((s) => row(s.agent) === i).map((s) => mark("handover", s.from, s.from, "Notes handed over privately")),
    ];
    return `<div class="lane"><p class="lane-name"><b>${building}</b> <span>${job}</span></p>${marks.join("")}</div>`;
  });
  const lastCode = of("code").findLast((s) => row(s.agent) === 1);
  const tracerDone = of("model").filter((s) => row(s.agent) === 1).at(-1).to;
  const wires = [
    ...of("pass").map((s) => wire(0, 1, s.from)), wire(0, 1, tracerDone, "back"),
    ...of("ask").flatMap((s) => [wire(1, laneOf(s.building), s.from), wire(1, laneOf(s.building), s.to, "back")]),
  ];
  const ticks = Array.from({ length: Math.floor(run.seconds / 10) + 1 }, (_, i) => `<div class="tick-line" style="--at: ${share(i * 10)}"><span>${i * 10}${i ? "" : " s"}</span></div>`);
  const numbers = { from: percent(maybe[0].sure), to: percent(maybe[0].now) };
  const log = linesOf(run).filter((line) => line.key !== "answered").map(({ at, key, building, text }) =>
    `<li><time>${at.toFixed(1)} s</time><p>${safe(TELLS[key]({ building: nameOf(building), ...numbers }))}${text ? ` <q>${safe(text)}</q>` : ""}</p></li>`);
  const said = (parts) => parts.map((p) => (p.bold ? `<strong>${safe(p.text)}</strong>` : safe(p.text))).join("");
  const answer = plainLines(run.answer).map(({ list, parts }) => (list ? `<ul><li>${said(parts)}</li></ul>` : `<p>${said(parts)}</p>`)).join("").replaceAll("</ul><ul>", "");
  if (!lastCode || !asks.length) {
    throw new Error("This run asked nobody, so it shows nothing. Record another one.");
  }
  return `<p class="tally"><span><b>${run.seconds.toFixed(0)}</b> seconds</span><span><b>${of("model").length + reads.length}</b> model calls</span><span><b>${2 + asks.length}</b> agents</span><span><b>${1 + asks.length}</b> websites</span><span><b>1</b> press by a person</span></p>
      <div class="trace-box"><div class="trace" role="img" aria-label="Who worked when, over ${run.seconds.toFixed(0)} seconds. The list below says the same in words.">${ticks.join("")}${lanes.join("")}${wires.join("")}</div>
      <p class="keys"><span><i class="model"></i>language model working</span><span><i class="code"></i>the page's own code</span><span><i class="ask"></i>another website's agent at work</span><span><i class="permission"></i>another website contacted</span><span><i class="handover"></i>handed over beside the words</span></p></div>
      <div class="run-text">
        <ol class="log">${log.join("")}</ol>
        <div><div class="answer-box"><h3>The answer, after ${run.seconds.toFixed(0)} seconds</h3>${answer}</div>
        <p class="fine">Every number in the answer comes from code. The model only words it. <a href="{{gulmohar}}?run#acted">See this talk on Gulmohar Residency's page</a>, or <a href="{{gulmohar}}">start one yourself</a>: press the brown glass there, and then let the assistants ask each other. No key is needed.</p></div>
      </div>`;
}

/** Everything the case page's template leaves open. */
export async function caseParts(address) {
  const run = JSON.parse(await readFile(new URL("../src/site/run.json", import.meta.url), "utf8"));
  return {
    options, days, nStrong: levels.strong, nCareful: levels.careful, nNone: levels.none,
    ...Object.fromEntries(Object.entries(card).map(([key, value]) => [`card${key[0].toUpperCase()}${key.slice(1)}`, safe(value)])),
    reported: asking.at, others: asking.records.length + asking.asked.length === 7 ? "seven" : String(asking.records.length + asking.asked.length), withRecord: inWords(asking.records.length), without: inWords(asking.asked.length), answers, roads, warned, closing, maps, assumed, rows: rows(address), run: runHtml(run),
    turned, after: inWords(minutes(turned) - minutes(asking.at)).toLowerCase(), waiting, closedFacts, wash: fact("Washes the pipes first"), change,
    cleanAgain: safe(listed(behind.filter((a) => !stillDirty.includes(a)).map((a) => a.name))), stillDirty: safe(listed(stillDirty.map((a) => a.name))), dryHomes: whole(second.homes.dry), sharing: safe(sharing),
    firstPipe: mended[0].pipe.replace(">", "&gt;"), dug: whole(firstDug.to - firstDug.from), long: whole(firstDug.metres), bars: mended.map((j) => pipeBar(j.test)).join(""), last: safe(last.name),
    wrong: count(cleanInside), missed: safe(missing.map((s) => s.name).join(" and ")), model: safe(modelName(run.model)), computer: safe(run.computer),
    date: new Date(`${run.recorded}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }),
    preview: `${address("front")}preview.jpg`, address: address("front"), gulmohar: address(ME), desk: address(WORKS.id),
  };
}
