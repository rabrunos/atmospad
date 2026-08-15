export const HOLYRICS_CONNECTIONS_STORAGE_KEY = "atmospad.holyrics.apiConnections.v2";
export const HOLYRICS_CONNECTION_V1_STORAGE_KEY = "atmospad.holyrics.apiConnection.v1";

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

function normalizeName(value) {
  return typeof value === "string" ? value.trim().slice(0, 80) : "";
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

function defaultConnectionName(hosts, lastSuccessfulHost = "") {
  return `Holyrics · ${lastSuccessfulHost || hosts[0] || "local"}`;
}

function createConnectionId(cryptoImpl = globalThis.crypto, now = Date.now()) {
  if (typeof cryptoImpl?.randomUUID === "function") return cryptoImpl.randomUUID();
  if (typeof cryptoImpl?.getRandomValues === "function") {
    const values = cryptoImpl.getRandomValues(new Uint32Array(2));
    return `holyrics-${now.toString(36)}-${values[0].toString(36)}${values[1].toString(36)}`;
  }
  return `holyrics-${now.toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function emptyCollection() {
  return { version: 2, lastSuccessfulConnectionId: "", connections: [] };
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

export function normalizeHolyricsConnectionV1(value) {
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

export function normalizeHolyricsConnectionProfile(value) {
  if (!value || typeof value !== "object") return null;
  const id = typeof value.id === "string" ? value.id.trim().slice(0, 120) : "";
  const hosts = normalizeHosts(value.hosts);
  const port = normalizePort(value.port);
  const token = typeof value.token === "string" ? value.token : "";
  if (!id || !hosts.length || !port || !token.trim()) return null;
  const candidateHost = normalizeHost(value.lastSuccessfulHost);
  const lastSuccessfulHost = hosts.includes(candidateHost) ? candidateHost : "";
  const lastSuccessfulAt = Number.isFinite(Number(value.lastSuccessfulAt))
    ? Math.max(0, Math.floor(Number(value.lastSuccessfulAt)))
    : 0;
  return {
    id,
    name: normalizeName(value.name) || defaultConnectionName(hosts, lastSuccessfulHost),
    hosts,
    lastSuccessfulHost,
    port,
    token,
    lastSuccessfulAt
  };
}

export function normalizeHolyricsConnections(value) {
  if (!value || value.version !== 2 || !Array.isArray(value.connections)) return null;
  const connections = [];
  const ids = new Set();
  const tokens = new Set();
  for (const item of value.connections) {
    const profile = normalizeHolyricsConnectionProfile(item);
    if (!profile || ids.has(profile.id) || tokens.has(profile.token)) continue;
    ids.add(profile.id);
    tokens.add(profile.token);
    connections.push(profile);
  }
  const requestedLastId = typeof value.lastSuccessfulConnectionId === "string"
    ? value.lastSuccessfulConnectionId
    : "";
  return {
    version: 2,
    lastSuccessfulConnectionId: ids.has(requestedLastId) ? requestedLastId : "",
    connections
  };
}

export function orderHolyricsConnections(collection) {
  const normalized = normalizeHolyricsConnections(collection) || emptyCollection();
  const lastId = normalized.lastSuccessfulConnectionId;
  return normalized.connections
    .map((connection, index) => ({ connection, index }))
    .sort((left, right) => {
      if (left.connection.id === lastId) return -1;
      if (right.connection.id === lastId) return 1;
      return right.connection.lastSuccessfulAt - left.connection.lastSuccessfulAt || left.index - right.index;
    })
    .map(item => item.connection);
}

export function upsertHolyricsConnection(collection, value, {
  cryptoImpl = globalThis.crypto,
  successfulHost = "",
  successfulAt = Date.now()
} = {}) {
  const current = normalizeHolyricsConnections(collection) || emptyCollection();
  const token = typeof value?.token === "string" ? value.token : "";
  const hosts = normalizeHosts(value?.hosts);
  const port = normalizePort(value?.port);
  if (!token.trim() || !hosts.length || !port) throw new HolyricsApiQrError("invalid-connection");

  const existingIndex = current.connections.findIndex(connection => connection.token === token);
  const existing = existingIndex >= 0 ? current.connections[existingIndex] : null;
  let id = existing?.id || (typeof value.id === "string" ? value.id.trim().slice(0, 120) : "");
  const existingIds = new Set(current.connections.map(connection => connection.id));
  if (!id || (!existing && existingIds.has(id))) {
    do {
      id = createConnectionId(cryptoImpl, successfulAt);
    } while (existingIds.has(id));
  }

  const normalizedSuccessfulHost = normalizeHost(successfulHost);
  const lastSuccessfulHost = hosts.includes(normalizedSuccessfulHost)
    ? normalizedSuccessfulHost
    : hosts.includes(existing?.lastSuccessfulHost)
      ? existing.lastSuccessfulHost
      : "";
  const profile = normalizeHolyricsConnectionProfile({
    id,
    name: existing?.name || normalizeName(value.name) || defaultConnectionName(hosts, lastSuccessfulHost),
    hosts,
    lastSuccessfulHost,
    port,
    token,
    lastSuccessfulAt: successfulHost ? successfulAt : existing?.lastSuccessfulAt || 0
  });
  if (!profile) throw new HolyricsApiQrError("invalid-connection");

  const connections = [...current.connections];
  if (existingIndex >= 0) connections[existingIndex] = profile;
  else connections.push(profile);
  return {
    version: 2,
    lastSuccessfulConnectionId: successfulHost ? profile.id : current.lastSuccessfulConnectionId,
    connections
  };
}

export function renameHolyricsConnection(collection, id, name) {
  const current = normalizeHolyricsConnections(collection) || emptyCollection();
  const normalizedName = normalizeName(name);
  if (!normalizedName) throw new HolyricsApiQrError("invalid-connection-name");
  let found = false;
  const connections = current.connections.map(connection => {
    if (connection.id !== id) return connection;
    found = true;
    return { ...connection, name: normalizedName };
  });
  if (!found) throw new HolyricsApiQrError("invalid-connection");
  return { ...current, connections };
}

export function removeHolyricsConnection(collection, id) {
  const current = normalizeHolyricsConnections(collection) || emptyCollection();
  const connections = current.connections.filter(connection => connection.id !== id);
  const lastSuccessfulConnectionId = current.lastSuccessfulConnectionId === id
    ? orderHolyricsConnections({ ...current, connections, lastSuccessfulConnectionId: "" })[0]?.id || ""
    : current.lastSuccessfulConnectionId;
  return { version: 2, lastSuccessfulConnectionId, connections };
}

function cleanupStorage(storage, { removeV1 = false } = {}) {
  try {
    if (removeV1) storage?.removeItem(HOLYRICS_CONNECTION_V1_STORAGE_KEY);
    for (const key of OBSOLETE_STORAGE_KEYS) storage?.removeItem(key);
  } catch {
    // Cleanup is best effort and must not affect pad playback or valid saved data.
  }
}

export function saveHolyricsConnections(collection, storage = globalThis.localStorage) {
  const normalized = normalizeHolyricsConnections(collection);
  if (!normalized) throw new HolyricsApiQrError("connection-storage");
  try {
    storage?.setItem(HOLYRICS_CONNECTIONS_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    throw new HolyricsApiQrError("connection-storage");
  }
  cleanupStorage(storage, { removeV1: true });
  return normalized;
}

export function loadHolyricsConnections(
  storage = globalThis.localStorage,
  cryptoImpl = globalThis.crypto,
  now = Date.now()
) {
  try {
    const savedV2 = normalizeHolyricsConnections(JSON.parse(storage?.getItem(HOLYRICS_CONNECTIONS_STORAGE_KEY) || "null"));
    if (savedV2) {
      cleanupStorage(storage, { removeV1: true });
      return savedV2;
    }
  } catch {
    // A malformed collection falls through to the recoverable v1 migration.
  }

  let savedV1 = null;
  try {
    savedV1 = normalizeHolyricsConnectionV1(JSON.parse(storage?.getItem(HOLYRICS_CONNECTION_V1_STORAGE_KEY) || "null"));
  } catch {
    // Malformed legacy data must not prevent the core app from starting.
  }
  if (!savedV1) {
    cleanupStorage(storage);
    return emptyCollection();
  }

  const id = createConnectionId(cryptoImpl, now);
  const migrated = {
    version: 2,
    lastSuccessfulConnectionId: id,
    connections: [{
      id,
      name: defaultConnectionName(savedV1.hosts, savedV1.lastSuccessfulHost),
      hosts: savedV1.hosts,
      lastSuccessfulHost: savedV1.lastSuccessfulHost,
      port: savedV1.port,
      token: savedV1.token,
      lastSuccessfulAt: 0
    }]
  };
  try {
    return saveHolyricsConnections(migrated, storage);
  } catch {
    return migrated;
  }
}
