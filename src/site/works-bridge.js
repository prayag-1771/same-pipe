// What the water department shares with other websites' assistants: its desk, on one day. It runs in a hidden frame with
// no page. It asks the buildings' websites itself and works the day out anew, so it reads nothing about the visitor.
import city from "../city/city.json";
import { readAll } from "../core/neighbours.js";
import { deskDay, deskFacts, openDesk } from "./desk.js";
import { BUILDINGS, LOG, TOWN, WORKS } from "../town.js";

const list = BUILDINGS.map((b) => ({ ...b, file: new URL(b.file, new URL("../", import.meta.url)).href }));
const desk = openDesk(city, { tank: WORKS.tank, log: LOG });

export function registerActions(actions) {
  actions.register({
    name: "read_desk",
    description: "Read the water department's desk on one day: which street pipe is closed, how sure that is and why, how the water comes round it, which backup pipes were refused, who shares drinking water, and what the crew tested or replaced. Changes nothing. Call it before answering anything.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: { type: "object", additionalProperties: false, properties: { day: { type: "integer", minimum: 1, maximum: TOWN.lastDay, description: `Day from 1 to ${TOWN.lastDay}. Leave it out for day ${TOWN.today}.` } } },
    execute: async (args) => {
      const { sites, silent } = await readAll(list);
      return deskFacts(deskDay(desk, sites, args.day || TOWN.today), { silent: silent.map((id) => BUILDINGS.find((b) => b.id === id).name) });
    },
  });
}
