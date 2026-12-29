// The water department's desk. It runs the same loop as the simulated city, but here the homes' answers come from
// the buildings' own websites, and the repairs from the department's log. The department knows the pipes, the
// buildings know their taps, and only both together show which piece leaks. The valves around it close by themselves.
// The backup supply starts when somebody at the department has pressed one button.
// What comes out for the buildings is one small file: for each day which pipes are closed, which way the water
// comes, from when, and who gives water to whom.
// Pure functions: no page, no network, no clock.
import { clockOf } from "./arrival.js";
import { ready, supply } from "./backup.js";
import { webAddress } from "./neighbours.js";
import { nearBy } from "./notes.js";
import { METRES_PER_MINUTE } from "./pipe.js";
import { loop } from "./rescue.js";
import { halve, shareWater } from "./share.js";
import { knownOn, minutes, onDay } from "./story.js";

/** The streets of one tank, as a network of its own: the department looks for a leak tank by tank. */
export function areaOf(city, tank) {
  const mine = new Set([tank, ...city.places.filter((p) => p.tank === tank).map((p) => p.id)]);
  const inside = (list) => list.filter((p) => mine.has(p.a) && mine.has(p.b));
  return ready({ name: city.name, tanks: city.tanks.filter((t) => t.id === tank), places: city.places.filter((p) => mine.has(p.id)), pipes: inside(city.pipes), links: inside(city.links) });
}

/** What one building's website says about one day, as the loop reads it. Nothing when nobody there has answered. On the
 *  first day of a case, an answer from the two days before stands in, with its age. */
function saidOn(site, day, first) {
  const { dirty, clean, pipeTap, chlorine, ago } = (first ? knownOn : onDay)(site, day);
  return dirty + clean || pipeTap || chlorine ? { dirty, clean, ...(pipeTap && { tap: pipeTap }), ...(chlorine && { chlorine }), ...(ago && { ago }) } : null;
}

/** The buildings' websites and the department's log, as the loop's city. `looks` collects the street taps it wants looked at.
 *  `log` is {turned: {day: "HH:MM"}, approved: {day: "HH:MM"}, repairs: {day: [{pipe, at}]}, taps: {day: {place: "dirty" | "clean"}}}:
 *  when valves turned, when the backup supply was started, where the crews found a leak, and the street taps the
 *  department's own people looked at. */
function told(net, sites, log, lastDay, looks) {
  let today = 0;
  return {
    goesOn: true,
    starts: (day) => Boolean(log.approved?.[day]),
    morning(state, day, first) {
      if (day > lastDay) {
        return null;
      }
      today = day;
      const { dry } = supply(net, state);
      const said = Object.fromEntries(sites.filter((s) => net.at.has(s.id) && !dry.includes(s.id)).map((s) => [s.id, saidOn(s, day, first)]).filter(([, answers]) => answers));
      for (const [id, tap] of Object.entries(log.taps?.[day] ?? {})) {
        said[id] = { dirty: 0, clean: 0, ...said[id], tap };
      }
      const dirty = Object.keys(said).filter((id) => said[id].dirty > said[id].clean);
      const near = new Map(sites.map((s) => [s.id, nearBy(s, day)]).filter(([id, list]) => net.at.has(id) && list));
      return { said, dry, near, truth: { dirty: new Set(dirty), tank: new Set(), dry: new Set(dry) } };
    },
    tap(id) { // Whoever looks today, the answer comes with the building's next file.
      looks.set(today, [...(looks.get(today) ?? []), id]);
      return null;
    },
    wash: () => [], // Told to wash, but nobody has said yet that it is done.
    repair(found, { day }) {
      const done = (log.repairs?.[day] ?? []).filter((r) => found.includes(r.pipe));
      return done.length ? done.map(({ pipe, at }) => {
        const { metres } = net.all.get(pipe);
        return { pipe, real: true, metres, ...halve(metres, (spot) => spot > at) };
      }) : null;
    },
  };
}

