// What the front page says about one building on one day. It is written into the page when the page
// is built, and again by the page itself, so both always say the same.
import { homesMessage, reasonFor } from "../core/messages.js";
import { dayStory, nameOf, sites, told } from "./motipura.js";
import { WORDS } from "./words.js";

const w = WORDS.en;

export function cardOf(id, day) {
  const { facts, buildings, place } = dayStory(day, told);
  const { message, case: state } = buildings[id];
  const { dirty, clean } = facts[id];
  const { homes, arrives } = sites.find((s) => s.id === id);
  const ownTank = place.kind === "tank" && place.before === id;
  const kind = state === "closed" && message === "none" ? "closed" : message;
  const why = reasonFor({ me: id, place, facts: facts[id], level: message, caseState: state, nameOf });
  return {
    level: message, name: nameOf(id), day,
    says: kind === "strong" && ownTank ? w.tank : w[kind],
    why: why.en, advice: message === "none" ? "" : homesMessage(message, why, "en").split("\n")[2],
    answers: dirty + clean ? `${dirty} dirty, ${clean} clean of ${homes} homes` : `None yet of ${homes} homes`,
    arrives,
    enters: { pipe: `Just before ${nameOf(place.before)}`, tank: `Roof tank of ${nameOf(place.before)}` }[place.kind] ?? "No sign of it",
    sure: place.kind === "none" ? "" : `${Math.min(99, Math.round(place.sure * 100))}%`,
  };
}

/** How many buildings get each advice on one day. */
export function adviceCounts(day) {
  const all = Object.values(dayStory(day, told).buildings);
  return Object.fromEntries(["strong", "careful", "none"].map((level) => [level, all.filter((b) => b.message === level).length]));
}
