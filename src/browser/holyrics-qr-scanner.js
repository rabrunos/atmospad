export class HolyricsQrScannerError extends Error {
  constructor(kind) {
    super(kind);
    this.name = "HolyricsQrScannerError";
    this.kind = kind;
  }
}

function cameraErrorKind(error) {
  if (["NotAllowedError", "SecurityError", "PermissionDeniedError"].includes(error?.name)) {
    return "camera-denied";
  }
  if (["NotFoundError", "DevicesNotFoundError", "OverconstrainedError"].includes(error?.name)) {
    return "camera-unavailable";
  }
  return "camera-error";
}

export async function getHolyricsQrScannerSupport({
  BarcodeDetectorCtor = globalThis.BarcodeDetector,
  mediaDevices = globalThis.navigator?.mediaDevices,
  secureContext = globalThis.isSecureContext
} = {}) {
  if (!secureContext) return { supported: false, reason: "insecure-context" };
  if (!mediaDevices?.getUserMedia) return { supported: false, reason: "camera-unavailable" };
  if (typeof BarcodeDetectorCtor !== "function") return { supported: false, reason: "qr-unsupported" };

  if (typeof BarcodeDetectorCtor.getSupportedFormats === "function") {
    try {
      const formats = await BarcodeDetectorCtor.getSupportedFormats();
      if (!formats.includes("qr_code")) return { supported: false, reason: "qr-unsupported" };
    } catch {
      return { supported: false, reason: "qr-unsupported" };
    }
  }

  return { supported: true, reason: "" };
}

export function createHolyricsQrScanner({
  videoElement,
  BarcodeDetectorCtor = globalThis.BarcodeDetector,
  mediaDevices = globalThis.navigator?.mediaDevices,
  secureContext = globalThis.isSecureContext,
  scanInterval = 280,
  setTimer = globalThis.setTimeout,
  clearTimer = globalThis.clearTimeout
}) {
  let detector = null;
  let stream = null;
  let timer = 0;
  let scanning = false;
  let resolveScan = null;
  let rejectScan = null;

  function stopMedia() {
    clearTimer(timer);
    timer = 0;
    for (const track of stream?.getTracks?.() || []) track.stop();
    stream = null;
    videoElement.pause?.();
    videoElement.srcObject = null;
  }

  function finish(error, rawValue = "") {
    if (!scanning) return;
    scanning = false;
    stopMedia();
    const resolve = resolveScan;
    const reject = rejectScan;
    resolveScan = null;
    rejectScan = null;
    if (error) reject?.(error);
    else resolve?.(rawValue);
  }

  function scheduleDetection() {
    timer = setTimer(async () => {
      if (!scanning) return;
      try {
        const results = await detector.detect(videoElement);
        const rawValue = results.find(result => typeof result?.rawValue === "string" && result.rawValue)?.rawValue;
        if (rawValue) {
          finish(null, rawValue);
          return;
        }
        scheduleDetection();
      } catch {
        finish(new HolyricsQrScannerError("camera-error"));
      }
    }, scanInterval);
  }

  async function support() {
    return getHolyricsQrScannerSupport({ BarcodeDetectorCtor, mediaDevices, secureContext });
  }

  function scan() {
    if (scanning) return Promise.reject(new HolyricsQrScannerError("scanner-active"));
    return new Promise((resolve, reject) => {
      scanning = true;
      resolveScan = resolve;
      rejectScan = reject;

      (async () => {
        try {
          const availability = await support();
          if (!scanning) return;
          if (!availability.supported) {
            finish(new HolyricsQrScannerError(availability.reason));
            return;
          }
          detector = new BarcodeDetectorCtor({ formats: ["qr_code"] });
          const nextStream = await mediaDevices.getUserMedia({
            audio: false,
            video: { facingMode: { ideal: "environment" } }
          });
          if (!scanning) {
            for (const track of nextStream.getTracks?.() || []) track.stop();
            return;
          }
          stream = nextStream;
          videoElement.srcObject = stream;
          await videoElement.play();
          if (scanning) scheduleDetection();
        } catch (error) {
          finish(error instanceof HolyricsQrScannerError
            ? error
            : new HolyricsQrScannerError(cameraErrorKind(error)));
        }
      })();
    });
  }

  function cancel() {
    finish(new HolyricsQrScannerError("canceled"));
  }

  function destroy() {
    cancel();
    stopMedia();
    detector = null;
  }

  return { cancel, destroy, isScanning: () => scanning, scan, support };
}
