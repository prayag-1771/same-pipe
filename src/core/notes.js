// What happened near a building: a road dug up, a broken drain, a tank cleaning. A building publishes only counts and
// times. What its people wrote down, like a guard's logbook, stays on its own server. When another building's assistant
// asks, a language model reads the book there, whatever language it is in, and names the entries that matter. The code
// here checks each of them against the book, and only this leaves it as evidence: what it was, on whose side, on which day.
// Pure functions: no page, no network, no clock.
export const KINDS = ["drain", "dug", "other"];
const MOST = 40;
/** A pipe can have so many neighbours, and an answer names each side once at most. */
const MOST_TOLD = 8;
/** Each thing once. Where a drain was hit by diggers, the broken drain is what matters: that the road was open that day
 *  adds nothing. Nor does an entry without a side, where another one of that day names it. */
const withoutRepeats = (list) => list.filter((t, i) => !list.some((d, j) => j !== i && d.day === t.day && (d.what === t.what || d.what === "drain") && (!t.beside || t.beside === d.beside)
  && (d.what !== t.what || d.beside !== t.beside || j < i)));
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
const NAME = /^[a-z][a-z0-9-]{0,39}$/;

/** Words that an entry must have before it counts as one of the two, in English, Hindi and Marathi and in Hindi written
 *  with English letters. A model may misread, so its word alone is not enough. */
const WORDS = {
  drain: /drain|sew[ae]r|sewage|siv[ae]r|gutt?[ea]r|gat+[ae]r|manhole|septic|\bna+l[ia]|nullah|नाल|सीवर|सिवर|सीवेज|गटर|गटार|मैनहोल|मॅनहोल|चैंबर|चेंबर|सेप्टिक|ड्रेन|सांडपाणी/i,
  dug: /\bdug\b|\bdig|\btrench|excavat|\bpits?\b|\bholes?\b|\bcut(ting)? (open|up)|road.?cutting|\bjcb\b|khud|\bkhod|gad+h?a|khad+a|खुद|खोद|गड्ढ|गढ्ढ|खड्ड|उकर|जेसीबी|खाई/i,
};

/** The name under which a building's own code hands over what its assistant told. It travels beside the words (the kit's
 *  sly_data), so no language model can change it. */
export const nearKey = (id) => `near_${String(id).replaceAll("-", "_")}`;

/** Keep the notes that make sense: someone else wrote them. `at` is the time of day, where the book has one. */
export function checkedNotes(raw) {
  return (Array.isArray(raw) ? raw : []).slice(0, MOST).map((note) => ({
    day: Number.isInteger(note?.day) && note.day > 0 && note.day <= 31 ? note.day : 0,
    kind: KINDS.includes(note?.kind) ? note.kind : "other",
    text: typeof note?.text === "string" ? note.text.replace(/\p{C}/gu, " ").trim().slice(0, 240) : "",
    ...(CLOCK.test(note?.at ?? "") && { at: note.at }),
  })).filter((note) => note.day && note.text);
}

export const notesUpTo = (site, day) => (site.notes ?? []).filter((note) => note.day <= day);

/** People spell a name as they like: "Ashirwaad", "शांती". Long and short vowels, doubled letters and dots do not count. */
const plainly = (text) => text.normalize("NFD").toLowerCase().replace(/ी/g, "ि").replace(/ू/g, "ु").replace(/[ँं़]/g, "").replace(/(\p{L})\1+/gu, "$1");
/** Whether two words are the same but for one letter at most. */
function nearlySame(a, b) {
  const at = [...a].findIndex((letter, i) => letter !== b[i]);
  return at < 0 ? b.length - a.length < 2 : [[1, 1], [1, 0], [0, 1]].some(([i, j]) => a.slice(at + i) === b.slice(at + j));
}
/** Whether a neighbour's name stands in an entry, in one of the two languages. Its first word is enough. It may be written
 *  in two words or have an ending, as in Marathi, and a longer one may have one wrong letter. */
export function namedIn(text, { name, nameHi }) {
  const words = plainly(text).split(/[^\p{L}\p{M}]+/u);
  return [name, nameHi].filter(Boolean).some((n) => {
    const first = plainly(n.split(" ")[0]);
    const endings = /[ऀ-ॿ]/.test(first) ? [0, 1] : [];
    return words.some((w, i) => w.startsWith(first) || (first.length > 5 && ((w + (words[i + 1] ?? "")).startsWith(first) || nearlySame(w, first) || endings.some((more) => nearlySame(w.slice(0, first.length + more), first)))));
  });
}

/** What an entry is about: the kind somebody chose for it, or what its words say. */
export const aboutOf = ({ kind, text }) => (kind && kind !== "other" ? [kind] : ["drain", "dug"].filter((what) => WORDS[what].test(text)));

/**
 * Check what a language model says it read in a building's own book. `notes` are the entries it was shown, in that order,
 * `claimed` its answer: [{entry: 1.., what: "drain" | "dug", beside?: a neighbour's id}], and `sides` the neighbours whose
 * names may stand in the book: [{id, name, nameHi}]. An entry counts only for what its words say, and for a side only when
 * that neighbour's name stands in it. So a model can overlook something, but it can add nothing. Returns [{what, beside?, day}].
 */
export function checkedTelling(notes, claimed, sides = []) {
  const list = [];
  const seen = new Set();
  for (const { entry, what, beside } of Array.isArray(claimed) ? claimed : []) {
    const note = Number.isInteger(entry) ? notes[entry - 1] : null;
    if (!note || seen.has(entry) || !Object.hasOwn(WORDS, what ?? "")) {
      continue;
    }
    seen.add(entry);
    const about = aboutOf(note);
    // Read as a broken drain, but the words only speak of digging: then it counts as that.
    const kind = about.includes(what) ? what : about[0];
    if (kind) {
      const side = sides.find((s) => s.id === beside && namedIn(note.text, s));
      list.push({ what: kind, ...(side && { beside: side.id }), day: note.day });
    }
  }
  return withoutRepeats(list).slice(0, MOST_TOLD);
}

/** Keep the parts of a published telling that make sense: {by, at, list}. An empty list says that nothing happened. */
export function checkedTold(raw) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.list)) {
    return undefined;
  }
  return {
    ...(NAME.test(raw.by ?? "") && { by: raw.by }), ...(CLOCK.test(raw.at ?? "") && { at: raw.at }),
    list: raw.list.slice(0, MOST_TOLD).filter((t) => ["drain", "dug"].includes(t?.what) && Number.isInteger(t.day) && t.day > 0 && t.day <= 31)
      .map(({ what, beside, day }) => ({ what, ...(NAME.test(beside ?? "") && { beside }), day })),
  };
}

/** What is known about the street beside a building up to `day`, as evidence for the pipes there: [{what, beside?}].
 *  Its assistant told it, or it stands in our own notes. An empty list says that nothing happened there, which counts
 *  too. Undefined says that nobody has asked, and that means nothing either way. */
export function nearBy(site, day) {
  const told = site.days.findLast((d) => d.day <= day && d.told)?.told;
  const own = notesUpTo(site, day).filter(({ kind }) => kind !== "other").map(({ kind, day: when }) => ({ what: kind, day: when }));
  return own.length || told ? [...own, ...(told?.list ?? [])] : undefined;
}
