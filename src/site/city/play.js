// Turns what rescue() did into pictures with a few words: one frame for each thing that happens, with what the map
// shows, where to look, and what the box at the side says. Every number comes from the calculation. Nothing here
// draws, so the 3D city, the flat drawing and the tests all use the same frames.
import { missingValves, supply } from "../../core/backup.js";
import { causesOf } from "../../core/causes.js";
import { FASTEST, LEAST_PRESSURE, THIS_YEAR } from "../../core/pressure.js";
import { flowIn } from "./flow.js";

export const LINE = { found: 0xcf3a2b, way: 0x1f7a5c, refused: 0x7a5a3c, share: 0x2f7fb0, plan: 0x0f8a8a, risk: 0xcf3a2b, maybe: 0xe0a02a };
/** The words over the table of each kind of frame. */
const HEAD = { found: "Chance that sewage gets in here", tap: "Taps at the gate", ways: "Backup pipes tried", closed: "Homes that got dirty water" };

export const one = (n) => (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, "");
export const whole = (n) => Math.round(n).toLocaleString("en-IN");
export const many = (n, word, more = `${word}s`) => `${whole(n)} ${n === 1 ? word : more}`;
export const percent = (x) => Math.min(99, Math.round(x * 100));
export const sum = (list, of) => list.reduce((n, x) => n + of(x), 0);
export const listed = (names) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** What a pipe's card says about each cause of a leak (causes.js). */
export const CAUSE_TAGS = {
  rain: () => "Heavy rain fills the sewer", close: (p) => `Sewer only ${one(p.gap)} m away`, joined: () => "Illegal connection",
  old: (p) => `${THIS_YEAR - p.year} years old`, dug: () => "Road dug up this year", hours: () => "Empty 22 hours a day",
};

/** Names for places, tanks and pipes. `net` is ready(city). */
export function namesIn(net) {
  const place = (id) => net.at.get(id)?.name ?? id;
  const both = (id, join) => { const p = net.all.get(id); return `${place(p.a)} ${join} ${place(p.b)}`; };
  return { place, pipe: (id) => both(id, "to"), between: (id) => `between ${both(id, "and")}` };
}

/** What the pointer rests on, a place or a pipe, in a few words. */
export function inShort(net, id) {
  const p = net.at.get(id);
  if (p) {
    return `${p.name}, ${p.homes} homes`;
  }
  const { metres, mm } = net.all.get(id);
  return `${net.isLink.has(id) ? "Backup pipe" : "Pipe"} ${namesIn(net).pipe(id)}, ${whole(metres)} m, ${mm} mm`;
}

/** Buildings away from the repaired pipe that say "dirty" when a case closes: too few to point to a pipe. */
const elsewhere = (n) => `${many(n, "building")} elsewhere ${n === 1 ? "says" : "say"} dirty. That is too little to point to a pipe, so ${n === 1 ? "it is" : "they are"} asked again tomorrow.`;

/** Why a way round is not taken, or what speaks for it, in one short sentence. */
export function verdict(net, way) {
  const { place, pipe } = namesIn(net);
  const [p] = way.problems;
  if (!p) {
    return way.later ? "Works at an hour of its own, after the others have had their water" : "Works: enough pressure at every tap, and not too much for any pipe";
  }
  return {
    weak: () => (p.metres < 0.5 ? `Too weak: no water would come out at ${place(p.place)}` : `Too weak: ${one(p.metres)} m of pressure at ${place(p.place)}, ${LEAST_PRESSURE} m needed`),
    strong: () => `Too strong for an old pipe: ${pipe(p.pipe)} can take ${one(p.takes)} m and would get ${one(p.metres)} m`,
    fast: () => `Too thin: water would rush at ${one(p.speed)} m a second and stir up rust, ${FASTEST} at most`,
    tank: () => `Too little water: ${place(p.tank)} would be ${whole(p.short)} litres short`,
    joined: () => "It would join two tanks",
    dry: () => "It does not reach everyone",
  }[p.what]();
}

/** For every backup pipe a way round uses: the places the water passes, from the tank to the farthest building it now feeds. */
export function wayLines(way, places) {
  const { fed } = way.now;
  const last = new Map();
  for (const id of places.filter((p) => fed.has(p))) {
    let at = id;
    while (fed.has(at) && !way.open.includes(fed.get(at).pipe)) {
      at = fed.get(at).from;
    }
    const link = fed.get(at)?.pipe;
    if (link && fed.get(id).metres > (fed.get(last.get(link))?.metres ?? -1)) {
      last.set(link, id);
    }
  }
  return [...last.values()].map((id) => {
    const line = [];
    for (let at = id; at; at = fed.get(at)?.from) {
      line.unshift(at);
    }
    return line;
  });
}

