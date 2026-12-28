// How a building's page talks to its own server, which counts all the homes' answers together: at a real
// building, and in a try-out of the invented town. On the recorded days there is no server, and a visitor's
// answers stay in their browser.
const WAIT_MS = 15000;
/** What went wrong, as one of the page's own sentences. */
const PROBLEMS = { 403: "needKey", 409: "already", 410: "over", 429: "busy" };

export class House {
  /** `base` is where the server's files are, seen from the page. */
  constructor(id, base = "./") {
    this.base = base;
    this.place = `same-pipe:${id}:house`;
    const kept = this.kept();
    /** A random number, so that this browser's second answer replaces its first. It says nothing about a person. */
    this.who = kept.who ?? [...crypto.getRandomValues(new Uint8Array(16))].map((n) => n.toString(16).padStart(2, "0")).join("");
    // The link a building shares with its homes has a key in it. Keep it, and take it out of the address.
    const here = new URL(location.href);
    this.key = here.searchParams.get("key") ?? kept.key ?? "";
    if (here.searchParams.has("key")) {
      here.searchParams.delete("key");
      history.replaceState(null, "", here);
    }
    try {
      localStorage.setItem(this.place, JSON.stringify({ who: this.who, key: this.key }));
    } catch {
      // Private windows may refuse storage. The page still works until it closes.
    }
  }

  kept() {
    try {
      return JSON.parse(localStorage.getItem(this.place)) ?? {};
    } catch {
      return {};
    }
  }

  async read(file) {
    const response = await fetch(`${this.base}${file}`, { cache: "no-store", headers: { "x-who": this.who }, signal: AbortSignal.timeout(WAIT_MS) });
    if (!response.ok) {
      throw Object.assign(new Error(`${file} answered ${response.status}`), { status: response.status, answer: await response.json().catch(() => ({})) });
    }
    return response.json();
  }

  /** Everything this building knows about itself. */
  home() {
    return this.read("home.json");
  }

  /** The neighbours' public files, which our own server reads: {answers: {address: file}, silent}. */
  town() {
    return this.read("town.json");
  }

  /** Ask our server to do something that is not an answer of this visitor. Gives nothing, or {problem} when it did not work. */
  async ask(what, said = {}) {
    const response = await fetch(`${this.base}api/${what}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(said), signal: AbortSignal.timeout(WAIT_MS) }).catch(() => null);
    return response?.ok ? null : { problem: PROBLEMS[response?.status] ?? "notSaved" };
  }

  /** Tell the building something. Gives {home}, or {problem, reason} when it was not counted. */
  async tell(what, said) {
    try {
      const response = await fetch(`${this.base}api/${what}`, {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...said, who: this.who, key: this.key }), signal: AbortSignal.timeout(WAIT_MS),
      });
      const answer = await response.json();
      return response.ok ? { home: answer } : { problem: PROBLEMS[response.status] ?? "notSaved", reason: answer.reason };
    } catch {
      return { problem: "notSaved", reason: "The building's server did not answer." };
    }
  }
}
