// What the water department shares with other websites' assistants: its desk, on one day. It runs in a hidden frame with
// no page. It asks the buildings' websites itself and works the day out anew, so it reads nothing about the visitor.
import city from "../city/city.json";
import { readAll, readPublicFile, sitesAmong } from "../core/neighbours.js";
import { ROUND_DAY, TRY_OUT, inRound, roundAsked } from "../core/round.js";
import { deskDay, deskFacts, openDesk } from "./desk.js";
import { BUILDINGS, LOG, TOWN, WORKS } from "../town.js";

const here = new URL("../", import.meta.url).href;
const list = BUILDINGS.map((b) => ({ ...b, file: new URL(b.file, here).href }));
/** The buildings' answers and the desk's own log: of the recorded days, or of the try-out the asking page is in. */
const read = async (round) => {
  if (!round) {
    return { ...await readAll(list), log: LOG };
  }
  const { answers, log } = await readPublicFile(`${inRound(here, round)}town.json`);
  const sites = sitesAmong(answers, BUILDINGS);
  return { sites, silent: BUILDINGS.map(({ id }) => id).filter((id) => !sites.some((s) => s.id === id)), log };
};

export function registerActions(actions) {
  actions.register({
    name: "read_desk",
    description: "Read the water department's desk on one day: which street pipe is closed, how sure that is and why, whether the backup supply waits for a click or runs, how the water comes round, which backup pipes were refused, who shares drinking water, and what the crew tested or replaced. Changes nothing. Call it before answering anything.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: { type: "object", additionalProperties: false, properties: { day: { type: "integer", minimum: 1, maximum: TOWN.lastDay, description: `Day from 1 to ${TOWN.lastDay}. Leave it out for day ${TOWN.today}.` } } },
    // The asking page's own code says which try-out it is in. No model reads or changes that.
    slyData: { reads: [TRY_OUT], writes: [] },
    execute: async (args, { slyData } = {}) => {
      const round = roundAsked(slyData, Date.now());
      const { sites, silent, log } = await read(round);
      const day = round ? Math.min(args.day || ROUND_DAY, ROUND_DAY) : args.day || TOWN.today;
      return deskFacts(deskDay(openDesk(city, { tank: WORKS.tank, log }), sites, day), { silent: silent.map((id) => BUILDINGS.find((b) => b.id === id).name) });
    },
  });
}
