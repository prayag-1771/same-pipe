// Another building asks how our water is: the pop-up on the website with the four glasses, the same question on the
// secretary's phone beside it, and a line at the top of the page for whoever closes the pop-up first.
import { $, make } from "./parts.js";
import { canNotify, drawAddress, phoneDigits, phonePicture, pressAddress, sendLinks, showHere, turnOff, turnOn } from "./phone.js";

const KEPT = "same-pipe:messengers";
/** The secretary's number. It stays in this browser: no server and no other website gets it. */
const KEPT_NUMBER = "same-pipe:secretary";
const MESSENGERS = ["whatsapp", "telegram"];
/** How `on` says that this device gets the question. */
const ON = ["phoneIsOn", "phoneOpenOnly"];
const GLASS = { clean: { water: "clean" }, smell: { water: "dirty", smell: true } };
/** What a press on a glass says about the water. */
export const glassOf = (sample) => GLASS[sample] ?? { water: "dirty", colour: sample };

export class Question {
  /** `answer(said)` counts a press at our gate, and gives nothing when it worked. `tell(subscription)` hands a device's address to our server.
   *  `messengers` are the ones that are drawn beside the notification: at a real building none, because nothing comes there by itself. */
  constructor({ answer, tell, again, messengers }) {
    Object.assign(this, { answer, tell, again });
    /** "ask" while the pop-up waits, "later" after it was closed, "thanks" after the press. */
    this.phase = null;
    this.on = null;
    this.also = messengers;
    this.drawnToo = messengers.length > 0;
    this.number = "";
    try {
      this.also = messengers.filter((m) => (JSON.parse(localStorage.getItem(KEPT)) ?? messengers).includes(m));
      this.number = localStorage.getItem(KEPT_NUMBER) ?? "";
    } catch {
      // Private windows may refuse storage.
    }
    this.listen();
  }

  listen() {
    for (const button of document.querySelectorAll("[data-gate]")) {
      button.addEventListener("click", () => this.press(glassOf(button.dataset.gate)));
    }
    $("ask-later").addEventListener("click", () => $("ask").close());
    $("ask-done").addEventListener("click", () => $("ask").close());
    $("ask").addEventListener("close", () => {
      this.phase = this.phase === "ask" ? "later" : null;
      this.again();
    });
    $("asked-answer").addEventListener("click", () => this.open());
    for (const box of document.querySelectorAll("[data-also]")) {
      box.addEventListener("change", () => {
        this.also = [...document.querySelectorAll("[data-also]:checked")].map((b) => b.dataset.also);
        try {
          localStorage.setItem(KEPT, JSON.stringify(this.also));
        } catch {
          // Private windows may refuse storage. The choice still holds until the page closes.
        }
        this.again();
      });
    }
    $("phone-number").value = this.number;
    $("phone-number").addEventListener("change", (event) => {
      this.number = event.target.value.trim();
      try {
        localStorage.setItem(KEPT_NUMBER, this.number);
      } catch {
        // The number still holds until the page closes.
      }
      this.again();
    });
    $("phone-on").addEventListener("click", async () => {
      const off = ON.includes(this.on);
      this.on = off ? null : "phoneTurning";
      $("phone-on").disabled = true;
      this.again();
      this.on = off ? await this.silence() : await turnOn({ key: this.key, tell: this.tell }).catch(() => "phoneFailed");
      $("phone-on").disabled = false;
      this.again();
    });
  }

  async silence() {
    await turnOff();
    await this.tell(null);
    return null;
  }

  open() {
    this.phase = "ask";
    this.again();
    if (!$("ask").open) {
      $("ask").showModal();
      $("ask-title").focus({ preventScroll: true });
    }
  }

  async press(said) {
    if (this.phase !== "ask" || this.busy) {
      return;
    }
    this.busy = true;
    const refused = await this.answer(said);
    this.busy = false;
    this.problem = refused?.problem ?? null;
    this.phase = refused ? "ask" : "thanks";
    this.again();
    if (!refused) {
      $("ask-done").focus({ preventScroll: true });
    }
  }

