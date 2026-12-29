// The list "What happened by itself" on a building's page: the steps from core/steps.js in words, one after the other,
// and a link or a button where somebody still has to do something.
import { SURE } from "../core/isolate.js";
import { tellingWords } from "../core/logbook.js";
import { $, make } from "./parts.js";
import { modelName, plainLines } from "./record.js";

/** Between two new lines, so that people can read along. */
const BEAT_MS = 650;
const percent = (x) => Math.min(99, Math.round(x * 100));

const button = (textContent, act, className = "button") => {
  const node = make("button", { type: "button", className, textContent });
  node.addEventListener("click", act);
  return node;
};
const link = (textContent, href) => make("a", { href, textContent, target: "_blank", rel: "noopener", className: "button" });

/** One step from stepsOf() in words. `w` are the page's words, `name` gives a building's name, `me` is ours. */
export function stepText(step, w, name, me) {
  return w.steps[step.kind]({
    ...step, ...(step.sure !== undefined && { sure: percent(step.sure) }), ...(step.from && { from: name(step.from) }), ...(step.to && { to: name(step.to) }), ...(step.by && { by: name(step.by) }),
    ...(step.kind === "records" && { clear: step.clean.length, names: step.dirty.map(name).join(", ") }), ...(step.kind === "people" && { n: step.list.length }), ...(step.kind === "tank" && { at: name(step.at), ours: step.at === me }),
    ...(step.kind === "between" && { n: step.list.length }), ...(step.kind === "agents" && { names: step.list.map((t) => name(t.id)).join(w.and), many: step.list.length > 1, before: percent(step.before), now: percent(step.now) }),
  });
}

const personText = (q, w, name) => (q.says ? w.personSaid(name(q.id), q.says) : q.opens ? w.personClosed(name(q.id), q.opens) : w.personWaits(name(q.id)));
/** What one building's assistant told, in words: [text]. */
const toldWords = ({ list }, w, name) => (list.length ? list.map((t) => w.told(t.what, t.beside && name(t.beside), t.day)) : [w.toldNothing]);

/** The same for the assistant, in finished sentences, with what each asked secretary said and how sure each pipe is. */
export function stepSentence(step, w, name, me) {
  const more = step.kind === "people" ? step.list.map((q) => personText(q, w, name)).join(", ")
    : step.kind === "between" ? step.list.map((p) => `${name(p.from)} to ${name(p.to)}, ${percent(p.sure)}%`).join(", ")
    : step.kind === "agents" ? step.list.map((t) => `${name(t.id)}: ${t.list.length ? t.list.map((x) => tellingWords(x, name)).join(", ") : w.toldNothing}`).join("; ") : "";
  return `${stepText(step, w, name, me)}${more && `: ${more}`}.`;
}

export class Progress {
  /** `calm` shows every line at once. `again` draws the page once more. */
  constructor({ calm, again }) {
    Object.assign(this, { calm, again, shown: 0, waits: 0, drawn: [] });
  }

  /** Lines that are there when the page opens do not have to come one by one. */
  showAll(steps) {
    this.shown = steps.length;
  }

  /**
   * `steps` are from stepsOf(), `w` the page's words, `name` gives a building's name, `me` is ours. `page(id)` is
   * another website's address, and `act` has {answer, ask, look, read, letter, next}: let the other secretaries answer,
   * let our assistant ask the others', say how the tap at our gate looks, read the warning or the letter, and the address
   * of the next morning. A missing one is left out. `talk` is what the assistants say to each other (talk.js).
   */
  render(steps, { w, name, me, page, act, talk }) {
    $("acted").hidden = !steps.length;
    if (!steps.length) {
      this.shown = 0;
      return;
    }
    if (this.shown < steps.length && !this.waits) {
      this.waits = setTimeout(() => {
        this.waits = 0;
        this.shown += 1;
        this.again();
      }, this.calm || this.shown === 0 ? 0 : BEAT_MS);
    }
    // While the assistants talk, their words stand under the question that they settle. Afterwards they stand under what came of it.
    const lines = steps.slice(0, this.shown).map((step) => this.line(step, { w, name, me, page, act, talk, asking: steps.some((s) => s.kind === "between" && s.open) }));
    this.heard = talk.lines.length;
    const list = $("acted-steps");
    const drawn = lines.map((line) => line.outerHTML);
    lines.forEach((line, i) => {
      const old = list.children[i];
      if (!old) {
        list.append(line);
      } else if (this.drawn[i] !== drawn[i]) {
        // A line that already stands there is left alone, so only what is new moves in.
        line.classList.add("changed");
        old.replaceWith(line);
      }
    });
    this.drawn = drawn;
    [...list.children].slice(lines.length).forEach((line) => line.remove());
    const over = this.shown >= steps.length && steps.some((s) => ["started", "dry"].includes(s.kind));
    $("acted-next").hidden = !over || !act.next;
    $("acted-next-link").href = act.next ?? "";
  }

