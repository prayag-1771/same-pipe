// The water department's duty desk in finished words, numbers and map lines: what the buildings' answers mean this
// morning, what the valves did, and what is left to do. The department's page shows it, its assistant reads it, and
// other websites' assistants get it when they ask.
// No page and no network in here: the buildings' files come in, and every number comes from src/core.
import { askingOf, recordOf, whoCanTell } from "../core/ask.js";
import { cutOff, pieceOf, pressures, ready, supply, waysFor, withLinks } from "../core/backup.js";
import { causesOf } from "../core/causes.js";
import { BUILDINGS_NEEDED, SIGNS_NEEDED, SURE } from "../core/isolate.js";
import { tellingWords } from "../core/logbook.js";
import { LEAST_PRESSURE } from "../core/pressure.js";
import { JUST_ENOUGH, narrowed, shareWater } from "../core/share.js";
import { onDay } from "../core/story.js";
import { areaOf, publicDays, waysIn, worksUpTo } from "../core/works.js";
import { flowIn } from "./city/flow.js";
import { CAUSE_TAGS, LINE, listed, lookOf, many, namesIn, one, percent, quietHomes, sum, verdict, wayLines, whole } from "./city/play.js";

export const NOTE = "Motipura and its water department are invented. Pipes, valves and crews are simulated.";
/** The rule for the valves, as the page and the assistant say it. */
export const RULE = `The valves of a pipe close by themselves when it is at least ${percent(SURE)}% sure and ${SIGNS_NEEDED} signs from ${BUILDINGS_NEEDED} buildings say so. A home that says dirty is one sign, and a dirty tap at the gate is one more.`;
/** Who starts the backup supply. */
export const START_RULE = "The backup supply starts with one click by somebody at the water department.";
const says = (n) => `${many(n, "home")} ${n === 1 ? "says" : "say"} dirty`;
const is = (list) => (list.length === 1 ? "is" : "are");

/**
 * The desk of one tank's streets. `city` is city.json. `log` is what the department itself noted: see told() in works.js.
 * `all` is the whole city for the map, `net` only the streets where the buildings have websites.
 */
export function openDesk(city, { tank, log = {} }) {
  const all = ready(city);
  return { city, all, net: areaOf(city, tank), log, ...namesIn(all) };
}

const strip = (desk, id, strong = 0.95, colour = LINE.found) => ({ key: `s ${id}`, look: "strip", colour, strong, wide: 3.1, nodes: [desk.all.all.get(id).a, desk.all.all.get(id).b] });
const arrows = (lines) => lines.map((nodes) => ({ key: `w ${nodes.join()}`, look: "arrows", colour: LINE.way, wide: 1.5, y: 0.2, nodes }));
const dots = (gives) => gives.map((g) => ({ key: `g ${g.from} ${g.to}`, look: "dots", colour: LINE.share, strong: 0.95, wide: 0.7, y: 0.22, walk: [g.from, g.to] }));
const wheels = (valves) => valves.map((v, k) => ({ key: `v${k}`, kind: "leak", text: "Valve closed", on: { valve: v.pipe, at: v.at } }));
const label = (key, kind, text, on) => ({ key, kind, text, on });
const AGO = ["today", "yesterday", "two days ago"];
/** How a building's website came to its answer, in a few words. */
const howKnown = ({ record, question, looked, reported, opens }) => (opens ? `closed until ${opens}, so nobody can look` : question ? (record ? `secretary asked at ${question.at}, pressed at ${looked ?? question.at}` : `secretary asked at ${question.at}, not pressed yet`) : reported ? `a home reported it at ${reported}` : record ? `its homes answered ${AGO[record.ago]}` : "no answer from the last two days");

/** A new pipe from city.better, by name. It is not in the network yet. */
const newPipe = ({ place }, { a, b, metres, with: valves = [] }) => `${place(a)} to ${place(b)}, ${whole(metres)} m${valves.length ? `, with a valve at ${listed(valves.map((v) => place(v.at)))}` : ""}`;
/** The backup pipes tried, as lines of a table: the chosen one first, and why each other one was refused. */
const waysTried = (desk, { best, tried }) => [
  ...(best ? [[best.open.map(desk.pipe).join(" and "), verdict(desk.all, best), true]] : []),
  ...tried.filter((w) => !w.ok && w.open.join() !== best?.open.join()).slice(0, 5).map((w) => [w.open.map(desk.pipe).join(" and "), verdict(desk.all, w), false]),
];
/** What the last test in a closed pipe showed and what comes next, in finished sentences for the assistant. `test` is a job's. */
export function testWords({ start, tests, next, from, to }) {
  const last = tests.at(-1);
  return {
    ...(last && { written: `The water ${whole(last.at)} m after ${start} is ${last.dirty ? "dirty, so the leak lies before that spot" : "clean, so the leak lies after that spot"}.` }),
    next: next === null ? `Dig between ${whole(from)} and ${whole(to)} m after ${start}. The leak lies there.` : `The next test is ${whole(next)} m after ${start}. ${whole(to - from)} m are left to search.`,
  };
}
/** A closed pipe as a line, in per cent of its length: the part that is left to search or was dug up, the tests in it,
 *  and a label over the spot that counts now. `test` is what a job with a test has. */