  /**
   * `question` is {by, at, says?, looked?} for today, or null. `live` says that it can still be answered here.
   * `phone` is {key, on} from our server, `example` the building that stands in the picture while nobody asks, and
   * `notice` what a device without a push service shows.
   */
  render({ w, language, name, me, question, live, clock, phone, example, address, notice }) {
    const waits = live && question && !question.says;
    this.key = phone?.key;
    if (phone?.on && this.on !== "phoneTurning") {
      this.on = "phoneIsOn"; // Also when the push service answered late.
    }
    if (waits && this.phase === null && this.asked !== `${question.by} ${question.at}`) {
      this.asked = `${question.by} ${question.at}`;
      if (this.on === "phoneOpenOnly") {
        showHere(notice);
      }
      // Nobody is stopped in the middle of a word. The line at the top tells it too.
      const typing = /^(input|textarea|select)$/i.test(document.activeElement?.tagName ?? "") && document.activeElement.value;
      this.phase = typing || document.querySelector("dialog[open]") ? "later" : "ask";
      if (this.phase === "ask") {
        $("ask").showModal();
        $("ask-title").focus({ preventScroll: true });
      }
    }
    if (this.phase === "ask" && !waits) {
      this.phase = "thanks"; // Somebody answered on the phone.
    }
    const asker = question ? name(question.by) : "";
    const done = this.phase === "thanks";
    if (question) {
      $("ask-title").textContent = done ? w.askThanks : w.askUs(asker);
      $("ask-text").textContent = done ? w.askThanksText(asker, question.says) : w.askUsText;
    }
    for (const id of ["ask-glasses", "ask-later", "ask-phone", "ask-send"]) {
      $(id).hidden = done;
    }
    $("ask-done").hidden = !done;
    $("ask-problem").textContent = this.problem ? w[this.problem] : "";
    if (waits) {
      const links = sendLinks(w.askMessage(asker, pressAddress(address, "clean"), pressAddress(address, "brown")), phoneDigits(this.number), address);
      const ticked = this.drawnToo ? this.also : MESSENGERS;
      for (const messenger of MESSENGERS) {
        $(`ask-${messenger}`).href = links[messenger];
        $(`ask-${messenger}`).hidden = !ticked.includes(messenger);
      }
      $("ask-send").hidden = !ticked.length;
    }
    if (question && !done) {
      $("ask-picture").replaceChildren(...phonePicture({ w, name: name(me), asker, clock, also: this.also, press: (water) => this.press(glassOf(water === "clean" ? "clean" : "brown")) }));
    }
    $("asked-us").hidden = !question || (waits && this.phase === "ask") || done;
    if (question) {
      $("asked-text").textContent = waits ? w.askUs(asker) : question.says ? w.askedThen(asker, question.at, question.says, question.looked) : w.askedOnly(asker, question.at);
      $("asked-answer").hidden = !waits;
    }
    this.renderCard({ w, language, name, me, live, clock, asker: asker || name(example), address });
  }

  /** The card about the secretary's phone, further down the page. */
  renderCard({ w, name, me, live, clock, asker, address }) {
    $("phone").hidden = !live;
    if (!live) {
      return;
    }
    $("phone-picture").replaceChildren(...phonePicture({ w, name: name(me), asker, clock, also: this.also }));
    for (const box of document.querySelectorAll("[data-also]")) {
      box.checked = this.also.includes(box.dataset.also);
    }
    $("phone-on").textContent = ON.includes(this.on) ? w.phoneOff : w.phoneOn;
    $("phone-on").hidden = !canNotify() || !this.key;
    $("phone-state").textContent = this.on ? w[this.on] : canNotify() ? "" : w.phoneRefused;
    // On this computer only: no phone could open that address.
    const far = !/^(localhost|127\.|\[::1\])/.test(location.hostname);
    $("phone-scan").hidden = !far;
    if (far && this.drawn !== address) {
      this.drawn = address;
      drawAddress($("phone-code"), address);
    }
  }
}
