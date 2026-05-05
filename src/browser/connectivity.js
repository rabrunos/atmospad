export function updateConnectivityUi(dom, isOnline) {
  dom.offlineStatus.classList.toggle("hidden", isOnline);
  dom.offlineHeaderIcon.classList.toggle("hidden", isOnline);
}

export function initConnectivity(dom, setStatus) {
  updateConnectivityUi(dom, navigator.onLine);

  window.addEventListener("online", () => {
    updateConnectivityUi(dom, true);
    setStatus("Conexao restaurada.");
  });

  window.addEventListener("offline", () => {
    updateConnectivityUi(dom, false);
    setStatus("Voce esta offline. Pads locais continuam funcionando.");
  });
}
