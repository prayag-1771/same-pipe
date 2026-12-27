// Cut one pipe off, and bring the homes behind it clean water another way.
//
// A network is {tanks, places, pipes, links}. A pipe is {id, a, b, metres, mm, year, valves: [at a, at b]}.
// Links are the backup pipes: whole, but shut on a normal day. A state of the valves is
// {shut: [pipe ids], open: [link ids]}.
//
// A way round has to pass five checks: enough pressure at every tap, no pipe under more pressure than
// it can take (worst at night, when nobody draws water), no water so fast that it stirs up rust,
// enough water in the helping tank, and no tank left joined to another. Of those that pass, the shortest one is taken.
// Pure functions: no page, no network, no clock.
import { FASTEST, LEAST_PRESSURE, LITRES_A_DAY, NEW_PIPE_TAKES, OLD, OLD_PIPE_MARGIN, THIS_YEAR, drawnBy, flowsIn, speedIn } from "./pressure.js";

/** To wash a pipe, this many times its own water is let through. */
export const WASH_TIMES = 3;
/** Widths a new pipe can have, in mm. */
export const NEW_WIDTHS = [100, 150, 200, 250, 300];

const sum = (list, of) => list.reduce((n, x) => n + of(x), 0);

/** Look-ups that every other function here needs. Made once for each network. */
export function ready(net) {
  if (net.at) {
    return net;
  }
  const at = new Map([...net.tanks, ...net.places].map((n) => [n.id, n]));
  const all = new Map([...net.pipes, ...net.links].map((p) => [p.id, p]));
  const beside = new Map([...at.keys()].map((id) => [id, []]));
  for (const p of all.values()) {
    beside.get(p.a).push(p);
    beside.get(p.b).push(p);
  }
  const made = { ...net, at, all, beside, isLink: new Set(net.links.map((l) => l.id)), isTank: new Set(net.tanks.map((t) => t.id)) };
  // How much each pipe can take. An old one is trusted with little more than it stands every night.
  made.takes = new Map();
  const today = supply(made, {});
  for (const p of all.values()) {
    const night = Math.max(...[p.a, p.b].map((id) => levelAt(made, today, id))) - Math.min(at.get(p.a).ground, at.get(p.b).ground);
    made.takes.set(p.id, THIS_YEAR - p.year >= OLD ? Math.min(NEW_PIPE_TAKES, night * OLD_PIPE_MARGIN) : NEW_PIPE_TAKES);
  }
  return made;
}

const levelAt = (net, state, id) => (net.isTank.has(id) ? net.at.get(id).level : net.at.get(state.fed.get(id)?.tank)?.level ?? 0);
const other = (pipe, id) => (pipe.a === id ? pipe.b : pipe.a);
/** Whether a link or a new pipe leads from a place with water, or straight from a tank, into a dry group. */
const leadsIn = (net, fed, mine, { a, b }) => mine.has(a) !== mine.has(b) && [mine.has(a) ? b : a].every((id) => net.isTank.has(id) || fed.has(id));

/** The pipes that can carry water in a state of the valves. */
const usable = (net, { shut = [], open = [] }) => {
  const no = new Set(shut);
  const yes = new Set(open);
  return (p) => !no.has(p.id) && (!net.isLink.has(p.id) || yes.has(p.id));
};

/**
 * Who gets water, from which tank, over which pipe and how far. Returns {fed: Map, dry: [ids]};
 * `fed` holds {tank, pipe, from, metres} for every place that gets water.
 */
export function supply(net, state) {
  const carries = usable(net, state);
  const fed = new Map();
  const edge = net.tanks.map((t) => ({ id: t.id, tank: t.id, metres: 0 }));
  while (edge.length) {
    let k = 0;
    for (let i = 1; i < edge.length; i += 1) {
      if (edge[i].metres < edge[k].metres) {
        k = i;
      }
    }
    const [here] = edge.splice(k, 1);
    if (here.pipe) {
      if (fed.has(here.id)) {
        continue;
      }
      fed.set(here.id, { tank: here.tank, pipe: here.pipe, from: here.from, metres: here.metres });
    }
    for (const p of net.beside.get(here.id)) {
      const next = other(p, here.id);
      if (carries(p) && !net.isTank.has(next) && !fed.has(next)) {
        edge.push({ id: next, tank: here.tank, pipe: p.id, from: here.id, metres: here.metres + p.metres });
      }
    }
  }
  return { fed, dry: net.places.filter((p) => !fed.has(p.id)).map((p) => p.id) };
}

