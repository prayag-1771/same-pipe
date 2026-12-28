// The one thing this building shares with other sites' assistants: its own water facts, and
// what happened near it. It runs in a hidden frame with no page, so it reads this building's
// own files and nothing about the visitor.
import { checkedSite, readPublicFile } from "../core/neighbours.js";
import { checkedNotes, nearKey, notesUpTo } from "../core/notes.js";
import { ownFacts } from "../core/facts.js";
import { ROUND_DAY, TRY_OUT, inRound, roundAsked } from "../core/round.js";
import { HERE, TOWN } from "../town.js";

const file = (name) => new URL(`../${name}`, import.meta.url).href;
/** This building's published file and its notes: of the recorded days, or of the try-out the asking page is in. */
const read = async (round) => {
  if (round) {
    const { water, notes } = await readPublicFile(inRound(file(""), round) + "home.json");
    return [water, notes];
  }
  const [water, { notes }] = await Promise.all([readPublicFile(file("water.json")), readPublicFile(file("notes.json"))]);
  return [water, notes];
};

export function registerActions(actions) {
  actions.register({
    name: "get_water_status",
    description: "Read this building's own water facts for a day: homes saying dirty, clean or silent, colour, smell, illness, when water arrives, and what happened near it, such as digging, a broken drain or a tank cleaning. Changes nothing. Call it before answering anything about this building.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: {
      type: "object", additionalProperties: false,
      properties: { day: { type: "integer", minimum: 1, maximum: TOWN.lastDay, description: `Day from 1 to ${TOWN.lastDay}. Leave it out for today.` } },
    },
    // The notes also go to the asking page's own code as sly_data, which no model reads or changes. The other way, that
    // code says which try-out it is in.
    slyData: { reads: [TRY_OUT], writes: [nearKey(HERE)] },
    execute: async (args, { slyData } = {}) => {
      const round = roundAsked(slyData, Date.now());
      const day = round ? Math.min(args.day || ROUND_DAY, ROUND_DAY) : args.day || TOWN.today;
      const [water, notes] = await read(round);
      const site = { ...checkedSite(water, file("water.json")), notes: checkedNotes(notes) };
      return { ...ownFacts(site, day), sly_data: { [nearKey(HERE)]: notesUpTo(site, day) } };
    },
  });
}