/** What happens under the street the night before, close up: {title, text} for each picture. */
const night = (p, { rain }) => {
  const age = THIS_YEAR - p.year;
  const hole = [age > 20 ? `The pipe is ${age} years old and has a crack.` : "The pipe has a crack.", p.joined && "Somebody drilled an illegal connection into it.", p.dug && "The road was dug up here this year."].filter(Boolean).join(" ");
  return {
    side: ["The sewer lies beside the water pipe", `They are only ${one(p.gap)} m apart here. The sewer runs down to the treatment plant.${rain ? " Heavy rain is filling it." : ""}`],
    soil: [rain ? "The sewer overflows into the soil" : "The sewer leaks into the soil", `Dirty water stands around the drinking water pipe. ${hole}`],
    empty: ["The water supply is off", "Water comes for two hours a day. The rest of the time the pipe is empty, and it sucks the dirty water in."],
    carry: ["In the morning clean water pushes it on", "Every home after the crack gets dirty water. It left the tank clean, so a sensor at the tank shows nothing wrong."],
  };
};

/** What homes said, as the map shows it: the state of the building and the part of its homes that say "dirty". One home alone does not colour a building. */
export const lookOf = ({ dirty = 0, clean = 0 } = {}) => (dirty + clean ? { state: dirty <= clean ? "clean" : dirty > 1 ? "dirty" : "wait", share: dirty / (dirty + clean) } : { state: "wait", share: 0 });
/** The same where one look decides: the home that reports, or the secretary at the gate. */
const seen = (water) => ({ state: water, share: water === "dirty" ? 1 : 0 });

export const quietHomes = (net, state = "wait") => new Map(net.places.map((p) => [p.id, { state, share: 0 }]));

/**
 * The frames of one run. `run` is what rescue(net, leaks) returned, `now` what goes on in the city (rain, hours).
 * A frame is {id, day, kind, title, text: [sentences], rows: [[name, value]], head, table: [[name, value, chosen?]], look, seconds, fresh, asks, view}:
 * `fresh` means the water runs in anew, `asks` which websites ask each other. `view` is what CityStage.show() takes.
 * Some have more: `early` is {until, view}, what differs in the view for the first `until` milliseconds, before the answers
 * are in. `phone` is {name, asker}, the question on a secretary's phone. `click` says that the backup supply waits for one click.
 */
