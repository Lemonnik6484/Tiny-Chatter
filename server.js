"use strict";

const fs = require("fs");
const path = require("path");
const http = require("http");
const https = require("https");
const { WebSocketServer, WebSocket } = require("ws");
const { randomBytes, createHash } = require("crypto");
const webpush = require("web-push");

const PORT = Number(process.env.PORT || 8080);
const TLS_KEY_PATH = process.env.TLS_KEY_PATH;
const TLS_CERT_PATH = process.env.TLS_CERT_PATH;
const PUBLIC_DIR = path.join(__dirname, "public");
const DATA_FILE = path.resolve(
  process.env.DATA_FILE || path.join(__dirname, "data", "messages.json"),
);
const PUSH_FILE = path.resolve(
  process.env.PUSH_FILE || path.join(__dirname, "data", "push-subscriptions.json"),
);
const VAPID_FILE = path.resolve(
  process.env.VAPID_FILE || path.join(__dirname, "data", "vapid-keys.json"),
);
const MAX_BODY_BYTES = 16 * 1024;
const MAX_QUEUE_PER_DEVICE = 100;
const MESSAGE_TTL_MS = 24 * 60 * 60 * 1000;
const ID_RE = /^[A-Za-z0-9_-]{22,128}$/;
const B64URL_RE = /^[A-Za-z0-9_-]+$/;
const AES_GCM_NONCE_B64URL_LENGTH = 16;
const MIN_CIPHERTEXT_B64URL_LENGTH = 22;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 120;

/** @type {Map<string, Array<object>>} */
const queues = new Map();
/** @type {Map<string, Set<WebSocket>>} */
const clients = new Map();
const pairings = new Map();
const requestWindows = new Map();
const identities = new Map();
const pushSubscriptions = new Map();
const vapidKeys = {
  publicKey: process.env.VAPID_PUBLIC_KEY,
  privateKey: process.env.VAPID_PRIVATE_KEY,
};
if (!vapidKeys.publicKey || !vapidKeys.privateKey) {
  try {
    const stored = JSON.parse(fs.readFileSync(VAPID_FILE, "utf8"));
    vapidKeys.publicKey ||= stored.publicKey;
    vapidKeys.privateKey ||= stored.privateKey;
  } catch {}
  if (!vapidKeys.publicKey || !vapidKeys.privateKey) {
    const generated = webpush.generateVAPIDKeys();
    vapidKeys.publicKey = generated.publicKey;
    vapidKeys.privateKey = generated.privateKey;
    fs.mkdirSync(path.dirname(VAPID_FILE), { recursive: true, mode: 0o700 });
    fs.writeFileSync(VAPID_FILE, JSON.stringify(vapidKeys), { mode: 0o600, flush: true });
    console.warn("VAPID keys were generated and stored; configure VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY for production deployments.");
  }
}
webpush.setVapidDetails(
  process.env.VAPID_SUBJECT || "mailto:admin@tiny-chatter.invalid",
  vapidKeys.publicKey,
  vapidKeys.privateKey,
);
const PAIRING_TTL_MS = 10 * 60 * 1000;
const PAIR_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function validStoredMessage(value) {
  return (
    value &&
    typeof value === "object" &&
    typeof value.from === "string" &&
    ID_RE.test(value.from) &&
    typeof value.nonce === "string" &&
    B64URL_RE.test(value.nonce) &&
    value.nonce.length === AES_GCM_NONCE_B64URL_LENGTH &&
    typeof value.payload === "string" &&
    B64URL_RE.test(value.payload) &&
    value.payload.length >= MIN_CIPHERTEXT_B64URL_LENGTH &&
    value.payload.length <= 12000 &&
    Number.isSafeInteger(value.createdAt) &&
    value.createdAt > 0 &&
    (value.publicKey === undefined || validPublicKey(value.publicKey))
  );
}

