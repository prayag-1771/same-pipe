// After a bad report the buildings' servers talk to each other. The reporting one reads what all the others publish.
// Whoever has no answer from the last two days gets a question, and that building's own server tells its secretary.
import { recordOf } from "../core/ask.js";
import { checkedSubscription, newKeys, notify } from "./push.mjs";
import { Refused } from "./store.mjs";

/** So many devices at most get the question for one building. */
const MOST_PHONES = 4;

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

/** Send the question to this browser too, or with no `subscription` not any more. */
export function keepPhone(state, { who, subscription, language }) {
  const checked = subscription && checkedSubscription(subscription);
  if (subscription && !checked) {
    throw new Refused(422, "This browser's notifications cannot be reached.");
  }
  readyPhone(state);
  state.phone.list = [...state.phone.list.filter((p) => p.who !== who), ...(checked ? [{ ...checked, who, language: language === "hi" ? "hi" : "en" }] : [])].slice(-MOST_PHONES);
}

/** The keys are made before anybody asks for them, so the button that turns a phone on works at once. */
export function readyPhone(state) {
  state.phone ??= { keys: newKeys(), list: [] };
}

/** What a building's page may know about the phones: the public key, and whether the browser of `who` is one of them. */
export const phoneFor = (state, who) => ({ key: state.phone?.keys.publicKey ?? null, on: (state.phone?.list ?? []).some((p) => p.who === who) });

/** The question of `asker` on every phone that was turned on. `more(who)` says where a press goes. Gives the addresses of
 *  the browsers that do not want any more. */
export async function ring({ keys, list }, asker, more, { contact, fetch }) {
  const sent = await Promise.all(list.map(async (phone) => {
    const words = PHONE[phone.language](phone.language === "hi" && asker.nameHi ? asker.nameHi : asker.name);
    return [phone.endpoint, await notify(phone, { ...words, ...more(phone.who) }, keys, { contact, fetch })];
  }));
  return sent.filter(([, how]) => how === "gone").map(([endpoint]) => endpoint);
}
