import { questionFor } from "./ask.js";
import { tellingWords } from "./logbook.js";
import { notesUpTo } from "./notes.js";
import { dayAt } from "./story.js";

/** Where the contamination enters while the answers do not show it, in words for an assistant. */
export const TOO_FEW = "not known yet: too few signs. It takes three, and each home that says dirty is one, like a dirty tap at a gate";

/** The notes that a building's people typed on its page. An entry with a time of day stands in a book, which is private. */
export const typedNotes = (site, day) => notesUpTo(site, day).filter((note) => !note.at);

/** One building's facts on one day, for its own assistant and for other sites'. What happened in the street is not among
 *  them for the others: their answer to that comes from the building's book. */
export function ownFacts(site, day) {
  const d = site.days.find((x) => x.day === day) || {};
  return {
    building: site.name, kind: site.kind, day, ...(d.date && { date: dayAt(site, day) }), homes: site.homes, homesDirty: d.dirty || 0, homesClean: d.clean || 0,
    homesSilent: Math.max(0, site.homes - (d.dirty || 0) - (d.clean || 0)), homesWithIllness: d.ill || "none",
    colours: d.colours || [], smell: d.smell === true, streetPipeTap: d.pipeTap || "not checked",
    chlorineStrip: { none: "almost no chlorine", ok: "chlorine is there" }[d.chlorine] ?? "not tested", waterArrives: site.arrives, waterCameThisDay: d.came || "nobody here pressed that it came",
    ...(d.question && { anotherBuildingAsked: `At ${d.question.at} another building asked how the water is. ${questionFor(site, day) ? "The secretary here has not answered yet." : `The secretary here looked at the tap at the gate at ${d.looked ?? d.question.at}.`}` }),
    repairClaim: d.repairClaim || "none",
    ...(typedNotes(site, day).length > 0 && { writtenOnOurPage: typedNotes(site, day).map((note) => `${dayAt(site, note.day)}: ${note.text}`) }),
    happenedInOurStreet: "not here: website_look_in_our_book tells it",
    page: site.page,
  };
}

/** Where no water department has a website: the neighbours whose assistants can tell which pipe it is, likeliest pipe
 *  first. While two pipes fit the answers, only a building beside one of them can say what happened there. */
export function stillToAsk({ place, direct }) {
  const beside = place.roads.length > 1 ? place.roads.slice(0, 2).map((road) => road.from) : [];
  return beside.filter((id) => direct.includes(id));
}

const percent = (chance) => `${Math.min(99, Math.round(chance * 100))}%`;
/** From here on one pipe counts as found. Below it, both stay possible. */
export const SETTLED = 0.75;

/** Where the contamination enters, for the assistant: short plain words, then what the neighbours' assistants
 *  told beside their names, and last what to say. A small model repeats a long table and mixes up who
 *  told it what. It also names a culprit when nobody saw anything, so `pointsTo` comes from here.
 *  `asked` holds the neighbours that were asked, and `alone` is the place the numbers alone gave.
 *  `department` is what the water department did that day, in finished sentences. `step` and `found` are the "agents" and
 *  the "found" step of core/steps.js: how sure each pipe was before anybody was asked, and the one that was then closed. */
export function traceFacts({ day, town, facts, buildings, place, alone = place, nameOf, silent, asked = [], valves = [], department = [], step = null, found = null }) {
  const names = (keep) => town.filter((site) => keep(facts[site.id], buildings[site.id])).map((site) => site.name);
  const known = found || place.kind === "pipe" || place.kind === "tank";
  const unknown = place.kind === "alone" ? "not known: no other building has answered, so it can be the street pipe or this building's own tank" : TOO_FEW;
  const [first] = place.roads;
  const settled = first?.chance >= SETTLED;
  const before = alone.roads.find((road) => road.from === first?.from);
  const said = (site) => {
    const told = site?.days.findLast((d) => d.day <= day && d.told)?.told;
    return !told ? "did not answer" : told.list.length ? told.list.map((t) => tellingWords(t, nameOf, (d) => dayAt(site, d))) : "no broken drain and no digging near us";
  };
  const pointsTo = step ? `the pipe from ${nameOf(step.from)} to ${nameOf(step.to)}, ${percent(step.now)}, ${step.now > step.before ? "up" : "down"} from ${percent(step.before)} before the neighbours were asked`
    : settled ? `the pipe from ${nameOf(first.from)}, ${percent(first.chance)}${before && before.chance < SETTLED ? `, up from ${percent(before.chance)} before the neighbours were asked` : ""}`
    : `both pipes are still possible: ${place.roads.slice(0, 2).map((road) => `from ${nameOf(road.from)}, ${percent(road.chance)}`).join(", or ")}`;
  return {
    ok: true,
    day,
    contaminationEnters: found ? `in the pipe from ${nameOf(found.from)} to ${nameOf(found.to)}, and its valves closed by themselves` : !known ? unknown : place.kind === "tank" ? `inside ${nameOf(place.before)}'s own tank` : place.heard === false ? `in the street pipe, somewhere before ${nameOf(place.before)}: no building before it has said yet that its water is clean` : `in the pipe just before ${nameOf(place.before)}`,
    ...(known && { howSure: percent(found?.sure ?? place.sure) }),
    ...(!found && { possiblePipes: step ? step.pipes.map((p) => `from ${nameOf(p.from)} to ${nameOf(p.to)}, ${percent(p.now)}`) : place.roads.map((road) => `from ${nameOf(road.from)}, ${percent(road.chance)}`) }),
    homesSayingDirty: town.filter(({ id }) => facts[id].dirty).map(({ id, name }) => `${name} ${facts[id].dirty}`).join(", ") || "none",
    onlyCleanAnswers: names(({ dirty, clean }) => clean && !dirty),
    noAnswersYet: names(({ dirty, clean }) => !dirty && !clean),
    tellNotToDrink: names((_, { message }) => message === "strong"),
    tellToBeCareful: names((_, { message }) => message === "careful"),
    ...(valves.length > 0 && !department.length && { closeTankValveBefore: valves.map(({ id, arrives }) => `${nameOf(id)} ${arrives}`).join(", ") }),
    ...(department.length > 0 && { waterDepartment: department }),
    siteDidNotAnswer: silent,
    note: "Worked out by this page's code. It does not test water.",
    ...(asked.length > 0 && {
      neighboursSaid: Object.fromEntries(asked.map((id) => [nameOf(id), said(town.find((site) => site.id === id))])),
      pointsTo,
    }),
    ...(known && {
      nowAnswer: `Answer in short sentences, without a list. First where the contamination enters${found ? ", that the valves of that pipe closed by themselves," : ""} and how sure it is. ${asked.length ? "Then what each building in neighboursSaid said, with its name and the days. Then say pointsTo as it is. " : "Then which pipe it could be. "}Last which buildings must not drink.`,
    }),
  };
}
