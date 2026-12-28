// Small helpers for the pages with the big city. Text is always set as text, because names come from other sites.
export const $ = (id) => document.getElementById(id);

export const make = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

/** So long after opening a page still finds its final height. */
const SETTLED_MS = 6000;

/** A link to one part of a page: what is written above that part after the page has opened moves it. The page goes there
 *  again each time, until somebody touches it. What stands on the map is always in view. */
export function stayAtPart() {
  const part = $(location.hash.slice(1));
  if (!part || part.closest(".map-page")) {
    return;
  }
  const eye = new ResizeObserver(() => part.scrollIntoView({ behavior: "instant" }));
  eye.observe(document.body);
  const stop = () => eye.disconnect();
  for (const what of ["wheel", "touchstart", "keydown", "pointerdown"]) {
    addEventListener(what, stop, { once: true, passive: true });
  }
  setTimeout(stop, SETTLED_MS);
}

/** A list of facts: [[name, value]]. */
export const writeRows = (list, rows) => list.replaceChildren(...rows.map(([name, value]) => make("div", {}, make("dt", { textContent: name }), make("dd", { textContent: value }))));

/** The small table of one step: [[name, value, chosen?]] under a heading. `kind` picks its look, and in some tables a word instead of `chosen` picks a row's. */
export function writeSteps(table, kind, head, rows) {
  table.hidden = !rows.length;
  table.className = `steps ${kind}`;
  table.replaceChildren(make("caption", { textContent: head }), make("tbody", {}, ...rows.map(([name, value, chosen]) => make("tr", { className: chosen === true ? "chosen" : chosen || "" }, make("th", { scope: "row", textContent: name }), make("td", { textContent: value })))));
}
