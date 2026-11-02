const AUTH_ACTION = "Auth";
const CURRENT_PRESENTATION_ACTION = "GetCurrentPresentation";
const CURRENT_PRESENTATION_BODY = {
  include_slides: true,
  include_slide_comment: false,
  include_slide_preview: false
};
const HIDDEN_SLIDE_TYPES = new Set(["blank", "black", "wallpaper"]);

export class HolyricsClientError extends Error {
  constructor(kind) {
    super(kind);
    this.name = "HolyricsClientError";
    this.kind = kind;
  }
}

function normalizeHost(input) {
  let value = String(input || "").trim();
  value = value.replace(/^https?:\/\//i, "").replace(/\/$/, "");

  if (!value || /[\/?#@]/.test(value)) {
    throw new HolyricsClientError("invalid-address");
  }

  let parsed;
  try {
    parsed = new URL(`http://${value}`);
  } catch {
    throw new HolyricsClientError("invalid-address");
  }

  if (!parsed.hostname || parsed.port || parsed.username || parsed.password) {
    throw new HolyricsClientError("invalid-address");
  }

  return parsed.hostname;
}

function normalizePort(input) {
  const port = Number(input);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new HolyricsClientError("invalid-address");
  }
  return port;
}

function isLoopbackHost(value) {
  const host = String(value || "").toLowerCase();
  return host === "localhost"
    || host.endsWith(".localhost")
    || /^127(?:\.\d{1,3}){3}$/.test(host)
    || host === "[::1]"
    || host === "::1";
}

function errorText(error) {
  if (typeof error === "string") return error.toLowerCase();
  try {
    return JSON.stringify(error || {}).toLowerCase();
  } catch {
    return "";
  }
}

function classifyApiError(error) {
  const value = errorText(error);
  if (/invalid.*(token|sid|session|dtoken)|expired.*session/.test(value)) return "authentication";
  if (/unauthori[sz]ed|permission|not allowed|forbidden|\b401\b|\b403\b/.test(value)) return "permission";
  return "api";
}

async function sha256(value) {
  if (!globalThis.crypto?.subtle) throw new HolyricsClientError("crypto-unavailable");
  const bytes = new TextEncoder().encode(value);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

function normalizePresentation(data) {
  if (!data || typeof data !== "object") {
    return { empty: true, name: "", slideNumber: 0, totalSlides: 0, text: "", nextLine: "" };
  }

  const name = typeof data.name === "string" ? data.name.trim() : "";
  const slideNumber = Number(data.slide_number) || 0;
  const totalSlides = Number(data.total_slides) || 0;
  const slideType = String(data.slide_type || "").toLowerCase();

  if (HIDDEN_SLIDE_TYPES.has(slideType)) {
    return { empty: true, name, slideNumber, totalSlides, text: "", nextLine: "" };
  }

  const slides = Array.isArray(data.slides) ? data.slides : [];
  const slideIndex = slides.findIndex(item => Number(item?.number) === slideNumber);
  const slide = slideIndex >= 0 ? slides[slideIndex] : null;
  const nextSlide = slideIndex >= 0 ? slides[slideIndex + 1] : null;
  const rawText = typeof slide?.text === "string" ? slide.text : "";
  const text = rawText.trim() ? rawText : "";
  const nextLine = typeof nextSlide?.text === "string"
    ? nextSlide.text.split(/\r?\n/).map(line => line.trim()).find(Boolean) || ""
    : "";

  return {
    empty: !text,
    name,
    slideNumber,
    totalSlides,
    text,
    nextLine: text ? nextLine : ""
  };
}

function presentationFingerprint(presentation) {
  return JSON.stringify([
    presentation.empty,
    presentation.name,
    presentation.slideNumber,
    presentation.totalSlides,
    presentation.text,
    presentation.nextLine
  ]);
}

export function createHolyricsClient({
  fetchImpl = globalThis.fetch?.bind(globalThis),
  pollInterval = 750,
  retryInterval = 2000,
  requestTimeout = 6000
} = {}) {
  let baseUrl = "";
  let host = "";
  let port = 8091;
  let token = "";
  let sid = "";
  let nonce = "";
  let rid = 0;
  let pollTimer = 0;
  let activeController = null;
  let running = false;
  let connectionState = "idle";
  let lastFingerprint = "";
  let handlers = {};
  let connectGeneration = 0;

  if (!fetchImpl) throw new HolyricsClientError("fetch-unavailable");

  function setConnectionState(nextState) {
    if (connectionState === nextState) return;
    connectionState = nextState;
    handlers.onConnectionChange?.(nextState);
  }

  function assertCurrent(generation) {
    if (generation !== connectGeneration) throw new HolyricsClientError("canceled");
  }

  async function post(action, body, query = {}) {
    const bodyText = JSON.stringify(body);
    const url = new URL(`/api/${action}`, baseUrl);
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, String(value));

    const controller = new AbortController();
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, requestTimeout);
    activeController = controller;

    let response;
    try {
      const options = {
        method: "POST",
        mode: "cors",
        credentials: "omit",
        cache: "no-store",
        referrerPolicy: "no-referrer",
        headers: { "Content-Type": "application/json" },
        body: bodyText,
        signal: controller.signal
      };
      if (!isLoopbackHost(host)) options.targetAddressSpace = "local";
      response = await fetchImpl(url.href, options);
    } catch (error) {
      if (controller.signal.aborted && !timedOut) throw new HolyricsClientError("canceled");
      throw new HolyricsClientError(timedOut ? "timeout" : "network");
    } finally {
      clearTimeout(timeoutId);
      if (activeController === controller) activeController = null;
    }

    if (!response.ok) {
      throw new HolyricsClientError(response.status === 401 || response.status === 403 ? "permission" : "http");
    }

    let payload;
    try {
      payload = await response.json();
    } catch {
      throw new HolyricsClientError("invalid-response");
    }

    if (payload?.status !== "ok") {
      throw new HolyricsClientError(classifyApiError(payload?.error));
    }

    return payload;
  }

  async function authenticateSession(generation = connectGeneration) {
    const challenge = await post(AUTH_ACTION, {});
    assertCurrent(generation);
    const nextSid = String(challenge?.data?.sid || "");
    const nextNonce = String(challenge?.data?.nonce || "");
    if (!nextSid || !nextNonce) throw new HolyricsClientError("invalid-response");

    const dtoken = await sha256(`${nextNonce}:0:${token}:auth`);
    assertCurrent(generation);
    await post(AUTH_ACTION, {}, { sid: nextSid, rid: 0, dtoken });
    assertCurrent(generation);
    sid = nextSid;
    nonce = nextNonce;
    rid = 0;
  }

  async function requestCurrentPresentation(allowReauthentication = true, generation = connectGeneration) {
    assertCurrent(generation);
    const bodyText = JSON.stringify(CURRENT_PRESENTATION_BODY);
    const nextRid = rid + 1;
    const dtoken = await sha256(`${nonce}:${nextRid}:${token}:${bodyText}`);
    assertCurrent(generation);
    rid = nextRid;

    try {
      const payload = await post(CURRENT_PRESENTATION_ACTION, CURRENT_PRESENTATION_BODY, {
        sid,
        rid: nextRid,
        dtoken
      });
      assertCurrent(generation);
      return normalizePresentation(payload.data);
    } catch (error) {
      if (allowReauthentication && error?.kind === "authentication") {
        await authenticateSession(generation);
        return requestCurrentPresentation(false, generation);
      }
      throw error;
    }
  }

  function emitPresentation(presentation) {
    const fingerprint = presentationFingerprint(presentation);
    if (fingerprint === lastFingerprint) return;
    lastFingerprint = fingerprint;
    handlers.onPresentation?.(presentation);
  }

  function schedulePoll(delay) {
    clearTimeout(pollTimer);
    if (!running) return;
    pollTimer = setTimeout(poll, delay);
  }

  async function poll() {
    if (!running) return;
    const generation = connectGeneration;
    try {
      const presentation = await requestCurrentPresentation(true, generation);
      if (!running || generation !== connectGeneration) return;
      setConnectionState("connected");
      emitPresentation(presentation);
      schedulePoll(pollInterval);
    } catch (error) {
      if (!running || generation !== connectGeneration || error?.kind === "canceled") return;
      lastFingerprint = "";
      setConnectionState("reconnecting");
      handlers.onTemporaryError?.(error);
      schedulePoll(retryInterval);
    }
  }

  async function connect(config, nextHandlers = {}) {
    disconnect();
    const generation = connectGeneration;
    handlers = nextHandlers;

    try {
      host = normalizeHost(config.host);
      port = normalizePort(config.port);
      token = String(config.token || "");
      if (!token) throw new HolyricsClientError("missing-token");
      baseUrl = `http://${host}:${port}`;
      await authenticateSession(generation);
      assertCurrent(generation);
      const initialPresentation = await requestCurrentPresentation(true, generation);
      assertCurrent(generation);
      running = true;
      setConnectionState("connected");
      emitPresentation(initialPresentation);
      schedulePoll(pollInterval);
      return { host, port };
    } catch (error) {
      // A stale attempt may finish after a new one has started. Never tear down the new session.
      if (generation === connectGeneration) disconnect();
      throw error;
    }
  }

  function disconnect() {
    connectGeneration += 1;
    running = false;
    clearTimeout(pollTimer);
    pollTimer = 0;
    activeController?.abort();
    activeController = null;
    baseUrl = "";
    token = "";
    sid = "";
    nonce = "";
    rid = 0;
    lastFingerprint = "";
    handlers = {};
    connectionState = "idle";
  }

  return { connect, disconnect };
}
