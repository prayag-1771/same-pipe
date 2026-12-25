// The one thing this building shares with other sites' assistants: its own water facts.
// Anyone may read them, because the public page shows the same numbers. It runs in a hidden
// frame with no page, so it reads the published file and nothing about the visitor.
import { checkedSite, readPublicFile } from "../core/neighbours.js";
import { ownFacts } from "../facts.js";
import { TOWN } from "../town.js";

const FILE = new URL("../water.json", import.meta.url).href;

export function registerActions(actions) {
  actions.register({
    name: "get_water_status",
    description: "Read this building's own water facts for a day: homes saying dirty, clean or silent, colour, smell, illness, when water arrives, and notices about digging, drains or tanks near it. Changes nothing. Call it before answering anything about this building.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: {
      type: "object", additionalProperties: false,
      properties: { day: { type: "integer", minimum: 1, maximum: 5, description: "Replay day from 1 to 5. Leave it out for today." } },
    },
    execute: async (args) => ownFacts(checkedSite(await readPublicFile(FILE), FILE), args.day || TOWN.today),
  });
}