export function pipeLine({ metres, start, end, tests, from, to, next, done }) {
  const share = (at) => Number(((at / metres) * 100).toFixed(2));
  return {
    from: share(from), long: share(to - from), tests: tests.map((t) => ({ at: share(t.at), look: t.dirty ? "dirty" : "clean" })),
    here: Math.max(12, Math.min(88, share(next ?? (from + to) / 2))), text: next === null ? `${done ? "Dug up" : "Dig"}: ${whole(to - from)} m` : `Test at ${whole(next)} m`,
    start, end: `${end}, ${whole(metres)} m`,
  };
}
const testLines = (tests) => tests.map((t, k) => [`Test ${k + 1}, at ${whole(t.at)} m`, t.dirty ? "dirty, so before it" : "clean, so after it"]);

/**
 * One day at the desk. `sites` are the buildings' checked files, `taps` the street taps somebody from the department
 * looked at that day ({place: "dirty" | "clean"}), and `tests` the crew's results in each closed pipe ({pipe: [dirty?]}).
 * Returns {day, headline, level, turned, approved, start, jobs, answers, homes, shut, look, view, marks, bands, trucks}.
 * A job is one line on the desk: {id, kind, level, title, small, text, rows, tags, head, table, look, marks, bands,
 * trucks, test?, ask?}. `start` is there while the backup supply waits for the department's click: {homes, by, into}.
 * `view` is what the city shows for every job, and `marks` to `trucks` what it adds while no job is open.
 */
