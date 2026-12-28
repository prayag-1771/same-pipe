// The secretary's phone: the question as it arrives there, and real notifications for this device. A notification
// costs nothing and always comes. WhatsApp and Telegram are drawn: a building needs an account of its own for them.
import { $, make } from "./parts.js";

const DROP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c3.900 5.200 6.500 7.900 6.500 11.200a6.500 6.500 0 0 1-13 0C5.500 10.900 8.100 8.200 12 3z"/></svg>';

/**
 * A drawn phone with the question of `asker` on it. `also` lists the messengers: "whatsapp", "telegram". With `press`,
 * its buttons answer: press("clean") or press("dirty").
 */
export function phonePicture({ w, name, asker, clock, also, press = null }) {
  const buttons = () => make("div", { className: "alert-buttons" }, ...["clean", "dirty"].map((water) => {
    const node = make(press ? "button" : "span", { textContent: w.phoneButtons[water], ...(press && { type: "button" }) });
    if (press) {
      node.addEventListener("click", () => press(water));
    }
    return node;
  }));
  const app = make("p", { className: "alert-app" });
  app.innerHTML = DROP;
  app.append(make("span", { textContent: name }));
  return [
    make("p", { className: "phone-clock", textContent: clock }),
    make("div", { className: "alert" }, app, make("p", { className: "alert-title", textContent: w.askUs(asker) }), make("p", { textContent: w.phoneBody }), buttons()),
    ...also.map((messenger) => make("div", { className: `alert ${messenger}` }, make("p", { className: "alert-app" }, make("span", { textContent: w.messenger[messenger] })), make("p", { className: "bubble", textContent: w.askUs(asker) }), buttons())),
  ];
}

/** So long the page waits for the browser's push service. Some networks and browsers never answer. */
const PATIENCE_MS = 10_000;

/** Whether this browser can show notifications at all. */
export const canNotify = () => "Notification" in window && "serviceWorker" in navigator;

/**
 * Turn the notifications on for this device. `key` is the building's public key, and `tell` hands the server what the
 * browser gave. Gives how it went, as one of the page's own sentences: "phoneIsOn", "phoneOpenOnly" when the browser
 * has no push service, so that a notification comes only while the page is open, or "phoneRefused". A push service
 * that answers late still counts: the server then says that this device is on.
 */
export async function turnOn({ key, tell }) {
  if (!canNotify() || (await Notification.requestPermission()) !== "granted") {
    return "phoneRefused";
  }
  const worker = await navigator.serviceWorker.register("./sw.js");
  await navigator.serviceWorker.ready;
  const subscribe = async () => {
    // One from an earlier try-out was made for another key.
    await (await worker.pushManager.getSubscription())?.unsubscribe();
    const subscription = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    return (await tell(subscription.toJSON())) ? "phoneFailed" : "phoneIsOn";
  };
  return Promise.race([subscribe().catch(() => "phoneOpenOnly"), new Promise((done) => setTimeout(done, PATIENCE_MS, "phoneOpenOnly"))]);
}

export async function turnOff() {
  const worker = await navigator.serviceWorker?.getRegistration();
  await (await worker?.pushManager?.getSubscription())?.unsubscribe();
}

/** Show the question from the page itself, for browsers without a push service. */
export async function showHere(question) {
  const worker = await navigator.serviceWorker.getRegistration();
  worker?.active?.postMessage(question);
}

/** The page's address as a square to scan, so that the question can come to a real phone. */
export async function drawAddress(holder, address) {
  const { default: qrcode } = await import("qrcode-generator");
  const code = qrcode(0, "M");
  code.addData(address);
  code.make();
  const n = code.getModuleCount();
  const dark = Array.from({ length: n * n }, (_, i) => (code.isDark(Math.floor(i / n), i % n) ? `M${i % n} ${Math.floor(i / n)}h1v1h-1z` : "")).join("");
  holder.innerHTML = `<svg viewBox="-3 -3 ${n + 6} ${n + 6}" shape-rendering="crispEdges" aria-hidden="true"><path fill="#fff" d="M-3-3h${n + 6}v${n + 6}h-${n + 6}z"/><path d="${dark}"/></svg>`;
}
