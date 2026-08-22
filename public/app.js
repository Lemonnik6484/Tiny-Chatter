import { createIdentity, decrypt, encrypt, fingerprint } from "/app/crypto.js";

const $ = (id) => document.getElementById(id);
const DB_NAME = "tiny-chatter-v1";
const TRANSPORT_RETRY_MS = 15_000;
const translations = {
  en: {
    starting: "Starting…",
    connected: "Secure channel connected",
    polling: "HTTP fallback active",
    offline: "Offline",
    unsupported: "This browser lacks required secure storage or cryptography",
    initializationError: "Unable to initialize secure storage",
    nextUpdate: "next inbox check in {seconds}s",
    retryIn: "retry in {seconds}s",
    expiresIn: "Expires in {seconds}s",
    expired: "Pairing code expired",
    addContact: "Add contact",
    quickPair: "Quick pair",
    quickPairHint:
      "Create a temporary code or enter one from a friend. It expires in 10 minutes",
    createCode: "Create code",
    cancel: "Cancel",
    shareCode: "Share this code",
    join: "Add",
    contacts: "Contacts",
    encryptedHere: "End-to-end encrypted",
    messagePlaceholder: "Write a message",
    messageLabel: "Message",
    send: "Send",
    wipe: "Erase",
    remove: "Remove",
    rename: "Rename",
    back: "Back",
    noContacts: "No contacts yet",
    messagesWith: "Messages with {name}",
    paired: "Paired with {name}",
    pairCreated: "Code created. Waiting for your friend…",
    pairJoining: "Joining pairing room…",
    safety: "Compare this safety number with your contact:",
    pairError: "That pairing code is invalid or has expired",
    enterCode: "Enter an 8-character pairing code",
    ownKey: "That is your own key",
    invalidKey: "That public key is invalid",
    wipeConfirm:
      "Permanently erase this device identity, contacts, and message history?",
    wipeFailed: "Could not erase data. Close other tabs and try again",
    addNamePrompt: "What name should this contact have?",
    renamePrompt: "Choose a new name for {name}:",
    removeConfirm: "Remove {name} from your contacts? This cannot be undone",
    themeLabel: "Toggle theme",
    copy: "Copy",
    copied: "Copied",
    yourId: "Your static SHA-256 ID",
    contactIdPlaceholder: "Paste SHA-256 ID",
    add: "Add",
    nameLabel: "Contact name",
    save: "Save",
    nameRequired: "Enter a contact name",
    idRequired: "Enter a SHA-256 ID",
    idNotFound: "That ID is not online or is invalid",
    messageRequests: "Message requests",
    requestFrom: "Message request from {id}",
    accept: "Accept",
    decline: "Decline",
    requestEmpty: "No message requests",
    contactCodePlaceholder: "SHA-256 ID or pairing code",
    notifications: "Notifications",
  },
  ru: {
    starting: "Запуск…",
    connected: "Защищённый канал подключён",
    polling: "Резервный HTTP-режим",
    offline: "Офлайн",
    unsupported:
      "В браузере нет нужного защищённого хранилища или криптографии",
    initializationError: "Не удалось инициализировать защищённое хранилище",
    nextUpdate: "следующая проверка через {seconds} с",
    retryIn: "повтор через {seconds} с",
    expiresIn: "Истекает через {seconds} с",
    expired: "Срок действия кода истёк",
    addContact: "Добавить контакт",
    quickPair: "Быстрое добавление",
    quickPairHint:
      "Создайте временный код или введите код друга. Он действует 10 минут",
    createCode: "Создать код",
    cancel: "Отмена",
    shareCode: "Передайте этот код",
    join: "Добавить",
    contacts: "Контакты",
    encryptedHere: "Сквозное шифрование",
    messagePlaceholder: "Напишите сообщение",
    messageLabel: "Сообщение",
    send: "Отправить",
    wipe: "Стереть",
    remove: "Удалить",
    rename: "Переименовать",
    back: "Назад",
    noContacts: "Контактов пока нет",
    messagesWith: "Сообщения с {name}",
    paired: "Контакт {name} добавлен",
    pairCreated: "Код создан. Ждём вашего друга…",
    pairJoining: "Подключение к комнате…",
    safety: "Сравните этот код безопасности с контактом:",
    pairError: "Код недействителен или срок его действия истёк",
    enterCode: "Введите 8-символьный код",
    ownKey: "Это ваш собственный ключ",
    invalidKey: "Публичный ключ неверен",
    wipeConfirm:
      "Навсегда удалить идентификатор, контакты и историю сообщений?",
    wipeFailed:
      "Не удалось удалить данные. Закройте другие вкладки и попробуйте снова",
    addNamePrompt: "Как назвать этот контакт?",
    renamePrompt: "Новое имя для {name}:",
    removeConfirm: "Удалить {name} из контактов? Это действие нельзя отменить",
    themeLabel: "Сменить тему",
    copy: "Копировать",
    copied: "Скопировано",
    yourId: "Ваш статический SHA-256 ID",
    contactIdPlaceholder: "Вставьте SHA-256 ID",
    add: "Добавить",
    nameLabel: "Имя контакта",
    save: "Сохранить",
    nameRequired: "Введите имя контакта",
    idRequired: "Введите SHA-256 ID",
    idNotFound: "Этот ID офлайн или недействителен",
    messageRequests: "Запросы сообщений",
    requestFrom: "Запрос сообщения от {id}",
    accept: "Принять",
    decline: "Отклонить",
    requestEmpty: "Нет запросов сообщений",
    contactCodePlaceholder: "SHA-256 ID или код сопряжения",
    notifications: "Уведомления",
  },
  uk: {
    starting: "Запуск…",
    connected: "Захищений канал підключено",
    polling: "Резервний HTTP-режим",
    offline: "Офлайн",
    unsupported:
      "У браузері немає потрібного захищеного сховища або криптографії",
    initializationError: "Не вдалося ініціалізувати захищене сховище",
    nextUpdate: "наступна перевірка через {seconds} с",
    retryIn: "повтор через {seconds} с",
    expiresIn: "Спливає через {seconds} с",
    expired: "Термін дії коду минув",
    addContact: "Додати контакт",
    quickPair: "Швидке додавання",
    quickPairHint:
      "Створіть тимчасовий код або введіть код друга. Він діє 10 хвилин",
    createCode: "Створити код",
    cancel: "Скасувати",
    shareCode: "Передайте цей код",
    join: "Додати",
    contacts: "Контакти",
    encryptedHere: "Наскрізне шифрування",
    messagePlaceholder: "Напишіть повідомлення",
    messageLabel: "Повідомлення",
    send: "Надіслати",
    wipe: "Стерти",
    remove: "Видалити",
    rename: "Перейменувати",
    back: "Назад",
    noContacts: "Контактів ще немає",
    messagesWith: "Повідомлення з {name}",
    paired: "Контакт {name} додано",
    pairCreated: "Код створено. Чекаємо на вашого друга…",
    pairJoining: "Підключення до кімнати…",
    safety: "Порівняйте цей код безпеки з контактом:",
    pairError: "Код недійсний або його термін дії минув",
    enterCode: "Введіть 8-символьний код",
    ownKey: "Це ваш власний ключ",
    invalidKey: "Публічний ключ неправильний",
    wipeConfirm:
      "Назавжди стерти ідентифікатор, контакти й історію повідомлень?",
    wipeFailed:
      "Не вдалося стерти дані. Закрийте інші вкладки й спробуйте ще раз",
    addNamePrompt: "Як назвати цей контакт?",
    renamePrompt: "Нове ім’я для {name}:",
    removeConfirm: "Видалити {name} з контактів? Цю дію не можна скасувати",
    themeLabel: "Змінити тему",
    copy: "Копіювати",
    copied: "Скопійовано",
    yourId: "Ваш статичний SHA-256 ID",
    contactIdPlaceholder: "Вставте SHA-256 ID",
    add: "Додати",
    nameLabel: "Ім’я контакту",
    save: "Зберегти",
    nameRequired: "Введіть ім’я контакту",
    idRequired: "Введіть SHA-256 ID",
    idNotFound: "Цей ID офлайн або недійсний",
    messageRequests: "Запити повідомлень",
    requestFrom: "Запит повідомлення від {id}",
    accept: "Прийняти",
    decline: "Відхилити",
    requestEmpty: "Немає запитів повідомлень",
    contactCodePlaceholder: "SHA-256 ID або код спарювання",
    notifications: "Повідомлення",
  },
  pl: {
	starting: "Rozpoczynanie…",
    connected: "Połączono z bezpiecznym kanałem",
    polling: "aktywne rozwiązanie zastępcze HTTP",
    offline: "Offline",
    unsupported: "Tej przeglądarce brakuje wymaganej pamięci albo kryptografii",
    initializationError: "Niezdolny do inicjalizacji bezpiecznej pamięci",
    nextUpdate: "następne sprawdzenie skrzynki odbiorczej za {seconds}s",
    retryIn: "Ponowna próba za {seconds}s",
    expiresIn: "Wygasa za {seconds}s",
    expired: "Kod sparowania wygasł",
    addContact: "Dodaj kontakt",
    quickPair: "Szybkie sparowanie",
    quickPairHint:
      "Stwórz tymczasowy kod lub wpisz kod od kolegi. Wygasa za 10 minut.",
    createCode: "Stwórz kod",
    cancel: "Anuluj",
    shareCode: "Udostępnij ten kod",
    join: "Dodaj",
    contacts: "Kontakty",
    encryptedHere: "Zaszyfrowane end-to-end",
    messagePlaceholder: "Napisz wiadomość",
    messageLabel: "Wiadomość",
    send: "Wyślij",
    wipe: "Usuń",
    remove: "Usuń",
    rename: "Zmień nazwę",
    back: "Powrót",
    noContacts: "Brak kontaktów",
    messagesWith: "Wiadomości z {name}",
    paired: "Zparowano z {name}",
    pairCreated: "Stworzono kod. Czekanie na twojego kolegę…",
    pairJoining: "Dołączanie do pokoju…",
    safety: "Porównaj ten numer bezpieczeństwa z twoim kontaktem:",
    pairError: "Ten kod jest nieprawidłowy albo wygasł",
    enterCode: "Wpisz 8-znakowy kod",
    ownKey: "To twój własny klucz",
    invalidKey: "Ten klucz publiczny jest nieważny",
    wipeConfirm:
      "Czy na zawsze usunąć kontakty i historię wiadomości tego urządzenia?",
    wipeFailed: "Niezdolny do usunięcia danych. Zamknij pozostałe karty i spróbuj ponownie",
    addNamePrompt: "Jakie imię powinien mieć ten kontakt?",
    renamePrompt: "Wybierz nowe imię dla {name}:",
    removeConfirm: "Czy usunąć {name} z twojej listy kontaktów? Jest to nieodwracalne",
    themeLabel: "Przełącz motyw",
    copy: "Skopiuj",
    copied: "Skopiowano",
    yourId: "Twoje statyczne ID SHA-256",
    contactIdPlaceholder: "Wklej ID SHA-256",
    add: "Dodaj",
    nameLabel: "Nazwa kontaktu",
    save: "Zapisz",
    nameRequired: "Wpisz nazwę kontaktu",
    idRequired: "Wpisz ID SHA-256",
    idNotFound: "To ID jest offline lub jest błędne",
    messageRequests: "wiadomości od nieznanych kontaktów",
    requestFrom: "Wiadomość od {id}",
    accept: "Zaakceptuj",
    decline: "Odrzuć",
    requestEmpty: "Brak wiadomości od nieznanych kontaktów",
    contactCodePlaceholder: "ID SHA-256 albo kod sparowania",
    notifications: "Powiadomienia",
  }
};
let language =
  localStorage.getItem("tiny-chatter-language") ||
  (navigator.language || "en").slice(0, 2);