function persistQueues() {
  const serializable = {};
  for (const [deviceId, queue] of queues) serializable[deviceId] = queue;
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true, mode: 0o700 });
  const temporary = `${DATA_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(
    temporary,
    JSON.stringify({ version: 1, queues: serializable }),
    { mode: 0o600, flush: true },
  );
  fs.renameSync(temporary, DATA_FILE);
}

function loadQueues() {
  if (!fs.existsSync(DATA_FILE)) return;
  try {
    const stored = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    if (
      !stored ||
      stored.version !== 1 ||
      typeof stored.queues !== "object" ||
      Array.isArray(stored.queues)
    )
      throw new Error("unexpected data format");
    for (const [deviceId, queue] of Object.entries(stored.queues)) {
      if (!ID_RE.test(deviceId) || !Array.isArray(queue)) continue;
      const live = queue
        .filter(validStoredMessage)
        .filter((message) => Date.now() - message.createdAt < MESSAGE_TTL_MS)
        .slice(-MAX_QUEUE_PER_DEVICE);
      if (live.length) queues.set(deviceId, live);
    }
    persistQueues();
  } catch (error) {
    console.error(
      `Could not load encrypted queue store at ${DATA_FILE}: ${error.message}`,
    );
  }
}

function validPushSubscription(value) {
  return (
    value &&
    typeof value === "object" &&
    typeof value.endpoint === "string" &&
    /^https:\/\//.test(value.endpoint) &&
    value.keys &&
    typeof value.keys.p256dh === "string" &&
    B64URL_RE.test(value.keys.p256dh) &&
    typeof value.keys.auth === "string" &&
    B64URL_RE.test(value.keys.auth)
  );
}

function loadPushSubscriptions() {
  if (!fs.existsSync(PUSH_FILE)) return;
  try {
    const stored = JSON.parse(fs.readFileSync(PUSH_FILE, "utf8"));
    for (const [deviceId, subscriptions] of Object.entries(stored)) {
      if (!ID_RE.test(deviceId) || !Array.isArray(subscriptions)) continue;
      const valid = subscriptions.filter(validPushSubscription).slice(-5);
      if (valid.length) pushSubscriptions.set(deviceId, valid);
    }
  } catch (error) {
    console.error(`Could not load push subscriptions: ${error.message}`);
  }
}

function persistPushSubscriptions() {
  const stored = Object.fromEntries(pushSubscriptions);
  fs.mkdirSync(path.dirname(PUSH_FILE), { recursive: true, mode: 0o700 });
  const temporary = `${PUSH_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(stored), { mode: 0o600, flush: true });
  fs.renameSync(temporary, PUSH_FILE);
}

async function notifyPush(deviceId, from) {
  const subscriptions = pushSubscriptions.get(deviceId) || [];
  if (!subscriptions.length) return;
  const remaining = [];
  for (const subscription of subscriptions) {
    try {
      await webpush.sendNotification(subscription, JSON.stringify({ from }));
      remaining.push(subscription);
    } catch (error) {
      if (error.statusCode !== 404 && error.statusCode !== 410) remaining.push(subscription);
    }
  }
  if (remaining.length) pushSubscriptions.set(deviceId, remaining);
  else pushSubscriptions.delete(deviceId);
  persistPushSubscriptions();
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  });
  res.end(body);
}

function rateLimited(address) {
  const now = Date.now();
  const window = requestWindows.get(address);
  if (!window || now - window.startedAt >= RATE_LIMIT_WINDOW_MS) {
    requestWindows.set(address, { startedAt: now, count: 1 });
    return false;
  }
  window.count += 1;
  return window.count > MAX_REQUESTS_PER_WINDOW;
}

