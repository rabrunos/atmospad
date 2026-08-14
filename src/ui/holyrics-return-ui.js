import { createHolyricsQrScanner } from "../browser/holyrics-qr-scanner.js";
import {
  forgetHolyricsConnection,
  loadHolyricsConnection,
  orderHolyricsHosts,
  parseHolyricsApiQr,
  removeObsoleteHolyricsCredentials,
  saveHolyricsConnection
} from "../holyrics/holyrics-api-qr.js";
import { createHolyricsClient } from "../holyrics/holyrics-client.js";
import { t } from "../i18n/index.js";

const MIN_FONT_STEP = -3;
const MAX_FONT_STEP = 4;
const MIN_FITTED_FONT_PX = 10;
const FIT_TOLERANCE_PX = 1;

export function findLargestFittingLyricsFont(preferredSize, fits, minimumSize = MIN_FITTED_FONT_PX) {
  if (fits(preferredSize)) return preferredSize;

  const floorSize = Math.min(preferredSize, minimumSize);
  if (!fits(floorSize)) return floorSize;

  let smallestFit = floorSize;
  let largestOverflow = preferredSize;
  for (let index = 0; index < 9; index += 1) {
    const candidate = (smallestFit + largestOverflow) / 2;
    if (fits(candidate)) smallestFit = candidate;
    else largestOverflow = candidate;
  }
  return Math.floor(smallestFit * 100) / 100;
}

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
  "scanner-active": "holyrics.errors.cameraError"
};

