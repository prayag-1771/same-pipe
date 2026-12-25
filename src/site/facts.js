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

/** Where the dirt gets in, for the assistant: short plain words, and last what to say, because a
 *  small model repeats a long table and forgets what the neighbours told it. */
export function traceFacts({ day, town, facts, buildings, place, nameOf, silent, asked }) {
  const percent = (chance) => `${Math.min(99, Math.round(chance * 100))}%`;
  const names = (keep) => town.filter((site) => keep(facts[site.id], buildings[site.id])).map((site) => site.name);
  const known = place.kind !== "none";
  return {
    ok: true,
    day,
    dirtGetsIn: !known ? "not known: fewer than three homes say dirty" : place.kind === "tank" ? `inside ${nameOf(place.before)}'s own tank` : `in the pipe just before ${nameOf(place.before)}`,
    ...(known && { howSure: percent(place.sure) }),
    possiblePipes: place.roads.map((road) => `from ${nameOf(road.from)}, ${percent(road.chance)}`),
    homesSayingDirty: town.filter(({ id }) => facts[id].dirty).map(({ id, name }) => `${name} ${facts[id].dirty}`).join(", ") || "none",
    onlyCleanAnswers: names(({ dirty, clean }) => clean && !dirty),
    noAnswersYet: names(({ dirty, clean }) => !dirty && !clean),
    tellNotToDrink: names((_, { message }) => message === "strong"),
    tellToBeCareful: names((_, { message }) => message === "careful"),
    siteDidNotAnswer: silent,
    note: "Worked out by this page's code from what each building's site published. It does not test water.",
    ...(known && {
      nowAnswer: `Answer in ${asked ? "four" : "three"} short sentences. First where the dirt gets in and how sure it is. ${asked ? "Then everything the neighbours told you happened near them, such as digging, with the day. Then which one pipe that points to. " : "Then which pipe it could be. "}Then which buildings to warn.`,
    }),
  };
}
