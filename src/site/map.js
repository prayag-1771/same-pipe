// Draws the pipe as a street map: buildings, the likely pipes between them, and the place
// where dirt gets in. Text is set as text, never as HTML: names come from other sites.
const SVG = "http://www.w3.org/2000/svg";

function el(name, attributes = {}, ...children) {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) {
    if (value !== undefined && value !== null) {
      node.setAttribute(key, String(value));
    }
  }
  node.append(...children);
  return node;
}

/** A street-like path: straight, then one 45-degree bend. Also gives the point halfway. */
function street(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const slant = Math.min(Math.abs(dx), Math.abs(dy));
  const bend = Math.abs(dx) >= Math.abs(dy)
    ? { x: b.x - Math.sign(dx) * slant, y: a.y }
    : { x: a.x, y: b.y - Math.sign(dy) * slant };
  const first = Math.hypot(bend.x - a.x, bend.y - a.y);
  const second = Math.hypot(b.x - bend.x, b.y - bend.y);
  const half = (first + second) / 2;
  const [p, q, t] = half <= first ? [a, bend, half / (first || 1)] : [bend, b, (half - first) / (second || 1)];
  const between = (m, n) => Array.from({ length: 13 }, (_, i) => ({ x: m.x + ((n.x - m.x) * i) / 12, y: m.y + ((n.y - m.y) * i) / 12 }));
  return { d: `M${a.x} ${a.y}L${bend.x} ${bend.y}L${b.x} ${b.y}`, points: [...between(a, bend), ...between(bend, b)], middle: { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t } };
}

/**
 * Pick a spot for a two-line label beside a stop: the one that covers the least pipe,
 * marks and other labels. `busy` holds points and earlier labels' boxes.
 */
function labelSpot(b, width, busy) {
  const half = width / 2;
  const spots = [
    { x: b.x, y: b.y - 34, anchor: "middle" }, { x: b.x, y: b.y + 33, anchor: "middle" },
    { x: b.x + 24, y: b.y - 1, anchor: "start" }, { x: b.x - 24, y: b.y - 1, anchor: "end" },
    { x: b.x + 14, y: b.y - 28, anchor: "start" }, { x: b.x - 14, y: b.y + 30, anchor: "end" },
    { x: b.x + 14, y: b.y + 30, anchor: "start" }, { x: b.x - 14, y: b.y - 28, anchor: "end" },
    { x: b.x, y: b.y - 50, anchor: "middle" }, { x: b.x, y: b.y + 48, anchor: "middle" },
  ].map((spot, order) => {
    const left = spot.anchor === "middle" ? spot.x - half : spot.anchor === "start" ? spot.x : spot.x - width;
    const box = { left, right: left + width, top: spot.y - 14, bottom: spot.y + 18 };
    const covered = busy.points.filter((p) => p.x > box.left - 6 && p.x < box.right + 6 && p.y > box.top - 6 && p.y < box.bottom + 6).length;
    const crossed = busy.boxes.filter((o) => o.left < box.right && o.right > box.left && o.top < box.bottom && o.bottom > box.top).length;
    return { ...spot, box, cost: covered + crossed * 40 + order * 0.2 };
  });
  return spots.reduce((best, spot) => (spot.cost < best.cost ? spot : best));
}

/**
 * Redraw the map.
 * `view` is {me, buildings: [{id, name, x, y, arrives, dirty, clean, message, page}],
 *   feeders, place, circle, words}. `buildings` lists only the sites that have answered.
 */
