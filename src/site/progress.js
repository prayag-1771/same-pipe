// The list "What happened by itself" on a building's page: the steps from core/steps.js in words, one after the other,
// and a link or a button where somebody still has to do something.
import { $, make } from "./parts.js";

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
  });
}

/** The same for the assistant, in finished sentences, with what each asked secretary said. */
export const stepSentence = (step, w, name, me) => `${stepText(step, w, name, me)}${step.kind === "people" ? `: ${step.list.map((q) => (q.says ? w.personSaid(name(q.id), q.says) : w.personWaits(name(q.id)))).join(", ")}` : ""}.`;

export class Progress {
  /** `calm` shows every line at once. `again` draws the page once more. */
  constructor({ calm, again }) {
    Object.assign(this, { calm, again, shown: 0, waits: 0 });
  }

  /** Lines that are there when the page opens do not have to come one by one. */
  showAll(steps) {
    this.shown = steps.length;
  }

  /**
   * `steps` are from stepsOf(), `w` the page's words, `name` gives a building's name, `me` is ours. `page(id)` is
   * another website's address, and `act` has {answer, look, read, letter, next}: let the other secretaries answer, say
   * how the tap at our gate looks, read the warning or the letter, and the address of the next morning. A missing one is
   * left out.
   */
  render(steps, { w, name, me, page, act }) {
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
    const lines = steps.slice(0, this.shown).map((step) => this.line(step, { w, name, me, page, act }));
    const list = $("acted-steps");
    lines.forEach((line, i) => {
      const old = list.children[i];
      if (!old) {
        list.append(line);
      } else if (old.outerHTML !== line.outerHTML) {
        // A line that already stands there is left alone, so only what is new moves in.
        line.classList.add("changed");
        old.replaceWith(line);
      }
    });
    [...list.children].slice(lines.length).forEach((line) => line.remove());
    const over = this.shown >= steps.length && steps.some((s) => ["started", "dry"].includes(s.kind));
    $("acted-next").hidden = !over || !act.next;
    $("acted-next-link").href = act.next ?? "";
  }

  line(step, { w, name, me, page, act }) {
    const waiting = step.open === true || step.open > 0;
    const more = {
      people: () => [
        make("ul", {}, ...step.list.map((q) => make("li", { className: q.says ?? "waiting" },
          make("span", { textContent: q.says ? w.personSaid(name(q.id), q.says) : w.personWaits(name(q.id)) }), q.says ? make("time", { textContent: q.looked }) : q.at && page ? link(w.stepOpen, page(q.id)) : ""))),
        ...(waiting && act.answer && step.list.some((q) => q.at && !q.says) ? [button(w.stepLetThem, act.answer)] : []),
      ],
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
