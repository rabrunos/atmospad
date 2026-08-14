import { createHolyricsClient } from "../holyrics/holyrics-client.js";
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
  api: "holyrics.errors.api"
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

export function createHolyricsReturnController({ dom, closeMenus, getShowPadsInLyrics }) {
  const client = createHolyricsClient();
  let mode = "setup";
  let lyricsMode = false;
  let setupMessageKey = "";
  let connectionState = "idle";
  let presentation = null;
  let initialized = false;

  function refreshLayout() {
    dom.body?.classList.toggle("lyrics-pads-hidden", lyricsMode && !getShowPadsInLyrics());
  }

  function setLyricsMode(enabled) {
    lyricsMode = Boolean(enabled);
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
    dom.holyricsForm.hidden = connected;
    dom.holyricsReturn.hidden = !connected;
    dom.holyricsConnectButton.disabled = mode === "connecting";
    dom.holyricsConnectButton.textContent = t(mode === "connecting" ? "holyrics.connecting" : "holyrics.connect");
  }

  function renderSetupMessage() {
    dom.holyricsSetupMessage.textContent = setupMessageKey ? t(setupMessageKey) : "";
    dom.holyricsSetupMessage.classList.toggle("error", Boolean(setupMessageKey));
  }

  function renderConnectionState() {
    const reconnecting = connectionState === "reconnecting";
    dom.holyricsConnectionStatus.textContent = t(reconnecting ? "holyrics.reconnecting" : "holyrics.connected");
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
    client.disconnect();
    mode = "setup";
    connectionState = "idle";
    presentation = null;
    dom.holyricsToken.value = "";
    setupMessageKey = "";
    render();
  }

  async function connect() {
    if (mode === "connecting") return;
    mode = "connecting";
    setupMessageKey = "";
    render();

    try {
      const connection = await client.connect({
        host: dom.holyricsHost.value,
        port: dom.holyricsPort.value,
        token: dom.holyricsToken.value
      }, {
        onConnectionChange(nextState) {
          connectionState = nextState;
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
      dom.holyricsToken.value = "";
      mode = "connected";
      connectionState = "connected";
      render();
    } catch (error) {
      mode = "setup";
      connectionState = "idle";
      presentation = null;
      setupMessageKey = ERROR_KEYS[error?.kind] || "holyrics.errors.network";
      render();
    }
  }

  function init() {
    if (initialized) return;
    initialized = true;
    const saved = loadConnection();
    dom.holyricsHost.value = saved.host;
    dom.holyricsPort.value = String(saved.port);
    render();

    dom.holyricsButton.addEventListener("click", event => {
      event.stopPropagation();
      closeMenus();
      setLyricsMode(!lyricsMode);
    });
    dom.holyricsForm.addEventListener("submit", event => {
      event.preventDefault();
      connect();
    });
    dom.holyricsDisconnectButton.addEventListener("click", disconnect);
    window.addEventListener("beforeunload", destroy);
  }

  function refreshLocalizedUi() {
    if (initialized) render();
  }

  function destroy() {
    client.disconnect();
  }

  return { destroy, init, refreshLayout, refreshLocalizedUi };
}