if (!translations[language]) language = "en";
let db,
  identity,
  deviceId,
  socket = null,
  selectedPeer = null,
  transportTimer = null,
  pairingTimer = null,
  activePairCode = null,
  pairingCompletionPending = false,
  pairingCheckInFlight = false;
let transportDeadline = 0,
  pairingDeadline = 0,
  timerTicker = null;
let serverAvailable = true;
const pendingEnvelopes = [];
let envelopeFlush = null;
let statusKey = "starting";
let statusOnline = false;
let sendingMessage = false;
const t = (key, values = {}) =>
  (translations[language][key] || translations.en[key] || key).replace(
    /\{(\w+)\}/g,
    (_, name) => values[name] ?? "",
  );
function applyLanguage() {
  document.documentElement.lang = language;
  $("language").value = language;
  document
    .querySelectorAll("[data-i18n]")
    .forEach((node) => (node.textContent = t(node.dataset.i18n)));
  document
    .querySelectorAll("[data-i18n-placeholder]")
    .forEach((node) => (node.placeholder = t(node.dataset.i18nPlaceholder)));
  document
    .querySelectorAll("[data-i18n-title]")
    .forEach(
      (node) => (node.title = node.ariaLabel = t(node.dataset.i18nTitle)),
    );
  $("theme-toggle").title = $("theme-toggle").ariaLabel = t("themeLabel");
  updateNotificationButton();
  renderStatus();
  if (selectedPeer) {
    $("chat-title").textContent = selectedPeer.name;
    renderMessages();
  }
  renderPeers();
  renderRequests();
}
function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem("tiny-chatter-theme", theme);
  $("theme-toggle").textContent = theme === "dark" ? "☀" : "☾";
}
function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 2);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains("settings")) database.createObjectStore("settings");
      if (!database.objectStoreNames.contains("peers")) database.createObjectStore("peers", { keyPath: "fingerprint" });
      if (!database.objectStoreNames.contains("messages")) {
        const messages = database.createObjectStore("messages", { keyPath: "id", autoIncrement: true });
        messages.createIndex("peer", "peer");
      }
      if (!database.objectStoreNames.contains("requests")) database.createObjectStore("requests", { keyPath: "fingerprint" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function transaction(store, mode, action) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const request = action(tx.objectStore(store));
    tx.oncomplete = () => resolve(request?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
const get = (store, key) => transaction(store, "readonly", (s) => s.get(key));
const put = (store, value, key) =>
  transaction(store, "readwrite", (s) => s.put(value, key));
const remove = (store, key) =>
  transaction(store, "readwrite", (s) => s.delete(key));
const all = (store) => transaction(store, "readonly", (s) => s.getAll());
const allByIndex = (store, index, key) =>
  transaction(store, "readonly", (s) => s.index(index).getAll(key));
function renderStatus() {
  const status = $("status");
  if (statusKey === "polling" || statusKey === "offline") {
    const parts = [t(statusKey)];
    if (transportDeadline)
      parts.push(t("retryIn", { seconds: secondsUntil(transportDeadline) }));
    status.textContent = parts.join(" · ");
  } else {
    status.textContent = t(statusKey);
  }
  status.classList.toggle("online", statusOnline);
  status.classList.toggle("offline", statusKey === "offline");
}
function setStatus(key, online = false) {
  statusKey = key;
  statusOnline = online;
  renderStatus();
}
function markServerOffline() {
  serverAvailable = false;
  const border = $("connection-border");
  border.className = "connection-border offline";
}
function pulseConnection(color) {
  const border = $("connection-border");
  serverAvailable = true;
  border.className = "connection-border";
  void border.offsetWidth;
  border.className = `connection-border pulse ${color}`;
}
$("connection-border").addEventListener("animationend", () => {
  if (serverAvailable) $("connection-border").className = "connection-border";
});
function secondsUntil(deadline) {
  return Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
}
function refreshTimers() {
  if (pairingDeadline) {
    const seconds = secondsUntil(pairingDeadline);
    if (seconds === 0) {
      clearPairing();
      showPairStatus(t("expired"));
    } else $("pair-expires").textContent = t("expiresIn", { seconds });
  }
  if (statusKey === "polling" || statusKey === "offline") renderStatus();
}
function startTimerTicker() {
  if (!timerTicker) timerTicker = setInterval(refreshTimers, 1000);
}
async function loadIdentity() {
  identity = await get("settings", "identity");
  if (!identity) {
    identity = await createIdentity();
    await put("settings", identity, "identity");
  }
  deviceId = await fingerprint(identity.publicKey);
}
async function renderPeers() {
  if (!db) return;
  const peers = await all("peers");
  const container = $("peers");
  container.replaceChildren();
  if (!peers.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = t("noContacts");
    container.append(empty);
    return;
  }
  for (const peer of peers.sort((a, b) => a.name.localeCompare(b.name))) {
    const item = document.createElement("article");
    item.className = "peer";
    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.textContent = peer.name[0]?.toUpperCase() || "?";
    const main = document.createElement("button");
    main.type = "button";
    main.className = "peer-main";
    main.ariaLabel = t("messagesWith", { name: peer.name });
    main.onclick = () => openPeer(peer);
    const name = document.createElement("strong");
    name.textContent = peer.name;
    main.append(name);
    const unread = peer.unread || 0;
    const countBadge = document.createElement("span");
    countBadge.className = "message-count";
    countBadge.textContent = unread > 99 ? "99+" : String(unread);
    countBadge.title = `${unread} unread messages`;
    countBadge.classList.toggle("hidden", unread === 0);
    const actions = document.createElement("div");
    actions.className = "peer-actions";
    const rename = document.createElement("button");
    rename.textContent = "✎";
    rename.title = rename.ariaLabel = t("rename");
    rename.className = "icon";
    rename.onclick = async (event) => {
      event.stopPropagation();
      const name = await requestContactName(peer.name, true);
      if (!name || name === peer.name) return;
      await put("peers", { ...peer, name });
      if (selectedPeer?.fingerprint === peer.fingerprint) {
        selectedPeer = { ...peer, name };
        $("chat-title").textContent = name;
      }
      renderPeers();
    };
    const del = document.createElement("button");
    del.textContent = "×";
    del.title = del.ariaLabel = t("remove");
    del.className = "icon danger";
    del.onclick = async (event) => {
      event.stopPropagation();
      if (!confirm(t("removeConfirm", { name: peer.name }))) return;
      await remove("peers", peer.fingerprint);
      if (selectedPeer?.fingerprint === peer.fingerprint) closePeer();
      renderPeers();
    };
    actions.append(rename, del);
    item.append(avatar, main, countBadge, actions);
    container.append(item);
  }
}
async function renderRequests() {
  if (!db) return;
  const requests = await all("requests");
  const card = $("requests-card");
  const container = $("requests");
  container.replaceChildren();
  card.classList.toggle("hidden", requests.length === 0);
  for (const request of requests) {
    const item = document.createElement("article");
    item.className = "request";
    const title = document.createElement("strong");
    title.textContent = t("requestFrom", { id: request.fingerprint });
    const text = document.createElement("p");
    text.textContent = request.messages.at(-1)?.text || "";
    const actions = document.createElement("div");
    actions.className = "request-actions";
    const accept = document.createElement("button");
    accept.className = "primary";
    accept.textContent = t("accept");
    accept.onclick = async () => {
      const name = await requestContactName();
      if (!name) return;
      await addPeer(name, request.publicKey);
      for (const message of request.messages) await put("messages", { peer: request.fingerprint, ...message });
      await put("peers", { fingerprint: request.fingerprint, name, publicKey: request.publicKey, unread: request.messages.length });
      await remove("requests", request.fingerprint);
      await renderRequests();
      await renderPeers();
    };
    const decline = document.createElement("button");
    decline.className = "danger";
    decline.textContent = t("decline");
    decline.onclick = async () => { await remove("requests", request.fingerprint); renderRequests(); };
    actions.append(accept, decline);
    item.append(title, text, actions);
    container.append(item);
  }
}
async function openPeer(peer, { pushHistory = true } = {}) {
  selectedPeer = peer;
  if (peer.unread) {
    peer = { ...peer, unread: 0 };
    selectedPeer = peer;
    await put("peers", peer);
    renderPeers();
  }
  if (pushHistory)
    history.pushState({ chat: peer.fingerprint }, "", `#chat=${encodeURIComponent(peer.fingerprint)}`);
  $("main-view").classList.add("hidden");
  $("chat-view").classList.remove("hidden");
  $("chat-title").textContent = peer.name;
  $("chat-avatar").textContent = peer.name[0]?.toUpperCase() || "?";
  await renderMessages();
  $("message").focus();
}
function closePeer() {
  selectedPeer = null;
  $("chat-view").classList.add("hidden");
  $("main-view").classList.remove("hidden");
}
function showMainView() {
  selectedPeer = null;
  $("chat-view").classList.add("hidden");
  $("main-view").classList.remove("hidden");
}
function dateLabel(time) {
  const locale = { en: "en-GB", ru: "ru-RU", uk: "uk-UA" }[language] || "en-GB";
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "long",
    year: "numeric",
  })
    .format(new Date(time))
    .toUpperCase();
}
function timeLabel(time) {
  return new Intl.DateTimeFormat(
    { en: "en-GB", ru: "ru-RU", uk: "uk-UA" }[language] || "en-GB",
    { hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
  ).format(new Date(time));
}
async function renderMessages() {
  if (!selectedPeer) return;
  const messages = (await allByIndex("messages", "peer", selectedPeer.fingerprint))
    .sort((a, b) => a.time - b.time);
  const box = $("messages");
  box.replaceChildren();
  let previousDay = "";
  for (const message of messages) {
    const day = dateLabel(message.time);
    if (day !== previousDay) {
      const separator = document.createElement("div");
      separator.className = "date-separator";
      separator.textContent = day;
      box.append(separator);
      previousDay = day;
    }
    const node = document.createElement("article");
    node.className = `message ${message.direction === "out" ? "self" : ""}`;
    node.append(document.createTextNode(message.text));
    const time = document.createElement("time");
    time.dateTime = new Date(message.time).toISOString();
    time.textContent = timeLabel(message.time);
    node.append(time);
    box.append(node);
  }
  box.scrollTop = box.scrollHeight;
}
async function saveMessage(peer, direction, text) {
  await put("messages", { peer, direction, text, time: Date.now() });
  if (direction === "in") {
    const contact = await get("peers", peer);
    if (contact && selectedPeer?.fingerprint !== peer)
      await put("peers", { ...contact, unread: (contact.unread || 0) + 1 });
  }
  if (selectedPeer?.fingerprint === peer) renderMessages();
  renderPeers();
}
function websocketUrl() {
  return `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}`;
}
function base64UrlBytes(value) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob((value + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}
function canUsePush() {
  return "Notification" in window && "serviceWorker" in navigator && "PushManager" in window && window.isSecureContext;
}
function updateNotificationButton() {
  const button = $("enable-notifications");
  button.classList.remove(
    "notification-unsupported",
    "notification-disabled",
    "notification-enabled",
  );
  if (!canUsePush()) {
    button.disabled = true;
    button.classList.add("notification-unsupported");
  } else if (Notification.permission === "granted") {
    button.disabled = false;
    button.classList.add("notification-enabled");
  } else {
    button.disabled = false;
    button.classList.add("notification-disabled");
  }
  button.textContent = t("notifications");
}
async function enablePushNotifications() {
  if (!canUsePush()) return;
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return updateNotificationButton();
  const registration = await navigator.serviceWorker.register("/app/sw.js", { scope: "/app/" });
  const keyResponse = await fetch("/api/push/vapid-public-key", { cache: "no-store" });
  if (!keyResponse.ok) throw new Error("Push notifications are not configured");
  const { publicKey } = await keyResponse.json();
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: base64UrlBytes(publicKey),
  });
  const response = await fetch("/api/push-subscriptions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    body: JSON.stringify({ device: deviceId, subscription: subscription.toJSON() }),
  });
  if (!response.ok) throw new Error("Push subscription was not accepted");
  updateNotificationButton();
}
async function registerIdentity() {
  const response = await fetch("/api/identities", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    body: JSON.stringify({ publicKey: identity.publicKey }),
  });
  if (!response.ok) throw new Error("Identity registration was not accepted");
}
async function fetchMessages() {
  const response = await fetch(
    `/api/messages?device=${encodeURIComponent(deviceId)}`,
    { cache: "no-store" },
  );
  if (!response.ok) throw new Error("Inbox request was not accepted");
  const data = await response.json();
  await receiveMany(data.messages || []);
}
async function flushPendingEnvelopes() {
  if (envelopeFlush) return envelopeFlush;
  envelopeFlush = (async () => {
    while (pendingEnvelopes.length) {
      const envelope = pendingEnvelopes[0];
      const response = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify(envelope),
      });
      if (!response.ok)
        throw new Error(`Message was not accepted (${response.status})`);
      pendingEnvelopes.shift();
    }
  })();
  try {
    await envelopeFlush;
  } finally {
    envelopeFlush = null;
  }
}
function scheduleTransportRetry() {
  if (transportTimer || socket?.readyState === WebSocket.OPEN) return;
  transportDeadline = Date.now() + TRANSPORT_RETRY_MS;
  transportTimer = setTimeout(runTransportRetry, TRANSPORT_RETRY_MS);
  refreshTimers();
}
async function runTransportRetry() {
  transportTimer = null;
  transportDeadline = 0;
  if (socket?.readyState === WebSocket.OPEN) return;
  try {
    await fetchMessages();
    await flushPendingEnvelopes();
    serverAvailable = true;
    setStatus("polling");
    if (socket?.readyState !== WebSocket.CONNECTING) connect();
  } catch {
    markServerOffline();
    setStatus("offline");
  } finally {
    scheduleTransportRetry();
  }
}
function connect() {
  setStatus("starting");
  try {
    socket = new WebSocket(websocketUrl());
  } catch {
    setStatus("polling");
    scheduleTransportRetry();
    return;
  }
  socket.onopen = () =>
    socket.send(JSON.stringify({ type: "register", device: deviceId, publicKey: identity.publicKey }));
  socket.onmessage = async (event) => {
    try {
      const data = JSON.parse(event.data);
      if (data.type === "registered") {
        clearTimeout(transportTimer);
        transportTimer = null;
        transportDeadline = 0;
        setStatus("connected", true);
        pulseConnection("green");
      }
      if (data.type === "messages") await receiveMany(data.messages || []);
    } catch {
      setStatus("offline");
    }
  };
  socket.onerror = () => socket.close();
  socket.onclose = () => {
    setStatus("polling");
    scheduleTransportRetry();
    refreshTimers();
  };
}
async function receiveMany(envelopes) {
  for (const envelope of envelopes) {
    try {
      const peer = await get("peers", envelope.from);
      let publicKey = peer?.publicKey || envelope.publicKey;
      if (!publicKey) {
        const response = await fetch(`/api/identities/${encodeURIComponent(envelope.from)}`, { cache: "no-store" });
        if (!response.ok) continue;
        publicKey = (await response.json()).publicKey;
      }
      const text = await decrypt(identity.privateJwk, publicKey, envelope);
      if (peer) await saveMessage(peer.fingerprint, "in", text);
      else {
        const request = await get("requests", envelope.from) || { fingerprint: envelope.from, publicKey, messages: [] };
        request.messages.push({ direction: "in", text, time: Date.now() });
        await put("requests", request);
        await renderRequests();
      }
    } catch {
      console.warn("Discarded envelope that could not be authenticated");
    }
  }
}
async function transmit(envelope) {
  if (socket?.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: "send", envelope }));
    return;
  }
  pendingEnvelopes.push(envelope);
  try {
    await flushPendingEnvelopes();
    if (!serverAvailable) pulseConnection("yellow");
    else serverAvailable = true;
  } catch {
    markServerOffline();
    setStatus("offline");
    scheduleTransportRetry();
  }
}
async function safetyNumber(peerKey) {
  const [a, b] = [identity.publicKey, peerKey].sort();
  const bytes = new TextEncoder().encode(`${a}.${b}`);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return String(
    ((hash[0] << 16) | (hash[1] << 8) | hash[2]) % 1000000,
  ).padStart(6, "0");
}
async function addPeer(name, publicKey) {
  const id = await fingerprint(publicKey);
  if (id === deviceId) throw new Error("own");
  await put("peers", { fingerprint: id, name, publicKey, unread: 0 });
  await renderPeers();
  return id;
}
function requestContactName(currentName = "", rename = false) {
  const dialog = $("name-dialog");
  $("name-dialog-title").textContent = rename ? t("rename") : t("addContact");
  $("name-dialog-hint").textContent = rename
    ? t("renamePrompt", { name: currentName })
    : t("addNamePrompt");
  $("name-input").value = currentName;
  $("name-error").textContent = "";
  dialog.showModal();
  $("name-input").focus();
  return new Promise((resolve) => {
    dialog._resolveName = resolve;
  });
}
$("name-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const value = $("name-input").value.trim();
  if (!value) {
    $("name-error").textContent = t("nameRequired");
    return;
  }
  const resolve = $("name-dialog")._resolveName;
  $("name-dialog")._resolveName = null;
  $("name-dialog").close();
  resolve?.(value);
});
$("name-dialog").addEventListener("close", () => {
  const resolve = $("name-dialog")._resolveName;
  $("name-dialog")._resolveName = null;
  resolve?.(null);
});
$("name-cancel").onclick = () => $("name-dialog").close();
async function copyText(value, button) {
  try {
    await navigator.clipboard.writeText(value);
    const original = button.textContent;
    button.textContent = t("copied");
    setTimeout(() => (button.textContent = original), 1200);
  } catch {}
}
function showPairStatus(text, peerKey) {
  $("pair-status").textContent = text;
  const old = $("pair-safety");
  if (old) old.remove();
  if (peerKey) {
    const box = document.createElement("div");
    box.id = "pair-safety";
    box.className = "safety";
    safetyNumber(peerKey)
      .then((number) => {
        box.append(document.createTextNode(t("safety")), document.createElement("br"));
        const value = document.createElement("strong");
        value.textContent = `${number.slice(0, 3)} ${number.slice(3)}`;
        box.append(value);
      })
      .catch(() => box.remove());
    $("pair-status").after(box);
  }
}
function clearPairing() {
  clearInterval(pairingTimer);
  pairingTimer = null;
  activePairCode = null;
  pairingDeadline = 0;
  pairingCheckInFlight = false;
  $("pair-created").classList.add("hidden");
  $("cancel-pair").classList.add("hidden");
  $("pair-expires").textContent = "";
  const safety = $("pair-safety");
  if (safety) safety.remove();
}
async function completePair(peerKey) {
  if (peerKey === identity.publicKey || pairingCompletionPending) return;
  pairingCompletionPending = true;

  if (activePairCode) clearPairing();

  try {
    const peerId = await fingerprint(peerKey);
    if (await get("peers", peerId)) return;
    const name = await requestContactName();
    if (!name) return;
    await addPeer(name, peerKey);
    showPairStatus(t("paired", { name }), peerKey);
  } catch {
    showPairStatus(t("invalidKey"));
  } finally {
    pairingCompletionPending = false;
  }
}
async function checkPairing() {
  if (!activePairCode || pairingCheckInFlight) return;
  pairingCheckInFlight = true;
  try {
    const response = await fetch(`/api/pairings/${activePairCode}`, {
      cache: "no-store",
    });
    if (!response.ok) throw new Error();
    const data = await response.json();
    if (data.guestKey) {
      clearPairing();
      await completePair(data.guestKey);
    }
  } catch {
    clearPairing();
    showPairStatus(t("pairError"));
  } finally {
    pairingCheckInFlight = false;
  }
}
$("create-pair").onclick = async () => {
  try {
    const response = await fetch("/api/pairings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ publicKey: identity.publicKey }),
    });
    if (!response.ok) throw new Error();
    const data = await response.json();
    clearPairing();
    activePairCode = data.code;
    pairingDeadline = Date.now() + data.expiresIn * 1000;
    $("pair-code").textContent = data.code;
    $("pair-created").classList.remove("hidden");
    $("cancel-pair").classList.remove("hidden");
    showPairStatus(t("pairCreated"));
    pairingTimer = setInterval(checkPairing, 2500);
    refreshTimers();
  } catch {
    showPairStatus(t("offline"));
  }
};
$("cancel-pair").onclick = () => clearPairing();
$("copy-pair").onclick = () => copyText($("pair-code").textContent, $("copy-pair"));
$("copy-id").onclick = () => copyText(deviceId, $("copy-id"));
$("add-contact").onclick = async () => {
  const value = $("contact-code").value.trim();
  if (!value) return showPairStatus(t("idRequired"));
  if (/^[A-Za-z2-9]{8}$/.test(value)) return joinPair(value.toUpperCase());
  const id = value;
  if (id === deviceId) return showPairStatus(t("ownKey"));
  try {
    const response = await fetch(`/api/identities/${encodeURIComponent(id)}`, { cache: "no-store" });
    if (!response.ok) throw new Error();
    const { publicKey } = await response.json();
    const name = await requestContactName();
    if (!name) return;
    await addPeer(name, publicKey);
    $("contact-code").value = "";
    showPairStatus(t("paired", { name }), publicKey);
  } catch {
    showPairStatus(t("idNotFound"));
  }
};
async function joinPair(code) {
  showPairStatus(t("pairJoining"));
  try {
    const response = await fetch(`/api/pairings/${code}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ publicKey: identity.publicKey }),
    });
    if (!response.ok) throw new Error();
    const data = await response.json();
    await completePair(data.ownerKey);
    $("contact-code").value = "";
  } catch {
    showPairStatus(t("pairError"));
  }
}
$("composer").onsubmit = async (event) => {
  event.preventDefault();
  if (!selectedPeer || sendingMessage) return;
  const field = $("message"),
    text = field.value.trim();
  if (!text) return;
  sendingMessage = true;
  const submit = $("send-message");
  submit.disabled = true;
  try {
    const encrypted = await encrypt(
      identity.privateJwk,
      selectedPeer.publicKey,
      text,
    );
    await transmit({
      from: deviceId,
      to: selectedPeer.fingerprint,
      publicKey: identity.publicKey,
      ...encrypted,
    });
    field.value = "";
    await saveMessage(selectedPeer.fingerprint, "out", text);
  } catch (error) {
    alert(error.message);
  } finally {
    sendingMessage = false;
    submit.disabled = false;
  }
};
$("message").onkeydown = (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    $("composer").requestSubmit();
  }
};
$("back-to-main").onclick = () => {
  if (history.state?.chat) history.back();
  else {
    history.replaceState(null, "", location.pathname);
    showMainView();
  }
};
window.addEventListener("popstate", async () => {
  const id = new URLSearchParams(location.hash.slice(1)).get("chat");
  if (!id) return showMainView();
  const peer = await get("peers", id);
  if (peer) openPeer(peer, { pushHistory: false });
  else {
    history.replaceState(null, "", location.pathname);
    showMainView();
  }
});
$("wipe").onclick = async () => {
  if (!confirm(t("wipeConfirm"))) return;
  socket?.close();
  db.close();
  const request = indexedDB.deleteDatabase(DB_NAME);
  request.onsuccess = () => location.reload();
  request.onerror = () => alert(t("wipeFailed"));
};
$("language").onchange = (event) => {
  language = event.target.value;
  localStorage.setItem("tiny-chatter-language", language);
  if (db) put("settings", language, "language");
  applyLanguage();
};
$("theme-toggle").onclick = () =>
  setTheme(
    document.documentElement.dataset.theme === "dark" ? "light" : "dark",
  );
$("enable-notifications").onclick = async () => {
  try { await enablePushNotifications(); }
  catch (error) { console.warn(error); updateNotificationButton(); }
};
(async () => {
  setTheme(
    localStorage.getItem("tiny-chatter-theme") ||
      (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"),
  );
  applyLanguage();
  startTimerTicker();
  if (!window.crypto?.subtle || !window.indexedDB) {
    setStatus("unsupported");
    return;
  }
  try {
    db = await openDatabase();
    await put("settings", language, "language");
    await loadIdentity();
    $("own-id").textContent = deviceId;
    try { await registerIdentity(); } catch (error) { console.warn(error); }
    if (canUsePush() && Notification.permission === "granted") {
      try { await enablePushNotifications(); } catch (error) { console.warn(error); }
    }
    await renderPeers();
    await renderRequests();
    const initialChat = new URLSearchParams(location.hash.slice(1)).get("chat");
    if (initialChat) {
      const peer = await get("peers", initialChat);
      if (peer) await openPeer(peer, { pushHistory: false });
      else history.replaceState(null, "", location.pathname);
    }
    connect();
  } catch (error) {
    console.error(error);
    setStatus("initializationError");
  }
})();
