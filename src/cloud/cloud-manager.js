import { AtmosPadCloudSync } from "./cloud-sync.js";
import { CLOUD_CONFIG_URL } from "../config/constants.js";
import { buildPadFromCloudBlob as buildPadFromCloudBackup, createPadBackupBlob as createPadBackupPackage } from "../pads/pad-backup.js";
import { formatBytes } from "../utils/format.js";

export function createCloudManager({ setStatus, saveImportedPad, onUpdate }) {
  let cloudSync = null;
  let cloudState = {
    ready: false,
    configured: false,
    signedIn: false,
    profile: null,
    status: "idle",
    scopes: ""
  };
  let cloudPadMap = new Map();
  let cloudOperations = new Map();

  function setOperation(padId, operation) {
    cloudOperations.set(padId, operation);
    onUpdate();
  }

  function clearOperation(padId) {
    cloudOperations.delete(padId);
    onUpdate();
  }

  async function init() {
    cloudSync = new AtmosPadCloudSync({ configUrl: CLOUD_CONFIG_URL });

    cloudSync.addEventListener("statechange", event => {
      cloudState = event.detail;
      onUpdate();
    });

    try {
      cloudState = await cloudSync.init();
    } catch (error) {
      console.error(error);
      cloudState = { ...cloudState, ready: true, configured: false, status: "error" };
      setStatus(error.message);
    }

    onUpdate();
  }

  async function ensureSignedIn() {
    if (!cloudSync) throw new Error("Sincronizacao com Google Drive indisponivel.");
    if (!cloudState.configured) throw new Error("Configure o Google OAuth Client ID em assets/data/cloud-config.json.");
    if (!cloudState.signedIn) {
      cloudState = await cloudSync.signIn();
      onUpdate();
    }
  }

  async function refresh() {
    await ensureSignedIn();
    const backups = await cloudSync.listPadBackups();
    cloudPadMap = new Map(backups.map(file => [file.padId, file]));
    onUpdate();
    return backups;
  }

  async function upload(pad) {
    if (!pad || cloudOperations.has(pad.id)) return;

    await ensureSignedIn();
    setOperation(pad.id, { type: "upload", progress: 0, text: "Preparando pacote" });

    try {
      const blob = await createPadBackupPackage(pad, {
        mimeType: AtmosPadCloudSync.padBackupMime || "application/zip",
        onProgress: percent => {
          setOperation(pad.id, {
            type: "upload",
            progress: Math.round(percent * 0.35),
            text: `Compactando ${percent}%`
          });
        }
      });

      setOperation(pad.id, { type: "upload", progress: 35, text: `Enviando ${formatBytes(blob.size)}` });

      const backup = await cloudSync.uploadPadBackup({
        pad,
        blob,
        existingFileId: cloudPadMap.get(pad.id)?.fileId,
        onProgress: progress => {
          setOperation(pad.id, {
            type: "upload",
            progress: 35 + Math.round((progress.percent || 0) * 0.65),
            text: `Enviando ${progress.percent || 0}%`
          });
        }
      });

      cloudPadMap.set(pad.id, backup);
      setStatus(`Backup salvo na nuvem: ${pad.manifest.name}`);
    } catch (error) {
      console.error(error);
      setStatus(`${error.message}. Tente entrar novamente e mantenha o app aberto.`);
    } finally {
      clearOperation(pad.id);
    }
  }

  async function restore(file) {
    const padId = file.padId;
    if (!file?.fileId || cloudOperations.has(padId)) return;

    await ensureSignedIn();
    setOperation(padId, {
      type: "download",
      progress: 0,
      text: `Baixando ${file.size ? formatBytes(file.size) : "pad"}`
    });

    try {
      const blob = await cloudSync.downloadPadBackup(file.fileId, progress => {
        setOperation(padId, {
          type: "download",
          progress: progress.percent || 0,
          text: `Baixando ${progress.percent || 0}%`
        });
      });

      const pad = await buildPadFromCloudBackup(blob, file.name);
      await saveImportedPad(pad, { preserveExistingConfig: false });
      cloudPadMap.set(pad.id, file);
      setStatus(`Pad restaurado da nuvem: ${pad.manifest.name}`);
    } catch (error) {
      console.error(error);
      setStatus(`${error.message}. Nao foi possivel restaurar da nuvem.`);
    } finally {
      clearOperation(padId);
    }
  }

  async function deleteBackup(padId) {
    const file = cloudPadMap.get(padId);
    if (!file?.fileId || cloudOperations.has(padId)) return;

    await ensureSignedIn();
    setOperation(padId, { type: "delete", progress: 0, text: "Excluindo da nuvem" });

    try {
      await cloudSync.deletePadBackup(file.fileId);
      cloudPadMap.delete(padId);
      setStatus("Backup excluido da nuvem.");
      return true;
    } catch (error) {
      console.error(error);
      setStatus(`${error.message}. Nao foi possivel excluir da nuvem.`);
      return false;
    } finally {
      clearOperation(padId);
    }
  }

  async function signOut() {
    if (!cloudSync) return;
    await cloudSync.signOut();
    cloudPadMap = new Map();
    onUpdate();
    setStatus("Google Drive desconectado.");
  }

  function comparePadVersions(pad, cloudFile) {
    if (!cloudFile) return "none";

    const localUpdated = Date.parse(pad.manifest?.updatedAt || "");
    const cloudUpdated = Date.parse(cloudFile.updatedAt || "");

    if (Number.isFinite(localUpdated) && Number.isFinite(cloudUpdated)) {
      if (localUpdated > cloudUpdated) return "upload";
      if (cloudUpdated > localUpdated) return "download";
    }

    if (pad.manifest?.version && cloudFile.version) {
      if (pad.manifest.version === cloudFile.version) return "synced";
      return "neutral";
    }

    return "neutral";
  }

  function getPadCloudStatus(pad) {
    const operation = cloudOperations.get(pad.id);
    if (operation) return { state: "syncing", label: operation.text, operation };

    const cloudFile = cloudPadMap.get(pad.id);
    const comparison = comparePadVersions(pad, cloudFile);

    if (comparison === "none") return { state: "none", label: "Sem backup na nuvem" };
    if (comparison === "synced") return { state: "synced", label: "Salvo na nuvem" };
    if (comparison === "upload") return { state: "upload", label: "Local mais novo" };
    if (comparison === "download") return { state: "download", label: "Nuvem mais nova" };
    return { state: "neutral", label: "Backup na nuvem" };
  }

  function findFileById(fileId) {
    return [...cloudPadMap.values()].find(file => file.fileId === fileId) || null;
  }

  return {
    init,
    ensureSignedIn,
    refresh,
    upload,
    restore,
    deleteBackup,
    signOut,
    getPadCloudStatus,
    findFileById,
    getState: () => cloudState,
    getOperations: () => cloudOperations,
    getPadMap: () => cloudPadMap
  };
}
