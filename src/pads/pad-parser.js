import { AUDIO_EXTENSIONS } from "../config/constants.js";
import { DEFAULT_PAD_CONFIG } from "../config/defaults.js";
import { NOTE_ALIASES } from "../config/notes.js";
import { getExtension, normalizeFileToken, slugify } from "../utils/files.js";

export function parseAudioFileName(fileName) {
  const cleanName = fileName.split("/").pop().replace(/\.[^.]+$/, "");
  const parts = cleanName
    .split(/[-_]/)
    .map(part => part.trim())
    .filter(Boolean);

  if (parts.length < 2) return null;

  const noteId = NOTE_ALIASES.get(normalizeFileToken(parts[0]));
  const variationIndex = Number.parseInt(parts[1], 10);

  if (!noteId || !Number.isInteger(variationIndex) || variationIndex < 1) return null;

  return {
    noteId,
    variationIndex,
    variationName: parts.slice(2).join(" ").trim() || `Variação ${variationIndex}`
  };
}

export function validateManifest(manifest) {
  if (!manifest || typeof manifest !== "object") {
    throw new Error("pad.json inválido.");
  }

  if (!manifest.name || typeof manifest.name !== "string") {
    throw new Error("O pad.json precisa ter o campo name.");
  }

  return {
    id: manifest.id ? slugify(String(manifest.id)) : slugify(manifest.name),
    name: String(manifest.name).trim(),
    creator: manifest.creator ? String(manifest.creator).trim() : "Criador desconhecido",
    version: manifest.version ? String(manifest.version).trim() : "1.0.0",
    updatedAt: manifest.updatedAt ? String(manifest.updatedAt).trim() : "",
    updateUrl: manifest.updateUrl ? String(manifest.updateUrl).trim() : ""
  };
}

export async function buildPadFromEntries(entries, sourceName) {
  const usableEntries = entries.filter(entry => !entry.path.includes("__MACOSX/") && !entry.isDirectory);
  const manifestEntry = usableEntries.find(entry => entry.path.split("/").pop().toLowerCase() === "pad.json");

  if (!manifestEntry) {
    throw new Error("ZIP/pasta incompatível: faltou pad.json.");
  }

  const manifestText = (await manifestEntry.text()).replace(/^\uFEFF/, "");
  let manifest;

  try {
    manifest = validateManifest(JSON.parse(manifestText));
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new Error("pad.json inválido: confira a formatação do JSON.");
    }

    throw error;
  }

  const manifestDir = manifestEntry.path.includes("/")
    ? manifestEntry.path.slice(0, manifestEntry.path.lastIndexOf("/") + 1)
    : "";

  const files = [];
  const seen = new Set();

  for (const entry of usableEntries) {
    if (entry.path === manifestEntry.path) continue;
    if (manifestDir && !entry.path.startsWith(manifestDir)) continue;

    const ext = getExtension(entry.path);
    if (!AUDIO_EXTENSIONS.has(ext)) continue;

    const parsed = parseAudioFileName(entry.path.split("/").pop());
    if (!parsed) continue;

    const key = `${parsed.noteId}:${parsed.variationIndex}`;
    if (seen.has(key)) {
      throw new Error(`Arquivo duplicado para ${parsed.noteId} variação ${parsed.variationIndex}.`);
    }

    seen.add(key);

    files.push({
      ...parsed,
      fileName: entry.path.split("/").pop(),
      type: entry.type || `audio/${ext}`,
      blob: await entry.blob()
    });
  }

  if (!files.length) {
    throw new Error("Nenhum áudio válido encontrado. Confira nomes como A-1-Grave.mp3, Bb-1-Grave.mp3 ou La#-1-Grave.mp3.");
  }

  return {
    id: manifest.id,
    manifest: {
      ...manifest,
      sourceName,
      importedAt: new Date().toISOString()
    },
    config: { ...DEFAULT_PAD_CONFIG },
    files
  };
}
