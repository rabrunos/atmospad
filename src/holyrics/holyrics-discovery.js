// Browser-only, best-effort discovery of a previously paired Holyrics host after DHCP changes.
// The browser cannot determine the current LAN subnet: only saved RFC1918 IPv4 /24s are considered.
const MAX_SUBNETS = 2;
const MAX_CANDIDATES = 508;
const PROBE_BATCH_SIZE = 8;
const PROBE_TIMEOUT_MS = 1200;
const DISCOVERY_BUDGET_MS = 45000;
const MAX_AUTH_ATTEMPTS = 4;

function privateIpv4(input) {
  const value = String(input || "").trim();
  if (!/^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/.test(value)) return null;
  const octets = value.split(".").map(Number);
  const [first, second, , last] = octets;
  if (octets.some(value => value > 255) || last === 0 || last === 255) return null;
  if (first === 10 || (first === 172 && second >= 16 && second <= 31)
      || (first === 192 && second === 168)) return octets;
  return null;
}

export function getHolyricsDiscoveryCandidates(hosts, excludedHosts = []) {
  const exclusions = new Set(excludedHosts);
  const prefixes = new Map();
  for (const host of Array.isArray(hosts) ? hosts : []) {
    const octets = privateIpv4(host);
    if (!octets) continue;
    const prefix = octets.slice(0, 3).join(".");
    if (!prefixes.has(prefix) && prefixes.size < MAX_SUBNETS) prefixes.set(prefix, octets[3]);
  }

  const result = [];
  for (const [prefix, previousLastOctet] of prefixes) {
    // Nearby addresses first: DHCP leases often move only a few positions.
    const suffixes = Array.from({ length: 254 }, (_, index) => index + 1)
      .sort((left, right) => Math.abs(left - previousLastOctet) - Math.abs(right - previousLastOctet)
        || left - right);
    for (const suffix of suffixes) {
      const host = `${prefix}.${suffix}`;
      if (!exclusions.has(host)) result.push(host);
      if (result.length >= MAX_CANDIDATES) return result;
    }
  }
  return result;
}

function canceledError() {
  const error = new Error("canceled");
  error.kind = "canceled";
  return error;
}

function validAuthChallenge(payload) {
  if (payload?.status !== "ok") return false;
  const fields = [payload?.data?.sid, payload?.data?.nonce];
  return fields.every(value => (typeof value === "string" || typeof value === "number")
    && String(value).length > 0 && String(value).length <= 256);
}

export async function probeHolyricsHost(host, port, {
  fetchImpl = globalThis.fetch?.bind(globalThis),
  signal,
  timeoutMs = PROBE_TIMEOUT_MS
} = {}) {
  if (!privateIpv4(host) || !Number.isInteger(Number(port)) || Number(port) < 1
      || Number(port) > 65535 || typeof fetchImpl !== "function") return false;
  if (signal?.aborted) throw canceledError();

  const controller = new AbortController();
  const onCancel = () => controller.abort();
  signal?.addEventListener("abort", onCancel, { once: true });
  const timeout = setTimeout(() => controller.abort(), Math.max(1, timeoutMs));
  try {
    // No stored token or derived authentication proof is sent during discovery.
    const response = await fetchImpl(`http://${host}:${port}/api/Auth`, {
      method: "POST",
      mode: "cors",
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      targetAddressSpace: "local",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      signal: controller.signal
    });
    if (!response.ok) return false;
    return validAuthChallenge(await response.json());
  } catch {
    if (signal?.aborted) throw canceledError();
    // Timeouts, CORS, blocked local-network permissions, and unreachable hosts are misses.
    return false;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", onCancel);
  }
}

export async function discoverHolyricsConnection({
  hosts,
  excludedHosts = [],
  port,
  verifyHost,
  signal,
  probe = probeHolyricsHost,
  now = Date.now,
  budgetMs = DISCOVERY_BUDGET_MS,
  probeTimeoutMs = PROBE_TIMEOUT_MS
} = {}) {
  if (typeof verifyHost !== "function") throw new TypeError("verifyHost is required");
  const candidates = getHolyricsDiscoveryCandidates(hosts, excludedHosts);
  const deadline = now() + budgetMs;
  let authenticationAttempts = 0;

  for (let offset = 0; offset < candidates.length && now() < deadline; offset += PROBE_BATCH_SIZE) {
    if (signal?.aborted) throw canceledError();
    const timeoutMs = Math.min(probeTimeoutMs, deadline - now());
    if (timeoutMs <= 0) break;
    const batch = candidates.slice(offset, offset + PROBE_BATCH_SIZE);
    const responses = await Promise.all(batch.map(async host => {
      try {
        return await probe(host, port, { signal, timeoutMs }) ? host : null;
      } catch {
        if (signal?.aborted) throw canceledError();
        return null;
      }
    }));

    for (const host of responses) {
      if (signal?.aborted) throw canceledError();
      if (!host || now() >= deadline) continue;
      authenticationAttempts += 1;
      // A challenge is not proof of identity; only full API authentication/read can verify it.
      try {
        const connection = await verifyHost(host);
        if (signal?.aborted) throw canceledError();
        if (connection) return connection;
      } catch (error) {
        if (signal?.aborted) throw canceledError();
        // Another Holyrics instance on the LAN may not accept this saved token.
      }
      if (authenticationAttempts >= MAX_AUTH_ATTEMPTS) return null;
    }
  }
  if (signal?.aborted) throw canceledError();
  return null;
}
