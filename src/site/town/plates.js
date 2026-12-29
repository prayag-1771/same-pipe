// Labels over the town, in HTML so the words stay sharp at any size. A thin line leads from each
// label to what it names.

/** Pixels between a label and what it names. */
const GAP = { leak: 44, maybe: 26, cut: 26, round: 26, ring: 12, note: 8 };

/** The part of the picture the town may use, from the page's own layout. */
export function freeSpace(holder) {
  const box = holder.getBoundingClientRect();
  const mark = holder.querySelector(".town-window")?.getBoundingClientRect() ?? box;
  return { x: mark.left - box.left + mark.width / 2, y: mark.top - box.top + mark.height / 2, w: Math.max(80, mark.width), h: Math.max(80, mark.height), full: box };
}

/** The direction to look at the whole town from, in degrees, so it fills the room it has. */
export function wholeAngle({ w, h }) {
  if (w < 520) {
    return { yaw: 35, pitch: 37 };
  }
  return w / h > 1.45 ? { yaw: 12, pitch: 33 } : { yaw: 24, pitch: 34 };
}

export class Plates {
  /** `picture` is the canvas or drawing they stand over. A building's label can be pressed like the building. */
  constructor(picture, onPick) {
    this.layer = document.createElement("div");
    this.layer.className = "town-labels";
    this.layer.setAttribute("aria-hidden", "true");
    const under = (event) => event.target.dataset.id ?? null;
    this.layer.addEventListener("click", (event) => onPick(under(event)));
    this.layer.addEventListener("pointerover", (event) => this.hover(under(event)));
    this.layer.addEventListener("pointerout", () => this.hover(null));
    picture.after(this.layer);
    this.corner = picture.parentElement.querySelector("[data-keep-clear]");
    this.room = picture.parentElement.querySelector("[data-label-room]");
    this.all = new Map();
    this.leaves = ["building"]; // Kinds of label that go away when what they name is out of the picture.
    this.loose = []; // Kinds that stay right over what they name, also when they cover each other.
  }

  /** One label for each building and each mark. The first keep their place when two would meet. */
  lay(view) {
    const wanted = [["leak", "leak"], ["round", "round"], ["cut", "cut"], ["maybe", "maybe"], ["ring", "ring"], ["tank", "note"], ...view.buildings.map((b) => [b.id, "building"])];
    const names = wanted.join();
    if (names === this.names) {
      return;
    }
    this.names = names;
    this.all.clear();
    this.layer.replaceChildren(...wanted.map(([key, kind]) => {
      const node = document.createElement("div");
      node.className = `plate-label ${kind}`;
      if (kind === "building") {
        node.dataset.id = key;
      }
      this.all.set(key, { node, kind });
      return node;
    }));
  }

