// What this building shares with other sites' assistants: its own water facts, and what its own book tells about the
// street. It runs in a hidden frame with no page, so it reads this building's own files and nothing about the visitor.
import { checkedSite, readPublicFile } from "../core/neighbours.js";
import { nearKey } from "../core/notes.js";
import { ownFacts } from "../core/facts.js";
import { bookFacts, tellingOf } from "../core/logbook.js";
import { ROUND_DAY, TRY_OUT, inRound, roundAsked } from "../core/round.js";
import { dayAt } from "../core/story.js";
import { HERE, MODE, SIDES, TOWN } from "../town.js";

const file = (name) => new URL(`../${name}`, import.meta.url).href;
/** This building's published file: of the recorded days, or of the try-out the asking page is in. */
const published = async (round) => (round ? (await readPublicFile(inRound(file(""), round) + "home.json")).water : readPublicFile(file("water.json")));
const dayOf = (args, round) => (round ? Math.min(args.day || ROUND_DAY, ROUND_DAY) : args.day || TOWN.today);

/** What our book tells about the street, worked out by our own server. A real building's notes have a kind that somebody
 *  chose, so there is nothing to read. */
async function askOurServer(round, day) {
  if (MODE === "live") {
    const { notes } = await readPublicFile(file("notes.json"));
    return tellingOf(notes.filter((n) => n.day <= day), [], { day });
  }
  const response = await fetch(file(`live/${round ?? "days"}/api/book`), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ day }) });
  if (!response.ok) {
    throw new Error("Our book cannot be read at the moment.");
  }
  return response.json();
}

/** Every site may ask. The asking page's own code says which try-out it is in, as sly_data, which no model reads or changes. */
const shared = {
  effect: "read", availability: "bridge", callerOrigins: ["*"],
  inputSchema: { type: "object", additionalProperties: false, properties: { day: { type: "integer", minimum: 1, maximum: TOWN.lastDay, description: `Day from 1 to ${TOWN.lastDay}. Leave it out for today.` } } },
};

export function registerActions(actions) {
  actions.register({
    ...shared, name: "get_water_status",
    description: "Read this building's own water facts for a day: homes saying dirty, clean or silent, colour, smell, illness, and when water arrives. Changes nothing. Call it before answering about this building's water. What happened in the street stands in our book, not here.",
    slyData: { reads: [TRY_OUT], writes: [] },
    execute: async (args, { slyData } = {}) => {
      const round = roundAsked(slyData, Date.now());
      return ownFacts(checkedSite(await published(round), file("water.json")), dayOf(args, round));
    },
  });
  actions.register({
    ...shared, name: "look_in_our_book",
    description: "Look into this building's own book, where its guard or its residents write down what happened. Our own server reads it, in whatever language it is, and gives back only what matters for the water pipe in the street: a broken drain or digging, on whose side, and on which day. The rest is private. Changes nothing. Call it when another building asks what happened near this one.",
    // What was found goes to the asking page's own code beside the words.
    slyData: { reads: [TRY_OUT], writes: [nearKey(HERE)] },
    execute: async (args, { slyData } = {}) => {
      const round = roundAsked(slyData, Date.now());
      const [water, answer] = await Promise.all([published(round), askOurServer(round, dayOf(args, round))]);
      const site = checkedSite(water, file("water.json"));
      return bookFacts(site, answer, (id) => SIDES.find((s) => s.id === id)?.name ?? id, (day) => dayAt(site, day));
    },
  });
}
