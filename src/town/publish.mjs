// Turns the invented town into the two files of each building's site: water.json, which anyone
// may read, and notes.json, which only its own page and its own assistant read.
import { BUILDINGS, TOWN } from "./town.mjs";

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
    if (building.came?.[day]) {
      facts.came = building.came[day];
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
    page: "./", x: building.x, y: building.y, arrives: building.arrives, fedBy: building.fedBy,
    neighbours: building.neighbours.map((id) => `${address(id)}water.json`),
    days,
  };
}

export function notesFile(building) {
  return {
    version: 1,
    note: "What happened near this building. For its own page and its own assistant. In a real town this would sit behind the building's own login.",
    id: building.id, notes: building.notes,
  };
}
