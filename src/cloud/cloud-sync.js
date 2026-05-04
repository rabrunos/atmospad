// TEMPORARY MODULE STUB
// The old cloud sync file used window.AtmosPadCloudSync.
// The app is being migrated to ES Modules.
// Real Google Drive sync logic was intentionally removed from this file for now.
// Future agents should restore/move the real implementation here as an ES Module.

const PAD_BACKUP_PREFIX = "atmospad-pad-";
const PAD_BACKUP_EXTENSION = ".atmospad.zip";
const PAD_BACKUP_MIME = "application/vnd.atmospad.pad+zip";

export class AtmosPadCloudSync extends EventTarget {
  constructor(options = {}) {
    super();
    this.configUrl = options.configUrl || "./assets/data/cloud-config.json";
  }

  getState() {
    return {
      ready: true,
      configured: false,
      signedIn: false,
      profile: null,
      status: "disabled",
      scopes: ""
    };
  }

  async init() {
    const state = this.getState();

    queueMicrotask(() => {
      this.dispatchEvent(new CustomEvent("statechange", { detail: state }));
    });

    return state;
  }

  async signIn() {
    throw new Error("Cloud sync is temporarily disabled during ES Module refactor.");
  }

  async signOut() {
    return this.getState();
  }

  async listPadBackups() {
    return [];
  }

  async findPadBackup() {
    return null;
  }

  async uploadPadBackup() {
    throw new Error("Cloud sync is temporarily disabled during ES Module refactor.");
  }

  async downloadPadBackup() {
    throw new Error("Cloud sync is temporarily disabled during ES Module refactor.");
  }

  async deletePadBackup() {
    throw new Error("Cloud sync is temporarily disabled during ES Module refactor.");
  }

  static backupFileName(padId) {
    return `${PAD_BACKUP_PREFIX}${padId}${PAD_BACKUP_EXTENSION}`;
  }

  static get padBackupMime() {
    return PAD_BACKUP_MIME;
  }
}