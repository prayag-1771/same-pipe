// What the assistant of the water department's desk can do here. Every action calls what the page's own buttons call.
// It closes no valve and sends nobody: the valves are simulated and follow their rule by themselves. The backup supply
// starts with the same click as on the page, after the visitor confirmed it.
import { TOWN } from "./town.js";
import { App } from "./works.js";

const RANGE = `Day from 1 to ${TOWN.lastDay}.`;

export function registerActions(actions) {
  actions.register({
    name: "read_desk",
    description: "Read the duty desk on one day: which street pipe is closed, how sure that is and why, how the water comes round it and with how much pressure, which backup pipes were refused, who shares drinking water, how much a tanker brings, where the crew tests next or what it dug up, and what each building's homes say. Changes nothing. Call it before answering about any of this, and again in each turn that needs it.",
    effect: "read",
    inputSchema: { type: "object", additionalProperties: false, properties: { day: { type: "integer", minimum: 1, maximum: TOWN.lastDay, description: `${RANGE} Leave it out for the day the page shows.` } } },
    execute: (args) => App.page.readDesk(args.day),
  });
  actions.register({
    name: "show_day",
    description: "Show another day on the page, only when the visitor asks. Returns that day's desk.",
    effect: "write",
    inputSchema: { type: "object", additionalProperties: false, required: ["day"], properties: { day: { type: "integer", minimum: 1, maximum: TOWN.lastDay, description: RANGE } } },
    execute: (args) => App.page.showDay(args.day),
  });
  actions.register({
    name: "start_backup_supply",
    description: "Start the backup supply that waits on the live desk, only when the visitor asks for it. It opens the backup pipe the desk names, so the homes behind the closed pipe get water another way. The browser asks the visitor to confirm. Returns the desk afterwards, or why nothing waits.",
    effect: "irreversible",
    inputSchema: { type: "object", additionalProperties: false, properties: {} },
    execute: () => App.page.startSupply(),
  });
  actions.register({
    name: "record_test",
    description: "Write down what a test inside the closed pipe showed, at the spot the desk named, only when the visitor says it. Returns the next spot in metres, or where to dig. Never guess the result.",
    effect: "write",
    inputSchema: { type: "object", additionalProperties: false, required: ["result"], properties: { result: { type: "string", enum: ["dirty", "clean", "start again"], description: "What the water in the pipe was like there. start again: forget the tests so far." } } },
    execute: (args) => App.page.recordTest(args.result),
  });
  actions.register({
    name: "record_street_tap",
    description: "Write down what somebody from the department saw at the street tap of one building, only when the visitor says it. The desk decides again at once. Returns the desk with the next tap to look at, or the pipe that closed.",
    effect: "write",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["building", "water"],
      properties: { building: { type: "string", maxLength: 60, description: "The building's name." }, water: { type: "string", enum: ["dirty", "clean"], description: "What came out of the street tap." } },
    },
    execute: (args) => App.page.recordTap(args.building, args.water),
  });
  actions.register({
    name: "plan_closure",
    description: "Work out what happens if the pipe just before one building is closed for work: how many homes lie behind it, how water still reaches them, which backup pipes are refused and why, who has no water, who can share and what a tanker brings. Shows it on the map. No valve moves.",
    effect: "write",
    inputSchema: { type: "object", additionalProperties: false, required: ["building"], properties: { building: { type: "string", maxLength: 60, description: "The building behind the pipe, by name, such as Palm Grove or Mogra Lane." } } },
    execute: (args) => App.page.planClosure(args.building),
  });
  actions.register({
    name: "read_new_pipes",
    description: "Read which new backup pipes and valves to build first, so that any one pipe can be closed without dry homes, with length, width, homes helped and cost. Prices and money only if the visitor gave them.",
    effect: "write",
    inputSchema: {
      type: "object", additionalProperties: false,
      properties: {
        price: { type: "integer", minimum: 0, maximum: 1000000, description: "Rupees for one metre of pipe, laid." }, valve: { type: "integer", minimum: 0, maximum: 10000000, description: "Rupees for one valve." },
        money: { type: "integer", minimum: 0, maximum: 1000000000, description: "Rupees there are to spend. 1 lakh is 100000." },
      },
    },
    execute: (args) => App.page.readNewPipes(args),
  });
}
