// What a real building's website keeps, and what it publishes from that. Residents' answers of the last
// two weeks, by date. Pure functions on plain data: the server saves it, the tests need no server.
import { KINDS } from "../core/notes.js";

/** Days a building keeps and publishes. The last one is always today. */
export const DAYS = 14;
const MOST_NOTES = 5;
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
/** A telephone number, whichever way it is written. */
const PRIVATE = /\d(?:[\s-]?\d){7,}/;

export const nothingYet = () => ({ days: {}, valve: null, claim: null, neighbours: [], known: {} });

/** The date and the time of day where the building stands. */
export const dateIn = (zone, now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
export const clockIn = (zone, now = new Date()) => new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);

/** The last two weeks up to `date`, oldest first. */
export function lastDates(date) {
  const end = Date.parse(`${date}T12:00:00Z`);
  return Array.from({ length: DAYS }, (_, i) => new Date(end - (DAYS - 1 - i) * 86400000).toISOString().slice(0, 10));
}

export class Refused extends Error {
  constructor(status, reason) {
    super(reason);
    this.status = status;
  }
}

const refuse = (status, reason) => {
  throw new Refused(status, reason);
};
const dayOf = (state, date) => {
  state.days[date] ??= { taps: {}, notes: [] };
  return state.days[date];
};

/**
 * What a resident may tell the building. `who` is a random number their browser made up, so that a second
 * answer replaces the first. Each one changes `state` or throws Refused.
 */
export const TELL = {
  /** How a tap looks today, or nothing in `water` to take the answer back. `gate` says that somebody looked at the tap
   *  at the gate, before the building's own tank: that is what the secretary does when another building asks. */
  tap(state, { water, colour, smell, ill, gate }, { who, date, clock, homes }) {
    const { taps } = dayOf(state, date);
    if (water === null) {
      delete taps[who];
      return;
    }
    if (!["dirty", "clean"].includes(water)) {
      refuse(422, "Say whether the water is dirty or clean.");
    }
    if (!taps[who] && Object.keys(taps).length >= homes) {
      refuse(409, "Every home here has already answered today.");
    }
    const before = taps[who]?.water === water ? taps[who].at : null;
    taps[who] = { water, at: before ?? clock, ill: ill === true, ...((gate === true || (before && taps[who].gate)) && { gate: true }), ...(water === "dirty" && { colour: ["yellow", "brown", "black"].includes(colour) ? colour : null, smell: smell === true }) };
  },
  /** When today's water came. The first press counts. Whoever pressed can correct it or take it back. */
  came(state, { at }, { who, date, clock }) {
    const day = dayOf(state, date);
    if (day.came && day.came.who !== who) {
      refuse(409, "Somebody here already pressed that the water has come.");
    }
    if (at === null) {
      delete day.came;
      return;
    }
    if (at !== undefined && !CLOCK.test(at)) {
      refuse(422, "Give the time as HH:MM.");
    }
    if (at !== undefined && at > clock) {
      refuse(422, "That time is still to come.");
    }
    day.came = { at: at ?? clock, who };
  },
  /** What a chlorine strip in the street tap showed. */
  strip(state, { level }, { who, date }) {
    const day = dayOf(state, date);
    if (level === null) {
      delete day.strip;
      return;
    }
    if (!["none", "ok"].includes(level)) {
      refuse(422, "A strip shows none or ok.");
    }
    day.strip = { level, who };
  },
  /** How the street tap before the building's own tank looks: it tells the pipe from the tank. */
  street(state, { water }, { who, date }) {
    const day = dayOf(state, date);
    if (water === null) {
      delete day.street;
      return;
    }
    if (!["dirty", "clean"].includes(water)) {
      refuse(422, "Say whether the street tap is dirty or clean.");
    }
    day.street = { water, who };
  },
  /** Something that happened near the building. */
  note(state, { kind, text, remove }, { who, date }) {
    const day = dayOf(state, date);
    if (remove) {
      const kept = day.notes.filter((n) => n.id !== remove || n.who !== who);
      if (kept.length === day.notes.length) {
        refuse(404, "Only the browser that wrote a note can remove it, on the same day.");
      }
      day.notes = kept;
      return;
    }
    const words = String(text ?? "").replace(/[\p{C}\s]+/gu, " ").trim().slice(0, 200);
    if (words.length < 6) {
      refuse(422, "Write a few words about what happened.");
    }
    if (PRIVATE.test(words)) {
      refuse(422, "Please leave out phone numbers.");
    }
    if (day.notes.length >= MOST_NOTES) {
      refuse(409, "Five notes a day is the most.");
    }
    state.notes = (state.notes ?? 0) + 1;
    day.notes.push({ id: state.notes, who, kind: KINDS.includes(kind) ? kind : "other", text: words });
  },
  /** Somebody closed the tank's valve, or opened it. */
  valve(state, { shut }, { date }) {
    state.valve = shut === true ? date : null;
  },
  /** The department says the pipe is repaired. That is a question to the homes, not an answer. */
  repaired(state, { said }, { date }) {
    state.claim = said === false ? null : { date, text: "The pipe is repaired." };
  },
};

