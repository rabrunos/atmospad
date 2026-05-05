import { t } from "../i18n/index.js";

export function updateConnectivityUi(dom, isOnline) {
  dom.offlineStatus.classList.toggle("hidden", isOnline);
  dom.offlineHeaderIcon.classList.toggle("hidden", isOnline);
}

export function initConnectivity(dom, setStatus) {
  updateConnectivityUi(dom, navigator.onLine);

  window.addEventListener("online", () => {
    updateConnectivityUi(dom, true);
    setStatus(t("status.connectionRestored"));
  });

  window.addEventListener("offline", () => {
    updateConnectivityUi(dom, false);
    setStatus(t("status.offline"));
  });
}