/** Everything the desk did up to `day`, as loop() gives it, and `looks`: the street taps it wanted looked at, by day. */
export function worksUpTo(net, sites, day, log = {}) {
  const looks = new Map();
  return { ...loop(net, told(net, sites, log, day, looks), { most: day, now: { hours: true } }), looks };
}

/**
 * How each place's water runs in a state of the valves, against a normal day: null for the usual way, "none", or
 * {by, into, later, after}. `into` is the building where the backup pipe comes in, `by` the building it comes from,
 * `later` how many minutes longer the water is on its way than usual, and `after` how many it needs from `by`.
 */
export function waysIn(net, state) {
  const usual = supply(net, {}).fed;
  const { fed } = supply(net, state);
  return (id) => {
    if (!fed.has(id)) {
      return "none";
    }
    let round = null;
    for (let at = id; fed.has(at); at = fed.get(at).from) {
      const { from, pipe } = fed.get(at);
      if (pipe !== usual.get(at)?.pipe && net.isLink.has(pipe)) {
        round = { by: from, into: at };
      }
    }
    const walk = (metres) => Math.max(0, Math.ceil(metres / METRES_PER_MINUTE));
    return round && { ...round, later: walk(fed.get(id).metres - usual.get(id).metres), after: walk(fed.get(id).metres - fed.get(round.by).metres) };
  };
}

/** The same buildings as if no assistant had told anything about its street: what the taps alone say. */
const tapsAlone = (sites) => sites.map((s) => ({ ...s, days: s.days.map(({ told: _, ...d }) => d) }));

/** Everyone who got water through a pipe when it was closed. */
const behind = (steps, pipe) => steps.filter((s) => s.kind === "close" && s.pipe === pipe).flatMap((s) => [...s.piece.places, ...s.groups.flatMap((g) => g.places)]);

/**
 * What the department's website publishes for the buildings, from what worksUpTo() gave:
 * [{
 *   day, turned: "HH:MM" when valves turned that day, approved: "HH:MM" when somebody at the department started the
 *   backup supply that day. The day's answers are then about the water before,
 *   starts: homes       how many homes get water as soon as somebody starts it,
 *   maybe: [{from, to, metres, sure, now?}]  the pipes among which the taps alone could not decide, so no valve moved.
 *                       `now` is how likely each is with what the buildings' assistants then told about their streets,
 *   closed: [{from, to, metres, sure, since}], repaired: [{from, to, metres, tests, dug}],
 *   buildings: {id: {
 *     water: {by, into, later}         the way that day's water comes, when it is not the usual one. On the day it is
 *                                      started also {at, wash}: when it is here, and how long it only washes the pipes
 *     wait: {by, into}                 its pipe is closed, and water comes this way as soon as the backup supply starts
 *     none: true                       no water from now on, until the repair
 *     from: [{id, homes, metres}]      who gives this building clean water
 *     tanker: homes                    how many of its homes a tanker serves
 *     gives: [{id, homes, metres}]     whom this building gives water
 *     through: [ids]                   whose water now runs through this building's street
 *     look: true                       the department asks for a look at the street tap
 *     tank: true                       the dirt is in the building's own tank
 *   }}
 * }]
 */
