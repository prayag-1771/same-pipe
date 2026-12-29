// The talk between the assistants on a building's page: whom ours asks, that the other one looks into its book, and what
// it answers. It is read off the kit's own events while it happens. When no language model answers, a recorded talk of
// the same assistants plays instead, and says so. What the other building told then counts in the same way.
import { talkIn } from "./record.js";

const RUN = new URL("./run.json", import.meta.url).href;
/** How much faster than real time a recorded talk plays. */
const FASTER = 2.5;
/** After this long without an end, the recorded talk plays. */
const PATIENCE_MS = 60_000;

const siteOf = (network) => String(network ?? "").replace(/_water$/, "");

export class Talk {
  /** `again` draws the page once more. `count(handed)` counts what a building's own code handed over. `calm` shows
   *  everything at once. */
  constructor({ again, count, calm }) {
    Object.assign(this, { again, count, calm });
    this.clear();
  }

  clear() {
    this.stop();
    /** "none", "live" while the assistants talk, "recorded" while an earlier talk plays, "done", or "failed". */
    this.state = "none";
    /** [{kind: "ask" | "look" | "say", site, text?}] in the order it happened. */
    this.lines = [];
    /** The recorded run that was played, and why. */
    this.run = null;
    this.reason = "";
    this.model = "";
  }

  stop() {
    clearTimeout(this.waiting);
    this.timers?.forEach(clearTimeout);
    this.timers = [];
  }

  get busy() {
    return ["live", "recorded"].includes(this.state);
  }

  /** `ids` are the buildings whose assistants may be asked. */
  begin(ids) {
    this.clear();
    this.ids = ids;
    this.state = "live";
    this.waiting = setTimeout(() => this.replay(""), PATIENCE_MS);
    this.again();
  }

  /** One of the kit's events. `me` is our building, `siteAt(host)` gives the building behind a website's address, and
   *  `settled()` says whether anybody has told something. */
  hear({ kind, phase, status, error, tool, toolKind, args, origin, network, agent, text, respModel }, { me, siteAt, settled }) {
    if (this.state !== "live") {
      return;
    }
    if (kind === "tool" && phase === "start" && toolKind === "remote network") {
      this.add({ kind: "ask", site: siteOf(tool), text: args?.request ?? "" });
    } else if (kind === "tool" && phase === "start" && tool === "website_look_in_our_book") {
      this.add({ kind: "look", site: siteAt(origin) ?? me });
    } else if (kind === "agent_result" && siteOf(network) !== me && agent === `${siteOf(network)}_desk`) {
      this.add({ kind: "say", site: siteOf(network), text });
    } else if (kind === "model_call" && phase === "end" && respModel) {
      this.model = respModel;
    } else if (kind === "run" && phase === "end") {
      if (settled()) {
        this.stop();
        this.state = "done";
        this.again();
      } else {
        this.replay(status === "error" ? error : "");
      }
    }
  }

  add(line) {
    this.lines.push(line);
    this.again();
  }

  /** No model has answered: play the recorded talk of the same assistants, if it is about a building we may ask. */
  async replay(reason) {
    this.stop();
    this.lines = [];
    this.reason = reason;
    this.run ??= await fetch(RUN).then((answer) => (answer.ok ? answer.json() : null)).catch(() => null);
    const told = Object.entries(this.run?.handed ?? {}).filter(([id]) => this.ids.includes(id));
    if (!told.length) {
      this.state = "failed";
      this.again();
      return;
    }
    this.state = "recorded";
    const lines = talkIn(this.run);
    const at = (line) => (this.calm ? 0 : ((line.at - lines[0].at) * 1000) / FASTER);
    this.timers = [
      ...lines.map((line) => setTimeout(() => this.add(line), at(line))),
      setTimeout(async () => {
        await this.count(told);
        this.state = "done";
        this.again();
      }, at(lines.at(-1)) + 900),
    ];
    this.again();
  }

  /** The recorded talk as it stands on the recorded days, all at once. */
  async show() {
    this.clear();
    this.run = await fetch(RUN).then((answer) => (answer.ok ? answer.json() : null)).catch(() => null);
    this.lines = this.run ? talkIn(this.run) : [];
    this.state = "done";
    this.again();
  }
}
