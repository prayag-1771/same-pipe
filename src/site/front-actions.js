// What the front page's assistant can do here: read the case and the tests as the page shows
// them, and turn the page to a part of the case. It counts no taps and sends nothing.
import { App } from "./front.js";

const PIPES = ["shanti", "vidyalaya", "palm", "gulmohar", "greenpark", "lakeview", "saikrupa", "ashirwad"];
const STEPS = ["start", "one", "asking", "found", "circle", "stop", "closed"];

export function registerActions(actions) {
  actions.register({
    name: "read_case",
    description: "Read the replayed case on one day: where contamination enters the pipe and how sure that is, what the neighbours' assistants said, what each of the eight buildings reports, which buildings must not drink, what the water department says, and whether the case is open. All numbers come from this page's code. Changes nothing. Call it for any question about the case, and again in each turn that needs it.",
    effect: "read",
    inputSchema: { type: "object", additionalProperties: false, properties: { day: { type: "integer", minimum: 1, maximum: 5, description: "Replay day from 1 to 5. Leave it out for day 3, when the answers join up." } } },
    execute: (args) => App.page.readCase(args.day),
  });
  actions.register({
    name: "read_evidence",
    description: "Read the page's test results on simulated towns, compared with warning everyone within 250 metres, what the calculation assumes, and what has not been tested. Changes nothing. Call it when someone asks how it works, how well it works, or what its limits are.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => App.page.readEvidence(),
  });
  actions.register({
    name: "show_step",
    description: "Turn the live town on this page to one part of the case, only when the visitor asks to see it. Returns the words shown beside it.",
    effect: "write",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["step"],
      properties: { step: { type: "string", enum: STEPS, description: "start: overview. one: the first reports, day 1. asking: the sites ask each other. found: the entry point. circle: compared with a 250 metre radius. stop: the next morning, when the warned buildings have closed their tank valves. closed: residents close the case, day 5." } },
    },
    execute: (args) => App.page.showPart(args.step),
  });
  actions.register({
    name: "break_a_pipe",
    description: "Run a blind test in the live town: break the pipe just before one building, let random homes answer, and see whether the websites find the place without being told. Only when the visitor asks to test it, try it or break a pipe. Returns what broke and what the websites said.",
    effect: "write",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["building"],
      properties: {
        building: { type: "string", enum: PIPES, description: "The pipe just before this building breaks. vidyalaya is Saraswati School, palm is Palm Grove, shanti is Shanti Kunj, saikrupa is Sai Krupa Society." },
        homes: { type: "integer", enum: [2, 4, 6], description: "About how many homes answer in each building. Leave it out for 4." },
      },
    },
    execute: (args) => App.page.breakPipe(args.building, args.homes),
  });
}
