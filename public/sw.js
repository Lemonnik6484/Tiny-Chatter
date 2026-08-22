const notificationText = {
  en: { title: "New message from {name}", body: "You have a new encrypted message", unknown: "New message" },
  ru: { title: "Новое сообщение от {name}", body: "У вас новое зашифрованное сообщение", unknown: "Новое сообщение" },
  uk: { title: "Нове повідомлення від {name}", body: "У вас нове зашифроване повідомлення", unknown: "Нове повідомлення" },
  pl: { title: "New message from {name}", body: "You have a new encrypted message", unknown: "New message" }, // TODO: polish translation
};

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

function readStore(storeName, key) {
  return new Promise((resolve) => {
    const request = indexedDB.open("tiny-chatter-v1", 2);
    request.onerror = () => resolve(null);
    request.onsuccess = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(storeName)) return resolve(null);
      const transaction = database.transaction(storeName, "readonly");
      const get = transaction.objectStore(storeName).get(key);
      get.onsuccess = () => resolve(get.result ?? null);
      get.onerror = () => resolve(null);
    };
  });
}

self.addEventListener("push", (event) => {
  event.waitUntil((async () => {
    let data = {};
    try { data = event.data?.json() || {}; } catch {}
    const from = typeof data.from === "string" ? data.from : "";
    const openClients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const alreadyInChat = openClients.some((client) => {
      const url = new URL(client.url);
      return new URLSearchParams(url.hash.slice(1)).get("chat") === from;
    });
    if (alreadyInChat) return;
    const requestedLanguage = await readStore("settings", "language");
    const language = notificationText[requestedLanguage] ? requestedLanguage : "en";
    const strings = notificationText[language];
    const peer = await readStore("peers", from);
    const name = peer?.name || "";
    await self.registration.showNotification(
      name ? strings.title.replace("{name}", name) : strings.unknown,
      { body: strings.body, tag: from ? `tiny-chatter-${from}` : "tiny-chatter-message", renotify: true, data: { chat: from } },
    );
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const chat = event.notification.data?.chat;
  const url = new URL("/app/", self.location.origin);
  if (chat) url.hash = `chat=${encodeURIComponent(chat)}`;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      const existing = clients.find((client) => "focus" in client);
      if (existing) {
        existing.navigate(url.href);
        return existing.focus();
      }
      return self.clients.openWindow(url.href);
    }),
  );
});
