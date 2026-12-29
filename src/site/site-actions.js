// What the assistant can do on this page. Every action calls the method the page's own
// buttons call, so the assistant cannot do more than a visitor can.
import { App, COUNTED } from "./app.js";
import { KINDS, nearKey } from "./core/notes.js";
import { HERE, MODE, TOWN } from "./town.js";

const nothing = { type: "object", properties: {}, additionalProperties: false };
const LIVE = MODE === "live";
const [first, last] = [TOWN.days[0].day, TOWN.days.at(-1).day];
/** A real building and a try-out show the days up to today, and the replay its five days. */
const RANGE = COUNTED ? `Day from ${first} to ${last}. ${last} is today, ${last - 1} yesterday.` : "Replay day from 1 to 5.";
const DAY = { type: "integer", minimum: first, maximum: last, description: `${RANGE} Leave it out for the day the page shows.` };

export function registerActions(actions) {
  actions.register({
    name: "get_water_status",
    description: "Read this building's own water facts for a day: homes saying dirty, clean or silent, colour, smell, illness, when water arrives and whether today's water has come or is on its way, what happened near it, such as digging, drains or tanks, any repair claim, whether another building asked how the water is, what happened by itself after a report, whether the tank's valve must be closed and by when, and today's advice with the reason. Changes nothing. Call it before answering about this building, and again in each turn that needs it.",
    effect: "read",
    inputSchema: { type: "object", additionalProperties: false, properties: { day: DAY } },
    execute: (args) => App.page.waterStatus(args.day),
  });
  actions.register({
    name: "trace_pipe",
    description: "Read what every building's site publishes and work out where contamination enters the pipe: the place, how sure it is, which pipes are still possible, which buildings to warn, and by when each must close its tank valve. All numbers come from code. While more than one pipe is possible it returns decided false, with whoCanTell: the buildings beside those pipes whose assistants may know what happened there. What they tell then counts in the numbers. Changes nothing. Call it when someone asks which pipe leaks, where the dirt comes from, who else has it, or who should be warned.",
    effect: "read",
    inputSchema: nothing,
    // Each building's own code hands over what its book tells, under its name. No model changes that on the way.
    slyData: { reads: App.handedOver, writes: [] },
    execute: (_, { slyData } = {}) => App.page.tracePipe(slyData),
  });
  actions.register({
    name: "look_in_our_book",
    description: "Look into this building's own book, where its guard or its residents write down what happened. Our own server reads it, in whatever language it is, and gives back only what matters for the water pipe in the street: a broken drain or digging, on whose side, and on which day. The rest is private. Changes nothing. Call it when somebody asks what happened near this building, or when this building stands beside a pipe that may leak.",
    effect: "read",
    inputSchema: { type: "object", additionalProperties: false, properties: { day: DAY } },
    slyData: { reads: [], writes: [nearKey(HERE)] },
    execute: (args) => App.page.lookInOurBook(args.day),
  });
  actions.register({
    name: "report_my_tap",
    description: "Count the visitor's own tap for the day shown, only when they say how their own water is. A second answer replaces the first. Returns the new counts and advice, or ok false with a reason. Never guess: if they did not say how the water looks or smells, ask. Do not ask for a name, flat or phone number.",
    effect: "write",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["water"],
      properties: {
        water: { type: "string", enum: ["dirty", "clean"], description: "What the visitor said about their own tap." },
        colour: { type: "string", enum: ["yellow", "brown", "black"], description: "Only if they said it." },
        smell: { type: "boolean", description: "True only if they said it smells." },
        ill: { type: "boolean", description: "True only if they said someone at home is ill." },
        gate: { type: "boolean", description: "True only if they looked at the tap at the building's gate, before its own tank, for example because another building asked." },
      },
    },
    execute: (args) => App.page.reportToAssistant(args),
  });
  actions.register({
    name: "water_has_come",
    description: "Note that water has come into this building on the day shown, only when the visitor says it has come (पानी आ गया). Returns whether that is late, and when the next buildings on the pipe can expect it. Tell the visitor both.",
    effect: "write",
    inputSchema: {
      type: "object", additionalProperties: false,
      properties: { at: { type: "string", description: "When it came, as HH:MM, only if the visitor said a time." } },
    },
    execute: async (args) => {
      await App.page.ready;
      return App.page.waterHasCome(args.at || undefined);
    },
  });
  actions.register({
    name: "add_notice",
    description: "Note something that happened near this building on the day shown, such as digging, a broken drain, a burst pipe or a tank cleaning, only when the visitor says it happened. It goes into this building's facts and letter. Use their own words, short, with no names, flats or phone numbers. Returns ok false with a reason when it cannot be noted.",
    effect: "write",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["kind", "text"],
      properties: {
        kind: { type: "string", enum: KINDS, description: "drain: a drain or sewer broke or overflowed. dug: the road was dug up. other: anything else, such as a tank cleaning." },
        text: { type: "string", minLength: 6, maxLength: 200, description: "What happened and where, for example: Road dug up outside the gate." },
      },
    },
    execute: async (args) => {
      await App.page.ready;
      return App.page.addNotice(args.text, args.kind);
    },
  });
  actions.register({
    name: "show_day",
    description: "Show another day on the page, only when the visitor asks. Returns that day's advice for this building.",
    effect: "write",
    inputSchema: { type: "object", additionalProperties: false, required: ["day"], properties: { day: { ...DAY, description: RANGE } } },
    execute: (args) => App.page.setDay(args.day),
  });
  actions.register({
    name: "write_message",
    description: "Write the message for this building's homes, the message that tells the caretaker when to close the tank's valve, or the letter for the water department, from the page's facts. Changes nothing and sends nothing. Give the text to the visitor word for word.",
    effect: "read",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["for", "language"],
      properties: {
        for: { type: "string", enum: ["homes", "caretaker", "department"], description: "Who will read it." },
        language: { type: "string", enum: ["en", "hi"], description: "The language of the message. The letter is always in English." },
      },
    },
    execute: async (args) => {
      await App.page.ready;
      return App.page.writeMessage(args.for, args.language);
    },
  });
  if (LIVE) {
    // A real building shares the warning in its own group. This page has no way to reach the homes.
    return;
  }
  actions.register({
    name: "let_them_answer",
    description: "In this try-out the secretaries of the other buildings are invented. This lets the ones who were asked look at their taps and answer now, when a result says othersStillToAnswer. Returns what they said and what is known now.",
    effect: "write",
    inputSchema: nothing,
    execute: () => App.page.othersAnswer(),
  });
  actions.register({
    name: "send_to_homes",
    description: "Send the page's own message to every home in this building. Only when the visitor asks to send it. In the same turn, first call website_get_water_status and pass its advice. The browser asks the visitor to confirm. The wording cannot be changed.",
    effect: "irreversible",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["expectedAdvice"],
      properties: { expectedAdvice: { type: "string", enum: ["strong", "careful", "look", "none"], description: "The advice from website_get_water_status in this turn." } },
    },
    execute: (args) => App.page.sendToHomes(args),
  });
}
