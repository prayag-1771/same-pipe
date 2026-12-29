// When a building reports bad water, its website asks all the others at once. A website that has an answer of its
// own from the last two days gives that one. A website that has none asks its secretary, who presses one glass.
// Pure functions: no page, no network, no clock.

/** An answer is used on the day it was given and on the two days after it. */
export const FRESH_DAYS = 2;
/** How likely an answer is about the water that comes today, by its age in days. A leak may have started after it. */
export const SAME_WATER = [1, 0.5, 0.25];

const spoke = (d) => d.dirty + d.clean > 0 || Boolean(d.pipeTap);
/** One word for a day's answers. The street tap counts more than the homes: a tank of its own can be dirty too. */
const oneWord = ({ dirty, clean, pipeTap }) => pipeTap ?? (dirty >= clean ? "dirty" : "clean");
const on = (site, day) => site?.days.find((d) => d.day === day) ?? {};

/** A building's newest answer on `day` or the two days before: that published day with `ago` in days and `says`
 *  "dirty" or "clean". Null when the building has none, so its secretary has to be asked. */
export function recordOf(site, day) {
  const [newest] = site.days.filter((d) => d.day <= day && d.day >= day - FRESH_DAYS && spoke(d)).sort((a, b) => b.day - a.day);
  return newest ? { ...newest, ago: day - newest.day, says: oneWord(newest) } : null;
}

/** The weight of an answer that is `ago` days old, as the log of a chance ratio. Old water says less, in both directions. */
export function aged(log, ago = 0) {
  const same = SAME_WATER[ago] ?? 0;
  return same === 1 ? log : Math.log(same * Math.exp(log) + 1 - same);
}

/**
 * How the asking stands on `day`, seen from the website `me`, from what all the websites publish. Null while no home
 * of its own has reported bad water. Otherwise {
 *   at       when the first home here reported it,
 *   records  [{id, says, ago}]: the websites that had an answer already,
 *   asked    [{id, at, says?, looked?, opens?}]: the ones whose secretary was asked, and what each pressed. `opens` is
 *            there when the building is closed at that hour, so nobody can look before then,
 *   open     how many of those have not pressed yet and still can
 * }.
 */
export function askingOf(sites, me, day) {
  const at = on(sites.find((s) => s.id === me), day).reported;
  if (!at) {
    return null;
  }
  const records = [];
  const asked = [];
  for (const site of sites.filter((s) => s.id !== me)) {
    const { question, looked } = on(site, day);
    const record = recordOf(site, day);
    if (question) {
      asked.push({ id: site.id, at: question.at, ...(record ? { says: record.says, looked: looked ?? question.at } : isClosed(site, question.at) && { opens: site.opens }) });
    } else if (record) {
      records.push({ id: site.id, says: record.says, ago: record.ago });
    }
  }
  return { at, records, asked, open: asked.filter((q) => !q.says && !q.opens).length };
}

/** Whether nobody is in the building at that time of day: a school at six in the morning. */
export const isClosed = (site, clock) => Boolean(site.opens) && clock < site.opens;

/**
 * Whose assistant can tell something about the pipes that are still possible: the buildings at either end of one, whose
 * assistants have not told anything today. The one beside the likeliest pipes comes first. `maybe` is what the water
 * department published, `sites` are all websites. Returns [{id, beside: [indexes in maybe]}].
 */
export function whoCanTell(maybe, sites, day) {
  const open = sites.filter((s) => !on(s, day).told).map((s) => ({ id: s.id, beside: maybe.flatMap((p, i) => (p.from === s.id || p.to === s.id ? [i] : [])) }));
  const weight = ({ beside }) => beside.reduce((sum, i) => sum + (maybe[i].now ?? maybe[i].sure), 0);
  return open.filter((s) => s.beside.length).sort((a, b) => weight(b) - weight(a));
}

/** The question that waits for this building's own secretary on `day`: {by, at}, or null. Any answer of today, from the
 *  secretary or from a home, settles it. */
export function questionFor(site, day) {
  const { question } = on(site, day);
  return question && !spoke({ dirty: 0, clean: 0, ...on(site, day) }) ? question : null;
}
