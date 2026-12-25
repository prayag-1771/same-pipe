// Turns the invented town into the file each building's site publishes, water.json.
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
    const claim = building.claims?.find((c) => c.day === day);
    if (claim) {
      facts.repairClaim = claim.text;
    }
    const notices = building.notices.filter((n) => n.day === day).map((n) => n.text);
    if (notices.length) {
      facts.notices = notices;
    }
    return facts;
  });
  return {
    version: 1,
    note: "Invented building in an invented town. Counts only: this file never says which homes answered.",
    id: building.id, name: building.name, nameHi: building.nameHi, kind: building.kind, colour: building.accent, homes: building.homes,
    page: "./", x: building.x, y: building.y, arrives: building.arrives, fedBy: building.fedBy,
    neighbours: building.neighbours.map((id) => `${address(id)}water.json`),
    days,
  };
}
