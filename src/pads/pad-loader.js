import { buildPadFromEntries } from "./pad-parser.js";

let zipLoadPromise = null;

export async function ensureZipLibrary() {
  if (window.JSZip) return window.JSZip;

  if (!zipLoadPromise) {
    zipLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js";
      script.async = true;
      script.onload = () => resolve(window.JSZip);
      script.onerror = () => reject(new Error("Não foi possível carregar o leitor de ZIP."));
      document.head.appendChild(script);
    });
  }

  return zipLoadPromise;
}

export function createPadLoader({ setStatus, saveImportedPad }) {
  async function importZipFile(file) {
    setStatus("Lendo ZIP...");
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

    setStatus("Lendo pasta...");

    const entries = files.map(file => ({
      path: file.webkitRelativePath || file.name,
      isDirectory: false,
      type: file.type,
      text: () => file.text(),
      blob: () => file
    }));

    const pad = await buildPadFromEntries(entries, files[0].webkitRelativePath?.split("/")[0] || "Pasta local");
    await saveImportedPad(pad);
  }

  async function importZipLink(url) {
    if (!url) return;

    if (!navigator.onLine) {
      setStatus("Voce esta offline. Importe um ZIP local ou reconecte para importar por link.");
      return;
    }

    setStatus("Baixando ZIP...");
    const response = await fetch(url, { mode: "cors" });

    if (!response.ok) throw new Error(`Falha ao baixar ZIP: ${response.status}`);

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