/**
 * What has to be shut so that no water passes one pipe. Normally that is the nearest valve at each
 * of its ends. Where a valve is missing, the place there goes dry too, and the next valves around it
 * are shut instead. Returns {pipes: [cut off together], places: [without water], shut: [pipe ids],
 * valves: [{pipe, at}]}.
 */
export function pieceOf(net, id) {
  const pipes = new Set([id]);
  const places = new Set();
  const shut = new Set([id]);
  const valves = [];
  const queue = [id];
  while (queue.length) {
    const p = net.all.get(queue.pop());
    [p.a, p.b].forEach((end, i) => {
      if (p.valves[i] || net.isTank.has(end)) {
        valves.push({ pipe: p.id, at: end });
        return;
      }
      if (places.has(end)) {
        return;
      }
      places.add(end);
      for (const next of net.beside.get(end)) {
        if (pipes.has(next.id)) {
          continue;
        }
        shut.add(next.id);
        if (next.valves[next.a === end ? 0 : 1]) {
          valves.push({ pipe: next.id, at: end });
        } else {
          pipes.add(next.id);
          queue.push(next.id);
        }
      }
    });
  }
  return { pipes: [...pipes], places: [...places], shut: [...shut], valves };
}

/**
 * Pressure at every place while the water is on, the pressure every pipe stands at night, the speed
 * in it, and what each tank gives. `only` limits the draw to some places, as when a street gets its
 * water at an hour of its own. `near` limits the work to the parts that hold one of these places.
 */
export function pressures(net, state, { only = null, near = null } = {}) {
  const now = supply(net, state);
  const carries = usable(net, state);
  const inUse = [...net.all.values()].filter((p) => carries(p) && [p.a, p.b].every((id) => net.isTank.has(id) || now.fed.has(id)));
  // Tanks joined by open pipes push into each other, so they are looked at together.
  const group = new Map(net.tanks.map((t) => [t.id, t.id]));
  const root = (t) => (group.get(t) === t ? t : root(group.get(t)));
  const tankOf = (id) => (net.isTank.has(id) ? id : now.fed.get(id).tank);
  for (const p of inUse) {
    group.set(root(tankOf(p.a)), root(tankOf(p.b)));
  }
  const at = new Map();
  const pipes = new Map();
  const gives = new Map();
  let joined = false;
  const wanted = near && new Set(near.filter((id) => now.fed.has(id)).map((id) => root(tankOf(id))));
  for (const name of new Set(net.tanks.map((t) => root(t.id)))) {
    if (wanted && !wanted.has(name)) {
      continue;
    }
    const tanks = net.tanks.filter((t) => root(t.id) === name);
    const places = net.places.filter((p) => now.fed.has(p.id) && root(now.fed.get(p.id).tank) === name);
    const mine = inUse.filter((p) => root(tankOf(p.a)) === name);
    joined ||= tanks.length > 1;
    const { head, flow } = flowsIn(tanks, places.map((p) => ({ id: p.id, draws: !only || only.has(p.id) ? drawnBy(p.homes) : 0 })), mine);
    const level = Math.max(...tanks.map((t) => t.level));
    for (const p of places) {
      at.set(p.id, head.get(p.id) - p.ground);
    }
    for (const p of mine) {
      const q = flow.get(p.id);
      pipes.set(p.id, { flow: q, speed: speedIn(p, q), night: level - Math.min(net.at.get(p.a).ground, net.at.get(p.b).ground) });
    }
    for (const t of tanks) {
      gives.set(t.id, sum(places.filter((p) => now.fed.get(p.id).tank === t.id), (p) => p.homes) * LITRES_A_DAY);
    }
  }
  return { ...now, at, pipes, gives, joined };
}

