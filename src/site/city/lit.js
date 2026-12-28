// The strip under the city says which colour is which pipe. Pointing at one of its words lights up exactly those pipes
// on the map and pales everything else. Which pipes these are, for the 3D city and for the drawing alike.

/** The colours of the lit lines. A little stronger than on the map, so that they stand out on the pale city. */
export const LIT = { clean: 0x1787cf, dirty: 0xc4730a, dry: 0x5c6a71, spare: 0x23805a, sewer: 0x5b4526 };
/** Where along a leaking pipe the water turns dirty: at its middle, as on the map. */
const TURNS = 0.53;

/** The part of a line between two shares of its length. */
export function partOf(points, from, to) {
  const longs = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.z - points[i].z));
  const whole = longs.reduce((sum, l) => sum + l, 0);
  const at = (share) => {
    let left = share * whole;
    let i = 0;
    while (i < longs.length - 1 && left > longs[i]) {
      left -= longs[i];
      i += 1;
    }
    const t = longs[i] ? Math.min(1, left / longs[i]) : 0;
    return { i, x: points[i].x + (points[i + 1].x - points[i].x) * t, z: points[i].z + (points[i + 1].z - points[i].z) * t };
  };
  const [a, b] = [at(from), at(to)];
  return [{ x: a.x, z: a.z }, ...points.slice(a.i + 1, b.i + 1), { x: b.x, z: b.z }];
}

/**
 * The pipes of one kind: "clean", "dirty", "dry", "spare" or "sewer". `view` is what the city shows: {flow, off, open}.
 * Returns {lines, count, open}: the lines run the way the water runs, `count` is the number of pipes, and `open` how many
 * of the backup pipes are in use.
 */
export function pipesOf(plan, { flow, off = false, open = [] }, kind) {
  if (kind === "sewer") {
    const lines = [...plan.sewers, ...plan.mains].map((s) => s.points);
    return { lines, count: lines.length, open: 0 };
  }
  const lines = [];
  for (const p of plan.pipes) {
    const spare = p.id.includes("+");
    const f = off ? null : flow.pipes.get(p.id);
    const way = f?.back ? [...p.points].reverse() : p.points;
    if (kind === "spare" ? spare : kind === "dry" ? !spare && !f : false) {
      lines.push(way);
    } else if (f && (kind === "clean" || kind === "dirty")) {
      const [enters, leaves] = f.dirt.map((d) => d > 0);
      const wanted = kind === "dirty";
      if (enters === wanted && leaves === wanted) {
        lines.push(way);
      } else if (enters !== leaves) {
        lines.push(enters === wanted ? partOf(way, 0, TURNS) : partOf(way, TURNS, 1));
      }
    }
  }
  return { lines, count: lines.length, open: kind === "spare" ? open.length : 0 };
}

const pipes = (n, more = "pipe") => `${n} ${more}${n === 1 ? "" : "s"}`;
/** What the strip says while a word of it is lit, or that there is no such pipe now. */
export const litSays = (kind, { count, open }) => ({
  clean: count ? `${pipes(count)} with clean water` : "No pipe has clean water now",
  dirty: count ? `${pipes(count)} with dirty water` : "No pipe has dirty water now",
  dry: count ? pipes(count, "empty pipe") : "No pipe is empty now",
  spare: `${pipes(count, "backup pipe")}. ${open ? `${open} ${open === 1 ? "is" : "are"} open now` : "Closed until one is needed"}`,
  sewer: "Sewers, in the same streets as the water pipes",
})[kind];

/**
 * Listen to the strip. A mouse or the keyboard on a word lights its pipes for as long as it stays there. Pressing the word
 * keeps them lit until it is pressed again, also on a phone. `stage` returns the city that is on screen now, or null.
 */
export function listenToStrip(strip, stage) {
  const words = [...strip.querySelectorAll("button")];
  const says = document.createElement("span");
  says.className = "lit-says";
  says.setAttribute("role", "status");
  strip.append(says);
  let kept = null;
  const light = (kind) => {
    const city = stage();
    const say = (found) => { says.textContent = kind && found ? litSays(kind, found) : ""; };
    if (city) {
      city.relit = say; // The case can go on while they are lit.
    }
    say(city?.pointOut(kind));
  };
  const back = () => light(kept);
  const keep = (kind) => {
    kept = kind;
    words.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lit === kept)));
    back();
  };
  for (const word of words) {
    const kind = word.dataset.lit;
    word.setAttribute("aria-pressed", "false");
    word.addEventListener("pointerenter", (event) => event.pointerType === "mouse" && light(kind));
    word.addEventListener("focus", () => word.matches(":focus-visible") && light(kind));
    word.addEventListener("blur", back);
    word.addEventListener("click", () => keep(kept === kind ? null : kind));
  }
  strip.addEventListener("pointerleave", back);
  strip.addEventListener("keydown", (event) => event.key === "Escape" && keep(null));
}
