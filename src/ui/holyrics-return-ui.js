import { createHolyricsQrScanner } from "../browser/holyrics-qr-scanner.js";
import { createHolyricsClient } from "../holyrics/holyrics-client.js";
import {
  decryptHolyricsToken,
  encryptHolyricsToken,
  forgetHolyricsQrCredential,
  loadHolyricsQrCredential,
  parseHolyricsQrPayload,
  saveHolyricsQrCredential
} from "../holyrics/holyrics-qr-credential.js";
import { t } from "../i18n/index.js";

const CONNECTION_STORAGE_KEY = "atmospad.holyrics.connection";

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
  "invalid-holyrics-qr": "holyrics.errors.invalidHolyricsQr",
  "qr-mismatch": "holyrics.errors.qrMismatch",
  "qr-unsupported": "holyrics.errors.qrUnsupported",
  "insecure-context": "holyrics.errors.insecureContext",
  "camera-denied": "holyrics.errors.cameraDenied",
  "camera-unavailable": "holyrics.errors.cameraUnavailable",
  "camera-error": "holyrics.errors.cameraError",
  "credential-storage": "holyrics.errors.credentialStorage",
  "invalid-credential": "holyrics.errors.invalidCredential",
  "scanner-active": "holyrics.errors.cameraError"
};

const DEFAULT_QR_CREDENTIAL = {
  decrypt: decryptHolyricsToken,
  encrypt: encryptHolyricsToken,
  forget: forgetHolyricsQrCredential,
  load: loadHolyricsQrCredential,
  parse: parseHolyricsQrPayload,
  save: saveHolyricsQrCredential
};

function loadConnection() {
  try {
    const saved = JSON.parse(localStorage.getItem(CONNECTION_STORAGE_KEY) || "null");
    return {
      host: typeof saved?.host === "string" ? saved.host : "",
      port: Number(saved?.port) || 8091
    };
  } catch {
    return { host: "", port: 8091 };
  }
}

function saveConnection(connection) {
  try {
    localStorage.setItem(CONNECTION_STORAGE_KEY, JSON.stringify(connection));
  } catch {
    // Non-secret connection details are optional; private browsing may reject storage.
  }
}