export function publicDays(net, sites, { steps, desk, looks }, log = {}) {
  const mine = sites.filter((s) => net.at.has(s.id));
  const toldOn = (day) => mine.some((s) => s.days.find((d) => d.day === day)?.told);
  const alone = desk.some((d) => toldOn(d.day)) ? worksUpTo(net, tapsAlone(sites), desk.at(-1).day, log).desk : desk;
  const foundOn = (pipe) => steps.find((s) => s.kind === "found" && s.pipe === pipe);
  const piece = (id) => ({ from: net.all.get(id).a, to: net.all.get(id).b, metres: net.all.get(id).metres });
  return desk.map((d) => {
    const today = steps.filter((s) => s.day === d.day);
    const facts = new Map(mine.map((s) => [s.id, onDay(s, d.day)]));
    const saysClean = (id) => facts.get(id)?.clean > 0 && !facts.get(id).dirty;
    const [came, now, wanted] = [waysIn(net, d.came), waysIn(net, d.now), waysIn(net, d.wanted)];
    const shut = d.repaired ? [] : d.found;
    const turned = today.some((s) => s.kind === "close") ? log.turned?.[d.day] : undefined;
    const waits = (id) => now(id) === "none" && wanted(id) !== "none";
    // Started today: before, these buildings were dry or got the water of the closed pipe.
    const isNew = (id) => Boolean(now(id)) && now(id) !== "none" && JSON.stringify(now(id)) !== JSON.stringify(came(id));
    const approved = mine.some((s) => isNew(s.id)) ? log.approved?.[d.day] : undefined;
    // Until their homes have said "clean" after the pipe was closed, those behind it get their drinking water elsewhere.
    const waiting = [...new Set(d.found.flatMap((pipe) => behind(steps, pipe).filter((id) => foundOn(pipe).day === d.day || !saysClean(id))))];
    const { gives, tanker } = shareWater(waiting.map((id) => net.at.get(id)), mine.filter((s) => !waiting.includes(s.id) && now(s.id) !== "none" && saysClean(s.id)).map((s) => net.at.get(s.id)));
    const left = new Map(waiting.map((id) => [id, net.at.get(id).homes - gives.filter((g) => g.to === id).reduce((n, g) => n + g.homes, 0)]));
    const pairs = (key, other, id) => gives.filter((g) => g[key] === id).map((g) => ({ id: g[other], homes: g.homes, metres: g.metres }));
    const way = (id) => (approved ? now(id) : came(id));
    const wash = (id) => steps.findLast((s) => s.kind === "ways" && s.best && s.day <= d.day && s.places.includes(id))?.best.wash;
    /** When new water is at a building on the day the backup supply starts. Never before the day's own water could be. */
    const at = (id, { after, later }) => clockOf(Math.max(minutes(approved) + after, facts.get(id).minute + later));
    const look = !d.tanks.length || shut.length ? [] : d.tanks.filter((id) => !facts.get(id)?.pipeTap && !log.taps?.[d.day]?.[id]);
    const entry = (id) => {
      const water = way(id);
      const [from, to] = [pairs("to", "from", id), pairs("from", "to", id)];
      const through = mine.filter((s) => way(s.id)?.by === id).map((s) => s.id);
      return {
        ...(water && water !== "none" && !waits(id) && { water: { by: water.by, into: water.into, later: water.later, ...(approved && isNew(id) && { at: at(id, water), wash: wash(id) }) } }),
        ...(waits(id) && { wait: { by: wanted(id).by, into: wanted(id).into } }),
        ...(now(id) === "none" && !waits(id) && { none: true }),
        ...(from.length && { from }),
        ...(left.get(id) > 0 && { tanker: left.get(id) }),
        ...(to.length && { gives: to }),
        ...(through.length && { through }),
        ...(look.includes(id) && { look: true }),
        ...(d.tanks.includes(id) && !look.includes(id) && { tank: true }),
      };
    };
    const starts = mine.filter((s) => waits(s.id)).reduce((n, s) => n + net.at.get(s.id).homes, 0);
    const heard = toldOn(d.day);
    const { between } = heard ? alone.find((a) => a.day === d.day) : d;
    const chances = new Map(today.find((s) => s.kind === "found")?.view ?? d.view);
    return {
      day: d.day, ...(turned && { turned }), ...(approved && { approved }), ...(starts && { starts }),
      ...(between.length > 1 && { maybe: between.map(([pipe, sure]) => ({ ...piece(pipe), sure, ...(heard && { now: chances.get(pipe) ?? 0 }) })) }),
      closed: shut.map((pipe) => ({ ...piece(pipe), sure: foundOn(pipe).sure, since: foundOn(pipe).day })),
      repaired: (today.find((s) => s.kind === "repair")?.jobs ?? []).map((j) => ({ ...piece(j.pipe), tests: j.tests.length, dug: Math.round(j.to - j.from) })),
      buildings: Object.fromEntries(mine.map((s) => [s.id, entry(s.id)]).filter(([, e]) => Object.keys(e).length)),
    };
  });
}

