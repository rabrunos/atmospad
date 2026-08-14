const CONNECTION_STORAGE_KEY = "atmospad.holyrics.apiConnection.v1";
const OBSOLETE_STORAGE_KEYS = [
  "atmospad.holyrics.connection",
  "atmospad.holyrics.qrCredential.v1"
];

export class HolyricsApiQrError extends Error {
  constructor(kind) {
    super(kind);
    this.name = "HolyricsApiQrError";
    this.kind = kind;
  }
}

function normalizeHost(value) {
  const host = String(value || "").trim();
  if (!host || host.length > 253 || /[\s/?#@]/.test(host) || /^\w+:\/\//.test(host)) return "";

  try {
    const parsed = new URL(`http://${host}`);
    if (!parsed.hostname || parsed.port || parsed.username || parsed.password) return "";
    return parsed.hostname;
  } catch {
    return "";
  }
}

function normalizeHosts(values) {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.filter(value => typeof value === "string").map(normalizeHost).filter(Boolean))];
}

function normalizePort(value) {
  const port = Number(value);
  return Number.isInteger(port) && port >= 1 && port <= 65535 ? port : 0;
}

function isPrivateHost(host) {
  const value = String(host || "").toLowerCase().replace(/^\[|\]$/g, "");
  return value === "localhost"
    || /^127\./.test(value)
    || /^10\./.test(value)
    || /^192\.168\./.test(value)
    || /^172\.(1[6-9]|2\d|3[01])\./.test(value)
    || value === "::1"
    || /^f[cd][0-9a-f]{2}:/i.test(value)
    || /^fe[89ab][0-9a-f]:/i.test(value);
}

export function orderHolyricsHosts(hosts, lastSuccessfulHost = "") {
  const normalized = normalizeHosts(hosts);
  const last = normalizeHost(lastSuccessfulHost);
  return [
    ...(last && normalized.includes(last) ? [last] : []),
    ...normalized.filter(host => host !== last && isPrivateHost(host)),
    ...normalized.filter(host => host !== last && !isPrivateHost(host))
  ];
}

export function parseHolyricsApiQr(rawValue) {
  let value;
  try {
    value = JSON.parse(String(rawValue || ""));
  } catch {
    throw new HolyricsApiQrError("invalid-api-qr");
  }

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new HolyricsApiQrError("invalid-api-qr");
  }
  if (Object.hasOwn(value, "security") && !Object.hasOwn(value, "token")) {
    throw new HolyricsApiQrError("mobile-app-qr");
  }
  if (typeof value.enabled !== "boolean") throw new HolyricsApiQrError("invalid-api-qr");
  if (!value.enabled) throw new HolyricsApiQrError("api-server-disabled");

  if (!Array.isArray(value.ips) || !value.ips.length || value.ips.some(host => typeof host !== "string" || !normalizeHost(host))) {
    throw new HolyricsApiQrError("invalid-api-qr");
  }
  const hosts = normalizeHosts(value.ips);
  const port = typeof value.port === "number" ? normalizePort(value.port) : 0;
  const token = typeof value.token === "string" ? value.token : "";
  if (!hosts.length || !port || !token.trim()) throw new HolyricsApiQrError("invalid-api-qr");

  return { enabled: true, hosts, port, token };
}

export function normalizeHolyricsConnection(value) {
  if (!value || value.version !== 1) return null;
  const hosts = normalizeHosts(value.hosts);
  const port = normalizePort(value.port);
  const token = typeof value.token === "string" ? value.token : "";
  if (!hosts.length || !port || !token.trim()) return null;
  const lastSuccessfulHost = normalizeHost(value.lastSuccessfulHost);
  return {
    version: 1,
    hosts,
    lastSuccessfulHost: hosts.includes(lastSuccessfulHost) ? lastSuccessfulHost : "",
    port,
    token
  };
}

export function loadHolyricsConnection(storage = globalThis.localStorage) {
  try {
    return normalizeHolyricsConnection(JSON.parse(storage?.getItem(CONNECTION_STORAGE_KEY) || "null"));
  } catch {
    return null;
  }
}

export function saveHolyricsConnection(value, storage = globalThis.localStorage) {
  const normalized = normalizeHolyricsConnection(value);
  if (!normalized) throw new HolyricsApiQrError("connection-storage");
  try {
    storage?.setItem(CONNECTION_STORAGE_KEY, JSON.stringify(normalized));
    for (const key of OBSOLETE_STORAGE_KEYS) storage?.removeItem(key);
    return normalized;
  } catch {
    throw new HolyricsApiQrError("connection-storage");
  }
}

export function forgetHolyricsConnection(storage = globalThis.localStorage) {
  try {
    storage?.removeItem(CONNECTION_STORAGE_KEY);
    for (const key of OBSOLETE_STORAGE_KEYS) storage?.removeItem(key);
  } catch {
    throw new HolyricsApiQrError("connection-storage");
  }
}

export function removeObsoleteHolyricsCredentials(storage = globalThis.localStorage) {
  try {
    for (const key of OBSOLETE_STORAGE_KEYS) storage?.removeItem(key);
  } catch {
    // Cleanup is best effort; it must never block the pad player.
  }
}
