// What the front page's assistant can do here: read what the city shows, read the case of the eight buildings and the
// tests, play an example, and break a pipe in the model. It counts no taps and sends nothing.
import { App } from "./front.js";

const PARTS = ["start", "rain", "none", "wrong", "tank", "causes", "new_pipes"];

export function registerActions(actions) {
  actions.register({
    name: "read_city",
    description: "Read the model city on this page: what is on screen now, the steps of the loop that finds a leaking pipe and closes it, what the homes' answers mean after a valve closed, what is checked before water comes by a backup pipe, and the cheapest new pipes. Changes nothing. Call it for any question about the city, the valves, the backup pipes or how it works.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => App.page.readCity(),
  });
  actions.register({
    name: "read_case",
    description: "Read the five-day case of the eight buildings that have their own websites, on one day: where contamination enters the pipe and how sure that is, what the neighbours' assistants said, what each building reports, which buildings must not drink, and what the water department says. Changes nothing. Call it for any question about one of these buildings.",
    effect: "read",
    inputSchema: { type: "object", additionalProperties: false, properties: { day: { type: "integer", minimum: 1, maximum: 5, description: "Replay day from 1 to 5. Leave it out for day 3, when the answers join up." } } },
    execute: (args) => App.page.readCase(args.day),
  });
  actions.register({
    name: "read_evidence",
    description: "Read the page's test results on simulated leaks and what the method cannot do. Changes nothing. Call it when someone asks how well it works or what its limits are.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => App.page.readEvidence(),
  });
  actions.register({
    name: "show_step",
    description: "Play one example in the model city, or open one part of it, only when the visitor asks to see it. Returns the steps or the words shown.",
    effect: "write",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["part"],
      properties: { part: { type: "string", enum: PARTS, description: "start: the calm city. rain: heavy rain, two leaks. none: no backup pipe works, neighbours share water. wrong: a wrong valve closes and opens again. tank: only one building's own tank is dirty. causes: what makes a pipe leak. new_pipes: the cheapest new backup pipes." } },
    },
    execute: (args) => App.page.show(args.part),
  });
  actions.register({
    name: "break_a_pipe",
    description: "Break the pipe just before one building in the model city and play what happens: how it is found, which valves close, how clean water comes round, and what the homes say next morning. Only when the visitor asks to break a pipe, test it or try it. Returns every step and whether the right pipe was found.",
    effect: "write",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["building"],
      properties: { building: { type: "string", maxLength: 60, description: "The building's name as the visitor says it, such as Mogra Lane or Lakeview Towers." }, rain: { type: "boolean", description: "True if it should happen after heavy rain." } },
    },
    execute: (args) => App.page.breakPipe(args.building, args.rain),
  });
}
