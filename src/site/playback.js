// Plays a recorded run on the page: the same calls on the map and the same evidence as in a live
// chat, for visitors without an AI key. Every request and answer in it came from real agents.
import { nearKey } from "../core/notes.js";
import { linesOf, plainLines } from "./record.js";

const $ = (id) => document.getElementById(id);
const RUN = new URL("./run.json", import.meta.url).href;
/** How much faster than real time it plays. words.js says the same number. */
const FASTER = 3;

function make(tag, ...children) {
  const node = document.createElement(tag);
  node.append(...children.filter(Boolean));
  return node;
}

/** What the agents wrote is English, whatever language the page is in. */
function english(tag, ...children) {
  const node = make(tag, ...children);
  node.lang = "en";
  return node;
}

export class Playback {
  /** `elsewhere` is the address where the recording can be played, when this page shows another morning. */
  constructor(page, elsewhere = null) {
    this.page = page;
    this.timers = [];
    this.shown = 0;
    $("run-play").addEventListener("click", () => (elsewhere ? location.assign(elsewhere) : this.timers.length ? this.stop() : this.play()));
  }

  async play() {
    this.run ??= await fetch(RUN).then((answer) => answer.json());
    this.lines = linesOf(this.run);
    this.shown = 0;
    this.out = 0;
    this.page.startRun(Object.values(this.run.handed)[0].day);
    this.timers = this.lines.map((line, i) => setTimeout(() => {
      this.shown = i + 1;
      this.follow(line);
      if (this.shown === this.lines.length) {
        this.timers = [];
      }
      this.render();
    }, (line.at * 1000) / FASTER));
    this.render();
  }

  /** The recorded calls and hand-overs go through the page's own methods, like live ones. */
  follow({ key, building }) {
    if (key === "runRequested") {
      this.out += 1;
      this.page.showAsking();
      this.page.stage?.ask(building);
    } else if (key === "runHanded") {
      this.page.hear({ [nearKey(building)]: this.run.handed[building].notes });
    } else if (key === "runReplied") {
      this.out -= 1; // Two neighbours can be asked at the same time.
      this.page.showAsking(this.out > 0);
    }
  }

  stop() {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.shown = 0;
    this.page.calls = 1;
    this.page.showAsking(false);
    this.render();
  }

  render() {
    const w = this.page.words;
    const running = this.timers.length > 0;
    $("run-play").textContent = running ? w.runStop : this.shown ? w.runAgain : w.runPlay;
    $("run-box").hidden = !running && !this.shown;
    if (!this.run || $("run-box").hidden) {
      return;
    }
    const date = new Date(`${this.run.recorded}T12:00:00Z`).toLocaleDateString(this.page.language === "hi" ? "hi-IN" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
    $("run-note").textContent = w.runNote(date, this.run.model, this.run.computer);
    const answered = this.shown === this.lines.length;
    const said = this.lines.slice(0, answered ? -1 : this.shown);
    $("run-lines").replaceChildren(...said.map(({ at, key, building, text }) => make("li", make("time", `${at.toFixed(1)} s`),
      make("p", `${w[key]({ building: this.page.name(building), ...this.page.numbers() })} `, text ? english("q", text) : null))));
    $("run-box").classList.toggle("done", answered);
    $("run-lines").scrollTop = $("run-lines").scrollHeight;
    $("run-answer").hidden = !answered;
    if (answered) {
      const lines = plainLines(this.run.answer).map(({ list, parts }) => english(list ? "li" : "p", ...parts.map((p) => (p.bold ? make("strong", p.text) : p.text))));
      $("run-answer").replaceChildren(make("h3", w.runDone), ...lines);
    }
  }
}
