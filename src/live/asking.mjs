// After a bad report the buildings' servers talk to each other. The reporting one reads what all the others publish.
// Whoever has no answer from the last two days gets a question, and that building's own server tells its secretary.
import { recordOf } from "../core/ask.js";

const on = (site, day) => site.days.find((d) => d.day === day) ?? {};

/** The websites of `sites` that have no answer from the last two days, and whose secretary nobody has asked today. */
export const toAsk = (sites, day) => sites.filter((s) => !recordOf(s, day) && !on(s, day).question);

/** A question counts only when the website that sends it says itself that a home there reported bad water today. */
export const hasReported = (site, day) => Boolean(site && on(site, day).reported);

/** The question on the secretary's phone, in both languages. `name` is the building that asks. */
export const PHONE = {
  en: (name) => ({ title: `${name} asks: how is your water?`, body: "Somebody there has bad water. Look at the tap at your gate and press once.", clean: "Clear", dirty: "Brown", thanks: "Thank you. Your answer is counted." }),
  hi: (name) => ({ title: `${name} पूछता है: आपका पानी कैसा है?`, body: "वहाँ किसी के नल में गंदा पानी है। गेट वाला नल देखें और एक बार दबाएँ।", clean: "साफ़", dirty: "भूरा", thanks: "धन्यवाद। आपका जवाब गिन लिया।" }),
};
