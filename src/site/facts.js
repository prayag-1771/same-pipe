/** One building's published facts on one day, for its own assistant and for other sites'. */
export function ownFacts(site, day) {
  const d = site.days.find((x) => x.day === day) || {};
  return {
    building: site.name, kind: site.kind, day, homes: site.homes, homesDirty: d.dirty || 0, homesClean: d.clean || 0,
    homesSilent: Math.max(0, site.homes - (d.dirty || 0) - (d.clean || 0)), homesWithIllness: d.ill || "none",
    colours: d.colours || [], smell: d.smell === true, streetPipeTap: d.pipeTap || "not checked", waterArrives: site.arrives,
    repairClaim: d.repairClaim || "none",
    happenedNearUs: site.days.filter((x) => x.day <= day).flatMap((x) => (x.notices || []).map((text) => `Day ${x.day}: ${text}`)),
    page: site.page,
  };
}

/** The neighbours whose assistants must be asked before the numbers may be used, likeliest pipe first.
 *  While two pipes fit the answers, only a building beside one of them can say what happened there. */
export function stillToAsk({ place, direct, asked }) {
  const beside = place.roads.length > 1 ? place.roads.slice(0, 2).map((road) => road.from) : [];
  return beside.filter((id) => direct.includes(id) && !asked.has(id));
}

/** Where the dirt gets in, for the assistant. Short plain words, so a small model reads them well too. */
export function traceFacts({ day, town, facts, buildings, place, nameOf, silent }) {
  const percent = (chance) => `${Math.min(99, Math.round(chance * 100))}%`;
  const advised = (level) => town.filter((site) => buildings[site.id].message === level).map((site) => site.name);
  const known = place.kind !== "none";
  return {
    ok: true,
    day,
    dirtGetsIn: !known ? "not known: fewer than three homes say dirty" : place.kind === "tank" ? `inside ${nameOf(place.before)}'s own tank` : `in the pipe just before ${nameOf(place.before)}`,
    ...(known && { howSure: percent(place.sure) }),
    possiblePipes: place.roads.map((road) => `from ${nameOf(road.from)}, ${percent(road.chance)}`),
    homesSay: town.map(({ id, name }) => `${name}: ${facts[id].dirty + facts[id].clean ? `${facts[id].dirty} dirty, ${facts[id].clean} clean` : "no answers yet"}`),
    tellNotToDrink: advised("strong"),
    tellToBeCareful: advised("careful"),
    didNotAnswer: silent,
    note: "Worked out by this page's code from what each building's site published. It does not test water.",
  };
}
