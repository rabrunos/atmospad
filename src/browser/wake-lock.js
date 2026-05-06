// Note: browsers may keep the screen on during audio playback via their own
// media playback policy, independently of the Wake Lock API. That behavior
// is controlled by the browser/OS and is not affected by this module.
export function createWakeLockController(isEnabled) {
  let wakeLock = null;
  let wakeLockRetryTimer = 0;

  async function requestWakeLock() {
    if (wakeLock || !isEnabled() || !("wakeLock" in navigator)) return;
    window.clearTimeout(wakeLockRetryTimer);

    try {
      wakeLock = await navigator.wakeLock.request("screen");

      // Guard: setting may have been disabled while the request was in-flight.
      if (!isEnabled()) {
        try { await wakeLock.release(); } catch {}
        wakeLock = null;
        return;
      }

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