export function deskDay(desk, sites, day, { taps = {}, tests = {} } = {}) {
  const { all, net, place, pipe } = desk;
  const run = worksUpTo(net, sites, day, { ...desk.log, taps: { [day]: taps } });
  const { turned, approved, closed, maybe, buildings } = publicDays(net, sites, run, { ...desk.log, taps: { [day]: taps } }).at(-1);
  const state = run.desk.at(-1);
  const on = (kind, when = day) => run.steps.filter((s) => s.kind === kind && s.day === when);
  const homesOf = (ids) => sum(ids, (id) => net.at.get(id).homes);
  const { fed, dry } = supply(net, state.now);
  const said = (site, when) => { const { dirty, clean, pipeTap, chlorine } = onDay(site, when); return { dirty, clean, tap: (when === day && taps[site.id]) || pipeTap, chlorine }; };
  const answers = sites.filter((s) => net.at.has(s.id)).sort((a, b) => a.arrives.localeCompare(b.arrives)).map((s) => {
    const now = said(s, day);
    const { reported, question, looked } = s.days.find((d) => d.day === day) ?? {};
    const record = recordOf(s, day);
    return { id: s.id, name: s.name, homes: s.homes, page: s.page, ...now, record: record && { says: record.says, ago: record.ago }, reported, question, looked, was: day > 1 ? said(s, day - 1) : null, look: dry.includes(s.id) ? "dry" : lookOf(now).state };
  });
  const answered = (a) => a.dirty + a.clean > 0;
  const saysDirty = (a) => a.dirty > a.clean;
  const names = (list) => listed(list.map((a) => place(a.id ?? a)));
  const jobs = [];
  const add = (job) => jobs.push({ text: [], rows: [], tags: [], head: "", table: [], look: "round", marks: [], bands: [], trucks: [], ...job });

  // Whoever reported bad water first today, and how the other websites answered.
  const [first] = answers.filter((a) => a.reported).sort((a, b) => a.reported.localeCompare(b.reported));
  const asking = first && askingOf(sites, first.id, day);
  if (asking) {
    const [had, asked] = [asking.records.length, asking.asked.length];
    const shut = asking.asked.filter((q) => q.opens);
    shut.forEach((q) => { answers.find((a) => a.id === q.id).opens = q.opens; });
    add({
      id: "asked", kind: "asked", level: asking.open ? "care" : "none", title: `${first.name} reported bad water at ${first.reported}`,
      small: asking.open ? `${asking.open} of ${many(had + asked, "website")} still ${asking.open === 1 ? "waits" : "wait"} for a secretary` : `Its website asked the other ${had + asked}, and ${shut.length ? `${had + asked - shut.length} have answered` : "all have answered"}`,
      text: [[
        `${first.name}'s website asked all the others at once.`, had && `${many(had, "website")} had an answer from the last two days.`,
        asked && `${asked === 1 ? "One had none, so its secretary was" : `${asked} had none, so their secretaries were`} asked on the phone.`, asked > shut.length && !asking.open && `${asked === 1 ? "One press was" : "One press each was"} enough.`,
        shut.length && `Nobody is at ${names(shut)} before ${shut[0].opens}, so its tap is not known.`,
      ].filter(Boolean).join(" ")],
      head: "What each website says", table: answers.map((a) => [a.name, `${a.record ? a.record.says === "dirty" ? "Dirty" : "Clean" : "Nothing yet"}, ${howKnown(a)}`, a.record?.says ?? "none"]),
      marks: answers.filter((a) => a.reported || a.question).map((a) => label(`q ${a.id}`, a.record?.says === "dirty" ? "leak" : a.record ? "good" : "care", a.reported ? "Reported it" : a.record ? `Pressed: ${a.record.says}` : "Asked, waiting", { place: a.id })),
    });
  }

  // The pipes that the taps alone could not tell apart, and what the buildings' assistants then told from their own books.
  const tellers = answers.flatMap((a) => { const { told } = sites.find((s) => s.id === a.id).days.find((d) => d.day === day) ?? {}; return told ? [{ ...a, list: told.list }] : []; });
  const theirs = `${names(tellers)}'s ${tellers.length > 1 ? "assistants" : "assistant"}`;
  if (maybe) {
    const [best] = [...maybe].sort((a, b) => (b.now ?? b.sure) - (a.now ?? a.sure));
    const count = maybe.length === 2 ? "Two" : maybe.length;
    const can = whoCanTell(maybe, sites, day).map((s) => s.id).filter((id) => id !== first?.id);
    add({
      id: "between", kind: "between", level: tellers.length ? "none" : "care", title: tellers.length ? `${theirs} told what happened in the street` : `${count} pipes are possible, so no valve moves yet`,
      small: tellers.length ? `${percent(best.sure)}% sure before, ${percent(best.now)}% after` : `${listed(maybe.map((p) => `${percent(p.sure)}%`))}. A valve needs ${percent(SURE)}%`,
      text: tellers.length ? [`The taps alone left ${count === "Two" ? "two" : count} pipes, so no valve moved. Then ${first?.name ?? "one building"}'s assistant asked ${theirs}. The building's own server read the guard's book, and only this left it.`]
        : [`The taps alone cannot tell them apart. ${can.length ? `The books at ${names(can)} may tell what happened in the street, so ${first?.name ?? "the first building"}'s assistant can ask ${can.length > 1 ? "their assistants" : "its assistant"}.` : "One more answer from a tap can."}`],
      rows: tellers.map((t) => [t.name, t.list.length ? t.list.map((x) => tellingWords(x, place)).join(". ") : "No broken drain and no digging"]),
      head: `Chance that sewage gets in here${tellers.length ? ", before and after" : ""}`, table: maybe.map((p) => [pipe(`${p.from}>${p.to}`), p.now === undefined ? `${percent(p.sure)}%` : `${percent(p.sure)}%, now ${percent(p.now)}%`, p.now >= SURE]),
      look: `round:${[...new Set(maybe.flatMap((p) => [`${p.from}>${p.to}`, p.from, p.to]))].join(",")}`,
      marks: maybe.map((p) => label(`m ${p.from}`, p === best && p.now >= SURE ? "leak" : "care", `${percent(p.now ?? p.sure)}%`, { pipe: `${p.from}>${p.to}` })), bands: maybe.map((p) => strip(desk, `${p.from}>${p.to}`, p.now < 0.5 ? 0.45 : 0.9, p === best && p.now >= SURE ? LINE.found : LINE.maybe)),
    });
  }

  // What this morning's answers say about the step before.
  const earlier = run.steps.filter((s) => s.kind === "close" && s.day < day && state.found.includes(s.pipe));
  const behind = new Set(earlier.flatMap((s) => [...s.piece.places, ...s.groups.flatMap((g) => g.places)]));
  const mine = answers.filter((a) => behind.has(a.id));
  const again = mine.filter((a) => answered(a) && !saysDirty(a));
  const still = mine.filter(saysDirty);
  const change = { head: "Homes that say dirty, yesterday and today", table: mine.map((a) => [a.name, `${answered(a.was) ? `${a.was.dirty} of ${a.was.dirty + a.was.clean}` : "no answer"}, now ${answered(a) ? `${a.dirty} of ${a.dirty + a.clean}` : "none"}`, saysDirty(a)]) };
  const dirtyHomes = sum(answers, (a) => a.dirty);
  for (const s of on("reopen")) {
    add({ id: `reopen ${s.pipe}`, kind: "answers", level: "care", title: `Open again: ${pipe(s.pipe)}`, small: "It was the wrong pipe", text: ["Behind the closed valves nothing has changed, so the sewage gets in somewhere else."], look: `pipe:${s.pipe}`, marks: [label("again", "good", "Open again", { pipe: s.pipe })] });
  }
  if (state.repaired) {
    const replaced = on("repair", day - 1).flatMap((s) => s.jobs);
    add({
      id: "open", kind: "answers", level: "good", title: "All pipes are open again", small: replaced.length ? `${many(replaced.length, "leaking pipe")} replaced yesterday` : "The leaking pipes are replaced", ...change,
      text: [still.length ? `${names(still)} still ${still.length === 1 ? "says" : "say"} dirty.` : "All homes behind the replaced pipes that answered say clean."], bands: replaced.map((j) => strip(desk, j.pipe, 0.9, LINE.way)), marks: replaced.map((j, i) => label(`n${i}`, "good", "New pipe", { pipe: j.pipe })),
    });
  } else if (earlier.length) {
    add({
      id: "change", kind: "answers", level: again.length ? "good" : "care", ...change,
      title: again.length ? "The right pipe was closed" : "Nothing has changed behind the closed pipe yet", small: again.length ? `${names(again)} ${is(again)} clean again` : "Old water may still be in the pipes",
      text: [again.length ? `Yesterday the pipe ${desk.between(earlier.at(-1).pipe)} was closed. ${names(again)} ${is(again)} clean again.` : "The homes are asked again tomorrow.", still.length && again.length ? `${names(still)} ${is(still)} still dirty. So there is a second leak, further on.` : ""].filter(Boolean),
      marks: [...still.map((a) => label(`d ${a.id}`, "leak", "Still dirty", { place: a.id })), ...again.map((a) => label(`c ${a.id}`, "good", "Clean again", { place: a.id }))],
    });
  } else if (!on("close").length && !maybe) {
    const [top] = state.view;
    add({
      id: "none", kind: "answers", level: "none", title: "No pipe is closed", small: dirtyHomes ? `${says(dirtyHomes)}, but no pipe is ${percent(SURE)}% sure yet` : "Nobody says dirty", text: [RULE],
      ...(top?.[1] >= 0.25 && { head: "Where sewage may get in", table: state.view.slice(0, 3).map(([id, chance]) => [pipe(id), `${percent(chance)}%`]) }),
    });
  }

  for (const s of on("close")) {
    const { a, b, metres, mm, made, year } = all.all.get(s.pipe);
    const others = on("found").find((f) => f.pipe === s.pipe)?.view.filter(([id]) => id !== s.pipe).slice(0, 2) ?? [];
    add({
      id: `closed ${s.pipe}`, kind: "closed", level: "alarm", pipe: s.pipe, look: `pipe:${s.pipe}`, title: `Closed: ${pipe(s.pipe)}`, small: `${whole(metres)} m, ${percent(s.sure)}% sure${turned ? `, at ${turned}` : ""}`,
      text: [
        s.second ? `With the first pipe closed, the buildings before ${place(b)} are clean. So more dirty water gets in here.` : maybe && tellers.length ? `The homes after this pipe have dirty water. The taps alone left ${percent(maybe.find((p) => `${p.from}>${p.to}` === s.pipe)?.sure ?? 0)}% for it, and what ${theirs} told settled it.` : net.isTank.has(a) ? `The water leaves ${place(a)} clean, and the homes after this pipe have it dirty.` : "The homes before this pipe have clean water, the homes after it dirty water.",
        `The valves at both its ends closed ${turned ? `at ${turned}` : "by themselves"}. Nobody had to press a button.`,
      ],
      rows: [["Pipe", `${whole(metres)} m, ${mm} mm, ${made ?? "ductile iron"} of ${year}`], ["Homes behind it", whole(homesOf([...s.piece.places, ...s.groups.flatMap((g) => g.places)]))]],
      tags: causesOf(all.all.get(s.pipe), {}).filter((c) => c !== "hours").map((c) => CAUSE_TAGS[c](all.all.get(s.pipe))),
      head: "Chance that sewage gets in here", table: [[pipe(s.pipe), `${percent(s.sure)}%`, true], ...others.map(([id, chance]) => [pipe(id), `${Math.max(1, percent(chance))}%`])],
      marks: wheels(s.piece.valves), bands: [strip(desk, s.pipe)],
    });
  }

  // The backup supply that waits for somebody here to start it.
  const way = waysIn(net, state.now);
  const wanted = waysIn(net, state.wanted);
  const waiting = net.places.filter((p) => way(p.id) === "none" && wanted(p.id) !== "none").map((p) => p.id);
  const start = waiting.length ? { homes: homesOf(waiting), by: wanted(waiting[0]).by, into: wanted(waiting[0]).into } : null;
  if (start) {
    const step = run.steps.findLast((s) => s.kind === "ways" && s.best && s.places.includes(waiting[0]));
    const link = step.best.open[0];
    add({
      id: "start", kind: "start", level: "alarm", look: `pipe:${link}`, title: `Water can come round by ${place(start.by)}`, small: `${many(start.homes, "home")} ${start.homes === 1 ? "waits" : "wait"} for one click`,
      text: [`One click opens the backup pipe from ${place(start.by)} to ${place(start.into)}. Of the ways that pass every check, it is the shortest. It washes the pipes first, for ${many(step.best.wash, "minute")}.`],
      rows: [["Backup pipe", `${whole(net.all.get(link).metres)} m`], ["Weakest tap then", `${one(step.best.lowest.metres)} m, needs ${LEAST_PRESSURE}`], ["Pressure at night", `${one(step.best.highest.metres)} m, limit ${one(step.best.highest.takes)}`]],
      head: "Backup pipes tried", table: waysTried(desk, step), marks: [label("start", "care", "Waits for your click", { pipe: link })], bands: [strip(desk, link, 0.95, LINE.way)],
    });
  }

  // The way the water takes round the closed pipes, for as long as they are closed.
  const round = net.places.filter((p) => way(p.id)?.by).map((p) => p.id);
  const lines = round.length ? wayLines({ now: { fed }, open: state.now.open }, round) : [];
  if (round.length) {
    const { by, into, later } = way(round[0]);
    const link = state.now.open[0];
    const [step] = on("ways").filter((s) => s.best);
    const now = pressures(net, state.now);
    const low = step ? step.best.lowest.metres : Math.min(...round.map((id) => now.at.get(id)));
    const night = step ? step.best.highest : [...now.pipes].filter(([id]) => [net.all.get(id).a, net.all.get(id).b].some((x) => round.includes(x))).map(([id, p]) => ({ metres: p.night, takes: net.takes.get(id) })).reduce((x, y) => (y.metres > x.metres ? y : x));
    add({
      id: "round", kind: "round", level: "good", look: `round:${[...new Set([...lines.flat(), ...round])].join(",")}`, title: `Water comes round by ${place(by)}`, small: `${many(homesOf(round), "home")}, ${whole(net.all.get(link).metres)} m of backup pipe`,
      text: [`The backup pipe from ${place(by)} to ${place(into)} is open${approved ? `. Somebody here started it at ${approved} with one click` : ""}. Of the ways that pass every check, the shortest is taken.`],
      rows: [...(approved ? [["New water is there from", buildings[into].water.at]] : []), ["Way from the tank", `${whole(fed.get(into).metres)} m`], ["Weakest tap", `${one(low)} m, needs ${LEAST_PRESSURE}`], ["Pressure at night", `${one(night.metres)} m, limit ${one(night.takes)}`], ["Water comes later by", step?.best.later ? "an hour of its own" : many(later, "minute")], ...(step ? [["Washes the pipes first", many(step.best.wash, "minute")]] : [])],
      ...(step && { head: "Backup pipes tried", table: waysTried(desk, step) }),
      marks: [label("way", "good", "Water comes this way", { pipe: link })], bands: arrows(lines),
    });
  }

  // Drinking water until the homes behind the pipe say "clean".
  const thirsty = Object.entries(buildings).filter(([, b]) => b.from || b.tanker).map(([id, b]) => ({ id, from: b.from ?? [], tanker: b.tanker ?? 0 }));
  if (thirsty.length) {
    const cut = thirsty.filter((t) => dry.includes(t.id) && !waiting.includes(t.id));
    const [total, tanker] = [homesOf(thirsty.map((t) => t.id)), sum(thirsty, (t) => t.tanker)];
    const gives = thirsty.flatMap((t) => t.from.map((g) => ({ from: g.id, to: t.id, homes: g.homes })));
    const trucks = thirsty.filter((t) => t.tanker).map((t) => t.id);
    const better = cut.length ? desk.city.better.find((p) => waysFor(withLinks(all, [p]), state.now, cut.map((t) => t.id)).best) : null;
    add({
      id: "drink", kind: "drink", level: "care", title: `Drinking water for ${many(total, "home")}`,
      small: [total > tanker && (tanker ? `${whole(total - tanker)} fetch it next door` : "All fetch it next door"), tanker && `A tanker brings ${whole(tanker * JUST_ENOUGH)} litres`].filter(Boolean).join(". "),
      text: [
        cut.length ? `${names(cut)} ${cut.length === 1 ? "has" : "have"} no water until the repair. No backup pipe reaches them.` : "Until their homes say that the water is clean, they should not drink it. Clean buildings nearby share theirs.",
        better ? `One new pipe would change that: ${newPipe(desk, better)}.` : "",
      ].filter(Boolean),
      ...(tanker && { tells: `A tanker brings ${listed(thirsty.filter((t) => t.tanker).map((t) => `${whole(t.tanker * JUST_ENOUGH)} litres to ${place(t.id)} for ${many(t.tanker, "home")}`))}. No other building needs one.` }),
      rows: tanker ? [["Tanker", `${whole(tanker * JUST_ENOUGH)} litres for ${many(tanker, "home")}`]] : [], head: "Who brings it",
      table: thirsty.map((t) => [place(t.id), [...t.from.map((g) => `${place(g.id)}, ${many(g.homes, "home")}`), ...(t.tanker ? [`Tanker, ${many(t.tanker, "home")}`] : [])].join(". ")]),
      look: `round:${[...new Set([...thirsty.map((t) => t.id), ...gives.map((g) => g.from)])].join(",")}`, trucks, better: better?.id,
      marks: [...[...new Set(gives.map((g) => g.from))].map((id) => label(`g ${id}`, "good", `${place(id)} shares`, { place: id })), ...trucks.map((id) => label(`t ${id}`, "tag", "Tanker", { place: id }))], bands: dots(gives),
    });
  }

  // The crew: where to test in a pipe that is closed and not replaced yet, or what it found.
  const mended = on("repair").flatMap((s) => s.jobs);
  for (const { from: a, to: b, metres } of closed.filter((p) => !mended.some((j) => j.pipe === `${p.from}>${p.to}`))) {
    const id = `${a}>${b}`;
    const at = narrowed(metres, tests[id] ?? []);
    const spots = at.tests.map((t, k) => label(`n${k}`, t.dirty ? "care" : "good", `${k + 1}`, { pipe: id, share: t.at / metres, high: 0.2 }));
    const ready2 = at.next === null;
    add({
      id: `test ${id}`, kind: "test", level: "care", pipe: id, look: `pipe:${id}`,
      title: ready2 ? `Crew: dig up ${whole(at.to - at.from)} m, not ${whole(metres)}` : `Crew: test the closed pipe at ${whole(at.next)} m`,
      small: ready2 ? `From ${whole(at.from)} to ${whole(at.to)} m after ${place(a)}` : at.tests.length ? `${whole(at.to - at.from)} m left to search` : "Every test halves the search",
      text: ready2 ? [`The leak lies between ${whole(at.from)} and ${whole(at.to)} m after ${place(a)}.`] : [`Test the water ${whole(at.next)} m after ${place(a)}. Dirty there: the leak lies before that spot. Clean: after it.`],
      head: at.tests.length ? "Tests so far" : "", table: testLines(at.tests),
      marks: [label("dig", ready2 ? "leak" : "care", ready2 ? "Dig here" : "Test here", { pipe: id, share: (ready2 ? (at.from + at.to) / 2 : at.next) / metres }), ...spots],
      bands: [{ key: `d ${id}`, look: "strip", colour: LINE.found, wide: 3.1, pipe: id, part: [at.from / metres, at.to / metres] }],
      test: { pipe: id, metres, start: place(a), end: place(b), ...at },
    });
  }
  for (const j of mended) {
    const { a } = all.all.get(j.pipe);
    add({
      id: `mended ${j.pipe}`, kind: "mended", level: "good", pipe: j.pipe, look: `pipe:${j.pipe}`, title: `Replaced: ${pipe(j.pipe)}`, small: `${whole(j.to - j.from)} m dug up, not ${whole(j.metres)}`,
      text: [`The crew tested the water inside the closed pipe, each time in the middle of what was left. After ${many(j.tests.length, "test")} only ${whole(j.to - j.from)} m were left to dig up.`],
      head: `Tests, from ${place(a)}`, table: testLines(j.tests), test: { pipe: j.pipe, metres: j.metres, start: place(a), end: place(all.all.get(j.pipe).b), tests: j.tests, from: j.from, to: j.to, next: null, done: true },
      marks: [label("dig", "leak", "Dug up here", { pipe: j.pipe, share: (j.from + j.to) / 2 / j.metres }), ...j.tests.map((t, k) => label(`n${k}`, t.dirty ? "care" : "good", `${k + 1}`, { pipe: j.pipe, share: t.at / j.metres, high: 0.2 }))],
      bands: [{ key: `d ${j.pipe}`, look: "strip", colour: LINE.found, wide: 3.1, pipe: j.pipe, part: [j.from / j.metres, j.to / j.metres] }],
    });
  }

  // A street tap to look at: the one a building was asked for, and after a first look the one that tells most.
  const asked = Object.entries(buildings).filter(([, b]) => b.look).map(([id]) => id);
  const next = asked[0] ?? (Object.keys(taps).length && !on("close").length && !state.tanks.length ? run.looks.get(day)?.[0] : null);
  if (next) {
    const a = answers.find((x) => x.id === next);
    const [top, chance] = state.view[0] ?? [];
    const first = !Object.keys(taps).length;
    add({
      id: "look", kind: "look", level: "care", ask: next, look: `place:${next}`, title: `Look at the street tap at ${place(next)}`, small: first ? "It is before the building's own tank" : "One more look makes it surer",
      text: [first && a ? `${a.dirty} of ${a.dirty + a.clean} homes there say dirty, and the buildings beside it say clean. The street tap shows whether it is the pipe or the building's own tank.`
        : `${listed(Object.entries(taps).map(([id, tap]) => `${place(id)}: ${tap}`))}. So far ${percent(chance)}% speaks for the pipe ${desk.between(top)}. A valve needs ${percent(SURE)}%.`],
      marks: [label("look", "care", "Look at this street tap", { place: next }), ...Object.entries(taps).map(([id, tap]) => label(`l ${id}`, tap === "dirty" ? "leak" : "good", `Street tap: ${tap}`, { place: id }))],
    });
  }
  const tanks = Object.entries(buildings).filter(([, b]) => b.tank).map(([id]) => id);
  if (tanks.length) {
    add({
      id: "tank", kind: "tank", level: "care", title: `${names(tanks)} ${tanks.length === 1 ? "has to wash its own tank" : "have to wash their own tanks"}`, small: "Its neighbours on the same pipe have clean water",
      look: tanks.length > 1 ? `round:${tanks.join(",")}` : `place:${tanks[0]}`, text: [`The dirt sits in the building's own tank, not in the street pipe, so no valve moves. ${tanks.length === 1 ? "The building's own website tells" : "The buildings' own websites tell"} the caretaker.`],
      marks: tanks.map((id) => label(`o ${id}`, "care", "Own tank", { place: id })),
    });
  }

  // What waits for somebody here comes first. How the answers came in, and that no pipe is closed, comes last.
  const last = (j) => ["between", "asked", "none"].indexOf(j.id) + 1;
  jobs.sort((a, b) => (b.id === "start") - (a.id === "start") || (closed.length || maybe || a.id === "none" || b.id === "none" ? last(a) - last(b) : last(b) - last(a)));

  // What the map always shows on this day.
  const homes = quietHomes(all);
  answers.forEach((a) => homes.set(a.id, lookOf(a)));
  dry.forEach((id) => homes.set(id, { state: "dry", share: 0 }));
  const pieces = state.repaired ? [] : state.found.map((id) => pieceOf(net, id));
  const inside = new Set(pieces.flatMap((p) => p.shut));
  const red = [...pieces.flatMap((p) => p.valves), ...state.now.shut.filter((id) => !inside.has(id)).flatMap((id) => [net.all.get(id).a, net.all.get(id).b].map((at) => ({ pipe: id, at })))];
  const kept = (kind) => jobs.filter((j) => j.kind === kind);
  const open = closed.length ? [] : kept("between");
  const trucks = kept("drink").flatMap((j) => j.trucks);
  const { headline, level } = start ? { headline: "Leaking pipe closed. The backup supply waits for you", level: "alarm" } : closed.length ? { headline: `${many(closed.length, "leaking pipe")} closed`, level: "alarm" } : state.repaired ? { headline: "All pipes are open again", level: "good" } : next ? { headline: "One street tap to look at", level: "care" } : maybe ? { headline: jobs.find((j) => j.id === "between").title, level: "care" } : { headline: "No pipe is closed", level: "none" };
  return {
    day, turned, approved, start, headline, level, jobs, answers, shut: closed.length, homes: { dirty: dirtyHomes, clean: sum(answers, (a) => a.clean), dry: homesOf(dry) },
    look: `round:${[...net.tanks.map((t) => t.id), ...answers.map((a) => a.id), ...closed.map((p) => `${p.from}>${p.to}`)].join(",")}`,
    view: { flow: flowIn(all, state.now, []), homes, red, open: state.now.open, rain: 0, off: false, street: null, trucks },
    marks: [...closed.map((p, i) => label(`x${i}`, "leak", mended.length ? "Closed, being replaced" : "Leaking pipe, closed", { pipe: `${p.from}>${p.to}` })), ...open.flatMap((j) => j.marks), ...kept("start").flatMap((j) => j.marks), ...kept("round").flatMap((j) => j.marks), ...kept("look").flatMap((j) => j.marks), ...kept("tank").flatMap((j) => j.marks), ...trucks.map((id) => label(`t ${id}`, "tag", "Tanker", { place: id }))],
    bands: [...closed.map((p) => strip(desk, `${p.from}>${p.to}`)), ...open.flatMap((j) => j.bands), ...kept("start").flatMap((j) => j.bands), ...arrows(lines)],
  };
}

/** What happens if one pipe is closed for work: who still gets water, which way, and who does not. The rest of the city as on a normal day. */
export function closingPlan(desk, id) {
  const { all, place, pipe } = desk;
  const { metres, mm, made, year, gap } = all.all.get(id);
  const name = pipe(id);
  if (all.isLink.has(id)) {
    return {
      pipe: id, name, spare: true, level: "none", says: "Backup pipe, closed on a normal day", text: [], look: `pipe:${id}`, head: "", table: [],
      rows: [["Pipe", `${whole(metres)} m, ${mm} mm, of ${year}`], ["Pressure it can take", `${one(all.takes.get(id))} m`]],
      view: { flow: flowIn(all, {}, []), homes: quietHomes(all, "clean"), red: [], open: [], rain: 0, off: false, street: null, trucks: [] }, marks: [label("p", "note", "Backup pipe", { pipe: id })], bands: [strip(desk, id, 0.95, LINE.way)],
    };
  }
  const homesOf = (ids) => sum(ids, (x) => all.at.get(x).homes);
  const cut = cutOff(all, id);
  const behind = [...cut.piece.places, ...cut.groups.flatMap((g) => g.places)];
  const [homes, without] = [homesOf(behind), homesOf(cut.dry)];
  const { gives, tanker } = shareWater(cut.dry.map((x) => all.at.get(x)), all.places.filter((p) => !behind.includes(p.id)));
  const near = sum(gives, (g) => g.homes);
  const ways = cut.groups.filter((g) => g.best);
  const [first] = ways;
  const links = ways.flatMap((g) => g.best.open);
  const refused = cut.groups.flatMap((g) => g.tried.filter((w) => !w.ok && !links.includes(w.open[0])).map((w) => w.open[0]));
  const better = desk.city.better.find((p) => p.frees.includes(id));
  const homesNow = quietHomes(all, "clean");
  behind.forEach((x) => homesNow.set(x, { state: "wait", share: 0 }));
  cut.dry.forEach((x) => homesNow.set(x, { state: "dry", share: 0 }));
  return {
    pipe: id, name, spare: false, level: without ? "careful" : "none", homes, without, behind, look: `round:${[id, ...behind.slice(0, 14), ...links, ...refused.slice(0, 4)].join(",")}`,
    says: !homes ? "Nobody would notice" : without === homes ? `${many(homes, "home")} would have no water` : without ? `${whole(without)} of ${many(homes, "home")} would have no water` : `All ${many(homes, "home")} behind it still get water`,
    text: [
      cut.piece.places.length ? `A valve is missing at ${listed(cut.piece.places.map(place))}, so ${cut.piece.places.length === 1 ? "that building is" : "those buildings are"} cut off too.` : "",
      gives.length || tanker.homes ? `${[near && `${near === without ? "All of them" : many(near, "home")} can fetch water next door, at most ${whole(Math.max(...gives.map((g) => g.metres)))} m away`, tanker.homes && `a tanker brings ${whole(tanker.litres)} litres for ${gives.length ? "the other " : ""}${many(tanker.homes, "home")}`].filter(Boolean).join(", and ")}.`.replace(/^a/, "A") : "",
      better ? `One new pipe would help: ${newPipe(desk, better)}.` : "",
    ].filter(Boolean),
    rows: [
      ["Pipe", `${whole(metres)} m, ${mm} mm, ${made ?? "ductile iron"} of ${year}`], ["Distance to the sewer", `${one(gap)} m`], ["Valves to close", whole(cut.piece.valves.length)],
      ...(first ? [["Weakest tap then", `${one(Math.min(...ways.map((g) => g.best.lowest.metres)))} m, needs ${LEAST_PRESSURE}`], ["Wash the pipes for", many(Math.max(...ways.map((g) => g.best.wash)), "minute")]] : []),
    ],
    head: cut.groups.some((g) => g.tried.length) ? "Backup pipes tried" : "", table: cut.groups.flatMap((g) => waysTried(desk, g)),
    view: { flow: flowIn(all, cut.state, []), homes: homesNow, red: cut.piece.valves, open: cut.state.open, rain: 0, off: false, street: null, trucks: tanker.places },
    marks: [
      label("x", "leak", "Closed", { pipe: id }), ...links.map((l, i) => label(`w${i}`, "good", "Water comes this way", { pipe: l })), ...tanker.places.slice(0, 4).map((x) => label(`t ${x}`, "tag", "Tanker", { place: x })),
      ...refused.slice(0, 4).map((l) => label(`r ${l}`, "refused", verdict(all, cut.groups.flatMap((g) => g.tried).find((w) => w.open[0] === l)).split(":")[0], { pipe: l })),
    ],
    bands: [strip(desk, id), ...refused.map((l) => ({ ...strip(desk, l, 0.95, LINE.refused), key: `r ${l}`, look: "dashes", wide: 1.1 })), ...ways.flatMap((g) => arrows(wayLines(g.best, g.places))), ...dots(gives.slice(0, 16))],
  };
}

/** The pipe that brings one building its water on a normal day. */
export const pipeBefore = (desk, id) => (desk.usual ??= supply(desk.all, {}).fed).get(id)?.pipe ?? null;

/** The place whose name comes nearest to what somebody said. */
export function placeCalled(desk, said) {
  const plain = (text) => String(text).toLowerCase().replace(/[^a-z ]/g, "").trim();
  const wanted = plain(said);
  const { places } = desk.city;
  return wanted ? places.find((p) => plain(p.name) === wanted) ?? places.find((p) => plain(p.name).includes(wanted) || wanted.includes(plain(p.name))) ?? null : null;
}

/** A day at the desk as the assistant reads it, in finished sentences. `silent` are the names of the buildings that did not answer. */
export const deskFacts = (today, { silent = [] } = {}) => ({
  ok: true, day: today.day, now: `${today.headline}${today.turned ? `, valves turned at ${today.turned}` : ""}${today.approved ? `, backup supply started at ${today.approved}` : ""}`,
  onTheDesk: today.jobs.map((j) => ({ what: `${j.title}. ${j.small}.`, why: [j.tells, ...j.text].filter(Boolean).join(" "), ...(j.rows.length + j.table.length && { facts: [...j.rows.map((r) => r.join(": ")), ...(j.head ? [`${j.head}:`] : []), ...j.table.map((r) => r.slice(0, 2).join(": "))] }) })),
  buildingsSay: today.answers.map((a) => `${a.name}: ${a.dirty + a.clean ? `${a.dirty} of ${a.dirty + a.clean} homes say dirty` : "no answer yet"}${a.tap ? `, tap at the gate ${a.tap}` : ""}${a.look === "dry" ? ", no water now" : ""}`),
  ...(silent.length && { didNotAnswer: silent }), rule: `${RULE} ${START_RULE}`, note: `${NOTE} The desk cannot say that water is safe to drink.`,
});
