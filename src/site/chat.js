// What both kinds of page do around the kit's chat: hand it a question, and show who is asked.

/** A question from the page goes into the chat box. */
function askInChat(question) {
  const box = document.querySelector("#ns-input");
  if (box) {
    box.value = question;
    box.dispatchEvent(new Event("input", { bubbles: true }));
    box.focus({ preventScroll: true });
  }
}

/** How long the chat may take to load before a question is given up. */
const CHAT_MS = 12_000;

/** The same, and sent at once: somebody pressed a button for exactly this. Gives false when the chat is not there. While it
 *  still answers something else, the question waits for its turn. */
export async function sendInChat(question) {
  const until = Date.now() + CHAT_MS;
  const send = () => document.querySelector("#ns-send");
  while (!send() || send().disabled) {
    if (Date.now() > until) {
      askInChat(question); // So that it is not lost.
      return false;
    }
    await new Promise((done) => setTimeout(done, 150));
  }
  askInChat(question);
  send().click();
  return true;
}

/** One line for each call to another building's assistant, while it runs and a little after. */
export class Ledger {
  constructor(list) {
    this.list = list;
  }

  asking(call, text) {
    const line = Object.assign(document.createElement("li"), { className: "asking", textContent: text });
    line.dataset.call = call;
    this.list.append(line);
    while (this.list.children.length > 4) {
      this.list.firstChild.remove();
    }
  }

  ended(call, worked, text) {
    const line = [...this.list.children].find((node) => node.dataset.call === String(call));
    if (line) {
      line.className = worked ? "answered" : "failed";
      line.textContent = text;
      setTimeout(() => line.remove(), 9000);
    }
  }
}
