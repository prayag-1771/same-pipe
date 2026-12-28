// Small helpers for the pages with the big city. Text is always set as text, because names come from other sites.
export const $ = (id) => document.getElementById(id);

export const make = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

/** A list of facts: [[name, value]]. */
export const writeRows = (list, rows) => list.replaceChildren(...rows.map(([name, value]) => make("div", {}, make("dt", { textContent: name }), make("dd", { textContent: value }))));

/** The small table of one step: [[name, value, chosen?]] under a heading. `kind` picks its look, and in some tables a word instead of `chosen` picks a row's. */
export function writeSteps(table, kind, head, rows) {
  table.hidden = !rows.length;
  table.className = `steps ${kind}`;
  table.replaceChildren(make("caption", { textContent: head }), make("tbody", {}, ...rows.map(([name, value, chosen]) => make("tr", { className: chosen === true ? "chosen" : chosen || "" }, make("th", { scope: "row", textContent: name }), make("td", { textContent: value })))));
}
