// One building's page. The page's buttons and the assistant call the same methods, so both
// follow the same rules. Works without the assistant and without an AI key.
import { readAnswer } from "../core/answers.js";
import { waterToday, withUsualTimes } from "../core/arrival.js";
import { DOCTOR, OWN_TAP, departmentLetter, homesMessage, reasonFor } from "../core/messages.js";
import { askAround, checkedSite, readPublicFile } from "../core/neighbours.js";
import { neighbourFile } from "../core/building.js";
import { recordOf } from "../core/ask.js";
import { newcomerAddress, newcomerFile, unpacked } from "../core/newcomer.js";
import { bookFacts, checkedHandOver, tellingOf } from "../core/logbook.js";
import { KINDS, checkedNotes, checkedTold, nearKey, notesUpTo } from "../core/notes.js";
import { ROUND_DAY, TRY_OUT, inRound, pageInRound } from "../core/round.js";
import { stepsOf } from "../core/steps.js";
import { chanceOfPipe, dayAt, dayName, dirtyNear, follow, minutes, onDay, placeFor } from "../core/story.js";
import { caretakerMessage, minutesLeft, valveFor, valvePlan } from "../core/valve.js";
import { checkedWorks, newsFor, withWorks } from "../core/works.js";
import { Ledger, sendInChat } from "./chat.js";
import { TOO_FEW, ownFacts, stillToAsk, traceFacts, typedNotes } from "../core/facts.js";
import { House } from "./house.js";
import { closedWords, newsWords } from "./news.js";
import { shuffledPanes } from "./panes.js";
import { stayAtPart } from "./parts.js";
import { openTown } from "./town/open.js";
import { coatOf } from "./town/paint.js";
import { modelView } from "./town/view.js";
import { Progress, stepSentence } from "./progress.js";
import { Question, glassOf } from "./question.js";
import { keepLooking, nextLook, noRound, pageHere, roundHere, startRound } from "./round.js";
import { StripTest } from "./strip.js";
import { Talk } from "./talk.js";
import { WORDS } from "./words.js";
import { ASK_WORDS, ROUND_WORDS } from "./words-ask.js";
import { LIVE_WORDS } from "./words-live.js";
import { FRONT, HERE as ME, MODE, NEIGHBOURS, OWN, RELAY, SIDES, TOWN, WORKS } from "./town.js";

const $ = (id) => document.getElementById(id);
const percent = (x) => Math.min(99, Math.round(x * 100));
const HERE = new URL("./water.json", import.meta.url).href;
const OWN_NOTES = new URL("./notes.json", import.meta.url).href;
/** Seconds each day stays on screen while the replay plays by itself. */
const DAY_SECONDS = 7.5;
/** Notes one building may add for one day. The neighbours read no more than five. */
const MOST_NOTES = 5;
/** Minutes from the usual time after which today's water is another supply, not a late one. */
const ODD_TIME = 120;
/** The page asks the neighbours again by itself this often, so a warning never waits for a reload. */
const ASK_EVERY = (MODE === "live" ? 1 : 5) * 60 * 1000;
/** Seconds the morning's water takes when it is shown running up to our own valve. */
const MORNING_SECONDS = 7;
/** On a real building's page the answers are real, and its own server counts them. */
const LIVE = MODE === "live";
/** The code of the try-out this page is in (core/round.js), or null on the recorded days. There a server counts too. */
const ROUND = MODE === "replay" && typeof location !== "undefined" ? roundHere() : null;
export const COUNTED = LIVE || ROUND !== null;
if (ROUND) {
  Object.assign(TOWN, { days: TOWN.days.slice(0, ROUND_DAY), today: ROUND_DAY, lastDay: ROUND_DAY });
}
const wordsIn = (language) => ({ ...WORDS[language], ...ASK_WORDS[language], ...(LIVE && LIVE_WORDS[language]), ...(ROUND && ROUND_WORDS[language]) });
const SAID = { en: wordsIn("en"), hi: wordsIn("hi") };
const NOWHERE = { kind: "none", sure: 0, before: null, roads: [] };
/** The building whose assistant was recorded asking another one (run.json). */
const RECORDED = "gulmohar";
/** What this browser remembers between visits. */
/** How long the assistant waits for the other websites, and for the invented secretaries. */
const OTHERS_MS = 12_000;
const KEPT = { mine: {}, near: {}, strips: {}, street: {}, valve: {}, came: {}, joined: {} };
/** The mark beside each thing the water department tells. */
const NEWS_MARKS = { look: "tap", drink: "can", dry: "valve", wait: "valve", round: "pipe", repaired: "tools", wash: "drop", give: "can", through: "pipe", dig: "tools" };

/** A new element with classes and text. Text is set as text: names come from other sites. */
function make(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  node.append(...children.filter((c) => c !== null && c !== undefined));
  return node;
}

/** One row of a table, and under it a wide row for anything longer. */
function rows(cells, more, className) {
  const main = make("tr", className, ...cells);
  return more.length ? [main, make("tr", className ? `${className} more` : "more", make("td"), wide(make("td", "", ...more.map((m) => make("p", "", m))), cells.length - 1))] : [main];
}

function wide(cell, columns) {
  cell.colSpan = columns;
  return cell;
}

/** The building in a link that asks to join: {address, file, site}, or null when the link is damaged. */
function newBuilding(asked) {
  const building = unpacked(asked);
  if (!building) {
    return null;
  }
  const address = newcomerAddress(FRONT, building.id);
  const file = newcomerFile(building, FRONT, TOWN.lastDay);
  return { address, file, site: checkedSite(file, address) };
}

/** The same at a real building, where the link has only an address in it. */
const wantsToJoin = (asked) => (neighbourFile(asked) ? { address: neighbourFile(asked) } : null);

export class App {
  /** The page object the assistant's actions use. */
  static page = null;
  /** The names under which the buildings' own code hands over what their books tell about the street. */
  static handedOver = [ME, ...NEIGHBOURS].map(nearKey);

  constructor() {
    this.language = "en";
    this.day = TOWN.today;
    this.sites = [];
    this.silent = [];
    this.asking = true;
    /** This visitor's own answers and notes, by day. */
    this.mine = {};
    this.near = {};
    /** What a chlorine strip showed here, by day, and since which day our tank valve is closed. */
    this.strips = {};
    this.valve = {};
    /** What this visitor saw at the street tap, before our tank, by day. */
    this.street = {};
    /** What the water department's website publishes, or null while it has not answered. */
    this.works = null;
    /** When this visitor pressed that the water has come, by day. */
    this.came = {};
    /** Buildings this visitor let onto the pipe in the replay: {address: file}. */
    this.joined = {};
    /** A building that asks to join, from the link that opened the page. */
    this.wanting = null;
    /** The time of day in a try-out, and the secretary's phone, both as our server gave them. */
    this.clock = "";
    this.phone = null;
    /** What the last look at all the websites gave, and when one last brought something new. */
    this.seen = "";
    this.changedAt = Date.now();
    this.sent = {};
    /** What the town's card shows: "whole", or "leak" for the place where the contamination enters. */
    this.view = "whole";
    /** The words under a form, by their key, so they follow the language. */
    this.notes = {};
    this.wholeLetter = false;
    this.calls = 0;
    /** This building's own notes about its street and tank. */
    this.written = [];
    /** The buildings our assistant has asked since the visitor's last message. */
    this.asked = new Set();
    /** What the books told so far, where no server keeps it: {id: {day, list}}. */
    this.told = {};
    /** The websites our assistant may contact without another question, because somebody has just pressed for it. */
    this.mayAsk = new Set();
    this.version = 0;
    this.calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.progress = new Progress({ calm: this.calm, again: () => this.render() });
    this.talk = new Talk({ calm: this.calm, again: () => this.me && this.render(), count: (told) => this.hear(Object.fromEntries(told.map(([id, answer]) => [nearKey(id), answer]))) });
  }

  // ---- what the page knows ----------------------------------------------------------

  get me() {
    return this.sites[0];
  }

  /** The page's words in the language shown. */
  get words() {
    return SAID[this.language];
  }

  /** What the visitor told is kept by day, and at a real building by date. */
  get key() {
    return this.keyOf(this.day);
  }

  keyOf(day) {
    return this.me.days.find((d) => d.day === day)?.date ?? day;
  }

  dayName(day) {
    return dayName(day, this.me?.days.find((d) => d.day === day)?.date, this.language);
  }

  name(id, language = this.language) {
    const site = this.sites.find((s) => s.id === id);
    return (language === "hi" && site?.nameHi) || site?.name || (id === "main" ? "the main" : id);
  }

  /** A building's name in both languages, for the messages. */
  bothNames = (id) => ({ en: this.name(id, "en"), hi: this.name(id, "hi") });

  /** Every site as published, with the time water usually comes, from everyone's presses, and the way it comes
   *  where the water department has closed a pipe. This visitor's answer and notes are added to this building,
   *  and to every building what its book told, unless only the numbers are wanted. */
  town(told = this.told) {
    const heard = (site) => ({ ...site, days: site.days.map((d) => (told?.[site.id]?.day === d.day ? { ...d, told: { list: told[site.id].list } } : told ? d : { ...d, told: undefined })) });
    return withUsualTimes(withWorks(this.sites.map(heard).map((site, i) => (i > 0 ? site : {
      ...site,
      // A server has already counted what this visitor told.
      ...(!COUNTED && {
      notes: [...this.written, ...Object.entries(this.near).flatMap(([day, notes]) => notes.map((note) => ({ day: Number(day), ...note })))],
      days: site.days.map((d) => {
        const { water } = this.mine[d.day] ?? {};
        const reported = d.reported ?? (water === "dirty" ? this.came[d.day] ?? d.came ?? site.arrives : undefined);
        return { ...d, dirty: d.dirty + (water === "dirty" ? 1 : 0), clean: d.clean + (water === "clean" ? 1 : 0), chlorine: this.strips[d.day] ?? d.chlorine, came: this.came[d.day] ?? d.came, pipeTap: this.street[d.day] ?? d.pipeTap, ...(reported && { reported }) };
      }) }),
      ...(COUNTED && { notes: this.written }),
    })), this.works), this.day);
  }

  /** Everything the page shows today, worked out once per change. */
  today() {
    if (this.worked?.version !== this.version) {
      const town = this.town();
      const { trace, buildings, history } = follow(town, this.day);
      const facts = Object.fromEntries(town.map((s) => [s.id, onDay(s, this.day)]));
      const place = placeFor(this.me.id, trace, facts);
      const alone = town.some((s) => s.days.some((d) => d.told)) ? placeFor(this.me.id, follow(this.town(null), this.day).trace, facts) : place;
      const { near, unsure } = dirtyNear(this.me.id, place, facts);
      const mine = { ...buildings[this.me.id], ...(unsure && buildings[this.me.id].message === "none" && { message: "look" }) };
      const news = newsFor(this.me.id, this.works, this.day);
      const why = reasonFor({ me: this.me.id, place, facts: facts[this.me.id], level: mine.message, caseState: mine.case, nameOf: this.bothNames, news, near });
      const plan = valvePlan({ town, place, buildings });
      const water = waterToday({ sites: town, day: this.day, id: this.me.id, feeders: trace.feeders });
      const steps = stepsOf({ sites: town, me: this.me.id, day: this.day, place, trace, works: this.works, message: mine.message });
      this.worked = { version: this.version, town, trace, buildings, history, facts, place, alone, mine, why, plan, water, news, steps, valve: valveFor(this.me.id, plan, mine, { news, water }) };
    }
    return this.worked;
  }

