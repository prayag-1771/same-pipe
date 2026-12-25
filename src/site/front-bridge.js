// What the front page shares with other sites' assistants: the replayed case. It runs in a hidden
// frame with no page, so it reads nothing about the visitor.
import { caseFacts } from "./guide.js";

export function registerActions(actions) {
  actions.register({
    name: "read_case",
    description: "Read the replayed case on one day: where contamination enters the pipe and how sure that is, what the neighbours' assistants said, what each of the eight buildings reports, and which buildings must not drink. Changes nothing. Call it before answering anything about the case.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: { type: "object", additionalProperties: false, properties: { day: { type: "integer", minimum: 1, maximum: 5, description: "Replay day from 1 to 5. Leave it out for day 3." } } },
    execute: async (args) => caseFacts(args.day),
  });
}
