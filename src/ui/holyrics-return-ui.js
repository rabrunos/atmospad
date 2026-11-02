import { createHolyricsQrScanner } from "../browser/holyrics-qr-scanner.js";
import { discoverHolyricsConnection } from "../holyrics/holyrics-discovery.js";
import { MAX_LYRICS_FONT_STEP, MIN_LYRICS_FONT_STEP } from "../config/defaults.js";
import {
  loadHolyricsConnections,
  orderHolyricsConnections,
  orderHolyricsHosts,
  parseHolyricsApiQr,
  removeHolyricsConnection,
  renameHolyricsConnection,
  saveHolyricsConnections,
  upsertHolyricsConnection
} from "../holyrics/holyrics-api-qr.js";
import { createHolyricsClient } from "../holyrics/holyrics-client.js";
import { t } from "../i18n/index.js";

const FONT_STEP_REM = 0.16;
const MIN_FITTED_FONT_PX = 10;
// Defensive ceiling for corrupt/extreme layouts; normal A+ availability is measured below it.
const MAX_MEASURED_FONT_PX = 512;
const FIT_SAFETY_PX = 1;
const FONT_GROWTH_TOLERANCE_PX = 0.1;
const DISCOVERY_HOST_TIMEOUT_MS = 2500;
const RECONNECT_DISCOVERY_FAILURES = 2;
const AUTO_RETRY_MIN_DELAY_MS = 30000;
const AUTO_RETRY_MAX_DELAY_MS = 180000;

const PROBE_TYPOGRAPHY_PROPERTIES = [
  "direction",
  "fontFamily",
  "fontFeatureSettings",
  "fontKerning",
  "fontOpticalSizing",
  "fontStretch",
  "fontStyle",
  "fontVariant",
  "fontVariantLigatures",
  "fontVariationSettings",
  "fontWeight",
  "tabSize",
  "textOrientation",
  "textRendering",
  "textTransform",
  "wordSpacing",
  "writingMode"
];

const ERROR_KEYS = {
  "invalid-address": "holyrics.errors.invalidAddress",
  "missing-token": "holyrics.errors.missingToken",
  "crypto-unavailable": "holyrics.errors.cryptoUnavailable",
  permission: "holyrics.errors.permission",
  authentication: "holyrics.errors.authentication",
  timeout: "holyrics.errors.timeout",
  network: "holyrics.errors.network",
  http: "holyrics.errors.network",
  "invalid-response": "holyrics.errors.invalidResponse",
  api: "holyrics.errors.api",
  "invalid-api-qr": "holyrics.errors.invalidApiQr",
  "mobile-app-qr": "holyrics.errors.mobileAppQr",
  "api-server-disabled": "holyrics.errors.apiServerDisabled",
  "qr-unsupported": "holyrics.errors.qrUnsupported",
  "insecure-context": "holyrics.errors.insecureContext",
  "camera-denied": "holyrics.errors.cameraDenied",
  "camera-unavailable": "holyrics.errors.cameraUnavailable",
  "camera-error": "holyrics.errors.cameraError",
  "connection-storage": "holyrics.errors.connectionStorage",
  "invalid-connection-name": "holyrics.errors.invalidConnectionName",
  "scanner-active": "holyrics.errors.cameraError"
};

export function findLargestFittingLyricsFont(preferredSize, fits, minimumSize = MIN_FITTED_FONT_PX) {
  if (fits(preferredSize)) return preferredSize;
  const floorSize = Math.min(preferredSize, minimumSize);
  if (!fits(floorSize)) return floorSize;

  let smallestFit = floorSize;
  let largestOverflow = preferredSize;
  for (let index = 0; index < 12; index += 1) {
    const candidate = (smallestFit + largestOverflow) / 2;
    if (fits(candidate)) smallestFit = candidate;
    else largestOverflow = candidate;
  }
  return Math.floor(smallestFit * 100) / 100;
}

export function findLargestSafeLyricsFont(fits, {
  minimumSize = MIN_FITTED_FONT_PX,
  initialSize = 64,
  maximumSize = MAX_MEASURED_FONT_PX
} = {}) {
  const minimum = Math.max(1, Number(minimumSize) || MIN_FITTED_FONT_PX);
  const maximum = Math.max(minimum, Number(maximumSize) || MAX_MEASURED_FONT_PX);
  if (!fits(minimum)) return minimum;

  let largestFit = minimum;
  let smallestOverflow = Math.min(maximum, Math.max(minimum + 1, Number(initialSize) || 64));
  if (fits(smallestOverflow)) {
    largestFit = smallestOverflow;
    while (largestFit < maximum) {
      smallestOverflow = Math.min(maximum, Math.max(largestFit + 1, largestFit * 1.5));
      if (!fits(smallestOverflow)) break;
      largestFit = smallestOverflow;
    }
    if (largestFit >= maximum) return maximum;
  }

  return findLargestFittingLyricsFont(smallestOverflow, fits, largestFit);
}