  published(site, day = this.day) {
    return site.days.find((d) => d.day === day) || {};
  }

  changed() {
    this.version += 1;
    this.render();
  }

  // ---- what visitors and the assistant can do ----------------------------------------

  /** Where the contamination enters and what to do with the tank valve, in words for the assistant. */
  entry(place) {
    return place.kind === "none" ? TOO_FEW : place.kind === "alone" ? "not known: no other building has answered, so it can be the street pipe or this building's own tank" : `${place.kind}${place.heard === false && place.kind === "pipe" ? ", somewhere" : ""} before ${this.name(place.before, "en")}`;
  }

  valveNow(valve) {
    return !valve ? "nothing to do" : valve.act === "open" ? "can be opened again" : valve.act === "dry" ? "keep it closed: no water comes until the pipe is replaced" : valve.act === "wait" ? "keep it closed: no water comes until the water department starts the backup supply" : valve.act === "wash" ? `keep it closed until ${valve.until}: until then the new water only washes the pipes` : this.isShut() ? "closed, keep it closed" : this.coming() ? `close it now: dirty water is on its way and comes at about ${this.coming()}` : `close it before ${valve.arrives} tomorrow, when dirty water comes`;
  }

  /** The time today's water is expected here, while it is still on its way, or null. */
  coming() {
    const { state, about } = this.today().water;
    return state === "coming" ? about : null;
  }

  /** Today's water in words, for the assistant. */
  waterWords() {
    const { state, about, late, seen, way } = this.today().water;
    const compared = `${Math.abs(late) > ODD_TIME ? "not at its usual time" : late === 0 ? "as usual" : `${Math.abs(late)} minutes ${late > 0 ? "later" : "earlier"} than usual`}${way ? `, because it comes round by ${this.name(way.by, "en")}` : ""}`;
    const at = seen && `it came to ${this.name(seen.id, "en")} at ${seen.came}`;
    return {
      stopped: "no water comes at the moment: the leaking pipe is closed, and the water department has not started the backup supply yet",
      here: `came at ${about}, ${compared}`, coming: `on its way: ${at}, and should be here at about ${about}${way ? `, ${compared}` : ""}`,
      after: `should be here already: ${at}`, waiting: `nobody on the pipe has pressed yet that it came. It usually comes at ${about}`,
    }[state];
  }

  /** Whether this visitor said today that their own water is dirty. Then it is not for drinking, whatever others say. */
  get ownTapIsDirty() {
    return this.mine[this.key]?.water === "dirty";
  }

  /** The page's own advice on drinking, in both languages, for the assistant. */
  drinking(mine, why) {
    const said = (language) => homesMessage(mine.message, why, language, { nameOf: this.bothNames }).split("\n");
    const [en, hi] = ["en", "hi"].map((language) => (mine.message === "none" ? said(language)[0] : `${said(language)[0].replace(/^[^:]+: /, "")} ${said(language)[2]}`));
    if (this.ownTapIsDirty) {
      return { doNow: `${OWN_TAP.en.sign} ${OWN_TAP.en.advice}`, doNowHindi: `${OWN_TAP.hi.sign} ${OWN_TAP.hi.advice}`, ...(mine.message === "careful" && { forTheOtherHomes: en }) };
    }
    return { doNow: en, doNowHindi: hi };
  }

  /** One thing the water department tells, in words: [title, text]. */
  newsWords(n, language = this.language) {
    return newsWords(n, SAID[language], (id) => this.name(id, language));
  }

  /** The same for the assistant: finished sentences, with who gives water and how far away. */
  worksWords() {
    const w = SAID.en;
    const water = (n) => [...n.from.map((g) => `${this.name(g.id, "en")}, ${w.away(g.metres, g.homes)}`), ...(n.tanker ? [w.tankerFor(n.tanker)] : [])].join(". ");
    return this.today().news.map((n) => (n.kind === "drink" ? `Until our homes say that the tap is clean, they get drinking water here: ${water(n)}.` : this.newsWords(n, "en").join(". ")));
  }

  /** How the asking between the websites went, for the assistant: finished sentences, in the order things happened. */
  stepWords() {
    return this.today().steps.filter((s) => s.kind !== "ready").map((s) => stepSentence(s, SAID.en, (id) => this.name(id, "en"), this.me.id));
  }

  /** The question of another building on the day shown: {by, at, says?, looked?}, or null. */
  questionHere() {
    const day = this.published(this.me);
    const record = day.question && recordOf({ days: [day] }, this.day);
    return day.question ? { ...day.question, ...(record && { says: record.says, looked: day.looked ?? day.question.at }) } : null;
  }

  /** The same in words, for the assistant. */
  questionWords({ by, at, says, looked }) {
    const name = this.name(by, "en");
    return says ? SAID.en.askedThen(name, at, says, looked) : `${SAID.en.askUs(name)} Nobody here has answered yet.`;
  }

  /** What the water department did on the day shown. */
  worksToday() {
    return this.works?.days.find((d) => d.day === this.day) ?? null;
  }

  /** The buildings whose books can still tell which of the possible pipes it is, the one that can tell most first:
   *  [{id, opens?}]. The water department knows the pipes. Without one, the page's own numbers have to do. */
  toAsk() {
    const { steps, alone } = this.today();
    const direct = this.sites.slice(1).filter((s) => this.me.neighbours.includes(s.address)).map((s) => s.id);
    const list = this.works ? steps.find((s) => s.kind === "between")?.ask ?? [] : stillToAsk({ place: alone, direct }).filter((id) => !this.toldToday().includes(id)).map((id) => ({ id }));
    return list.filter(({ id }) => !this.asked.has(id));
  }

  /** What goes beside the words of every question in a try-out: which one it is. */
  get tryOut() {
    return ROUND ? { [TRY_OUT]: ROUND } : {};
  }

  /** This building's own facts and today's advice. Counts only. */
  async waterStatus(day) {
    await this.ready;
    if (day !== undefined && day !== this.day) {
      return ownFacts(this.town()[0], day);
    }
    const { mine, why, facts, place, valve } = this.today();
    return {
      ...ownFacts(this.town()[0], this.day),
      todaysWater: this.waterWords(),
      valveOfOurOwnTank: this.valveNow(valve),
      ...(this.today().steps.length > 0 && { whatHappenedByItself: this.stepWords() }),
      ...(this.questionHere() && { anotherBuildingAsked: this.questionWords(this.questionHere()) }),
      ...(this.today().news.length > 0 && { fromTheWaterDepartment: this.worksWords() }),
      advice: mine.message, ...this.drinking(mine, why), reason: why.en, reasonHindi: why.hi, case: mine.case,
      contaminationEnters: this.entry(place),
      homesDirtyHere: facts[this.me.id].dirty,
      neighbours: this.sites.slice(1).filter((s) => this.me.neighbours.includes(s.address)).map((s) => ({ name: s.name, page: s.page })),
      pageLanguage: this.language,
    };
  }

  /** Read every building again and work out where the contamination enters, for the assistant. While more than one pipe is
   *  possible, the page names the buildings that can tell what happened beside them, and the assistant chooses whom to ask.
   *  `handed` is what the buildings' own code gave beside their assistants' words. */
  async tracePipe(handed = {}) {
    await this.ready;
    await this.hear(handed);
    const next = this.toAsk();
    if (next.length) {
      return this.whoCanTell(next);
    }
    this.showAsking();
    this.sites.slice(1).forEach((s, i) => setTimeout(() => this.stage?.ask(s.id), i * 110));
    await this.askNeighbours();
    this.showAsking(false);
    const silent = this.silent.map((a) => new URL(a).host + new URL(a).pathname);
    const [step, found] = ["agents", "found"].map((kind) => this.today().steps.find((s) => s.kind === kind));
    const beside = [...new Set([...this.asked, ...this.toldToday()])].filter((id) => id !== this.me.id || this.toldToday().includes(id));
    return { decided: true, ...traceFacts({ ...this.today(), step, found: found?.from ? found : null, valves: this.today().plan.list, department: closedWords(this.worksToday(), (id) => this.name(id, "en")), day: this.day, nameOf: (id) => this.name(id, "en"), silent, asked: beside }) };
  }

  /** More than one pipe fits what the taps say: the facts an assistant needs to choose whom to ask. */
  whoCanTell(next) {
    const maybe = this.worksToday()?.maybe ?? [];
    const pipes = maybe.length ? maybe.map((p) => ({ ...p, chance: p.now ?? p.sure })) : this.today().alone.roads.slice(0, 2).map((r) => ({ from: r.from, to: this.today().alone.before, chance: r.chance }));
    const words = (p) => `${this.name(p.from, "en")} to ${this.name(p.to, "en")}`;
    return {
      ok: false, decided: false, possiblePipes: pipes.map((p) => `${words(p)}, ${percent(p.chance)}%`),
      whoCanTell: next.map(({ id, opens }) => ({
        building: id === this.me.id ? "our own building" : this.name(id, "en"), tool: id === this.me.id ? "website_look_in_our_book" : `${id}_water`,
        standsBeside: pipes.filter((p) => [p.from, p.to].includes(id)).map(words), ...(opens && { people: `nobody is there before ${opens}, but its assistant can look into its book` }),
      })),
      next: `Choose the one building that can tell most, and call its tool with the request "Day ${this.day}: did anything happen in the street near you, like digging or a broken drain? Say what, on whose side, and on which day." Then call website_trace_pipe again.`,
    };
  }

  /** The buildings whose assistants already told what stands in their books about the days up to the one shown. */
  toldToday() {
    return this.today().town.filter((s) => s.days.some((d) => d.day === this.day && d.told)).map((s) => s.id);
  }

  /** What a building's own code handed over beside its assistant's words counts as evidence from now on. In a try-out our
   *  server has the other building's confirm and publish it, and the water department looks again. */
  async hear(handed) {
    const known = this.toldToday();
    const news = this.sites.map(({ id }) => [id, checkedHandOver(handed[nearKey(id)])]).filter(([id, answer]) => answer && !known.includes(id) && !this.confirming?.has(id));
    this.confirming = new Set([...(this.confirming ?? []), ...news.map(([id]) => id)]);
    for (const [id, { day, entries, list }] of news) {
      this.handed = { ...this.handed, [id]: { day, entries, list } }; // scripts/record.mjs keeps it with a recorded talk.
      if (!ROUND) {
        this.told[id] = { day: Math.min(day, this.day), list: checkedTold({ list }).list };
      } else if (await this.tell("heard", { from: id, entries })) {
        this.asked.add(id); // Its website does not confirm it, so it does not count.
      }
      this.confirming.delete(id);
    }
    if (news.length) {
      await (ROUND ? this.askNeighbours(true) : null);
      this.changed();
    }
  }

