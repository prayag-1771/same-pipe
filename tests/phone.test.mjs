// The question to a secretary by WhatsApp or Telegram: to which number, with which words, and one tap that answers.
import assert from "node:assert/strict";
import test from "node:test";
import { phoneDigits, pressAddress, sendLinks } from "../src/site/phone.js";
import { ASK_WORDS } from "../src/site/words-ask.js";

test("A number is read however people write it, and ten digits alone are a number in India", () => {
  for (const text of ["98765 43210", "098765 43210", "+91 98765-43210", "0091 9876543210", "91 98765 43210"]) {
    assert.equal(phoneDigits(text), "919876543210", text);
  }
  assert.equal(phoneDigits("+65 8123 4567"), "6581234567", "a plus says that the country is there already");
  for (const text of ["", null, "12", "call me", "1".repeat(20)]) {
    assert.equal(phoneDigits(text), "");
  }
});

test("The message has the question and two links that answer, in both languages", () => {
  const page = "https://lakeview.example/?live=abc-123#tap";
  const [clear, brown] = [pressAddress(page, "clean"), pressAddress(page, "brown")];
  assert.equal(clear, "https://lakeview.example/?live=abc-123&gate=clean");
  assert.equal(pressAddress("https://rose.example/water/?key=k2#tap", "brown"), "https://rose.example/water/?key=k2&gate=brown");
  for (const words of Object.values(ASK_WORDS)) {
    const text = words.askMessage("Gulmohar Residency", clear, brown);
    assert.ok(text.includes("Gulmohar Residency") && text.includes(clear) && text.includes(brown));
    const links = sendLinks(text, "919876543210", page);
    assert.equal(new URL(links.whatsapp).href.split("?")[0], "https://wa.me/919876543210");
    assert.equal(new URL(links.telegram).pathname, "/+919876543210");
    for (const link of Object.values(links)) {
      assert.equal(new URL(link).searchParams.get("text"), text, "the messenger gets every word and both links whole");
    }
  }
  const anybody = sendLinks("Hello", "", page);
  assert.equal(anybody.whatsapp, "https://wa.me/?text=Hello");
  assert.equal(new URL(anybody.telegram).searchParams.get("url"), page);
});