export function framesOf(net, run, { now = {}, start = true } = {}) {
  const { place, pipe, between } = namesIn(net);
  const homesIn = (ids) => sum(ids, (id) => net.at.get(id).homes);
  const ends = (id) => [net.all.get(id).a, net.all.get(id).b];
  /** The one of these places that lies most in the middle of them. */
  const centre = (ids) => {
    const [x, y] = ["x", "y"].map((k) => sum(ids, (id) => net.at.get(id)[k]) / ids.length);
    return ids.reduce((a, b) => (Math.hypot(net.at.get(b).x - x, net.at.get(b).y - y) < Math.hypot(net.at.get(a).x - x, net.at.get(a).y - y) ? b : a));
  };
  /** These places without the few that lie far from the others, for a picture that goes near. */
  const together = (ids) => {
    const middle = (k) => ids.map((id) => net.at.get(id)[k]).sort((a, b) => a - b)[ids.length >> 1];
    const [x, y] = [middle("x"), middle("y")];
    const near = ids.filter((id) => Math.hypot(net.at.get(id).x - x, net.at.get(id).y - y) < 330);
    return near.length >= ids.length * 0.6 ? near : ids;
  };
  const flows = new Map();
  const flowOf = (state, leaks) => {
    const key = JSON.stringify([state.shut, state.open, leaks]);
    if (!flows.has(key)) {
      flows.set(key, flowIn(net, state, leaks));
    }
    return flows.get(key);
  };
  const frames = [];
  let state = { shut: [], open: [] };
  let leaks = [...run.leaks];
  let homes = quietHomes(net);
  let red = new Map(); // Valves that were closed, for each pipe that was cut off.
  const behind = new Map(); // The places behind it, which its valves leave dry.
  let trucks = [];
  let before = null;
  let found = 0;
  const add = ({ view = {}, ...frame }) => {
    const now2 = { state, leaks, ...view };
    frames.push({
      id: `${frame.day}-${frame.kind}-${frames.length}`, rows: [], table: [], head: HEAD[frame.kind] ?? "", look: "whole", seconds: 8, fresh: false, asks: [], ...frame,
      view: { flow: flowOf(now2.state, now2.leaks), homes, red: [...red.values()].flat(), open: now2.state.open, bands: [], marks: [], rain: 0, off: false, street: null, trucks, ...view },
    });
  };
  const strip = (id, strong) => ({ key: `s ${id}`, look: "strip", colour: LINE.found, strong, wide: 3.1, nodes: ends(id) });

  /** The first morning: one building reports bad water, its website asks all the others at once, and those without an answer ask their secretary. */
  const firstMorning = ({ day, by, without, said }) => {
    const none = new Set(without);
    const from = net.at.get(by);
    const far = (id) => Math.hypot(net.at.get(id).x - from.x, net.at.get(id).y - from.y);
    const others = net.places.map((p) => p.id).filter((id) => id !== by && (none.has(id) || said[id])).sort((a, b) => far(a) - far(b));
    const pressed = without.filter((id) => said[id]?.dirty || said[id]?.clean);
    const known = others.filter((id) => !none.has(id));
    const quiet = quietHomes(net);
    const looks = new Map(quiet).set(by, seen("dirty"));
    const reported = new Map(looks);
    known.forEach((id) => looks.set(id, lookOf(said[id])));
    homes = looks;
    const here = { key: "by", kind: "leak", text: "Bad water here", on: { place: by } };
    const [saysDirty, saysClean] = ["dirty", "clean"].map((state) => known.filter((id) => looks.get(id).state === state).length);
    add({
      day, kind: "report", seconds: 9, title: `${place(by)} reports bad water`,
      text: [`Its website asks all ${whole(others.length)} other websites at once. ${known.length === others.length ? "All of them" : whole(known.length)} have an answer from the last two days.`],
      rows: [["Their water is clean", whole(saysClean)], ["Their water is dirty", whole(saysDirty)]],
      asks: others.map((id) => [id, by]), early: { until: 4000, view: { homes: reported } }, view: { marks: [here] },
    });
    homes = new Map(looks);
    pressed.forEach((id) => homes.set(id, seen(said[id].dirty ? "dirty" : "clean")));
    const dirty = [...homes].filter(([, l]) => l.state === "dirty").map(([id]) => id);
    if (without.length) {
      add({
        day, kind: "question", seconds: 11, title: `The other ${without.length === 1 ? "one asks its secretary" : `${whole(without.length)} ask their secretary`}`,
        text: [`The question comes up on the website and on the phone. One press answers it. ${pressed.length === without.length ? "All of them press" : `${whole(pressed.length)} of ${whole(without.length)} press`} within minutes.`],
        phone: { name: place(without[0]), asker: place(by) }, asks: without.map((id) => [id, by]),
        early: { until: 4200, view: { homes: looks, marks: [here, ...without.map((id) => ({ key: `q ${id}`, kind: "asked", text: "?", on: { place: id } }))] } },
        view: { marks: [{ key: "all", kind: "leak", text: `Dirty: ${many(dirty.length, "building")}`, on: { place: centre(dirty) } }] },
      });
    }
    return dirty;
  };

  /** The backup pipes that were tried for the homes behind a closed pipe, then the water that comes after one click. */
  const waysRound = ({ day, pipe: shut, groups, state: wanted }) => {
    const work = groups.filter((g) => g.best);
    for (const { best, tried, places, homes: n } of [...groups.filter((g) => !g.best), ...work]) {
      const refused = tried.filter((w) => !w.ok && w.open.join() !== best?.open.join());
      add({
        day, kind: "ways", pipe: shut, seconds: best ? 10 : 8, click: best !== null && best === work.at(-1).best,
        title: best ? `${best.open.length > 1 ? "Two backup pipes" : "A backup pipe"} can bring clean water` : tried.length ? "No backup pipe works here" : "There is no backup pipe here",
        text: best ? [`${many(n, "home")} behind the closed valves ${n === 1 ? "has" : "have"} no water. The shortest way that passes all checks is ready.`, "It starts after one click by the water department."] : [`So ${many(n, "home")} cannot get water by another pipe.`],
        look: `round:${[...places.slice(0, 14), ...tried.slice(0, 5).flatMap((w) => w.open), ...(best?.open ?? [])].join(",")}`,
        table: [...(best ? [[best.open.map(pipe).join(" and "), verdict(net, best), true]] : []), ...refused.slice(0, 5).map((w) => [w.open.map(pipe).join(" and "), verdict(net, w), false])],
        view: {
          marks: [...(best ? [{ key: "way", kind: "good", text: "Ready, waits for one click", on: { pipe: best.open[0] } }] : []), ...refused.map((w) => ({ key: `r ${w.open[0]}`, kind: "refused", text: verdict(net, w).split(":")[0], on: { pipe: w.open[0] } }))],
          bands: [...refused.map((w) => ({ key: `r ${w.open[0]}`, look: "dashes", colour: LINE.refused, strong: 0.95, wide: 1.1, nodes: ends(w.open[0]) })), ...(best?.open ?? []).map((id) => ({ key: `o ${id}`, look: "dashes", colour: LINE.way, wide: 1.5, nodes: ends(id) }))],
        },
      });
    }
    if (!work.length) {
      return;
    }
    state = wanted;
    red.set(shut, [...red.get(shut), ...work.flatMap(({ best }) => best.shut.flatMap((id) => ends(id).map((at) => ({ pipe: id, at }))))]);
    homes = new Map(homes);
    work.flatMap((g) => g.places).forEach((id) => homes.set(id, { state: "wait", share: 0 }));
    const [{ best }] = work;
    add({
      day, kind: "start", pipe: shut, title: "Clean water comes another way", seconds: 10, fresh: true, look: `round:${work.flatMap((g) => [...g.places.slice(0, 14), ...g.best.open]).join(",")}`,
      text: [`One click at the water department has started the backup supply for ${many(sum(work, (g) => g.homes), "home")}. It washes the pipes for ${Math.max(...work.map((g) => g.best.wash))} minutes first.`],
      rows: work.length > 1 ? work.map((g) => [g.best.open.map(pipe).join(" and "), many(g.homes, "home")])
        : [["Way from the tank", `${whole(best.metres)} m`], ["Pressure, weakest tap", `${one(best.lowest.metres)} m, needs ${LEAST_PRESSURE}`], ...(best.highest.pipe ? [["Pressure at night", `${one(best.highest.metres)} m, limit ${one(best.highest.takes)}`]] : [])],
      view: {
        marks: work.map((g, k) => ({ key: `way ${k}`, kind: "good", text: g.best.later ? "This way, at an hour of its own" : "Water comes this way", on: { pipe: g.best.open[0] } })),
        bands: work.flatMap((g) => wayLines(g.best, g.places).map((nodes) => ({ key: `w ${nodes.join()}`, look: "arrows", colour: LINE.way, wide: 1.5, y: 0.2, nodes }))),
      },
    });
  };

  if (start && leaks.length) {
    const [first] = leaks;
    const words = night(net.all.get(first), now);
    const rain = now.rain ? 1 : 0;
    const names = [{ key: "water", kind: "tag", text: "Drinking water", on: { water: first, share: 0.3 } }, { key: "sewer", kind: "tag", text: "Sewer", on: { sewer: first, share: 0.68 } }];
    const close = (kind, view, more = {}) => add({ day: 0, kind, title: words[kind][0], text: [words[kind][1]], look: `street:${first}`, seconds: 7, pipe: first, causes: causesOf(net.all.get(first), now), ...more, view: { leaks: [], ...view } });
    close("side", { rain: rain * 0.7, street: { pipe: first, wet: 0 }, marks: names });
    close("soil", { rain, street: { pipe: first, wet: 1 }, marks: names });
    close("empty", { rain: rain * 0.6, off: true, street: { pipe: first, wet: 1, suck: true }, marks: [{ key: "crack", kind: "leak", text: "Sucked in here", on: { water: first } }] });
    close("carry", { leaks, street: { pipe: first, wet: 0.35 }, marks: [{ key: "crack", kind: "leak", text: "Dirty from here on", on: { water: first } }] }, { fresh: true });
  }

  for (const [i, step] of run.steps.entries()) {
    const { day, kind } = step;
    if (kind === "morning" && step.by) {
      state = step.state;
      before = firstMorning(step);
    } else if (kind === "morning") {
      const looks = new Map(net.places.map((p) => [p.id, step.truth.dry.has(p.id) ? { state: "dry", share: 0 } : lookOf(step.said[p.id])]));
      const dirty = [...looks].filter(([, l]) => l.state === "dirty").map(([id]) => id);
      const again = (before ?? []).filter((id) => looks.get(id).state === "clean");
      const next = run.steps.slice(i + 1).find((s) => s.kind !== "tap" || s.day !== day);
      const does = next?.day === day ? next.kind : "wait";
      homes = looks;
      state = step.state;
      const turned = again.length ? `${many(again.length, "building")} that had dirty water ${again.length === 1 ? "is" : "are"} clean again.` : "";
      // Only buildings behind a closed pipe that are clean again prove that it was the right one.
      const proof = again.some((id) => [...red.keys()].some((shut) => behind.get(shut).includes(id)));
      const without = step.truth.dry.size;
      const earlier = does === "reopen" ? dirty.filter((id) => !behind.get(next.pipe).includes(id)).length : 0;
      const read = {
        reopen: earlier ? `${turned} But ${many(earlier, "building")} before the closed valves ${earlier === 1 ? "is" : "are"} still dirty. So the sewage gets in earlier: it was the wrong pipe.` : "Behind the closed valves nothing has changed. So it was the wrong pipe.",
        found: found ? `${turned} ${many(dirty.length, "building")} further on ${dirty.length === 1 ? "is" : "are"} still dirty.` : `${many(dirty.length, "building")} ${dirty.length === 1 ? "says" : "say"} the water is dirty.`,
        tank: `${turned} ${many(dirty.length, "building")} ${dirty.length === 1 ? "is" : "are"} still dirty.`,
        repair: proof ? `${turned} So the right pipe${red.size > 1 ? "s were" : " was"} closed.`
          : `${dirty.length ? elsewhere(dirty.length) : "No building says dirty."} ${without ? `The ${many(without, "building")} behind the closed valves ${without === 1 ? "has" : "have"} no tap water, so` : "So"} the tests inside the pipe show whether it is the right one.`,
        closed: dirty.length ? `All valves stand as they did before, and everyone behind the repaired pipe says clean. ${elsewhere(dirty.length)}` : "All valves stand as they did before, and the homes say that their water is clean.",
        nothing: dirty.length ? elsewhere(dirty.length) : "Everyone says clean again.",
        wait: [turned, dirty.length ? `${many(dirty.length, "building")} still ${dirty.length === 1 ? "says" : "say"} dirty, but that is not enough to be sure. No valve moves; the homes are asked again tomorrow.` : step.repaired ? "All valves are open again. The homes are asked once more tomorrow." : "The homes are asked once more tomorrow."].filter(Boolean).join(" "),
      }[does];
      const marks = [
        ...(dirty.length ? [{ key: "still", kind: "leak", text: `Still dirty: ${many(dirty.length, "building")}`, on: { place: centre(dirty) } }] : []),
        ...(again.length ? [{ key: "again", kind: "good", text: `Clean again: ${many(again.length, "building")}`, on: { place: centre(again) } }] : []),
        ...(step.truth.dry.size ? [{ key: "dry", kind: "care", text: `No water: ${many(step.truth.dry.size, "building")}`, on: { place: centre([...step.truth.dry]) } }] : []),
      ];
      add({
        day, kind, fresh: true, seconds: 9, reads: does,
        title: step.repaired ? "After the repair the homes are asked again" : "The next morning the homes are asked again", text: [read.trim()],
        rows: [["Buildings with dirty water", whole(dirty.length)], ...(step.truth.dry.size ? [["Buildings without water", whole(step.truth.dry.size)]] : [])],
        asks: dirty.slice(0, 7).flatMap((id) => net.beside.get(id).map((p) => [id, p.a === id ? p.b : p.a])).filter(([, to]) => !net.isTank.has(to)).slice(0, 14),
        // Later mornings are about the streets that were dirty the day before, so the picture goes near.
        look: before?.length && !step.repaired ? `round:${together([...new Set([...before, ...dirty])]).join(",")}` : "whole",
        view: { marks },
      });
      before = dirty;
    } else if (kind === "tap") {
      // Several looks on one morning are one picture.
      const last = frames.at(-1);
      const row = [place(step.place), step.tap, step.tap === "dirty"];
      const mark = { key: `tap ${step.place}`, kind: step.tap === "dirty" ? "leak" : "good", text: `At the gate: ${step.tap}`, on: { place: step.place } };
      if (last.kind === "tap" && last.day === day) {
        last.table.push(row);
        last.view.marks.push(mark);
        last.places.push(step.place);
        Object.assign(last, { look: `round:${last.places.join(",")}`, title: `One more look, at ${last.places.length} buildings`, text: ["Before a valve moves, their secretaries are asked for one more look at the tap at the gate."] });
      } else {
        add({ day, kind, places: [step.place], title: `One more look, at ${place(step.place)}`, look: `place:${step.place}`, seconds: 6, text: ["Before a valve moves, the secretary is asked for one more look at the tap at the gate."], table: [row], view: { marks: [mark], bands: [strip(step.pipe, 0.3)] } });
      }
    } else if (kind === "found") {
      const others = step.view.filter(([id]) => id !== step.pipe).slice(0, 3);
      const { a, b } = net.all.get(step.pipe);
      add({
        day, kind, pipe: step.pipe, title: found ? "There is a second leak, further on" : "The answers show where it gets in", look: `round:${[step.pipe, ...others.map(([id]) => id)].join(",")}`,
        text: [found ? `With the first pipe closed, the buildings before ${place(b)} are clean. So more dirty water gets in ${between(step.pipe)}.`
          : `${net.isTank.has(a) ? `The water leaves ${place(a)} clean, and all homes after this pipe have it dirty` : "The homes before this pipe have clean water, the homes after it dirty water"}. So it gets in ${between(step.pipe)}.`],
        table: [[pipe(step.pipe), `${percent(step.sure)}%`, true], ...others.map(([id, chance]) => [pipe(id), `${Math.max(1, percent(chance))}%`])],
        view: { marks: [{ key: "found", kind: "leak", text: `Gets in here, ${percent(step.sure)}% sure`, on: { pipe: step.pipe } }], bands: [strip(step.pipe, 0.95), ...others.map(([id]) => strip(id, 0.3))] },
      });
      found += 1;
    } else if (kind === "close") {
      const { piece } = step;
      behind.set(step.pipe, [...new Set([...piece.places, ...step.groups.flatMap((g) => g.places)])]);
      red.set(step.pipe, piece.valves);
      state = { shut: [...new Set([...state.shut, ...piece.shut])], open: state.open };
      const { fed } = supply(net, state);
      homes = new Map([...homes].map(([id, look]) => [id, fed.has(id) ? look : { state: "dry", share: 0 }]));
      const missing = piece.places.length ? `A valve is missing here, so the next one along is closed too. ${listed(piece.places.map(place))} ${piece.places.length === 1 ? "has" : "have"} no water until the repair.` : "";
      add({
        day, kind, pipe: step.pipe, title: "The valves before and after it close by themselves", look: `pipe:${step.pipe}`,
        text: [`${piece.pipes.length === 1 ? "Only this pipe is" : `Only these ${piece.pipes.length} pipes are`} shut, not the tanks of the buildings. Nobody has to approve it: tomorrow's answers show whether it was right.`, missing].filter(Boolean),
        rows: [["Closed", `${whole(sum(piece.pipes, (id) => net.all.get(id).metres))} m of pipe`], ["Homes without water for now", whole(homesIn(behind.get(step.pipe)))]],
        view: { marks: piece.valves.map((v, k) => ({ key: `v${k}`, kind: "leak", text: "Valve closed", on: { valve: v.pipe, at: v.at } })) },
      });
      waysRound(step);
    } else if (kind === "share") {
      const { gives, tanker } = step;
      const givers = [...new Set(gives.map((g) => g.from))];
      trucks = tanker.places;
      add({
        day, kind, title: gives.length ? "Clean buildings nearby share their water" : "A tanker brings water", look: `round:${[...new Set([...step.places, ...givers])].slice(0, 16).join(",")}`, seconds: 9,
        text: [gives.length ? `${many(givers.length, "building")} with clean water ${givers.length === 1 ? "gives" : "give"} ${many(sum(gives, (g) => g.homes), "home")} water for drinking and cooking, at most ${whole(Math.max(...gives.map((g) => g.metres)))} m away.` : "", tanker.homes ? `A tanker brings ${whole(tanker.litres)} litres for ${gives.length ? "the other " : ""}${many(tanker.homes, "home")}.` : ""].filter(Boolean),
        view: {
          marks: [...givers.slice(0, 5).map((id) => ({ key: `g ${id}`, kind: "good", text: `${place(id)} shares`, on: { place: id } })), ...tanker.places.slice(0, 4).map((id) => ({ key: `t ${id}`, kind: "tag", text: "Tanker", on: { place: id } }))],
          bands: gives.slice(0, 16).map((g) => ({ key: `g ${g.from} ${g.to}`, look: "dots", colour: LINE.share, strong: 0.95, wide: 0.7, y: 0.22, walk: [g.from, g.to] })),
        },
      });
    } else if (kind === "reopen") {
      red.delete(step.pipe);
      state = step.state;
      trucks = [];
      found = Math.max(0, found - 1);
      const { fed } = supply(net, state);
      homes = new Map([...homes].map(([id, look]) => [id, look.state === "dry" && fed.has(id) ? { state: "wait", share: 0 } : look]));
      add({ day, kind, pipe: step.pipe, title: "The wrong pipe opens again", look: `pipe:${step.pipe}`, text: [`The pipe ${between(step.pipe)} is fine. The search goes on with what this day has shown.`], view: { marks: [{ key: "again", kind: "good", text: "Open again", on: { pipe: step.pipe } }] } });
    } else if (kind === "tank") {
      add({
        day, kind, title: step.places.length === 1 ? `${place(step.places[0])} has to wash its own tank` : `${many(step.places.length, "building")} have to wash their own tanks`, look: step.places.length > 1 ? `round:${step.places.join(",")}` : `place:${step.places[0]}`,
        text: [`The neighbours on the same pipe have clean water. So the dirt sits in the building's own tank, not in the pipe. ${step.places.length === 1 ? "The building's website tells" : "The buildings' websites tell"} the caretaker.`],
        view: { marks: step.places.map((id) => ({ key: `t ${id}`, kind: "care", text: "Own tank", on: { place: id } })) },
      });
    } else if (kind === "repair") {
      for (const job of step.jobs) {
        const name = place(net.all.get(job.pipe).a);
        const dig = `${whole(job.to - job.from)} m`;
        add({
          day, kind, pipe: job.pipe, seconds: 10, look: `pipe:${job.pipe}`,
          title: job.real ? `Dig up ${dig}, not ${whole(job.metres)}` : "The worker finds nothing broken here",
          text: job.real ? [`The worker tests the water in the middle of the closed pipe. Dirty there: the leak lies before that spot. Clean: after it. Every test halves the rest, until ${dig} are left.`] : [`The pipe ${between(job.pipe)} is whole. It is opened again, and the homes are asked again tomorrow.`],
          head: `Tests along the closed pipe, from ${name}`, table: job.tests.map((t, k) => [`Test ${k + 1}, at ${whole(t.at)} m`, t.dirty ? "dirty, so before it" : "clean, so after it"]),
          view: job.real ? {
            marks: [{ key: "dig", kind: "leak", text: "Dig here", on: { pipe: job.pipe, share: (job.from + job.to) / 2 / job.metres } }, ...job.tests.map((t, k) => ({ key: `n${k}`, kind: t.dirty ? "care" : "good", text: `${k + 1}`, on: { pipe: job.pipe, share: t.at / job.metres, high: 0.2 } }))],
            bands: [{ key: `d ${job.pipe}`, look: "strip", colour: LINE.found, wide: 3.1, pipe: job.pipe, part: [job.from / job.metres, job.to / job.metres] }],
          } : {},
        });
      }
      state = step.state;
      leaks = leaks.filter((id) => !step.jobs.some((j) => j.pipe === id));
      red = new Map();
      trucks = [];
      found = 0;
    } else if (kind !== "ways") { // Those are shown with the pipe that was closed.
      const still = [...homes.values()].filter((l) => l.state === "dirty").length;
      add({
        day, kind, seconds: 12, title: kind !== "closed" ? "No street pipe leaks" : still ? "Clean behind the repaired pipe, so the case is closed" : "Everyone says clean, so the case is closed",
        text: [kind === "closed" ? "The homes close it, not the department: behind every repaired pipe they have said that their water is clean." : "Only single buildings had dirty water, from their own tanks. No valve had to move.", ...(still ? [elsewhere(still)] : [])],
        table: kind === "closed" ? run.steps.filter((s) => s.kind === "morning").map((m) => [`Day ${m.day}`, whole(homesIn([...new Set([...m.truth.dirty, ...m.truth.tank])]))]) : [],
      });
    }
  }
  return frames;
}

