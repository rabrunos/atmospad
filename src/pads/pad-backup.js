import { DEFAULT_PAD_CONFIG } from "../config/defaults.js";
import { t } from "../i18n/index.js";
import { normalizeVariationByNote } from "./pad-config.js";
import { ensureZipLibrary } from "./pad-loader.js";
import { buildPadFromEntries } from "./pad-parser.js";

function padManifestForBackup(pad) {
  return {
    id: pad.id,
    name: pad.manifest?.name || pad.id,
    creator: pad.manifest?.creator || t("padMetadata.unknownCreator"),
    version: pad.manifest?.version || "1.0.0",
    updatedAt: pad.manifest?.updatedAt || "",
    updateUrl: pad.manifest?.updateUrl || ""
  };
}

export async function createPadBackupBlob(pad, options = {}) {
  const JSZip = await ensureZipLibrary();
  const zip = new JSZip();

  zip.file("pad.json", JSON.stringify(padManifestForBackup(pad), null, 2));
  zip.file("config.json", JSON.stringify({
    ...DEFAULT_PAD_CONFIG,
    ...(pad.config || {}),
    backupFormat: 1,
    backedUpAt: new Date().toISOString()
  }, null, 2));

  for (const file of pad.files || []) {
    zip.file(`audio/${file.fileName}`, file.blob, { binary: true });
  }

  return zip.generateAsync({
    type: "blob",
    mimeType: options.mimeType || "application/zip",
    compression: "STORE"
  }, metadata => {
    if (options.onProgress) options.onProgress(Math.round(metadata.percent || 0));
  });
}

export async function buildPadFromCloudBlob(blob, sourceName) {
  const JSZip = await ensureZipLibrary();
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const zipFiles = Object.values(zip.files);
  const configEntry = zipFiles.find(entry => entry.name.split("/").pop().toLowerCase() === "config.json");
  const entries = zipFiles.map(zipEntry => ({
    path: zipEntry.name,
    isDirectory: zipEntry.dir,
    type: "",
    text: () => zipEntry.async("string"),
    blob: () => zipEntry.async("blob")
  }));

  const pad = await buildPadFromEntries(entries, sourceName);

  if (configEntry) {
    try {
      const config = JSON.parse(await configEntry.async("string"));
      pad.config = {
        stopOnThemeChange: config.stopOnThemeChange ?? DEFAULT_PAD_CONFIG.stopOnThemeChange,
        resetVariationOnLeave: config.resetVariationOnLeave ?? DEFAULT_PAD_CONFIG.resetVariationOnLeave,
        loopFadeSeconds: config.loopFadeSeconds ?? DEFAULT_PAD_CONFIG.loopFadeSeconds,
        noteSwitchFadeSeconds: config.noteSwitchFadeSeconds ?? DEFAULT_PAD_CONFIG.noteSwitchFadeSeconds,
        variationByNote: normalizeVariationByNote(pad, config.variationByNote)
      };
    } catch {
      pad.config = { ...DEFAULT_PAD_CONFIG };
    }
  }

  return pad;
}
