// What the water department did, in words: for the homes of one building, and for the assistants.
const percent = (x) => Math.min(99, Math.round(x * 100));

/** One thing from newsFor() in words: [title, text]. `w` are the page's words, `name` gives a building's name in them. */
export const newsWords = (n, w, name) => w.news[n.kind]({
  ...n, ...(n.pipe && { from: name(n.pipe.from), to: name(n.pipe.to), metres: n.pipe.metres, sure: percent(n.pipe.sure ?? 0) }), ...(n.by && { by: name(n.by) }),
  ...(n.kind === "give" && { list: n.to.map((g) => w.homesOf(g.homes, name(g.id))).join(w.and) }), ...(n.who && { names: n.who.map(name).join(", "), n: n.who.length }),
});

/** What the department has closed anywhere in the town on one day of its file, in finished sentences for an assistant. */
export function closedWords(today, name) {
  const round = Object.values(today?.buildings ?? {}).find((b) => b.water)?.water;
  return [
    ...(today?.closed ?? []).map((p) => `Closed the pipe from ${name(p.from)} to ${name(p.to)}${p.since === today.day ? ` at ${today.turned} today` : ` on day ${p.since}`}, ${percent(p.sure)}% sure.`),
    ...(round ? [`Water comes round by ${name(round.by)}, about ${round.later} minutes later than usual.${round.wash ? ` For the first ${round.wash} minutes it only washes the pipes, so the tanks behind it stay closed.` : ""}`] : []),
  ];
}
