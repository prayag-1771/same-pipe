// Reads what a resident types or says about their tap water, in Hindi, Roman-script Hindi
// or English. It uses only words that were said. When it cannot tell, it says so, and the
// page asks with buttons. A message it cannot read never counts as "clean".

const COLOURS = {
  yellow: "पीला पीले पीली पिला peela peele peeli pila pili yellow yellowish",
  brown: "भूरा भूरे भूरी मटमैला मटमैली मटमैले मटियाला मिट्टी bhura bhoora bhuri matmaila matmela mitti brown muddy rusty",
  black: "काला काले काली kala kaala kali kaali kaale black",
};
const SMELL = "बदबू बदबूदार बास दुर्गंध गंध badbu badboo badbudar durgandh smell smells smelly stinks stink stinking";
const DIRTY = "गंदा गंदी गंदे गन्दा गन्दी खराब ganda gandi gande kharab dirty bad cloudy";
const CLEAN = "साफ साफ़ स्वच्छ ठीक saaf saf theek thik clean clear fine normal okay ok";
const ILL = "दस्त उल्टी उलटी उल्टियां बुखार पीलिया dast ulti bukhar piliya diarrhoea diarrhea vomiting vomit fever jaundice sick ill बीमार bimar beemar";
const NOT = "नहीं नही nahi nahin nahee not no isn't isnt without never";
const HOPE = "कब kab when until";

const plain = (word) => word.normalize("NFC").replace(/\u093c/g, "").replace(/\u0901/g, "\u0902").toLowerCase();
const set = (words) => new Set(words.split(" ").map(plain));
const WORDS = {
  yellow: set(COLOURS.yellow), brown: set(COLOURS.brown), black: set(COLOURS.black),
  smell: set(SMELL), dirty: set(DIRTY), clean: set(CLEAN), ill: set(ILL),
};
const NEGATIVE = set(NOT);
const WAITING = set(HOPE);
/** A "no" belongs only to its own part of the sentence: "smell nahi hai, lekin peela hai". */
const PART = /[।,.!?;\n]|\s(?:और|लेकिन|मगर|पर|aur|lekin|magar|par|and|but)\s/iu;

/**
 * Read one message.
 * Returns {water: "dirty"|"clean"|null, colour, smell, ill}. `water` is null when the
 * message does not say, and then the page asks.
 */
export function readAnswer(text) {
  const found = { water: null, colour: null, smell: false, ill: false };
  const said = { dirty: false, clean: false };
  for (const part of ` ${String(text).slice(0, 500)} `.split(PART)) {
    const words = plain(part).match(/[\p{L}\p{M}']+/gu) || [];
    const no = words.some((w) => NEGATIVE.has(w));
    const has = (name) => words.some((w) => WORDS[name].has(w));
    for (const colour of ["black", "brown", "yellow"]) {
      if (has(colour) && !no) {
        found.colour ||= colour;
        said.dirty = true;
      }
    }
    if (has("smell") && !no) {
      found.smell = true;
      said.dirty = true;
    }
    if (has("ill") && !no) {
      found.ill = true;
    }
    if (has("dirty")) {
      // "not dirty" alone is not the same as "clean", but it is not a complaint either.
      said[no ? "clean" : "dirty"] = true;
    } else if (has("clean") && !words.some((w) => WAITING.has(w))) {
      said[no ? "dirty" : "clean"] = true;
    }
  }
  // One bad sign beats any number of good ones.
  found.water = said.dirty ? "dirty" : said.clean ? "clean" : null;
  return found;
}