  /** `spots` says what each label points at in the model. One without a spot is hidden. */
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
    view.buildings.forEach((b) => {
      const more = [b.id === view.me && view.words.here, b.shut && view.words.shut].filter(Boolean).join(", ");
      put(b.id, more ? `${b.name} (${more})` : b.name);
      const p = this.all.get(b.id);
      p.kind = b.id === view.me ? "building me" : "building";
      p.node.classList.toggle("me", b.id === view.me);
      p.node.dataset.level = b.level;
      p.node.classList.toggle("shut", Boolean(b.shut));
    });
    put("tank", view.words.tank);
    put("leak", view.words.leak);
    put("maybe", otherChance ? view.words.maybe(otherChance) : "");
    put("ring", view.words.circle);
    put("round", view.words.round);
    put("cut", view.words.cut);
  }

  /**
   * Put every label over its spot. `project` turns a spot into pixels. A label that would
   * cover another moves up until it is clear: slowly while the camera moves, or at once. One
   * that would end up far from its building stays away, until somebody points at the building.
   * On a page with a corner to keep clear, labels also stay whole inside the frame, and on a page
   * with boxes over the picture they stay in the room between the boxes.
   */
  move(project, { waiting = false, atOnce = false } = {}) {
    this.again = () => this.move(project, { waiting, atOnce });
    const taken = [];
    const { clientWidth: wide, clientHeight: high } = this.layer;
    const { offsetLeft: left = 0, offsetTop: top = 0, offsetWidth: across = 0, offsetHeight: down = 0 } = this.room ?? {};
    const most = high * 0.17;
    const corner = this.corner && { left: this.corner.offsetLeft, bottom: this.corner.offsetTop + this.corner.offsetHeight };
    const inside = (x, y, { w, h }) => this.room ? Math.max(left + w / 2 + 4, Math.min(left + across - w / 2 - 4, x)) : corner ? Math.max(w / 2 + 5, Math.min((y - h < corner.bottom ? corner.left : wide) - w / 2 - 5, x)) : x;
    for (const p of this.all.values()) {
      const loose = this.loose.includes(p.kind);
      let show = Boolean(p.at) && !(waiting && p.kind === "building");
      if (show) {
        p.size ||= { w: p.node.offsetWidth, h: p.node.offsetHeight };
        const spot = project(p.at);
        const gap = GAP[p.kind] ?? 14;
        let y = this.room ? Math.max(spot.y - gap, top + p.size.h) : corner && spot.y > -20 ? Math.max(spot.y - gap, p.size.h + 5) : spot.y - gap;
        let x = inside(spot.x, y, p.size);
        for (let tries = 0; tries < 6 && p.size.w && !p.pointed && !loose; tries += 1) {
          const hit = taken.find((t) => Math.abs(t.x - x) < (t.w + p.size.w) / 2 + 4 && y > t.y - t.h - 3 && y - p.size.h < t.y + 3);
          if (!hit) {
            break;
          }
          const up = hit.y - hit.h - 4;
          if (up < (this.room ? top : 0) + p.size.h && !this.leaves.includes(p.kind)) {
            // No room is left above it, and this label has to stay. It moves aside.
            x = hit.x + ((hit.w + p.size.w) / 2 + 5) * (x < hit.x ? -1 : 1);
          } else {
            y = up;
            x = inside(spot.x, y, p.size);
          }
        }
        const outside = this.room ? spot.x < left || spot.x > left + across || spot.y < top - 40 || spot.y > top + down || y < top + p.size.h : corner && (spot.x < 0 || spot.x > wide || spot.y > high || y < p.size.h);
        if (this.leaves.includes(p.kind) && (spot.y - y > most || outside)) {
          show = false;
        } else if (p.size.w && !loose) {
          taken.push({ x, y, w: p.size.w, h: p.size.h });
        }
        const ease = (was, to) => (atOnce || was === undefined ? to : was + (to - was) * 0.2);
        p.lift = ease(p.lift, y - spot.y);
        p.shift = ease(p.shift, x - spot.x);
        p.foot = spot.y + p.lift;
        p.node.style.transform = `translate(-50%, -100%) translate(${(spot.x + p.shift).toFixed(1)}px, ${p.foot.toFixed(1)}px)`;
        p.node.style.setProperty("--lead", `${Math.max(0, Math.round(-p.lift))}px`);
        p.node.style.setProperty("--side", `${Math.round(-p.shift)}px`);
      }
      if (show !== p.was) {
        p.node.classList.toggle("on", show);
        p.was = show;
      }
    }
    // A label lies over the lines of the labels above it, so that no line crosses a name.
    [...this.all.values()].filter((p) => p.was).sort((a, b) => a.foot - b.foot).forEach((p, i) => {
      if (p.deep !== i) {
        p.node.style.setProperty("--deep", i);
        p.deep = i;
      }
    });
  }

  hover(id) {
    for (const [key, p] of this.all) {
      p.pointed = key === id;
      p.node.classList.toggle("hover", p.pointed);
    }
    this.again?.();
  }

  remove() {
    this.layer.remove();
  }
}
