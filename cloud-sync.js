(function () {
  "use strict";

  const DEFAULT_CONFIG_URL = "./assets/data/cloud-config.json";
  const DEFAULT_CONFIG = {
    googleClientId: "",
    googleScopes: "https://www.googleapis.com/auth/drive.appdata",
    googleProfileScopes: ""
  };

  const GIS_SCRIPT_URL = "https://accounts.google.com/gsi/client";
  const DRIVE_API_URL = "https://www.googleapis.com/drive/v3";
  const DRIVE_UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3";
  const USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo";
  const PAD_BACKUP_PREFIX = "atmospad-pad-";
  const PAD_BACKUP_EXTENSION = ".atmospad.zip";
  const PAD_BACKUP_MIME = "application/vnd.atmospad.pad+zip";

  let googleScriptPromise = null;

  function loadScript(src) {
    if (googleScriptPromise) return googleScriptPromise;

    googleScriptPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);

      if (existing) {
        existing.addEventListener("load", resolve, { once: true });
        existing.addEventListener("error", reject, { once: true });
        if (window.google?.accounts?.oauth2) resolve();
        return;
      }

      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.defer = true;
      script.onload = resolve;
      script.onerror = () => reject(new Error("Nao foi possivel carregar o Google Identity Services."));
      document.head.appendChild(script);
    });

    return googleScriptPromise;
  }

  function trim(value) {
    return String(value || "").trim();
  }

  function joinScopes(...groups) {
    return groups
      .flatMap(group => trim(group).split(/\s+/))
      .filter(Boolean)
      .filter((scope, index, all) => all.indexOf(scope) === index)
      .join(" ");
  }

  function backupFileName(padId) {
    return `${PAD_BACKUP_PREFIX}${padId}${PAD_BACKUP_EXTENSION}`;
  }

  function escapeDriveQuery(value) {
    return String(value).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  }

  function parseBackupFile(file) {
    return {
      id: file.id,
      fileId: file.id,
      name: file.name,
      size: Number(file.size || 0),
      modifiedTime: file.modifiedTime || "",
      padId: file.appProperties?.padId || file.name
        .replace(new RegExp(`^${PAD_BACKUP_PREFIX}`), "")
        .replace(new RegExp(`${PAD_BACKUP_EXTENSION.replace(".", "\\.")}$`), ""),
      padName: file.appProperties?.padName || file.name,
      version: file.appProperties?.version || "",
      updatedAt: file.appProperties?.updatedAt || ""
    };
  }

  class AtmosPadCloudSync extends EventTarget {
    constructor(options = {}) {
      super();
      this.configUrl = options.configUrl || DEFAULT_CONFIG_URL;
      this.config = { ...DEFAULT_CONFIG };
      this.tokenClient = null;
      this.accessToken = "";
      this.expiresAt = 0;
      this.profile = null;
      this.status = "idle";
      this.configured = false;
      this.ready = false;
      this.pendingAuth = null;
    }

    getState() {
      return {
        ready: this.ready,
        configured: this.configured,
        signedIn: Boolean(this.accessToken),
        profile: this.profile,
        status: this.status,
        scopes: this.getScopes()
      };
    }

    getScopes() {
      return joinScopes(this.config.googleScopes, this.config.googleProfileScopes);
    }

    emitState() {
      this.dispatchEvent(new CustomEvent("statechange", { detail: this.getState() }));
    }

    async init() {
      this.status = "loading-config";
      this.emitState();

      try {
        const response = await fetch(this.configUrl, { cache: "no-cache" });
        if (response.ok) {
          this.config = { ...DEFAULT_CONFIG, ...(await response.json()) };
        }
      } catch {
        this.config = { ...DEFAULT_CONFIG };
      }

      this.configured = Boolean(trim(this.config.googleClientId));

      if (!this.configured) {
        this.ready = true;
        this.status = "missing-client-id";
        this.emitState();
        return this.getState();
      }

      await loadScript(GIS_SCRIPT_URL);

      this.tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: this.config.googleClientId,
        scope: this.getScopes(),
        callback: response => this.handleTokenResponse(response)
      });

      this.ready = true;
      this.status = "signed-out";
      this.emitState();
      return this.getState();
    }

    handleTokenResponse(response) {
      if (response?.error) {
        const error = new Error(response.error_description || response.error);
        if (this.pendingAuth) this.pendingAuth.reject(error);
        this.pendingAuth = null;
        this.status = "auth-error";
        this.emitState();
        return;
      }

      this.accessToken = response.access_token || "";
      this.expiresAt = Date.now() + Math.max(0, Number(response.expires_in || 0) - 60) * 1000;
      this.status = this.accessToken ? "signed-in" : "signed-out";

      if (this.pendingAuth) this.pendingAuth.resolve(this.getState());
      this.pendingAuth = null;
      this.emitState();
    }

    async signIn(prompt = "select_account") {
      if (!this.ready) await this.init();
      if (!this.configured) throw new Error("Configure o Google OAuth Client ID em assets/cloud-config.json.");
      if (!this.tokenClient) throw new Error("Google Identity Services indisponivel.");

      await new Promise((resolve, reject) => {
        this.pendingAuth = { resolve, reject };
        this.tokenClient.requestAccessToken({ prompt });
      });

      await this.loadProfile();
      this.emitState();
      return this.getState();
    }

    async ensureAccessToken() {
      if (this.accessToken && Date.now() < this.expiresAt) return this.accessToken;
      await this.signIn("");
      return this.accessToken;
    }

    async signOut() {
      const token = this.accessToken;
      this.accessToken = "";
      this.expiresAt = 0;
      this.profile = null;
      this.status = "signed-out";
      this.emitState();

      if (token && window.google?.accounts?.oauth2?.revoke) {
        window.google.accounts.oauth2.revoke(token, () => {});
      }
    }

    async loadProfile() {
      if (!this.accessToken || !trim(this.config.googleProfileScopes)) {
        this.profile = null;
        return null;
      }

      try {
        const response = await fetch(USERINFO_URL, {
          headers: { Authorization: `Bearer ${this.accessToken}` }
        });
        if (!response.ok) throw new Error("Perfil indisponivel.");
        this.profile = await response.json();
      } catch {
        this.profile = null;
      }

      return this.profile;
    }

    async apiFetch(url, options = {}) {
      const token = await this.ensureAccessToken();
      const response = await fetch(url, {
        ...options,
        headers: {
          ...(options.headers || {}),
          Authorization: `Bearer ${token}`
        }
      });

      if (response.status === 401) {
        this.accessToken = "";
        this.expiresAt = 0;
        this.status = "token-expired";
        this.emitState();
        throw new Error("Sessao Google expirada. Entre novamente.");
      }

      return response;
    }

    async listPadBackups() {
      const q = encodeURIComponent(`name contains '${PAD_BACKUP_PREFIX}' and trashed=false`);
      const fields = encodeURIComponent("nextPageToken,files(id,name,size,modifiedTime,appProperties)");
      let pageToken = "";
      const files = [];

      do {
        const url = `${DRIVE_API_URL}/files?spaces=appDataFolder&pageSize=100&q=${q}&fields=${fields}${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`;
        const response = await this.apiFetch(url);
        if (!response.ok) throw new Error(`Falha ao listar nuvem: ${response.status}`);
        const data = await response.json();
        files.push(...(data.files || []).map(parseBackupFile));
        pageToken = data.nextPageToken || "";
      } while (pageToken);

      return files;
    }

    async findPadBackup(padId) {
      const name = backupFileName(padId);
      const q = encodeURIComponent(`name = '${escapeDriveQuery(name)}' and trashed=false`);
      const fields = encodeURIComponent("files(id,name,size,modifiedTime,appProperties)");
      const url = `${DRIVE_API_URL}/files?spaces=appDataFolder&pageSize=1&q=${q}&fields=${fields}`;
      const response = await this.apiFetch(url);
      if (!response.ok) throw new Error(`Falha ao buscar backup: ${response.status}`);
      const data = await response.json();
      return data.files?.[0] ? parseBackupFile(data.files[0]) : null;
    }

    async uploadPadBackup({ pad, blob, existingFileId, onProgress }) {
      const existing = existingFileId ? { fileId: existingFileId } : await this.findPadBackup(pad.id);
      const metadata = {
        name: backupFileName(pad.id),
        mimeType: PAD_BACKUP_MIME,
        appProperties: {
          atmospadKind: "padBackup",
          padId: pad.id,
          padName: pad.manifest?.name || pad.id,
          version: pad.manifest?.version || "",
          updatedAt: pad.manifest?.updatedAt || ""
        }
      };

      if (!existing?.fileId) metadata.parents = ["appDataFolder"];

      const endpoint = existing?.fileId
        ? `${DRIVE_UPLOAD_URL}/files/${encodeURIComponent(existing.fileId)}?uploadType=resumable&fields=id,name,size,modifiedTime,appProperties`
        : `${DRIVE_UPLOAD_URL}/files?uploadType=resumable&fields=id,name,size,modifiedTime,appProperties`;

      const response = await this.apiFetch(endpoint, {
        method: existing?.fileId ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json; charset=UTF-8",
          "X-Upload-Content-Type": blob.type || PAD_BACKUP_MIME,
          "X-Upload-Content-Length": String(blob.size)
        },
        body: JSON.stringify(metadata)
      });

      if (!response.ok) throw new Error(`Falha ao iniciar upload: ${response.status}`);

      const uploadUrl = response.headers.get("Location");
      if (!uploadUrl) throw new Error("Google Drive nao retornou URL de upload.");

      const uploaded = await this.uploadBlob(uploadUrl, blob, onProgress);
      return parseBackupFile(uploaded);
    }

    uploadBlob(url, blob, onProgress) {
      return this.ensureAccessToken().then(token => new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", url);
        xhr.setRequestHeader("Authorization", `Bearer ${token}`);
        xhr.setRequestHeader("Content-Type", blob.type || PAD_BACKUP_MIME);

        xhr.upload.addEventListener("progress", event => {
          if (!event.lengthComputable || !onProgress) return;
          onProgress({
            loaded: event.loaded,
            total: event.total,
            percent: event.total ? Math.round((event.loaded / event.total) * 100) : 0
          });
        });

        xhr.addEventListener("load", () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(JSON.parse(xhr.responseText || "{}"));
            return;
          }

          if (xhr.status === 401) {
            this.accessToken = "";
            this.expiresAt = 0;
            this.status = "token-expired";
            this.emitState();
          }

          reject(new Error(`Falha no upload: ${xhr.status}`));
        });
        xhr.addEventListener("error", () => reject(new Error("Falha de rede durante upload.")));
        xhr.addEventListener("abort", () => reject(new Error("Upload cancelado.")));
        xhr.send(blob);
      }));
    }

    downloadPadBackup(fileId, onProgress) {
      return this.ensureAccessToken().then(token => new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("GET", `${DRIVE_API_URL}/files/${encodeURIComponent(fileId)}?alt=media`);
        xhr.responseType = "blob";
        xhr.setRequestHeader("Authorization", `Bearer ${token}`);

        xhr.addEventListener("progress", event => {
          if (!event.lengthComputable || !onProgress) return;
          onProgress({
            loaded: event.loaded,
            total: event.total,
            percent: event.total ? Math.round((event.loaded / event.total) * 100) : 0
          });
        });

        xhr.addEventListener("load", () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(xhr.response);
            return;
          }

          if (xhr.status === 401) {
            this.accessToken = "";
            this.expiresAt = 0;
            this.status = "token-expired";
            this.emitState();
          }

          reject(new Error(`Falha no download: ${xhr.status}`));
        });
        xhr.addEventListener("error", () => reject(new Error("Falha de rede durante download.")));
        xhr.addEventListener("abort", () => reject(new Error("Download cancelado.")));
        xhr.send();
      }));
    }

    async deletePadBackup(fileId) {
      const response = await this.apiFetch(`${DRIVE_API_URL}/files/${encodeURIComponent(fileId)}`, {
        method: "DELETE"
      });

      if (!response.ok && response.status !== 404) {
        throw new Error(`Falha ao excluir backup: ${response.status}`);
      }
    }

    static backupFileName(padId) {
      return backupFileName(padId);
    }

    static get padBackupMime() {
      return PAD_BACKUP_MIME;
    }
  }

  window.AtmosPadCloudSync = AtmosPadCloudSync;
})();