/** The backup pipes that run between two of these buildings, for the maps on their pages. They are closed on a normal day. */
export const backupPipes = (net, sites) => net.links.filter((p) => [p.a, p.b].every((id) => sites.some((s) => s.id === id))).map((p) => ({ from: p.a, to: p.b, metres: p.metres }));

/** The published days straight from the buildings' answers. */
export const worksDays = (net, sites, lastDay, log = {}) => publicDays(net, sites, worksUpTo(net, sites, lastDay, log), log);

const text = (value, most) => (typeof value === "string" ? value.replace(/\p{C}/gu, " ").trim().slice(0, most) : "");
const whole = (value, most) => (Number.isInteger(value) && value >= 0 ? Math.min(value, most) : 0);
const name = (value) => (/^[a-z][a-z0-9-]{0,39}$/.test(value ?? "") ? value : null);
const clock = (value) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(value ?? "") ? value : undefined);
const some = (value) => (Array.isArray(value) ? value.slice(0, 24) : []);
const pairsIn = (value) => some(value).map((g) => ({ id: name(g?.id), homes: whole(g?.homes, 5000), metres: whole(g?.metres, 9999) })).filter((g) => g.id && g.homes);
const pieceIn = (p) => ({ from: name(p?.from), to: name(p?.to), metres: whole(p?.metres, 9999) });
const chanceIn = (value) => Math.max(0, Math.min(1, Number(value) || 0));

/** Keep the parts of the department's file that make sense. Another site wrote it, so nothing in it is taken as it is. */
export function checkedWorks(raw, address) {
  if (!raw || typeof raw !== "object" || raw.version !== 1 || !name(raw.id)) {
    return null;
  }
  const building = (b) => {
    const { water, wait } = b ?? {};
    const tried = {
      water: name(water?.by) && name(water?.into) ? { by: water.by, into: water.into, later: whole(water.later, 240), ...(clock(water.at) && { at: water.at }), ...(whole(water.wash, 600) && { wash: whole(water.wash, 600) }) } : null,
      wait: name(wait?.by) && name(wait?.into) ? { by: wait.by, into: wait.into } : null,
      none: b?.none === true, from: pairsIn(b?.from), tanker: whole(b?.tanker, 5000), gives: pairsIn(b?.gives),
      through: some(b?.through).map(name).filter(Boolean), look: b?.look === true, tank: b?.tank === true,
    };
    return Object.fromEntries(Object.entries(tried).filter(([, value]) => (Array.isArray(value) ? value.length : value)));
  };
  return {
    id: raw.id, address, name: text(raw.name, 60) || raw.id, nameHi: text(raw.nameHi, 60), page: webAddress(raw.page || "./", address),
    backup: some(raw.backup).map(pieceIn).filter((p) => p.from && p.to),
    days: some(raw.days).map((d) => ({
      day: whole(d?.day, 31), turned: clock(d?.turned), approved: clock(d?.approved), starts: whole(d?.starts, 99999),
      maybe: some(d?.maybe).map((p) => ({ ...pieceIn(p), sure: chanceIn(p?.sure), ...(p?.now !== undefined && { now: chanceIn(p.now) }) })).filter((p) => p.from && p.to),
      closed: some(d?.closed).map((p) => ({ ...pieceIn(p), sure: chanceIn(p?.sure), since: whole(p?.since, 31) })).filter((p) => p.from && p.to),
      repaired: some(d?.repaired).map((p) => ({ ...pieceIn(p), tests: whole(p?.tests, 20), dug: whole(p?.dug, 9999) })).filter((p) => p.from && p.to),
      buildings: Object.fromEntries(Object.entries(d?.buildings && typeof d.buildings === "object" ? d.buildings : {}).slice(0, 60).filter(([id]) => name(id)).map(([id, b]) => [id, building(b)])),
    })),
  };
}

