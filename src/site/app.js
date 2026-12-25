// One building's page. The page's buttons and the assistant call the same methods, so both
// follow the same rules. Works without the assistant and without an AI key.
import { readAnswer } from "../core/answers.js";
import { departmentLetter, homesMessage, reasonFor } from "../core/messages.js";
import { askAround, checkedSite, readPublicFile } from "../core/neighbours.js";
import { circle, follow, noticesUpTo, onDay, whereItEnters } from "../core/story.js";
import { ownFacts } from "./facts.js";
import { drawMap } from "./map.js";
import { shuffledPanes } from "./panes.js";
import { modelView } from "./town/view.js";
import { WORDS } from "./words.js";
import { TOWN } from "./town.js";

const $ = (id) => document.getElementById(id);
const percent = (x) => Math.min(99, Math.round(x * 100));
const HERE = new URL("./water.json", import.meta.url).href;
/** Seconds each day stays on screen while the replay plays by itself. */
const DAY_SECONDS = 7.5;

/** A new element with classes and text. Text is set as text: names come from other sites. */
function make(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  node.append(...children.filter((c) => c !== null && c !== undefined));
  return node;
}

export class App {
  /** The page object the assistant's actions use. */
  static page = null;

  constructor() {
    this.language = "en";
    this.day = TOWN.today;
    this.sites = [];
    this.silent = [];
    this.asking = true;
    this.showCircle = false;
    this.mine = {};
    this.sent = {};
    this.version = 0;
    this.calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  // ---- what the page knows ----------------------------------------------------------

  get me() {
    return this.sites[0];
  }

  name(id, language = this.language) {
    const site = this.sites.find((s) => s.id === id);
    return (language === "hi" && site?.nameHi) || site?.name || (id === "main" ? "the main" : id);
  }

  /** Every site as published, with this visitor's own answer added to this building. */
  town() {
    return this.sites.map((site, i) => (i > 0 ? site : {
      ...site,
      days: site.days.map((d) => {
        const answer = this.mine[d.day];
        return answer ? { ...d, dirty: d.dirty + (answer.water === "dirty" ? 1 : 0), clean: d.clean + (answer.water === "clean" ? 1 : 0) } : d;
      }),
    }));
  }

  /** Everything the page shows today, worked out once per change. */
  today() {
    if (this.worked?.version !== this.version) {
      const town = this.town();
      const { trace, buildings } = follow(town, this.day);
      const facts = Object.fromEntries(town.map((s) => [s.id, onDay(s, this.day)]));
      const place = whereItEnters(trace);
      const mine = buildings[this.me.id];
      const why = reasonFor({
        me: this.me.id, place, facts: facts[this.me.id], level: mine.message, caseState: mine.case,
        nameOf: (id) => ({ en: this.name(id, "en"), hi: this.name(id, "hi") }),
      });
      this.worked = { version: this.version, town, trace, buildings, facts, place, mine, why };
    }
    return this.worked;
  }

  published(site, day = this.day) {
    return site.days.find((d) => d.day === day) || {};
  }

  notices(site, day = this.day) {
    return noticesUpTo(site, day);
  }

  changed() {
    this.version += 1;
    this.render();
  }

  // ---- what visitors and the assistant can do ----------------------------------------

  /** This building's own facts and today's advice. Counts only. */
  async waterStatus(day) {
    await this.ready;
    if (day !== undefined && day !== this.day) {
      return ownFacts(this.me, day);
    }
    const { mine, why, facts, place } = this.today();
    return {
      ...ownFacts(this.town()[0], this.day),
      advice: mine.message, reason: why.en, reasonHindi: why.hi, case: mine.case,
      dirtGetsIn: place.kind === "none" ? "not known: fewer than three homes say dirty" : `${place.kind} before ${this.name(place.before, "en")}`,
      homesDirtyHere: facts[this.me.id].dirty,
      neighbours: this.sites.slice(1).filter((s) => this.me.neighbours.includes(s.address)).map((s) => ({ name: s.name, page: s.page })),
      pageLanguage: this.language,
    };
  }

  /** Read every neighbour again and work out where the dirt gets in. */
  async tracePipe() {
    await this.ready;
    this.sites.slice(1).forEach((s, i) => setTimeout(() => this.stage?.ask(s.id), i * 110));
    await this.askNeighbours();
    const { trace, buildings, place, facts, town } = this.today();
    const usual = circle(town, this.day);
    // The buildings that could settle it, and whose assistants this site may ask.
    const direct = this.sites.slice(1).filter((s) => this.me.neighbours.includes(s.address)).map((s) => s.id);
    const toAsk = place.roads.length > 1 ? place.roads.slice(0, 2).map((r) => r.from).filter((id) => direct.includes(id)).map((id) => this.name(id, "en")) : [];
    return {
      day: this.day,
      asked: this.sites.length - 1,
      didNotAnswer: this.silent.map((a) => new URL(a).host + new URL(a).pathname),
      dirtGetsIn: place.kind === "none" ? null : {
        where: place.kind === "tank" ? `inside ${this.name(place.before, "en")}'s own tank` : `in the pipe just before ${this.name(place.before, "en")}`,
        surePercent: percent(place.sure),
        possiblePipes: place.roads.map((r) => ({ from: this.name(r.from, "en"), chancePercent: percent(r.chance) })),
      },
      nextStep: toAsk.length ? `Not finished. The numbers leave ${place.roads.length} possible pipes. Before you answer, call the assistant of ${toAsk.join(" and of ")} yourself with this request: "Day ${this.day}: is your tap water clean, and did anything happen near you, like digging or a drain problem?"` : "",
      buildings: town.map((s) => ({
        name: s.name, page: s.page, waterArrives: s.arrives, homesDirty: facts[s.id].dirty, homesClean: facts[s.id].clean,
        chanceDirtyPercent: percent(trace.chance[s.id]), advice: buildings[s.id].message, case: buildings[s.id].case,
      })),
      usual250mCircle: { wouldWarnWithCleanWater: usual.inside.filter((id) => buildings[id].message === "none").map((id) => this.name(id, "en")), wouldMiss: this.missedBy(usual).map((id) => this.name(id, "en")) },
      note: "Worked out by this page's code from what each building's site published. It does not test water.",
    };
  }

  /** Count this visitor's own tap once a day. Saying it again replaces the earlier answer. */
  reportMyTap({ water, colour, smell, ill, words }) {
    let answer = { water, colour: colour || null, smell: smell === true, ill: ill === true };
    if (!water && words) {
      answer = readAnswer(words);
    } else if (!water && (colour || smell)) {
      answer.water = "dirty";
    }
    if (answer.water !== "dirty" && answer.water !== "clean") {
      return { ok: false, field: "water", reason: WORDS[this.language].unread };
    }
    if (answer.water === "clean" && (answer.colour || answer.smell)) {
      answer.water = "dirty";
    }
    this.mine[this.day] = answer;
    this.remember();
    this.changed();
    const { mine, why, facts } = this.today();
    return { ok: true, counted: answer, homesDirtyHere: facts[this.me.id].dirty, homesCleanHere: facts[this.me.id].clean, advice: mine.message, reason: why.en, reasonHindi: why.hi };
  }

  /** The message for this building's homes, or the letter for the department. */
  writeMessage(kind, language = this.language) {
    const { mine, why, place, facts, buildings, town } = this.today();
    if (kind === "homes") {
      return { ok: true, level: mine.message, text: homesMessage(mine.message, why, language) };
    }
    if (place.kind === "none") {
      return { ok: false, reason: WORDS[this.language].noLetter };
    }
    const rows = town.filter((s) => buildings[s.id].message === "strong" || facts[s.id].dirty >= 2)
      .sort((a, b) => a.arrives.localeCompare(b.arrives))
      .map((s) => ({ name: s.name, arrives: s.arrives, dirty: facts[s.id].dirty, clean: facts[s.id].clean }));
    const near = place.kind === "tank" ? [place.before] : [...place.roads.slice(0, 2).map((r) => r.from), place.before];
    const notes = town.filter((s) => near.includes(s.id))
      .flatMap((s) => this.notices(s).map((n) => ({ name: s.name, day: n.day, text: n.text })));
    return {
      ok: true,
      text: departmentLetter({
        place, rows, day: this.day, town: TOWN.name, notes, names: (id) => this.name(id, "en"),
        roads: place.roads.filter((r) => r.from !== "main").slice(0, 2).map((r) => ({ name: this.name(r.from, "en"), chance: r.chance })),
      }),
    };
  }

  /** The read-only check before a message goes to every home. */
  checkSend({ expectedAdvice } = {}) {
    if (!this.me) {
      return { ok: false, reason: WORDS[this.language].asking };
    }
    const { mine } = this.today();
    if (mine.message === "none") {
      return { ok: false, reason: WORDS[this.language].nothingToSend };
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
    this.sent[this.day] = check.level;
    this.render();
    this.stage?.ping();
    return { ok: true, homes: check.homes, level: check.level, text: check.text, note: "Replay: the homes are invented, so nothing left this browser." };
  }

  setDay(day) {
    if (!TOWN.days.some((d) => d.day === day)) {
      return { ok: false, field: "day", reason: `Choose a day from 1 to ${TOWN.lastDay}.` };
    }
    this.day = day;
    this.changed();
    const { mine, why } = this.today();
    return { ok: true, day, happened: TOWN.days.find((d) => d.day === day).what, advice: mine.message, reason: why.en, case: mine.case };
  }

  setLanguage(language) {
    this.language = language;
    this.render();
  }

  // ---- starting up ---------------------------------------------------------------------

  async start() {
    const day = Number(new URLSearchParams(location.search).get("day"));
    if (TOWN.days.some((d) => d.day === day)) {
      this.day = day;
    }
    const me = checkedSite(await readPublicFile(HERE), HERE);
    this.sites = [me];
    try {
      this.mine = JSON.parse(localStorage.getItem(this.memoryKey())) || {};
    } catch {
      this.mine = {};
    }
    this.changed();
    await this.askNeighbours();
    this.raiseTown();
  }

  /** Load the 3D town. Without it the page keeps the plain map, which says the same. */
  async raiseTown() {
    try {
      await Promise.all(["700 48px \"Anek Latin\"", "700 48px \"Anek Devanagari\""].map((font) => document.fonts.load(font, "Aपा")));
      const { Stage } = await import("./town/stage.js");
      const stage = new Stage($("stage"), { still: this.calm, onPick: (id) => this.openHouse(id), onClock: (time) => { $("clock").textContent = time; } });
      stage.show(this.townView());
      this.stage = stage;
      document.documentElement.classList.add("has-town");
      $("follow").hidden = this.calm;
      this.watchSections();
    } catch (error) {
      console.warn("The 3D town could not start, so the page shows the plain map", error);
      this.plainMap = true;
      $("map-holder").hidden = false;
      this.render();
    }
  }

  townView() {
    const w = WORDS[this.language];
    return modelView({ ...this.today(), day: this.day, me: this.me.id, name: TOWN.name, words: w, nameOf: (id) => this.name(id), usual: this.showCircle ? circle(this.town(), this.day) : null });
  }

  async askNeighbours() {
    this.asking = true;
    const known = this.sites;
    const { sites, silent } = await askAround(this.me, {
      read: readPublicFile,
      onAnswer: (site) => {
        // The first time, buildings light up on the map as they answer.
        if (!this.sites.some((s) => s.id === site.id)) {
          this.sites = [...this.sites, site];
          this.changed();
        }
      },
    });
    this.asking = false;
    this.sites = sites.length >= known.length || silent.length ? sites : known;
    this.silent = silent;
    this.changed();
  }

  memoryKey() {
    return `same-pipe:${this.me.id}`;
  }

  remember() {
    try {
      localStorage.setItem(this.memoryKey(), JSON.stringify(this.mine));
    } catch {
      // Private windows may refuse storage. The answer still counts until the page closes.
    }
  }

  missedBy(usual) {
    const { buildings } = this.today();
    return Object.keys(buildings).filter((id) => buildings[id].message === "strong" && !usual.inside.includes(id));
  }

  // ---- drawing -------------------------------------------------------------------------

  render() {
    const w = WORDS[this.language];
    document.documentElement.lang = this.language;
    for (const node of document.querySelectorAll("[data-t]")) {
      if (typeof w[node.dataset.t] === "string") {
        node.textContent = w[node.dataset.t];
      }
    }
    $("language-en").setAttribute("aria-pressed", String(this.language === "en"));
    $("language-hi").setAttribute("aria-pressed", String(this.language === "hi"));
    this.renderDays(w);
    this.renderVerdict(w);
    this.renderPipe(w);
    this.renderPapers(w);
    this.stage?.show(this.townView());
    this.openHouse(this.house, false);
  }

  renderDays(w) {
    if (!$("days").children.length) {
      $("days").replaceChildren(...TOWN.days.map(({ day }) => {
        const button = make("button", "", make("i"), make("strong"), make("span"));
        button.type = "button";
        button.id = `day-${day}`;
        button.addEventListener("click", () => {
          this.stopPlaying();
          this.setDay(day);
        });
        return make("li", "", button);
      }));
    }
    TOWN.days.forEach(({ day, what, whatHi }) => {
      const button = $(`day-${day}`);
      button.setAttribute("aria-pressed", String(day === this.day));
      button.classList.toggle("past", day < this.day);
      button.querySelector("strong").textContent = `${w.day} ${day}${day === TOWN.today ? `, ${w.today}` : ""}`;
      button.querySelector("span").textContent = this.language === "hi" ? whatHi : what;
    });
    $("days").style.setProperty("--done", String((this.day - 1) / (TOWN.days.length - 1)));
    $("play").setAttribute("aria-pressed", String(Boolean(this.playing)));
    $("play").querySelector("use").setAttribute("href", this.playing ? "#i-pause" : "#i-play");
    $("play").querySelector("span").textContent = this.playing ? w.pause : w.play;
  }

  renderVerdict(w) {
    const { mine, why, facts, place } = this.today();
    const here = facts[this.me.id];
    const ownTank = place.kind === "tank" && place.before === this.me.id;
    const kind = mine.case === "closed" && mine.message === "none" ? "closed" : mine.message;
    $("verdict-box").dataset.level = kind;
    document.documentElement.dataset.level = kind;
    $("verdict-day").textContent = `${w.day} ${this.day}${this.day === TOWN.today ? `, ${w.today}` : ""}`;
    $("verdict").textContent = kind === "strong" && ownTank ? w.tank : w[kind];
    $("reason").textContent = why[this.language];
    $("advice").textContent = mine.message === "none" ? "" : homesMessage(mine.message, why, this.language).split("\n")[2];
    const claim = this.published(this.me).repairClaim;
    const state = { open: w.caseOpen, reopened: w.caseReopened, asking: w.caseAsking, closed: w.caseClosed }[mine.case];
    $("case-line").textContent = [claim && w.claimed(claim), state].filter(Boolean).join(" ");
    const homes = this.me.homes;
    const quiet = Math.max(0, homes - here.dirty - here.clean);
    $("windows").replaceChildren(...shuffledPanes({ homes, dirty: here.dirty, clean: here.clean }, this.day).map((state) => make("i", state)));
    $("windows-caption").textContent = w.windows(here.dirty, here.clean, quiet);
  }

  renderPipe(w) {
    const { trace, buildings, place, facts, town } = this.today();
    const roads = place.roads.filter((r) => r.chance >= 0.15 && r.from !== "main").slice(0, 2);
    let answer = w.nowhere;
    if (this.asking) {
      answer = w.asking;
    } else if (place.kind === "tank") {
      answer = w.inTank(this.name(place.before), percent(place.sure));
    } else if (place.kind === "pipe") {
      answer = w.enters(this.name(place.before), percent(place.sure));
      if (roads.length > 1) {
        answer += ` ${w.roads(roads.map((r) => w.road(this.name(r.from), percent(r.chance))).join(w.or))}`;
      }
    }
    $("pipe-answer").textContent = answer;
    $("roads").replaceChildren(...(this.asking || roads.length < 2 ? [] : roads.map((r) => {
      const pipe = make("i", "road-pipe", make("b"));
      pipe.style.setProperty("--share", String(r.chance));
      return make("li", "", make("span", "", w.roadFrom(this.name(r.from), this.name(place.before))), make("strong", "", `${percent(r.chance)}%`), pipe);
    })));
    const usual = circle(town, this.day);
    $("asked").textContent = [w.askedAll(this.sites.length - 1), this.silent.length ? w.silent(this.silent.length) : ""].filter(Boolean).join(" ");
    const list = (ids) => ids.map((id) => this.name(id)).join(", ");
    $("circle-says").textContent = this.showCircle && usual.centre
      ? w.circleSays(list(usual.inside.filter((id) => buildings[id].message === "none")) || w.nobody, list(this.missedBy(usual))) : "";
    $("circle-words").textContent = this.showCircle ? w.circleOff : w.circleOn;
    $("circle-button").setAttribute("aria-pressed", String(this.showCircle));
    $("circle-button").disabled = !usual.centre;
    if (this.plainMap) {
      drawMap($("map"), {
        me: this.me.id, words: w, place, feeders: trace.feeders, circle: this.showCircle ? usual : null,
        buildings: town.map((s) => ({
          id: s.id, x: s.x, y: s.y, arrives: s.arrives, name: this.name(s.id), page: `${s.page}?day=${this.day}`,
          dirty: facts[s.id].dirty, clean: facts[s.id].clean, message: buildings[s.id].message,
        })),
      });
    }
    // In the order the water arrives, like stops along the pipe.
    $("rows").replaceChildren(...[...town].sort((a, b) => a.arrives.localeCompare(b.arrives)).map((s) => {
      const mine = s.id === this.me.id;
      const link = make("a", "", this.name(s.id));
      link.href = `${s.page}?day=${this.day}`;
      const { dirty, clean } = facts[s.id];
      const chance = trace.chance[s.id];
      const row = make("li", mine ? "mine" : "", make("time", "", s.arrives), make("i", "stop"),
        make("div", "", make("p", "who", link, mine ? make("em", "", w.ours) : null),
          make("p", "what", w.homesSaid(dirty, clean), place.kind === "none" ? null : make("span", "", w.chanceDirty(percent(chance)))),
          ...this.notices(s).map((n) => make("blockquote", "", `${w.day} ${n.day}: ${n.text}`))));
      row.style.setProperty("--dirt", String(place.kind === "none" ? 0 : chance));
      return row;
    }));
  }

  renderPapers(w) {
    const homes = this.writeMessage("homes");
    $("homes-text").textContent = homes.text;
    $("whatsapp").href = `https://wa.me/?text=${encodeURIComponent(homes.text)}`;
    $("send").disabled = homes.level === "none";
    $("send-note").textContent = this.sent[this.day] ? w.sent(this.me.homes) : "";
    $("notice").dataset.level = homes.level;
    const letter = this.writeMessage("department");
    $("letter-text").textContent = letter.ok ? letter.text : w.noLetter;
    $("copy-letter").disabled = !letter.ok;
  }

  // ---- the town --------------------------------------------------------------------------

  /** Point the camera at what the section on screen talks about. */
  watchSections() {
    const onScreen = new Map();
    const pick = () => {
      const best = [...onScreen].filter(([, seen]) => seen).map(([node]) => node).at(-1);
      const look = this.showCircle && best?.dataset.look !== "home" ? "above" : best?.dataset.look;
      if (look && look !== this.stage.looking) {
        this.stage.look(look);
      }
    };
    this.lookAgain = pick;
    const eye = new IntersectionObserver((entries) => {
      entries.forEach((e) => onScreen.set(e.target, e.isIntersecting));
      pick();
    }, { rootMargin: "-48% 0px -48% 0px" });
    document.querySelectorAll("[data-look]").forEach((section) => eye.observe(section));
    // On a phone, later sections slide over the town; nothing needs drawing under them.
    addEventListener("scroll", () => {
      this.stage.covered = innerWidth < 1000 && $("tap").getBoundingClientRect().top < 0;
    }, { passive: true });
  }

  /** A small card with what one building's own website said. */
  openHouse(id, focus = true) {
    this.house = id || null;
    const site = this.sites.find((s) => s.id === id);
    $("house-card").hidden = !site;
    if (!site) {
      return;
    }
    const w = WORDS[this.language];
    const { facts } = this.today();
    $("house-name").textContent = this.name(id);
    $("house-said").textContent = `${w.arrivesAt(site.arrives)}. ${w.homesSaid(facts[id].dirty, facts[id].clean)}.`;
    $("house-notes").replaceChildren(...this.notices(site).map((n) => make("blockquote", "", `${w.day} ${n.day}: ${n.text}`)));
    $("house-link").href = `${site.page}?day=${this.day}`;
    $("house-link").hidden = id === this.me.id;
    if (focus) {
      $("house-close").focus({ preventScroll: true });
    }
  }

  /** The assistants' own events: when one building's assistant asks another's, show it. */
  heard({ kind, phase, network, status, id }) {
    if (kind !== "remote_call" || !["start", "end"].includes(phase)) {
      return;
    }
    const to = String(network).replace(/_water$/, "");
    if (!this.sites.some((s) => s.id === to)) {
      return;
    }
    const w = WORDS[this.language];
    if (phase === "start") {
      this.stage?.ask(to);
      const line = make("li", "asking", w.asks(this.name(this.me.id), this.name(to)));
      line.dataset.call = id;
      $("ledger").append(line);
      while ($("ledger").children.length > 4) {
        $("ledger").firstChild.remove();
      }
      return;
    }
    const line = [...$("ledger").children].find((node) => node.dataset.call === id);
    if (line) {
      line.className = status === "error" ? "failed" : "answered";
      line.textContent = status === "error" ? w.failedToAsk(this.name(to)) : w.answered(this.name(to));
      setTimeout(() => line.remove(), 9000);
    }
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
    $("circle-button").addEventListener("click", () => {
      this.showCircle = !this.showCircle;
      this.render();
      this.lookAgain?.();
    });
    $("play").addEventListener("click", () => this.playDays());
    $("follow").addEventListener("click", () => {
      $("follow").disabled = true;
      document.documentElement.classList.add("flying");
      this.stage.follow(() => setTimeout(() => {
        $("follow").disabled = false;
        document.documentElement.classList.remove("flying");
        this.stage.look(this.stage.looking);
      }, 1800));
    });
    $("house-close").addEventListener("click", () => {
      this.openHouse(null);
      $("follow").focus({ preventScroll: true });
    });
    addEventListener("keydown", (event) => {
      if (event.key === "Escape" && this.house) {
        this.openHouse(null);
      }
    });
    document.querySelectorAll("[data-ask]").forEach((chip) => chip.addEventListener("click", () => {
      const box = document.querySelector("#ns-input");
      if (box) {
        box.value = chip.textContent;
        box.dispatchEvent(new Event("input", { bubbles: true }));
        box.focus();
      }
    }));
    $("tap-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const w = WORDS[this.language];
      const glass = new FormData(event.target).get("glass");
      const words = $("words").value.trim();
      if (!glass && !words) {
        $("tap-note").textContent = w.needOne;
        return;
      }
      const picked = { clean: { water: "clean" }, smell: { water: "dirty", smell: true } }[glass] || (glass && { water: "dirty", colour: glass });
      const result = this.reportMyTap(picked || { words });
      $("tap-note").textContent = result.ok ? w.told : result.reason;
      if (result.ok) {
        event.target.reset();
      }
    });
    $("send").addEventListener("click", () => this.sendToHomes());
    $("copy-letter").addEventListener("click", async () => {
      const w = WORDS[this.language];
      try {
        await navigator.clipboard.writeText($("letter-text").textContent);
        $("copy-note").textContent = w.copied;
      } catch {
        $("copy-note").textContent = w.notCopied;
      }
    });
    this.listenForSpeech();
  }

  listenForSpeech() {
    if ("speechSynthesis" in window) {
      $("speak").addEventListener("click", () => {
        speechSynthesis.cancel();
        const speech = new SpeechSynthesisUtterance($("homes-text").textContent.replace(/⚠️/g, ""));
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
      const w = WORDS[this.language];
      const ear = new Recognition();
      ear.lang = this.language === "hi" ? "hi-IN" : "en-IN";
      $("tap-note").textContent = w.listening;
      ear.onresult = (event) => {
        $("words").value = event.results[0][0].transcript;
        $("tap-note").textContent = "";
        $("words").focus();
      };
      ear.onerror = () => {
        $("tap-note").textContent = w.micFailed;
      };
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
}