/** Everything that is wrong with a state of the valves, worst first within each kind. */
export function faults(net, now) {
  const list = [];
  const worst = (entries, bad, make) => {
    const found = entries.filter(bad);
    if (found.length) {
      list.push({ ...make(found), others: found.length - 1 });
    }
  };
  worst([...now.at], ([, metres]) => metres < LEAST_PRESSURE, (all) => {
    const [place, metres] = all.reduce((a, b) => (b[1] < a[1] ? b : a));
    return { what: "weak", place, metres };
  });
  worst([...now.pipes], ([id, p]) => p.night > net.takes.get(id) + 0.05, (all) => {
    const [pipe, p] = all.reduce((a, b) => (b[1].night - net.takes.get(b[0]) > a[1].night - net.takes.get(a[0]) ? b : a));
    return { what: "strong", pipe, metres: p.night, takes: net.takes.get(pipe) };
  });
  worst([...now.pipes], ([, p]) => p.speed > FASTEST, (all) => {
    const [pipe, p] = all.reduce((a, b) => (b[1].speed > a[1].speed ? b : a));
    return { what: "fast", pipe, speed: p.speed };
  });
  worst([...now.gives], ([id, litres]) => litres > net.at.get(id).litres, (all) => {
    const [tank, litres] = all[0];
    return { what: "tank", tank, short: litres - net.at.get(tank).litres };
  });
  if (now.joined) {
    list.push({ what: "joined", others: 0 });
  }
  return list;
}

/** The places without water, in groups that are still joined to each other. */
export function dryGroups(net, state, never = []) {
  const { dry } = supply(net, state);
  const left = new Set(dry.filter((id) => !never.includes(id)));
  const carries = usable(net, state);
  const groups = [];
  while (left.size) {
    const [first] = left;
    const group = [];
    const queue = [first];
    left.delete(first);
    while (queue.length) {
      const id = queue.pop();
      group.push(id);
      for (const p of net.beside.get(id)) {
        const next = other(p, id);
        if (carries(p) && left.has(next)) {
          left.delete(next);
          queue.push(next);
        }
      }
    }
    groups.push(group);
  }
  return groups.sort((a, b) => sum(b, (id) => net.at.get(id).homes) - sum(a, (id) => net.at.get(id).homes));
}

/** How long it takes to wash the pipes that water now runs through another way round, in minutes. */
function washing(net, now, before, group) {
  const turned = [...now.pipes].filter(([id, p]) => group.has(net.all.get(id).a) || group.has(net.all.get(id).b) || Math.sign(p.flow) !== Math.sign(before.pipes.get(id)?.flow ?? 0));
  const slowest = Math.max(...turned.map(([id, p]) => net.all.get(id).metres / Math.max(0.1, p.speed)));
  return Math.max(10, Math.ceil((WASH_TIMES * slowest) / 60 / 5) * 5);
}

/** One way round, looked at with numbers. `add` is what changes: links to open and pipes to shut. */
function look(net, state, before, group, add, { later = false } = {}) {
  const next = { shut: [...(state.shut ?? []), ...(add.shut ?? [])], open: [...(state.open ?? []), ...add.open] };
  const mine = new Set(group);
  const now = pressures(net, next, { near: group, ...(later ? { only: mine } : {}) });
  const known = new Set(before.faults.map((f) => `${f.what} ${f.place ?? f.pipe ?? f.tank ?? ""}`));
  const problems = faults(net, now).filter((f) => !known.has(`${f.what} ${f.place ?? f.pipe ?? f.tank ?? ""}`));
  if (group.some((id) => !now.fed.has(id))) {
    problems.push({ what: "dry", others: 0 });
  }
  const reached = [...now.fed].filter(([id]) => mine.has(id));
  const low = [...now.at].filter(([id]) => mine.has(id)).reduce((a, b) => (b[1] < a[1] ? b : a), [null, Infinity]);
  const used = add.open.map((id) => net.all.get(id));
  return {
    open: add.open, shut: add.shut ?? [], later, state: next, now, problems, ok: problems.length === 0,
    tanks: [...new Set(reached.map(([, f]) => f.tank))],
    metres: Math.round(Math.min(...reached.filter(([, f]) => add.open.includes(f.pipe)).map(([, f]) => f.metres), Infinity)),
    lowest: { place: low[0], metres: low[1] },
    highest: [...now.pipes].map(([pipe, p]) => ({ pipe, metres: p.night, takes: net.takes.get(pipe) })).filter((p) => mine.has(net.all.get(p.pipe).a) || mine.has(net.all.get(p.pipe).b)).reduce((a, b) => (b.metres > a.metres ? b : a), { metres: 0 }),
    fastest: used.map((l) => ({ pipe: l.id, speed: now.pipes.get(l.id)?.speed ?? 0 })).reduce((a, b) => (b.speed > a.speed ? b : a), { speed: 0 }),
    left: Math.min(...[...new Set(reached.map(([, f]) => f.tank))].map((t) => net.at.get(t).litres - (now.gives.get(t) ?? 0))),
    wash: washing(net, now, before, mine),
  };
}