export function createHolyricsReturnController({
  dom,
  closeMenus,
  getShowPadsInLyrics,
  getLyricsFontStep,
  onLyricsFontStepChange,
  requestPersistentStorage = () => {},
  createClient = createHolyricsClient,
  createScanner = createHolyricsQrScanner
}) {
  const client = createClient();
  let scanner = null;
  let mode = "setup";
  let setupView = "qr";
  let lyricsMode = false;
  let setupMessageKey = "";
  let setupMessageIsError = false;
  let connectionState = "idle";
  let presentation = null;
  let savedConnection = null;
  let initialized = false;
  let qrSupported = false;
  let qrSupportResolved = false;
  let qrSupportReason = "";
  let connectAttempt = 0;
  let fitFrame = 0;
  let resizeObserver = null;

  function setSetupMessage(key = "", isError = false) {
    setupMessageKey = key;
    setupMessageIsError = Boolean(key && isError);
  }

  function lyricsFitAt(fontSize) {
    dom.holyricsLyrics.style.fontSize = `${fontSize}px`;
    return dom.holyricsLyrics.scrollHeight <= dom.holyricsCurrentSlide.clientHeight + FIT_TOLERANCE_PX
      && dom.holyricsLyrics.scrollWidth <= dom.holyricsCurrentSlide.clientWidth + FIT_TOLERANCE_PX;
  }

  function fitLyricsToViewport() {
    fitFrame = 0;
    dom.holyricsLyrics.style.removeProperty("font-size");
    if (!lyricsMode || mode !== "connected" || dom.holyricsLyrics.hidden) return;

    const availableHeight = dom.holyricsCurrentSlide.clientHeight;
    const availableWidth = dom.holyricsCurrentSlide.clientWidth;
    if (availableHeight <= 0 || availableWidth <= 0) return;

    const preferredSize = Number.parseFloat(getComputedStyle(dom.holyricsLyrics).fontSize);
    if (!Number.isFinite(preferredSize) || preferredSize <= 0) return;
    const fittedSize = findLargestFittingLyricsFont(preferredSize, lyricsFitAt);
    dom.holyricsLyrics.style.fontSize = `${fittedSize}px`;
  }

  function scheduleLyricsFit() {
    if (fitFrame) return;
    fitFrame = requestAnimationFrame(fitLyricsToViewport);
  }

  function refreshLayout() {
    dom.body?.classList.toggle("lyrics-pads-hidden", lyricsMode && !getShowPadsInLyrics());
    const step = Math.max(MIN_FONT_STEP, Math.min(MAX_FONT_STEP, Number(getLyricsFontStep?.()) || 0));
    dom.body?.style.setProperty("--lyrics-font-adjust", `${step * 0.16}rem`);
    dom.body?.style.setProperty("--lyrics-next-font-adjust", `${step * 0.09}rem`);
    if (dom.holyricsFontDecrease) dom.holyricsFontDecrease.disabled = step <= MIN_FONT_STEP;
    if (dom.holyricsFontIncrease) dom.holyricsFontIncrease.disabled = step >= MAX_FONT_STEP;
    scheduleLyricsFit();
  }

  function renderMode() {
    const connected = mode === "connected";
    const scanning = mode === "scanning";
    const connecting = mode === "connecting";
    const manual = setupView === "manual";
    dom.body.classList.toggle("holyrics-connected", connected && lyricsMode);
    dom.holyricsForm.hidden = connected;
    dom.holyricsReturn.hidden = !connected;
    dom.holyricsQrSetup.hidden = connected || manual;
    dom.holyricsConnectionFields.hidden = connected || !manual;
    dom.holyricsFormActions.hidden = connected || !manual;
    dom.holyricsScanner.hidden = !scanning;
    dom.holyricsOpenCameraButton.hidden = scanning;
    dom.holyricsOpenCameraButton.disabled = connecting || !qrSupported;
    dom.holyricsManualModeButton.disabled = connecting;
    dom.holyricsConnectButton.disabled = connecting;
    dom.holyricsConnectButton.textContent = t(connecting ? "holyrics.connecting" : "holyrics.connect");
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
    const reconnecting = connectionState === "reconnecting";
    const storageWarning = connectionState === "storage-warning";
    dom.holyricsConnectionStatus.textContent = t(storageWarning
      ? "holyrics.errors.connectionStorage"
      : reconnecting
        ? "holyrics.reconnecting"
        : "holyrics.connected");
    dom.holyricsConnectionStatus.classList.toggle("reconnecting", reconnecting);
    dom.holyricsConnectionStatus.classList.toggle("storage-warning", storageWarning);
  }

  function renderPresentation() {
    const connectionLost = connectionState === "reconnecting";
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

  function render() {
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
    refreshLayout();
  }

  function handlers() {
    return {
      onConnectionChange(nextState) {
        connectionState = nextState;
        renderConnectionState();
        renderPresentation();
      },
      onPresentation(nextPresentation) {
        presentation = nextPresentation;
        renderPresentation();
      }
    };
  }

  async function connectCandidates(config, { persist = true } = {}) {
    const attempt = ++connectAttempt;
    let lastError = null;
    const hosts = orderHolyricsHosts(config.hosts, config.lastSuccessfulHost);
    for (const host of hosts) {
      if (attempt !== connectAttempt) return null;
      try {
        const connection = await client.connect({
          host,
          port: config.port,
          token: config.token
        }, handlers());
        if (attempt !== connectAttempt) {
          client.disconnect();
          return null;
        }
        const record = {
          version: 1,
          hosts,
          lastSuccessfulHost: connection.host,
          port: connection.port,
          token: config.token
        };
        let storageWarning = false;
        if (persist) {
          try {
            savedConnection = saveHolyricsConnection(record);
            Promise.resolve(requestPersistentStorage()).catch(() => {});
          } catch {
            storageWarning = true;
          }
        }
        dom.holyricsHost.value = connection.host;
        dom.holyricsPort.value = String(connection.port);
        dom.holyricsToken.value = "";
        mode = "connected";
        connectionState = storageWarning ? "storage-warning" : "connected";
        setSetupMessage();
        render();
        return record;
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError || new Error("network");
  }

  function showSetupError(error, fallbackKey = "") {
    client.disconnect();
    mode = "setup";
    connectionState = "idle";
    presentation = null;
    setupView = "qr";
    setSetupMessage(fallbackKey || ERROR_KEYS[error?.kind] || "holyrics.errors.network", true);
    render();
  }

  async function autoConnect() {
    if (!savedConnection || mode !== "setup") return;
    mode = "connecting";
    setupView = "qr";
    setSetupMessage("holyrics.autoConnecting");
    render();
    try {
      await connectCandidates(savedConnection);
    } catch (error) {
      showSetupError(error, "holyrics.errors.savedConnectionFailed");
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
        await connectCandidates({ ...qrConnection, lastSuccessfulHost: "" });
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
      await connectCandidates({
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

  function showManualSetup() {
    scanner?.cancel();
    mode = "setup";
    setupView = "manual";
    setSetupMessage();
    render();
    dom.holyricsHost.focus();
  }

  function showQrSetup() {
    scanner?.cancel();
    mode = "setup";
    setupView = "qr";
    setSetupMessage();
    render();
  }

  function changeConnection() {
    connectAttempt += 1;
    scanner?.cancel();
    client.disconnect();
    try {
      forgetHolyricsConnection();
      savedConnection = null;
      setSetupMessage();
    } catch (error) {
      setSetupMessage(ERROR_KEYS[error?.kind] || "holyrics.errors.connectionStorage", true);
    }
    mode = "setup";
    setupView = "qr";
    connectionState = "idle";
    presentation = null;
    dom.holyricsToken.value = "";
    render();
  }

  function changeFont(delta) {
    const current = Number(getLyricsFontStep?.()) || 0;
    const next = Math.max(MIN_FONT_STEP, Math.min(MAX_FONT_STEP, current + delta));
    if (next !== current) onLyricsFontStepChange?.(next);
    refreshLayout();
  }

  function setLyricsMode(enabled) {
    lyricsMode = Boolean(enabled);
    if (!lyricsMode && mode === "scanning") scanner?.cancel();
    render();
    if (lyricsMode && mode === "setup" && savedConnection) autoConnect();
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
    savedConnection = loadHolyricsConnection();
    removeObsoleteHolyricsCredentials();
    if (savedConnection) {
      dom.holyricsHost.value = savedConnection.lastSuccessfulHost || savedConnection.hosts[0];
      dom.holyricsPort.value = String(savedConnection.port);
    }
    scanner = createScanner({ videoElement: dom.holyricsQrVideo });
    if (typeof ResizeObserver === "function") {
      resizeObserver = new ResizeObserver(scheduleLyricsFit);
      resizeObserver.observe(dom.holyricsCurrentSlide);
    }
    window.addEventListener("resize", scheduleLyricsFit);
    window.addEventListener("orientationchange", scheduleLyricsFit);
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
    dom.holyricsChangeConnectionButton.addEventListener("click", changeConnection);
    dom.holyricsFontDecrease.addEventListener("click", () => changeFont(-1));
    dom.holyricsFontIncrease.addEventListener("click", () => changeFont(1));
    window.addEventListener("beforeunload", destroy);
  }

  function refreshLocalizedUi() {
    if (initialized) render();
  }

  function destroy() {
    connectAttempt += 1;
    if (fitFrame) cancelAnimationFrame(fitFrame);
    fitFrame = 0;
    resizeObserver?.disconnect();
    resizeObserver = null;
    window.removeEventListener("resize", scheduleLyricsFit);
    window.removeEventListener("orientationchange", scheduleLyricsFit);
    scanner?.destroy();
    client.disconnect();
  }

  return { destroy, init, refreshLayout, refreshLocalizedUi };
}
