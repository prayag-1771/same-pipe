// Turns the invented town into the files its websites publish. A building has two: water.json, which anyone
// may read, and notes.json, which only its own page and its own assistant read. The water department has one,
// works.json, and works it out from the buildings' files.
import { checkedSite } from "../core/neighbours.js";
import { areaOf, backupPipes, worksDays } from "../core/works.js";
import { BUILDINGS, TOWN } from "./town.mjs";
import { LOG, WORKS } from "./works.mjs";

/** `address(id)` gives the web address of a building's folder, ending in "/". */
export function waterFile(building, address) {
  const days = TOWN.days.map(({ day }) => {
    const [dirty, clean] = building.days[day];
    const facts = { day, dirty, clean };
    const ill = building.ill?.[day] || 0;
    // Under three ill homes, neighbours could guess which ones, so no number is given.
    facts.ill = ill >= 3 ? "3 or more" : ill ? "some" : "none";
    if (dirty) {
      facts.colours = building.colours || [];
      facts.smell = Boolean(building.smell);
    }
    if (building.pipeTap?.[day]) {
      facts.pipeTap = building.pipeTap[day];
    }
    if (building.chlorine?.[day]) {
      facts.chlorine = building.chlorine[day];
    }
    // Beside the counts, a building publishes four times: when its water came, when a home first reported bad water,
    // when another website asked its secretary, and when the secretary pressed. And, once its assistant was asked, what
    // it told about the street.
    for (const key of ["came", "reported", "question", "looked", "told"]) {
      if (building[key]?.[day]) {
        facts[key] = building[key][day];
      }
    }
    const claim = building.claims?.find((c) => c.day === day);
    if (claim) {
      facts.repairClaim = claim.text;
    }
    return facts;
  });
  return {
    version: 1,
    note: "Invented building in an invented town. Counts only: this file never says which homes answered.",
    id: building.id, name: building.name, nameHi: building.nameHi, kind: building.kind, homes: building.homes,
    page: "./", x: building.x, y: building.y, arrives: building.arrives, fedBy: building.fedBy, opens: building.opens,
    neighbours: building.neighbours.map((id) => `${address(id)}water.json`),
    days,
  };
}

/** The same file as it is when a try-out begins: the third morning, before anybody has reported bad water. */
export function morningFile(building, day, address) {
  const file = waterFile(building, address);
  const asked = building.reported?.[day] || building.question?.[day];
  const quiet = ({ day: today, came }) => ({ day: today, dirty: 0, clean: 0, ill: "none", ...(came && { came }) });
  return { ...file, days: file.days.filter((d) => d.day <= day).map((d) => (d.day === day && asked ? quiet(d) : d)) };
}

export function notesFile(building) {
  return {
    version: 1,
    note: "What happened near this building. For its own page and its own assistant. In a real town this would sit behind the building's own login.",
    id: building.id, notes: building.notes,
  };
}

/** What the water department did on each day. `city` is city.json, which has the department's pipes in it. */
export function worksFile(city, address) {
  const sites = BUILDINGS.map((b) => checkedSite(waterFile(b, address), `${address(b.id)}water.json`));
  const net = areaOf(city, WORKS.tank);
  return {
    version: 1,
    note: "Invented department of an invented town. Its valves, pipes and crews are simulated.",
    id: WORKS.id, name: WORKS.name, nameHi: WORKS.nameHi, page: "./", backup: backupPipes(net, sites),
    days: worksDays(net, sites, TOWN.lastDay, LOG),
  };
}