export function createHolyricsReturnController({
  dom,
  closeMenus,
  getShowPadsInLyrics,
  createClient = createHolyricsClient,
  createScanner = createHolyricsQrScanner,
  qrCredential = DEFAULT_QR_CREDENTIAL
}) {
  const client = createClient();
  let scanner = null;
  let mode = "setup";
  let lyricsMode = false;
  let setupMessageKey = "";
  let setupMessageIsError = false;
  let connectionMessageKey = "";
  let connectionState = "idle";
  let presentation = null;
  let initialized = false;
  let manualTokenMode = true;
  let qrRecord = null;
  let qrSupported = false;
  let qrSupportResolved = false;
  let qrSupportReason = "";

  function setSetupMessage(key = "", isError = false) {
    setupMessageKey = key;
    setupMessageIsError = Boolean(key && isError);
  }

  function refreshLayout() {
    dom.body?.classList.toggle("lyrics-pads-hidden", lyricsMode && !getShowPadsInLyrics());
  }

  function setLyricsMode(enabled) {
    lyricsMode = Boolean(enabled);
    if (!lyricsMode && mode === "scanning") scanner?.cancel();
    dom.holyricsPanel.hidden = !lyricsMode;
    dom.body.classList.toggle("lyrics-mode", lyricsMode);
    dom.holyricsButton.classList.toggle("active", lyricsMode);
    dom.holyricsButton.setAttribute("aria-expanded", String(lyricsMode));
    dom.holyricsButton.setAttribute("aria-pressed", String(lyricsMode));
    dom.holyricsButton.setAttribute("aria-label", t(lyricsMode ? "holyrics.exitMode" : "holyrics.enterMode"));
    refreshLayout();
  }

  function renderMode() {
    const connected = mode === "connected";
    const connecting = mode === "connecting";
    const scanning = mode === "scanning";
    const manual = manualTokenMode || !qrRecord;

    dom.holyricsForm.hidden = connected;
    dom.holyricsReturn.hidden = !connected;
    dom.holyricsConnectionFields.hidden = scanning;
    dom.holyricsFormActions.hidden = scanning;
    dom.holyricsScanner.hidden = !scanning;
    dom.holyricsTokenField.hidden = !manual;
    dom.holyricsToken.required = manual;

    dom.holyricsQrButton.hidden = !qrSupported;
    dom.holyricsQrButton.disabled = connecting;
    dom.holyricsQrButton.textContent = t(connecting
      ? "holyrics.connecting"
      : qrRecord && !manual
        ? "holyrics.connectWithQr"
        : "holyrics.pairQrAndConnect");

    dom.holyricsConnectButton.hidden = !manual;
    dom.holyricsConnectButton.disabled = connecting;
    dom.holyricsConnectButton.textContent = t(connecting
      ? "holyrics.connecting"
      : "holyrics.connectWithTokenOnly");
    dom.holyricsUseManualButton.hidden = manual || !qrRecord;
    dom.holyricsForgetQrButton.hidden = !qrRecord;

    const showSupportMessage = qrSupportResolved && !qrSupported && !scanning;
    dom.holyricsQrSupport.hidden = !showSupportMessage;
    dom.holyricsQrSupport.textContent = showSupportMessage
      ? t(ERROR_KEYS[qrSupportReason] || "holyrics.errors.qrUnsupported")
      : "";
  }

  function renderSetupMessage() {
    dom.holyricsSetupMessage.textContent = setupMessageKey ? t(setupMessageKey) : "";
    dom.holyricsSetupMessage.classList.toggle("error", setupMessageIsError);
  }

  function renderConnectionState() {
    const reconnecting = connectionState === "reconnecting";
    const key = reconnecting
      ? "holyrics.reconnecting"
      : connectionMessageKey || "holyrics.connected";
    dom.holyricsConnectionStatus.textContent = t(key);
    dom.holyricsConnectionStatus.classList.toggle("reconnecting", reconnecting);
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
  }

  function render() {
    setLyricsMode(lyricsMode);
    renderMode();
    renderSetupMessage();
    renderConnectionState();
    renderPresentation();
  }

  function disconnect() {
    scanner?.cancel();
    client.disconnect();
    mode = "setup";
    connectionState = "idle";
    connectionMessageKey = "";
    presentation = null;
    manualTokenMode = !qrRecord;
    dom.holyricsToken.value = "";
    setSetupMessage();
    render();
  }

  async function connectClient(token) {
    const connection = await client.connect({
      host: dom.holyricsHost.value,
      port: dom.holyricsPort.value,
      token
    }, {
      onConnectionChange(nextState) {
        connectionState = nextState;
        if (nextState === "reconnecting") connectionMessageKey = "";
        renderConnectionState();
        renderPresentation();
      },
      onPresentation(nextPresentation) {
        presentation = nextPresentation;
        renderPresentation();
      }
    });

    saveConnection(connection);
    dom.holyricsHost.value = connection.host;
    dom.holyricsPort.value = String(connection.port);
    return connection;
  }

  function failConnection(error, { offerRepair = false } = {}) {
    client.disconnect();
    mode = "setup";
    connectionState = "idle";
    connectionMessageKey = "";
    presentation = null;
    if (offerRepair) manualTokenMode = true;
    setSetupMessage(ERROR_KEYS[error?.kind] || "holyrics.errors.network", true);
    render();
  }

  async function connectWithManualToken() {
    if (mode !== "setup" || !manualTokenMode && qrRecord) return;
    let token = dom.holyricsToken.value;
    mode = "connecting";
    setSetupMessage();
    render();

    try {
      await connectClient(token);
      dom.holyricsToken.value = "";
      token = "";
      mode = "connected";
      connectionState = "connected";
      connectionMessageKey = "";
      render();
    } catch (error) {
      failConnection(error);
    }
  }

  async function readQrSecurity() {
    mode = "scanning";
    setSetupMessage();
    render();
    const rawValue = await scanner.scan();
    return qrCredential.parse(rawValue);
  }

  async function pairQrAndConnect() {
    let token = dom.holyricsToken.value;
    let security = "";
    if (!token) {
      setSetupMessage("holyrics.errors.missingToken", true);
      render();
      return;
    }

    try {
      security = await readQrSecurity();
      mode = "connecting";
      render();
      await connectClient(token);
      const record = await qrCredential.encrypt(token, security);
      qrCredential.save(record);
      qrRecord = record;
      manualTokenMode = false;
      dom.holyricsToken.value = "";
      token = "";
      security = "";
      mode = "connected";
      connectionState = "connected";
      connectionMessageKey = "holyrics.qrPairingSaved";
      render();
    } catch (error) {
      token = "";
      security = "";
      if (error?.kind === "canceled") {
        mode = "setup";
        render();
        return;
      }
      failConnection(error);
    }
  }

  async function connectWithQr() {
    let token = "";
    let security = "";

    try {
      security = await readQrSecurity();
      mode = "connecting";
      render();
      token = await qrCredential.decrypt(qrRecord, security);
      security = "";
      await connectClient(token);
      token = "";
      mode = "connected";
      connectionState = "connected";
      connectionMessageKey = "";
      render();
    } catch (error) {
      token = "";
      security = "";
      if (error?.kind === "canceled") {
        mode = "setup";
        render();
        return;
      }
      failConnection(error, {
        offerRepair: ["authentication", "permission", "invalid-credential"].includes(error?.kind)
      });
    }
  }

  function onQrAction() {
    if (mode !== "setup") return;
    if (qrRecord && !manualTokenMode) connectWithQr();
    else pairQrAndConnect();
  }

  function useManualToken() {
    manualTokenMode = true;
    setSetupMessage();
    render();
    dom.holyricsToken.focus();
  }

  function forgetQrPairing() {
    try {
      qrCredential.forget();
      qrRecord = null;
      manualTokenMode = true;
      dom.holyricsToken.value = "";
      setSetupMessage("holyrics.qrPairingRemoved");
    } catch (error) {
      setSetupMessage(ERROR_KEYS[error?.kind] || "holyrics.errors.credentialStorage", true);
    }
    render();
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
    if (!qrSupported) manualTokenMode = true;
    render();
  }

  function init() {
    if (initialized) return;
    initialized = true;
    const saved = loadConnection();
    qrRecord = qrCredential.load();
    manualTokenMode = !qrRecord;
    dom.holyricsHost.value = saved.host;
    dom.holyricsPort.value = String(saved.port);
    scanner = createScanner({ videoElement: dom.holyricsQrVideo });
    render();
    resolveQrSupport();

    dom.holyricsButton.addEventListener("click", event => {
      event.stopPropagation();
      closeMenus();
      setLyricsMode(!lyricsMode);
    });
    dom.holyricsForm.addEventListener("submit", event => {
      event.preventDefault();
      connectWithManualToken();
    });
    dom.holyricsQrButton.addEventListener("click", onQrAction);
    dom.holyricsUseManualButton.addEventListener("click", useManualToken);
    dom.holyricsForgetQrButton.addEventListener("click", forgetQrPairing);
    dom.holyricsQrCancelButton.addEventListener("click", () => scanner.cancel());
    dom.holyricsDisconnectButton.addEventListener("click", disconnect);
    window.addEventListener("beforeunload", destroy);
  }

  function refreshLocalizedUi() {
    if (initialized) render();
  }

  function destroy() {
    scanner?.destroy();
    client.disconnect();
  }

  return { destroy, init, refreshLayout, refreshLocalizedUi };
}
