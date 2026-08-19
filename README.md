# Tiny Chatter

An intentionally small emergency messenger. The browser generates and retains its ECDH identity, derives a per-contact AES-256-GCM key, and encrypts/decrypts all message text locally. The server persists only opaque `{ nonce, payload }` envelopes in a local file-backed queue and removes them after handing them to a recipient transport.

## Run locally

Requires Node.js 22 or newer.

```sh
npm install
PORT=8080 npm start
```

Open `http://localhost:8080/app`. The root URL is deliberately a harmless weather-card decoy. Local HTTP is for development only; deploy over HTTPS before exchanging real messages, because browser Web Crypto requires a secure context (except `localhost`) and pairing keys must be verified out-of-band.

## Raspberry Pi deployment

Place a valid TLS private key and certificate at `certs/privkey.pem` and `certs/fullchain.pem`, then run:

```sh
docker compose up -d --build
```

The ARM64-compatible `node:22-alpine` image listens on HTTPS/WSS port 443. Visit `https://your-host/app` and verify each contact's pasted public key by another trusted channel before messaging.

The Compose configuration attaches a named `tiny_chatter_data` volume to `/data`, so undelivered encrypted envelopes survive a container restart. The store is written atomically, has a 24-hour expiry, and contains no plaintext or private keys. The emergency wipe button clears the local IndexedDB identity, contacts, and history for the current browser profile.