/**
 * Cases to look at. Leaks and answers are drawn from a seed, so each plays the same way every time; tests/play.test.mjs
 * checks that they still show what their names say.
 */
export const CASES = [
  { id: "rain", name: "Heavy rain, two leaks", leaks: ["bazar>chitrakoot-heights", "sadbhav-society>ekta-apartments"], seed: 64, rain: true },
  { id: "none", name: "No backup pipe", leaks: ["vrindavan-society>sadbhav-society"], seed: 74 },
  { id: "wrong", name: "A wrong valve closes", leaks: ["gulmohar>lakeview"], seed: 125, rain: true },
  { id: "tank", name: "Only one building's tank", leaks: [], own: ["greenpark"], seed: 4 },
];

/** The city on a normal day, before anything happens. */
export const calmView = (net) => ({ flow: flowIn(net, { shut: [], open: [] }, []), homes: quietHomes(net, "clean"), red: [], open: [], bands: [], marks: [], rain: 0, off: false, street: null, trucks: [] });

/** While no price is known, a valve counts as much as this many metres of new pipe. It only sets the order. */
const VALVE_METRES = 10;

/**
 * What to build so that any one pipe can be closed and every home still gets water: the valves that are missing and the
 * new pipes of `better` (from city.json), the most homes helped for the money first. `price` is for one metre laid and
 * `valve` for one valve, two on every new pipe. With `money` to spend, as much is built as it pays for, otherwise the
 * first `built` things. Returns {built, can: pipes that can then be closed without dry homes, of, metres, valves, cost,
 * list}. A thing on the list is {kind: "pipe", id, a, b, metres, mm, homes, frees, with, cost, soFar} or {kind: "valve", id,
 * pipe, at, homes, frees, cost, soFar}, where `frees` are the pipes that wait for it. `with` are valves without which the new
 * pipe brings nothing, so they are part of it.
 */