  /** What our own book tells about the street, for our own assistant. In a try-out and on the recorded days our server
   *  reads it. */
  async lookInOurBook(day = this.day) {
    await this.ready;
    const answer = COUNTED && !ROUND ? await tellingOf(notesUpTo(this.town()[0], day), [], { day }) : await fetch(new URL(`live/${ROUND ?? "days"}/api/book`, HERE), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ day }) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    return answer ? bookFacts(this.me, answer, (id) => SIDES.find((s) => s.id === id)?.name ?? this.name(id, "en"), (d) => dayAt(this.me, d)) : { ok: false, reason: "Our book cannot be read at the moment." };
  }

  /** One press lets our assistant ask the ones of the buildings beside the pipes that are still possible, and only those.
   *  It asks in the chat below, so everything it does can be read there too. */
  async askAssistants() {
    this.asked.clear();
    const next = this.toAsk().map(({ id }) => id);
    this.mayAsk = new Set(this.sites.filter((s) => next.includes(s.id)).map((s) => new URL(s.address).host));
    this.talk.begin(next);
    if (!await sendInChat(this.words.askAgents)) {
      this.talk.replay("");
    }
  }

  /** Somebody talks with our assistant: from now on the chat stands beside the model of the town. It moves up in the
   *  page, and the page moves with it, so nothing jumps under the reader's eyes. */
  openTalk() {
    const root = document.documentElement;
    if (!this.canChat || root.hasAttribute("data-talk")) {
      return;
    }
    const top = () => $("agent-app").getBoundingClientRect().top;
    const before = top();
    root.toggleAttribute("data-talk", true);
    scrollBy({ top: top() - before, behavior: "instant" });
  }

  /** Whether the visitor's press already covers contacting this website, for the kit's own question before each contact. */
  mayContact(host) {
    return this.talk.state === "live" && this.mayAsk.has(host);
  }

  /** Count this visitor's own tap once a day. Saying it again replaces the earlier answer. `gate` says that it is the
   *  tap at the building's gate, before its own tank: that is what another building's question asks for. */
  async reportMyTap({ water, colour, smell, ill, words, gate }) {
    await this.ready; // Somebody may press in the first moment, before the page has read its file.
    let answer = { water, colour: colour || null, smell: smell === true, ill: ill === true };
    if (!water && words) {
      answer = readAnswer(words);
    } else if (!water && (colour || smell)) {
      answer.water = "dirty";
    }
    if (answer.water !== "dirty" && answer.water !== "clean") {
      return { ok: false, field: "water", reason: this.words.unread };
    }
    if (answer.water === "clean" && (answer.colour || answer.smell)) {
      answer.water = "dirty";
    }
    if (COUNTED && this.day !== TOWN.today) {
      this.setDay(TOWN.today); // A server counts an answer for today.
    }
    const quiet = !this.today().steps.length;
    const refused = await this.tell("tap", { water: answer.water, colour: answer.colour, smell: answer.smell, ill: answer.ill, ...(gate && { gate }) });
    if (refused) {
      this.say("tap", refused.problem);
      return refused;
    }
    this.mine[this.key] = answer;
    this.notes.words = this.notes.tap = null;
    this.remember();
    this.changed();
    const { mine, why, facts, place, valve } = this.today();
    if (answer.water === "dirty" && !gate) {
      this.showAnswers(quiet && this.today().steps.length > 0);
    }
    // Facts and nothing to do next: a small model reads an instruction in here out to the visitor.
    return {
      ok: true, counted: answer, homesDirtyHere: facts[this.me.id].dirty, homesCleanHere: facts[this.me.id].clean, advice: mine.message, ...this.drinking(mine, why), reason: why.en, reasonHindi: why.hi,
      ...(answer.water === "dirty" && {
        ...this.whatIsKnown(), ...(valve?.act === "close" && { forTheCaretaker: `the valve of our own tank: ${this.valveNow(valve)}` }),
        warning: LIVE ? "written on this page, ready to share with the WhatsApp button" : "written on this page for the homes, not sent: it waits for the visitor's yes",
      }),
    };
  }

  /** Somebody saw the water run into our building. The first press may be late, so the time can be corrected.
   *  In the replay a press counts at the time the water is expected, because the day is not really today. */
  async waterHasCome(at) {
    if (at !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(at)) {
      return { ok: false, field: "at", reason: "Give the time as HH:MM, for example 06:08." };
    }
    const refused = await this.tell("came", { at });
    if (refused) {
      this.say("came", refused.problem);
      return refused;
    }
    this.notes.came = null;
    this.came[this.key] = COUNTED ? this.published(this.me).came : at ?? this.today().water.about;
    this.remember();
    this.changed();
    const { water, valve } = this.today();
    return {
      ok: true, todaysWater: this.waterWords(), nextBuildings: water.next.map(({ id, about }) => `${this.name(id, "en")} at about ${about}`),
      ...(valve?.act === "close" && { valveOfOurOwnTank: this.isShut() ? "closed" : "this water is dirty: close the valve now" }), ...(valve?.act === "wash" && { valveOfOurOwnTank: this.valveNow(valve) }), ...(!COUNTED && { note: "Replay: the press stays in this browser." }),
    };
  }

  async waterHasNotCome() {
    const refused = await this.tell("came", { at: null });
    if (refused) {
      this.say("came", refused.problem);
      return;
    }
    delete this.came[this.key];
    this.remember();
    this.changed();
  }

  /** Somebody looked at the street tap, before our tank. It is what tells a dirty street pipe from a dirty tank of
   *  our own. `null` takes the answer back. */
  async lookedAtStreet(water) {
    const refused = await this.tell("street", { water });
    if (refused) {
      this.say("tap", refused.problem);
      return;
    }
    if (water) {
      this.street[this.key] = water;
    } else {
      delete this.street[this.key];
    }
    this.remember();
    this.changed();
  }

  /** Count what a chlorine strip showed here today: "none" for almost none, or "ok". */
  async countStrip(level) {
    const refused = await this.tell("strip", { level });
    if (refused) {
      this.say("tap", refused.problem);
      return;
    }
    this.strips[this.key] = level;
    this.remember();
    this.changed();
    if (level === "none") {
      this.showAnswers(false);
    }
  }

  async forgetStrip() {
    if (await this.tell("strip", { level: null })) {
      return;
    }
    delete this.strips[this.key];
    this.remember();
    this.changed();
  }

  /**
   * One report is enough: from here on everything goes by itself. In a try-out and at a real building our server asks
   * all the other websites, and what they publish comes back step by step (core/steps.js). On the recorded days the page
   * only reads them again. It stops where a person has to decide: nothing is sent to the homes. `first` brings the list
   * of steps into view, unless the visitor talks with our assistant: then the page stays at the chat.
   */
  async showAnswers(first) {
    if (first && !document.documentElement.hasAttribute("data-talk")) {
      $("acted").scrollIntoView({ block: "start", behavior: this.calm ? "auto" : "smooth" });
    }
    this.showAsking();
    this.sites.slice(1).forEach((s, i) => setTimeout(() => this.stage?.ask(s.id), i * 110));
    await Promise.all([this.askNeighbours(true), this.pause(1600)]);
    if (COUNTED) {
      await this.askNeighbours(true); // By now the others have taken the question.
    }
    this.showAsking(false);
  }

  pause(ms) {
    return new Promise((done) => setTimeout(done, this.calm ? 0 : ms));
  }

  /** Whether our tank valve is closed on the day shown. */
  isShut() {
    return this.valve.since !== undefined && this.valve.since <= this.key;
  }

  /** Somebody closed our tank valve, or opened it. The town shows what that does to the water. */
  async turnValve(shut) {
    if (await this.tell("valve", { shut })) {
      this.say("tap", "notSaved");
      return;
    }
    this.valve = shut ? { since: this.key } : {};
    this.remember();
    this.changed();
    if (["close", "wash"].includes(this.today().valve?.act)) {
      this.stage?.look("home");
      this.stage?.run(MORNING_SECONDS, true);
      clearTimeout(this.settling);
      this.settling = setTimeout(() => this.lookAt(this.view), (MORNING_SECONDS + 3) * 1000);
    }
  }

  async forgetMyTap() {
    if (await this.tell("tap", { water: null })) {
      return;
    }
    delete this.mine[this.key];
    this.remember();
    this.changed();
    if (ROUND) {
      await this.askNeighbours(true);
    }
  }

  /** Note something that happened near this building today. It can settle which pipe it is. */
  async addNotice(text, kind = "other") {
    const words = String(text ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
    const today = this.near[this.day] ?? [];
    const problem = words.length < 6 ? "nearShort" : /\d(?:[\s-]?\d){7,}/.test(words) ? "nearPrivate" : today.length >= MOST_NOTES ? "nearFull" : null;
    if (problem) {
      return { ok: false, field: "text", problem, reason: this.words[problem] };
    }
    const refused = await this.tell("note", { kind, text: words });
    if (refused) {
      return { ...refused, field: "text" };
    }
    if (COUNTED) {
      return { ok: true, day: this.day, noted: words };
    }
    this.near[this.day] = [...today, { kind: KINDS.includes(kind) ? kind : "other", text: words }];
    this.remember();
    this.changed();
    return { ok: true, day: this.day, noted: words, note: "Replay: the note stays in this browser. Neighbours' sites do not get it." };
  }

  removeNotice(day, index) {
    this.near[day] = this.near[day].filter((_, i) => i !== index);
    this.remember();
    this.changed();
  }

  /** The message for this building's homes, or the letter for the department. */
  writeMessage(kind, language = this.language) {
    const { mine, why, place, facts, buildings, town, news } = this.today();
    if (kind === "homes") {
      return { ok: true, level: mine.message, text: homesMessage(mine.message, why, language, { news, nameOf: this.bothNames }) };
    }
    if (kind === "caretaker") {
      const { valve } = this.today();
      const text = caretakerMessage(valve, { me: this.me.id, dirtyHomes: facts[this.me.id].dirty, nameOf: this.bothNames, language, coming: this.coming() });
      return text ? { ok: true, text } : { ok: false, reason: this.words.nothingToSend };
    }
    if (place.kind === "none") {
      return { ok: false, reason: this.words.noLetter };
    }
    const rows = town.filter((s) => buildings[s.id].message === "strong" || facts[s.id].dirty >= 2)
      .sort((a, b) => a.arrives.localeCompare(b.arrives))
      .map((s) => ({ name: s.name, arrives: s.arrives, dirty: facts[s.id].dirty, clean: facts[s.id].clean, chlorine: facts[s.id].chlorine }));
    const today = this.worksToday();
    const shut = place.kind === "pipe" && today?.closed.find((p) => p.to === place.before);
    const near = ["tank", "alone"].includes(place.kind) ? [place.before] : [...place.roads.slice(0, 2).map((r) => r.from), place.before];
    // An entry in a book is private. Only what its building told goes into the letter.
    const notes = town.filter((s) => near.includes(s.id)).flatMap((s) => [
      ...typedNotes(s, this.day).map((n) => ({ name: s.name, day: n.day, text: n.text })),
      ...(s.days.findLast((d) => d.day <= this.day && d.told)?.told.list ?? []).map((t) => ({ name: s.name, day: t.day, text: SAID.en.told(t.what, t.beside && this.name(t.beside, "en")) })),
    ]);
    return {
      ok: true,
      text: departmentLetter({
        place, rows, closed: this.today().plan.list.length, shut: shut ? { ...shut, turned: today.turned } : null, day: this.day, dayOf: (day) => dayAt(this.me, day), town: TOWN.name, notes, names: (id) => this.name(id, "en"),
        roads: (place.heard ? place.roads : []).filter((r) => r.from !== "main").slice(0, 2).map((r) => ({ name: this.name(r.from, "en"), chance: r.chance })),
      }),
    };
  }

  /** The read-only check before a message goes to every home. */
  checkSend({ expectedAdvice } = {}) {
    if (!this.me) {
      return { ok: false, reason: this.words.asking };
    }
    const { mine } = this.today();
    if (mine.message === "none") {
      return { ok: false, reason: this.words.nothingToSend };
    }
    if (expectedAdvice && expectedAdvice !== mine.message) {
      return { ok: false, reason: `The advice is now "${mine.message}", not "${expectedAdvice}". Read website_get_water_status again.` };
    }
    return { ok: true, homes: this.me.homes, level: mine.message, text: this.writeMessage("homes").text };
  }

  sendToHomes(args) {
    const check = this.checkSend(args);
    if (!check.ok) {
      return check;
    }
    this.sent[this.key] = check.level;
    this.render();
    this.stage?.ping();
    // The visitor has just read the message in the window. One finished sentence is all that is left to say.
    return { ok: true, homes: check.homes, level: check.level, nowAnswer: `The warning went to all ${check.homes} homes.`, note: "Replay: the homes are invented, so nothing left this browser." };
  }

  setDay(day) {
    if (!TOWN.days.some((d) => d.day === day)) {
      return { ok: false, field: "day", reason: `Choose a day from ${TOWN.days[0].day} to ${TOWN.lastDay}.` };
    }
    this.day = day;
    this.asked.clear();
    this.notes = {};
    this.askToSend(false);
    this.version += 1;
    this.progress.showAll(this.today().steps);
    this.render();
    const { mine, why } = this.today();
    return { ok: true, day, ...(!LIVE && { happened: TOWN.days.find((d) => d.day === day).what }), advice: mine.message, reason: why.en, case: mine.case };
  }

  setLanguage(language) {
    this.language = language;
    this.render();
  }

  // ---- starting up ---------------------------------------------------------------------

  async start() {
    const asked = new URLSearchParams(location.search);
    const day = asked.has("run") ? ROUND_DAY : Number(asked.get("day")); // The assistants were recorded on that day.
    if (TOWN.days.some((d) => d.day === day)) {
      this.day = day;
    }
    document.documentElement.dataset.mode = ROUND ? "round" : MODE;
    if (COUNTED) {
      this.server = new House(location.host + location.pathname, ROUND ? `./live/${ROUND}/` : "./");
      const home = await this.server.home().catch((error) => ROUND && noRound(error));
      if (!home) {
        return new Promise(() => {}); // The page is on its way to another address.
      }
      this.takeHome(home);
    } else {
      const [me, own] = OWN ? [OWN.water, OWN.notes] : await Promise.all([readPublicFile(HERE), readPublicFile(OWN_NOTES)]);
      this.sites = [checkedSite(me, OWN?.address ?? HERE)];
      this.written = checkedNotes(own.notes);
    }
    const [english, hindi] = document.querySelectorAll(".nameplate span");
    if (OWN) {
      // The page was made for any building. Its name comes from the link.
      document.title = document.title.replace(/^.*?:/, `${this.me.name}:`);
      [english.textContent, hindi.textContent] = [this.me.name, this.me.nameHi || this.me.name];
    }
    // Without a Hindi name both are the same, and one is enough.
    document.querySelector(".nameplate").classList.toggle("same", english.textContent === hindi.textContent);
    if (!ROUND) {
      this.recall();
    }
    this.hearJoin();
    this.changed();
    await this.askNeighbours();
    // What happened before the page was opened stands there at once.
    this.opened = true;
    this.progress.showAll(this.today().steps);
    if (ME === RECORDED && !COUNTED) {
      this.talk.show(); // The recorded days show the recorded talk that belongs to them.
    }
    this.render();
    this.pressFromLink();
    this.keepLooking();
    // The town is heavy, so it loads last, and on a phone only when it is about to be seen.
    new IntersectionObserver((entries, eye) => {
      if (entries.some((e) => e.isIntersecting)) {
        eye.disconnect();
        this.raiseTown();
      }
    }, { rootMargin: "500px 0px" }).observe($("stage"));
  }

  /** What this browser remembers from earlier visits. */
  recall() {
    for (const [kept, empty] of Object.entries(KEPT)) {
      try {
        this[kept] = JSON.parse(localStorage.getItem(this.memoryKey(kept))) || { ...empty };
      } catch {
        this[kept] = { ...empty };
      }
    }
    // Notes from an earlier version of the page were plain text.
    this.near = Object.fromEntries(Object.entries(this.near).map(([day, notes]) => [day, notes.map((note) => (typeof note === "string" ? { kind: "other", text: note } : note))]));
    if (LIVE) {
      this.valve = this.shared;
    }
  }

  /** The question went out by WhatsApp or Telegram, and one of the two links in it was opened: that is the press. */
  pressFromLink() {
    const url = new URL(location.href);
    const said = url.searchParams.get("gate");
    if (said && COUNTED) {
      url.searchParams.delete("gate");
      history.replaceState(null, "", url); // A reload must not answer again.
      this.question.press(glassOf(said === "clean" ? "clean" : "brown"));
    }
  }

  /** Look at all the websites again by itself: now and then on a quiet day, every few seconds while somebody is awaited.
   *  A hidden page does not ask, unless it has to show the question for a browser that cannot be reached otherwise. */
  keepLooking() {
    const awaited = () => this.today().steps.some((s) => s.open) || (this.questionHere() && !this.questionHere().says);
    this.wake = keepLooking(() => (ROUND || (LIVE && awaited()) ? nextLook({ changedAt: this.changedAt, awaited: awaited() }) : ASK_EVERY), () => this.askNeighbours(true), { hiddenToo: () => this.question?.on === "phoneOpenOnly" });
  }

  /** What our own server says about this building: everybody's answers, counted together. `mine` is what this browser
   *  told, where the server keeps it. */
  takeHome({ water, address, notes, valve, days, needsKey, mine, clock, phone }) {
    this.sites = [checkedSite(water, address ?? HERE), ...this.sites.slice(1)];
    this.written = notes;
    this.valve = this.shared = valve ? { since: valve } : {};
    this.locked = needsKey && !this.server.key;
    this.clock = clock ?? "";
    this.phone = phone ?? null;
    if (mine) {
      const today = (value) => (value === undefined ? {} : { [this.keyOf(TOWN.today)]: value });
      Object.assign(this, { mine: today(mine.tap), came: today(mine.came), strips: today(mine.strip), street: today(mine.street) });
    }
    if (!ROUND && JSON.stringify(TOWN.days) !== JSON.stringify(days)) {
      // Midnight has passed, or the page has just opened.
      TOWN.days = days;
      $("days").replaceChildren();
    }
  }

  /** Tell our own server. On the recorded days there is none, and nothing is refused. */
  async tell(what, said) {
    if (!COUNTED) {
      return null;
    }
    const { home, problem, reason } = await this.server.tell(what, said);
    if (home) {
      this.takeHome(home);
      this.changedAt = Date.now();
      this.changed();
      this.wake?.();
      return null;
    }
    return { ok: false, problem, reason };
  }

  async raiseTown() {
    await Promise.all(["600 13px \"IBM Plex Sans\"", "600 13px \"IBM Plex Sans Devanagari\""].map((font) => document.fonts.load(font, "Aपा")));
    await openTown($("stage"), {
      still: this.calm, brief: true, onPick: (id) => this.openHouse(id), onClock: (time) => this.tick(time),
      use: (stage) => {
        this.stage = stage;
        stage.looking = this.view;
        stage.show(this.townView());
        $("follow").hidden = this.calm || !stage.flies;
      },
    });
  }

  townView() {
    const w = this.words;
    const { place } = this.today();
    return modelView({ ...this.today(), place: place.kind === "alone" ? NOWHERE : place, day: this.day, me: this.me.id, name: TOWN.name, words: w, nameOf: (id) => this.name(id), usual: null, shut: this.isShut() ? [this.me.id] : [], works: this.worksToday(), links: this.works?.backup });
  }

  /** The town's clock, and under it how long the dirty water still takes to our building. */
  tick(time = $("clock").textContent) {
    const w = this.words;
    const { valve } = this.today();
    $("clock").textContent = time;
    $("reaches").hidden = !["close", "wash", "dry", "wait"].includes(valve?.act);
    if (["wash", "dry", "wait"].includes(valve?.act)) {
      const left = valve.act === "wash" ? minutesLeft(minutes(valve.about), minutes(time)) : 0;
      $("reaches").textContent = valve.act === "dry" ? w.newNone : valve.act === "wait" ? w.newWaits : left ? w.newIn(left) : w.newWashes;
      $("reaches").dataset.level = "none";
    }
    if (valve?.act === "close") {
      const left = minutesLeft(valve.minute, minutes(time));
      $("reaches").textContent = left ? w.reachesIn(left) : this.isShut() ? w.reachesShut : w.reachesNow;
      $("reaches").dataset.level = this.isShut() ? "none" : "strong";
    }
  }

  /** Read what the neighbours publish. With `quiet`, the page keeps what it shows until they answer. */
  async askNeighbours(quiet = false) {
    this.asking = !quiet;
    let read = (address) => (this.joined[address] ? structuredClone(this.joined[address]) : readPublicFile(address.replace(new RegExp(RELAY.from), RELAY.to)));
    let department = () => this.askWorks();
    if (COUNTED) {
      // Our own server reads the neighbours, so their sites never hear from a visitor's browser.
      const [home, town] = await Promise.all([this.server.home(), this.server.town()]).catch(() => []);
      const seen = JSON.stringify([home?.water, home?.notes, home?.valve, home?.mine, town]);
      if (!home || seen === this.seen) {
        this.clock = home?.clock ?? this.clock;
        this.asking = false;
        this.render();
        return;
      }
      [this.seen, this.changedAt] = [seen, Date.now()];
      this.takeHome(home);
      read = async (address) => (this.joined[address] ? structuredClone(this.joined[address]) : town.answers[address] ?? Promise.reject(new Error("did not answer")));
      department = async () => checkedWorks(town.works, inRound(WORKS?.page ?? location.href, ROUND));
    }
    const known = this.sites;
    const [works, { sites, silent }] = await Promise.all([department(), askAround({ ...this.me, neighbours: [...this.me.neighbours, ...Object.keys(this.joined)] }, {
      read,
      onAnswer: (site) => {
        // The first time, buildings light up on the map as they answer.
        if (!this.sites.some((s) => s.id === site.id)) {
          this.sites = [...this.sites, site];
          this.changed();
        }
      },
    })]);
    this.works = works ?? this.works;
    this.asking = false;
    this.sites = sites.length >= known.length || silent.length ? [this.me, ...sites.slice(1)] : known;
    this.silent = silent;
    this.changed();
  }

  /** Read what the water department publishes. A real building has none here. Without an answer the page keeps what it knew. */
  async askWorks() {
    try {
      const works = WORKS && checkedWorks(await readPublicFile(WORKS.file), WORKS.address);
      if (works && !this.works) {
        this.works = works;
        this.changed();
      }
      return works;
    } catch {
      return null;
    }
  }

  memoryKey(kept) {
    return kept === "mine" ? `same-pipe:${this.me.id}` : `same-pipe:${this.me.id}:${kept}`;
  }

  remember() {
    if (ROUND) {
      return; // What was told in a try-out is kept by its server.
    }
    try {
      Object.keys(KEPT).forEach((kept) => localStorage.setItem(this.memoryKey(kept), JSON.stringify(this[kept])));
    } catch {
      // Private windows may refuse storage. The answer still counts until the page closes.
    }
  }

  // ---- drawing -------------------------------------------------------------------------

  render() {
    const w = this.words;
    document.documentElement.lang = this.language;
    for (const node of document.querySelectorAll("[data-t]")) {
      if (typeof w[node.dataset.t] === "string") {
        node.textContent = w[node.dataset.t];
      }
    }
    $("language-en").setAttribute("aria-pressed", String(this.language === "en"));
    $("language-hi").setAttribute("aria-pressed", String(this.language === "hi"));
    this.renderDays(w);
    this.renderLive(w);
    this.renderSign(w);
    this.renderWorks(w);
    this.renderValve(w);
    this.renderWater(w);
    this.renderTap(w);
    this.renderActed(w);
    this.strip?.render();
    this.renderHomes(w);
    this.renderPipe(w);
    this.renderPapers(w);
    this.renderNear(w);
    this.renderJoin(w);
    this.renderInvite(w);
    this.renderQuestion(w);
    $("assistant-heading").textContent = w.askTitle(this.name(this.me.id));
    this.stage?.show(this.townView());
    this.openHouse(this.house, false);
  }

  renderDays(w) {
    if (!$("days").children.length) {
      $("days").replaceChildren(...TOWN.days.map(({ day }) => {
        const button = make("button");
        button.type = "button";
        button.id = `day-${day}`;
        button.addEventListener("click", () => {
          this.stopPlaying();
          this.setDay(day);
        });
        return make("li", "", button);
      }));
    }
    for (const { day, what, whatHi } of TOWN.days) {
      $(`day-${day}`).setAttribute("aria-pressed", String(day === this.day));
      $(`day-${day}`).replaceChildren(this.dayName(day), day === TOWN.today ? make("small", "", `, ${w.today}`) : "");
      if (day === this.day) {
        $("happened").textContent = (this.language === "hi" ? whatHi : what) ?? "";
      }
    }
    $("play").setAttribute("aria-pressed", String(Boolean(this.playing)));
    $("play").querySelector("use").setAttribute("href", this.playing ? "#i-pause" : "#i-play");
    $("play").querySelector("span").textContent = this.playing ? w.pause : w.play;
  }

  /** The bar at the top of a try-out: the time, and what happens next. */
  renderLive(w) {
    $("live").hidden = !ROUND;
    if (!ROUND) {
      return;
    }
    const { steps } = this.today();
    const has = (kind) => steps.some((s) => s.kind === kind);
    const asker = !steps.length && this.sites.slice(1).find((s) => this.published(s).reported);
    const question = this.questionHere();
    // Until somebody reports bad water, the glasses come first.
    document.documentElement.toggleAttribute("data-begin", !steps.length && !asker && this.day === TOWN.today);
    $("live-clock").textContent = this.clock;
    $("live-back").hidden = this.day === TOWN.today;
    $("live-say").textContent = this.day !== TOWN.today ? w.liveOlder(this.dayName(this.day))
      : asker ? [w.liveOther(this.name(asker.id), this.published(asker).reported), question ? "" : w.liveKnown(this.name(asker.id))].join(" ").trim()
      : !steps.length ? w.liveStart : has("started") || has("dry") ? w.liveDone : has("waits") ? w.liveOver : steps.some((s) => s.kind === "people" && s.open) ? w.liveWaits
      : this.talk.busy ? w.liveTalk : steps.some((s) => s.kind === "between" && s.open) ? w.liveBetween
      : has("tank") ? w.liveTank : has("gate") ? w.liveGate : has("few") || has("points") ? w.liveFew : w.liveAsked;
  }

  /** The question of another building, and the secretary's phone. */
  renderQuestion(w) {
    const question = this.questionHere();
    const asker = question && this.sites.find((s) => s.id === question.by);
    this.question.render({
      w, name: (id) => this.name(id), me: this.me.id, question: asker ? question : null, live: COUNTED && this.day === TOWN.today, clock: this.clock || $("clock").textContent, phone: this.phone,
      example: this.sites[1]?.id ?? this.me.id, address: ROUND ? pageHere(ROUND) : this.homesLink(),
      notice: asker && { title: w.askUs(this.name(asker.id)), body: w.phoneBody, clean: w.phoneButtons.clean, dirty: w.phoneButtons.dirty, thanks: w.phoneThanks, page: ROUND ? pageHere(ROUND) : location.href, tell: new URL(`${this.server?.base ?? "./"}api/tap`, location.href).href, said: { who: this.server?.who, key: this.server?.key } },
    });
  }

  /** The sign at the top: may we drink it, why, and what to do. */
  renderSign(w) {
    const { mine, why, place } = this.today();
    const ownTank = place.kind === "tank" && place.before === this.me.id;
    const own = this.ownTapIsDirty;
    const kind = own ? "strong" : mine.case === "closed" && mine.message === "none" ? "closed" : mine.message;
    $("verdict-box").dataset.level = kind;
    $("advice-mark").setAttribute("href", `#s-${{ strong: "strong", careful: "careful", look: "wait" }[kind] ?? "none"}`);
    $("verdict-day").textContent = `${this.dayName(this.day)}${this.day === TOWN.today ? `, ${w.today}` : ""}`;
    $("verdict").textContent = kind === "strong" && ownTank ? w.tank : w[kind];
    $("reason").textContent = why[this.language];
    $("advice").textContent = own ? OWN_TAP[this.language].advice : mine.message === "none" ? "" : homesMessage(mine.message, why, this.language, { nameOf: this.bothNames }).split("\n")[2];
    const claim = this.published(this.me).repairClaim;
    const state = { open: w.caseOpen, reopened: w.caseReopened, asking: w.caseAsking, closed: w.caseClosed }[mine.case];
    $("case-line").textContent = [claim && w.claimed(claim), state].filter(Boolean).join(" ");
    $("why").hidden = ["none", "alone"].includes(place.kind) || kind === "closed" || !this.canChat || this.sites.length < 2;
  }

  /** What the water department has done, and where our homes get drinking water until the tap is clean. */
  renderWorks(w) {
    const { news } = this.today();
    $("works").hidden = !news.length;
    if (!news.length) {
      return;
    }
    $("works-link").textContent = (this.language === "hi" && this.works.nameHi) || this.works.name;
    $("works-link").href = ROUND ? pageInRound(WORKS.page, ROUND) : `${WORKS.page}?day=${this.day}`;
    $("works-news").replaceChildren(...news.map((n) => {
      const [title, text] = this.newsWords(n);
      const mark = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      mark.setAttribute("aria-hidden", "true");
      mark.append(document.createElementNS("http://www.w3.org/2000/svg", "use"));
      mark.firstChild.setAttribute("href", `#i-${NEWS_MARKS[n.kind]}`);
      const more = n.kind === "drink" && n.from.length ? this.waterList(w, n) : n.kind === "look" ? this.streetTap(w) : null;
      return make("li", n.kind, mark, make("div", "", make("h4", "", title), make("p", "", text), more));
    }));
  }

  /** Who gives our homes drinking water, nearest first. */
  waterList(w, { from, tanker }) {
    const lines = from.map((g) => {
      const site = this.sites.find((s) => s.id === g.id);
      const link = make("a", "", this.name(g.id));
      if (site) {
        link.href = this.pageOf(site);
      }
      return make("li", "", link, make("span", "", w.away(g.metres, g.homes)));
    });
    return make("ul", "", ...lines, tanker ? make("li", "", w.tankerFor(tanker)) : null);
  }

  /** Two buttons for whoever looked at the street tap, or what was counted. */
  streetTap(w) {
    const button = (className, words, water) => {
      const node = make("button", className, words);
      node.type = "button";
      node.addEventListener("click", () => {
        this.lookedAtStreet(water);
        $("works-news").querySelector(".look button")?.focus({ preventScroll: true });
      });
      return node;
    };
    const seen = this.street[this.key];
    return seen ? make("div", "buttons", make("p", "note", w.lookCounted[seen]), button("plain", w.nearRemove, null)) : make("div", "buttons", button("button", w.lookDirty, "dirty"), button("button", w.lookClean, "clean"));
  }

  /** Our tank's valve: when to close it, that it is closed, or that it can be opened again. */
  renderValve(w) {
    const { valve } = this.today();
    const shut = this.isShut();
    const waits = ["wash", "dry", "wait"].includes(valve?.act);
    const show = waits || valve?.act === "close" || (valve?.act === "open" && shut);
    $("valve").hidden = !show;
    this.tick();
    if (!show) {
      return;
    }
    const closing = waits || valve.act === "close";
    $("valve").dataset.state = !closing ? "open" : shut ? "shut" : "close";
    $("valve-title").textContent = !closing ? w.valveOpen : shut ? w.valveShut : valve.act === "wash" ? w.valveWash(valve.until) : valve.act === "dry" ? w.valveDry : valve.act === "wait" ? w.valveWait : w.valveClose(this.coming() ?? valve.arrives);
    $("valve-why").textContent = valve.act === "dry" ? w.valveDryWhy : valve.act === "wait" ? w.valveWaitWhy : valve.act === "wash" ? (shut ? w.valveWaits(valve.until) : w.valveWashWhy(valve.about, valve.wash)) : !closing ? w.valveOpenWhy : shut ? w.valveShutWhy(valve.arrives) : valve.after ? w.valveWhy(this.name(valve.first), valve.after) : valve.heard ? w.valveFirst : w.valveStreet;
    $("valve-turn").textContent = !closing ? w.valveOpened : shut ? w.valveUndo : w.valveDone;
    $("valve-turn").classList.toggle("solid", !(closing && shut));
    const { text } = this.writeMessage("caretaker");
    $("caretaker-text").textContent = text;
    $("valve-tell").href = `https://wa.me/?text=${encodeURIComponent(text)}`;
  }

  /** Whether today's water has come, and the button for whoever sees it first. */
  renderWater(w) {
    const { state, usual, about, late, seen, next, way, before } = this.today().water;
    const { valve } = this.today();
    // While our pipe is closed, or on the day another way starts, the morning's water was the one from before.
    const earlier = before ? w.waterBefore(before) : "";
    const round = way && w.waterRound(this.name(way.by), late);
    const odd = Math.abs(late) > ODD_TIME && w.waterOdd(usual);
    const mine = this.came[this.key];
    const came = seen && w.waterCameTo(this.name(seen.id), seen.came);
    $("water").dataset.state = state;
    $("water-title").textContent = state === "stopped" ? w.waterStopped : w.water[state](about);
    $("water-why").textContent = state === "stopped" ? `${earlier} ${valve?.act === "dry" ? "" : w.waterWaits}`.trim() : {
      here: [odd || round || w.waterLate(late), valve?.act === "dry" ? w.waterStops : valve?.act === "close" && !this.isShut() ? w.waterDirty : ""].filter(Boolean).join(" "),
      coming: `${came} ${odd || round || (late ? w.waterAllLate(late) : "")}`.trim(), after: came, waiting: [earlier, round || w.waterFirst].filter(Boolean).join(" "),
    }[state];
    $("water-come").hidden = ["here", "stopped"].includes(state);
    $("water-mine").hidden = !mine;
    if (document.activeElement !== $("water-at")) {
      $("water-at").value = mine ?? "";
    }
    const tell = state === "here" && next.length > 0;
    $("water-next").hidden = $("water-tell").hidden = !tell;
    if (tell) {
      const list = next.map((b) => w.waterThere(this.name(b.id), b.about)).join(", ");
      $("water-next").textContent = w.waterNext(list);
      const washes = next.map((b) => newsFor(b.id, this.works, this.day).find((n) => n.wash)?.wash).find(Boolean);
      const dirty = next.some((b) => this.today().plan.list.some((s) => s.id === b.id));
      $("water-tell").href = `https://wa.me/?text=${encodeURIComponent([w.waterShare(this.name(this.me.id), about, list), washes ? w.waterShareWash(washes) : dirty && w.waterShareDirty].filter(Boolean).join("\n"))}`;
    }
    $("water-fine").hidden = !mine && !this.notes.came;
    $("water-fine").textContent = this.notes.came ? w[this.notes.came] : w.waterFine;
  }

  /** What happened by itself after our report, step by step. A page that has just opened waits until all have answered. */
  renderActed(w) {
    const { steps } = this.today();
    this.progress.render(this.opened ? steps : [], {
      w, name: (id) => this.name(id), me: this.me.id, talk: this.talk,
      page: ROUND && ((id) => (id === "works" ? pageInRound(WORKS.page, ROUND) : this.sites.find((s) => s.id === id)?.page)),
      act: {
        answer: ROUND && (() => this.letThemAnswer()), ask: this.canChat && COUNTED && (() => this.askAssistants()), look: (water) => this.lookedAtStreet(water), next: ROUND && `./?day=${ROUND_DAY + 1}`,
        read: () => this.goTo("warn", "send"), letter: () => this.goTo("letter-title", "copy-letter"),
      },
    });
  }

  /** Bring one part of the page into view, with the keyboard on the button that somebody needs there. */
  goTo(part, button) {
    $(part).scrollIntoView({ block: "center", behavior: this.calm ? "auto" : "smooth" });
    $(button).focus({ preventScroll: true });
  }

  /** Wait while something is still so, for the assistant. The page itself just shows it when it changes. */
  async whileStill(so) {
    for (const until = Date.now() + OTHERS_MS; so() && Date.now() < until;) {
      await new Promise((done) => { setTimeout(done, 300); });
    }
  }

  /** The visitor told the assistant how their tap is. After a bad one our website asks all the others by itself, so the
   *  assistant hears what came out of that. */
  async reportToAssistant(said) {
    const answer = await this.reportMyTap(said);
    if (!answer.ok || answer.counted.water !== "dirty") {
      return answer;
    }
    await this.whileStill(() => COUNTED && this.today().steps.some((s) => s.kind === "people" && s.list.some((q) => !q.at && !q.says && !q.opens)));
    return { ...answer, ...this.whatIsKnown() };
  }

  /** Whether somebody in another building was asked today and can still answer. In a try-out these are invented. */
  get othersWait() {
    return Boolean(ROUND) && this.today().steps.some((s) => s.kind === "people" && s.list.some((q) => q.at && !q.says && !q.opens));
  }

  /** The same press, for the assistant. */
  async othersAnswer() {
    await this.ready;
    if (!this.othersWait) {
      return { ok: false, reason: "Nobody in another building has been asked and still has to answer." };
    }
    await this.letThemAnswer();
    await this.whileStill(() => this.othersWait); // They answer one after the other.
    return { ok: true, ...this.whatIsKnown() };
  }

  /** What the other buildings brought to light so far, for the assistant. */
  whatIsKnown() {
    return {
      ...(this.today().steps.length > 0 && { whatHappenedByItself: this.stepWords() }), contaminationEnters: this.entry(this.today().place),
      ...(this.othersWait && { othersStillToAnswer: "yes" }), neighboursWhoMayKnowWhy: this.toAsk().map(({ id }) => this.name(id, "en")),
    };
  }

  /** In a try-out the other buildings' secretaries are invented, and can answer by themselves. */
  async letThemAnswer() {
    const refused = await this.server.ask("others");
    if (refused) {
      this.say("tap", refused.problem);
      return;
    }
    await this.askNeighbours(true);
  }

  renderTap(w) {
    const mine = this.mine[this.key];
    const sample = !mine ? null : mine.water === "clean" ? "clean" : mine.colour ?? (mine.smell ? "smell" : null);
    for (const button of document.querySelectorAll("[data-sample]")) {
      button.setAttribute("aria-pressed", String(button.dataset.sample === sample));
    }
    $("tap-note").textContent = mine ? [w.counted(mine), mine.ill ? DOCTOR[this.language] : ""].join(" ").trim() : this.notes.tap ? w[this.notes.tap] : this.locked ? w.needKey : w.pick;
    $("tap-note").classList.toggle("note", Boolean(mine || this.notes.tap));
    $("tap-undo").hidden = !mine;
    $("tap-ill").checked = mine?.ill === true;
    $("tap-ill").closest("label").hidden = !mine;
    $("words-note").textContent = this.notes.words ? w[this.notes.words] : "";
    const strip = this.strips[this.key];
    $("strip-note").textContent = strip ? w.stripCounted[strip] : w.stripWhy;
    $("strip-undo").hidden = !strip;
  }

  renderHomes(w) {
    const { dirty, clean } = this.today().facts[this.me.id];
    const { homes } = this.me;
    const said = { dirty, clean, quiet: Math.max(0, homes - dirty - clean) };
    $("homes-title").textContent = w.homesCount(homes);
    // One small window for each home, as on the model of the town.
    $("homes-wall").style.setProperty("--across", String(Math.ceil(homes / (homes > 24 ? 4 : homes > 8 ? 3 : 1))));
    $("homes-wall").style.setProperty("--coat", coatOf(this.me.id));
    $("homes-wall").replaceChildren(...shuffledPanes({ homes, dirty, clean }, this.day).map((state) => make("i", state)));
    $("homes-counts").replaceChildren(...Object.entries(said).map(([kind, n]) => make("li", kind, make("strong", "", String(n)), make("span", "", w.homesSay[kind]))));
    $("ask-homes").hidden = !said.quiet;
    $("ask-homes").href = `https://wa.me/?text=${encodeURIComponent(w.askText(this.name(this.me.id), this.homesLink()))}`;
  }

  renderPipe(w) {
    const { trace, place, alone, facts, town } = this.today();
    const roads = place.roads.filter((r) => r.chance >= 0.15 && r.from !== "main").slice(0, 2);
    // The water department has the pipe map, so what it found stands above what the answers alone show.
    const shut = place.kind === "pipe" && this.worksToday()?.closed.find((p) => p.to === place.before);
    let answer = w.nowhere;
    if (this.asking) {
      answer = w.asking;
    } else if (shut) {
      answer = w.entersPipe(this.name(shut.from), this.name(shut.to), percent(shut.sure));
    } else if (place.kind === "alone") {
      answer = w.onlyUs;
    } else if (place.kind !== "none") {
      answer = (place.kind === "tank" ? w.inTank : place.heard ? w.enters : w.entersBack)(this.name(place.before), percent(place.sure));
    }
    $("pipe-answer").textContent = answer;
    // What a neighbour told counts as evidence, so the page shows where each pipe stood before. The water department
    // publishes that. Without one the page's own numbers have to do.
    const maybe = this.worksToday()?.maybe ?? [];
    const told = this.toldToday().filter((id) => (maybe.length ? maybe.some((p) => [p.from, p.to].includes(id)) : alone.roads.some((r) => r.from === id)));
    const shown = maybe.length ? maybe.slice(0, 2).map(({ from, to, sure, now }) => ({ from, to, chance: now ?? sure, ...(told.length && { before: sure }) }))
      : (told.length ? alone.roads.filter((r) => r.chance >= 0.15 && r.from !== "main").slice(0, 2).map(({ from, chance }) => ({ from, before: chance, chance: chanceOfPipe(trace, from, place.before) })) : roads).map((r) => ({ ...r, to: place.before }));
    $("roads-box").hidden = this.asking || shown.length < 2;
    $("roads-title").textContent = told.length ? w.roadsAsked(told.map((id) => this.name(id)).join(w.and)) : shut ? w.roadsMap : w.roadsTwo;
    $("roads").replaceChildren(...shown.map((r) => {
      const pipe = make("i", "road-pipe", make("b"), r.before === undefined ? null : make("u"));
      pipe.style.setProperty("--share", String(r.chance));
      pipe.style.setProperty("--before", String(r.before ?? 0));
      return make("li", "", make("span", "", w.roadFrom(this.name(r.from), this.name(r.to))), pipe, make("strong", "reading", `${percent(r.chance)}%`), r.before === undefined ? null : make("small", "", w.before(percent(r.before))));
    }));
    $("roads-works").hidden = this.asking || !shut || !told.length || shown.length < 2 || maybe.length > 0;
    $("roads-works").textContent = shut ? w.roadsWorks(this.name(shut.from)) : "";
    // The story goes on at the water department, so the way there stands beside the pipe that was found.
    const waits = ROUND && !this.asking && this.today().steps.find((s) => s.kind === "waits");
    $("pipe-next").hidden = !waits;
    if (waits) {
      $("pipe-next-words").textContent = w.pipeNext(waits.homes);
      $("pipe-next-link").href = pageInRound(WORKS.page, ROUND);
    }
    const somewhere = ["pipe", "tank"].includes(place.kind);
    $("looks").hidden = !somewhere;
    if (!somewhere && this.view === "leak") {
      this.lookAt("whole");
    }
    $("look-whole").setAttribute("aria-pressed", String(this.view === "whole"));
    $("look-leak").setAttribute("aria-pressed", String(this.view === "leak"));
    $("bigger-words").textContent = this.big ? w.smaller : w.bigger;
    $("asked").textContent = [this.me.neighbours.length || this.sites.length > 1 ? w.askedAll(this.sites.length - 1) : w.noNeighbours, this.silent.length ? w.silent(this.silent.length) : "", w.askedAgain].filter(Boolean).join(" ");
    // In the order the water arrives.
    $("rows").replaceChildren(...[...town].sort((a, b) => a.arrives.localeCompare(b.arrives)).flatMap((s) => {
      const ours = s.id === this.me.id;
      const link = make("a", "", this.name(s.id));
      link.href = this.pageOf(s);
      const name = make("th", "", ours ? this.name(s.id) : link, ours ? make("em", "", w.ours) : null);
      name.scope = "row";
      const known = place.kind !== "none";
      const chance = make("span", "chance", known ? make("i") : null, !known ? w.noChance : trace.chance[s.id] < 0.01 ? w.rare : `${percent(trace.chance[s.id])}%`);
      chance.style.setProperty("--dirt", String(trace.chance[s.id]));
      const lines = rows([make("td", "", s.arrives), name, make("td", "", this.newestAnswer(w, s)), make("td", "", chance)],
        [facts[s.id].chlorine && w.chlorineSaid[facts[s.id].chlorine], ...typedNotes(s, this.day).map((n) => `${this.dayName(n.day)}: ${n.text}`), ...this.toldBy(w, s)].filter(Boolean), ours ? "mine" : "");
      lines.forEach((line) => {
        line.addEventListener("pointerenter", () => this.stage?.plates.hover(s.id));
        line.addEventListener("pointerleave", () => this.stage?.plates.hover(null));
      });
      return lines;
    }));
  }

  /** What a building's assistant told about its street, up to the day shown. */
  toldBy(w, site) {
    const told = site.days.findLast((d) => d.day <= this.day && d.told)?.told;
    return !told ? [] : told.list.length ? told.list.map((t) => w.toldLine(w.told(t.what, t.beside && this.name(t.beside), t.day))) : [w.toldLine(w.toldNothing)];
  }

  /** What a building's homes say today, or their last answer while it is still used. */
  newestAnswer(w, site) {
    const record = recordOf(site, this.day);
    return record?.ago && record.dirty + record.clean ? `${w.homesSaid(record.dirty, record.clean)}, ${w.ago[record.ago]}` : w.homesSaid(...["dirty", "clean"].map((kind) => this.today().facts[site.id][kind]));
  }

  renderPapers(w) {
    const homes = this.writeMessage("homes");
    $("homes-text").textContent = homes.text;
    $("homes-text").dataset.level = homes.level;
    $("whatsapp").href = `https://wa.me/?text=${encodeURIComponent(homes.text)}`;
    $("send").disabled = homes.level === "none";
    $("send-question").textContent = w.sendSure(this.me.homes);
    $("send-note").textContent = this.sent[this.key] ? w.sent(this.me.homes) : "";
    const letter = this.writeMessage("department");
    $("letter-text").textContent = letter.ok ? letter.text : w.noLetter;
    $("letter-text").classList.toggle("cut", letter.ok && !this.wholeLetter);
    $("letter-more").hidden = !letter.ok;
    $("letter-more").textContent = this.wholeLetter ? w.letterLess : w.letterMore;
    $("letter-more").setAttribute("aria-expanded", String(this.wholeLetter));
    $("copy-letter").disabled = !letter.ok;
    $("copy-note").textContent = this.notes.copy ? w[this.notes.copy] : "";
    const { town, history } = this.today();
    $("record").replaceChildren(...history.filter(({ day }) => day >= TOWN.days[0].day).flatMap(({ day, buildings }) => {
      const facts = onDay(town[0], day);
      const claim = this.published(this.me, day).repairClaim;
      const head = make("th", "", LIVE ? this.dayName(day) : String(day));
      head.scope = "row";
      return rows([head, make("td", "", w.homesSaid(facts.dirty, facts.clean)), make("td", "", w.cases[buildings[this.me.id].case])],
        [claim && w.claimed(claim), this.sent[this.keyOf(day)] && w.warned(this.me.homes)].filter(Boolean));
    }));
  }

  /** What happened near this building: its book, where the entries have a time, and this visitor's own notes, which can go. */
  renderNear(w) {
    const book = this.written.some((n) => n.at);
    $("near-why").textContent = book ? w.nearBook : w.nearWhy;
    const lines = this.me.days.filter((d) => d.day <= this.day).flatMap(({ day }) => [
      ...this.written.filter((note) => note.day === day).map(({ text, at, id, mine }) => make("li", "", make("span", "", `${this.dayName(day)}${at ? `, ${at}` : ""}: ${text}`), mine ? this.removing(w, "note", { remove: id }) : null)),
      ...this.liveNotes(w, day),
      ...(this.near[day] ?? []).map(({ text }, i) => {
        const remove = make("button", "plain", w.nearRemove);
        remove.type = "button";
        remove.addEventListener("click", () => {
          this.notes.near = null;
          this.removeNotice(day, i);
        });
        return make("li", "", make("span", "", `${this.dayName(day)}: ${text}`), remove);
      }),
    ]);
    $("near-list").replaceChildren(...(lines.length ? lines : [make("li", "", make("span", "", w.nearNone))]));
    $("near-words").placeholder = w.nearHint;
    $("near-note").textContent = this.notes.near ? w[this.notes.near] : "";
  }

  removing(w, what, said) {
    const button = make("button", "plain", w.nearRemove);
    button.type = "button";
    button.addEventListener("click", async () => {
      const refused = await this.tell(what, said);
      this.say("near", refused?.problem ?? null);
    });
    return button;
  }

  /** At a real building the street tap and a repair are told here too, because nobody else writes them down. */
  liveNotes(w, day) {
    if (!LIVE) {
      return [];
    }
    const { pipeTap, repairClaim } = this.published(this.me, day);
    const today = day === TOWN.today;
    return [
      pipeTap && make("li", "", make("span", "", `${this.dayName(day)}: ${w.streetTap[pipeTap]}`), today ? this.removing(w, "street", { water: null }) : null),
      repairClaim && today && make("li", "", make("span", "", w.claimed(repairClaim)), this.removing(w, "repaired", { said: false })),
    ].filter(Boolean);
  }

  /** The link that lets our homes answer. A real building's link has its key in it. */
  homesLink() {
    return `${ROUND ? pageHere(ROUND) : `${location.origin}${location.pathname}${LIVE && this.server.key ? `?key=${this.server.key}` : ""}`}${MODE === "new" ? location.hash : "#tap"}`;
  }

  /** Another building's page, on the day shown here. A page made from a link keeps its link whole. */
  pageOf(site) {
    const url = new URL(site.page);
    if (!COUNTED) {
      url.searchParams.set("day", this.day);
    }
    return url.href;
  }

  /** Whether this page has an assistant. A page made from a link has none. */
  get canChat() {
    return MODE !== "new";
  }

  // ---- a new building beside us -------------------------------------------------------------

  /** A neighbour sent a link that asks to join. Nothing is read or added before somebody here says yes. */
  hearJoin() {
    const here = new URL(location.href);
    const asked = here.searchParams.get("join");
    if (!asked || MODE === "new") {
      return;
    }
    here.searchParams.delete("join");
    history.replaceState(null, "", here);
    this.wanting = LIVE ? wantsToJoin(asked) : newBuilding(asked);
  }

  renderJoin(w) {
    $("join").hidden = !this.wanting && !this.notes.join;
    $("join-ask").hidden = !this.wanting;
    if (this.wanting) {
      const { site, address } = this.wanting;
      $("join-title").textContent = w.joinTitle(site ? this.language === "hi" && site.nameHi ? site.nameHi : site.name : new URL(address).host);
      $("join-why").textContent = site ? w.joinWhy(site.homes, site.arrives) : w.joinWhyLive(address.replace(/water\.json$/, ""));
    } else {
      $("join-title").textContent = this.notes.join ? w[this.notes.join] : "";
      $("join-why").textContent = "";
    }
  }

  /** How the next building gets onto the pipe: a form on the front page, and at a real building the address
   *  of a neighbour that has a page already. */
  renderInvite(w) {
    const own = new URL("./", location.href);
    own.search = own.hash = "";
    const form = `${FRONT}add/?beside=${encodeURIComponent(LIVE ? own.href : ME)}`;
    $("invite-link").href = form;
    if (!LIVE) {
      return;
    }
    $("invite-tell").href = `https://wa.me/?text=${encodeURIComponent(w.inviteText(this.name(this.me.id), own.href, form))}`;
    $("neighbour-note").textContent = this.notes.neighbour ? w[this.notes.neighbour] : "";
    const file = new URL("water.json", own).href;
    $("neighbour-list").replaceChildren(...this.me.neighbours.map((address) => {
      const site = this.sites.find((s) => s.address === address);
      const ask = make("a", "", w.askToAdd);
      ask.href = `${address.replace(/water\.json$/, "")}?join=${encodeURIComponent(own.href)}`;
      ask.target = "_blank";
      ask.rel = "noopener";
      const remove = this.removing(w, "neighbour", { address, remove: true });
      return make("li", "", make("span", "", site ? this.name(site.id) : new URL(address).host, site ? null : ` (${w.silentOne})`), site && !site.neighbours.includes(file) ? ask : null, remove);
    }));
  }

  async join(yes) {
    const { address, file } = this.wanting;
    if (yes) {
      const refused = LIVE ? await this.tell("neighbour", { address }) : null;
      if (refused) {
        this.wanting = null;
        this.say("join", refused.problem === "notSaved" ? "joinFailed" : refused.problem);
        return;
      }
      if (!LIVE) {
        this.joined[address] = file;
        this.remember();
      }
    }
    this.wanting = null;
    this.say("join", yes ? "joinDone" : null);
    if (yes) {
      this.seen = "";
      await this.askNeighbours(true);
    }
  }

  // ---- the town --------------------------------------------------------------------------

  /** Show the whole town, or the place where the contamination enters. */
  lookAt(view) {
    this.view = view;
    this.stage?.look(view);
    $("look-whole").setAttribute("aria-pressed", String(view === "whole"));
    $("look-leak").setAttribute("aria-pressed", String(view === "leak"));
  }

  /** While assistants are asked, the camera steps back far enough to see the calls go out. */
  showAsking(start = true) {
    this.calls = Math.max(0, this.calls + (start ? 1 : -1));
    clearTimeout(this.settling);
    if (start) {
      if (this.stage?.looking !== "asking") {
        this.stage?.look("asking");
      }
    } else if (!this.calls) {
      this.settling = setTimeout(() => this.lookAt(this.view), 2500);
    }
  }

  /** The town over the whole window, with the days still at hand, or back in its card. */
  makeBig(big) {
    this.big = big;
    document.documentElement.classList.toggle("big-town", big);
    document.querySelectorAll("[data-behind]").forEach((node) => { node.inert = big; });
    $("bigger").setAttribute("aria-pressed", String(big));
    $("bigger").querySelector("use").setAttribute("href", big ? "#i-close" : "#i-bigger");
    $("bigger-words").textContent = this.words[big ? "smaller" : "bigger"];
    if (!big) {
      this.stage?.look(this.view, 0);
    }
  }

  /** A small card with what one building's own website said. */
  openHouse(id, focus = true) {
    this.house = id || null;
    const site = this.sites.find((s) => s.id === id);
    $("house-card").hidden = !site;
    if (!site) {
      return;
    }
    const w = this.words;
    const { facts } = this.today();
    $("house-name").textContent = this.name(id);
    const seen = this.today().town.find((s) => s.id === id);
    const { came, question, looked } = this.published(seen);
    const asked = question && (looked ? w.questionDone(question.at, looked) : w.questionSent(question.at));
    $("house-said").textContent = `${w.arrivesAt(seen.arrives)}. ${came ? `${w.cameToday(came)} ` : ""}${w.thHomes}: ${w.homesSaid(facts[id].dirty, facts[id].clean)}.${asked ? ` ${asked}.` : ""}`;
    $("house-notes").replaceChildren(...[...typedNotes(seen, this.day).map((n) => `${this.dayName(n.day)}: ${n.text}`), ...this.toldBy(w, seen)].map((text) => make("blockquote", "", text)));
    $("house-link").href = this.pageOf(site);
    $("house-link").hidden = id === this.me.id;
    if (focus) {
      $("house-close").focus({ preventScroll: true });
    }
  }

  /** The assistants' own events: when one building's assistant asks another's, show it. */
  heard(event) {
    const { kind, phase, network, status, id, tool, toolKind } = event;
    if (kind === "run" && phase === "start") {
      this.asked.clear();
      if (this.talk.state !== "live") {
        this.openTalk(); // "Let our assistant ask theirs" shows its talk in the list instead.
      }
    } else if (kind === "tool" && phase === "start" && toolKind === "remote network") {
      this.asked.add(String(tool).replace(/_water$/, ""));
    }
    this.talk.hear(event, { me: this.me.id, siteAt: (host) => this.sites.find((s) => new URL(s.address).host === host)?.id, settled: () => this.toldToday().length > 0 });
    if (kind !== "remote_call" || !["start", "end"].includes(phase)) {
      return;
    }
    const to = String(network).replace(/_water$/, "");
    if (!this.sites.some((s) => s.id === to)) {
      return;
    }
    const w = this.words;
    this.showAsking(phase === "start");
    if (phase === "start") {
      this.stage?.ask(to);
      this.ledger.asking(id, w.asks(this.name(this.me.id), this.name(to)));
      return;
    }
    const failed = status === "error";
    this.ledger.ended(id, !failed, failed ? w.failedToAsk(this.name(to)) : w.answered(this.name(to)));
  }

  playDays() {
    if (this.playing) {
      this.stopPlaying();
      return;
    }
    const next = () => {
      const day = this.day >= TOWN.lastDay || !this.playing ? 1 : this.day + 1;
      this.playing = setTimeout(() => (this.day >= TOWN.lastDay ? this.stopPlaying() : next()), DAY_SECONDS * 1000);
      this.setDay(day);
    };
    next();
  }

  stopPlaying() {
    clearTimeout(this.playing);
    this.playing = null;
    this.render();
  }

  // ---- the page's own buttons ------------------------------------------------------------

  listen() {
    $("language-en").addEventListener("click", () => this.setLanguage("en"));
    $("language-hi").addEventListener("click", () => this.setLanguage("hi"));
    $("play").addEventListener("click", () => this.playDays());
    this.listenToTown();
    this.ledger = new Ledger($("ledger"));
    document.querySelectorAll('[href="#assistant"]').forEach((link) => link.addEventListener("click", () => this.openTalk())); // Before the browser goes there.
    document.querySelectorAll("[data-ask]").forEach((chip) => chip.addEventListener("click", () => sendInChat(chip.textContent)));
    $("why").addEventListener("click", () => sendInChat(this.words.ask2));

    for (const button of document.querySelectorAll("[data-sample]")) {
      button.addEventListener("click", () => {
        const { sample } = button.dataset;
        this.reportMyTap({ clean: { water: "clean" }, smell: { water: "dirty", smell: true } }[sample] ?? { water: "dirty", colour: sample });
      });
    }
    $("tap-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const words = $("words").value.trim();
      const question = /[?？]/.test(words);
      const said = words && !question ? await this.reportMyTap({ words }) : null;
      if (said?.ok) {
        event.target.reset();
        return;
      }
      // More than how the tap looks: our assistant reads it, counts the tap and answers.
      if (words && this.canChat && (question || !said.problem)) {
        this.notes.words = null;
        this.changed();
        this.openTalk();
        $("assistant").scrollIntoView({ block: "start", behavior: this.calm ? "auto" : "smooth" });
        if (await sendInChat(words)) {
          event.target.reset();
          return;
        }
      }
      this.say("words", said ? said.problem ?? "unread" : "needOne");
      $("words").focus();
    });
    $("tap-undo").addEventListener("click", async () => {
      await this.forgetMyTap();
      document.querySelector("[data-sample]").focus({ preventScroll: true });
    });

    $("tap-ill").addEventListener("change", async (event) => {
      const answer = { ...this.mine[this.key], ill: event.target.checked };
      if (!(await this.tell("tap", answer))) {
        this.mine[this.key] = answer;
        this.remember();
      }
      this.changed();
    });
    this.strip = new StripTest(this);
    $("strip-undo").addEventListener("click", async () => {
      await this.forgetStrip();
      $("strip-open").focus({ preventScroll: true });
    });
    $("valve-turn").addEventListener("click", () => this.turnValve(this.today().valve.act !== "open" && !this.isShut()));
    $("water-come").addEventListener("click", async () => {
      await this.waterHasCome();
      $("water-title").focus({ preventScroll: true });
    });
    $("water-at").addEventListener("change", (event) => event.target.value && this.waterHasCome(event.target.value));
    $("water-undo").addEventListener("click", async () => {
      await this.waterHasNotCome();
      $("water-come").focus({ preventScroll: true });
    });
    this.question = new Question({
      messengers: LIVE ? [] : ["whatsapp", "telegram"],
      again: () => this.render(),
      answer: async (said) => {
        const answer = await this.reportMyTap({ ...said, gate: true });
        return answer.ok ? null : answer;
      },
      tell: (subscription) => this.tell("phone", { subscription, language: this.language }),
    });
    $("live-again").addEventListener("click", () => {
      startRound(Date.now());
      location.reload();
    });
    $("live-back").addEventListener("click", () => this.setDay(TOWN.today));

    $("send").addEventListener("click", () => this.askToSend(true));
    $("send-no").addEventListener("click", () => this.askToSend(false, $("send")));
    $("send-yes").addEventListener("click", () => {
      this.sendToHomes();
      this.askToSend(false, $("send"));
    });
    $("copy-letter").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText($("letter-text").textContent);
        this.say("copy", "copied");
      } catch {
        this.say("copy", "notCopied");
      }
    });
    $("letter-more").addEventListener("click", () => {
      this.wholeLetter = !this.wholeLetter;
      this.render();
    });
    $("print").addEventListener("click", () => window.print());
    if (MODE === "new") {
      // Everything about this building is in the address, so a link inside the page must not replace it.
      addEventListener("click", (event) => {
        const to = event.target.closest?.('a[href^="#"]')?.getAttribute("href").slice(1);
        if (to) {
          event.preventDefault();
          $(to)?.scrollIntoView({ behavior: this.calm ? "auto" : "smooth" });
        }
      });
      addEventListener("hashchange", () => location.reload());
    }
    if (!LIVE) {
      document.querySelectorAll("[data-live]").forEach((node) => node.remove());
    }
    $("neighbour-form")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const refused = await this.tell("neighbour", { address: $("neighbour-address").value });
      if (!refused) {
        event.target.reset();
        await this.askNeighbours(true);
      }
      this.say("neighbour", !refused ? "joinDone" : refused.problem === "notSaved" ? "joinFailed" : refused.problem);
    });
    $("join-yes").addEventListener("click", () => this.join(true));
    $("join-no").addEventListener("click", () => this.join(false));
    $("near-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const kind = $("near-kind").value;
      const told = { "street-dirty": ["street", { water: "dirty" }], "street-clean": ["street", { water: "clean" }], repaired: ["repaired", { said: true }] }[kind];
      const added = told ? (await this.tell(...told)) ?? { ok: true } : await this.addNotice($("near-words").value, kind);
      if (added.ok) {
        event.target.reset();
      }
      this.say("near", added.ok ? "nearAdded" : added.problem);
    });
    this.listenForSpeech();
  }

  /** Put one of the page's sentences under a form. */
  say(where, key) {
    this.notes[where] = key;
    this.render();
  }

  /** A message to every home cannot be taken back, so the button asks once more. */
  askToSend(asking, focus = $("send-yes")) {
    $("send-buttons").hidden = asking;
    $("send-sure").hidden = !asking;
    if (asking || focus !== $("send-yes")) {
      focus.focus({ preventScroll: true });
    }
  }

  listenToTown() {
    $("look-whole").addEventListener("click", () => this.lookAt("whole"));
    $("look-leak").addEventListener("click", () => this.lookAt("leak"));
    $("bigger").addEventListener("click", () => this.makeBig(!this.big));
    $("follow").addEventListener("click", () => {
      $("follow").disabled = true;
      this.stage.follow(() => setTimeout(() => {
        $("follow").disabled = false;
        this.stage.look(this.view);
      }, 1800));
    });
    $("house-close").addEventListener("click", () => {
      this.openHouse(null);
      $("bigger").focus({ preventScroll: true });
    });
    addEventListener("keydown", (event) => {
      if (event.key === "Escape" && this.house) {
        this.openHouse(null);
      } else if (event.key === "Escape" && this.big) {
        this.makeBig(false);
      }
    });
  }

  listenForSpeech() {
    if ("speechSynthesis" in window) {
      $("speak").addEventListener("click", () => {
        speechSynthesis.cancel();
        const speech = new SpeechSynthesisUtterance($("homes-text").textContent);
        speech.lang = this.language === "hi" ? "hi-IN" : "en-IN";
        speechSynthesis.speak(speech);
      });
    } else {
      $("speak").hidden = true;
    }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      return;
    }
    $("mic").hidden = false;
    $("mic").addEventListener("click", () => {
      const ear = new Recognition();
      ear.lang = this.language === "hi" ? "hi-IN" : "en-IN";
      this.say("words", "listening");
      ear.onresult = (event) => {
        $("words").value = event.results[0][0].transcript;
        this.say("words", null);
        $("words").focus();
      };
      ear.onerror = () => this.say("words", "micFailed");
      ear.onend = () => this.notes.words === "listening" && this.say("words", null);
      ear.start();
    });
  }
}

if (typeof window !== "undefined") {
  App.page = new App();
  App.page.listen();
  App.page.ready = App.page.start().catch((error) => {
    console.error("This building's water file could not be read", error);
    $("verdict").textContent = "This page could not read its own water file. Please reload.";
  });
  window.pressedEarly?.click(); // Before this script was there (index.html). It waits until the page is ready.
  stayAtPart();
}
