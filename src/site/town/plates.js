// Name plates over the town, in HTML so the words stay sharp at any size.

/** The part of the picture the town may use, from the page's own layout. */
export function freeSpace(holder) {
  const box = holder.getBoundingClientRect();
  const mark = holder.querySelector(".town-window")?.getBoundingClientRect() ?? box;
  return { x: mark.left - box.left + mark.width / 2, y: mark.top - box.top + mark.height / 2, w: Math.max(80, mark.width), h: Math.max(80, mark.height), full: box };
}

export class Plates {
  /** `picture` is the canvas or drawing they stand over. */
  constructor(picture) {
    this.layer = document.createElement("div");
    this.layer.className = "town-labels";
    this.layer.setAttribute("aria-hidden", "true");
    picture.after(this.layer);
    this.all = new Map();
  }

  /** One plate for each building and each mark. The first keep their place when two would meet. */
  lay(view) {
    const wanted = [["leak", "leak"], ["maybe", "maybe"], ["ring", "ring"], ...view.buildings.map((b) => [b.id, b.id === view.me ? "building me" : "building"])];
    const names = wanted.join();
    if (names === this.names) {
      return;
    }
    this.names = names;
    this.all.clear();
    this.layer.replaceChildren(...wanted.map(([key, kind]) => {
      const node = document.createElement("div");
      node.className = `plate-label ${kind}`;
      this.all.set(key, { node, kind });
      return node;
    }));
  }

  /** `spots` says where each plate stands in the model. One without a spot is hidden. */
  write(view, spots, otherChance) {
    const put = (key, text) => {
      const p = this.all.get(key);
      if (p.text !== text) {
        p.node.textContent = text;
        p.text = text;
        p.size = null;
      }
      p.at = spots[key] || null;
    };
    view.buildings.forEach((b) => put(b.id, b.id === view.me ? `${b.name} (${view.words.here})` : b.name));
    put("leak", view.words.leak);
    put("maybe", otherChance ? view.words.maybe(otherChance) : "");
    put("ring", view.words.circle);
  }

  /**
   * Put every plate over its spot. `project` turns a spot into pixels. A plate that would
   * cover another moves up until it is clear: slowly while the camera moves, or at once.
   */
  move(project, { waiting = false, atOnce = false } = {}) {
    const taken = [];
    for (const p of this.all.values()) {
      const show = Boolean(p.at) && !(waiting && p.kind === "building");
      if (show) {
        p.size ||= { w: p.node.offsetWidth, h: p.node.offsetHeight };
        const spot = project(p.at);
        let { y } = spot;
        for (let tries = 0; tries < 6 && p.size.w; tries += 1) {
          const hit = taken.find((t) => Math.abs(t.x - spot.x) < (t.w + p.size.w) / 2 + 4 && y > t.y - t.h - 3 && y - p.size.h < t.y + 3);
          if (!hit) {
            break;
          }
          y = hit.y - hit.h - 4;
        }
        if (p.size.w) {
          taken.push({ x: spot.x, y, w: p.size.w, h: p.size.h });
        }
        p.lift = atOnce ? y - spot.y : p.lift === undefined ? 0 : p.lift + (y - spot.y - p.lift) * 0.2;
        p.node.style.transform = `translate(-50%, -100%) translate(${spot.x.toFixed(1)}px, ${(spot.y + p.lift).toFixed(1)}px)`;
      }
      if (show !== p.was) {
        p.node.classList.toggle("on", show);
        p.was = show;
      }
    }
  }

  hover(id) {
    for (const [key, p] of this.all) {
      p.node.classList.toggle("hover", key === id);
    }
  }

  remove() {
    this.layer.remove();
  }
}
