const encoder = new TextEncoder();
const decoder = new TextDecoder();
const BASE64URL_RE = /^[A-Za-z0-9_-]+$/;
const P256_PUBLIC_KEY_LENGTH = 65;
const AES_GCM_NONCE_LENGTH = 12;
const AES_GCM_TAG_LENGTH = 16;
const MAX_CIPHERTEXT_BYTES = 9_000;

function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromBase64Url(value, name = "value") {
  if (typeof value !== "string" || !BASE64URL_RE.test(value)) {
    throw new TypeError(`${name} must be base64url-encoded`);
  }
  const padded =
    value.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - (value.length % 4)) % 4);
  try {
    const binary = atob(padded);
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  } catch {
    throw new TypeError(`${name} must be base64url-encoded`);
  }
}

function publicKeyBytes(publicKey) {
  const bytes = fromBase64Url(publicKey, "public key");
  if (bytes.length !== P256_PUBLIC_KEY_LENGTH || bytes[0] !== 4) {
    throw new TypeError("public key is not an uncompressed P-256 key");
  }
  return bytes;
}

function envelopeBytes(envelope) {
  if (!envelope || typeof envelope !== "object") {
    throw new TypeError("encrypted envelope is required");
  }
  const nonce = fromBase64Url(envelope.nonce, "nonce");
  const payload = fromBase64Url(envelope.payload, "payload");
  if (nonce.length !== AES_GCM_NONCE_LENGTH) {
    throw new TypeError("nonce must be 12 bytes");
  }
  if (
    payload.length < AES_GCM_TAG_LENGTH ||
    payload.length > MAX_CIPHERTEXT_BYTES
  ) {
    throw new TypeError("payload has an invalid length");
  }
  return { nonce, payload };
}

export async function createIdentity() {
  const pair = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveKey"],
  );
  return {
    publicKey: toBase64Url(
      new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)),
    ),
    privateJwk: await crypto.subtle.exportKey("jwk", pair.privateKey),
  };
}

export async function fingerprint(publicKey) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    publicKeyBytes(publicKey),
  );
  return toBase64Url(new Uint8Array(digest));
}

async function sharedKey(privateJwk, peerPublicKey) {
  const privateKey = await crypto.subtle.importKey(
    "jwk",
    privateJwk,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    ["deriveKey"],
  );
  const publicKey = await crypto.subtle.importKey(
    "raw",
    publicKeyBytes(peerPublicKey),
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  return crypto.subtle.deriveKey(
    { name: "ECDH", public: publicKey },
    privateKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function encrypt(privateJwk, peerPublicKey, plaintext) {
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce },
    await sharedKey(privateJwk, peerPublicKey),
    encoder.encode(plaintext),
  );
  return {
    nonce: toBase64Url(nonce),
    payload: toBase64Url(new Uint8Array(ciphertext)),
  };
}

export async function decrypt(privateJwk, peerPublicKey, envelope) {
  const { nonce, payload } = envelopeBytes(envelope);
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: nonce },
    await sharedKey(privateJwk, peerPublicKey),
    payload,
  );
  return decoder.decode(plaintext);
}
