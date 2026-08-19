const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromBase64Url(value) {
  const padded =
    value.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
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
    fromBase64Url(publicKey),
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
    fromBase64Url(peerPublicKey),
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
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64Url(envelope.nonce) },
    await sharedKey(privateJwk, peerPublicKey),
    fromBase64Url(envelope.payload),
  );
  return decoder.decode(plaintext);
}
