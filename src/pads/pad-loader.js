import { buildPadFromEntries } from "./pad-parser.js";
import { t } from "../i18n/index.js";

let zipLoadPromise = null;

export async function ensureZipLibrary() {
  if (window.JSZip) return window.JSZip;

  if (!zipLoadPromise) {
    zipLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js";
      script.async = true;
      script.onload = () => resolve(window.JSZip);
      script.onerror = () => reject(new Error(t("errors.zipReaderLoad")));
      document.head.appendChild(script);
    });
  }

  return zipLoadPromise;
}

export function createPadLoader({ setStatus, saveImportedPad }) {
  async function importZipFile(file) {
    setStatus(t("status.readingZip"));
    const JSZip = await ensureZipLibrary();
    const zip = await JSZip.loadAsync(await file.arrayBuffer());

    const entries = Object.values(zip.files).map(zipEntry => ({
      path: zipEntry.name,
      isDirectory: zipEntry.dir,
      type: "",
      text: () => zipEntry.async("string"),
      blob: () => zipEntry.async("blob")
    }));

    const pad = await buildPadFromEntries(entries, file.name);
    await saveImportedPad(pad);
  }

  async function importFolderFiles(fileList) {
    const files = Array.from(fileList);
    if (!files.length) return;

    setStatus(t("status.readingFolder"));

    const entries = files.map(file => ({
      path: file.webkitRelativePath || file.name,
      isDirectory: false,
      type: file.type,
      text: () => file.text(),
      blob: () => file
    }));

    const pad = await buildPadFromEntries(entries, files[0].webkitRelativePath?.split("/")[0] || t("import.localFolderSource"));
    await saveImportedPad(pad);
  }

  async function importZipLink(url) {
    if (!url) return;

    if (!navigator.onLine) {
      setStatus(t("status.offlineImportLink"));
      return;
    }

    setStatus(t("status.downloadingZip"));
    const response = await fetch(url, { mode: "cors" });

    if (!response.ok) throw new Error(t("errors.zipDownloadFailed", { status: response.status }));

    const blob = await response.blob();
    const file = new File([blob], "pad-importado.zip", { type: blob.type || "application/zip" });
    await importZipFile(file);
  }

  return {
    importFolderFiles,
    importZipFile,
    importZipLink
  };
}