  /** One bar for each pipe: how likely it is, up to where a valve closes by itself. `then` says how likely it is after
   *  the assistants have told what they know. */
  odds(list, { name, then = false }) {
    const odds = make("ul", { className: then ? "odds then" : "odds" }, ...list.map(({ from, to, sure, now }) => {
      const line = make("li", { className: then && now >= SURE ? "sure" : "" }, make("span", { textContent: `${name(from)} \u2192 ${name(to)}` }), make("i", {}, ...(then ? [make("u")] : []), make("b")), make("strong", { textContent: then ? `${percent(sure)}% \u2192 ${percent(now)}%` : `${percent(sure)}%` }));
      line.style.setProperty("--share", String(then ? now : sure));
      line.style.setProperty("--before", String(sure));
      return line;
    }));
    odds.style.setProperty("--sure", String(SURE));
    return odds;
  }

  /** The pipes that are still possible, how likely each is, and the way to find out: our assistant asks the others'. */
  between({ list, ask, open }, { w, name, me, act, talk }) {
    const odds = this.odds(list, { name });
    const [first] = ask;
    if (!open || !first || !act.ask) {
      return [odds, make("p", { className: "fine", textContent: w.betweenRule(percent(SURE)) })];
    }
    const both = list.length > 1 && list.slice(0, 2).every((p) => [p.from, p.to].includes(first.id));
    return [
      odds, make("p", { className: "fine", textContent: w.betweenRule(percent(SURE)) }),
      make("p", { textContent: first.id === me ? w.betweenOwn : w.betweenWho(name(first.id), both, first.opens) }),
      ...(talk.busy ? this.said(talk, { w, name, me }) : [
        ...(talk.state === "failed" ? [make("p", { className: "fine", textContent: [talk.reason, w.talkFailed].filter(Boolean).join(" ") })] : []),
        button(first.id === me ? w.betweenLook : talk.state === "failed" ? w.betweenAgain : w.betweenAsk, act.ask, "button solid"),
        make("p", { className: "fine", textContent: w.betweenFine(ask.filter((a) => a.id !== me).map((a) => name(a.id)).join(w.and)) }),
      ]),
    ];
  }

  /** What the assistants say to each other, like messages on a phone. */
  said({ busy, lines, run, reason, model }, { w, name, me }) {
    const by = run?.by ?? me;
    const bubble = (who, text, className) => make("li", { className }, make("small", { textContent: w.talkOf(name(who)) }), ...plainLines(text).map(({ parts }) => make("p", {}, ...parts.map((p) => p.text))));
    const talk = make("ol", { className: "talk" }, ...lines.map(({ kind, site, text }, i) => {
      const line = kind === "look" ? make("li", { className: "look", textContent: w.talkLooks(name(site), site === me) }) : bubble(kind === "ask" ? by : site, text, kind === "ask" ? "ours" : "theirs");
      line.classList.toggle("new", busy && i >= (this.heard ?? 0));
      return line;
    }));
    if (busy) {
      talk.append(make("li", { className: "typing", textContent: lines.length ? w.talkWorks : w.talkStarts }));
    }
    const date = run && new Date(`${run.recorded}T12:00:00Z`).toLocaleDateString(w.dates, { day: "numeric", month: "long", timeZone: "UTC" });
    const note = run ? [reason, w.talkRecorded(date, modelName(run.model))].filter(Boolean).join(" ") : model && !busy ? w.talkLive(modelName(model)) : "";
    return [talk, ...(note ? [make("p", { className: "fine", textContent: note })] : [])];
  }

  /** What the assistants told, and what that does to the pipes that were possible. */
  agents({ list, pipes }, { w, name, me, talk, asking }) {
    return [
      ...(talk.lines.length && !(talk.busy && asking) ? this.said(talk, { w, name, me }) : []),
      make("p", { className: "leaves" }, make("small", { textContent: w.leaves(list.length > 1) }), ...list.map((t) => make("span", { textContent: `${name(t.id)}: ${toldWords(t, w, name).join(", ")}` }))),
      this.odds(pipes, { name, then: true }),
    ];
  }

  line(step, { w, name, me, page, act, talk, asking }) {
    const waiting = step.open === true || step.open > 0;
    const more = {
      people: () => [
        make("ul", { className: "who" }, ...step.list.map((q) => make("li", { className: q.says ?? "waiting" },
          make("span", { textContent: personText(q, w, name) }), q.says ? make("time", { textContent: q.looked }) : q.at && page && !q.opens ? link(w.stepOpen, page(q.id)) : ""))),
        ...(waiting && act.answer && step.list.some((q) => q.at && !q.says && !q.opens) ? [button(w.stepLetThem, act.answer)] : []),
      ],
      between: () => this.between(step, { w, name, me, act, talk }),
      agents: () => this.agents(step, { w, name, me, talk, asking }),
      waits: () => (page ? [link(w.stepDesk, page("works"))] : []),
      gate: () => [button(w.lookClean, () => act.look("clean")), button(w.lookDirty, () => act.look("dirty"))],
      letter: () => [button(w.actLetter, act.letter)],
      ready: () => [button(w.actRead, act.read, "button solid")],
    }[step.kind]?.() ?? [];
    const line = make("li", { className: waiting ? "open" : "" }, make("span", { className: "step", textContent: stepText(step, w, name, me) }), step.at && ["counted", "asked", "closed", "started"].includes(step.kind) ? make("time", { textContent: step.at }) : "", ...(more.length ? [make("div", { className: "more" }, ...more)] : []));
    line.dataset.step = step.kind;
    return line;
  }
}