export function drawMap(svg, view) {
  const { me, buildings, feeders, place, circle, words } = view;
  const at = Object.fromEntries(buildings.map((b) => [b.id, b]));
  const first = buildings.find((b) => feeders[b.id]?.from === "main") || buildings[0];
  const main = { x: first.x - 95, y: first.y };
  const xs = [...buildings.map((b) => b.x), main.x];
  const ys = buildings.map((b) => b.y);
  const box = { left: Math.min(...xs) - 60, top: Math.min(...ys) - 75, right: Math.max(...xs) + 95, bottom: Math.max(...ys) + 75 };
  svg.setAttribute("viewBox", `${box.left} ${box.top} ${box.right - box.left} ${box.bottom - box.top}`);
  const busy = { points: [{ x: main.x, y: main.y - 30 }], boxes: buildings.map((b) => ({ left: b.x - 13, right: b.x + 13, top: b.y - 13, bottom: b.y + 13 })) };
  const layers = { ring: el("g"), pipes: el("g"), marks: el("g"), stops: el("g") };

  if (circle?.centre && at[circle.centre]) {
    layers.ring.append(el("circle", { class: "ring", cx: at[circle.centre].x, cy: at[circle.centre].y, r: 250 }));
  }
  layers.pipes.append(el("rect", { class: "tank-top", x: main.x - 17, y: main.y - 40, width: 34, height: 22, rx: 3 }),
    el("path", { class: "tank-legs", d: `M${main.x - 12} ${main.y - 18}V${main.y}M${main.x + 12} ${main.y - 18}V${main.y}M${main.x} ${main.y - 18}V${main.y}` }));
  for (const b of buildings) {
    const feeder = feeders[b.id];
    const from = feeder && feeder.from !== "main" ? at[feeder.from] : main;
    if (!from) {
      continue;
    }
    const line = street(from, b);
    busy.points.push(...line.points);
    const dirty = b.message === "strong" && !(place.kind === "tank" && place.before === b.id);
    const unsure = feeder && feeder.chance < 0.6;
    layers.pipes.append(el("path", { class: `pipe-line ${dirty ? "dirty" : "clean"}${unsure ? " unsure" : ""}`, d: line.d }),
      el("path", { class: `flow${dirty ? " dirty" : ""}`, d: line.d }));
  }
  if (place.kind === "pipe" && at[place.before]) {
    place.roads.filter((r) => r.chance >= 0.15).slice(0, 2).forEach((road, i) => {
      const from = road.from === "main" ? main : at[road.from];
      if (!from) {
        return;
      }
      const line = street(from, at[place.before]);
      if (i > 0) {
        layers.pipes.append(el("path", { class: "maybe-line", d: line.d }));
        busy.points.push(...line.points);
      }
      busy.boxes.push({ left: line.middle.x - 18, right: line.middle.x + 18, top: line.middle.y - 18, bottom: line.middle.y + 18 });
      layers.marks.append(leak(line.middle, i > 0 ? "?" : "!", i > 0));
    });
  }
  for (const b of buildings) {
    const facts = `${b.arrives} · ${b.dirty} ${words.thDirty.toLowerCase()} · ${b.clean} ${words.thClean.toLowerCase()}`;
    const spot = labelSpot(b, Math.max(b.name.length * 8, facts.length * 5.7), busy);
    busy.boxes.push(spot.box);
    const stop = el("a", { class: `stop ${b.message}${b.id === me ? " me" : ""}`, href: b.id === me ? "#today" : b.page });
    stop.append(el("title", {}, `${b.name}. ${words.thTime}: ${b.arrives}. ${words.thDirty}: ${b.dirty}. ${words.thClean}: ${b.clean}.`),
      el("circle", { class: "stop-ring", cx: b.x, cy: b.y, r: b.id === me ? 15 : 11 }),
      el("text", { class: "stop-name", x: spot.x, y: spot.y, "text-anchor": spot.anchor }, b.name),
      el("text", { class: "stop-facts", x: spot.x, y: spot.y + 13, "text-anchor": spot.anchor }, facts));
    if (place.kind === "tank" && place.before === b.id) {
      layers.marks.append(leak({ x: b.x + 24, y: b.y - 14 }, "!", false));
    }
    layers.stops.append(stop);
  }
  svg.replaceChildren(layers.ring, layers.pipes, layers.stops, layers.marks);
}

function leak(point, sign, maybe) {
  const spikes = Array.from({ length: 16 }, (_, i) => {
    const r = i % 2 ? 11 : 17;
    const turn = (i / 16) * 2 * Math.PI;
    return `${(point.x + r * Math.cos(turn)).toFixed(1)},${(point.y + r * Math.sin(turn)).toFixed(1)}`;
  });
  return el("g", { class: `leak${maybe ? " maybe" : ""}` }, el("polygon", { points: spikes.join(" ") }),
    el("text", { x: point.x, y: point.y + 5 }, sign));
}
