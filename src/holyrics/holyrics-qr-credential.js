const QR_CREDENTIAL_STORAGE_KEY = "atmospad.holyrics.qrCredential.v1";
const CREDENTIAL_VERSION = 1;
const CRYPTO_DOMAIN = "AtmosPad/Holyrics/QR-Credential/v1";
const SECURITY_PATTERN = /^[0-9a-f]{32}$/i;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export class HolyricsQrCredentialError extends Error {
  constructor(kind) {
    super(kind);
    this.name = "HolyricsQrCredentialError";
    this.kind = kind;
  }
}

function requireCrypto(cryptoImpl) {
  if (!cryptoImpl?.subtle || typeof cryptoImpl.getRandomValues !== "function") {
    throw new HolyricsQrCredentialError("crypto-unavailable");
  }
}

function bytesToBase64(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value) {
  try {
    const binary = atob(value);
    return Uint8Array.from(binary, character => character.charCodeAt(0));
  } catch {
    throw new HolyricsQrCredentialError("invalid-credential");
  }
}

function normalizeRecord(record) {
  if (!record || record.version !== CREDENTIAL_VERSION) return null;
  if (typeof record.iv !== "string" || typeof record.ciphertext !== "string") return null;

  try {
    const iv = base64ToBytes(record.iv);
    const ciphertext = base64ToBytes(record.ciphertext);
    if (iv.byteLength !== 12 || ciphertext.byteLength <= 16) return null;
  } catch {
    return null;
  }

  return {
    version: CREDENTIAL_VERSION,
    iv: record.iv,
    ciphertext: record.ciphertext
  };
}

async function deriveKey(security, cryptoImpl) {
  requireCrypto(cryptoImpl);
  const material = encoder.encode(`${CRYPTO_DOMAIN}\0${security}`);
  const digest = await cryptoImpl.subtle.digest("SHA-256", material);
  return cryptoImpl.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export function parseHolyricsQrPayload(rawValue) {
  let value;
  try {
    value = JSON.parse(String(rawValue));
  } catch {
    throw new HolyricsQrCredentialError("invalid-holyrics-qr");
  }

  if (
    !value
    || Array.isArray(value)
    || typeof value !== "object"
    || typeof value.security !== "string"
    || !SECURITY_PATTERN.test(value.security)
  ) {
    throw new HolyricsQrCredentialError("invalid-holyrics-qr");
  }

  return value.security.toLowerCase();
}

export async function encryptHolyricsToken(token, security, cryptoImpl = globalThis.crypto) {
  const plaintext = String(token || "");
  if (!plaintext) throw new HolyricsQrCredentialError("missing-token");
  if (!SECURITY_PATTERN.test(String(security || ""))) {
    throw new HolyricsQrCredentialError("invalid-holyrics-qr");
  }

  const key = await deriveKey(String(security).toLowerCase(), cryptoImpl);
  const iv = cryptoImpl.getRandomValues(new Uint8Array(12));
  const ciphertext = await cryptoImpl.subtle.encrypt({
    name: "AES-GCM",
    iv,
    additionalData: encoder.encode(CRYPTO_DOMAIN)
  }, key, encoder.encode(plaintext));

  return {
    version: CREDENTIAL_VERSION,
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(ciphertext))
  };
}

export async function decryptHolyricsToken(record, security, cryptoImpl = globalThis.crypto) {
  const normalized = normalizeRecord(record);
  if (!normalized) throw new HolyricsQrCredentialError("invalid-credential");
  if (!SECURITY_PATTERN.test(String(security || ""))) {
    throw new HolyricsQrCredentialError("invalid-holyrics-qr");
  }

  try {
    const key = await deriveKey(String(security).toLowerCase(), cryptoImpl);
    const plaintext = await cryptoImpl.subtle.decrypt({
      name: "AES-GCM",
      iv: base64ToBytes(normalized.iv),
      additionalData: encoder.encode(CRYPTO_DOMAIN)
    }, key, base64ToBytes(normalized.ciphertext));
    return decoder.decode(plaintext);
  } catch (error) {
    if (error?.kind === "crypto-unavailable") throw error;
    throw new HolyricsQrCredentialError("qr-mismatch");
  }
}

export function loadHolyricsQrCredential(storage = globalThis.localStorage) {
  try {
    return normalizeRecord(JSON.parse(storage.getItem(QR_CREDENTIAL_STORAGE_KEY) || "null"));
  } catch {
    return null;
  }
}

export function saveHolyricsQrCredential(record, storage = globalThis.localStorage) {
  const normalized = normalizeRecord(record);
  if (!normalized) throw new HolyricsQrCredentialError("invalid-credential");

  try {
    storage.setItem(QR_CREDENTIAL_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    throw new HolyricsQrCredentialError("credential-storage");
  }
}

export function forgetHolyricsQrCredential(storage = globalThis.localStorage) {
  try {
    storage.removeItem(QR_CREDENTIAL_STORAGE_KEY);
  } catch {
    throw new HolyricsQrCredentialError("credential-storage");
  }
}
