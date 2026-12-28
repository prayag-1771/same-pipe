// The labels over the big city. They move and make room for each other like the small town's, but which
// ones there are changes with every step.
import { Plates } from "../town/plates.js";

export class Marks extends Plates {
  constructor(picture, onPick) {
    super(picture, onPick);
    this.leaves = ["building", "note", "size"];
    this.loose = ["asked"];
  }

  /** `list` is [{key, kind, text, at, level}], the most important first: those keep their place when two would meet. */
  put(list) {
    const wanted = new Set(list.map((m) => m.key));
    for (const [key, p] of this.all) {
      if (!wanted.has(key)) {
        p.node.remove();
      }
    }
    this.all = new Map(list.map((m) => {
      const p = this.all.get(m.key) ?? { node: document.createElement("div") };
      const { node } = p;
      if (!node.isConnected) {
        node.dataset.id = m.key;
        this.layer.append(node);
      }
      if (p.kind !== m.kind) {
        node.className = `plate-label ${m.kind}${p.was ? " on" : ""}`;
        p.kind = m.kind;
        p.size = null;
      }
      if (p.text !== m.text) {
        node.textContent = m.text;
        p.text = m.text;
        p.size = null;
      }
      if (m.level) {
        node.dataset.level = m.level;
      } else {
        delete node.dataset.level;
      }
      p.at = m.at;
      return [m.key, p];
    }));
  }
}