/** Another building's website asks how the water is here. Returns whether the secretary has to be told: once a day at
 *  most, however many websites ask. */
export function takeQuestion(state, { by, at }, date) {
  const day = dayOf(state, date);
  if (day.question) {
    return false;
  }
  day.question = { by, at };
  return true;
}

/** What this building's assistant told another building's about the street. A later telling replaces an earlier one. */
export function keepTold(state, { by, at, list }, date) {
  dayOf(state, date).told = { by, at, list };
}

/** What one day's answers come to: counts and times, never who answered. */
export function factsOf(day) {
  const taps = Object.values(day?.taps ?? {});
  const dirty = taps.filter((t) => t.water === "dirty");
  const ill = taps.filter((t) => t.ill).length;
  const gate = taps.filter((t) => t.gate).sort((a, b) => a.at.localeCompare(b.at)).at(-1);
  // The first home that told of bad water by itself. A secretary's answer to another building's question is none.
  const [reported] = dirty.filter((t) => t.at && !t.gate).map((t) => t.at).sort();
  const pipeTap = day?.street?.water ?? gate?.water;
  return {
    dirty: dirty.length, clean: taps.length - dirty.length,
    // Under three ill homes, neighbours could guess which ones, so no number is given.
    ill: ill >= 3 ? "3 or more" : ill ? "some" : "none",
    ...(dirty.length && { colours: [...new Set(dirty.map((t) => t.colour).filter(Boolean))], smell: dirty.some((t) => t.smell) }),
    ...(day?.came && { came: day.came.at }), ...(day?.strip && { chlorine: day.strip.level }), ...(pipeTap && { pipeTap }),
    ...(reported && { reported }), ...(day?.question && { question: day.question }), ...(gate && { looked: gate.at }), ...(day?.told && { told: day.told }),
  };
}

/** Forget what is older than two weeks. */
export function tidy(state, date) {
  const [oldest] = lastDates(date);
  for (const day of Object.keys(state.days)) {
    if (day < oldest) {
      delete state.days[day];
    }
  }
  if (state.claim && state.claim.date < oldest) {
    state.claim = null;
  }
}

/** The building's public file. It has counts and times, never who answered. */
export function waterOf(building, state, date) {
  return {
    version: 1, live: true, note: "Counts only: this file never says which homes answered.",
    id: building.id, name: building.name, nameHi: building.nameHi || "", kind: building.kind, homes: building.homes,
    page: "./", x: building.x, y: building.y, arrives: building.arrives, ...(building.fedBy && { fedBy: building.fedBy }),
    neighbours: neighboursOf(building, state),
    days: lastDates(date).map((when, i) => ({
      day: i + 1, date: when, ...factsOf(state.days[when]),
      // The question stays open until the homes answer, so it is asked again every day.
      ...(state.claim && state.claim.date <= when && { repairClaim: state.claim.text }),
    })),
  };
}

/** What happened near the building, for its own page and its own assistant. */
export function notesOf(building, state, date, who = "") {
  return {
    version: 1, id: building.id,
    notes: lastDates(date).flatMap((when, i) => (state.days[when]?.notes ?? []).map(({ id, kind, text, who: by }) => ({ day: i + 1, kind, text, id, mine: Boolean(who) && by === who && when === date }))),
  };
}

/** The neighbours in the building's own file, and the ones residents added since. */
export const neighboursOf = (building, state) => [...new Set([...(building.neighbours ?? []), ...state.neighbours])].slice(0, 8);