function securityHeaders(res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' ws: wss:; base-uri 'none'; frame-ancestors 'none'",
  );
  res.setHeader("Cache-Control", "no-store");
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("Request too large"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(Object.assign(new Error("Invalid JSON"), { status: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function validEnvelope(value) {
  return (
    value &&
    typeof value === "object" &&
    typeof value.from === "string" &&
    ID_RE.test(value.from) &&
    typeof value.to === "string" &&
    ID_RE.test(value.to) &&
    typeof value.nonce === "string" &&
    B64URL_RE.test(value.nonce) &&
    value.nonce.length === AES_GCM_NONCE_B64URL_LENGTH &&
    typeof value.payload === "string" &&
    B64URL_RE.test(value.payload) &&
    value.payload.length >= MIN_CIPHERTEXT_B64URL_LENGTH &&
    value.payload.length <= 12000 &&
    (value.publicKey === undefined || validPublicKey(value.publicKey))
  );
}

function validPublicKey(value) {
  return typeof value === "string" && /^[A-Za-z0-9_-]{80,100}$/.test(value);
}

function publicKeyFingerprint(publicKey) {
  const bytes = Buffer.from(publicKey.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (publicKey.length % 4)) % 4), "base64");
  return createHash("sha256").update(bytes).digest("base64url");
}

function createPairingCode() {
  let code;
  do {
    const bytes = randomBytes(8);
    code = Array.from(
      bytes,
      (byte) => PAIR_CODE_ALPHABET[byte % PAIR_CODE_ALPHABET.length],
    ).join("");
  } while (pairings.has(code));
  return code;
}

function getPairing(code) {
  const pairing = pairings.get(code);
  if (!pairing || pairing.expiresAt < Date.now()) {
    pairings.delete(code);
    return null;
  }
  return pairing;
}

function pruneQueue(deviceId) {
  const queue = queues.get(deviceId);
  if (!queue) return [];
  const live = queue.filter(
    (message) => Date.now() - message.createdAt < MESSAGE_TTL_MS,
  );
  if (live.length) queues.set(deviceId, live);
  else queues.delete(deviceId);
  return live;
}

function takeMessages(deviceId) {
  const messages = pruneQueue(deviceId);
  queues.delete(deviceId);
  persistQueues();
  return messages;
}

function deliverWebSocket(deviceId) {
  const sockets = clients.get(deviceId);
  if (!sockets || sockets.size === 0) return false;
  const messages = takeMessages(deviceId);
  if (!messages.length) return false;
  const encoded = JSON.stringify({ type: "messages", messages });
  let delivered = false;
  for (const socket of sockets) {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(encoded);
      delivered = true;
    }
  }
  if (!delivered) {
    queues.set(deviceId, messages);
    persistQueues();
  }
  return delivered;
}

function acceptEnvelope(envelope) {
  const message = {
    from: envelope.from,
    nonce: envelope.nonce,
    payload: envelope.payload,
    ...(envelope.publicKey ? { publicKey: envelope.publicKey } : {}),
    createdAt: Date.now(),
  };
  const queue = pruneQueue(envelope.to);
  if (queue.length >= MAX_QUEUE_PER_DEVICE) queue.shift();
  queue.push(message);
  queues.set(envelope.to, queue);
  persistQueues();
  deliverWebSocket(envelope.to);
  void notifyPush(envelope.to, envelope.from);
}

const decoy = `
<!doctype html>
<html lang="en">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width,initial-scale=1">
        <title>Local Weather</title>
        <style>
            body {
                margin: 0;
                display: grid;
                place-items: center;
                min-height: 100vh;
                background: #f3f5f8;
                color: #243044;
                font: 16px system-ui, sans-serif
            }

            .card {
                background: #fff;
                border-radius: 16px;
                padding: 2rem;
                box-shadow: 0 8px 30px #1820331a;
                width: min(320px,85vw)
            }

            h1 {
                margin: 0 0 1rem;
                font-size: 1.2rem
            }

            .temp {
                font-size: 3rem;
                font-weight: 600
            }

            p {
                color:#64748b
            }
        </style>
    </head>
    <body>
        <main class="card">
          <h1>Local conditions</h1>
          <div class="temp">18°</div>
          <p>Partly cloudy · Updated just now</p>
        </main>
    </body>
</html>`;

function serveFile(res, filename, contentType, directory = PUBLIC_DIR) {
  const file = path.join(directory, filename);
  fs.readFile(file, (error, data) => {
    if (error) return sendJson(res, 404, { error: "Not found" });
    securityHeaders(res);
    res.writeHead(200, {
      "Content-Type": contentType,
      "Content-Length": data.length,
    });
    res.end(data);
  });
}

async function handleRequest(req, res) {
  if (rateLimited(req.socket.remoteAddress || "unknown")) {
    res.setHeader("Retry-After", String(RATE_LIMIT_WINDOW_MS / 1000));
    return sendJson(res, 429, { error: "Too many requests" });
  }
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  if (req.method === "GET" && url.pathname === "/") {
    securityHeaders(res);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.end(decoy);
  }
  if (req.method === "GET" && url.pathname === "/icon.png")
    return serveFile(res, "icon.png", "image/x-icon", __dirname);
  if (req.method === "GET" && url.pathname === "/healthz")
    return sendJson(res, 200, { ok: true });
  if (req.method === "GET" && url.pathname === "/app")
    return serveFile(res, "index.html", "text/html; charset=utf-8");
  if (req.method === "GET" && url.pathname === "/app/")
    return serveFile(res, "index.html", "text/html; charset=utf-8");
  if (req.method === "GET" && url.pathname === "/app/app.js")
    return serveFile(res, "app.js", "text/javascript; charset=utf-8");
  if (req.method === "GET" && url.pathname === "/app/crypto.js")
    return serveFile(res, "crypto.js", "text/javascript; charset=utf-8");
  if (req.method === "GET" && url.pathname === "/app/sw.js")
    return serveFile(res, "sw.js", "text/javascript; charset=utf-8");

  if (req.method === "GET" && url.pathname === "/api/push/vapid-public-key")
    return sendJson(res, 200, { publicKey: vapidKeys.publicKey });
  if (req.method === "POST" && url.pathname === "/api/push-subscriptions") {
    try {
      const body = await readJson(req);
      if (!ID_RE.test(body.device) || !validPushSubscription(body.subscription))
        return sendJson(res, 400, { error: "Invalid push subscription" });
      const subscriptions = pushSubscriptions.get(body.device) || [];
      const next = subscriptions.filter((item) => item.endpoint !== body.subscription.endpoint);
      next.push(body.subscription);
      pushSubscriptions.set(body.device, next.slice(-5));
      persistPushSubscriptions();
      return sendJson(res, 201, { subscribed: true });
    } catch (error) {
      return sendJson(res, error.status || 400, { error: error.message });
    }
  }
  if (req.method === "DELETE" && url.pathname === "/api/push-subscriptions") {
    try {
      const body = await readJson(req);
      if (!ID_RE.test(body.device) || typeof body.endpoint !== "string")
        return sendJson(res, 400, { error: "Invalid push subscription" });
      const next = (pushSubscriptions.get(body.device) || []).filter((item) => item.endpoint !== body.endpoint);
      if (next.length) pushSubscriptions.set(body.device, next);
      else pushSubscriptions.delete(body.device);
      persistPushSubscriptions();
      return sendJson(res, 200, { subscribed: false });
    } catch (error) {
      return sendJson(res, error.status || 400, { error: error.message });
    }
  }

  if (req.method === "GET" && url.pathname === "/api/messages") {
    const device = url.searchParams.get("device");
    if (!device || !ID_RE.test(device))
      return sendJson(res, 400, { error: "Invalid device id" });
    return sendJson(res, 200, { messages: takeMessages(device) });
  }
  const identityMatch = url.pathname.match(/^\/api\/identities\/([A-Za-z0-9_-]{22,128})$/);
  if (identityMatch && req.method === "GET") {
    const publicKey = identities.get(identityMatch[1]);
    if (!publicKey) return sendJson(res, 404, { error: "Identity is not online" });
    return sendJson(res, 200, { publicKey });
  }
  if (req.method === "POST" && url.pathname === "/api/identities") {
    try {
      const body = await readJson(req);
      if (!validPublicKey(body.publicKey))
        return sendJson(res, 400, { error: "Invalid public key" });
      const id = publicKeyFingerprint(body.publicKey);
      identities.set(id, body.publicKey);
      return sendJson(res, 200, { id });
    } catch (error) {
      return sendJson(res, error.status || 400, { error: error.message });
    }
  }
  if (req.method === "POST" && url.pathname === "/api/pairings") {
    try {
      const body = await readJson(req);
      if (!validPublicKey(body.publicKey))
        return sendJson(res, 400, { error: "Invalid public key" });
      const code = createPairingCode();
      pairings.set(code, {
        ownerKey: body.publicKey,
        guestKey: null,
        expiresAt: Date.now() + PAIRING_TTL_MS,
      });
      return sendJson(res, 201, { code, expiresIn: PAIRING_TTL_MS / 1000 });
    } catch (error) {
      return sendJson(res, error.status || 400, { error: error.message });
    }
  }
  const pairingMatch = url.pathname.match(/^\/api\/pairings\/([A-Z2-9]{8})$/);
  if (pairingMatch && req.method === "GET") {
    const pairing = getPairing(pairingMatch[1]);
    if (!pairing)
      return sendJson(res, 404, { error: "Pairing code not found" });
    return sendJson(res, 200, { guestKey: pairing.guestKey });
  }
  if (pairingMatch && req.method === "PUT") {
    try {
      const pairing = getPairing(pairingMatch[1]);
      if (!pairing)
        return sendJson(res, 404, { error: "Pairing code not found" });
      const body = await readJson(req);
      if (
        !validPublicKey(body.publicKey) ||
        body.publicKey === pairing.ownerKey
      )
        return sendJson(res, 400, { error: "Invalid public key" });
      if (pairing.guestKey)
        return sendJson(res, 409, { error: "Pairing code has already been used" });
      pairing.guestKey = body.publicKey;
      return sendJson(res, 200, { ownerKey: pairing.ownerKey });
    } catch (error) {
      return sendJson(res, error.status || 400, { error: error.message });
    }
  }
  if (req.method === "POST" && url.pathname === "/api/messages") {
    try {
      const envelope = await readJson(req);
      if (!validEnvelope(envelope))
        return sendJson(res, 400, { error: "Invalid encrypted envelope" });
      acceptEnvelope(envelope);
      return sendJson(res, 202, { accepted: true });
    } catch (error) {
      return sendJson(res, error.status || 400, { error: error.message });
    }
  }
  return sendJson(res, 404, { error: "Not found" });
}

let server;
if (TLS_KEY_PATH && TLS_CERT_PATH) {
  server = https.createServer(
    {
      key: fs.readFileSync(TLS_KEY_PATH),
      cert: fs.readFileSync(TLS_CERT_PATH),
    },
    handleRequest,
  );
  console.log("TLS enabled; WebSockets use wss://");
} else {
  server = http.createServer(handleRequest);
  console.warn(
    "TLS disabled. Set TLS_KEY_PATH and TLS_CERT_PATH for HTTPS/WSS deployment.",
  );
}

const wss = new WebSocketServer({ server, maxPayload: MAX_BODY_BYTES });
wss.on("connection", (socket, request) => {
  if (rateLimited(request.socket.remoteAddress || "unknown")) {
    socket.close(1013, "Try again later");
    return;
  }
  let deviceId = null;
  socket.on("message", (raw) => {
    let data;
    try {
      data = JSON.parse(raw.toString());
    } catch {
      return socket.close(1003, "Invalid JSON");
    }
    if (
      data.type === "register" &&
      !deviceId &&
      typeof data.device === "string" &&
      ID_RE.test(data.device) &&
      validPublicKey(data.publicKey) &&
      publicKeyFingerprint(data.publicKey) === data.device
    ) {
      deviceId = data.device;
      identities.set(deviceId, data.publicKey);
      if (!clients.has(deviceId)) clients.set(deviceId, new Set());
      clients.get(deviceId).add(socket);
      socket.send(JSON.stringify({ type: "registered" }));
      deliverWebSocket(deviceId);
      return;
    }
    if (data.type === "send" && validEnvelope(data.envelope)) {
      acceptEnvelope(data.envelope);
      return socket.send(JSON.stringify({ type: "accepted" }));
    }
    socket.close(1008, "Invalid request");
  });
  socket.on("close", () => {
    if (!deviceId) return;
    const sockets = clients.get(deviceId);
    sockets.delete(socket);
    if (sockets.size === 0) {
      clients.delete(deviceId);
    }
  });
});

loadQueues();
loadPushSubscriptions();
setInterval(
  () => {
    for (const deviceId of queues.keys()) pruneQueue(deviceId);
    persistQueues();
  },
  60 * 60 * 1000,
).unref();
setInterval(() => {
  for (const [code, pairing] of pairings)
    if (pairing.expiresAt < Date.now()) pairings.delete(code);
}, 60 * 1000).unref();
setInterval(() => {
  const cutoff = Date.now() - RATE_LIMIT_WINDOW_MS;
  for (const [address, window] of requestWindows)
    if (window.startedAt < cutoff) requestWindows.delete(address);
}, RATE_LIMIT_WINDOW_MS).unref();
server.listen(PORT, "0.0.0.0", () =>
  console.log(`Tiny Chatter listening on ${PORT}`),
);