/**
 * The ways to bring water to one dry group, shortest first, each with what speaks against it.
 * Tried in this order, and only while nothing works: one link; one link at an hour of its own, after
 * the others have had their water; two links, with the group split between them.
 * Returns {best, tried}.
 */
export function waysFor(net, state, group) {
  const mine = new Set(group);
  const before = pressures(net, state);
  before.faults = faults(net, before);
  const links = net.links.filter((l) => !(state.open ?? []).includes(l.id) && !(state.shut ?? []).includes(l.id) && leadsIn(net, before.fed, mine, l));
  const byLength = (a, b) => a.metres - b.metres;
  const tried = links.map((l) => look(net, state, before, group, { open: [l.id] })).sort(byLength);
  let best = tried.find((w) => w.ok);
  if (!best) {
    const pressureOnly = tried.filter((w) => w.problems.every((p) => p.what === "weak" || p.what === "fast"));
    best = pressureOnly.map((w) => look(net, state, before, group, { open: w.open }, { later: true })).find((w) => w.ok);
  }
  if (!best && links.length > 1) {
    const inside = net.pipes.filter((p) => mine.has(p.a) && mine.has(p.b) && !(state.shut ?? []).includes(p.id));
    const pairs = links.flatMap((a, i) => links.slice(i + 1).map((b) => [a.id, b.id]));
    best = pairs.flatMap((open) => inside.map((p) => look(net, state, before, group, { open, shut: [p.id] }))).filter((w) => w.ok).sort(byLength)[0];
  }
  return { best: best ?? null, tried };
}

/**
 * Cut off the piece around a pipe and find water for everyone behind it.
 * Returns {piece, state, groups: [{places, homes, best, tried}], dry: [places that stay without]}.
 */
export function cutOff(net, id, state = {}) {
  const piece = pieceOf(net, id);
  let next = { shut: [...new Set([...(state.shut ?? []), ...piece.shut])], open: [...(state.open ?? [])] };
  const had = new Set(supply(net, state).fed.keys());
  const groups = [];
  for (const places of dryGroups(net, next, piece.places).filter((g) => g.some((p) => had.has(p)))) {
    const { best, tried } = waysFor(net, next, places);
    groups.push({ places, homes: sum(places, (p) => net.at.get(p).homes), best, tried });
    if (best) {
      next = best.state;
    }
  }
  const dry = supply(net, next).dry.filter((p) => had.has(p));
  return { piece, state: next, groups, dry };
}

/** What a new pipe costs, compared with others: digging a metre costs as much as 200 mm of width. */
export const costOf = ({ metres, mm }) => metres * (200 + mm);

const newPipe = ({ a, b, metres }, mm) => ({ id: `${a}+${b}`, a, b, metres, mm, year: THIS_YEAR, valves: [true, true] });
/** What could be laid: every street without a backup pipe, in every width. Beside a pipe that is there already, it is a second one. */
const canBeLaid = (net, streets) => {
  const has = new Set(net.links.flatMap((l) => [`${l.a} ${l.b}`, `${l.b} ${l.a}`]));
  return streets.filter((s) => !has.has(`${s.a} ${s.b}`)).flatMap((s) => NEW_WIDTHS.map((mm) => newPipe(s, mm)));
};

/**
 * The cheapest new pipe that would bring one dry group water. `streets` are the pairs of places a
 * pipe could be laid between, {a, b, metres}. Returns {pipe, way} or null.
 */
export function newPipeFor(net, state, group, streets) {
  const mine = new Set(group);
  const before = pressures(net, state);
  before.faults = faults(net, before);
  const options = canBeLaid(net, streets).filter((s) => leadsIn(net, before.fed, mine, s)).sort((x, y) => costOf(x) - costOf(y));
  for (const pipe of options) {
    const way = look(withLinks(net, [pipe]), state, before, group, { open: [pipe.id] });
    if (way.ok) {
      return { pipe, way };
    }
  }
  return null;
}

/** The same network with more backup pipes. */
export const withLinks = (net, more) => ready({ name: net.name, tanks: net.tanks, places: net.places, pipes: net.pipes, links: [...net.links, ...more] });

