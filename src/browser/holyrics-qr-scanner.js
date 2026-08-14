const VENDORED_JS_QR = typeof globalThis.jsQR === "function" ? globalThis.jsQR : null;
try {
  delete globalThis.jsQR;
} catch {
  // The decoder is captured in this module; avoid depending on its global name.
}

export class HolyricsQrScannerError extends Error {
  constructor(kind) {
    super(kind);
    this.name = "HolyricsQrScannerError";
    this.kind = kind;
  }
}

function cameraErrorKind(error) {
  if (["NotAllowedError", "SecurityError", "PermissionDeniedError"].includes(error?.name)) return "camera-denied";
  if (["NotFoundError", "DevicesNotFoundError", "OverconstrainedError"].includes(error?.name)) return "camera-unavailable";
  return "camera-error";
}

async function supportsNativeQr(BarcodeDetectorCtor) {
  if (typeof BarcodeDetectorCtor !== "function") return false;
  if (typeof BarcodeDetectorCtor.getSupportedFormats !== "function") return true;
  try {
    return (await BarcodeDetectorCtor.getSupportedFormats()).includes("qr_code");
  } catch {
    return false;
  }
}

export async function getHolyricsQrScannerSupport({
  BarcodeDetectorCtor = globalThis.BarcodeDetector,
  fallbackDecoder = VENDORED_JS_QR,
  mediaDevices = globalThis.navigator?.mediaDevices,
  secureContext = globalThis.isSecureContext
} = {}) {
  if (!secureContext) return { supported: false, reason: "insecure-context", decoder: "" };
  if (!mediaDevices?.getUserMedia) return { supported: false, reason: "camera-unavailable", decoder: "" };
  if (await supportsNativeQr(BarcodeDetectorCtor)) return { supported: true, reason: "", decoder: "native" };
  if (typeof fallbackDecoder === "function") return { supported: true, reason: "", decoder: "fallback" };
  return { supported: false, reason: "qr-unsupported", decoder: "" };
}

export function createHolyricsQrScanner({
  videoElement,
  BarcodeDetectorCtor = globalThis.BarcodeDetector,
  fallbackDecoder = VENDORED_JS_QR,
  mediaDevices = globalThis.navigator?.mediaDevices,
  secureContext = globalThis.isSecureContext,
  scanInterval = 240,
  setTimer = globalThis.setTimeout,
  clearTimer = globalThis.clearTimeout
}) {
  let detector = null;
  let canvas = null;
  let context = null;
  let decoderType = "";
  let stream = null;
  let timer = 0;
  let scanning = false;
  let detectionFailures = 0;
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

  function detectWithFallback() {
    const sourceWidth = videoElement.videoWidth || 0;
    const sourceHeight = videoElement.videoHeight || 0;
    if (!sourceWidth || !sourceHeight) return "";
    const scale = Math.min(1, 720 / sourceWidth);
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));
    if (!canvas) {
      canvas = document.createElement("canvas");
      context = canvas.getContext("2d", { willReadFrequently: true });
    }
    if (!context) throw new HolyricsQrScannerError("qr-unsupported");
    canvas.width = width;
    canvas.height = height;
    context.drawImage(videoElement, 0, 0, width, height);
    const image = context.getImageData(0, 0, width, height);
    return fallbackDecoder(image.data, width, height, { inversionAttempts: "dontInvert" })?.data || "";
  }

  function scheduleDetection() {
    timer = setTimer(async () => {
      if (!scanning) return;
      try {
        let rawValue = "";
        if (decoderType === "native") {
          const results = await detector.detect(videoElement);
          rawValue = results.find(result => typeof result?.rawValue === "string" && result.rawValue)?.rawValue || "";
        } else {
          rawValue = detectWithFallback();
        }
        detectionFailures = 0;
        if (rawValue) return finish(null, rawValue);
        scheduleDetection();
      } catch (error) {
        if (error instanceof HolyricsQrScannerError) finish(error);
        else if (++detectionFailures >= 3) finish(new HolyricsQrScannerError("camera-error"));
        else scheduleDetection();
      }
    }, scanInterval);
  }

  function support() {
    return getHolyricsQrScannerSupport({ BarcodeDetectorCtor, fallbackDecoder, mediaDevices, secureContext });
  }

  function scan() {
    if (scanning) return Promise.reject(new HolyricsQrScannerError("scanner-active"));
    return new Promise((resolve, reject) => {
      scanning = true;
      detectionFailures = 0;
      resolveScan = resolve;
      rejectScan = reject;
      (async () => {
        try {
          const availability = await support();
          if (!scanning) return;
          if (!availability.supported) return finish(new HolyricsQrScannerError(availability.reason));
          decoderType = availability.decoder;
          detector = decoderType === "native" ? new BarcodeDetectorCtor({ formats: ["qr_code"] }) : null;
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
          finish(error instanceof HolyricsQrScannerError ? error : new HolyricsQrScannerError(cameraErrorKind(error)));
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
    canvas = null;
    context = null;
  }

  return { cancel, destroy, isScanning: () => scanning, scan, support };
}
