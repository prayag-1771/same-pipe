// Keeps dirty water out of the tanks. A building fills its tank from the street pipe through one
// valve, and the morning water reaches the buildings one after the other. So once the place where
// contamination enters is known, every building after it can close its valve before that water comes.
// Pure functions: no page, no network, no clock.
import { minutes } from "./story.js";

/**
 * The buildings the dirty water will reach, in the order it reaches them.
 * `place` is from whereItEnters(), `buildings` from follow(). Only buildings that are told not to
 * drink are on the list: a closed valve means a day without fresh water, so a mere "maybe" is not enough.
 * Returns {first, at, list: [{id, arrives, minute, after, homes}]}; `after` is in minutes from the first.
 */
export function valvePlan({ town, place, buildings }) {
  const first = place.kind === "pipe" ? town.find((s) => s.id === place.before) : null;
  if (!first) {
    return { first: null, at: null, list: [] };
  }
  const start = minutes(first.arrives);
  const list = town.map((s) => ({ id: s.id, arrives: s.arrives, minute: minutes(s.arrives), after: minutes(s.arrives) - start, homes: s.homes }))
    .filter((s) => buildings[s.id]?.message === "strong" && s.after >= 0)
    .sort((a, b) => a.minute - b.minute || (a.id < b.id ? -1 : 1));
  return { first: first.id, at: first.arrives, heard: place.heard !== false, list };
}

/** One building's part of the plan: "close", "open" again after its homes closed the case, or null. */
export function valveFor(id, plan, { message, case: state } = {}) {
  const mine = plan.list.find((s) => s.id === id);
  if (mine) {
    return { act: "close", ...mine, first: plan.first, heard: plan.heard };
  }
  return message === "none" && state === "closed" ? { act: "open" } : null;
}

/** Whole minutes until the dirty water is here, at `now` in minutes of the day. Never below 0. */
export const minutesLeft = (arrival, now) => Math.max(0, Math.ceil(arrival - now));

/** The message for the person who looks after the tank. `at(id)` gives a building's {en, hi} name.
 *  `coming` is the time today's water is expected while it is still on its way to the building. */
export function caretakerMessage(valve, { me, dirtyHomes = 0, nameOf, language = "en", coming = null }) {
  const hi = language === "hi";
  if (!valve) {
    return "";
  }
  if (valve.act === "open") {
    return hi
      ? "हमारे घरों ने पानी फिर से साफ़ बताया है। पहले सड़क वाले नल से थोड़ा पानी बहने दें, फिर टंकी का वाल्व खोलें।"
      : "Our homes say the water is clean again. Let the street tap run for a while first, then open the tank's valve.";
  }
  const { after } = valve;
  const arrives = coming ?? valve.arrives;
  const at = nameOf(valve.first);
  const when = valve.first === me && !valve.heard
    ? { en: `Dirty water comes in the street pipe and is here at ${arrives}.`, hi: `सड़क की पाइप में गंदा पानी आ रहा है और ${arrives} बजे यहाँ पहुँचता है।` }
    : valve.first === me
    ? { en: `Dirty water gets into the street pipe just before us and is here at ${arrives}.`, hi: `गंदा पानी हमारे ठीक पहले सड़क की पाइप में मिलता है और ${arrives} बजे यहाँ पहुँचता है।` }
    : { en: `Dirty water gets into the street pipe before ${at.en}. It is here at ${arrives}, ${after} minutes after it reaches them.`, hi: `गंदा पानी ${at.hi} से पहले सड़क की पाइप में मिलता है। उनके ${after} मिनट बाद, ${arrives} बजे, यहाँ पहुँचता है।` };
  const tank = dirtyHomes > 0
    ? { en: "Some of it may already be in our tank. Have the tank emptied and washed before you open the valve again.", hi: "कुछ गंदा पानी टंकी में आ चुका हो सकता है। वाल्व दोबारा खोलने से पहले टंकी खाली करके धुलवाएँ।" }
    : { en: "Our tank still has yesterday's water. Use it sparingly, and ask the water office for a tanker.", hi: "टंकी में कल का पानी है। उसे बचाकर इस्तेमाल करें और जल विभाग से टैंकर मँगवाएँ।" };
  return [
    coming
      ? hi ? "हमारी टंकी का वाल्व अभी बंद कर दें। आज का पानी रास्ते में है।" : "Close the valve of our water tank now. Today's water is on its way."
      : hi ? `कल सुबह ${arrives} से पहले हमारी टंकी का वाल्व बंद कर दें।` : `Close the valve of our water tank before ${arrives} tomorrow.`,
    when[language], tank[language],
    hi ? "जब तक यह पेज वाल्व खोलने को न कहे, इसे हर सुबह बंद रखें।" : "Keep it closed every morning until this page says to open it.",
  ].join("\n");
}