/**
 * What the department's file means for one building on one day, the most urgent first. Each is one thing to tell:
 *   look      it asks for a look at the street tap, before the building's own tank
 *   drink     clean water until its homes say "clean": {from: [{id, homes, metres}], tanker: homes}
 *   wait      its pipe is closed, and the water department has not started the backup supply yet: {pipe, turned, by}
 *   round     the water comes by another pipe: {pipe, turned, by, later, at, wash, fresh, mended}
 *   dry       no water comes, because no other pipe reaches it: {pipe, turned, fresh, mended, second}
 *   repaired  the pipes before it were replaced the day before: {pipes: how many}
 *   wash      the dirt is in its own tank, so no pipe is closed
 *   give      others fetch water here: {to: [{id, homes, metres}]}
 *   through   the water of others runs through its street: {who: [ids]}
 *   dig       the pipe outside is replaced today: {pipe, tests, dug}
 * `pipe` is a closed piece, `fresh` says that it was closed today, and `mended` that it is replaced today.
 */
export function newsFor(id, works, day) {
  const dayOf = (n) => works?.days.find((d) => d.day === n);
  const today = dayOf(day);
  if (!today) {
    return [];
  }
  const { water, wait, none, from, tanker, gives, through, look, tank } = today.buildings[id] ?? {};
  const pipe = none ? today.closed.findLast((p) => p.since === day) ?? today.closed.at(-1) : today.closed.find((p) => p.to === (water ?? wait)?.into) ?? today.closed[0];
  const about = pipe && { pipe, turned: today.turned, fresh: pipe.since === day, mended: today.repaired.some((p) => p.from === pipe.from && p.to === pipe.to) };
  const before = dayOf(day - 1);
  const cut = ["water", "wait", "none"].some((key) => before?.buildings[id]?.[key]);
  const outside = today.repaired.find((p) => p.from === id || p.to === id);
  return [
    look && { kind: "look" },
    (from || tanker) && { kind: "drink", from: from ?? [], tanker: tanker ?? 0 },
    none && about && { kind: "dry", ...about, second: today.closed.length > 1 },
    wait && about && { kind: "wait", ...about, ...wait },
    water && !none && about && { kind: "round", ...about, ...water },
    before?.repaired.length > 0 && cut && !water && !wait && !none && { kind: "repaired", pipes: before.repaired.length },
    tank && { kind: "wash" },
    gives && { kind: "give", to: gives },
    through && { kind: "through", who: through },
    outside && !water && !wait && !none && { kind: "dig", pipe: outside, tests: outside.tests, dug: outside.dug },
  ].filter(Boolean);
}

/**
 * The buildings' sites with the way their water comes on each day: `way` for the water that comes from now on, and
 * `tasted` for the water its answers are about. On the day the backup supply starts, those are still about the water
 * before, and so is a press on "the water has come" from before the valves turned: that one moves to `cameBefore`.
 * `stopped` says that no water comes at the moment.
 * A real building has no department here, and an invented one never decides anything about it.
 */
export function withWorks(sites, works) {
  const dayOf = new Map((works?.days ?? []).map((d) => [d.day, d]));
  const way = (id, day) => dayOf.get(day)?.buildings[id]?.water;
  return sites.map((site) => (site.live ? site : {
    ...site, days: site.days.map((d) => {
      const { turned, approved, buildings = {} } = dayOf.get(d.day) ?? {};
      const [today, tasted] = [way(site.id, d.day), way(site.id, approved ? d.day - 1 : d.day)];
      const stopped = Boolean(buildings[site.id]?.wait);
      const old = d.came && turned && d.came < turned && (today?.at || stopped);
      return today || tasted || old || stopped ? { ...d, ...(today && { way: today }), ...(tasted && { tasted }), ...(stopped && { stopped }), ...(old && { came: undefined, cameBefore: d.came }) } : d;
    }),
  }));
}