export function pipesPlan(net, better, { built = 0, price = 0, valve = 0, money = 0 } = {}) {
  const metre = price || 1;
  const one = valve || VALVE_METRES * metre;
  const pipes = better.map(({ with: own = [], ...p }) => ({ kind: "pipe", ...p, with: own, valves: 2 + own.length })).map((p) => ({ ...p, worth: p.homes / (p.metres * metre + p.valves * one), cost: p.metres * price + p.valves * valve }));
  const valves = missingValves(net).filter((v) => !pipes.some((p) => p.with.some((x) => x.pipe === v.pipe && x.at === v.at))).map((v) => ({ kind: "valve", id: `valve ${v.pipe} ${v.at}`, ...v, frees: [v.pipe], worth: v.homes / one, cost: valve })).sort((x, y) => y.homes - x.homes);
  const list = [];
  let soFar = 0;
  while (pipes.length || valves.length) {
    const next = (!pipes.length || valves[0]?.worth >= pipes[0].worth ? valves : pipes).shift();
    soFar += next.cost;
    list.push({ ...next, soFar });
  }
  const paid = price && money ? list.filter((x) => x.soFar <= money).length : built;
  const [done, later] = [list.slice(0, paid), new Set(list.slice(paid).flatMap((x) => x.frees))];
  return { built: paid, can: net.pipes.filter((p) => !later.has(p.id)).length, of: net.pipes.length, metres: sum(done, (x) => x.metres ?? 0), valves: sum(done, (x) => x.valves ?? 1), cost: done.at(-1)?.soFar ?? 0, list };
}