/** The same network with a valve at both ends of every pipe. */
export const withValves = (net) => ready({ name: net.name, tanks: net.tanks, places: net.places, pipes: net.pipes.map((p) => ({ ...p, valves: [true, true] })), links: net.links });

/** Close every pipe in turn, and list the ones that leave homes without water: [{pipe, places, homes, state}]. */
export function gapsIn(net) {
  return net.pipes.flatMap((p) => {
    const cut = cutOff(net, p.id);
    return cut.groups.filter((g) => !g.best).map((g) => ({ pipe: p.id, places: g.places, homes: g.homes, state: cut.state }));
  });
}

/**
 * What makes any one pipe closable without dry homes at the lowest cost: newPipesFor() for the network as it is once its
 * missing valves are there. A place at the end of a pipe needs both, so such a valve is listed with its new pipe.
 */
export function newPipesAndValves(net, streets) {
  const { pipes, ...rest } = newPipesFor(withValves(net), streets);
  const missing = missingValves(net);
  const gaps = gapsIn(withValves(net));
  return { ...rest, pipes: pipes.map((p) => {
    const valves = missing.filter((v) => p.frees.includes(v.pipe) && gaps.find((g) => g.pipe === v.pipe).places.includes(v.at)).map(({ pipe, at }) => ({ pipe, at }));
    return valves.length ? { ...p, with: valves } : p;
  }) };
}

/**
 * The cheapest set of new pipes found with which any one pipe can be closed and everyone still gets
 * water. The best next one is added each time: the most homes brought back, over all gaps, for its
 * cost. Returns {pipes: [{...pipe, homes, frees}] in the order to build them, left: [gaps no pipe closes]}. `frees` are the
 * pipes that can be closed without dry homes from then on.
 */
export function newPipesFor(net, streets, { most = 40 } = {}) {
  const options = canBeLaid(net, streets);
  let now = net;
  let gaps = gapsIn(net);
  const pipes = [];
  const asItIs = (g) => {
    const before = pressures(now, g.state);
    before.faults = faults(now, before);
    return before;
  };
  /** The gaps that one new pipe closes by itself, at the usual hour or at one of its own. */
  const closedBy = (pipe, list, befores) => {
    const more = withLinks(now, [pipe]);
    return list.filter((g, i) => leadsIn(net, befores[i].fed, new Set(g.places), pipe) && [false, true].some((later) => look(more, g.state, befores[i], g.places, { open: [pipe.id] }, { later }).ok));
  };
  while (gaps.length && pipes.length < most) {
    const befores = gaps.map(asItIs);
    let best = null;
    for (const pipe of options.filter((o) => !pipes.some((p) => p.id === o.id))) {
      const helps = gaps.filter((g, i) => leadsIn(net, befores[i].fed, new Set(g.places), pipe));
      const could = sum(helps, (g) => g.homes);
      if (!could || (best && could / costOf(pipe) <= best.worth)) {
        continue;
      }
      const homes = sum(closedBy(pipe, gaps, befores), (g) => g.homes);
      const worth = homes / costOf(pipe);
      if (homes && (!best || worth > best.worth)) {
        best = { pipe, worth };
      }
    }
    if (!best) {
      break;
    }
    pipes.push(best.pipe);
    now = withLinks(now, [best.pipe]);
    gaps = gapsIn(now);
  }
  // A pipe chosen early can become needless once the later ones are there. The dearest go first.
  for (const pipe of [...pipes].sort((a, b) => costOf(b) - costOf(a))) {
    const others = pipes.filter((p) => p !== pipe);
    const without = withLinks(net, others);
    if (gapsIn(without).length <= gaps.length) {
      pipes.splice(pipes.indexOf(pipe), 1);
      now = without;
    }
  }
  // What each of those that stay brings, in this order.
  let still = gapsIn(net);
  const list = pipes.map((pipe) => {
    const closed = closedBy(pipe, still, still.map(asItIs));
    still = still.filter((g) => !closed.includes(g));
    return { ...pipe, homes: sum(closed, (g) => g.homes), frees: closed.map((g) => g.pipe) };
  });
  return { pipes: list, left: gaps, net: now };
}

/** Ends of pipes that have no valve, with the homes that go dry for want of it: [{pipe, at, homes}]. */
export const missingValves = (net) => [...net.all.values()].flatMap((p) => [p.a, p.b].flatMap((at, i) => (p.valves[i] || net.isTank.has(at) ? [] : [{ pipe: p.id, at, homes: net.at.get(at).homes }])));
