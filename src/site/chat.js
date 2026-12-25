// What both kinds of page do around the kit's chat: hand it a question, and show who is asked.

/** A question from the page goes into the chat box, for the visitor to send. */
export function askInChat(question) {
  const box = document.querySelector("#ns-input");
  if (box) {
    box.value = question;
    box.dispatchEvent(new Event("input", { bubbles: true }));
    box.focus({ preventScroll: true });
  }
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