/** One thing on that list in words, and where to look at it. */
export function thingToBuild(net, thing) {
  const { place } = namesIn(net);
  if (thing.kind === "pipe") {
    return { title: `${place(thing.a)} to ${place(thing.b)}`, small: `New pipe, ${whole(thing.metres)} m, ${thing.mm} mm${thing.with.length ? `, with a valve at ${listed(thing.with.map((v) => place(v.at)))}` : ""}, helps ${many(thing.homes, "home")}`, look: `round:${thing.a},${thing.b}` };
  }
  const { a, b } = net.all.get(thing.pipe);
  return { title: `Valve at ${place(thing.at)}`, small: `On the pipe ${a === thing.at ? `to ${place(b)}` : `from ${place(a)}`}, helps ${many(thing.homes, "home")}`, look: `pipe:${thing.pipe}` };
}

/** The list or a part of it on the map: the new pipes dotted with their length, and the new valves. */
export const plannedPipes = (list) => ({
  bands: list.filter((x) => x.kind === "pipe").map((p) => ({ key: `n ${p.id}`, look: "dots", colour: LINE.plan, wide: 2.1, y: 0.2, nodes: [p.a, p.b] })),
  marks: list.flatMap((x) => [...(x.kind === "pipe" ? [{ key: `n ${x.id}`, kind: "size", text: `${whole(x.metres)} m`, on: { between: [x.a, x.b] } }] : []), ...(x.kind === "pipe" ? x.with : [x]).map((v) => ({ key: `v ${v.pipe} ${v.at}`, kind: "size", text: "Valve", on: { valve: v.pipe, at: v.at } }))]),
});
