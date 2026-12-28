// Shows the question of another building on the secretary's phone, also while the page is closed. One press on the
// notification's own button answers it, and no page has to open. A real building's server does not know its own
// address, so it names places on its website as seen from here.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const show = (question) => self.registration.showNotification(question.title, {
  body: question.body, icon: "icon.png", badge: "icon.png", tag: "question", renotify: true, requireInteraction: true, data: question,
  actions: [{ action: "clean", title: question.clean }, { action: "dirty", title: question.dirty }],
});
self.addEventListener("push", (event) => event.waitUntil(show(event.data.json())));
/** The page itself asks for it, in a browser without a push service. */
self.addEventListener("message", (event) => event.waitUntil(show(event.data)));

const here = (address) => new URL(address, self.registration.scope).href;

async function open(place) {
  const page = here(place);
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const there = windows.find((w) => new URL(w.url).searchParams.get("live") === new URL(page).searchParams.get("live"));
  return there ? there.focus() : self.clients.openWindow(page);
}

/** `said` says which browser answers, and at a real building it has the key of the building's link. */
async function answer({ tell, said, thanks, page }, water) {
  const response = await fetch(here(tell), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...said, gate: true, water, ...(water === "dirty" && { colour: "brown" }) }) }).catch(() => null);
  return response?.ok ? self.registration.showNotification(thanks, { icon: "icon.png", badge: "icon.png", tag: "question", data: { page } }) : open(page);
}

self.addEventListener("notificationclick", (event) => {
  const question = event.notification.data;
  event.notification.close();
  event.waitUntil(event.action && question.tell ? answer(question, event.action) : open(question.page));
});
