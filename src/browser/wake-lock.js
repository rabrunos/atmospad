export function createWakeLockController(isEnabled) {
  let wakeLock = null;
  let wakeLockRetryTimer = 0;

  async function requestWakeLock() {
    if (wakeLock || !isEnabled() || !("wakeLock" in navigator)) return;
    window.clearTimeout(wakeLockRetryTimer);

    try {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => {
        wakeLock = null;

        if (isEnabled() && document.visibilityState === "visible") {
          scheduleWakeLockRetry(250);
        }
      }, { once: true });
    } catch {
      wakeLock = null;
      scheduleWakeLockRetry();
    }
  }

  function scheduleWakeLockRetry(delay = 15000) {
    window.clearTimeout(wakeLockRetryTimer);

    if (!isEnabled() || document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;

    wakeLockRetryTimer = window.setTimeout(() => {
      wakeLockRetryTimer = 0;
      requestWakeLock();
    }, delay);
  }

  async function releaseWakeLock() {
    window.clearTimeout(wakeLockRetryTimer);
    wakeLockRetryTimer = 0;

    if (!wakeLock) return;

    try {
      await wakeLock.release();
    } catch {}

    wakeLock = null;
  }

  async function updateWakeLock() {
    if (isEnabled() && document.visibilityState === "visible") {
      await requestWakeLock();
    } else {
      await releaseWakeLock();
    }
  }

  return {
    requestWakeLock,
    releaseWakeLock,
    updateWakeLock
  };
}
