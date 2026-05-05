let statusTimeoutId = 0;

export function setStatusMessage(dom, message) {
  const text = message || "";
  dom.statusLine.textContent = text;
  dom.toast.textContent = text;
  dom.toast.classList.toggle("show", Boolean(text));

  window.clearTimeout(statusTimeoutId);

  if (text) {
    statusTimeoutId = window.setTimeout(() => dom.toast.classList.remove("show"), 4200);
  }
}
