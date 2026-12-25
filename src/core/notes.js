// What happened near a building: a road dug up, a broken drain, a tank cleaning. A building
// publishes only counts and times. Its notes stay with its own assistant, which tells them to
// another building's assistant when it is asked.
export const KINDS = ["drain", "dug", "other"];
const MOST = 40;

/** The name under which a building's own code hands its notes to the assistant that asked. They
 *  travel beside the words (the kit's sly_data), so no language model can change them. */
export const nearKey = (id) => `near_${String(id).replaceAll("-", "_")}`;

/** Keep the notes that make sense: someone else wrote them. */
export function checkedNotes(raw) {
  return (Array.isArray(raw) ? raw : []).slice(0, MOST).map((note) => ({
    day: Number.isInteger(note?.day) && note.day > 0 && note.day <= 31 ? note.day : 0,
    kind: KINDS.includes(note?.kind) ? note.kind : "other",
    text: typeof note?.text === "string" ? note.text.replace(/\p{C}/gu, " ").trim().slice(0, 240) : "",
  })).filter((note) => note.day && note.text);
}

export const notesUpTo = (site, day) => (site.notes ?? []).filter((note) => note.day <= day);

/** The notes as evidence for the pipes beside the building. An asked neighbour with nothing to
 *  tell counts too. A building nobody asked says nothing either way. */
export function nearBy(site, day) {
  const kinds = new Set(notesUpTo(site, day).map((note) => note.kind));
  return kinds.has("drain") ? "drain" : kinds.has("dug") ? "dug" : site.asked ? "nothing" : undefined;
}