export function resolveLyricsFontSizing({
  preferredSize,
  nextPreferredSize,
  fits,
  minimumSize = MIN_FITTED_FONT_PX,
  maximumSize = MAX_MEASURED_FONT_PX
}) {
  const safeMaximum = findLargestSafeLyricsFont(fits, {
    minimumSize,
    initialSize: Math.max(preferredSize, nextPreferredSize),
    maximumSize
  });
  const effectiveSize = Math.min(preferredSize, safeMaximum);
  const nextEffectiveSize = Math.min(nextPreferredSize, safeMaximum);
  return {
    safeMaximum,
    effectiveSize,
    canIncrease: nextEffectiveSize > effectiveSize + FONT_GROWTH_TOLERANCE_PX
  };
}

function createTimeoutError() {
  const error = new Error("timeout");
  error.kind = "timeout";
  return error;
}

export function createHolyricsReturnController({
  dom,
  closeMenus,
  getShowPadsInLyrics,
  getLyricsFontStep,
  onLyricsFontStepChange,
  requestPersistentStorage = () => {},
  confirmAction = message => globalThis.confirm(message),
  createClient = createHolyricsClient,
  createScanner = createHolyricsQrScanner,
  discoverConnection = discoverHolyricsConnection
}) {
  const client = createClient();
  let scanner = null;
  let mode = "setup";
  let setupView = "qr";
  let lyricsMode = false;
  let setupMessageKey = "";
  let setupMessageIsError = false;
  let managerMessageKey = "";
  let managerMessageIsError = false;
  let managerOpen = false;
  let renamingConnectionId = "";
  let connectionState = "idle";
  let presentation = null;
  let connections = { version: 2, lastSuccessfulConnectionId: "", connections: [] };
  let activeConnectionId = "";
  let initialized = false;
  let qrSupported = false;
  let qrSupportResolved = false;
  let qrSupportReason = "";
  let connectAttempt = 0;
  let discoveryController = null;
  let recoveringConnection = false;
  let consecutiveNetworkFailures = 0;
  let autoRetryTimer = 0;
  let autoRetryDelay = AUTO_RETRY_MIN_DELAY_MS;
  let fitFrame = 0;
  let resizeObserver = null;
  let lyricsMeasureProbe = null;

  function setSetupMessage(key = "", isError = false) {
    setupMessageKey = key;
    setupMessageIsError = Boolean(key && isError);
  }

  function setManagerMessage(key = "", isError = false) {
    managerMessageKey = key;
    managerMessageIsError = Boolean(key && isError);
  }

  function createLyricsMeasureProbe() {
    const probe = document.createElement("div");
    probe.setAttribute("aria-hidden", "true");
    probe.style.position = "fixed";
    probe.style.left = "-100000px";
    probe.style.top = "0";
    probe.style.visibility = "hidden";
    probe.style.pointerEvents = "none";
    probe.style.width = "max-content";
    probe.style.maxWidth = "none";
    probe.style.height = "auto";
    probe.style.margin = "0";
    probe.style.padding = "0";
    probe.style.border = "0";
    probe.style.boxSizing = "content-box";
    probe.style.whiteSpace = "pre";
    probe.style.overflow = "visible";
    document.body.append(probe);
    return probe;
  }

  function proportionalTypographyValue(value, fontSize, unit) {
    if (value === "normal") return value;
    const pixels = Number.parseFloat(value);
    if (!Number.isFinite(pixels) || fontSize <= 0) return value;
    const ratio = Math.round((pixels / fontSize) * 100000) / 100000;
    return `${ratio}${unit}`;
  }

  function syncLyricsMeasureProbe(lyricsStyle) {
    if (!lyricsMeasureProbe) return;
    for (const property of PROBE_TYPOGRAPHY_PROPERTIES) {
      lyricsMeasureProbe.style[property] = lyricsStyle[property];
    }
    const computedFontSize = Number.parseFloat(lyricsStyle.fontSize);
    lyricsMeasureProbe.style.lineHeight = proportionalTypographyValue(
      lyricsStyle.lineHeight,
      computedFontSize,
      ""
    );
    lyricsMeasureProbe.style.letterSpacing = proportionalTypographyValue(
      lyricsStyle.letterSpacing,
      computedFontSize,
      "em"
    );
    lyricsMeasureProbe.style.whiteSpace = "pre";
    lyricsMeasureProbe.textContent = dom.holyricsLyrics.textContent;
  }

  function currentSlideUsableArea() {
    const style = getComputedStyle(dom.holyricsCurrentSlide);
    const horizontalPadding = (Number.parseFloat(style.paddingLeft) || 0)
      + (Number.parseFloat(style.paddingRight) || 0);
    const verticalPadding = (Number.parseFloat(style.paddingTop) || 0)
      + (Number.parseFloat(style.paddingBottom) || 0);
    return {
      width: Math.max(0, dom.holyricsCurrentSlide.clientWidth - horizontalPadding),
      height: Math.max(0, dom.holyricsCurrentSlide.clientHeight - verticalPadding)
    };
  }

  function measureIntrinsicLyrics(fontSize) {
    lyricsMeasureProbe.style.fontSize = `${fontSize}px`;
    const rect = lyricsMeasureProbe.getBoundingClientRect();
    return { width: rect.width, height: rect.height };
  }

  function normalizeFontStep(value) {
    const step = Math.round(Number(value) || 0);
    return Math.max(MIN_LYRICS_FONT_STEP, Math.min(MAX_LYRICS_FONT_STEP, step));
  }

  function preferredFontSize(baseSize, step) {
    const rootSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    return Math.max(MIN_FITTED_FONT_PX, baseSize + step * FONT_STEP_REM * rootSize);
  }

  function fitLyricsToViewport() {
    fitFrame = 0;
    dom.holyricsLyrics.style.removeProperty("font-size");
    dom.holyricsFontIncrease.disabled = true;
    if (!lyricsMeasureProbe || !lyricsMode || mode !== "connected" || managerOpen || dom.holyricsLyrics.hidden) return;
    if (dom.holyricsCurrentSlide.clientHeight <= 0 || dom.holyricsCurrentSlide.clientWidth <= 0) return;

    const lyricsStyle = getComputedStyle(dom.holyricsLyrics);
    const baseSize = Number.parseFloat(lyricsStyle.fontSize);
    if (!Number.isFinite(baseSize) || baseSize <= 0) return;
    syncLyricsMeasureProbe(lyricsStyle);
    const usableArea = currentSlideUsableArea();
    if (usableArea.width <= FIT_SAFETY_PX || usableArea.height <= FIT_SAFETY_PX) return;
    const fits = fontSize => {
      const measured = measureIntrinsicLyrics(fontSize);
      return measured.width <= usableArea.width - FIT_SAFETY_PX
        && measured.height <= usableArea.height - FIT_SAFETY_PX;
    };
    const step = normalizeFontStep(getLyricsFontStep?.());
    const preferredSize = preferredFontSize(baseSize, step);
    const nextPreferredSize = preferredFontSize(baseSize, Math.min(MAX_LYRICS_FONT_STEP, step + 1));
    const sizing = resolveLyricsFontSizing({
      preferredSize,
      nextPreferredSize,
      fits
    });
    dom.holyricsLyrics.style.fontSize = `${sizing.effectiveSize}px`;
    dom.holyricsFontIncrease.disabled = step >= MAX_LYRICS_FONT_STEP || !sizing.canIncrease;
  }

  function scheduleLyricsFit() {
    if (fitFrame) return;
    fitFrame = requestAnimationFrame(fitLyricsToViewport);
  }

  function refreshLayout() {
    dom.body?.classList.toggle("lyrics-pads-hidden", lyricsMode && !getShowPadsInLyrics());
    const step = normalizeFontStep(getLyricsFontStep?.());
    dom.holyricsFontDecrease.disabled = step <= MIN_LYRICS_FONT_STEP;
    dom.holyricsFontIncrease.disabled = true;
    scheduleLyricsFit();
  }

  function renderMode() {
    const connected = mode === "connected";
    const scanning = mode === "scanning";
    const connecting = mode === "connecting";
    const manual = setupView === "manual";
    dom.body.classList.toggle("holyrics-connected", connected && lyricsMode && !managerOpen);
    dom.body.classList.toggle("holyrics-manager-open", lyricsMode && managerOpen);
    dom.holyricsForm.hidden = connected || managerOpen;
    dom.holyricsReturn.hidden = !connected || managerOpen;
    dom.holyricsConnectionsManager.hidden = !managerOpen;
    dom.holyricsQrSetup.hidden = connected || manual;
    dom.holyricsConnectionFields.hidden = connected || !manual;
    dom.holyricsFormActions.hidden = connected || !manual;
    dom.holyricsScanner.hidden = !scanning;
    dom.holyricsOpenCameraButton.hidden = scanning;
    dom.holyricsOpenCameraButton.disabled = connecting || !qrSupported;
    dom.holyricsManualModeButton.disabled = connecting;
    dom.holyricsConnectButton.disabled = connecting;
    dom.holyricsConnectButton.textContent = t(connecting ? "holyrics.connecting" : "holyrics.connect");
    dom.holyricsManageConnectionsButton.hidden = connections.connections.length === 0;
    dom.holyricsManageConnectionsButton.disabled = connecting;
    dom.holyricsManagerCloseButton.disabled = connecting;
    dom.holyricsManagerAddQrButton.disabled = connecting;
    dom.holyricsManagerAddManualButton.disabled = connecting;
    dom.holyricsQrSupport.hidden = !(qrSupportResolved && !qrSupported && !manual);
    dom.holyricsQrSupport.textContent = dom.holyricsQrSupport.hidden
      ? ""
      : t(ERROR_KEYS[qrSupportReason] || "holyrics.errors.qrUnsupported");
  }

  function renderSetupMessage() {
    dom.holyricsSetupMessage.textContent = setupMessageKey ? t(setupMessageKey) : "";
    dom.holyricsSetupMessage.classList.toggle("error", setupMessageIsError);
  }

  function renderConnectionState() {
    const reconnecting = connectionState === "reconnecting" || connectionState === "discovering";
    const storageWarning = connectionState === "storage-warning";
    dom.holyricsConnectionStatus.textContent = t(storageWarning
      ? "holyrics.errors.connectionStorage"
      : connectionState === "discovering"
        ? "holyrics.discoveringLocalNetwork"
        : reconnecting
          ? "holyrics.reconnecting"
          : "holyrics.connected");
    dom.holyricsConnectionStatus.classList.toggle("reconnecting", reconnecting);
    dom.holyricsConnectionStatus.classList.toggle("storage-warning", storageWarning);
  }

  function renderPresentation() {
    const connectionLost = connectionState === "reconnecting" || connectionState === "discovering";
    const hasText = !connectionLost && presentation && !presentation.empty;
    const hasNextLine = hasText && Boolean(presentation.nextLine);
    dom.holyricsPresentationName.textContent = connectionLost ? "" : presentation?.name || "";
    dom.holyricsSlideIndicator.textContent = !connectionLost && presentation?.slideNumber
      ? t("holyrics.slideIndicator", {
        current: presentation.slideNumber,
        total: presentation.totalSlides || "?"
      })
      : "";
    dom.holyricsLyrics.textContent = hasText ? presentation.text : "";
    dom.holyricsLyrics.hidden = !hasText;
    dom.holyricsEmpty.hidden = hasText;
    dom.holyricsEmpty.textContent = t(connectionLost ? "holyrics.connectionLost" : "holyrics.noPresentation");
    dom.holyricsNextLine.textContent = hasNextLine ? presentation.nextLine : "";
    dom.holyricsNextPreview.hidden = !hasNextLine;
    scheduleLyricsFit();
  }

  function makeManagerButton(labelKey, className, handler) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = t(labelKey);
    button.disabled = mode === "connecting";
    button.addEventListener("click", handler);
    return button;
  }

  function renderRenameForm(profile, row) {
    const form = document.createElement("form");
    form.className = "holyrics-rename-form";
    const input = document.createElement("input");
    input.type = "text";
    input.maxLength = 80;
    input.value = profile.name;
    input.setAttribute("aria-label", t("holyrics.connectionName"));
    const save = document.createElement("button");
    save.type = "submit";
    save.className = "holyrics-row-action";
    save.textContent = t("holyrics.saveName");
    const cancel = makeManagerButton("common.cancel", "holyrics-row-action", () => {
      renamingConnectionId = "";
      renderManager();
    });
    form.append(input, save, cancel);
    form.addEventListener("submit", event => {
      event.preventDefault();
      renameProfile(profile.id, input.value);
    });
    row.append(form);
    requestAnimationFrame(() => input.focus());
  }

  function renderManager() {
    dom.holyricsConnectionsList.replaceChildren();
    const ordered = orderHolyricsConnections(connections);
    for (const profile of ordered) {
      const row = document.createElement("article");
      row.className = "holyrics-connection-row";
      row.classList.toggle("active", profile.id === activeConnectionId);
      if (profile.id === renamingConnectionId) {
        renderRenameForm(profile, row);
        dom.holyricsConnectionsList.append(row);
        continue;
      }

      const connectButton = document.createElement("button");
      connectButton.type = "button";
      connectButton.className = "holyrics-profile-connect";
      connectButton.disabled = mode === "connecting";
      const name = document.createElement("strong");
      name.className = "holyrics-profile-name";
      name.textContent = profile.name;
      const address = document.createElement("span");
      address.className = "holyrics-profile-address";
      address.textContent = `${profile.lastSuccessfulHost || profile.hosts[0]}:${profile.port}`;
      connectButton.append(name, address);
      connectButton.setAttribute("aria-label", t("holyrics.connectSavedConnection", { name: profile.name }));
      connectButton.addEventListener("click", () => connectSavedProfile(profile.id));

      const actions = document.createElement("div");
      actions.className = "holyrics-profile-actions";
      if (profile.id === activeConnectionId) {
        const active = document.createElement("span");
        active.className = "holyrics-profile-active";
        active.textContent = `✓ ${t("holyrics.activeConnection")}`;
        actions.append(active);
      }
      actions.append(
        makeManagerButton("holyrics.renameConnection", "holyrics-row-action", () => {
          renamingConnectionId = profile.id;
          setManagerMessage();
          renderManager();
        }),
        makeManagerButton("holyrics.deleteConnection", "holyrics-row-action danger", () => deleteProfile(profile.id))
      );
      row.append(connectButton, actions);
      dom.holyricsConnectionsList.append(row);
    }

    if (!ordered.length) {
      const empty = document.createElement("p");
      empty.className = "holyrics-manager-empty";
      empty.textContent = t("holyrics.noSavedConnections");
      dom.holyricsConnectionsList.append(empty);
    }
    dom.holyricsManagerMessage.textContent = managerMessageKey ? t(managerMessageKey) : "";
    dom.holyricsManagerMessage.classList.toggle("error", managerMessageIsError);
  }

  function render() {
    dom.brandText.textContent = lyricsMode ? t("holyrics.title") : "AtmosPad";
    dom.holyricsPanel.hidden = !lyricsMode;
    dom.body.classList.toggle("lyrics-mode", lyricsMode);
    dom.holyricsButton.classList.toggle("active", lyricsMode);
    dom.holyricsButton.setAttribute("aria-expanded", String(lyricsMode));
    dom.holyricsButton.setAttribute("aria-pressed", String(lyricsMode));
    dom.holyricsButton.setAttribute("aria-label", t(lyricsMode ? "holyrics.exitMode" : "holyrics.enterMode"));
    renderMode();
    renderSetupMessage();
    renderConnectionState();
    renderPresentation();
    if (managerOpen) renderManager();
    refreshLayout();
  }

  function cancelAutoRetry() {
    window.clearTimeout(autoRetryTimer);
    autoRetryTimer = 0;
  }

  function scheduleAutoRetry() {
    if (!lyricsMode || managerOpen || !connections.connections.length) return;
    cancelAutoRetry();
    const delay = autoRetryDelay;
    autoRetryDelay = Math.min(AUTO_RETRY_MAX_DELAY_MS, autoRetryDelay * 2);
    autoRetryTimer = window.setTimeout(() => {
      autoRetryTimer = 0;
      if (lyricsMode && mode === "setup" && !managerOpen) void autoConnect();
    }, delay);
  }

  function beginConnectionAttempt() {
    cancelAutoRetry();
    connectAttempt += 1;
    discoveryController?.abort();
    discoveryController = null;
    return connectAttempt;
  }

  function handlers() {
    return {
      onConnectionChange(nextState) {
        if (nextState === "connected") consecutiveNetworkFailures = 0;
        connectionState = nextState;
        renderConnectionState();
        renderPresentation();
      },
      onPresentation(nextPresentation) {
        presentation = nextPresentation;
        renderPresentation();
      },
      onTemporaryError(error) {
        if (!["network", "timeout", "http", "invalid-response"].includes(error?.kind)) {
          consecutiveNetworkFailures = 0;
          return;
        }
        consecutiveNetworkFailures += 1;
        if (consecutiveNetworkFailures >= RECONNECT_DISCOVERY_FAILURES
          && lyricsMode && mode === "connected" && !managerOpen && !recoveringConnection
          && activeConnectionId) {
          void recoverActiveConnection();
        }
      }
    };
  }

  async function connectHost(config, host, attempt, discoveryTimeout = 0) {
    let deadlineTimer = 0;
    let deadlineReached = false;
    if (discoveryTimeout > 0) {
      deadlineTimer = window.setTimeout(() => {
        if (attempt !== connectAttempt) return;
        deadlineReached = true;
        client.disconnect();
      }, discoveryTimeout);
    }
    try {
      return await client.connect({ host, port: config.port, token: config.token }, handlers());
    } catch (error) {
      if (deadlineReached) throw createTimeoutError();
      throw error;
    } finally {
      window.clearTimeout(deadlineTimer);
    }
  }

  function finishConnection(config, connection, attempt) {
    if (attempt !== connectAttempt) return null;
    cancelAutoRetry();
    autoRetryDelay = AUTO_RETRY_MIN_DELAY_MS;
    const existing = connections.connections.find(profile => profile.token === config.token);
    const hosts = [...new Set([...(existing?.hosts || []), ...config.hosts, connection.host])];
    const updatedConnections = upsertHolyricsConnection(connections, { ...config, hosts }, {
      successfulHost: connection.host,
      successfulAt: Date.now()
    });
    let storageWarning = false;
    try {
      connections = saveHolyricsConnections(updatedConnections);
      Promise.resolve(requestPersistentStorage()).catch(() => {});
    } catch {
      connections = updatedConnections;
      storageWarning = true;
    }
    const activeProfile = connections.connections.find(profile => profile.token === config.token);
    activeConnectionId = activeProfile?.id || "";
    dom.holyricsHost.value = connection.host;
    dom.holyricsPort.value = String(connection.port);
    dom.holyricsToken.value = "";
    mode = "connected";
    managerOpen = false;
    renamingConnectionId = "";
    consecutiveNetworkFailures = 0;
    connectionState = storageWarning ? "storage-warning" : "connected";
    setSetupMessage();
    setManagerMessage();
    render();
    return activeProfile;
  }

  async function connectConfiguration(config, {
    attempt = beginConnectionAttempt(),
    discoveryTimeout = 0,
    allowDiscovery = false,
    skipKnownHosts = false
  } = {}) {
    let lastError = null;
    const hosts = orderHolyricsHosts(config.hosts, config.lastSuccessfulHost);
    if (!skipKnownHosts) {
      for (const host of hosts) {
        if (attempt !== connectAttempt) return null;
        try {
          const connection = await connectHost(config, host, attempt, discoveryTimeout);
          return finishConnection(config, connection, attempt);
        } catch (error) {
          lastError = error;
        }
      }
    }

    if (allowDiscovery && attempt === connectAttempt) {
      const controller = new AbortController();
      discoveryController = controller;
      if (mode === "connecting") {
        if (managerOpen) {
          setManagerMessage("holyrics.discoveringLocalNetwork");
          renderManager();
        } else {
          setSetupMessage("holyrics.discoveringLocalNetwork");
          renderSetupMessage();
        }
      } else if (mode === "connected") {
        connectionState = "discovering";
        renderConnectionState();
        renderPresentation();
      }
      try {
        const connection = await discoverConnection({
          hosts,
          excludedHosts: hosts,
          port: config.port,
          signal: controller.signal,
          verifyHost: async host => {
            if (attempt !== connectAttempt || controller.signal.aborted) return null;
            try {
              return await connectHost(config, host, attempt, DISCOVERY_HOST_TIMEOUT_MS);
            } catch (error) {
              lastError = error;
              return null;
            }
          }
        });
        if (attempt !== connectAttempt || controller.signal.aborted) return null;
        if (connection) return finishConnection(config, connection, attempt);
      } finally {
        if (discoveryController === controller) discoveryController = null;
      }
    }
    if (attempt !== connectAttempt) return null;
    throw lastError || createTimeoutError();
  }

  async function recoverActiveConnection() {
    if (recoveringConnection || mode !== "connected" || !lyricsMode || managerOpen) return;
    const profile = connections.connections.find(item => item.id === activeConnectionId);
    if (!profile) return;
    recoveringConnection = true;
    const attempt = beginConnectionAttempt();
    client.disconnect();
    connectionState = "reconnecting";
    renderConnectionState();
    renderPresentation();
    try {
      await connectConfiguration(profile, {
        attempt,
        discoveryTimeout: DISCOVERY_HOST_TIMEOUT_MS,
        allowDiscovery: true
      });
    } catch (error) {
      if (attempt === connectAttempt) showSetupError(error, "holyrics.errors.autoRecoveryFailed", true);
    } finally {
      recoveringConnection = false;
    }
  }

  function showSetupError(error, fallbackKey = "", retryAutomatically = false) {
    client.disconnect();
    mode = "setup";
    connectionState = "idle";
    activeConnectionId = "";
    presentation = null;
    setupView = "qr";
    managerOpen = false;
    setSetupMessage(fallbackKey || ERROR_KEYS[error?.kind] || "holyrics.errors.network", true);
    render();
    if (retryAutomatically) scheduleAutoRetry();
  }

  async function autoConnect() {
    const profiles = orderHolyricsConnections(connections);
    if (!profiles.length || mode !== "setup") return;
    const attempt = beginConnectionAttempt();
    mode = "connecting";
    setupView = "qr";
    setSetupMessage("holyrics.connectingSavedConnections");
    render();
    let lastError = null;

    // Try every saved address first; do not hold up a working profile to scan another LAN.
    for (const profile of profiles) {
      if (attempt !== connectAttempt) return;
      try {
        const connected = await connectConfiguration(profile, {
          attempt,
          discoveryTimeout: DISCOVERY_HOST_TIMEOUT_MS
        });
        if (connected) return;
      } catch (error) {
        lastError = error;
      }
    }

    // Only after known candidates fail, discover within each saved profile's private /24.
    for (const profile of profiles) {
      if (attempt !== connectAttempt) return;
      try {
        const connected = await connectConfiguration(profile, {
          attempt,
          allowDiscovery: true,
          skipKnownHosts: true
        });
        if (connected) return;
      } catch (error) {
        lastError = error;
      }
    }
    if (attempt === connectAttempt) {
      showSetupError(lastError, "holyrics.errors.noSavedConnectionResponded", true);
    }
  }

  async function startQrScan() {
    if (mode !== "setup" || !qrSupported) return;
    mode = "scanning";
    setSetupMessage();
    render();
    try {
      const rawValue = await scanner.scan();
      const qrConnection = parseHolyricsApiQr(rawValue);
      mode = "connecting";
      setSetupMessage("holyrics.connectingQrAddresses");
      render();
      try {
        await connectConfiguration({ ...qrConnection, lastSuccessfulHost: "" });
      } catch (error) {
        showSetupError(error, "holyrics.errors.qrAddressesFailed");
      }
    } catch (error) {
      if (error?.kind === "canceled") {
        mode = "setup";
        render();
        return;
      }
      showSetupError(error);
    }
  }

  async function connectManual() {
    if (mode !== "setup" || setupView !== "manual") return;
    const token = dom.holyricsToken.value;
    mode = "connecting";
    setSetupMessage();
    render();
    try {
      await connectConfiguration({
        hosts: [dom.holyricsHost.value],
        lastSuccessfulHost: dom.holyricsHost.value,
        port: dom.holyricsPort.value,
        token
      });
    } catch (error) {
      mode = "setup";
      setupView = "manual";
      connectionState = "idle";
      presentation = null;
      setSetupMessage(ERROR_KEYS[error?.kind] || "holyrics.errors.network", true);
      render();
    }
  }

  async function connectSavedProfile(id) {
    const profile = connections.connections.find(item => item.id === id);
    if (!profile || mode === "connecting") return;
    const attempt = beginConnectionAttempt();
    mode = "connecting";
    connectionState = "idle";
    activeConnectionId = "";
    presentation = null;
    setManagerMessage("holyrics.connectingSavedConnection");
    render();
    try {
      await connectConfiguration(profile, {
        attempt,
        discoveryTimeout: DISCOVERY_HOST_TIMEOUT_MS,
        allowDiscovery: true
      });
    } catch (error) {
      if (attempt !== connectAttempt) return;
      client.disconnect();
      mode = "setup";
      managerOpen = true;
      setManagerMessage(ERROR_KEYS[error?.kind] || "holyrics.errors.savedProfileFailed", true);
      render();
    }
  }

  function showManualSetup() {
    cancelAutoRetry();
    scanner?.cancel();
    mode = "setup";
    setupView = "manual";
    managerOpen = false;
    setSetupMessage();
    render();
    dom.holyricsHost.focus();
  }

  function showQrSetup() {
    cancelAutoRetry();
    scanner?.cancel();
    mode = "setup";
    setupView = "qr";
    managerOpen = false;
    setSetupMessage();
    render();
  }

  function beginAddConnection(view) {
    beginConnectionAttempt();
    scanner?.cancel();
    client.disconnect();
    mode = "setup";
    setupView = view;
    managerOpen = false;
    activeConnectionId = "";
    connectionState = "idle";
    presentation = null;
    setSetupMessage();
    setManagerMessage();
    render();
    if (view === "manual") dom.holyricsHost.focus();
  }

  function openManager() {
    cancelAutoRetry();
    if (recoveringConnection) {
      beginConnectionAttempt();
      client.disconnect();
      mode = "setup";
      connectionState = "idle";
      activeConnectionId = "";
      presentation = null;
    }
    managerOpen = true;
    renamingConnectionId = "";
    setManagerMessage();
    render();
  }

  function closeManager() {
    managerOpen = false;
    renamingConnectionId = "";
    setManagerMessage();
    render();
  }

  function renameProfile(id, name) {
    try {
      const updated = renameHolyricsConnection(connections, id, name);
      connections = saveHolyricsConnections(updated);
      renamingConnectionId = "";
      setManagerMessage();
    } catch (error) {
      setManagerMessage(ERROR_KEYS[error?.kind] || "holyrics.errors.connectionStorage", true);
    }
    renderManager();
  }

  function deleteProfile(id) {
    const profile = connections.connections.find(item => item.id === id);
    if (!profile || !confirmAction(t("holyrics.removeConnectionConfirm"))) return;
    try {
      const updated = removeHolyricsConnection(connections, id);
      connections = saveHolyricsConnections(updated);
      renamingConnectionId = "";
      setManagerMessage();
      if (id === activeConnectionId) {
        beginConnectionAttempt();
        client.disconnect();
        activeConnectionId = "";
        connectionState = "idle";
        presentation = null;
        mode = "setup";
        managerOpen = connections.connections.length > 0;
        setupView = "qr";
      }
    } catch (error) {
      setManagerMessage(ERROR_KEYS[error?.kind] || "holyrics.errors.connectionStorage", true);
    }
    render();
  }

  function changeFont(delta) {
    if (delta > 0 && dom.holyricsFontIncrease.disabled) return;
    const current = normalizeFontStep(getLyricsFontStep?.());
    const next = Math.max(MIN_LYRICS_FONT_STEP, Math.min(MAX_LYRICS_FONT_STEP, current + delta));
    if (next !== current) onLyricsFontStepChange?.(next);
    refreshLayout();
  }

  function setLyricsMode(enabled) {
    lyricsMode = Boolean(enabled);
    if (!lyricsMode) {
      cancelAutoRetry();
      if (mode === "scanning") scanner?.cancel();
      if (mode === "connecting" || recoveringConnection) {
        beginConnectionAttempt();
        client.disconnect();
        mode = "setup";
        connectionState = "idle";
        activeConnectionId = "";
        presentation = null;
        setSetupMessage();
      }
      managerOpen = false;
      renamingConnectionId = "";
    }
    render();
    if (lyricsMode && mode === "setup" && connections.connections.length) {
      void autoConnect();
    } else if (lyricsMode && mode === "connected" && connectionState === "reconnecting") {
      void recoverActiveConnection();
    }
  }

  function handleNetworkOnline() {
    if (!lyricsMode || managerOpen) return;
    if (mode === "setup" && connections.connections.length) {
      void autoConnect();
    } else if (mode === "connected" && connectionState === "reconnecting") {
      void recoverActiveConnection();
    }
  }

  async function resolveQrSupport() {
    try {
      const support = await scanner.support();
      qrSupported = support.supported;
      qrSupportReason = support.reason;
    } catch {
      qrSupported = false;
      qrSupportReason = "qr-unsupported";
    }
    qrSupportResolved = true;
    render();
  }

  function init() {
    if (initialized) return;
    initialized = true;
    connections = loadHolyricsConnections();
    const lastProfile = orderHolyricsConnections(connections)[0];
    if (lastProfile) {
      dom.holyricsHost.value = lastProfile.lastSuccessfulHost || lastProfile.hosts[0];
      dom.holyricsPort.value = String(lastProfile.port);
    }
    scanner = createScanner({ videoElement: dom.holyricsQrVideo });
    lyricsMeasureProbe = createLyricsMeasureProbe();
    if (typeof ResizeObserver === "function") {
      resizeObserver = new ResizeObserver(scheduleLyricsFit);
      resizeObserver.observe(dom.holyricsCurrentSlide);
    }
    window.addEventListener("resize", scheduleLyricsFit);
    window.addEventListener("orientationchange", scheduleLyricsFit);
    window.addEventListener("online", handleNetworkOnline);
    Promise.resolve(document.fonts?.ready)
      .then(() => lyricsMeasureProbe && scheduleLyricsFit())
      .catch(() => {});
    render();
    resolveQrSupport();
    dom.holyricsButton.addEventListener("click", event => {
      event.stopPropagation();
      closeMenus();
      setLyricsMode(!lyricsMode);
    });
    dom.holyricsForm.addEventListener("submit", event => {
      event.preventDefault();
      connectManual();
    });
    dom.holyricsOpenCameraButton.addEventListener("click", startQrScan);
    dom.holyricsManualModeButton.addEventListener("click", showManualSetup);
    dom.holyricsUseQrButton.addEventListener("click", showQrSetup);
    dom.holyricsQrCancelButton.addEventListener("click", () => scanner.cancel());
    dom.holyricsManageConnectionsButton.addEventListener("click", openManager);
    dom.holyricsChangeConnectionButton.addEventListener("click", openManager);
    dom.holyricsManagerCloseButton.addEventListener("click", closeManager);
    dom.holyricsManagerAddQrButton.addEventListener("click", () => beginAddConnection("qr"));
    dom.holyricsManagerAddManualButton.addEventListener("click", () => beginAddConnection("manual"));
    dom.holyricsFontDecrease.addEventListener("click", () => changeFont(-1));
    dom.holyricsFontIncrease.addEventListener("click", () => changeFont(1));
    window.addEventListener("beforeunload", destroy);
  }

  function refreshLocalizedUi() {
    if (initialized) render();
  }

  function destroy() {
    beginConnectionAttempt();
    if (fitFrame) cancelAnimationFrame(fitFrame);
    fitFrame = 0;
    resizeObserver?.disconnect();
    resizeObserver = null;
    lyricsMeasureProbe?.remove();
    lyricsMeasureProbe = null;
    window.removeEventListener("resize", scheduleLyricsFit);
    window.removeEventListener("orientationchange", scheduleLyricsFit);
    window.removeEventListener("online", handleNetworkOnline);
    scanner?.destroy();
    client.disconnect();
  }

  return { destroy, init, refreshLayout, refreshLocalizedUi };
}
